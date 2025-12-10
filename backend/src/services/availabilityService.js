const { prisma } = require("../prismaClient");

async function ensureAvailability({ courtId, coachId, equipmentRequests, start, end, tx = prisma }) {
  // check overlapping bookings for court
  const courtConflict = await tx.booking.findFirst({
    where: {
      courtId,
      status: "CONFIRMED",
      OR: [
        { startTime: { lt: end }, endTime: { gt: start } }, // overlap
      ],
    },
  });
  if (courtConflict) {
    return { ok: false, reason: "COURT_UNAVAILABLE" };
  }

  if (coachId) {
    const coachConflict = await tx.booking.findFirst({
      where: {
        coachId,
        status: "CONFIRMED",
        OR: [{ startTime: { lt: end }, endTime: { gt: start } }],
      },
    });
    if (coachConflict) {
      return { ok: false, reason: "COACH_UNAVAILABLE" };
    }
  }

  if (equipmentRequests?.length) {
    for (const req of equipmentRequests) {
      const booked = await tx.bookingEquipment.aggregate({
        where: {
          equipmentId: req.equipmentId,
          booking: {
            status: "CONFIRMED",
            startTime: { lt: end },
            endTime: { gt: start },
          },
        },
        _sum: { quantity: true },
      });
      const totalBooked = booked._sum.quantity ?? 0;
      const equipment = await tx.equipment.findUnique({ where: { id: req.equipmentId } });
      if (!equipment || !equipment.isActive) {
        return { ok: false, reason: "EQUIPMENT_INACTIVE", detail: req.equipmentId };
      }
      if (totalBooked + req.quantity > equipment.totalQuantity) {
        return { ok: false, reason: "EQUIPMENT_SHORTAGE", detail: equipment.name };
      }
    }
  }

  return { ok: true };
}

module.exports = { ensureAvailability };

