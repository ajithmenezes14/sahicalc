/* Diet and workout plan. Pure planning in HealthPlan (tested in Node); the page part registers the "plan" calculator.
   Guidance follows ICMR-NIN's Dietary Guidelines for Indians (2024), the Asian Indian BMI cut-offs (2009 consensus)
   and WHO's activity advice of at least 150 minutes of moderate activity a week. General guidance, not medical advice. */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- foods
  // kind: v veg, e egg, m chicken or meat, f fish or seafood. tags: d dairy, g gluten, p peanut, t tree nut, s soy.
  // A dish is fixed kcal plus n portions of its main part; {n} in the text is the portion count.
  var DISHES = {
    B: [
      { k: 'v', t: '', txt: '{n} katori vegetable poha with peas (no peanuts)', f: 0, u: 130, lo: 1, hi: 4, w: 'poha flattened rice peas onion' },
      { k: 'v', t: '', txt: '{n} moong dal chilla with mint chutney', f: 20, u: 100, lo: 1, hi: 4, w: 'moong dal lentil chilla mint' },
      { k: 'v', t: 'd', txt: '{n} besan chilla with vegetables, and 1 katori curd', f: 110, u: 110, lo: 1, hi: 3, w: 'besan gram flour chickpea chilla curd yogurt' },
      { k: 'v', t: '', txt: '{n} idli with 1 katori sambar', f: 110, u: 60, lo: 2, hi: 5, w: 'idli rice urad lentil sambar tamarind' },
      { k: 'v', t: 'g', txt: '{n} katori vegetable upma', f: 0, u: 150, lo: 1, hi: 4, w: 'upma rava semolina suji wheat' },
      { k: 'v', t: 'gd', txt: '{n} bowl{s} of oats cooked in toned milk, with half a fruit', f: 40, u: 180, lo: 1, hi: 2, w: 'oats milk fruit' },
      { k: 'v', t: '', txt: '{n} plain dosa with 1 katori sambar', f: 110, u: 120, lo: 1, hi: 3, w: 'dosa rice urad lentil sambar' },
      { k: 'v', t: 'gd', txt: '{n} methi thepla with 1 katori curd', f: 90, u: 110, lo: 1, hi: 3, w: 'thepla wheat methi fenugreek curd yogurt' },
      { k: 'v', t: 'g', txt: '{n} katori vegetable daliya', f: 0, u: 150, lo: 1, hi: 4, w: 'daliya broken wheat' },
      { k: 'v', t: 's', txt: 'Tofu bhurji and {n} jowar roti', f: 150, u: 90, lo: 1, hi: 5, w: 'tofu soy jowar sorghum millet' },
      { k: 'v', t: '', txt: '1 katori moong sprouts chaat and {n} fruit{s}', f: 110, u: 70, lo: 1, hi: 2, w: 'sprouts moong fruit' },
      { k: 'e', t: 'g', txt: '2-egg vegetable omelette with {n} slice{s} of whole wheat toast', f: 190, u: 70, lo: 1, hi: 3, w: 'egg omelette bread toast wheat' },
      { k: 'e', t: '', txt: '2 boiled eggs and {n} katori vegetable poha', f: 150, u: 130, lo: 1, hi: 2, w: 'egg poha flattened rice' }
    ],
    M: [
      { k: 'v', t: '', txt: '{n} seasonal fruit{s}, such as guava, apple, orange or papaya', f: 0, u: 70, lo: 1, hi: 2, w: 'fruit guava apple orange papaya' },
      { k: 'v', t: 'd', txt: '1 glass chaas (buttermilk) and {n} fruit{s}', f: 40, u: 70, lo: 1, hi: 2, w: 'chaas buttermilk curd fruit' },
      { k: 'v', t: '', txt: '{n} small handful{s} of roasted chana', f: 0, u: 110, lo: 1, hi: 2, w: 'roasted chana gram chickpea' },
      { k: 'v', t: '', txt: '{n} cup{s} of roasted makhana', f: 0, u: 75, lo: 1, hi: 3, w: 'makhana fox nut lotus seed' },
      { k: 'v', t: 't', txt: '5 soaked almonds and {n} fruit{s}', f: 70, u: 70, lo: 1, hi: 2, w: 'almond nut fruit' },
      { k: 'v', t: '', txt: 'Coconut water and {n} fruit{s}', f: 45, u: 70, lo: 1, hi: 2, w: 'coconut water fruit' },
      { k: 'e', t: '', txt: '{n} boiled egg{s}', f: 0, u: 75, lo: 1, hi: 2, w: 'egg' }
    ],
    L: [
      { k: 'v', t: 'gd', txt: '{n} whole wheat roti, 1 katori dal, 1 katori mixed vegetable sabzi, salad and 1 katori curd', f: 345, u: 80, lo: 1, hi: 6, w: 'roti wheat dal lentil sabzi vegetable salad curd' },
      { k: 'v', t: '', txt: '{n} katori rice, 1 katori rajma, 1 katori sabzi and salad', f: 305, u: 150, lo: 1, hi: 4, w: 'rice rajma kidney beans sabzi salad' },
      { k: 'v', t: '', txt: '{n} jowar or bajra roti, 1 katori dal, 1 katori bhindi or lauki sabzi and salad', f: 255, u: 90, lo: 1, hi: 5, w: 'jowar bajra millet roti dal lentil bhindi okra lauki gourd salad' },
      { k: 'v', t: 'd', txt: '{n} katori rice, 1 katori sambar, 1 katori vegetable poriyal and 1 katori curd', f: 300, u: 150, lo: 1, hi: 4, w: 'rice sambar lentil poriyal vegetable curd' },
      { k: 'v', t: 'gd', txt: '{n} whole wheat roti, 1 katori chole, salad and 1 glass chaas', f: 245, u: 80, lo: 1, hi: 6, w: 'roti wheat chole chickpea salad chaas buttermilk' },
      { k: 'v', t: 'd', txt: '{n} katori moong dal khichdi, 1 katori vegetables and 1 katori curd', f: 190, u: 180, lo: 1, hi: 3, w: 'khichdi rice moong dal lentil vegetables curd' },
      { k: 'v', t: 'gsd', txt: '{n} whole wheat roti, 1 katori soya chunk curry, salad and 1 katori curd', f: 275, u: 80, lo: 1, hi: 6, w: 'roti wheat soya soy chunk salad curd' },
      { k: 'v', t: 'gd', txt: '{n} whole wheat roti, palak paneer (50 g paneer), 1 katori dal and salad', f: 355, u: 80, lo: 1, hi: 6, w: 'roti wheat palak spinach paneer dal lentil salad' },
      { k: 'v', t: 's', txt: '{n} jowar roti, 1 katori tofu and spinach curry, 1 katori dal and salad', f: 305, u: 90, lo: 1, hi: 5, w: 'jowar millet roti tofu soy spinach dal lentil salad' },
      { k: 'e', t: 'g', txt: '{n} whole wheat roti, egg curry (2 eggs), 1 katori sabzi and salad', f: 325, u: 80, lo: 1, hi: 6, w: 'roti wheat egg curry sabzi salad' },
      { k: 'm', t: 'g', txt: '{n} whole wheat roti, chicken curry (100 g chicken), 1 katori sabzi and salad', f: 345, u: 80, lo: 1, hi: 6, w: 'roti wheat chicken curry sabzi salad' },
      { k: 'f', t: '', txt: '{n} katori rice, fish curry (100 g fish), 1 katori vegetables and salad', f: 325, u: 150, lo: 1, hi: 4, w: 'rice fish curry vegetables salad' }
    ],
    E: [
      { k: 'v', t: 'd', txt: 'Tea with less sugar and {n} small handful{s} of roasted chana', f: 40, u: 110, lo: 1, hi: 1, w: 'tea milk roasted chana chickpea' },
      { k: 'v', t: '', txt: '{n} katori sprouts chaat', f: 0, u: 110, lo: 1, hi: 2, w: 'sprouts moong chaat' },
      { k: 'v', t: '', txt: '1 bowl vegetable soup and {n} cup{s} of roasted makhana', f: 70, u: 75, lo: 1, hi: 2, w: 'vegetable soup makhana fox nut' },
      { k: 'v', t: 'p', txt: '{n} fruit{s} and a few roasted peanuts', f: 60, u: 70, lo: 1, hi: 2, w: 'fruit peanut groundnut' },
      { k: 'v', t: '', txt: '{n} pieces steamed besan dhokla', f: 0, u: 40, lo: 2, hi: 5, w: 'dhokla besan gram flour' },
      { k: 'v', t: '', txt: '{n} katori bhel with puffed rice and vegetables (no sev or peanuts)', f: 0, u: 100, lo: 1, hi: 2, w: 'bhel puffed rice murmura vegetables' },
      { k: 'e', t: '', txt: 'Green tea and {n} boiled egg{s}', f: 0, u: 75, lo: 1, hi: 2, w: 'green tea egg' }
    ],
    D: [
      { k: 'v', t: 'g', txt: '{n} whole wheat roti, 1 katori dal, 1 katori sabzi and salad', f: 255, u: 80, lo: 1, hi: 6, w: 'roti wheat dal lentil sabzi salad' },
      { k: 'v', t: 'd', txt: '{n} katori vegetable khichdi and 1 katori curd', f: 90, u: 180, lo: 1, hi: 3, w: 'khichdi rice dal lentil vegetables curd' },
      { k: 'v', t: '', txt: '{n} jowar or ragi roti, 1 katori mixed dal and 1 katori palak sabzi', f: 230, u: 90, lo: 1, hi: 5, w: 'jowar ragi millet roti dal lentil palak spinach' },
      { k: 'v', t: 'gd', txt: 'Paneer tikka (75 g paneer) with grilled vegetables and {n} whole wheat roti', f: 290, u: 80, lo: 1, hi: 6, w: 'paneer tikka vegetables roti wheat curd' },
      { k: 'v', t: 's', txt: 'Tofu and vegetable stir-fry with {n} katori rice', f: 200, u: 150, lo: 1, hi: 4, w: 'tofu soy vegetables rice' },
      { k: 'v', t: '', txt: '{n} besan chilla with 1 katori sabzi and salad', f: 125, u: 110, lo: 2, hi: 4, w: 'besan gram flour chickpea chilla sabzi salad' },
      { k: 'v', t: 'g', txt: '{n} katori vegetable daliya khichdi and salad', f: 25, u: 160, lo: 1, hi: 3, w: 'daliya broken wheat khichdi salad' },
      { k: 'e', t: 'g', txt: 'Egg bhurji (2 eggs), {n} whole wheat roti and 1 katori sabzi', f: 290, u: 80, lo: 1, hi: 6, w: 'egg bhurji roti wheat sabzi' },
      { k: 'm', t: 'gd', txt: 'Tandoori chicken (100 g), 1 katori sabzi, {n} whole wheat roti and salad', f: 305, u: 80, lo: 1, hi: 6, w: 'tandoori chicken curd roti wheat sabzi salad' },
      { k: 'f', t: '', txt: 'Fish curry (100 g fish), {n} katori rice and 1 katori vegetables', f: 300, u: 150, lo: 1, hi: 4, w: 'fish curry rice vegetables' }
    ],
    X: [
      { k: 'v', t: 'd', txt: '{n} glass{es} of milk and 1 banana', f: 105, u: 120, lo: 1, hi: 2, w: 'milk banana' },
      { k: 'v', t: '', txt: '{n} glass{es} of sattu drink (roasted chana flour in water) and 1 banana', f: 105, u: 160, lo: 1, hi: 2, w: 'sattu chana gram banana' },
      { k: 'v', t: 'p', txt: '{n} banana{s} with 1 tablespoon peanut butter', f: 95, u: 105, lo: 1, hi: 2, w: 'banana peanut butter groundnut' },
      { k: 'v', t: 'd', txt: '{n} katori curd with fruit and a spoon of seeds', f: 0, u: 200, lo: 1, hi: 2, w: 'curd yogurt fruit seeds' },
      { k: 'v', t: 't', txt: 'A small handful of mixed nuts and {n} fruit{s}', f: 170, u: 70, lo: 1, hi: 2, w: 'almond cashew walnut nut fruit' },
      { k: 'v', t: '', txt: '{n} katori boiled chana chaat with onion and lemon', f: 0, u: 180, lo: 1, hi: 2, w: 'chana chickpea chaat onion' },
      { k: 'e', t: '', txt: '{n} boiled egg{s} and 1 banana', f: 105, u: 75, lo: 2, hi: 3, w: 'egg banana' }
    ]
  };
  var SLOTS = [['B', 'Breakfast', 0.25], ['M', 'Mid-morning', 0.10], ['L', 'Lunch', 0.30], ['E', 'Evening', 0.10], ['D', 'Dinner', 0.25]];
  // Above about 2,300 kcal a sixth small meal carries the rest, so the main meals stay a normal size.
  function slotsFor(kcal) {
    if (kcal < 2300) return SLOTS;
    var x = Math.min(0.2, (kcal - 2000) / kcal);
    return SLOTS.map(function (s) { return [s[0], s[1], s[2] * (1 - x)]; }).concat([['X', 'After workout or at bedtime', x]]);
  }
  var KINDS = { veg: 'v', jain: 'v', vegan: 'v', egg: 've', nonveg: 'vemf' };
  var AVOID = { dairy: 'd', gluten: 'g', peanut: 'p', treenut: 't', soy: 's' };
  // Words people type in "other", mapped to the tags or kinds they mean.
  var WORDS = { milk: 'd', lactose: 'd', paneer: 'd', curd: 'd', dahi: 'd', cheese: 'd', ghee: 'd', wheat: 'g', atta: 'g', maida: 'g', nuts: 'pt', nut: 'pt', groundnut: 'p',
    soya: 's', eggs: 'E', egg: 'E', fish: 'F', prawn: 'F', prawns: 'F', shellfish: 'F', seafood: 'F', chicken: 'M', mutton: 'M', meat: 'M' };

  function otherWords(s) {
    return String(s || '').toLowerCase().split(/[^a-z]+/).filter(function (w) { return w.length >= 3; });
  }
  function allowed(d, o) {
    if (KINDS[o.diet].indexOf(d.k) < 0) return false;
    if (o.diet === 'vegan' && d.t.indexOf('d') >= 0) return false;
    if (o.avoid.egg && d.k === 'e') return false;
    if (o.avoid.seafood && d.k === 'f') return false;
    for (var a in AVOID) if (o.avoid[a] && d.t.indexOf(AVOID[a]) >= 0) return false;
    var words = otherWords(o.other), hay = (d.txt + ' ' + d.w).toLowerCase();
    for (var i = 0; i < words.length; i++) {
      var w = words[i], map = WORDS[w];
      if (map) {
        for (var j = 0; j < map.length; j++) {
          var c = map[j];
          if (c === 'E' && d.k === 'e') return false;
          if (c === 'F' && d.k === 'f') return false;
          if (c === 'M' && d.k === 'm') return false;
          if (c === c.toLowerCase() && d.t.indexOf(c) >= 0) return false;
        }
      }
      if (hay.indexOf(w.replace(/s$/, '')) >= 0) return false;
    }
    return true;
  }
  var FALLBACK = {
    B: { k: 'v', t: '', txt: 'A breakfast you can eat with a protein food and {n} katori of a grain that suits you', f: 100, u: 130, lo: 1, hi: 3 },
    M: { k: 'v', t: '', txt: '{n} seasonal fruit{s}', f: 0, u: 70, lo: 1, hi: 2 },
    L: { k: 'v', t: '', txt: 'Vegetables, a protein food you can eat and {n} katori of a grain that suits you', f: 250, u: 150, lo: 1, hi: 4 },
    E: { k: 'v', t: '', txt: '{n} seasonal fruit{s}', f: 0, u: 70, lo: 1, hi: 2 },
    D: { k: 'v', t: '', txt: 'Vegetables, a protein food you can eat and {n} katori of a grain that suits you', f: 220, u: 150, lo: 1, hi: 4 },
    X: { k: 'v', t: '', txt: '{n} seasonal fruit{s} and a food with protein that suits you', f: 100, u: 70, lo: 1, hi: 3 }
  };

  function portions(d, kcal) { return Math.max(d.lo, Math.min(d.hi, Math.round((kcal - d.f) / d.u))); }
  // target: the slot's calories. For big eaters, keep to dishes whose largest portion can reach it, so the day isn't left short.
  function pick(key, o, n, target) {
    var list = DISHES[key].filter(function (d) { return allowed(d, o); });
    if (!list.length) return { d: FALLBACK[key], fb: true };
    if (target) {
      var big = list.filter(function (d) { return d.f + d.hi * d.u >= target * 0.75; });
      if (big.length) list = big;
      else list = [list.reduce(function (a, d) { return d.f + d.hi * d.u > a.f + a.hi * a.u ? d : a; })];
    }
    return { d: list[n % list.length], fb: false };
  }
  function nudge(meals, kcal) {
    var order = meals.map(function (m, i) { return i; }).sort(function (a, b) { return meals[b].d.u - meals[a].d.u; });
    for (var tries = 0; tries < 40; tries++) {
      var gap = kcal - total(meals);
      if (Math.abs(gap) <= kcal * 0.05) return;
      var moved = false;
      for (var k = 0; k < order.length && !moved; k++) {
        var m = meals[order[(k + tries) % order.length]];
        if (gap > 0 && m.n < m.d.hi && m.d.u <= gap * 1.5) { m.n++; moved = true; }
        else if (gap < 0 && m.n > m.d.lo && m.d.u <= -gap * 1.5) { m.n--; moved = true; }
      }
      if (!moved) return;
    }
  }
  // One day's meals for a calorie target. day 0 to 6 rotates the dishes.
  function day(kcal, o, dayNo) {
    var meals = slotsFor(kcal).map(function (s, si) {
      var p = pick(s[0], o, dayNo * (si + 2) + si, kcal * s[2]);
      return { slot: s[1], d: p.d, n: portions(p.d, kcal * s[2]), fallback: p.fb };
    });
    nudge(meals, kcal);
    // Still short: add small extra meals, up to seven in the day, so very active people get enough food.
    var gap = kcal - total(meals), used = meals.length === 6 ? 1 : 0;
    while (gap > kcal * 0.05 && meals.length < 7) {
      var p = pick('X', o, dayNo + used * 3);
      if (used && meals.some(function (m) { return m.d === p.d; })) p = pick('X', o, dayNo + used * 3 + 1);
      meals.push({ slot: used ? 'Extra snack, any time' : 'After workout or at bedtime', d: p.d, n: portions(p.d, gap), fallback: p.fb });
      used++;
      nudge(meals, kcal);
      gap = kcal - total(meals);
    }
    meals.forEach(function (m) { m.kcal = m.d.f + m.n * m.d.u; m.text = m.d.txt.replace('{n}', m.n).replace('{s}', m.n === 1 ? '' : 's').replace('{es}', m.n === 1 ? '' : 'es'); });
    var t = total(meals);
    return { meals: meals, kcal: t, short: t < kcal * 0.9 };
  }
  function total(meals) { return meals.reduce(function (a, m) { return a + m.d.f + m.n * m.d.u; }, 0); }

  // ---------------------------------------------------------------- numbers
  function bmr(sex, kg, cm, age) { var b = 10 * kg + 6.25 * cm - 5 * age; return sex === 'female' ? b - 161 : b + 5; }
  var ACT = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very: 1.9 };
  function r10(x) { return Math.round(x / 10) * 10; }
  function indiaCat(b) { return b < 18.5 ? 'Underweight' : b < 23 ? 'Normal' : b < 25 ? 'Overweight' : 'Obese'; }

  // The whole plan as data. Returns { stop } when a plan isn't safe to give.
  function plan(o) {
    var m = o.cm / 100, bmi = o.kg / (m * m), cat = indiaCat(bmi);
    var res = { bmi: bmi, cat: cat, lowKg: 18.5 * m * m, highKg: 22.9 * m * m, notes: [], doctor: [] };
    if (o.age < 18) { res.stop = 'teen'; return res; }
    if (o.sex === 'female' && o.preg) { res.stop = 'preg'; return res; }
    var goal = o.goal === 'auto' ? (bmi < 18.5 ? 'gain' : bmi >= 23 || o.bfHigh ? 'lose' : 'keep') : o.goal;
    if (goal === 'lose' && bmi < 18.5) { goal = 'gain'; res.notes.push('Your BMI is under 18.5, so this plan helps you gain weight safely instead of losing it.'); }
    else if (goal === 'lose' && bmi < 20 && !o.bfHigh) { goal = 'keep'; res.notes.push('Your weight is already at the low end of the healthy range, so this plan keeps your weight steady and builds fitness.'); }
    if (goal === 'gain' && bmi >= 23) { goal = 'keep'; res.notes.push('Your BMI is already ' + bmi.toFixed(1) + ', so this plan keeps your weight steady and builds muscle instead of adding weight.'); }
    res.goal = goal;
    var b = bmr(o.sex, o.kg, o.cm, o.age), tdee = b * (ACT[o.act] || 1.2);
    var floor = o.sex === 'female' ? 1200 : 1500, kcal = tdee, deficit = 0;
    if (goal === 'lose') {
      var cap = bmi < 23 ? 250 : 500;
      deficit = Math.max(0, Math.min(cap, tdee - floor));
      if (cap < 500) res.notes.push('Your weight is already in the healthy range for Indian adults, so this plan loses weight gently, at about 0.25 kg a week.');
      kcal = tdee - deficit;
      res.weekly = deficit * 7 / 7700;
      res.firstKg = o.kg * 0.95;
      res.firstWeeks = res.weekly > 0.05 ? Math.ceil((o.kg - res.firstKg) / res.weekly) : null;
      if (deficit < 250) res.notes.push('Your body already needs close to the lowest intake we suggest, so eating less isn\u2019t the safe lever for you. Your plan leans on walking and strength work instead.');
    } else if (goal === 'gain') {
      kcal = tdee + (bmi < 17 ? 400 : 300);
      res.weekly = (kcal - tdee) * 7 / 7700;
      res.firstKg = Math.min(o.kg * 1.05, res.lowKg > o.kg ? res.lowKg : o.kg * 1.05);
    }
    res.tdee = r10(tdee); res.kcal = r10(kcal); res.floor = floor;
    var ref = goal === 'lose' ? Math.min(o.kg, res.highKg) : o.kg;
    var pTop = (goal === 'keep' ? 1.0 : 1.2) + ({ active: 0.2, very: 0.4 }[o.act] || 0);
    res.protein = o.cond.kidney ? null : [Math.round(ref * (o.act === 'active' || o.act === 'very' ? 1.0 : 0.8)), Math.round(ref * pTop)];
    if (bmi < 16) res.doctor.push('Your BMI is very low. Please see a doctor before changing how you eat, to rule out a health cause.');
    if (bmi >= 32.5) res.doctor.push('At a BMI of ' + bmi.toFixed(1) + ', a doctor can check your blood sugar, blood pressure and joints, and tell you which exercise is safe to start with.');
    if (o.cond.diabetes) res.doctor.push('With diabetes, eating less or exercising more can drop your blood sugar, especially with insulin or sugar tablets. Ask your doctor before you start.');
    if (o.cond.heart) res.doctor.push('With a heart condition or chest pain on effort, get your doctor\u2019s OK before starting any exercise.');
    if (o.cond.bp) res.doctor.push('With high blood pressure, cut down on salt, pickles and packaged snacks, and keep taking your medicines as prescribed.');
    if (o.cond.kidney) res.doctor.push('With kidney disease, protein, salt and fluid needs change. Follow your doctor or dietitian for those, so this plan leaves out a protein target.');
    if (o.cond.thyroid) res.doctor.push('With a thyroid condition, keep taking your medicine on time, and ask your doctor before making a big change in weight.');
    if (o.cond.pcos) res.doctor.push('With PCOS, small steady weight loss and regular exercise usually help. Your doctor can tell you what suits you.');
    if (o.cond.other) res.doctor.push('You take regular medicines or have another condition, so check this plan with your doctor first.');
    if (o.age >= 60) res.doctor.push('After 60, a quick check-up before starting a new exercise plan is a good idea.');
    res.days = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return day(res.kcal, o, i); });
    res.fallback = res.days[0].meals.some(function (x) { return x.fallback; });
    res.workout = workout(o, goal, bmi);
    return res;
  }

  // ---------------------------------------------------------------- workouts
  // Moves by id. avoid: injuries that should skip the move. swap: the gentler move to do instead.
  var LIB = {
    sit: { n: 'Sit-to-stand from a chair', how: 'Sit, then stand up without using your hands, and sit back down slowly.', avoid: ['knee'], swap: 'slr' },
    chairsq: { n: 'Squat to a chair', how: 'Feet hip-width apart, sit your hips back until you just touch the chair, then stand up again without sitting down.', avoid: ['knee'], swap: 'slr' },
    squat: { n: 'Bodyweight squat', how: 'Feet shoulder-width apart, sit your hips back and down as far as feels comfortable, chest up, then stand.', avoid: ['knee'], swap: 'slr' },
    psquat: { n: 'Pause squat', how: 'Squat down, hold still for 2 seconds at the bottom, then stand up with control.', avoid: ['knee'], swap: 'slr' },
    lunge: { n: 'Reverse lunge', how: 'Step one foot back and lower until both knees bend close to a right angle, then push back up. Hold a wall if you wobble.', avoid: ['knee', 'ankle'], swap: 'clam' },
    wall: { n: 'Wall push-up', how: 'Hands on a wall at chest height, bend your elbows to bring your chest close, then push back.', avoid: ['shoulder', 'wrist'], swap: null },
    incline: { n: 'Incline push-up', how: 'Hands on a sturdy table or kitchen counter, body straight, lower your chest towards it, then push back.', avoid: ['shoulder', 'wrist'], swap: null },
    kneepu: { n: 'Push-up on your knees', how: 'Hands under your shoulders, knees on a folded towel, body straight from knees to head. Lower your chest, then push up.', avoid: ['shoulder', 'wrist'], swap: null },
    pushup: { n: 'Push-up', how: 'Hands under your shoulders, body straight from heels to head. Lower your chest close to the floor, then push up. Drop to your knees once your hips sag.', avoid: ['shoulder', 'wrist'], swap: null },
    bridge: { n: 'Glute bridge', how: 'Lie on your back, knees bent, and lift your hips until your body is straight from knees to shoulders.', avoid: [], swap: null },
    mbridge: { n: 'Glute bridge march', how: 'Hold a glute bridge, then lift one foot a few centimetres and put it down, then the other, keeping your hips level.', avoid: [], swap: null },
    sbridge: { n: 'Single-leg glute bridge', how: 'Lie on your back with one foot on the floor and the other leg straight. Lift your hips using the bent leg, then lower slowly.', avoid: [], swap: null },
    bird: { n: 'Bird-dog', how: 'On hands and knees, reach one arm forward and the opposite leg back, hold 2 seconds, then switch.', avoid: ['wrist', 'knee', 'shoulder'], swap: 'bug' },
    kplank: { n: 'Plank on your knees', how: 'Forearms on the floor, body straight from knees to head. Breathe normally.', avoid: ['back', 'shoulder', 'wrist', 'neck', 'knee'], swap: 'bug' },
    plank: { n: 'Forearm plank', how: 'Forearms on the floor, body straight from heels to head, tummy tight. Breathe normally.', avoid: ['back', 'shoulder', 'wrist', 'neck'], swap: 'bug' },
    kside: { n: 'Side plank on your knees', how: 'Lie on your side on one forearm, knees bent, and lift your hips so your body is straight from knees to head.', avoid: ['back', 'shoulder', 'neck', 'knee'], swap: 'bug' },
    side2: { n: 'Side plank', how: 'Lie on your side on one forearm, legs straight, and lift your hips so your body is straight from feet to head.', avoid: ['back', 'shoulder', 'neck', 'wrist'], swap: 'bug' },
    climb: { n: 'Slow mountain climber', how: 'In a high plank, bring one knee towards your chest, put it back, then the other. Keep it slow and your hips low.', avoid: ['back', 'shoulder', 'wrist', 'knee'], swap: 'march' },
    calf: { n: 'Calf raise', how: 'Hold a wall or chair, rise up on your toes, then lower slowly.', avoid: ['ankle'], swap: null },
    scalf: { n: 'Single-leg calf raise', how: 'Hold a wall, stand on one foot, rise up on your toes, then lower slowly.', avoid: ['ankle'], swap: null },
    side: { n: 'Side-lying leg raise', how: 'Lie on your side and lift your top leg a little, toes pointing forward, then lower.', avoid: [], swap: null },
    // gym
    glegp: { n: 'Leg press machine', how: 'Feet hip-width on the plate. Lower until your knees bend to about a right angle, then press away without locking your knees.', avoid: ['knee'], swap: 'gabd' },
    gchest: { n: 'Chest press machine', how: 'Sit with the handles at chest height. Press forward until your arms are almost straight, then return slowly.', avoid: ['shoulder', 'wrist'], swap: null },
    gpull: { n: 'Lat pulldown', how: 'Sit tall, grip the bar a little wider than your shoulders and pull it to your upper chest, then let it rise slowly.', avoid: ['shoulder', 'neck'], swap: 'grow' },
    grow: { n: 'Seated cable row', how: 'Sit tall, pull the handle to your belly and squeeze your shoulder blades together, then return slowly.', avoid: ['shoulder'], swap: null },
    gbridge: { n: 'Hip thrust machine or glute bridge', how: 'Upper back on the bench or floor, drive your hips up until your body is straight from knees to shoulders, then lower slowly.', avoid: [], swap: null },
    gcurl: { n: 'Leg curl machine', how: 'Pad just above your heels. Curl your heels towards you, then lower slowly.', avoid: ['knee'], swap: 'gabd' },
    gabd: { n: 'Hip abduction machine', how: 'Sit tall and push your knees out against the pads, then return slowly.', avoid: [], swap: null },
    gcalf: { n: 'Calf raise machine', how: 'Rise up onto your toes as high as you can, pause, then lower slowly.', avoid: ['ankle'], swap: null },
    ggob: { n: 'Goblet squat', how: 'Hold one dumbbell against your chest. Sit your hips back and down with your chest up, then stand.', avoid: ['knee'], swap: 'glegp' },
    gdbp: { n: 'Dumbbell bench press', how: 'Lie on a flat bench, dumbbells over your chest. Lower them to the sides of your chest, then press up.', avoid: ['shoulder', 'wrist'], swap: 'gchest' },
    gdbrow: { n: 'One-arm dumbbell row', how: 'One hand and knee on a bench, back flat. Pull the dumbbell to your hip, then lower slowly.', avoid: ['shoulder'], swap: null },
    grdl: { n: 'Dumbbell Romanian deadlift', how: 'Soft knees, back flat. Push your hips back and slide the dumbbells down your thighs to just below the knee, then stand.', avoid: ['back'], swap: 'gcurl' },
    gohp: { n: 'Seated dumbbell shoulder press', how: 'Sit with back support, dumbbells at shoulder height. Press up until your arms are almost straight, then lower.', avoid: ['shoulder', 'neck'], swap: null },
    glunge: { n: 'Dumbbell walking lunge', how: 'Hold a dumbbell in each hand and step forward into a lunge, then bring the back foot through into the next step.', avoid: ['knee', 'ankle'], swap: 'gabd' },
    gbsq: { n: 'Barbell back squat', how: 'Bar on your upper back, not your neck. Sit down between your heels with a flat back, then stand. Learn it with an empty bar first.', avoid: ['knee', 'back', 'neck', 'shoulder'], swap: 'glegp' },
    gbench: { n: 'Barbell bench press', how: 'Eyes under the bar, feet flat. Lower the bar to your lower chest, then press up. Use a spotter or safety bars.', avoid: ['shoulder', 'wrist'], swap: 'gchest' },
    gapull: { n: 'Assisted pull-up', how: 'Use the assisted pull-up machine or a band. Pull your chin over the bar, then lower slowly.', avoid: ['shoulder', 'neck', 'wrist'], swap: 'grow' },
    gpullup: { n: 'Pull-up', how: 'Hang from the bar, pull your chin over it, then lower all the way with control. Use a band if you can\u2019t do the reps.', avoid: ['shoulder', 'neck', 'wrist'], swap: 'grow' },
    gknee: { n: 'Hanging knee raise', how: 'Hang from a bar and bring your knees up towards your chest without swinging, then lower slowly.', avoid: ['shoulder', 'back', 'wrist'], swap: 'bug' },
    // yoga
    ybreath: { n: 'Slow belly breathing', how: 'Sit tall. Breathe in through your nose for 4 counts, let your belly rise, then breathe out for 6 counts.', avoid: [], swap: null },
    ymount: { n: 'Mountain pose with arm raise (Tadasana)', how: 'Stand tall, feet together. Breathe in and raise your arms overhead, breathe out and lower them.', avoid: [], swap: null },
    ycatcow: { n: 'Cat-cow', how: 'On hands and knees, breathe in and let your belly drop, breathe out and round your back up.', avoid: ['wrist', 'knee'], swap: 'yseatcc' },
    yseatcc: { n: 'Seated cat-cow on a chair', how: 'Sit on a chair, hands on your knees. Breathe in and lift your chest, breathe out and round your back.', avoid: [], swap: null },
    ywar2: { n: 'Warrior II (Virabhadrasana II)', how: 'Feet wide, front knee bent over the ankle, arms out at shoulder height. Look over your front hand.', avoid: ['knee'], swap: 'yside' },
    yside: { n: 'Standing side stretch', how: 'Stand tall, raise one arm and lean gently to the other side, then switch.', avoid: [], swap: null },
    ytree: { n: 'Tree pose with a hand on the wall (Vrikshasana)', how: 'Stand on one leg and rest the other foot on your calf or inner thigh, never on the knee. Switch sides.', avoid: ['ankle', 'knee'], swap: null },
    ybridge: { n: 'Bridge pose (Setu bandhasana)', how: 'Lie on your back, knees bent, and lift your hips. Keep your head still and your weight off your neck.', avoid: ['neck'], swap: 'ylegs' },
    ylegs: { n: 'Legs up the wall', how: 'Lie on your back with your legs resting up a wall. Breathe slowly.', avoid: [], swap: null },
    ychild: { n: 'Child\u2019s pose (Balasana)', how: 'Kneel, sit back on your heels and fold forward, arms stretched ahead. Breathe into your back.', avoid: ['knee'], swap: 'yknees' },
    yknees: { n: 'Knees to chest', how: 'Lie on your back and hug both knees gently towards your chest.', avoid: [], swap: null },
    ytwist: { n: 'Lying twist', how: 'Lie on your back, knees bent, and let both knees fall gently to one side, then the other.', avoid: ['back'], swap: 'yknees' },
    ycobra: { n: 'Low cobra (Bhujangasana)', how: 'Lie on your front, hands under your shoulders. Lift your chest a little using your back, not your arms.', avoid: ['back', 'neck'], swap: 'ypelvic' },
    ypelvic: { n: 'Pelvic tilt', how: 'Lie on your back, knees bent. Gently press your lower back into the floor, then release.', avoid: [], swap: null },
    ysun: { n: 'Slow sun salutation (Surya namaskar)', how: 'Move through the 12 steps slowly, one breath a step. Bend your knees in the forward folds.', avoid: ['wrist', 'shoulder', 'back', 'knee'], swap: 'yhalfsun' },
    ysunb: { n: 'Sun salutation with chair pose and warrior I', how: 'A longer sun salutation: add chair pose at the start and warrior I on each side. One breath a movement.', avoid: ['wrist', 'shoulder', 'back', 'knee'], swap: 'yhalfsun' },
    yhalfsun: { n: 'Standing half sun salutation', how: 'Reach up, hinge forward with a flat back to rest your hands on your thighs, then rise. No floor work.', avoid: [], swap: null },
    ytri: { n: 'Triangle pose (Trikonasana)', how: 'Feet wide, front toes out. Reach forward, then tip your hand down to your shin and your other arm up.', avoid: [], swap: null },
    yboat: { n: 'Boat pose with knees bent (Navasana)', how: 'Sit, lean back a little with a straight back and lift your feet, knees bent. Hold the back of your thighs if needed.', avoid: ['back', 'neck'], swap: 'bug' },
    ychair: { n: 'Chair pose (Utkatasana)', how: 'Feet together, bend your knees as if sitting back in a chair, arms up beside your ears.', avoid: ['knee'], swap: null },
    ywar3: { n: 'Warrior III with hands on a wall', how: 'Hands on a wall, hinge forward and lift one leg back until your body makes a T. Switch sides.', avoid: ['ankle', 'back'], swap: null },
    ydog: { n: 'Downward dog (Adho mukha svanasana)', how: 'Hands and feet on the floor, hips high, knees soft. Press the floor away and lengthen your back.', avoid: ['wrist', 'shoulder', 'bp'], swap: 'ywalldog' },
    ywalldog: { n: 'Wall dog', how: 'Hands on a wall at hip height, walk back and hinge until your back is flat and arms are straight.', avoid: ['shoulder'], swap: null },
    ypigeon: { n: 'Pigeon pose (Kapotasana prep)', how: 'Front shin across the mat, back leg straight behind. Stay upright or fold forward gently.', avoid: ['knee'], swap: 'yfig4' },
    yfig4: { n: 'Figure-four stretch on your back', how: 'Lie on your back, cross one ankle over the other knee and pull the legs gently towards you.', avoid: [], swap: null },
    ycres: { n: 'Crescent lunge (Anjaneyasana)', how: 'Step into a lunge, back heel up, and raise your arms overhead. Keep the front knee over the ankle.', avoid: ['knee', 'ankle'], swap: 'yfig4' },
    yrest: { n: 'Final rest (Shavasana)', how: 'Lie on your back, arms by your sides, and breathe slowly. Let your body go heavy.', avoid: [], swap: null }
  };
  // Gentler moves used only as swaps, with their own reps.
  var SWAPS = {
    slr: { n: 'Straight leg raise', how: 'Lie on your back, one knee bent. Lift the straight leg to the height of the bent knee, then lower slowly.', reps: ['8 each side', '10 each side', '12 each side', '12 each side'], avoid: ['back'] },
    bug: { n: 'Dead bug', how: 'Lie on your back with knees bent above your hips. Slowly lower one heel to the floor and back, keeping your lower back flat.', reps: ['6 each side', '8 each side', '10 each side', '10 each side'], avoid: [] },
    clam: { n: 'Clamshell', how: 'Lie on your side, knees bent and together. Keep your feet touching and open the top knee, then lower it slowly.', reps: ['10 each side', '12 each side', '15 each side', '15 each side'], avoid: [] },
    march: { n: 'Standing knee march', how: 'March on the spot, lifting each knee to hip height and swinging your arms.', reps: ['30 seconds', '40 seconds', '45 seconds', '60 seconds'], avoid: [] }
  };
  function e(a) { return a.map(function (x) { return x + ' each side'; }); }
  function s(a) { return a.map(function (x) { return x + ' seconds'; }); }
  function es(a) { return a.map(function (x) { return x + ' seconds each side'; }); }
  function st(a) { return a.map(String); }
  function b(a) { return a.map(function (x) { return x + ' breaths'; }); }
  function be(a) { return a.map(function (x) { return x + ' breaths each side'; }); }
  function sr(a) { return a.map(function (x) { return x + ' slow rounds'; }); }
  function rp(a) { return a.map(function (x) { return x + ' reps'; }); }
  // One plan per type and starting level. walk: cardio minutes a session for weeks 1 to 4.
  // work: rounds (home), sets (gym) or minutes a session (yoga) for weeks 1 to 4. moves: [id, reps for weeks 1 to 4].
  var TYPES = {
    home: [
      { name: 'Starter', fit: 'someone who mostly sits', walk: [15, 20, 25, 30], work: [2, 2, 3, 3], days: 2, moves: [
        ['sit', st([8, 10, 12, 12])], ['wall', st([8, 10, 12, 15])], ['bridge', st([10, 12, 15, 15])], ['bird', e([6, 8, 10, 10])],
        ['kplank', s([15, 20, 30, 30])], ['calf', st([10, 12, 15, 15])], ['side', e([8, 10, 12, 12])]] },
      { name: 'Building', fit: 'someone who exercises 1 to 3 days a week', walk: [20, 25, 30, 30], work: [2, 3, 3, 3], days: 2, moves: [
        ['chairsq', st([10, 12, 12, 15])], ['incline', st([8, 10, 12, 12])], ['bridge', st([12, 15, 15, 20])], ['bird', e([8, 10, 10, 12])],
        ['kplank', s([20, 30, 40, 45])], ['calf', st([12, 15, 15, 20])], ['side', e([10, 12, 12, 15])]] },
      { name: 'Moderate', fit: 'someone who exercises 3 to 5 days a week', walk: [30, 35, 40, 45], work: [3, 3, 3, 4], days: 3, moves: [
        ['squat', st([10, 12, 15, 15])], ['kneepu', st([6, 8, 10, 12])], ['lunge', e([6, 8, 8, 10])], ['mbridge', e([6, 8, 10, 10])],
        ['plank', s([20, 30, 40, 45])], ['kside', es([15, 20, 25, 30])], ['calf', st([15, 15, 20, 20])]] },
      { name: 'Active', fit: 'someone who trains hard most days', walk: [35, 40, 45, 45], work: [3, 3, 4, 4], days: 3, intervals: 'walk very fast or jog for 1 minute, then walk easy for 2 minutes, and repeat', hiit: 6, moves: [
        ['squat', st([15, 15, 20, 20])], ['pushup', st([8, 10, 12, 12])], ['lunge', e([10, 10, 12, 12])], ['sbridge', e([8, 10, 10, 12])],
        ['plank', s([30, 40, 45, 60])], ['side2', es([20, 25, 30, 30])], ['climb', e([10, 12, 14, 16])]] },
      { name: 'Advanced', fit: 'someone with a physical job who also trains', walk: [40, 45, 50, 50], work: [3, 4, 4, 4], days: 3, intervals: 'jog for 2 minutes, then walk for 1 minute, and repeat', hiit: 8, moves: [
        ['psquat', st([12, 15, 15, 20])], ['pushup', st([12, 15, 15, 20])], ['lunge', e([12, 12, 15, 15])], ['sbridge', e([12, 12, 15, 15])],
        ['plank', s([45, 60, 60, 75])], ['side2', es([30, 40, 45, 45])], ['climb', e([16, 20, 20, 24])], ['scalf', e([10, 12, 15, 15])]] }
    ],
    gym: [
      { name: 'Starter', fit: 'someone new to the gym who mostly sits', walk: [15, 20, 25, 30], work: [1, 2, 2, 2], days: 2, moves: [
        ['glegp', rp([12, 12, 12, 12])], ['gchest', rp([12, 12, 12, 12])], ['gpull', rp([12, 12, 12, 12])], ['gbridge', rp([12, 12, 15, 15])],
        ['gcurl', rp([12, 12, 12, 12])], ['gcalf', rp([12, 15, 15, 15])], ['kplank', s([15, 20, 30, 30])]] },
      { name: 'Building', fit: 'someone who exercises 1 to 3 days a week', walk: [20, 25, 30, 30], work: [2, 2, 3, 3], days: 2, moves: [
        ['ggob', rp([10, 12, 12, 12])], ['gchest', rp([10, 12, 12, 12])], ['gpull', rp([10, 12, 12, 12])], ['grow', rp([10, 12, 12, 12])],
        ['grdl', rp([10, 10, 12, 12])], ['gcalf', rp([12, 15, 15, 15])], ['plank', s([20, 30, 40, 45])]] },
      { name: 'Moderate', fit: 'someone who exercises 3 to 5 days a week', walk: [20, 25, 25, 30], work: [3, 3, 3, 3], days: 3, moves: [
        ['ggob', rp([10, 10, 12, 12])], ['gdbp', rp([8, 10, 10, 12])], ['gpull', rp([8, 10, 10, 12])], ['gdbrow', e([10, 10, 12, 12])],
        ['grdl', rp([8, 10, 10, 12])], ['glunge', e([8, 8, 10, 10])], ['plank', s([30, 40, 45, 45])]] },
      { name: 'Active', fit: 'someone who trains hard most days', walk: [25, 25, 30, 30], work: [3, 3, 4, 4], days: 3, intervals: 'go hard on the bike or cross-trainer for 1 minute, then easy for 2 minutes, and repeat', moves: [
        ['gbsq', rp([8, 8, 10, 10])], ['gdbp', rp([8, 10, 10, 12])], ['gapull', rp([6, 8, 8, 10])], ['gdbrow', e([8, 10, 10, 12])],
        ['grdl', rp([8, 8, 10, 10])], ['gohp', rp([8, 10, 10, 12])], ['side2', es([20, 25, 30, 30])]] },
      { name: 'Advanced', fit: 'someone with a physical job who also trains', walk: [25, 30, 30, 30], work: [3, 4, 4, 4], days: 4, intervals: 'go hard on the bike or cross-trainer for 1 minute, then easy for 1 minute, and repeat', moves: [
        ['gbsq', rp([6, 8, 8, 8])], ['gbench', rp([6, 8, 8, 8])], ['gpullup', rp([5, 6, 8, 8])], ['grdl', rp([8, 8, 10, 10])],
        ['gohp', rp([6, 8, 8, 10])], ['glunge', e([10, 10, 12, 12])], ['gknee', rp([8, 10, 12, 12])]] }
    ],
    yoga: [
      { name: 'Starter', fit: 'someone who mostly sits and is new to yoga', walk: [15, 20, 25, 30], work: [15, 15, 20, 20], days: 3, moves: [
        ['ybreath', ['2 minutes', '2 minutes', '3 minutes', '3 minutes']], ['ymount', b([5, 5, 6, 8])], ['ycatcow', b([5, 6, 8, 8])], ['ybridge', b([3, 3, 4, 5])],
        ['ychild', b([5, 5, 6, 8])], ['ytwist', be([3, 4, 5, 5])], ['yrest', ['3 minutes', '3 minutes', '5 minutes', '5 minutes']]] },
      { name: 'Building', fit: 'someone who exercises 1 to 3 days a week', walk: [20, 25, 30, 30], work: [20, 20, 25, 25], days: 3, moves: [
        ['ybreath', ['2 minutes', '3 minutes', '3 minutes', '3 minutes']], ['ycatcow', b([6, 8, 8, 10])], ['ywar2', be([3, 4, 5, 5])], ['ytree', be([3, 4, 5, 6])],
        ['ybridge', b([4, 5, 5, 6])], ['ycobra', b([3, 4, 4, 5])], ['ychild', b([6, 6, 8, 8])]] },
      { name: 'Moderate', fit: 'someone who exercises 3 to 5 days a week', walk: [30, 35, 40, 45], work: [25, 30, 30, 35], days: 3, moves: [
        ['ysun', sr([3, 4, 5, 6])], ['ywar2', be([5, 5, 6, 8])], ['ytri', be([4, 5, 5, 6])], ['ytree', be([5, 6, 8, 8])],
        ['ybridge', b([5, 6, 6, 8])], ['yboat', b([3, 4, 5, 5])], ['ychild', b([6, 8, 8, 8])]] },
      { name: 'Active', fit: 'someone who trains hard most days', walk: [35, 40, 45, 45], work: [30, 35, 40, 40], days: 4, intervals: 'walk very fast or jog for 1 minute, then walk easy for 2 minutes, and repeat', moves: [
        ['ysun', sr([6, 8, 8, 10])], ['ychair', b([5, 6, 6, 8])], ['ywar3', be([3, 4, 5, 5])], ['ydog', b([5, 6, 8, 8])],
        ['kside', be([3, 4, 5, 5])], ['yboat', b([5, 6, 6, 8])], ['ypigeon', be([6, 8, 8, 10])]] },
      { name: 'Advanced', fit: 'someone with a physical job who also trains', walk: [40, 45, 50, 50], work: [40, 45, 45, 50], days: 4, intervals: 'jog for 2 minutes, then walk for 1 minute, and repeat', moves: [
        ['ysunb', sr([5, 6, 8, 8])], ['ywar3', be([5, 6, 6, 8])], ['ycres', be([5, 6, 8, 8])], ['side2', be([5, 6, 6, 8])],
        ['yboat', b([6, 8, 8, 10])], ['ypigeon', be([8, 10, 10, 12])], ['yrest', ['5 minutes', '5 minutes', '5 minutes', '5 minutes']]] }
    ]
  };
  var LEVELS = TYPES.home;
  var LVL = { sedentary: 0, light: 1, moderate: 2, active: 3, very: 4 };
  var INJ = { back: 'lower back', knee: 'knee', shoulder: 'shoulder', neck: 'neck', wrist: 'wrist', ankle: 'ankle or foot' };

  function workout(o, goal, bmi) {
    var inj = o.inj, hurt = Object.keys(INJ).filter(function (k) { return inj[k]; });
    var type = TYPES[o.where] ? o.where : 'home';
    var w = { type: type, hurt: hurt.map(function (k) { return INJ[k]; }), pain: !!o.pain, notes: [] };
    var lv = LVL[o.act] || 0;
    if (bmi >= 32.5 && lv > 1) { lv = 1; w.notes.push('At a BMI of ' + bmi.toFixed(1) + ', this plan starts one step gentler on your knees and back, even though you\u2019re active. Move up once walking and these moves feel easy.'); }
    else if (o.age >= 60 && lv > 2) { lv = 2; w.notes.push('After 60, this plan keeps to the Moderate level with no jogging. Move up once your doctor is happy and these moves feel easy.'); }
    var L = TYPES[type][lv];
    w.level = lv; w.levelName = L.name; w.fit = L.fit;
    w.walkDays = 5;
    w.walk = goal === 'gain' ? L.walk.map(function (x) { return Math.min(x, 25); }) : L.walk.slice();
    var lowImpact = inj.knee || inj.ankle;
    w.cardio = type === 'gym' ? (lowImpact ? 'Stationary bike, cross-trainer or swimming' : 'Treadmill walk on a slight slope, cross-trainer or cycle, at a pace where you can talk but not sing') :
      lowImpact ? 'Cycling (stationary or outdoors), swimming, or walking on flat ground if it stays pain-free' : 'Brisk walking, fast enough that you can talk but not sing';
    w.intervals = L.intervals && goal !== 'gain' ? (lowImpact && type !== 'gym' ? 'pedal or swim hard for 1 minute, then easy for 2 minutes, and repeat' : L.intervals) : null;
    // HIIT: the hardest end of Home only. Never below Active, never with a knee, ankle or back injury or a heart condition.
    w.hiit = type === 'home' && L.hiit && goal !== 'gain' && !inj.knee && !inj.ankle && !inj.back && !(o.cond && o.cond.heart) ? L.hiit : 0;
    if (o.pain) { w.moves = []; w.strengthDays = 0; w.hiit = 0; return w; }
    var flags = {}; Object.keys(inj).forEach(function (k) { flags[k] = inj[k]; });
    if (o.cond && o.cond.bp) flags.bp = true;
    var used = {};
    function okMove(m) { return !(m.avoid || []).some(function (a) { return flags[a]; }); }
    w.moves = [];
    L.moves.forEach(function (pair) {
      var mv = LIB[pair[0]];
      if (okMove(mv) && !used[pair[0]]) { used[pair[0]] = 1; w.moves.push({ n: mv.n, how: mv.how, reps: pair[1] }); return; }
      // follow the swap chain to the first move this person can do and doesn't already have
      var id = mv.swap, hops = 0;
      while (id && hops++ < 4) {
        var sw = SWAPS[id] || LIB[id];
        if (okMove(sw) && !used[id]) { used[id] = 1; w.moves.push({ n: sw.n, how: sw.how, reps: sw.reps || pair[1], swapFor: mv.n }); return; }
        id = sw.swap;
      }
    });
    // Injuries can knock out several moves. Top up with safe ones so every plan keeps at least 5.
    var FILL = { home: [['bridge', st([10, 12, 15, 15])], ['side', e([8, 10, 12, 12])], ['bug', null], ['clam', null], ['calf', st([10, 12, 15, 15])]],
      gym: [['gabd', rp([12, 12, 15, 15])], ['gbridge', rp([12, 12, 15, 15])], ['gcalf', rp([12, 15, 15, 15])], ['bug', null], ['gcurl', rp([12, 12, 12, 12])], ['clam', null]],
      yoga: [['ybreath', ['2 minutes', '3 minutes', '3 minutes', '3 minutes']], ['yknees', b([5, 6, 8, 8])], ['ypelvic', b([6, 8, 8, 10])], ['ylegs', ['2 minutes', '3 minutes', '3 minutes', '4 minutes']], ['yrest', ['3 minutes', '3 minutes', '5 minutes', '5 minutes']]] }[type];
    FILL.forEach(function (f) {
      if (w.moves.length >= 5 || used[f[0]]) return;
      var m = LIB[f[0]] || SWAPS[f[0]];
      if (okMove(m)) { used[f[0]] = 1; w.moves.push({ n: m.n, how: m.how, reps: f[1] || m.reps }); }
    });
    var hasBalance = w.moves.some(function (m) { return /Tree pose|Warrior III/.test(m.n); });
    if (o.age >= 60 && !hasBalance) w.moves.push({ n: 'Stand on one leg', how: 'Hold a chair or wall, lift one foot and balance, then switch.', reps: ['10 seconds each side', '15 seconds each side', '20 seconds each side', '20 seconds each side'] });
    w.work = type !== 'yoga' && goal === 'gain' ? L.work.map(function (r, i) { return Math.max(r, [2, 3, 3, 3][i]); }) : L.work.slice();
    w.rounds = w.work;
    w.strengthDays = type === 'yoga' ? L.days : Math.max(L.days, goal === 'gain' || goal === 'lose' ? 3 : 2);
    return w;
  }

  var api = { plan: plan, day: day, allowed: allowed, DISHES: DISHES, workout: workout, indiaCat: indiaCat, LEVELS: LEVELS, TYPES: TYPES, LIB: LIB, SWAPS: SWAPS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.HealthPlan = api;

  // ---------------------------------------------------------------- page
  var U = root.UI;
  if (!U) return;
  var fmt = U.fmt, stat = U.stat, esc = U.esc;
  var pickDay = 0;
  function $(id) { return document.getElementById(id); }
  function on(id) { var el = $(id); return !!(el && el.checked); }
  function heightCm() {
    if (U.showWhen('plunit') === 'ftin') {
      var ft = U.num('plFt'), inch = U.num('plIn');
      if (!isFinite(inch)) inch = 0;
      return isFinite(ft) ? (ft * 12 + inch) * 2.54 : NaN;
    }
    return U.num('plCm');
  }
  function o_sex() { return U.radio('plsex'); }
  function read() {
    return {
      sex: U.showWhen('plsex'), age: U.num('plAge'), cm: heightCm(), kg: U.num('plKg'), act: U.val('plAct'), where: U.radio('plwhere') || 'home', goal: U.radio('plgoal') || 'auto',
      diet: U.radio('pldiet') || 'veg', other: ($('plOther') || {}).value || '',
      avoid: { dairy: on('plAvDairy'), gluten: on('plAvGluten'), peanut: on('plAvPeanut'), treenut: on('plAvTree'), soy: on('plAvSoy'), egg: on('plAvEgg'), seafood: on('plAvSea') },
      inj: { back: on('plInBack'), knee: on('plInKnee'), shoulder: on('plInShoulder'), neck: on('plInNeck'), wrist: on('plInWrist'), ankle: on('plInAnkle') },
      pain: on('plPain'), preg: o_sex() === 'female' && U.radio('plpreg') === 'yes',
      cond: { diabetes: on('plCoDia'), bp: on('plCoBp'), heart: on('plCoHeart'), kidney: on('plCoKidney'), thyroid: on('plCoThyroid'), pcos: on('plCoPcos'), other: on('plCoOther') },
      bfHigh: on('plBf')
    };
  }
  var GOAL = { lose: 'Lose weight slowly', keep: 'Keep your weight and get fitter', gain: 'Gain weight safely' };
  var DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  // Foods named in the guidance lines, picked from what this person eats and can eat.
  function foods(o) {
    var d = o.diet, av = o.avoid, noDairy = d === 'vegan' || av.dairy, eggOk = (d === 'egg' || d === 'nonveg') && !av.egg;
    var fleshOk = d === 'nonveg', fishOk = fleshOk && !av.seafood;
    var prot = ['dal', 'chana', 'rajma'];
    if (!av.soy) prot.push(d === 'vegan' ? 'tofu' : 'soya chunks');
    if (!noDairy) prot.push('curd', 'paneer');
    if (eggOk) prot.push('eggs'); if (fishOk) prot.push('fish'); if (fleshOk) prot.push('chicken');
    var list = function (a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1] : a[0]; };
    var plate = ['dal'].concat(noDairy ? [] : ['paneer'], eggOk ? ['eggs'] : [], fleshOk ? ['meat'] : []);
    if (plate.length === 1) plate.push(av.soy ? 'chana' : d === 'vegan' ? 'tofu' : 'chana');
    var nutsOk = !av.peanut && !av.treenut;
    var extra = [noDairy ? (av.soy ? 'a glass of oat milk' : 'a glass of soy milk') : 'a glass of milk'].concat(nutsOk ? ['a handful of nuts'] : av.peanut && av.treenut ? ['a spoon of seeds'] : [av.peanut ? 'a handful of almonds' : 'a handful of peanuts']);
    return { protein: 'From ' + list(prot), plate: list(plate), grain: av.gluten ? 'millet roti or rice' : 'roti or rice', extra: list(extra) };
  }
  function render(form) {
    var o = read(), out = $(form.getAttribute('data-out'));
    if (!isFinite(o.age) || !isFinite(o.cm) || !isFinite(o.kg) || o.age < 5 || o.age > 100 || o.cm < 120 || o.cm > 230 || o.kg < 25 || o.kg > 300)
      return U.err(out, 'Enter your age, height and weight to see your plan.');
    var p = plan(o), h = '';
    if (p.stop === 'teen') return out.innerHTML = '<div class="plan-stop"><h3>This plan is for adults</h3><p>Teenagers are still growing, so their weight is judged on growth charts, and diets can hold back growth. Please talk to a doctor or your school\u2019s health team about healthy eating and activity.</p></div>';
    if (p.stop === 'preg') return out.innerHTML = '<div class="plan-stop"><h3>Follow your doctor\u2019s plan for now</h3><p>During pregnancy and breastfeeding your body needs more food, not less, so this tool won\u2019t give a weight-loss plan. Your doctor or midwife can tell you how much to eat and which exercise is safe.</p><p>Once you are done breastfeeding, come back and switch this off.</p></div>';

    var F = foods(o);
    var first = p.goal === 'lose' ? fmt(p.firstKg, 1) + ' kg' : p.goal === 'gain' ? fmt(p.firstKg, 1) + ' kg' : fmt(o.kg, 1) + ' kg';
    var firstNote = p.goal === 'lose' ? (p.firstWeeks ? 'About 5% less, in roughly ' + p.firstWeeks + ' weeks at ' + fmt(p.weekly, 2) + ' kg a week' : 'About 5% less, mostly through activity') :
      p.goal === 'gain' ? 'About ' + fmt(p.weekly, 2) + ' kg a week' : 'Stay within 1 kg of this';
    h += U.stats([stat('Your plan', GOAL[p.goal], 'BMI ' + fmt(p.bmi, 1) + ', ' + p.cat.toLowerCase() + ' for Indian adults'),
      stat('Eat about', fmt(p.kcal, 0) + ' kcal a day', p.goal === 'keep' ? 'Enough to keep your weight' : 'You burn about ' + fmt(p.tdee, 0) + ' a day'),
      stat('First goal', first, firstNote),
      p.protein ? stat('Protein', fmt(p.protein[0], 0) + ' to ' + fmt(p.protein[1], 0) + ' g a day', F.protein) : stat('Healthy weight', fmt(p.lowKg, 0) + ' to ' + fmt(p.highKg, 0) + ' kg', 'For your height')]);
    h += '<p class="small">Healthy weight for your height by Indian ranges: ' + fmt(p.lowKg, 1) + ' to ' + fmt(p.highKg, 1) + ' kg. Check your weight once a week, at the same time of day.</p>';
    p.notes.forEach(function (n) { h += '<p class="plan-note">' + n + '</p>'; });
    if (p.doctor.length) h += '<div class="plan-doc"><b>Check with a doctor first</b><ul>' + p.doctor.map(function (d) { return '<li>' + d + '</li>'; }).join('') + '</ul></div>';

    // meals
    h += '<h3 class="plan-h">Your Indian meal plan</h3>';
    var avoided = Object.keys(o.avoid).filter(function (k) { return o.avoid[k]; }).map(function (k) { return { dairy: 'dairy', gluten: 'gluten', peanut: 'peanuts', treenut: 'tree nuts', soy: 'soy', egg: 'egg', seafood: 'fish and seafood' }[k]; });
    var words = otherWords(o.other);
    var dietName = { veg: 'Vegetarian', jain: 'Jain', vegan: 'Vegan', egg: 'Eggetarian', nonveg: 'Non-vegetarian' }[o.diet];
    h += '<p class="small">' + dietName + (avoided.length || words.length ? ', without ' + avoided.concat(words.map(esc)).join(', ') : '') + '. Pick any day, and swap days as you like.</p>';
    h += '<div class="plan-days" role="tablist">' + DAYS.map(function (d, i) { return '<button type="button" role="tab" class="plan-day' + (i === pickDay ? ' on' : '') + '" data-day="' + i + '" aria-selected="' + (i === pickDay) + '">' + d + '</button>'; }).join('') + '</div>';
    var dd = p.days[pickDay];
    h += '<ul class="plan-meals">' + dd.meals.map(function (m) {
      return '<li><span class="pm-slot">' + m.slot + '</span><span class="pm-food">' + m.text + '</span><span class="pm-kcal">' + fmt(m.kcal, 0) + ' kcal</span></li>';
    }).join('') + '</ul>';
    if (dd.short) h += '<p class="plan-note">Your body needs more food than these portions give. Add an extra katori of dal or rice, or ' + F.extra.replace(/ or [^,]*$/, '') + ', at lunch and dinner to reach about ' + fmt(p.kcal, 0) + ' kcal.</p>';
    h += '<p class="small">This day comes to about ' + fmt(r10(dd.kcal), 0) + ' kcal. A katori is a small bowl of about 150 ml. Cook with about 4 to 5 teaspoons of oil for the whole day, and drink 8 to 10 glasses of water.</p>';
    if (o.diet === 'jain') h += '<p class="plan-note">Cook these dishes Jain-style, without onion, garlic, potato or other root vegetables.</p>';
    if (o.avoid.gluten) h += '<p class="plan-note">For gluten: many hing (asafoetida) powders contain wheat flour, and oats are often mixed with wheat in the factory. Use gluten-free hing, and oats labelled gluten-free.</p>';
    if (avoided.length || words.length) h += '<p class="small">If your allergy is severe, read every label, and ask about shared oil and utensils when you eat out.</p>';
    if (p.fallback) h += '<p class="plan-note">Your food limits rule out every dish we have for some meals, so those meals show a general plate. A dietitian can build a full plan around your needs.</p>';

    // workout
    var w = p.workout;
    var T = { home: ['home workout', 'Strength', 'rounds', ' No gym or equipment needed.'], gym: ['gym plan', 'Weights', 'sets', ''], yoga: ['yoga plan', 'Yoga', 'min', ' All you need is a mat.'] }[w.type];
    h += '<h3 class="plan-h">Your 4-week ' + T[0] + '</h3>';
    if (w.pain) {
      h += '<div class="plan-doc"><b>See a doctor or physiotherapist first</b><p>You said your pain is recent, sharp or getting worse. Exercise can make that kind of injury worse, so this plan leaves out strength work and yoga poses until someone has checked it. Gentle walking is fine if it doesn\u2019t hurt.</p></div>';
    }
    h += '<p class="plan-level"><b>' + w.levelName + ' level</b> Built for ' + w.fit + '.</p>';
    w.notes.forEach(function (n) { h += '<p class="plan-note">' + n + '</p>'; });
    h += '<p class="small">' + w.cardio + ', 5 days a week.' + (w.intervals ? ' On 2 of those days, ' + w.intervals + '.' : '') + T[3] + (w.hurt.length ? ' Adjusted for your ' + w.hurt.join(', ') + '.' : '') + '</p>';
    var rows = [0, 1, 2, 3].map(function (i) {
      return ['Week\u00a0' + (i + 1), w.walk[i] + '\u00a0min \u00d7 5\u00a0days', w.strengthDays ? w.work[i] + '\u00a0' + T[2] + ' \u00d7 ' + w.strengthDays + '\u00a0days' : 'Walking only'];
    });
    h += U.table(['', 'Cardio', T[1]], rows, 'left-1');
    if (w.moves.length) {
      h += '<ol class="plan-moves">' + w.moves.map(function (mv) {
        return '<li><b>' + mv.n + '</b>' + (mv.swapFor ? ' <small>in place of ' + mv.swapFor.toLowerCase() + '</small>' : '') + '<span>' + mv.how + '</span><span class="pm-reps">Weeks 1 to 4: ' + mv.reps.join(', ') + '</span></li>';
      }).join('') + '</ol>';
      var how = {
        home: 'Do the moves one after another, rest a minute, then repeat for the number of rounds. Start with 5 minutes of marching on the spot, and end with gentle stretches.',
        gym: 'Do all the sets of one move, resting 1 to 2 minutes between sets, then move on. Pick a weight you can lift for the reps with 2 or 3 more left in you, and add a little once every set feels easy. Warm up with 5 minutes of cardio and one light set. Ask a trainer at your gym to check your form in the first week.',
        yoga: 'Flow through the poses in order, holding each for the breaths shown, and repeat the sequence to fill the session. Breathe through your nose and never force a stretch; a pose should feel like effort, not pain.'
      }[w.type];
      h += '<p class="small">' + how + ' Stop anything that causes sharp pain; mild muscle ache the next day is normal.' +
        (o.inj.neck ? ' Keep your head in line with your body, and skip anything that strains your neck.' : '') +
        (o.inj.back ? ' Avoid sit-ups, toe touches and lifting heavy things with a bent back.' : '') +
        (w.type === 'yoga' && o.cond.bp ? ' With high blood pressure, keep your head above your heart and don\u2019t hold your breath.' : '') + '</p>';
    }
    if (w.hiit) {
      h += '<div class="plan-note"><b>HIIT finisher, once a week</b><br>Swap one walk for this. Do each move fast for 20 seconds, then march slowly for 40 seconds. Go round ' + w.hiit + ' times: fast squats, fast knee march, push-ups, slow mountain climbers. No jumping, so it stays kind to your joints. Skip it on days you feel run down.</div>';
    }

    // habits
    h += '<h3 class="plan-h">Small swaps that add up</h3><ul class="plan-tips">' +
      (p.goal === 'gain' ? '<li>Eat every 3 to 4 hours, and add ' + F.extra + '.</li><li>Strength work turns the extra food into muscle, so don\u2019t skip it.</li>' :
        '<li>Fill half your plate with vegetables and salad, a quarter with ' + F.plate + ', and a quarter with ' + F.grain + '.</li><li>Swap fried namkeen and biscuits for roasted chana, makhana or fruit.</li>') +
      '<li>Keep sugar in tea to half a spoon, and skip packaged juices and soft drinks.</li><li>Sleep 7 to 8 hours. Short sleep makes you hungrier the next day.</li><li>Recheck this plan after every 3 to 4 kg of change, because your needs change with your weight.</li></ul>';
    h += '<div class="plan-acts"><button type="button" class="btn ghost" data-plan="print">Save or print this plan</button></div>';
    h += '<p class="note">This is a general plan for healthy adults, not medical advice. It doesn\u2019t replace a doctor or dietitian. If you have a health condition, take regular medicines, or have had an eating disorder, talk to a doctor before you change how you eat.</p>';
    out.innerHTML = h;
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('.plan-day');
    if (b) {
      pickDay = +b.getAttribute('data-day');
      var f = document.querySelector('form[data-calc="plan"]');
      if (f) render(f);
      var nb = document.querySelector('.plan-day[data-day="' + pickDay + '"]'); if (nb) nb.focus();
      return;
    }
    if (e.target.closest('[data-plan="print"]')) window.print();
  });
  // Numbers carried over from the BMI, body fat or calorie result. Kept in this tab only, never in the address.
  function prefill() {
    var raw;
    try { raw = sessionStorage.getItem('tmPlan'); sessionStorage.removeItem('tmPlan'); } catch (e) { return; }
    if (!raw) return;
    var v; try { v = JSON.parse(raw); } catch (e) { return; }
    Object.keys(v).forEach(function (k) {
      var el = $(k);
      if (el && el.type === 'checkbox') el.checked = !!v[k];
      else if (el) el.value = v[k];
      else document.querySelectorAll('input[type=radio][name="' + k + '"]').forEach(function (r) { r.checked = r.value === String(v[k]); });
    });
  }
  prefill();
  U.register({ plan: render });
})(this);
