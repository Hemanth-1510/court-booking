const express = require("express");
const { prisma } = require("../prismaClient");

const router = express.Router();

router.post("/courts", async (req, res) => {
  const { name, type, baseRate, isActive } = req.body;
  try {
    const court = await prisma.court.create({ data: { name, type, baseRate, isActive } });
    res.status(201).json(court);
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: "Failed to create court" });
  }
});

router.patch("/courts/:id", async (req, res) => {
  const id = req.params.id;
  try {
    const court = await prisma.court.update({ where: { id }, data: req.body });
    res.json(court);
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: "Failed to update court" });
  }
});

router.post("/equipment", async (req, res) => {
  const { name, rentalFee, totalQuantity, isActive } = req.body;
  try {
    const equipment = await prisma.equipment.create({
      data: { name, rentalFee, totalQuantity, isActive },
    });
    res.status(201).json(equipment);
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: "Failed to create equipment" });
  }
});

router.patch("/equipment/:id", async (req, res) => {
  const id = req.params.id;
  try {
    const equipment = await prisma.equipment.update({ where: { id }, data: req.body });
    res.json(equipment);
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: "Failed to update equipment" });
  }
});

router.post("/coaches", async (req, res) => {
  const { name, bio, hourlyRate, isActive, availabilities } = req.body;
  try {
    const coach = await prisma.coach.create({
      data: {
        name,
        bio,
        hourlyRate,
        isActive,
        availabilities: availabilities?.length ? { create: availabilities } : undefined,
      },
      include: { availabilities: true },
    });
    res.status(201).json(coach);
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: "Failed to create coach" });
  }
});

router.patch("/coaches/:id", async (req, res) => {
  const id = req.params.id;
  try {
    const coach = await prisma.coach.update({
      where: { id },
      data: {
        name: req.body.name,
        bio: req.body.bio,
        hourlyRate: req.body.hourlyRate,
        isActive: req.body.isActive,
      },
    });
    res.json(coach);
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: "Failed to update coach" });
  }
});

router.post("/pricing-rules", async (req, res) => {
  try {
    const rule = await prisma.pricingRule.create({ data: req.body });
    res.status(201).json(rule);
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: "Failed to create pricing rule" });
  }
});

router.patch("/pricing-rules/:id", async (req, res) => {
  const id = req.params.id;
  try {
    const rule = await prisma.pricingRule.update({ where: { id }, data: req.body });
    res.json(rule);
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: "Failed to update pricing rule" });
  }
});

module.exports = router;

