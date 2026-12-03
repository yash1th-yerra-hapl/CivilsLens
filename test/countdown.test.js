const test = require('node:test');
const assert = require('node:assert/strict');

const { daysUntil, weeksUntil } = require('../src/countdown');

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

test('returns whole weeks remaining, rounding down', () => {
  assert.equal(weeksUntil('2027-06-02', '2027-05-20'), 1);
  assert.equal(weeksUntil('2027-06-03', '2027-05-20'), 2);
});

test('accepts Date inputs and returns 0 for fewer than seven days', () => {
  assert.equal(weeksUntil(new Date('2027-05-26'), new Date('2027-05-20')), 0);
});

test('uses today by default', () => {
  assert.equal(weeksUntil(new Date()), 0);
});
