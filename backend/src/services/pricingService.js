const { getDay, getHours, differenceInMinutes } = require("date-fns");

function applyRules(base, context, rules) {
  let current = base;
  const applied = [];

  for (const rule of rules.sort((a, b) => b.priority - a.priority)) {
    const match = matchesRule(rule, context);
    if (!match) continue;

    if (rule.type === "SURCHARGE") {
      const delta = rule.config.surcharge ?? 0;
      current += delta;
      applied.push({ ruleId: rule.id, name: rule.name, type: "surcharge", delta });
    } else if (rule.type === "MULTIPLIER") {
      const multiplier = rule.config.multiplier ?? 1;
      const before = current;
      current = Math.round(current * multiplier);
      applied.push({
        ruleId: rule.id,
        name: rule.name,
        type: "multiplier",
        multiplier,
        delta: current - before,
      });
    }
  }

  return { total: current, applied };
}

function matchesRule(rule, context) {
  const day = getDay(context.start);
  const hour = getHours(context.start);
  switch (rule.scope) {
    case "WEEKDAY":
      return (rule.config.daysOfWeek || []).includes(day);
    case "TIME_RANGE": {
      const { startHour = 0, endHour = 24, daysOfWeek } = rule.config;
      const dayMatch = !daysOfWeek || daysOfWeek.includes(day);
      return dayMatch && hour >= startHour && hour < endHour;
    }
    case "COURT_TYPE":
      return (rule.config.courtTypes || []).includes(context.courtType);
    case "CUSTOM": {
      const { courtTypes, startHour = 0, endHour = 24, daysOfWeek } = rule.config;
      const typeOk = !courtTypes || courtTypes.includes(context.courtType);
      const dayOk = !daysOfWeek || daysOfWeek.includes(day);
      const hourOk = hour >= startHour && hour < endHour;
      return typeOk && dayOk && hourOk;
    }
    default:
      return false;
  }
}

function calculatePrice({ court, coach, equipmentItems, start, end, rules }) {
  const durationMinutes = differenceInMinutes(end, start);
  const hours = durationMinutes / 60;

  const baseCourt = Math.round(court.baseRate * hours);
  const coachFee = coach ? Math.round(coach.hourlyRate * hours) : 0;
  const equipmentFee =
    equipmentItems?.reduce((sum, item) => sum + item.rentalFee * item.quantity, 0) ?? 0;

  const preRuleTotal = baseCourt + coachFee + equipmentFee;
  const { total: pricedTotal, applied } = applyRules(preRuleTotal, { start, courtType: court.type }, rules);

  return {
    total: pricedTotal,
    breakdown: {
      baseCourt,
      coachFee,
      equipmentFee,
      rules: applied,
      preRuleTotal,
    },
    durationMinutes,
  };
}

module.exports = { calculatePrice };

