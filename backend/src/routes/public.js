const express = require("express");
const { prisma } = require("../prismaClient");
const { calculatePrice } = require("../services/pricingService");
const { ensureAvailability } = require("../services/availabilityService");

const router = express.Router();

router.get("/courts", async (_req, res) => {
  const courts = await prisma.court.findMany({ where: { isActive: true } });
  res.json(courts);
});

router.get("/equipment", async (_req, res) => {
  const equipment = await prisma.equipment.findMany({ where: { isActive: true } });
  res.json(equipment);
});

router.get("/coaches", async (_req, res) => {
  const coaches = await prisma.coach.findMany({
    where: { isActive: true },
    include: { availabilities: true },
  });
  res.json(coaches);
});

router.get("/pricing-rules", async (_req, res) => {
  const rules = await prisma.pricingRule.findMany({ where: { isActive: true } });
  res.json(rules);
});

router.get("/bookings", async (_req, res) => {
  const bookings = await prisma.booking.findMany({
    orderBy: { startTime: "desc" },
    include: { court: true, coach: true, equipmentItems: { include: { equipment: true } } },
  });
  res.json(bookings);
});

router.get("/waitlist", async (_req, res) => {
  const entries = await prisma.waitlistEntry.findMany({
    orderBy: { createdAt: "desc" },
    include: { desiredCourt: true, booking: true },
  });
  res.json(entries);
});

router.post("/price/quote", async (req, res) => {
  try {
    const { courtId, coachId, equipment, startTime, endTime } = req.body;
    const [court, coach, equipmentItems, rules] = await Promise.all([
      prisma.court.findUnique({ where: { id: courtId } }),
      coachId ? prisma.coach.findUnique({ where: { id: coachId } }) : null,
      equipment?.length
        ? prisma.equipment.findMany({ where: { id: { in: equipment.map((e) => e.equipmentId) } } })
        : [],
      prisma.pricingRule.findMany({ where: { isActive: true } }),
    ]);

    if (!court) return res.status(404).json({ message: "Court not found" });
    const start = new Date(startTime);
    const end = new Date(endTime);

    const mergedEquipment =
      equipment?.map((reqItem) => {
        const eq = equipmentItems.find((e) => e.id === reqItem.equipmentId);
        return eq ? { ...eq, quantity: reqItem.quantity } : null;
      }).filter(Boolean) || [];

    const pricing = calculatePrice({
      court,
      coach,
      equipmentItems: mergedEquipment,
      start,
      end,
      rules,
    });

    res.json(pricing);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to compute price" });
  }
});

router.post("/bookings", async (req, res) => {
  const {
    userName,
    userEmail,
    userPhone,
    courtId,
    coachId,
    equipment,
    startTime,
    endTime,
    waitlistIfFull,
  } = req.body;

  const start = new Date(startTime);
  const end = new Date(endTime);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const court = await tx.court.findUnique({ where: { id: courtId } });
      if (!court || !court.isActive) throw new Error("COURT_NOT_FOUND");
      const coach = coachId ? await tx.coach.findUnique({ where: { id: coachId } }) : null;
      const equipmentRecords = equipment?.length
        ? await tx.equipment.findMany({ where: { id: { in: equipment.map((e) => e.equipmentId) } } })
        : [];

      const availability = await ensureAvailability({
        courtId,
        coachId,
        equipmentRequests: equipment,
        start,
        end,
        tx,
      });
      if (!availability.ok) {
        return { conflict: availability.reason, detail: availability.detail };
      }

      const rules = await tx.pricingRule.findMany({ where: { isActive: true } });
      const pricing = calculatePrice({
        court,
        coach,
        equipmentItems:
          equipment?.map((eReq) => {
            const eq = equipmentRecords.find((eq) => eq.id === eReq.equipmentId);
            return { ...eq, quantity: eReq.quantity };
          }) || [],
        start,
        end,
        rules,
      });

      const booking = await tx.booking.create({
        data: {
          userName,
          userEmail,
          userPhone,
          startTime: start,
          endTime: end,
          durationMinutes: pricing.durationMinutes,
          courtId,
          coachId,
          status: "CONFIRMED",
          totalPrice: pricing.total,
          priceBreakdown: pricing.breakdown,
          equipmentItems: {
            create:
              equipment?.map((eReq) => {
                const eq = equipmentRecords.find((eq) => eq.id === eReq.equipmentId);
                return {
                  equipmentId: eReq.equipmentId,
                  quantity: eReq.quantity,
                  unitFee: eq?.rentalFee ?? 0,
                };
              }) || [],
          },
        },
        include: { court: true, coach: true, equipmentItems: { include: { equipment: true } } },
      });

      return { booking };
    });

    if (result.booking) {
      res.status(201).json(result.booking);
    } else if (waitlistIfFull) {
      const entry = await prisma.waitlistEntry.create({
        data: {
          userName,
          userEmail,
          userPhone,
          startTime: start,
          endTime: end,
          desiredCourtId: courtId,
          status: "PENDING",
        },
      });
      res.status(409).json({ message: "Not available, added to waitlist", waitlist: entry });
    } else {
      res.status(409).json({ message: "Not available", conflict: result.conflict, detail: result.detail });
    }
  } catch (err) {
    console.error(err);
    if (err.message === "COURT_NOT_FOUND") return res.status(404).json({ message: "Court not found" });
    res.status(500).json({ message: "Failed to create booking" });
  }
});

module.exports = router;

