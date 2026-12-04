# CivilsLens

## Exam countdown

Use `daysUntil(examDate, today)` to calculate how many whole days remain until an exam date, and `formatCountdown(examDate, today)` for a user-friendly message.

```js
const { daysUntil, formatCountdown } = require('./src/countdown');

const examDate = '2027-05-25';

console.log(daysUntil(examDate));
console.log(formatCountdown(examDate));
```
