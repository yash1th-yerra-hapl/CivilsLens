# CivilsLens

## Exam countdown

Use `daysUntil(examDate, today)` to calculate how many whole days remain until an exam date.
Use `formatCountdown(examDate, today)` when you want a friendly message for the same calculation.

```js
const { daysUntil, formatCountdown } = require('./src/countdown');

console.log(daysUntil('2027-05-25'));
console.log(daysUntil(new Date('2027-05-25'), new Date('2027-05-20')));
console.log(formatCountdown('2027-05-25', new Date('2027-05-20')));
// "5 days to go"
```
