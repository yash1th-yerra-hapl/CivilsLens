const test = require('node:test');
const assert = require('node:assert/strict');

const { daysUntil, formatCountdown, getStudyPlan } = require('../src/countdown');

test('returns whole days remaining for a future date', () => {
  const result = daysUntil('2027-05-25', new Date('2027-05-20T15:30:00Z'));
  assert.equal(result, 5);
});

test('returns 0 when the exam is today', () => {
  const result = daysUntil('2027-05-25', new Date('2027-05-25T08:00:00Z'));
  assert.equal(result, 0);
});

test('returns 0 when the exam date has passed', () => {
  const result = daysUntil('2027-05-25', new Date('2027-05-30T08:00:00Z'));
  assert.equal(result, 0);
});

test('throws a clear error for invalid dates', () => {
  assert.throws(
    () => daysUntil('not-a-date'),
    /Invalid examDate: expected an ISO date string or Date object/
  );
});

test('formats a same-day exam countdown', () => {
  const result = formatCountdown('2027-05-25', new Date('2027-05-25T08:00:00Z'));
  assert.equal(result, 'Exam is today!');
});

test('formats a one-day exam countdown', () => {
  const result = formatCountdown('2027-05-25', new Date('2027-05-24T08:00:00Z'));
  assert.equal(result, '1 day to go');
});

test('formats a multi-day exam countdown', () => {
  const result = formatCountdown('2027-05-25', new Date('2027-05-20T08:00:00Z'));
  assert.equal(result, '5 days to go');
});

test('formats a passed exam countdown', () => {
  const result = formatCountdown('2027-05-25', new Date('2027-05-30T08:00:00Z'));
  assert.equal(result, 'Exam date has passed');
});

test('rethrows invalid date errors for formatCountdown', () => {
  assert.throws(
    () => formatCountdown('not-a-date'),
    /Invalid examDate: expected an ISO date string or Date object/
  );
});

test('returns a three-phase study plan for 100 days', () => {
  const result = getStudyPlan('2027-09-08', new Date('2027-05-31T08:00:00Z'));

  assert.deepEqual(result, {
    totalDays: 100,
    phases: [
      { name: 'Learn', days: 50 },
      { name: 'Revise', days: 30 },
      { name: 'Mock tests', days: 20 },
    ],
  });
});

test('assigns uneven extra days to revise for a 10-day plan', () => {
  const result = getStudyPlan('2027-06-10', new Date('2027-05-31T08:00:00Z'));

  assert.deepEqual(result, {
    totalDays: 10,
    phases: [
      { name: 'Learn', days: 5 },
      { name: 'Revise', days: 3 },
      { name: 'Mock tests', days: 2 },
    ],
  });
});

test('returns a single mock tests phase when fewer than 7 days remain', () => {
  const result = getStudyPlan('2027-05-31', new Date('2027-05-25T08:00:00Z'));

  assert.deepEqual(result, {
    totalDays: 6,
    phases: [{ name: 'Mock tests', days: 6 }],
  });
});

test('returns an empty study plan when the exam is today', () => {
  const result = getStudyPlan('2027-05-25', new Date('2027-05-25T08:00:00Z'));

  assert.deepEqual(result, { totalDays: 0, phases: [] });
});

test('returns an empty study plan when the exam has passed', () => {
  const result = getStudyPlan('2027-05-25', new Date('2027-05-30T08:00:00Z'));

  assert.deepEqual(result, { totalDays: 0, phases: [] });
});

test('rethrows invalid date errors for getStudyPlan', () => {
  assert.throws(
    () => getStudyPlan('not-a-date'),
    /Invalid examDate: expected an ISO date string or Date object/
  );
});
