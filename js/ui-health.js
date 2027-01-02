/* Health calculators. Uses HealthMath and UI. */
(function () {
  'use strict';
  var U = window.UI, H = window.HealthMath;
  var num = U.num, stat = U.stat, err = U.err, valid = U.valid;
  function out(form) { return document.getElementById(form.getAttribute('data-out')); }

  // Height from either cm or feet and inches, by the radio named <prefix>unit.
  function height(prefix) {
    var unit = U.showWhen(prefix + 'unit');
    if (unit === 'ftin') {
      var ft = num(prefix + 'Ft'), inch = num(prefix + 'In');
      if (!isFinite(inch)) inch = 0;
      if (!isFinite(ft)) return NaN;
      return (ft * 12 + inch) * 2.54;
    }
    return num(prefix + 'Cm');
  }

  function bmi(form) {
    var o = out(form), cm = height('bm'), kg = num('bmKg');
    if (!valid([cm, kg]) || cm < 50 || cm > 260 || kg < 10 || kg > 400) return err(o, 'Enter a height and weight in a normal adult range.');
    // Categories use the exact BMI. The shown figure gets a second decimal when one decimal would round it across a cut-off
    // (24.98 would show as 25.0 next to "Normal").
    var b = H.bmi(kg, cm), b1 = Math.round(b * 10) / 10;
    var bdp = H.bmiWho(b1) !== H.bmiWho(b) || H.bmiIndia(b1) !== H.bmiIndia(b) ? 2 : 1;
    // Upper ends are the heaviest weight, to 0.1 kg, still under the cut-off, so they match the category shown above.
    var lo = Math.ceil(H.weightForBmi(18.5, cm) * 10 - 1e-9) / 10, hiWho = Math.floor(H.weightForBmi(25, cm) * 10 - 1e-9) / 10, hiIn = Math.floor(H.weightForBmi(23, cm) * 10 - 1e-9) / 10;
    o.innerHTML = U.stats([stat('Your BMI', U.fmt(bdp === 2 ? Math.floor(b * 100) / 100 : b1, bdp)), stat('WHO category', H.bmiWho(b)), stat('Asian Indian category', H.bmiIndia(b))]) +
      bmiScale(b) +
      '<p class="small">Healthy weight for your height: ' + U.fmt(lo, 1) + ' to ' + U.fmt(hiWho, 1) + ' kg by WHO ranges, or ' +
      U.fmt(lo, 1) + ' to ' + U.fmt(hiIn, 1) + ' kg by the ranges used for Indian adults.</p>' +
      planCta({ plCm: cm, plKg: kg }, b < 18.5 || b >= 23);
  }
  // Link to the diet and workout plan, carrying the numbers already entered.
  function planCta(pre, strong) {
    pre.plunit = 'cm';
    if (pre.plCm) pre.plCm = Math.round(pre.plCm * 2) / 2;
    return '<div class="plan-cta' + (strong ? ' strong' : '') + '"><p>' + (strong ? 'Want help getting to a healthy weight? Get a free Indian meal plan and a home, gym or yoga workout plan made for you.' :
      'Want to stay in shape? Get a free Indian meal plan and a home, gym or yoga workout plan.') + '</p>' +
      '<a class="btn' + (strong ? '' : ' ghost') + '" href="diet-and-workout-plan.html" data-plan-pre="' + U.esc(JSON.stringify(pre)) + '">Get my free plan</a></div>';
  }
  function bmiScale(b) {
    var pos = Math.max(0, Math.min(100, (b - 15) / (35 - 15) * 100));
    return '<div class="scale" role="img" aria-label="BMI ' + U.fmt(b, 1) + ' on a scale from 15 to 35">' +
      '<span class="sc sc-u" style="width:17.5%"></span><span class="sc sc-n" style="width:22.5%"></span>' +
      '<span class="sc sc-o" style="width:10%"></span><span class="sc sc-b" style="width:50%"></span>' +
      '<span class="marker" style="left:' + pos.toFixed(1) + '%"></span></div>' +
      '<p class="split-key">Indian ranges: under 18.5 underweight, 18.5 to 22.9 normal, 23 to 24.9 overweight, 25 and above obese</p>';
  }

  function calorie(form) {
    var o = out(form), sex = U.radio('casex'), age = num('caAge'), cm = height('ca'), kg = num('caKg'), act = U.val('caAct');
    if (!valid([age, cm, kg]) || age < 15 || age > 90 || cm < 100 || cm > 250 || kg < 30 || kg > 300)
      return err(o, 'Enter an age from 15 to 90 and a normal adult height and weight.');
    var bmr = H.bmr(sex, kg, cm, age), t = H.tdee(sex, kg, cm, age, act);
    var floor = sex === 'female' ? 1200 : 1500;
    var rows = [
      ['Maintain weight', r10(t)],
      ['Lose about 0.25 kg a week', r10(t - 275)],
      ['Lose about 0.5 kg a week', r10(t - 550)],
      ['Gain about 0.25 kg a week', r10(t + 275)]
    ];
    var html = U.stats([stat('Calories to maintain', U.fmt(r10(t), 0) + ' kcal a day'), stat('Resting calories (BMR)', U.fmt(r10(bmr), 0) + ' kcal a day')]);
    html += U.table(['Goal', 'Calories a day'], rows.map(function (r) {
      var low = r[1] < floor;
      return [r[0], U.fmt(r[1], 0) + ' kcal' + (low ? ' <small>below ' + U.fmt(floor, 0) + ', see note</small>' : '')];
    }), 'left-2');
    if (t - 550 < floor) html += '<p class="small">Eating under about ' + U.fmt(floor, 0) + ' kcal a day is not advised without a doctor or dietitian. A slower pace is safer.</p>';
    o.innerHTML = html + planCta({ plsex: sex, plAge: age, plCm: cm, plKg: kg, plAct: act }, false);
  }
  function r10(x) { return Math.round(x / 10) * 10; }

  function sleep(form) {
    var o = out(form), mode = U.showWhen('slmode'), lat = num('slLat');
    var latBox = document.getElementById('slLat');
    if (latBox && latBox.value.trim() === '') lat = 15;  // blank means the usual 15 minutes
    else if (!isFinite(lat) || lat < 0 || lat > 120) return err(o, 'Enter the minutes you take to fall asleep, from 0 to 120. Most people take 10 to 20.');
    var t = U.val(mode === 'wake' ? 'slWake' : 'slBed');
    var m = /^(\d{1,2}):(\d{2})/.exec(t);
    if (!m) return err(o, 'Enter a time.');
    var mins = +m[1] * 60 + +m[2];
    var cyc = mode === 'wake' ? [6, 5, 4] : [4, 5, 6];
    var list = mode === 'wake' ? H.bedTimes(mins, lat, cyc) : H.wakeTimes(mins, lat, cyc);
    var head = mode === 'wake' ? 'Go to bed at one of these times' : 'Set your alarm for one of these times';
    var html = '<h3>' + head + '</h3><div class="times">';
    list.forEach(function (x) {
      var ok = x.cycles >= 5;
      html += '<div class="time' + (ok ? ' good' : '') + '"><span class="clock">' + clock(x.at) + '</span><span class="stat-note">' +
        x.cycles + ' sleep cycles, ' + U.fmt(x.cycles * 1.5, 1) + ' hours' + (ok ? '' : ', under the 7 hours most adults need') + '</span></div>';
    });
    o.innerHTML = html + '</div><p class="small">Times include ' + lat + ' minutes to fall asleep.</p>';
  }
  function clock(m) {
    var h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ':' + String(mm).padStart(2, '0') + ' ' + ap;
  }

  function bodyfat(form) {
    var o = out(form), sex = U.radio('bfsex'), cm = num('bfH'), neck = num('bfN'), waist = num('bfW'), hip = num('bfHip');
    document.getElementById('bfHipWrap').hidden = sex !== 'female';
    if (!valid([cm, neck, waist]) || cm < 120 || neck <= 0 || waist <= 0) return err(o, 'Enter your height, neck and waist in centimetres.');
    if (sex === 'female' && !(hip > 0)) return err(o, 'Enter your hip measurement.');
    var bf = H.bodyFatNavy(sex, cm, neck, waist, hip);
    if (!isFinite(bf) || bf < (sex === 'female' ? 10 : 2) || bf > 60) return err(o, 'Those measurements give an unlikely result. Please measure again, keeping the tape level and snug.');
    o.innerHTML = U.stats([stat('Estimated body fat', U.fmt(bf, 1) + '%'), stat('Category', bfCat(sex, bf))]) +
      '<p class="small">This tape method is usually within about 3 to 4 percentage points of a lab scan.</p>' +
      planCta(bf >= (sex === 'female' ? 32 : 25) ? { plsex: sex, plCm: cm, plBf: 1 } : { plsex: sex, plCm: cm }, bf >= (sex === 'female' ? 32 : 25));
  }
  function bfCat(sex, b) {
    var c = sex === 'female' ? [14, 21, 25, 32] : [6, 14, 18, 25];
    if (b < c[0]) return 'Essential fat range';
    if (b < c[1]) return 'Athletic';
    if (b < c[2]) return 'Fit';
    if (b < c[3]) return 'Average';
    return 'Above average';
  }

  U.register({ bmi: bmi, calorie: calorie, sleep: sleep, bodyfat: bodyfat });
  // A button under a result opens the plan page with the same numbers, passed in this tab only.
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-plan-pre]');
    if (a) try { sessionStorage.setItem('tmPlan', a.getAttribute('data-plan-pre')); } catch (x) { /* private mode */ }
  });
})();
