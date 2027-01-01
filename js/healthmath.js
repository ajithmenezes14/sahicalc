/* Health maths. Metric units inside: kg, cm, years. Pure functions. */
(function (root) {
  'use strict';

  function bmi(kg, cm) {
    var m = cm / 100;
    return kg / (m * m);
  }

  // WHO categories for adults.
  function bmiWho(b) {
    if (b < 18.5) return 'Underweight';
    if (b < 25) return 'Normal';
    if (b < 30) return 'Overweight';
    return 'Obese';
  }

  // Cut-offs used for Asian Indian adults (2009 Indian consensus guidelines).
  function bmiIndia(b) {
    if (b < 18.5) return 'Underweight';
    if (b < 23) return 'Normal';
    if (b < 25) return 'Overweight';
    return 'Obese';
  }

  // Weight range for a BMI range at a height.
  function weightForBmi(b, cm) {
    var m = cm / 100;
    return b * m * m;
  }

  // Mifflin-St Jeor resting energy.
  function bmr(sex, kg, cm, age) {
    var base = 10 * kg + 6.25 * cm - 5 * age;
    return sex === 'female' ? base - 161 : base + 5;
  }

  var ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very: 1.9 };

  function tdee(sex, kg, cm, age, activity) {
    return bmr(sex, kg, cm, age) * (ACTIVITY[activity] || 1.2);
  }

  // US Navy body fat estimate, centimetres.
  function bodyFatNavy(sex, cm, neck, waist, hip) {
    var L = Math.log10;
    if (sex === 'female') {
      if (waist + hip - neck <= 0) return NaN;
      return 495 / (1.29579 - 0.35004 * L(waist + hip - neck) + 0.22100 * L(cm)) - 450;
    }
    if (waist - neck <= 0) return NaN;
    return 495 / (1.0324 - 0.19077 * L(waist - neck) + 0.15456 * L(cm)) - 450;
  }

  // Sleep: times to wake for a bedtime, or to go to bed for a wake time.
  // Each cycle is about 90 minutes. Falling asleep takes `latency` minutes.
  function wakeTimes(bedMinutes, latency, cycles) {
    return cycles.map(function (c) { return { cycles: c, at: mod(bedMinutes + latency + c * 90) }; });
  }
  function bedTimes(wakeMinutes, latency, cycles) {
    return cycles.map(function (c) { return { cycles: c, at: mod(wakeMinutes - latency - c * 90) }; });
  }
  function mod(m) { return ((m % 1440) + 1440) % 1440; }

  var api = { bmi: bmi, bmiWho: bmiWho, bmiIndia: bmiIndia, weightForBmi: weightForBmi, bmr: bmr, tdee: tdee,
    ACTIVITY: ACTIVITY, bodyFatNavy: bodyFatNavy, wakeTimes: wakeTimes, bedTimes: bedTimes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HealthMath = api;
})(this);
