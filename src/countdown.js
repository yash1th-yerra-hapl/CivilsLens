function normalizeDate(value, name) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new TypeError(`Invalid ${name}: expected a valid date`);
    }
    return new Date(value);
  }

  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new TypeError(`Invalid ${name}: expected an ISO date string or Date object`);
    }
    return parsed;
  }

  throw new TypeError(`Invalid ${name}: expected an ISO date string or Date object`);
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysUntil(examDate, today = new Date()) {
  const target = startOfDay(normalizeDate(examDate, 'examDate'));
  const current = startOfDay(normalizeDate(today, 'today'));
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  const difference = Math.floor((target - current) / millisecondsPerDay);

  return difference > 0 ? difference : 0;
}

function weeksUntil(examDate, today = new Date()) {
  return Math.floor(daysUntil(examDate, today) / 7);
}

module.exports = { daysUntil, weeksUntil };
