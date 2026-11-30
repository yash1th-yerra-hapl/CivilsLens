const test = require('node:test');
const assert = require('node:assert/strict');

const { daysUntil, formatCountdown } = require('../src/countdown');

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

test('formats same-day exams clearly', () => {
  const result = formatCountdown('2027-05-25', new Date('2027-05-25T08:00:00Z'));
  assert.equal(result, 'Exam is today!');
});

test('formats one day remaining in singular form', () => {
  const result = formatCountdown('2027-05-25', new Date('2027-05-24T08:00:00Z'));
  assert.equal(result, '1 day to go');
});

test('formats multiple days remaining', () => {
  const result = formatCountdown('2027-05-25', new Date('2027-05-20T08:00:00Z'));
  assert.equal(result, '5 days to go');
});

test('formats passed exam dates clearly', () => {
  const result = formatCountdown('2027-05-25', new Date('2027-05-30T08:00:00Z'));
  assert.equal(result, 'Exam date has passed');
});

test('formatCountdown rethrows invalid date errors', () => {
  assert.throws(
    () => formatCountdown('not-a-date'),
    /Invalid examDate: expected an ISO date string or Date object/
  );
});
