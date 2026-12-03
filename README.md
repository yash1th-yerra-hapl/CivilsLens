# CivilsLens

## Exam countdown

Use `daysUntil(examDate, today)` to calculate how many whole days remain until an exam date.

```js
const { daysUntil } = require('./src/countdown');

console.log(daysUntil('2027-05-25'));
console.log(daysUntil(new Date('2027-05-25'), new Date('2027-05-20')));

const { weeksUntil } = require('./src/countdown');
console.log(weeksUntil('2027-05-25'));
```
