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

function formatCountdown(examDate, today = new Date()) {
  const target = startOfDay(normalizeDate(examDate, 'examDate'));
  const current = startOfDay(normalizeDate(today, 'today'));

  if (target < current) {
    return 'Exam date has passed';
  }

  const remainingDays = daysUntil(target, current);

  if (remainingDays === 0) {
    return 'Exam is today!';
  }

  if (remainingDays === 1) {
    return '1 day to go';
  }

  return `${remainingDays} days to go`;
}

function getStudyPlan(examDate, today = new Date()) {
  const totalDays = daysUntil(examDate, today);

  if (totalDays === 0) {
    return { totalDays: 0, phases: [] };
  }

  if (totalDays < 7) {
    return {
      totalDays,
      phases: [{ name: 'Mock tests', days: totalDays }],
    };
  }

  const learnDays = Math.floor(totalDays * 0.5);
  const mockTestDays = Math.floor(totalDays * 0.2);
  const reviseDays = totalDays - learnDays - mockTestDays;

  return {
    totalDays,
    phases: [
      { name: 'Learn', days: learnDays },
      { name: 'Revise', days: reviseDays },
      { name: 'Mock tests', days: mockTestDays },
    ],
  };
}

module.exports = { daysUntil, formatCountdown, getStudyPlan };
