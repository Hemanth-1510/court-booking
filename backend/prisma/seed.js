const { PrismaClient, CourtType, PricingRuleType, PricingScope } = require("../generated/client");

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  await prisma.bookingEquipment.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.waitlistEntry.deleteMany();
  await prisma.coachAvailability.deleteMany();
  await prisma.coach.deleteMany();
  await prisma.equipment.deleteMany();
  await prisma.court.deleteMany();
  await prisma.pricingRule.deleteMany();

  const courts = await prisma.$transaction(async (tx) => {
    const data = [
      { name: "Indoor Court 1", type: CourtType.INDOOR, baseRate: 2000 },
      { name: "Indoor Court 2", type: CourtType.INDOOR, baseRate: 2000 },
      { name: "Outdoor Court 1", type: CourtType.OUTDOOR, baseRate: 1500 },
      { name: "Outdoor Court 2", type: CourtType.OUTDOOR, baseRate: 1500 },
    ];
    return Promise.all(data.map((c) => tx.court.create({ data: c })));
  });

  const equipment = await prisma.$transaction(async (tx) => {
    const data = [
      { name: "Badminton Racket", rentalFee: 200, totalQuantity: 12 },
      { name: "Indoor Shoes", rentalFee: 300, totalQuantity: 10 },
    ];
    return Promise.all(data.map((e) => tx.equipment.create({ data: e })));
  });

  const coaches = await prisma.$transaction(async (tx) => {
    const data = [
      { name: "Coach Asha", bio: "Focus on footwork and defense", hourlyRate: 2500 },
      { name: "Coach Dev", bio: "Power play specialist", hourlyRate: 2800 },
      { name: "Coach Mira", bio: "Beginner friendly technique coach", hourlyRate: 2200 },
    ];

    const created = [];
    for (const coach of data) {
      const createdCoach = await tx.coach.create({
        data: {
          ...coach,
          availabilities: {
            create: [
              // 9 AM - 9 PM daily
              ...Array.from({ length: 7 }).map((_, weekday) => ({
                weekday,
                startMinute: 9 * 60,
                endMinute: 21 * 60,
              })),
            ],
          },
        },
      });
      created.push(createdCoach);
    }
    return created;
  });

  const pricingRules = await prisma.$transaction(async (tx) => {
    const data = [
      {
        name: "Peak Hours 6-9 PM",
        description: "Evening demand premium",
        type: PricingRuleType.MULTIPLIER,
        scope: PricingScope.TIME_RANGE,
        priority: 10,
        config: { startHour: 18, endHour: 21, daysOfWeek: [1, 2, 3, 4, 5, 6, 0], multiplier: 1.2 },
      },
      {
        name: "Weekend Premium",
        description: "Saturday and Sunday premium",
        type: PricingRuleType.MULTIPLIER,
        scope: PricingScope.WEEKDAY,
        priority: 8,
        config: { daysOfWeek: [0, 6], multiplier: 1.15 },
      },
      {
        name: "Indoor Court Premium",
        description: "Indoor courts command a surcharge",
        type: PricingRuleType.SURCHARGE,
        scope: PricingScope.COURT_TYPE,
        priority: 5,
        config: { courtTypes: [CourtType.INDOOR], surcharge: 300 },
      },
      {
        name: "Outdoor Discount Morning",
        description: "Encourage outdoor usage before noon",
        type: PricingRuleType.SURCHARGE,
        scope: PricingScope.CUSTOM,
        priority: 2,
        config: { courtTypes: [CourtType.OUTDOOR], startHour: 6, endHour: 12, surcharge: -100 },
      },
    ];

    return Promise.all(data.map((rule) => tx.pricingRule.create({ data: rule })));
  });

  console.log("Seed complete", {
    courts: courts.length,
    equipment: equipment.length,
    coaches: coaches.length,
    pricingRules: pricingRules.length,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

