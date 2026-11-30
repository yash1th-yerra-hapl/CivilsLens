# CivilsLens

## Usage

```js
const { daysUntil, formatCountdown } = require('./src/countdown');

const examDate = '2027-05-25';

console.log(daysUntil(examDate));
console.log(formatCountdown(examDate));
```

## Study plan

```js
const { getStudyPlan } = require('./src/countdown');

console.log(
  getStudyPlan('2027-09-08', new Date('2027-05-31'))
);
// {
//   totalDays: 100,
//   phases: [
//     { name: 'Learn', days: 50 },
//     { name: 'Revise', days: 30 },
//     { name: 'Mock tests', days: 20 }
//   ]
// }
```
