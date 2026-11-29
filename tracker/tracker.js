// =====================================================================
//  tracker.js — My Nutrition: plans, daily tracker, scanners,
//  recommendations and history, in English and Arabic.
//  Everything is saved on this device (browser storage) — use
//  Settings → Backup to move it to another device.
// =====================================================================
import { FOODS } from './foods.js';
import { scanBarcode, lookupBarcode, imageToBase64, analyzeMeal, aiErrorMessage } from './scanner.js';
import { t, setLang, getLang, locale, cat, serving as srv } from './i18n.js';
import { EXERCISES, exById, MUSCLES, MUSCLE_LABEL, LOCATIONS, GOALS, LEVELS, ACTIVITIES, kcalBurn, generateWorkout, dayEstimate, prescription, e1rm } from './workouts.js';

// ---------------- helpers ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r0 = (x) => Math.round(+x || 0);
const r1 = (x) => Math.round((+x || 0) * 10) / 10;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const iso = (d) => { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); };
const todayISO = () => iso(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
const niceDate = (s) => new Date(s + 'T12:00').toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
const AR = () => getLang() === 'ar';
// food names: main name in the chosen language, the other one underneath
const fname = (f) => (AR() && f.ar ? f.ar : f.name);
const fsub = (f) => (AR() ? (f.ar ? f.name : '') : f.ar || '');
const subSpan = (f) => (fsub(f) ? ` <span class="muted small" dir="auto">${h(fsub(f))}</span>` : '');
const P = () => t('P'), C = () => t('C'), F = () => t('F');
const macroLine = (x) => `${r0(x.kcal)} ${t('kcal')} · ${t('Protein')} ${r0(x.p)} · ${t('Carbs')} ${r0(x.c)} · ${t('Fat')} ${r0(x.f)}`;
const macroMini = (p, c, f) => `${P()} ${r1(p)} · ${C()} ${r1(c)} · ${F()} ${r1(f)}`;

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}
function confirmBox(msg, ok = t('Delete')) {
  return new Promise((res) => {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true"><p>${h(msg)}</p><div class="row gap"><button class="btn danger" data-ok>${h(ok)}</button><button class="btn ghost" data-no>${t('Cancel')}</button></div></div>`;
    document.body.append(d);
    d.addEventListener('click', (e) => {
      if (e.target.closest('[data-ok]')) { d.remove(); res(true); }
      else if (e.target.closest('[data-no]') || e.target === d) { d.remove(); res(false); }
    });
  });
}

// ---------------- data ----------------
const KEY = 'nt_data_v1';
const MEALS = [
  ['breakfast', 'Breakfast', 'b'],
  ['lunch', 'Lunch', 'l'],
  ['dinner', 'Dinner', 'd'],
  ['snacks', 'Snacks', 's'],
];
const mealName = (k) => t(MEALS.find((m) => m[0] === k)[1]);
const blank = () => ({
  profile: { sex: 'female', age: 28, height: 165, weight: 70, activity: 1.375, goal: 'lose', rate: 0.5 },
  plans: [], activePlanId: null, log: {}, customFoods: [], favorites: [], recent: [], workoutPlans: [], activeWorkoutId: null,
  settings: { apiKey: '', waterGoal: 8, eatBack: 50, lang: (navigator.language || '').startsWith('ar') ? 'ar' : 'en' },
});
let db = (() => { try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return blank(); } })();
db.settings = Object.assign(blank().settings, db.settings || {});
setLang(db.settings.lang);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { alert(t('Could not save on this device: {x}', { x: e.message })); }
}

const allFoods = () => [...db.customFoods, ...FOODS];
const foodById = (id) => allFoods().find((f) => f.id === id);
const activePlan = () => db.plans.find((p) => p.id === db.activePlanId) || db.plans[0] || null;
const dayLog = (d) => (db.log[d] ||= { meals: { breakfast: [], lunch: [], dinner: [], snacks: [] }, water: 0 });
const snap = (f) => ({ id: f.id, name: f.name, ar: f.ar || '', serving: f.serving, g: f.g, kcal: f.kcal, p: f.p, c: f.c, f: f.f });
const servingTxt = (f) => srv(f.serving) + (f.g ? ` (${r0(f.g)} ${t('g')})` : '');

function totals(entries) {
  const x = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const e of entries) { x.kcal += e.food.kcal * e.qty; x.p += e.food.p * e.qty; x.c += e.food.c * e.qty; x.f += e.food.f * e.qty; }
  return x;
}
const dayTotals = (d) => { const L = db.log[d]; return L ? totals(Object.values(L.meals).flat()) : { kcal: 0, p: 0, c: 0, f: 0 }; };
const dayHasFood = (d) => db.log[d] && Object.values(db.log[d].meals).some((a) => a.length);

function addEntry(date, meal, food, qty = 1) {
  const L = dayLog(date);
  L.meals[meal].push({ id: uid(), food: snap(food), qty: +qty || 1 });
  db.recent = [food.id, ...db.recent.filter((x) => x !== food.id)].slice(0, 30);
  // keep scanned products so they can be found again in search
  if (food.id.startsWith('bc-') && !db.customFoods.some((x) => x.id === food.id)) db.customFoods.unshift({ ...food });
  save();
}

// ---------------- energy & plan maths ----------------
const ACTIVITY = [
  [1.2, 'Sedentary (desk job, little exercise)'],
  [1.375, 'Lightly active (exercise 1–3 days/week)'],
  [1.55, 'Moderately active (3–5 days/week)'],
  [1.725, 'Very active (6–7 days/week)'],
  [1.9, 'Athlete / physical job + training'],
];
const SPLITS = {
  balanced: ['Balanced', 25, 50, 25],
  highprotein: ['High protein', 35, 40, 25],
  lowcarb: ['Low carb', 30, 25, 45],
  keto: ['Keto', 25, 5, 70],
  mediterranean: ['Mediterranean', 20, 50, 30],
  endurance: ['Endurance / sport', 20, 60, 20],
  custom: ['Custom %', 30, 40, 30],
};
const MEAL_SHARE = {
  3: { breakfast: 0.3, lunch: 0.4, dinner: 0.3, snacks: 0 },
  4: { breakfast: 0.25, lunch: 0.35, dinner: 0.25, snacks: 0.15 },
  5: { breakfast: 0.22, lunch: 0.32, dinner: 0.24, snacks: 0.22 },
};

function bmr({ sex, age, height, weight }) {
  return 10 * weight + 6.25 * height - 5 * age + (sex === 'male' ? 5 : -161);
}
function calcTarget(pr) {
  const b = bmr(pr), tdee = b * (+pr.activity || 1.2);
  let kcal = tdee;
  const perDay = (+pr.rate || 0) * 7700 / 7;
  if (pr.goal === 'lose') kcal = tdee - perDay;
  if (pr.goal === 'gain') kcal = tdee + perDay;
  const floor = pr.sex === 'male' ? 1500 : 1200;
  const warn = kcal < floor ? t('This is below the usual safe minimum ({x} kcal). It was raised to {x}.', { x: floor }) : '';
  kcal = Math.max(kcal, floor);
  return { bmr: r0(b), tdee: r0(tdee), kcal: Math.round(kcal / 10) * 10, warn };
}
function macroGrams(kcal, pP, cP, fP) {
  return { p: r0(kcal * pP / 100 / 4), c: r0(kcal * cP / 100 / 4), f: r0(kcal * fP / 100 / 9) };
}
function goalLabel(pr) {
  if (!pr || pr.goal === 'maintain') return t('Maintain weight');
  return t(pr.goal === 'lose' ? 'Lose {x} kg/week' : 'Gain {x} kg/week', { x: pr.rate });
}
const cuisineLabel = (c) => (c === 'eg' ? t('Egyptian') : c === 'intl' ? t('International') : t('Mixed'));

// ---------------- meal plan generator ----------------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const regionOK = (f, cuisine) => cuisine === 'mixed' || f.region === 'basic' || f.region === cuisine;
const MAIN_EXCLUDE = new Set(['Sauces & dips', 'Bakery', 'Ramadan & Eid', 'Sweets', 'Fats & oils', 'Drinks', 'Egyptian desserts', 'Fruits', 'Vegetables', 'Nuts & snacks', 'Egyptian salads', 'Bread']);
const SIDE_CATS = new Set(['Vegetables', 'Egyptian salads', 'Fruits', 'Dairy', 'Bread', 'Grains', 'Salads']);
const SNACK_CATS = new Set(['Fruits', 'Nuts & snacks', 'Dairy', 'Healthy', 'Egyptian snacks', 'Proteins']);

function buildMeal(meal, target, plan, rand, avoid) {
  const tag = MEALS.find((m) => m[0] === meal)[2];
  const pool = allFoods().filter((f) => f.meals.includes(tag) && regionOK(f, plan.cuisine) && f.kcal > 0 && !avoid.has(f.id));
  const items = [];
  if (target < 60) return items;
  const proteinRatio = plan.p * 4 / plan.kcal; // share of kcal from protein wanted
  const carbRatio = plan.c * 4 / plan.kcal;
  const lowCarb = carbRatio < 0.3;
  const carbOK = (f) => !lowCarb || (f.c * 4 / Math.max(f.kcal, 1)) < carbRatio + 0.15;
  if (meal === 'snacks') {
    const snacks = pool.filter((f) => SNACK_CATS.has(f.cat) && f.kcal <= target * 1.2 && carbOK(f))
      .sort((a, b) => (b.p / b.kcal) - (a.p / a.kcal) + (rand() - 0.5) * 0.15);
    if (proteinRatio > 0.25) snacks.splice(12);
    let left = target;
    for (let i = 0; i < 3 && left > 60 && snacks.length; i++) {
      const pick = snacks.splice(Math.floor(rand() * snacks.length), 1)[0];
      const q = Math.max(0.5, Math.min(2, Math.round((left / (3 - i) / pick.kcal) * 2) / 2));
      if (pick.kcal * q > left + 60) continue;
      items.push({ food: snap(pick), qty: q }); left -= pick.kcal * q; avoid.add(pick.id);
    }
    return items;
  }
  // main dish: scored by protein share close to the plan and portion fit
  const mains = pool.filter((f) => !MAIN_EXCLUDE.has(f.cat) && f.kcal >= 120 && carbOK(f))
    .map((f) => {
      const pr = f.p * 4 / f.kcal, cr = f.c * 4 / f.kcal;
      const q = Math.max(0.5, Math.min(3, Math.round((target * 0.7 / f.kcal) * 2) / 2));
      const fit = Math.abs(f.kcal * q - target * 0.7) / target;
      // too little protein is penalised more than a bit too much
      return { f, q, score: Math.max(0, proteinRatio - pr) * 5 + Math.max(0, pr - proteinRatio) + Math.abs(cr - carbRatio) * 2 + fit + rand() * 0.5 };
    })
    .sort((a, b) => a.score - b.score).slice(0, 10);
  if (!mains.length) return items;
  const m = mains[Math.floor(rand() * mains.length)];
  items.push({ food: snap(m.f), qty: m.q }); avoid.add(m.f.id);
  let left = target - m.f.kcal * m.q;
  // if the meal is still short on protein, add a lean protein side first
  const mealP = m.f.p * m.q;
  if (left > 80 && mealP * 4 < target * proteinRatio * 0.8) {
    const lean = pool.filter((f) => (f.cat === 'Proteins' || f.cat === 'Dairy' || f.cat === 'Legumes') && f.p * 4 / f.kcal > 0.3 && f.kcal <= left && f.id !== m.f.id);
    if (lean.length) {
      const s = lean[Math.floor(rand() * Math.min(lean.length, 6))];
      const q = Math.max(0.5, Math.min(2, Math.round(((target * proteinRatio - mealP * 4) / 4 / s.p) * 2) / 2));
      if (s.kcal * q <= left + 40) { items.push({ food: snap(s), qty: q }); left -= s.kcal * q; avoid.add(s.id); }
    }
  }
  const sides = pool.filter((f) => SIDE_CATS.has(f.cat) && f.id !== m.f.id && !avoid.has(f.id) && carbOK(f));
  for (let i = 0; i < 2 && left > 50 && sides.length; i++) {
    const s = sides.splice(Math.floor(rand() * sides.length), 1)[0];
    const q = Math.max(0.5, Math.min(2, Math.round((left / s.kcal) * 2) / 2));
    if (s.kcal * q > left + 80) continue;
    items.push({ food: snap(s), qty: q }); left -= s.kcal * q;
  }
  return items;
}
function generateMealPlan(plan, seed = Date.now()) {
  const rand = rng(seed), share = MEAL_SHARE[plan.mealsPerDay] || MEAL_SHARE[4], out = {}, avoid = new Set();
  for (const [m] of MEALS) out[m] = buildMeal(m, plan.kcal * share[m], plan, rand, avoid);
  return out;
}

// ---------------- rendering shell ----------------
const app = $('#app');
const state = { date: todayISO() };
function chrome() {
  document.title = t('My Nutrition');
  $$('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  const lb = $('#langBtn');
  if (lb) { lb.textContent = AR() ? 'English' : 'عربي'; lb.setAttribute('aria-label', t('Language')); }
}
function route() {
  const [, page = 'today', a] = location.hash.split('/');
  const navPage = { wplan: 'workout', session: 'workout', plan: 'plans' }[page] || page;
  $$('.tnav a').forEach((x) => x.classList.toggle('on', x.dataset.p === navPage));
  const b = location.hash.split('/')[3];
  stopTimers();
  const view = { today: viewToday, plans: viewPlans, plan: () => viewPlanEdit(a), recommend: viewRecommend, history: viewHistory, foods: viewFoods, settings: viewSettings,
    workout: viewWorkout, wplan: () => viewWorkoutEdit(a), session: () => viewSession(a, b) }[page] || viewToday;
  view();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
function switchLang(l) {
  db.settings.lang = l; save(); setLang(l); chrome(); route();
}

// ring + bars
function ring(eaten, target) {
  const pct = target ? Math.min(eaten / target, 1.5) : 0;
  const R = 52, Cc = 2 * Math.PI * R, over = eaten > target;
  return `<svg viewBox="0 0 130 130" class="ring" role="img" aria-label="${r0(eaten)} / ${r0(target)} ${t('kcal')}">
    <circle cx="65" cy="65" r="${R}" class="ring-bg"/>
    <circle cx="65" cy="65" r="${R}" class="ring-fg ${over ? 'over' : ''}" stroke-dasharray="${Cc}" stroke-dashoffset="${Cc * (1 - Math.min(pct, 1))}" transform="rotate(-90 65 65)"/>
    <text x="65" y="62" class="ring-big">${r0(Math.abs(target - eaten))}</text>
    <text x="65" y="82" class="ring-sm">${over ? t('kcal over') : t('kcal left')}</text></svg>`;
}
function bar(label, val, target, cls) {
  const pct = target ? Math.min(100, (val / target) * 100) : 0;
  return `<div class="mbar"><div class="row between"><span>${label}</span><span class="muted small num">${r0(val)} / ${r0(target)} ${t('g')}</span></div>
    <div class="track"><div class="fill ${cls} ${val > target * 1.1 ? 'over' : ''}" style="width:${pct}%"></div></div></div>`;
}

// Daily targets: the active plan, plus extra calories on training days and for logged activities.
// The extra goes mostly to carbs (fuel) and some to protein (recovery).
function targetsFor(d = state.date) {
  const p = activePlan();
  const base = p || { kcal: 2000, p: 100, c: 250, f: 67, name: t('Default (no plan yet)'), mealsPerDay: 4 };
  const ti = trainingInfo(d, p), extra = ti.extra + ti.eat;
  return { ...base, baseKcal: base.kcal, kcal: base.kcal + extra, c: r0(base.c + extra * 0.7 / 4), p: r0(base.p + extra * 0.3 / 4), trainExtra: ti.extra, eatBack: ti.eat, trainDay: ti.isTraining };
}

// ---------------- TODAY ----------------
function viewToday() {
  const d = state.date, L = dayLog(d), T = targetsFor(), tt = dayTotals(d), plan = activePlan();
  const isToday = d === todayISO();
  app.innerHTML = `
  <div class="datebar">
    <button class="btn ghost sm flip" data-day="-1" aria-label="${t('Previous day')}">‹</button>
    <label class="datepick"><b>${isToday ? t('Today') : niceDate(d)}</b> <input type="date" id="dpick" value="${d}"></label>
    <button class="btn ghost sm flip" data-day="1" aria-label="${t('Next day')}">›</button>
    ${isToday ? '' : `<button class="btn ghost sm" data-today>${t('Today')}</button>`}
  </div>
  ${plan ? '' : `<div class="alert warn">${t('You have no nutrition plan yet.')} <a href="#/plan/new">${t('Create your plan')}</a> ${t('to get your personal calorie target.')}</div>`}
  <div class="card summary">
    ${ring(tt.kcal, T.kcal)}
    <div class="sumright">
      <div class="small muted">${t('Plan')}: <b>${h(T.name)}</b> · ${t('target')} ${r0(T.kcal)} ${t('kcal')} · ${t('eaten')} ${r0(tt.kcal)}</div>
      ${T.kcal !== T.baseKcal ? `<div class="small good-t">💪 ${t('Training day')}: ${r0(T.baseKcal)} + ${r0(T.kcal - T.baseKcal)} ${t('kcal')}</div>` : ''}
      ${bar(t('Protein'), tt.p, T.p, 'cp')}
      ${bar(t('Carbs'), tt.c, T.c, 'cc')}
      ${bar(t('Fat'), tt.f, T.f, 'cf')}
    </div>
  </div>
  <div class="card water">
    <div class="row between"><b>💧 ${t('Water')}</b><span class="muted small">${L.water} / ${db.settings.waterGoal} ${t('glasses')}</span></div>
    <div class="glasses">${Array.from({ length: Math.max(db.settings.waterGoal, L.water) }, (_, i) => `<button class="glass ${i < L.water ? 'on' : ''}" data-water="${i + 1}" aria-label="${i + 1}"></button>`).join('')}</div>
  </div>
  ${trainingCard(d)}
  <div class="quick row gap wrap">
    <button class="btn sm" data-scan="photo">📷 ${t('AI meal scan')}</button>
    <button class="btn sm ghost" data-scan="barcode">▥ ${t('Scan barcode')}</button>
    <button class="btn sm ghost" data-copy>${t('Copy yesterday')}</button>
    ${plan ? `<button class="btn sm ghost" data-logplan>${t("Log my plan's menu")}</button>` : ''}
  </div>
  ${MEALS.map(([k]) => {
    const items = L.meals[k], mt = totals(items);
    const share = (MEAL_SHARE[T.mealsPerDay] || MEAL_SHARE[4])[k];
    return `<section class="card meal">
      <div class="row between"><h3>${mealName(k)}</h3>
        <span class="small muted">${r0(mt.kcal)}${share ? ' / ~' + r0(T.kcal * share) : ''} ${t('kcal')}</span></div>
      ${items.length ? `<ul class="entries">${items.map((e) => `<li>
          <div class="en-main"><b>${h(fname(e.food))}</b>${subSpan(e.food)}
          <div class="small muted">${r1(e.qty)} × ${h(srv(e.food.serving))} · ${macroMini(e.food.p * e.qty, e.food.c * e.qty, e.food.f * e.qty)}</div></div>
          <div class="en-qty"><button class="qbtn" data-q="-0.5" data-e="${e.id}" data-m="${k}" aria-label="${t('Less')}">−</button><span>${r0(e.food.kcal * e.qty)}</span><button class="qbtn" data-q="0.5" data-e="${e.id}" data-m="${k}" aria-label="${t('More')}">+</button></div>
          <button class="x" data-del="${e.id}" data-m="${k}" aria-label="${t('Remove')}">×</button></li>`).join('')}</ul>` : `<p class="muted small empty">${t('Nothing logged yet.')}</p>`}
      <button class="btn ghost sm" data-add="${k}">${t('+ Add food')}</button>
    </section>`;
  }).join('')}
  <div class="card"><label class="fld"><span>${t("Today's weight")} <em>${t('kg (optional)')}</em></span>
    <input type="number" step="0.1" inputmode="decimal" id="wt" value="${L.weight ?? ''}" placeholder="${t('e.g. {x}', { x: db.profile.weight })}"></label>
    <label class="fld"><span>${t('Notes')}</span><textarea id="notes" rows="2" dir="auto" placeholder="${t('How did today go?')}">${h(L.notes || '')}</textarea></label></div>`;

  app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.day) { state.date = addDays(d, +b.dataset.day); return viewToday(); }
    if ('today' in b.dataset) { state.date = todayISO(); return viewToday(); }
    if (b.dataset.wstart) { const wp = linkedWorkout(plan); return startSession(d, wp, wp.days.find((x) => x.id === b.dataset.wstart)); }
    if ('addact' in b.dataset) return openActivity(d, viewToday);
    if (b.dataset.delact) { const tr = trainLog(d); tr.activities = tr.activities.filter((x) => x.id !== b.dataset.delact); save(); return viewToday(); }
    if (b.dataset.water) { const n = +b.dataset.water; L.water = L.water === n ? n - 1 : n; save(); return viewToday(); }
    if (b.dataset.add) return openAdd(b.dataset.add);
    if (b.dataset.scan) return openAdd(guessMeal(), b.dataset.scan);
    if (b.dataset.del) { L.meals[b.dataset.m] = L.meals[b.dataset.m].filter((x) => x.id !== b.dataset.del); save(); return viewToday(); }
    if (b.dataset.q) {
      const en = L.meals[b.dataset.m].find((x) => x.id === b.dataset.e);
      en.qty = Math.max(0.25, r1(en.qty + +b.dataset.q)); save(); return viewToday();
    }
    if ('copy' in b.dataset) {
      const y = db.log[addDays(d, -1)];
      if (!y || !Object.values(y.meals).some((a) => a.length)) return toast(t('Nothing logged yesterday.'));
      for (const [m] of MEALS) L.meals[m].push(...y.meals[m].map((x) => ({ ...x, id: uid() })));
      save(); toast(t("Copied yesterday's meals")); return viewToday();
    }
    if ('logplan' in b.dataset) {
      if (!plan.mealPlan) return toast(t('This plan has no menu yet. Open it in Plans.'));
      for (const [m] of MEALS) L.meals[m].push(...(plan.mealPlan[m] || []).map((x) => ({ id: uid(), food: { ...x.food }, qty: x.qty })));
      save(); toast(t("Your plan's menu was added — edit anything you changed")); return viewToday();
    }
  };
  $('#dpick').onchange = (e) => { if (e.target.value) { state.date = e.target.value; viewToday(); } };
  $('#wt').onchange = (e) => { const v = e.target.value; if (v === '') delete L.weight; else { L.weight = +v; db.profile.weight = +v; } save(); toast(t('Weight saved')); };
  $('#notes').onchange = (e) => { L.notes = e.target.value; save(); };
}
function guessMeal() {
  const hr = new Date().getHours();
  return hr < 11 ? 'breakfast' : hr < 16 ? 'lunch' : hr < 21 ? 'dinner' : 'snacks';
}

// ---------------- ADD FOOD sheet ----------------
function sheet(html) {
  const d = document.createElement('div'); d.className = 'sheet-wrap';
  d.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="x sheet-x" data-close aria-label="${t('Close')}">×</button>${html}</div>`;
  document.body.append(d); document.body.classList.add('noscroll');
  const close = () => { d.dispatchEvent(new Event('closing')); d.remove(); if (!$('.sheet-wrap')) document.body.classList.remove('noscroll'); };
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) close(); });
  return { el: d.firstElementChild, wrap: d, close };
}

function regionTag(f) {
  return f.region && f.region !== 'basic' ? `<span class="tag ${f.region}">${f.region === 'eg' ? t('Egyptian') : t('International')}</span>` : '';
}
function foodRow(f, extra = '') {
  return `<li class="frow" data-f="${h(f.id)}">
    <div class="f-main"><b>${h(fname(f))}</b>${subSpan(f)}
      <div class="small muted">${h(servingTxt(f))} · ${macroMini(f.p, f.c, f.f)} ${regionTag(f)}${extra}</div></div>
    <div class="f-kcal"><b>${r0(f.kcal)}</b><small>${t('kcal')}</small></div>
    <button class="btn sm" data-pick="${h(f.id)}" aria-label="${h(t('Add {x}', { x: fname(f) }))}">+</button></li>`;
}

// Arabic-friendly matching: ignore diacritics and treat أ إ آ ا / ة ه / ى ي as the same
const norm = (s) => String(s || '').toLowerCase()
  .replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
function searchFoods(q, region = 'all', limit = 60) {
  const s = norm(q.trim());
  let list = allFoods();
  if (region !== 'all') list = list.filter((f) => f.region === region || (region === 'custom' && (f.id.startsWith('c-') || f.id.startsWith('bc-'))));
  if (!s) return list.slice(0, limit);
  const words = s.split(/\s+/);
  return list.map((f) => {
    const hay = norm(f.name + ' ' + (f.ar || '') + ' ' + f.cat + ' ' + cat(f.cat));
    if (!words.every((w) => hay.includes(w))) return null;
    const starts = norm(f.name).startsWith(s) || norm(f.ar).startsWith(s);
    return { f, score: (starts ? 0 : 1) + (hay.indexOf(words[0]) / 100) };
  }).filter(Boolean).sort((a, b) => a.score - b.score).slice(0, limit).map((x) => x.f);
}

function openAdd(meal, mode = 'search') {
  const S = sheet(`
    <h3>${t('Add to')} <select id="addMeal" class="inline-sel">${MEALS.map(([k]) => `<option value="${k}" ${k === meal ? 'selected' : ''}>${mealName(k)}</option>`).join('')}</select></h3>
    <div class="tabs" id="addTabs">
      <a href="#" data-t="search">${t('Search')}</a><a href="#" data-t="photo">📷 ${t('AI scan')}</a><a href="#" data-t="barcode">▥ ${t('Barcode')}</a>
      <a href="#" data-t="recent">${t('Recent & ★')}</a><a href="#" data-t="custom">${t('Custom')}</a>
    </div>
    <div id="addBody"></div>`);
  let cleanup = () => {};
  S.wrap.addEventListener('closing', () => cleanup());
  const body = $('#addBody', S.el);
  const curMeal = () => $('#addMeal', S.el).value;
  const onToday = () => ['', '#', '#/', '#/today'].includes(location.hash);
  const added = (f, qty) => { addEntry(state.date, curMeal(), f, qty); toast(t('Added {x}', { x: fname(f) })); if (onToday()) viewToday(); };

  // quantity picker for a food
  function pickQty(f) {
    const Q = sheet(`<h3>${h(fname(f))}</h3>${fsub(f) ? `<p class="muted" dir="auto">${h(fsub(f))}</p>` : ''}
      <p class="small muted">${t('1 serving = {x}', { x: h(servingTxt(f)) })}</p>
      <div class="g2"><label class="fld"><span>${t('Servings')}</span><input type="number" id="qs" value="1" step="0.25" min="0.25" inputmode="decimal"></label>
      <label class="fld"><span>${t('or grams')}</span><input type="number" id="qg" value="${r0(f.g || 100)}" step="5" inputmode="decimal"></label></div>
      <div class="qchips">${[0.5, 1, 1.5, 2, 3].map((x) => `<button class="chip" data-x="${x}">${x}×</button>`).join('')}</div>
      <div class="needs" id="qprev"></div>
      <div class="row gap wrap"><button class="btn" id="qok">${h(t('Add to {x}', { x: mealName(curMeal()) }))}</button>
      <button class="btn ghost" id="qfav">${db.favorites.includes(f.id) ? t('★ Favorite') : t('☆ Favorite')}</button></div>`);
    const qs = $('#qs', Q.el), qg = $('#qg', Q.el);
    const prev = () => {
      const q = +qs.value || 0;
      $('#qprev', Q.el).innerHTML = `<div class="need"><span>${t('kcal')}</span><b>${r0(f.kcal * q)}</b></div><div class="need"><span>${t('Protein')}</span><b>${r1(f.p * q)}</b><em>${t('g')}</em></div><div class="need"><span>${t('Carbs')} / ${t('Fat')}</span><b>${r0(f.c * q)}/${r0(f.f * q)}</b><em>${t('g')}</em></div>`;
    };
    qs.oninput = () => { qg.value = r0((+qs.value || 0) * (f.g || 100)); prev(); };
    qg.oninput = () => { qs.value = Math.round((+qg.value || 0) / (f.g || 100) * 100) / 100; prev(); };
    Q.el.addEventListener('click', (e) => { const c = e.target.closest('[data-x]'); if (c) { qs.value = c.dataset.x; qs.oninput(); } });
    $('#qok', Q.el).onclick = () => { const q = +qs.value; if (!q) return; added(f, q); Q.close(); };
    $('#qfav', Q.el).onclick = (e) => {
      db.favorites = db.favorites.includes(f.id) ? db.favorites.filter((x) => x !== f.id) : [f.id, ...db.favorites];
      if (f.id.startsWith('ai-') && !db.customFoods.some((x) => x.id === f.id)) db.customFoods.unshift({ ...f, meals: 'blds', region: 'basic', cat: 'My foods' });
      save(); e.target.textContent = db.favorites.includes(f.id) ? t('★ Favorite') : t('☆ Favorite');
    };
    prev();
  }
  body.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]');
    if (p) { const f = foodById(p.dataset.pick) || body._extra?.[p.dataset.pick]; if (f) pickQty(f); }
  });

  const tabs = {
    search() {
      body.innerHTML = `<div class="toolbar"><input id="q" type="search" placeholder="${t('Search: koshari, كشري, chicken, pizza…')}" autocomplete="off" dir="auto">
        <select id="reg"><option value="all">${t('All')}</option><option value="eg">${t('Egyptian')}</option><option value="intl">${t('International')}</option><option value="basic">${t('Basic')}</option><option value="custom">${t('My foods')}</option></select></div>
        <ul class="flist" id="res"></ul>`;
      const run = () => {
        const list = searchFoods($('#q', body).value, $('#reg', body).value);
        $('#res', body).innerHTML = list.length ? list.map((f) => foodRow(f)).join('') : `<li class="muted">${t('No match. Try the AI scan, or add it under Custom.')}</li>`;
      };
      $('#q', body).oninput = run; $('#reg', body).onchange = run; run();
      setTimeout(() => $('#q', body)?.focus(), 50);
    },
    recent() {
      const fav = db.favorites.map(foodById).filter(Boolean), rec = db.recent.map(foodById).filter(Boolean).filter((f) => !db.favorites.includes(f.id));
      body.innerHTML = `<h4>★ ${t('Favorites')}</h4><ul class="flist">${fav.map((f) => foodRow(f)).join('') || `<li class="muted small">${t('Tap ☆ Favorite when adding a food.')}</li>`}</ul>
        <h4>${t('Recently eaten')}</h4><ul class="flist">${rec.map((f) => foodRow(f)).join('') || `<li class="muted small">${t('Nothing yet.')}</li>`}</ul>`;
    },
    custom() {
      body.innerHTML = customFoodForm();
      $('#cf', body).onsubmit = (e) => {
        e.preventDefault(); const f = readCustom(e.target); db.customFoods.unshift(f); save();
        toast(t('Saved to My foods')); pickQty(f); e.target.reset();
      };
    },
    barcode() {
      body.innerHTML = `<p class="small muted">${t('Point the camera at the barcode of a packaged product. Data from Open Food Facts.')}</p>
        <div class="cam"><video id="vid" playsinline muted></video><div class="cam-line"></div></div>
        <p id="bcStatus" class="small">${t('Starting camera…')}</p>
        <form id="bcManual" class="row gap"><input id="bcCode" inputmode="numeric" placeholder="${t('or type the barcode number')}"><button class="btn sm">${t('Look up')}</button></form>
        <ul class="flist" id="bcRes"></ul>`;
      const status = (m) => { const s = $('#bcStatus', body); if (s) s.textContent = m; };
      const found = async (code) => {
        status(t('Barcode {x} — looking it up…', { x: code }));
        try {
          const local = db.customFoods.find((x) => x.barcode === code);
          const f = local || await lookupBarcode(code);
          if (!f) { status(t('Product {x} was not found. Add it under Custom.', { x: code })); return; }
          body._extra = { [f.id]: f };
          $('#bcRes', body).innerHTML = foodRow(f);
          status(t('Found it. Tap + to add.'));
          pickQty(f);
        } catch { status(t('Could not reach the product database. Check your internet.')); }
      };
      $('#bcManual', body).onsubmit = (e) => { e.preventDefault(); const c = $('#bcCode', body).value.trim(); if (c) found(c); };
      if (!navigator.mediaDevices?.getUserMedia) { status(t('Camera is not available here. Type the barcode instead.')); return; }
      const sc = scanBarcode($('#vid', body));
      cleanup = sc.stop;
      sc.promise.then((code) => { status(''); found(code); })
        .catch((err) => { if (err.message !== 'stopped') status(t('Camera could not start ({x}). Allow camera access, or type the barcode.', { x: err.name || err.message })); });
      status(t('Hold the barcode inside the frame.'));
    },
    photo() {
      const hasKey = !!db.settings.apiKey;
      body.innerHTML = `
        ${hasKey ? '' : `<div class="alert warn">${t('The AI scanner needs your own Anthropic API key.')} <a href="#/settings" data-close>${t('Add it in Settings')}</a>. ${t('Until then, use Search or Barcode.')}</div>`}
        <p class="small muted">${t('Take a photo of your plate (or choose one), and/or describe it. The AI lists each food with estimated grams and calories — check and adjust before adding.')}</p>
        <label class="photo-drop"><input type="file" accept="image/*" capture="environment" id="ph" hidden>
          <span id="phLabel">${t('📷 Take or choose a photo')}</span><img id="phPrev" alt="" hidden></label>
        <label class="fld"><span>${t('Description (optional)')}</span><input id="phTxt" dir="auto" placeholder="${h(t("e.g. 2 ta'ameya sandwiches and tea with 2 sugars"))}"></label>
        <button class="btn" id="phGo" ${hasKey ? '' : 'disabled'}>${t('Analyse meal')}</button>
        <div id="phOut"></div>`;
      let file = null;
      $('#ph', body).onchange = (e) => {
        file = e.target.files[0]; if (!file) return;
        const img = $('#phPrev', body); img.src = URL.createObjectURL(file); img.hidden = false; $('#phLabel', body).textContent = t('Change photo');
      };
      $('#phGo', body).onclick = async () => {
        const text = $('#phTxt', body).value.trim();
        if (!file && !text) return toast(t('Add a photo or a description'));
        const out = $('#phOut', body), btn = $('#phGo', body);
        btn.disabled = true; out.innerHTML = `<p class="muted"><span class="spin"></span> ${t('Analysing your meal…')}</p>`;
        try {
          const imageB64 = file ? await imageToBase64(file) : null;
          const res = await analyzeMeal({ apiKey: db.settings.apiKey, imageB64, text, lang: getLang() });
          showAI(res, out);
        } catch (err) { out.innerHTML = `<div class="alert bad">${h(t(aiErrorMessage(err)))}</div>`; }
        btn.disabled = false;
      };
    },
  };
  function showAI(res, out) {
    if (!res.items?.length) { out.innerHTML = `<div class="alert warn">${h(res.note || t('No food found.'))}</div>`; return; }
    const items = res.items.map((it) => ({ ...it, on: true }));
    const draw = () => {
      const sum = items.filter((x) => x.on).reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.protein, c: a.c + x.carbs, f: a.f + x.fat }), { kcal: 0, p: 0, c: 0, f: 0 });
      out.innerHTML = `<p class="small muted">${h(res.note || '')}</p>
        <ul class="flist ai">${items.map((x, i) => {
          const fx = { name: x.name, ar: x.name_ar };
          return `<li class="frow">
          <label class="chk"><input type="checkbox" data-on="${i}" ${x.on ? 'checked' : ''}></label>
          <div class="f-main"><b>${h(fname(fx))}</b>${subSpan(fx)}
          <div class="small muted">${macroMini(x.protein, x.carbs, x.fat)} · <span class="tag ${x.confidence}">${t('confidence')}: ${t(x.confidence)}</span></div></div>
          <label class="gram"><input type="number" value="${r0(x.grams)}" data-g="${i}" inputmode="decimal"><small>${t('g')}</small></label>
          <div class="f-kcal"><b>${r0(x.kcal)}</b><small>${t('kcal')}</small></div></li>`;
        }).join('')}</ul>
        <div class="row between"><b>${t('Total')}: ${macroLine(sum)}</b><button class="btn" id="aiAdd">${t('Add selected')}</button></div>`;
    };
    draw();
    out.onchange = (e) => {
      const on = e.target.dataset.on, g = e.target.dataset.g;
      if (on != null) items[on].on = e.target.checked;
      if (g != null) { // rescale macros to the new weight
        const x = items[g], k = (+e.target.value || 0) / (x.grams || 1);
        Object.assign(x, { grams: +e.target.value || 0, kcal: x.kcal * k, protein: x.protein * k, carbs: x.carbs * k, fat: x.fat * k });
      }
      draw();
    };
    out.onclick = (e) => {
      if (e.target.id !== 'aiAdd') return;
      const sel = items.filter((x) => x.on);
      for (const x of sel) {
        const f = { id: 'ai-' + uid(), name: x.name, ar: x.name_ar, serving: t('{x} g (AI estimate)', { x: r0(x.grams) }), g: r0(x.grams), kcal: r0(x.kcal), p: r1(x.protein), c: r1(x.carbs), f: r1(x.fat), meals: 'blds' };
        addEntry(state.date, curMeal(), f, 1);
      }
      toast(t('Added {x} items', { x: sel.length })); S.close(); if (onToday()) viewToday();
    };
  }
  const tabBar = $('#addTabs', S.el);
  const go = (tab) => { cleanup(); cleanup = () => {}; $$('a', tabBar).forEach((a) => a.classList.toggle('on', a.dataset.t === tab)); tabs[tab](); };
  tabBar.onclick = (e) => { const a = e.target.closest('a'); if (a) { e.preventDefault(); go(a.dataset.t); } };
  go(mode);
}

function customFoodForm() {
  return `<form id="cf" class="g2">
    <label class="fld span3"><span>${t('Food name')}</span><input name="name" required dir="auto"></label>
    <label class="fld"><span>${AR() ? t('English name (optional)') : t('Arabic name (optional)')}</span><input name="other" dir="auto"></label>
    <label class="fld"><span>${t('Serving (e.g. 1 plate)')}</span><input name="serving" required dir="auto" value="${h(t('1 serving'))}"></label>
    <label class="fld"><span>${t('Serving weight')} <em>${t('g')}</em></span><input name="g" type="number" step="any" value="100"></label>
    <label class="fld"><span>${t('Calories')} <em>${t('kcal / serving')}</em></span><input name="kcal" type="number" step="any" required></label>
    <label class="fld"><span>${t('Protein')} <em>${t('g')}</em></span><input name="p" type="number" step="any" value="0"></label>
    <label class="fld"><span>${t('Carbs')} <em>${t('g')}</em></span><input name="c" type="number" step="any" value="0"></label>
    <label class="fld"><span>${t('Fat')} <em>${t('g')}</em></span><input name="f" type="number" step="any" value="0"></label>
    <label class="fld"><span>${t('Type')}</span><select name="region"><option value="eg">${t('Egyptian')}</option><option value="intl">${t('International')}</option><option value="basic" selected>${t('Basic')}</option></select></label>
    <div class="span3"><button class="btn">${t('Save food')}</button></div></form>`;
}
function readCustom(form) {
  const v = Object.fromEntries(new FormData(form));
  const main = v.name.trim(), other = v.other.trim();
  // keep `name` in English and `ar` in Arabic, whichever language the form was filled in
  const name = AR() ? (other || main) : main, ar = AR() ? main : other;
  return { id: 'c-' + uid(), name, ar, region: v.region, cat: 'My foods', serving: v.serving, g: +v.g || 100,
    kcal: +v.kcal || 0, p: +v.p || 0, c: +v.c || 0, f: +v.f || 0, meals: 'blds' };
}

// ---------------- PLANS ----------------
function viewPlans() {
  const act = activePlan();
  app.innerHTML = `<div class="row between"><h2>${t('My nutrition plans')}</h2><a class="btn" href="#/plan/new">${t('+ New plan')}</a></div>
    <p class="muted small">${t('Make as many plans as you like (e.g. "Cutting", "Ramadan", "Maintenance"). The active plan sets your daily targets.')}</p>
    ${db.plans.length ? `<div class="grid-cards">${db.plans.map((p) => `<div class="pcard plan ${act && act.id === p.id ? 'active' : ''}">
      <div class="pc-top"><b>${h(p.name)}</b>${act && act.id === p.id ? `<span class="pill good">${t('Active')}</span>` : ''}<span class="pill">${h(t(SPLITS[p.split]?.[0] || ''))}</span></div>
      <div class="big-kcal">${r0(p.kcal)} <small>${t('kcal/day')}</small></div>
      <div class="small muted">${t('Protein')} ${p.p} ${t('g')} · ${t('Carbs')} ${p.c} ${t('g')} · ${t('Fat')} ${p.f} ${t('g')} · ${p.mealsPerDay} ${t('meals')} · ${t('food')} ${cuisineLabel(p.cuisine)}</div>
      <div class="small muted">${t('Goal')}: ${goalLabel(p.profile)}</div>
      <div class="row gap wrap" style="margin-top:.6rem">
        ${act && act.id === p.id ? '' : `<button class="btn sm" data-act="${p.id}">${t('Make active')}</button>`}
        <a class="btn sm ghost" href="#/plan/${p.id}">${t('Open / edit')}</a>
        <button class="btn sm ghost" data-dup="${p.id}">${t('Duplicate')}</button>
        <button class="btn sm danger ghost" data-del="${p.id}">${t('Delete')}</button>
      </div></div>`).join('')}</div>` : `<div class="card center"><p>${t('No plans yet.')}</p><a class="btn" href="#/plan/new">${t('Create my first plan')}</a></div>`}`;
  app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act) { db.activePlanId = b.dataset.act; save(); toast(t('Plan activated')); viewPlans(); }
    if (b.dataset.dup) {
      const p = db.plans.find((x) => x.id === b.dataset.dup);
      const c = JSON.parse(JSON.stringify(p)); c.id = uid(); c.name = p.name + ' ' + t('(copy)'); c.createdAt = new Date().toISOString();
      db.plans.push(c); save(); viewPlans();
    }
    if (b.dataset.del) {
      const p = db.plans.find((x) => x.id === b.dataset.del);
      if (!(await confirmBox(t('Delete the plan "{x}"? Your food log is kept.', { x: p.name })))) return;
      db.plans = db.plans.filter((x) => x.id !== p.id);
      if (db.activePlanId === p.id) db.activePlanId = db.plans[0]?.id || null;
      save(); viewPlans();
    }
  };
}

function viewPlanEdit(id) {
  const isNew = id === 'new' || !db.plans.some((p) => p.id === id);
  const pr = { ...db.profile };
  const p = isNew ? { id: uid(), name: t('My plan'), split: 'balanced', mealsPerDay: 4, cuisine: 'mixed', pP: 25, cP: 50, fP: 25, profile: pr }
    : JSON.parse(JSON.stringify(db.plans.find((x) => x.id === id)));
  const prof = p.profile || pr;
  const opt = (v, cur, label) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;
  app.innerHTML = `<p><a href="#/plans">${t('‹ All plans')}</a></p><h2>${isNew ? t('New nutrition plan') : t('Edit plan')}</h2>
  <form id="pf">
    <div class="card"><h3>${t('1 · About you')}</h3><div class="g3">
      <label class="fld span3"><span>${t('Plan name')}</span><input name="name" value="${h(p.name)}" required dir="auto"></label>
      <label class="fld"><span>${t('Sex')}</span><select name="sex">${opt('female', prof.sex, t('Female'))}${opt('male', prof.sex, t('Male'))}</select></label>
      <label class="fld"><span>${t('Age')} <em>${t('years')}</em></span><input name="age" type="number" value="${prof.age}" required inputmode="numeric"></label>
      <label class="fld"><span>${t('Height')} <em>${t('cm')}</em></span><input name="height" type="number" step="any" value="${prof.height}" required inputmode="decimal"></label>
      <label class="fld"><span>${t('Weight')} <em>${t('kg')}</em></span><input name="weight" type="number" step="any" value="${prof.weight}" required inputmode="decimal"></label>
      <label class="fld span2"><span>${t('Activity')}</span><select name="activity">${ACTIVITY.map(([v, l]) => opt(v, +prof.activity, t(l))).join('')}</select>
        <small class="muted">${t('Choose the activity of your normal day without workouts — training days get extra calories in step 5.')}</small></label>
    </div></div>
    <div class="card"><h3>${t('2 · Goal')}</h3><div class="g3">
      <label class="fld"><span>${t('Goal')}</span><select name="goal">${opt('lose', prof.goal, t('Lose weight'))}${opt('maintain', prof.goal, t('Maintain'))}${opt('gain', prof.goal, t('Gain weight / muscle'))}</select></label>
      <label class="fld"><span>${t('Speed')} <em>${t('kg per week')}</em></span><select name="rate">${[0.25, 0.5, 0.75, 1].map((v) => opt(v, +prof.rate, `${v} ${t('kg')}`)).join('')}</select></label>
      <label class="fld"><span>${t('Override calories')} <em>${t('optional')}</em></span><input name="override" type="number" value="${p.override || ''}" placeholder="${t('auto')}" inputmode="numeric"></label>
    </div><div id="calcOut" class="calc"></div></div>
    <div class="card"><h3>${t('3 · Macros & meals')}</h3><div class="g3">
      <label class="fld"><span>${t('Diet style')}</span><select name="split">${Object.entries(SPLITS).map(([k, v]) => opt(k, p.split, t(v[0]))).join('')}</select></label>
      <label class="fld"><span>${t('Protein')} <em>${t('% kcal')}</em></span><input name="pP" type="number" value="${p.pP}"></label>
      <label class="fld"><span>${t('Carbs')} <em>${t('% kcal')}</em></span><input name="cP" type="number" value="${p.cP}"></label>
      <label class="fld"><span>${t('Fat')} <em>${t('% kcal')}</em></span><input name="fP" type="number" value="${p.fP}"></label>
      <label class="fld"><span>${t('Meals per day')}</span><select name="mealsPerDay">${opt(3, p.mealsPerDay, t('3 meals'))}${opt(4, p.mealsPerDay, t('3 meals + 1 snack'))}${opt(5, p.mealsPerDay, t('3 meals + 2 snacks'))}</select></label>
      <label class="fld"><span>${t('Food style')}</span><select name="cuisine">${opt('mixed', p.cuisine, t('Mixed (Egyptian + international)'))}${opt('eg', p.cuisine, t('Mostly Egyptian'))}${opt('intl', p.cuisine, t('Mostly international'))}</select></label>
    </div><div id="macroOut" class="needs"></div></div>
    <div class="card"><div class="row between"><h3>${t('4 · Daily menu')}</h3><button type="button" class="btn sm ghost" id="regen">${t('↻ Generate new menu')}</button></div>
      <p class="small muted">${t('A sample day that fits your plan. Regenerate for new ideas, remove items, or add your own.')}</p>
      <div id="menu"></div></div>
    <div class="card"><h3>${t('5 · Training days')}</h3><div class="g3">
      <label class="fld"><span>${t('Workout plan')}</span><select name="workoutId">${opt('', p.workoutId || '', t('My active workout plan'))}${db.workoutPlans.map((w) => opt(w.id, p.workoutId || '', h(w.name))).join('')}</select></label>
      <label class="fld"><span>${t('On training days')}</span><select name="trainMode">${opt('auto', p.trainMode || 'auto', t('Add the calories my workout burns'))}${opt('custom', p.trainMode, t('Add a fixed amount'))}${opt('none', p.trainMode, t('Same calories every day'))}</select></label>
      <label class="fld"><span>${t('Fixed amount')} <em>${t('kcal')}</em></span><input name="trainExtra" type="number" step="50" value="${p.trainExtra ?? 250}"></label>
    </div><p class="small muted" id="trainOut"></p>
    ${db.workoutPlans.length ? '' : `<p class="small"><a href="#/wplan/new">${t('Build my workout plan')}</a></p>`}</div>
    <div class="savebar"><button class="btn">${isNew ? t('Save plan') : t('Save changes')}</button><label class="chk"><input type="checkbox" name="activate" ${isNew || db.activePlanId === p.id ? 'checked' : ''}> <span>${t('Make this my active plan')}</span></label></div>
  </form>`;
  const form = $('#pf');
  const read = () => {
    const v = Object.fromEntries(new FormData(form));
    ['age', 'height', 'weight', 'activity', 'rate', 'pP', 'cP', 'fP', 'mealsPerDay'].forEach((k) => (v[k] = +v[k]));
    return v;
  };
  const recalc = () => {
    const v = read(); const tg = calcTarget(v);
    const kcal = +v.override || tg.kcal;
    const g = macroGrams(kcal, v.pP, v.cP, v.fP);
    const sum = v.pP + v.cP + v.fP;
    $('#calcOut').innerHTML = `<p>${t('BMR (Mifflin-St Jeor)')}: <b>${tg.bmr}</b> ${t('kcal')} · ${t('Daily burn (TDEE)')}: <b>${tg.tdee}</b> ${t('kcal')}</p>
      <p>${t('Your daily target')}: <b class="big-kcal-inline">${kcal} ${t('kcal')}</b> ${v.goal === 'lose' ? t('(−{x} kcal/day → about {y} kg/week)', { x: r0(v.rate * 1100), y: v.rate }) : v.goal === 'gain' ? t('(+{x} kcal/day)', { x: r0(v.rate * 1100) }) : ''}</p>
      ${tg.warn && !v.override ? `<p class="bad-t small">${tg.warn}</p>` : ''}`;
    $('#macroOut').innerHTML = `<div class="need"><span>${t('Protein')}</span><b>${g.p} ${t('g')}</b><em>${r1(g.p / v.weight)} ${t('g/kg')}</em></div>
      <div class="need"><span>${t('Carbs')}</span><b>${g.c} ${t('g')}</b></div><div class="need"><span>${t('Fat')}</span><b>${g.f} ${t('g')}</b></div>
      ${sum !== 100 ? `<p class="bad-t small span3">${t('Percentages add up to {x}%, they should add to 100%.', { x: sum })}</p>` : ''}`;
    Object.assign(p, { kcal, ...g, cuisine: v.cuisine, mealsPerDay: v.mealsPerDay });
    const wp = (v.workoutId && db.workoutPlans.find((x) => x.id === v.workoutId)) || activeWorkout();
    const tOut = $('#trainOut');
    if (tOut) {
      if (!wp) tOut.textContent = t('No workout plan yet.');
      else if (v.trainMode === 'none') tOut.textContent = t('{x} kcal every day.', { x: kcal });
      else {
        const days = wp.days.filter((x) => x.items.length);
        const add = v.trainMode === 'custom' ? +v.trainExtra || 0 : round50(days.reduce((a, x) => a + dayEstimate(x, v.weight).kcal, 0) / Math.max(days.length, 1));
        tOut.textContent = t('Training days: about {x} kcal (+{y}). Rest days: {z} kcal. Workout plan: {w}.', { x: kcal + add, y: add, z: kcal, w: wp.name });
      }
    }
    return v;
  };
  const drawMenu = () => {
    if (!p.mealPlan) p.mealPlan = generateMealPlan(p);
    const share = MEAL_SHARE[p.mealsPerDay] || MEAL_SHARE[4];
    const all = Object.values(p.mealPlan).flat(), tot = totals(all);
    $('#menu').innerHTML = MEALS.filter(([k]) => share[k] > 0 || p.mealPlan[k]?.length).map(([k]) => {
      const it = p.mealPlan[k] || [], mt = totals(it);
      return `<div class="menu-meal"><div class="row between"><b>${mealName(k)}</b><span class="small muted">${r0(mt.kcal)} / ~${r0(p.kcal * (share[k] || 0))} ${t('kcal')}</span></div>
        <ul class="entries">${it.map((e, i) => `<li><div class="en-main">${h(fname(e.food))}${subSpan(e.food)}<div class="small muted">${r1(e.qty)} × ${h(srv(e.food.serving))}</div></div>
          <div class="en-qty"><span>${r0(e.food.kcal * e.qty)}</span></div><button type="button" class="x" data-rm="${k}:${i}" aria-label="${t('Remove')}">×</button></li>`).join('')}</ul>
        <button type="button" class="btn ghost sm" data-madd="${k}">${t('+ Add')}</button></div>`;
    }).join('') + `<p class="small"><b>${t('Menu total')}: ${macroLine(tot)}</b> <span class="muted">(${t('target')} ${r0(p.kcal)} ${t('kcal')})</span></p>`;
  };
  form.addEventListener('input', (e) => {
    if (e.target.name === 'split' && e.target.value !== 'custom') {
      const s = SPLITS[e.target.value]; form.pP.value = s[1]; form.cP.value = s[2]; form.fP.value = s[3];
    } else if (['pP', 'cP', 'fP'].includes(e.target.name)) form.split.value = 'custom';
    recalc();
    if (['cuisine', 'mealsPerDay', 'goal', 'rate', 'weight', 'height', 'age', 'sex', 'activity', 'override', 'split'].includes(e.target.name)) { p.mealPlan = null; drawMenu(); }
  });
  $('#regen').onclick = () => { p.mealPlan = generateMealPlan(p); drawMenu(); };
  $('#menu').onclick = (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { const [k, i] = rm.dataset.rm.split(':'); p.mealPlan[k].splice(+i, 1); drawMenu(); }
    const ad = e.target.closest('[data-madd]');
    if (ad) {
      const k = ad.dataset.madd;
      const S = sheet(`<h3>${h(t('Add to {x}', { x: mealName(k) }))}</h3><div class="toolbar"><input id="mq" type="search" placeholder="${t('Search foods')}" dir="auto"></div><ul class="flist" id="mres"></ul>`);
      const run = () => { $('#mres', S.el).innerHTML = searchFoods($('#mq', S.el).value).map((f) => foodRow(f)).join(''); };
      $('#mq', S.el).oninput = run; run();
      S.el.addEventListener('click', (ev) => {
        const pk = ev.target.closest('[data-pick]'); if (!pk) return;
        p.mealPlan[k] = p.mealPlan[k] || []; p.mealPlan[k].push({ food: snap(foodById(pk.dataset.pick)), qty: 1 });
        S.close(); drawMenu();
      });
    }
  };
  form.onsubmit = (e) => {
    e.preventDefault(); const v = recalc();
    if (v.pP + v.cP + v.fP !== 100) return toast(t('Macro percentages must add up to 100%'));
    const profile = { sex: v.sex, age: v.age, height: v.height, weight: v.weight, activity: v.activity, goal: v.goal, rate: v.rate };
    Object.assign(p, { name: v.name, split: v.split, pP: v.pP, cP: v.cP, fP: v.fP, override: +v.override || null, profile, workoutId: v.workoutId || null, trainMode: v.trainMode, trainExtra: +v.trainExtra || 0, updatedAt: new Date().toISOString() });
    if (isNew) { p.createdAt = new Date().toISOString(); db.plans.push(p); } else db.plans[db.plans.findIndex((x) => x.id === p.id)] = p;
    db.profile = profile;
    if (v.activate) db.activePlanId = p.id;
    save(); toast(t('Plan saved')); location.hash = '#/plans';
  };
  recalc(); drawMenu();
}

// ---------------- RECOMMENDATIONS ----------------
function viewRecommend() {
  const d = todayISO(), T = targetsFor(d), tt = dayTotals(d);
  const left = { kcal: T.kcal - tt.kcal, p: T.p - tt.p, c: T.c - tt.c, f: T.f - tt.f };
  const st = viewRecommend.st ||= { meal: guessMeal(), region: activePlan()?.cuisine || 'mixed' };
  const share = (MEAL_SHARE[T.mealsPerDay] || MEAL_SHARE[4])[st.meal] || 0.15;
  const L = db.log[d];
  const mealDone = L ? totals(L.meals[st.meal]).kcal : 0;
  // budget for this meal: its share of the day, but never more than what is left
  const budget = Math.max(0, Math.min(left.kcal, Math.max(T.kcal * share - mealDone, left.kcal > 0 ? Math.min(left.kcal, 150) : 0)));
  const tag = MEALS.find((m) => m[0] === st.meal)[2];
  const pool = allFoods().filter((f) => f.meals.includes(tag) && regionOK(f, st.region) && f.kcal > 0);
  const needP = left.p > 0 ? left.p / Math.max(left.kcal, 1) : 0; // g protein still needed per kcal left
  const score = (f) => {
    const fitK = budget > 0 ? Math.abs(f.kcal - budget * 0.8) / Math.max(budget, 100) : f.kcal / 100;
    const pd = f.p / f.kcal;
    const fatPen = left.f < 10 && f.f > 10 ? 0.5 : 0;
    return fitK - Math.min(pd, 0.15) * (needP > 0.06 ? 8 : 3) + fatPen;
  };
  const fits = pool.filter((f) => f.kcal <= Math.max(budget * 1.15, 120)).sort((a, b) => score(a) - score(b));
  const pick = (test, n) => fits.filter(test).slice(0, n);
  const egPicks = pick((f) => f.region === 'eg', 6), intlPicks = pick((f) => f.region === 'intl', 6);
  const highP = pool.filter((f) => f.kcal <= Math.max(budget, 250)).sort((a, b) => b.p / b.kcal - a.p / a.kcal).slice(0, 6);
  const light = allFoods().filter((f) => f.kcal > 0 && f.kcal <= 100 && f.meals.includes('s')).sort((a, b) => b.p / b.kcal - a.p / a.kcal).slice(0, 6);
  const favFit = db.favorites.map(foodById).filter((f) => f && f.kcal <= Math.max(budget * 1.15, 150)).slice(0, 6);
  // simple combo: main + side for the meal budget
  const combos = [];
  if (budget > 250) {
    const mains = fits.filter((f) => !MAIN_EXCLUDE.has(f.cat) && f.kcal < budget * 0.85).slice(0, 8);
    const sides = pool.filter((f) => SIDE_CATS.has(f.cat));
    for (const m of mains) {
      const rest = budget - m.kcal;
      const s = sides.filter((x) => x.kcal <= rest && x.id !== m.id).sort((a, b) => Math.abs(rest * 0.7 - a.kcal) - Math.abs(rest * 0.7 - b.kcal))[combos.length % 3];
      if (s) combos.push([m, s]);
      if (combos.length >= 4) break;
    }
  }
  const tips = [];
  if (left.kcal < 0) tips.push(t('You are {x} kcal over today. Choose water, tea without sugar, salad or vegetables if you are still hungry, and a walk helps.', { x: r0(-left.kcal) }));
  if (left.p > 30 && left.kcal > 0) tips.push(t('You still need {x} g protein. Good Egyptian picks: gebna areesh, eggs, ful, grilled chicken or fish, termes, Greek yogurt.', { x: r0(left.p) }));
  if (L && L.water < db.settings.waterGoal / 2 && new Date().getHours() > 14) tips.push(t('Only {x} glasses of water so far. Aim for {y}.', { x: L.water, y: db.settings.waterGoal }));
  if (left.f < 5 && left.kcal > 200) tips.push(t('Your fat budget is almost used. Prefer grilled or boiled foods over fried ones, and go easy on oil, tahini and ghee.'));
  if (left.c < 0) tips.push(t('Carbs are over target. Swap bread or rice for extra vegetables or salad at the next meal.'));
  if (!tips.length) tips.push(t('You are on track. Keep meals balanced: a protein, a vegetable or salad, and a carb portion that fits.'));

  const card = (f) => `<div class="rcard"><div><b>${h(fname(f))}</b>${fsub(f) ? `<div class="muted small" dir="auto">${h(fsub(f))}</div>` : ''}
      <div class="small muted">${h(srv(f.serving))} · ${macroMini(f.p, f.c, f.f)}</div></div>
      <div class="rc-r"><b>${r0(f.kcal)}</b><small>${t('kcal')}</small><button class="btn sm" data-radd="${h(f.id)}">${t('+ Add')}</button></div></div>`;
  const section = (title, list, sub = '') => list.length ? `<h3>${title}</h3>${sub ? `<p class="small muted">${sub}</p>` : ''}<div class="rgrid">${list.map(card).join('')}</div>` : '';
  const mn = mealName(st.meal);

  app.innerHTML = `<h2>${t('Meal recommendations')}</h2>
    <div class="card summary-sm">
      <div class="needs">
        <div class="need"><span>${t('kcal left today')}</span><b dir="ltr" class="${left.kcal < 0 ? 'bad-t' : ''}">${r0(left.kcal)}</b></div>
        <div class="need"><span>${t('Protein left')}</span><b>${r0(Math.max(0, left.p))}</b><em>${t('g')}</em></div>
        <div class="need"><span>${t('Budget for {x}', { x: mn })}</span><b>${r0(budget)}</b><em>${t('kcal')}</em></div>
      </div>
      <div class="chips">${MEALS.map(([k]) => `<button class="chip ${st.meal === k ? 'on' : ''}" data-meal="${k}">${mealName(k)}</button>`).join('')}</div>
      <div class="chips">${[['mixed', t('All food')], ['eg', t('Egyptian')], ['intl', t('International')]].map(([k, l]) => `<button class="chip ${st.region === k ? 'on' : ''}" data-reg="${k}">${l}</button>`).join('')}</div>
    </div>
    <div class="card"><h3>${t('💡 Tips for you')}</h3><ul class="tips">${tips.map((x) => `<li>${h(x)}</li>`).join('')}</ul></div>
    ${combos.length ? `<h3>${t('Complete {x} ideas', { x: mn })}</h3><div class="rgrid">${combos.map(([m, s]) => `<div class="rcard combo"><div><b>${h(fname(m))}</b> + <b>${h(fname(s))}</b>
       <div class="small muted">${h(srv(m.serving))} + ${h(srv(s.serving))} · ${P()} ${r1(m.p + s.p)} ${t('g')}</div></div>
       <div class="rc-r"><b>${r0(m.kcal + s.kcal)}</b><small>${t('kcal')}</small><button class="btn sm" data-combo="${h(m.id)}|${h(s.id)}">${t('+ Add both')}</button></div></div>`).join('')}</div>` : ''}
    ${st.region !== 'intl' ? section(t('🇪🇬 Egyptian picks that fit'), egPicks) : ''}
    ${st.region !== 'eg' ? section(t('🌍 International picks that fit'), intlPicks) : ''}
    ${section(t('💪 High-protein choices'), highP, t('Most protein for the calories.'))}
    ${section(t('★ Your favorites that fit'), favFit)}
    ${section(t('🥗 Light snacks (≤ 100 kcal)'), light, t('For when you are hungry but close to your target.'))}`;
  app.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.meal) { st.meal = b.dataset.meal; return viewRecommend(); }
    if (b.dataset.reg) { st.region = b.dataset.reg; return viewRecommend(); }
    if (b.dataset.radd) { const f = foodById(b.dataset.radd); addEntry(d, st.meal, f, 1); toast(t('Added {x} to {y}', { x: fname(f), y: mn })); return viewRecommend(); }
    if (b.dataset.combo) { b.dataset.combo.split('|').forEach((id) => addEntry(d, st.meal, foodById(id), 1)); toast(t('Added to {x}', { x: mn })); return viewRecommend(); }
  };
}

// ---------------- HISTORY ----------------
function viewHistory() {
  const st = viewHistory.st ||= { days: 7 };
  const T = targetsFor();
  const days = Array.from({ length: st.days }, (_, i) => addDays(todayISO(), i - st.days + 1));
  const rows = days.map((d) => ({ d, t: dayTotals(d), logged: dayHasFood(d), w: db.log[d]?.weight, water: db.log[d]?.water || 0, burn: sessionKcal(d) + activityKcal(d), wk: doneSessions(d).length }));
  const workouts = rows.reduce((a, r) => a + r.wk, 0), burned = rows.reduce((a, r) => a + r.burn, 0);
  const logged = rows.filter((r) => r.logged);
  const avg = (k) => logged.length ? logged.reduce((a, r) => a + r.t[k], 0) / logged.length : 0;
  let streak = 0; for (let d = todayISO(); dayHasFood(d); d = addDays(d, -1)) streak++;
  const onTarget = logged.filter((r) => Math.abs(r.t.kcal - T.kcal) <= T.kcal * 0.1).length;
  const max = Math.max(T.kcal * 1.3, ...rows.map((r) => r.t.kcal));
  const W = 640, H = 220, pad = 30, bw = (W - pad * 2) / rows.length;
  const y = (v) => H - pad - (v / max) * (H - pad * 2);
  // in Arabic the days run right-to-left like the text
  const xAt = (i) => (AR() ? W - pad - (i + 1) * bw : pad + i * bw);
  const chart = `<svg viewBox="0 0 ${W} ${H}" class="hchart" role="img" aria-label="${t('Calories per day')}">
    <line x1="${pad}" x2="${W - pad}" y1="${y(T.kcal)}" y2="${y(T.kcal)}" class="h-target"/>
    <text x="${AR() ? pad : W - pad}" y="${y(T.kcal) - 5}" class="h-lab" text-anchor="${AR() ? 'start' : 'end'}">${t('target')} ${r0(T.kcal)}</text>
    ${rows.map((r, i) => {
      const x = xAt(i) + bw * 0.15, w = bw * 0.7, over = r.t.kcal > T.kcal * 1.1;
      return `<rect x="${x}" y="${y(r.t.kcal)}" width="${w}" height="${Math.max(0, H - pad - y(r.t.kcal))}" rx="3" class="h-bar ${over ? 'over' : ''}"><title>${niceDate(r.d)}: ${r0(r.t.kcal)} ${t('kcal')}</title></rect>
        ${rows.length <= 14 || i % 5 === 0 ? `<text x="${x + w / 2}" y="${H - 10}" class="h-lab" text-anchor="middle">${new Date(r.d + 'T12:00').toLocaleDateString(locale(), rows.length <= 7 ? { weekday: 'short' } : { day: 'numeric', month: 'numeric' })}</text>` : ''}`;
    }).join('')}</svg>`;
  const weights = Object.entries(db.log).filter(([, v]) => v.weight).sort(([a], [b]) => a.localeCompare(b));
  app.innerHTML = `<h2>${t('History & progress')}</h2>
    <div class="chips">${[7, 14, 30].map((n) => `<button class="chip ${st.days === n ? 'on' : ''}" data-days="${n}">${t('{x} days', { x: n })}</button>`).join('')}</div>
    <div class="needs four">
      <div class="need"><span>${t('Avg kcal')}</span><b>${r0(avg('kcal'))}</b><em>${t('target')} ${r0(T.kcal)}</em></div>
      <div class="need"><span>${t('Avg protein')}</span><b>${r0(avg('p'))}</b><em>${t('g')} (${t('target')} ${T.p})</em></div>
      <div class="need"><span>${t('Workouts')}</span><b>${workouts}</b><em>${t('{x} days', { x: st.days })}</em></div>
      <div class="need"><span>${t('Burned')}</span><b>${r0(burned)}</b><em>${t('kcal')}</em></div>
      <div class="need"><span>${t('Days on target')}</span><b>${onTarget}/${logged.length}</b><em>${t('within ±10%')}</em></div>
      <div class="need"><span>${t('Streak')}</span><b>${streak}</b><em>${t('days logged')}</em></div>
    </div>
    <div class="card">${chart}</div>
    <div class="card"><h3>${t('Daily log')}</h3><div class="tablewrap"><table class="tbl"><thead><tr><th>${t('Day')}</th><th>${t('kcal')}</th><th>${P()}</th><th>${C()}</th><th>${F()}</th><th>${t('Water')}</th><th>${t('Burned')}</th><th>${t('Weight')}</th></tr></thead>
      <tbody>${rows.slice().reverse().map((r) => `<tr><td><a href="#/today" data-go="${r.d}">${niceDate(r.d)}</a></td><td>${r.logged ? r0(r.t.kcal) : '—'}</td><td>${r.logged ? r0(r.t.p) : ''}</td><td>${r.logged ? r0(r.t.c) : ''}</td><td>${r.logged ? r0(r.t.f) : ''}</td><td>${r.water || ''}</td><td>${r.burn ? (r.wk ? '💪 ' : '') + r0(r.burn) : ''}</td><td>${r.w ?? ''}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h3>${t('Weight')}</h3>${weights.length ? `<p>${t('Start')}: <b>${weights[0][1].weight} ${t('kg')}</b> (${niceDate(weights[0][0])}) · ${t('Latest')}: <b>${weights.at(-1)[1].weight} ${t('kg')}</b> (${niceDate(weights.at(-1)[0])}) ·
      ${t('Change')}: <b><span dir="ltr">${r1(weights.at(-1)[1].weight - weights[0][1].weight)}</span> ${t('kg')}</b></p>${weightChart(weights)}` : `<p class="muted small">${t('Log your weight on the Today page to see your progress here.')}</p>`}</div>`;
  app.onclick = (e) => {
    const b = e.target.closest('[data-days]'); if (b) { st.days = +b.dataset.days; viewHistory(); }
    const g = e.target.closest('[data-go]'); if (g) state.date = g.dataset.go;
  };
}
function weightChart(ws) {
  if (ws.length < 2) return '';
  const W = 640, H = 180, pad = 34, vals = ws.map(([, v]) => v.weight), lo = Math.min(...vals) - 1, hi = Math.max(...vals) + 1;
  const t0 = new Date(ws[0][0]).getTime(), t1 = new Date(ws.at(-1)[0]).getTime() || t0 + 1;
  const fr = (d) => (new Date(d).getTime() - t0) / Math.max(t1 - t0, 1);
  const x = (d) => (AR() ? W - pad - fr(d) * (W - pad * 2) : pad + fr(d) * (W - pad * 2));
  const y = (v) => H - pad - ((v - lo) / (hi - lo)) * (H - pad * 2);
  const lx = AR() ? W - 4 : 4, anchor = AR() ? 'end' : 'start';
  const pts = ws.map(([d, v]) => `${x(d)},${y(v.weight)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" class="hchart"><text x="${lx}" y="${y(hi - 1) + 4}" class="h-lab" text-anchor="${anchor}">${r1(hi - 1)}</text><text x="${lx}" y="${y(lo + 1) + 4}" class="h-lab" text-anchor="${anchor}">${r1(lo + 1)}</text>
    <polyline points="${pts}" class="w-line"/>${ws.map(([d, v]) => `<circle cx="${x(d)}" cy="${y(v.weight)}" r="4" class="w-pt"><title>${niceDate(d)}: ${v.weight} ${t('kg')}</title></circle>`).join('')}</svg>`;
}

// ---------------- FOODS ----------------
function viewFoods() {
  const st = viewFoods.st ||= { q: '', region: 'all' };
  app.innerHTML = `<h2>${t('Food database')}</h2><p class="muted small">${t('{x} built-in Egyptian & international foods, plus {y} of your own. Search in English or Arabic.', { x: FOODS.length, y: db.customFoods.length })}</p>
    <details class="card"><summary><h3>${t('+ Add my own food')}</h3></summary>${customFoodForm()}</details>
    <div class="toolbar"><input id="fq" type="search" placeholder="${t('Search foods…')}" value="${h(st.q)}" dir="auto">
      <select id="fr">${[['all', t('All')], ['eg', t('Egyptian')], ['intl', t('International')], ['basic', t('Basic')], ['custom', t('My foods')]].map(([v, l]) => `<option value="${v}" ${st.region === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <ul class="flist" id="fl"></ul>`;
  const run = () => {
    st.q = $('#fq').value; st.region = $('#fr').value;
    $('#fl').innerHTML = searchFoods(st.q, st.region, 400).map((f) => foodRow(f, ` <span class="tag">${h(cat(f.cat))}</span>` + (f.id.startsWith('c-') || f.id.startsWith('bc-') ? ` <button class="linkbtn" data-delfood="${h(f.id)}">${t('delete')}</button>` : ''))).join('');
  };
  $('#fq').oninput = run; $('#fr').onchange = run; run();
  $('#cf').onsubmit = (e) => { e.preventDefault(); db.customFoods.unshift(readCustom(e.target)); save(); e.target.reset(); toast(t('Food saved')); run(); };
  app.onclick = async (e) => {
    const del = e.target.closest('[data-delfood]');
    if (del) { if (await confirmBox(t('Delete this food from My foods?'))) { db.customFoods = db.customFoods.filter((f) => f.id !== del.dataset.delfood); save(); run(); } return; }
    const p = e.target.closest('[data-pick]'); if (p) { state.date = todayISO(); openAddWith(foodById(p.dataset.pick)); }
  };
}
function openAddWith(f) {
  // quick add from the Foods page: choose the meal, then quantity
  const S = sheet(`<h3>${h(t('Add {x}', { x: fname(f) }))}</h3><p class="small muted">${h(srv(f.serving))} · ${r0(f.kcal)} ${t('kcal')}</p>
    <div class="g2"><label class="fld"><span>${t('Meal')}</span><select id="om">${MEALS.map(([k]) => `<option value="${k}" ${k === guessMeal() ? 'selected' : ''}>${mealName(k)}</option>`).join('')}</select></label>
    <label class="fld"><span>${t('Servings')}</span><input id="oq" type="number" value="1" step="0.25" inputmode="decimal"></label></div>
    <button class="btn" id="ook">${t('Add to today')}</button>`);
  $('#ook', S.el).onclick = () => { addEntry(todayISO(), $('#om', S.el).value, f, +$('#oq', S.el).value || 1); toast(t('Added to today')); S.close(); };
}

// ---------------- SETTINGS ----------------
function viewSettings() {
  const s = db.settings;
  app.innerHTML = `<h2>${t('Settings')}</h2>
  <div class="card"><h3>🌐 ${t('Language')}</h3>
    <div class="chips"><button class="chip ${AR() ? '' : 'on'}" data-lang="en">English</button><button class="chip ${AR() ? 'on' : ''}" data-lang="ar">العربية</button></div></div>
  <div class="card"><h3>${t('📷 AI meal scanner')}</h3>
    <p class="small muted">${t('The photo scanner uses Claude (by Anthropic) to recognise foods and estimate calories. Paste your own API key from')}
    <b dir="ltr">console.anthropic.com → API keys</b>. ${t('The key is stored only on this device and is sent only to Anthropic. Each scan costs a few cents or less on your Anthropic account.')}</p>
    <label class="fld"><span>${t('Anthropic API key')}</span><input id="key" type="password" autocomplete="off" placeholder="sk-ant-…" dir="ltr" value="${h(s.apiKey)}"></label>
    <div class="row gap"><button class="btn sm" id="saveKey">${t('Save key')}</button>${s.apiKey ? `<button class="btn sm danger ghost" id="delKey">${t('Remove key')}</button>` : ''}</div>
    <p class="small muted">${t('The barcode scanner and food search work without a key.')}</p></div>
  <div class="card"><h3>${t('💧 Water goal')}</h3><label class="fld"><span>${t('Glasses per day')}</span><input id="wg" type="number" min="1" max="20" value="${s.waterGoal}"></label></div>
  <div class="card"><h3>🏃 ${t('Extra activities')}</h3><label class="fld"><span>${t('Add back calories from logged activities (walking, football…)')}</span>
    <select id="eb">${[0, 50, 100].map((n) => `<option value="${n}" ${+s.eatBack === n ? 'selected' : ''}>${n}%</option>`).join('')}</select></label>
    <p class="small muted">${t('50% is a safe choice: activity calorie estimates are often too high.')}</p></div>
  <div class="card"><h3>${t('💾 Backup')}</h3>
    <p class="small muted">${t('Your plans, log and foods are saved in this browser. Download a backup to keep them safe or move them to another phone or computer.')}</p>
    <div class="row gap wrap"><button class="btn sm" id="exp">${t('Download backup')}</button>
    <label class="btn sm ghost">${t('Restore backup')}<input type="file" id="imp" accept="application/json,.json" hidden></label></div></div>
  <div class="card"><h3>${t('Danger zone')}</h3><button class="btn sm danger ghost" id="wipe">${t('Delete all my nutrition data')}</button></div>
  <p class="small muted">${t('Calorie targets use the Mifflin-St Jeor equation. Food values are typical portions and are estimates. This app supports, and does not replace, advice from a dietitian or doctor.')}</p>`;
  app.onclick = (e) => { const b = e.target.closest('[data-lang]'); if (b) switchLang(b.dataset.lang); };
  $('#saveKey').onclick = () => { s.apiKey = $('#key').value.trim(); save(); toast(s.apiKey ? t('Key saved') : t('Key cleared')); viewSettings(); };
  $('#delKey') && ($('#delKey').onclick = () => { s.apiKey = ''; save(); viewSettings(); });
  $('#wg').onchange = (e) => { s.waterGoal = Math.max(1, +e.target.value || 8); save(); toast(t('Saved')); };
  $('#eb').onchange = (e) => { s.eatBack = +e.target.value; save(); toast(t('Saved')); };
  $('#exp').onclick = () => {
    const blob = new Blob([JSON.stringify({ ...db, settings: { ...db.settings, apiKey: '' } }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `nutrition-backup-${todayISO()}.json`; a.click();
  };
  $('#imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.plans || !data.log) throw new Error('not a backup');
      if (!(await confirmBox(t('Replace the data on this device with the backup?'), t('Restore')))) return;
      const key = db.settings.apiKey; db = Object.assign(blank(), data); db.settings = Object.assign(blank().settings, data.settings, { apiKey: key });
      save(); setLang(db.settings.lang); chrome(); toast(t('Backup restored')); viewSettings();
    } catch { alert(t('This file is not a valid nutrition backup.')); }
  };
  $('#wipe').onclick = async () => {
    if (!(await confirmBox(t('Delete ALL plans, food logs and custom foods on this device? This cannot be undone.')))) return;
    const l = db.settings.lang; db = blank(); db.settings.lang = l; save(); toast(t('All data deleted')); location.hash = '#/today';
  };
}

// ---------------- WORKOUTS: helpers ----------------
const activeWorkout = () => db.workoutPlans.find((w) => w.id === db.activeWorkoutId) || db.workoutPlans[0] || null;
const linkedWorkout = (plan) => (plan?.workoutId && db.workoutPlans.find((w) => w.id === plan.workoutId)) || activeWorkout();
const trainLog = (d) => { const L = dayLog(d); return (L.train ||= { sessions: [], activities: [] }); };
const peekTrain = (d) => db.log[d]?.train || { sessions: [], activities: [] };
const weekdayOf = (d) => new Date(d + 'T12:00').getDay();
const bodyKg = () => +db.profile.weight || 70;
const exName = (ex) => (ex ? (AR() ? ex.ar : ex.en) : '?');
const exSub = (ex) => (ex ? (AR() ? ex.en : ex.ar) : '');
const muscleName = (m) => t(MUSCLE_LABEL[m] || m);
const EQUIP_LABEL = { none: 'Body weight', db: 'Dumbbells', band: 'Bands', kb: 'Kettlebell', bar: 'Barbell', machine: 'Machine', cable: 'Cable', pullup: 'Pull-up bar' };
// weekdays in Egyptian order: Saturday first
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
const weekdayName = (n, style = 'long') => new Date(2024, 0, 7 + n, 12).toLocaleDateString(locale(), { weekday: style }); // 7 Jan 2024 was a Sunday
const weekStart = (d) => { const back = (weekdayOf(d) + 1) % 7; return addDays(d, -back); }; // Saturday of that week
const scheduledDay = (d, wp) => (wp ? wp.days.find((x) => x.weekday === weekdayOf(d)) : null) || null;
const doneSessions = (d) => peekTrain(d).sessions.filter((s) => s.done);
const sessionKcal = (d) => doneSessions(d).reduce((a, s) => a + (s.kcal || 0), 0);
const activityKcal = (d) => peekTrain(d).activities.reduce((a, x) => a + (x.kcal || 0), 0);
const round50 = (x) => Math.round(x / 50) * 50;

// Extra calories for a date from the training plan + logged activities
function trainingInfo(d, plan) {
  const wp = linkedWorkout(plan), day = scheduledDay(d, wp), done = doneSessions(d);
  const isTraining = !!day || done.length > 0;
  let extra = 0;
  const mode = plan?.trainMode || 'auto';
  if (plan && isTraining && mode !== 'none') {
    if (mode === 'custom') extra = +plan.trainExtra || 0;
    else extra = round50(done.length ? sessionKcal(d) : dayEstimate(day, bodyKg()).kcal);
  }
  const eat = round50(activityKcal(d) * (+db.settings.eatBack || 0) / 100);
  return { wp, day, done, isTraining, extra, eat };
}

// Most recent performance of an exercise before a date
function lastPerformance(exId, before) {
  const dates = Object.keys(db.log).filter((d) => d < before && db.log[d].train).sort().reverse();
  for (const d of dates) {
    for (const s of db.log[d].train.sessions) {
      if (!s.done) continue;
      const it = s.items.find((x) => x.exId === exId && x.sets?.some((y) => y.done));
      if (it) return { date: d, sets: it.sets.filter((y) => y.done) };
    }
  }
  return null;
}
function personalRecords() {
  const best = {};
  for (const [d, L] of Object.entries(db.log)) {
    for (const s of L.train?.sessions || []) {
      if (!s.done) continue;
      for (const it of s.items) for (const st of it.sets || []) {
        if (!st.done || !(+st.kg > 0) || !(+st.reps > 0)) continue;
        const v = e1rm(st.kg, st.reps);
        if (!best[it.exId] || v > best[it.exId].v) best[it.exId] = { v, kg: +st.kg, reps: +st.reps, date: d };
      }
    }
  }
  return best;
}
const setsTxt = (sets) => sets.map((s) => `${s.kg ? s.kg + ' ' + t('kg') + ' × ' : ''}${s.reps || 0}`).join(', ');

// ---------------- WORKOUT overview ----------------
function viewWorkout() {
  const today = todayISO(), wp = activeWorkout();
  const ws = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const tl = peekTrain(today);
  const open = tl.sessions.find((s) => !s.done);
  const day = scheduledDay(today, wp);
  const kg = bodyKg();
  const weekDone = week.filter((d) => doneSessions(d).length).length;
  const weekPlanned = wp ? wp.days.filter((x) => x.weekday != null).length : 0;
  const weekBurn = week.reduce((a, d) => a + sessionKcal(d) + activityKcal(d), 0);
  const prs = Object.entries(personalRecords()).sort((a, b) => b[1].date.localeCompare(a[1].date)).slice(0, 8);

  let todayCard;
  if (!wp) {
    todayCard = `<div class="card hero"><h3>🏋️ ${t('Build your workout plan')}</h3>
      <p class="muted">${t('Answer a few questions (goal, level, where you train, days per week) and get a full plan you can change any way you like.')}</p>
      <a class="btn" href="#/wplan/new">${t('Build my workout plan')}</a></div>`;
  } else if (tl.sessions.some((s) => s.done)) {
    const s = doneSessions(today).at(-1);
    todayCard = `<div class="card done-card"><h3>✅ ${t('Workout done today')}</h3><p>${h(trDay(s.name))} · ${s.minutes} ${t('min')} · ${s.kcal} ${t('kcal')}</p>
      <div class="row gap wrap"><a class="btn sm ghost" href="#/session/${today}/${s.id}">${t('View workout')}</a>${day ? '' : ''}<button class="btn sm ghost" data-anyway>${t('Train again')}</button></div></div>`;
  } else if (open) {
    todayCard = `<div class="card"><h3>⏱️ ${t('Workout in progress')}</h3><p>${h(trDay(open.name))}</p><a class="btn" href="#/session/${today}/${open.id}">${t('Continue workout')}</a></div>`;
  } else if (day) {
    const e = dayEstimate(day, kg);
    todayCard = `<div class="card today-w"><div class="row between"><h3>💪 ${t('Today')}: ${h(trDay(day.name))}</h3><span class="muted small">~${e.min} ${t('min')} · ~${e.kcal} ${t('kcal')}</span></div>
      <div class="chips">${day.items.map((it) => `<span>${h(exName(exById(it.exId)))}</span>`).join('')}</div>
      <div class="row gap wrap" style="margin-top:.7rem"><button class="btn" data-start="${day.id}">${t('Start workout')}</button><button class="btn ghost" data-anyway>${t('Do another day')}</button></div></div>`;
  } else {
    todayCard = `<div class="card"><h3>😌 ${t('Rest day')}</h3><p class="muted small">${t('Rest helps your muscles grow. A walk or stretching is a good idea.')}</p>
      <div class="row gap wrap"><button class="btn sm ghost" data-anyway>${t('Train anyway')}</button><button class="btn sm ghost" data-activity>${t('+ Log activity')}</button></div></div>`;
  }

  app.innerHTML = `<div class="row between"><h2>${t('Workout')}</h2>${wp ? `<a class="btn sm ghost" href="#/wplan/${wp.id}">✎ ${t('Edit plan')}</a>` : ''}</div>
    ${wp ? `<div class="weekstrip">${week.map((d) => {
      const sd = scheduledDay(d, wp), ok = doneSessions(d).length > 0;
      return `<div class="wday ${d === today ? 'today' : ''} ${ok ? 'ok' : ''} ${sd ? 'train' : ''}"><b>${weekdayName(weekdayOf(d), 'short')}</b><small>${new Date(d + 'T12:00').getDate()}</small><span>${ok ? '✓' : sd ? '💪' : '·'}</span></div>`;
    }).join('')}</div>` : ''}
    ${todayCard}
    ${wp ? `<div class="needs four">
      <div class="need"><span>${t('This week')}</span><b>${weekDone}/${weekPlanned}</b><em>${t('workouts')}</em></div>
      <div class="need"><span>${t('Burned this week')}</span><b>${r0(weekBurn)}</b><em>${t('kcal')}</em></div>
      <div class="need"><span>${t('Plan')}</span><b class="small-b">${h(wp.name)}</b><em>${t(GOALS[wp.goal] || '')}</em></div>
      <div class="need"><span>${t('Records')}</span><b>${prs.length}</b><em>${t('exercises')}</em></div></div>` : ''}
    ${wp ? `<div class="card"><h3>📅 ${t('Your week')}</h3>${WEEK_ORDER.map((n) => {
      const dd = wp.days.find((x) => x.weekday === n);
      if (!dd) return `<div class="wrow rest"><b>${weekdayName(n)}</b><span class="muted">${t('Rest')}</span></div>`;
      const e = dayEstimate(dd, kg);
      return `<div class="wrow"><b>${weekdayName(n)}</b><span>${h(trDay(dd.name))} <small class="muted">· ${dd.items.length} ${t('exercises')} · ~${e.min} ${t('min')}</small></span><button class="btn sm ghost" data-start="${dd.id}">▶</button></div>`;
    }).join('')}${wp.days.filter((x) => x.weekday == null).map((dd) => `<div class="wrow"><b>${t('Flexible')}</b><span>${h(trDay(dd.name))}</span><button class="btn sm ghost" data-start="${dd.id}">▶</button></div>`).join('')}</div>` : ''}
    ${prs.length ? `<div class="card"><h3>🏆 ${t('Personal records')}</h3><ul class="prs">${prs.map(([id, r]) => `<li><span>${h(exName(exById(id)))}</span><b>${r.kg} ${t('kg')} × ${r.reps}</b><small class="muted">${niceDate(r.date)}</small></li>`).join('')}</ul></div>` : ''}
    <div class="row between"><h3>${t('My workout plans')}</h3><a class="btn sm" href="#/wplan/new">${t('+ New workout plan')}</a></div>
    ${db.workoutPlans.length ? `<div class="grid-cards">${db.workoutPlans.map((w) => `<div class="pcard plan ${wp && wp.id === w.id ? 'active' : ''}">
      <div class="pc-top"><b>${h(w.name)}</b>${wp && wp.id === w.id ? `<span class="pill good">${t('Active')}</span>` : ''}<span class="pill">${t(LEVELS[w.level] || '')}</span></div>
      <div class="small muted">${t(GOALS[w.goal] || '')} · ${w.days.length} ${t('days/week')} · ${t(LOCATIONS[w.location]?.[0] || '')}</div>
      <div class="row gap wrap" style="margin-top:.6rem">${wp && wp.id === w.id ? '' : `<button class="btn sm" data-wact="${w.id}">${t('Make active')}</button>`}
        <a class="btn sm ghost" href="#/wplan/${w.id}">${t('Open / edit')}</a><button class="btn sm ghost" data-wdup="${w.id}">${t('Duplicate')}</button><button class="btn sm danger ghost" data-wdel="${w.id}">${t('Delete')}</button></div></div>`).join('')}</div>` : `<p class="muted small">${t('No workout plans yet.')}</p>`}
    <details class="card"><summary><h3>📚 ${t('Exercise library')}</h3></summary>
      <div class="toolbar"><input id="exq" type="search" placeholder="${t('Search exercises…')}" dir="auto"></div>
      <div class="chips" id="exm"><button class="chip on" data-m="">${t('All')}</button>${MUSCLES.map((m) => `<button class="chip" data-m="${m}">${muscleName(m)}</button>`).join('')}</div>
      <ul class="flist" id="exl"></ul></details>`;
  let mf = '';
  const runLib = () => {
    const q = norm($('#exq').value);
    $('#exl').innerHTML = EXERCISES.filter((e) => (!mf || e.muscle === mf) && (!q || norm(e.en + ' ' + e.ar).includes(q)))
      .map((e) => `<li class="frow"><div class="f-main"><b>${h(exName(e))}</b> <span class="muted small">${h(exSub(e))}</span><div class="small muted">${muscleName(e.muscle)} · ${t(EQUIP_LABEL[e.equip])}</div></div><button class="btn sm ghost" data-info="${e.id}">ⓘ</button></li>`).join('');
  };
  $('#exq').oninput = runLib; runLib();
  app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m != null && b.closest('#exm')) { mf = b.dataset.m; $$('#exm .chip').forEach((c) => c.classList.toggle('on', c === b)); return runLib(); }
    if (b.dataset.info) return exInfo(b.dataset.info);
    if (b.dataset.start) return startSession(today, wp, wp.days.find((x) => x.id === b.dataset.start));
    if ('anyway' in b.dataset) return pickDay(today, wp);
    if ('activity' in b.dataset) return openActivity(today, viewWorkout);
    if (b.dataset.wact) { db.activeWorkoutId = b.dataset.wact; save(); toast(t('Plan activated')); return viewWorkout(); }
    if (b.dataset.wdup) {
      const w = db.workoutPlans.find((x) => x.id === b.dataset.wdup);
      const c = JSON.parse(JSON.stringify(w)); c.id = uid(); c.name = w.name + ' ' + t('(copy)'); db.workoutPlans.push(c); save(); return viewWorkout();
    }
    if (b.dataset.wdel) {
      const w = db.workoutPlans.find((x) => x.id === b.dataset.wdel);
      if (!(await confirmBox(t('Delete the workout plan "{x}"? Your workout history is kept.', { x: w.name })))) return;
      db.workoutPlans = db.workoutPlans.filter((x) => x.id !== w.id);
      if (db.activeWorkoutId === w.id) db.activeWorkoutId = db.workoutPlans[0]?.id || null;
      save(); viewWorkout();
    }
  };
}
const trDay = (name) => t(name || '');

function pickDay(date, wp) {
  if (!wp) return;
  const S = sheet(`<h3>${t('Which workout?')}</h3><ul class="flist">${wp.days.map((dd) => `<li class="frow"><div class="f-main"><b>${h(trDay(dd.name))}</b><div class="small muted">${dd.items.length} ${t('exercises')}</div></div><button class="btn sm" data-d="${dd.id}">▶</button></li>`).join('')}</ul>
    <button class="btn ghost sm" data-empty>${t('Empty workout (add exercises as you go)')}</button>`);
  S.el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) { S.close(); startSession(date, wp, wp.days.find((x) => x.id === b.dataset.d)); }
    if ('empty' in b.dataset) { S.close(); startSession(date, wp, { id: null, name: 'Free workout', items: [] }); }
  });
}
function exInfo(id) {
  const ex = exById(id);
  sheet(`<h3>${h(exName(ex))}</h3><p class="muted">${h(exSub(ex))}</p>
    <p><span class="pill">${muscleName(ex.muscle)}</span> <span class="pill">${t(EQUIP_LABEL[ex.equip])}</span> <span class="pill">${ex.kind === 'c' ? t('Compound') : ex.kind === 'i' ? t('Isolation') : t('Cardio')}</span></p>
    <p>💡 ${h(AR() ? ex.tipAr : ex.tip)}</p>
    <p class="small muted">${t('About {x} kcal per 10 minutes for you.', { x: kcalBurn(ex.met, bodyKg(), 10) })}</p>`);
}

// ---------------- WORKOUT plan editor ----------------
function viewWorkoutEdit(id) {
  const isNew = id === 'new' || !db.workoutPlans.some((w) => w.id === id);
  const w = isNew ? { id: uid(), name: t('My workout plan'), goal: 'general', level: 'beginner', location: 'home', daysPerWeek: 3, minutes: 45, days: [] }
    : JSON.parse(JSON.stringify(db.workoutPlans.find((x) => x.id === id)));
  if (isNew) w.days = generateWorkout({ goal: w.goal, level: w.level, location: w.location, days: w.daysPerWeek, minutes: w.minutes });
  const opt = (v, cur, label) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;
  app.innerHTML = `<p><a href="#/workout">${t('‹ Workout')}</a></p><h2>${isNew ? t('New workout plan') : t('Edit workout plan')}</h2>
  <form id="wf">
    <div class="card"><h3>${t('1 · Your training')}</h3><div class="g3">
      <label class="fld span3"><span>${t('Plan name')}</span><input name="name" value="${h(w.name)}" required dir="auto"></label>
      <label class="fld"><span>${t('Goal')}</span><select name="goal">${Object.entries(GOALS).map(([k, l]) => opt(k, w.goal, t(l))).join('')}</select></label>
      <label class="fld"><span>${t('Level')}</span><select name="level">${Object.entries(LEVELS).map(([k, l]) => opt(k, w.level, t(l))).join('')}</select></label>
      <label class="fld"><span>${t('Where do you train?')}</span><select name="location">${Object.entries(LOCATIONS).map(([k, v]) => opt(k, w.location, t(v[0]))).join('')}</select></label>
      <label class="fld"><span>${t('Days per week')}</span><select name="daysPerWeek">${[2, 3, 4, 5, 6].map((n) => opt(n, w.daysPerWeek, n)).join('')}</select></label>
      <label class="fld"><span>${t('Minutes per workout')}</span><select name="minutes">${[30, 45, 60, 75, 90].map((n) => opt(n, w.minutes, n)).join('')}</select></label>
    </div>
    <button type="button" class="btn ghost" id="wgen">↻ ${t('Build the plan for me')}</button>
    <p class="small muted">${t('This replaces the days below with a new plan. After that you can change anything: days, exercises, sets, reps and rest.')}</p></div>
    <div id="wdays"></div>
    <button type="button" class="btn ghost" id="wadd">${t('+ Add day')}</button>
    <div class="savebar"><button class="btn">${isNew ? t('Save plan') : t('Save changes')}</button><label class="chk"><input type="checkbox" name="activate" ${isNew || db.activeWorkoutId === w.id ? 'checked' : ''}> <span>${t('Make this my active workout plan')}</span></label></div>
  </form>`;
  const form = $('#wf');
  const kg = bodyKg();
  const wdSel = (cur, di) => `<select data-di="${di}" data-f="weekday">${opt('', cur ?? '', t('Flexible'))}${WEEK_ORDER.map((n) => opt(n, cur ?? '', weekdayName(n))).join('')}</select>`;
  const draw = () => {
    $('#wdays').innerHTML = w.days.map((dd, di) => {
      const e = dayEstimate(dd, kg);
      return `<div class="card wdaycard"><div class="g2">
          <label class="fld"><span>${t('Day name')}</span><input data-di="${di}" data-f="name" value="${h(trDay(dd.name))}" dir="auto"></label>
          <label class="fld"><span>${t('Weekday')}</span>${wdSel(dd.weekday, di)}</label></div>
        <p class="small muted">~${e.min} ${t('min')} · ~${e.kcal} ${t('kcal')} · ${dd.items.length} ${t('exercises')}</p>
        <ul class="wlist">${dd.items.map((it, ii) => {
          const ex = exById(it.exId), cardio = ex?.kind === 'cardio';
          return `<li><div class="wl-name"><button type="button" class="linkish" data-info="${it.exId}">${h(exName(ex))}</button><small class="muted">${muscleName(ex?.muscle)}</small></div>
            <div class="wl-rx">${cardio ? `<label><input type="number" min="1" data-di="${di}" data-ii="${ii}" data-f="minutes" value="${it.minutes || 15}"><small>${t('min')}</small></label>`
              : `<label><input type="number" min="1" max="10" data-di="${di}" data-ii="${ii}" data-f="sets" value="${it.sets}"><small>${t('sets')}</small></label>
                 <label><input data-di="${di}" data-ii="${ii}" data-f="reps" value="${h(it.reps)}" class="reps"><small>${ex?.unit === 'sec' ? t('sec') : t('reps')}</small></label>
                 <label><input type="number" min="0" step="15" data-di="${di}" data-ii="${ii}" data-f="rest" value="${it.rest}"><small>${t('rest s')}</small></label>`}</div>
            <div class="wl-btns"><button type="button" data-up="${di}:${ii}" aria-label="${t('Move up')}">↑</button><button type="button" data-down="${di}:${ii}" aria-label="${t('Move down')}">↓</button><button type="button" data-swap="${di}:${ii}" aria-label="${t('Swap exercise')}">⇄</button><button type="button" class="x" data-rm="${di}:${ii}" aria-label="${t('Remove')}">×</button></div></li>`;
        }).join('')}</ul>
        <div class="row gap wrap"><button type="button" class="btn ghost sm" data-addex="${di}">${t('+ Add exercise')}</button><button type="button" class="btn ghost sm" data-dupday="${di}">${t('Duplicate day')}</button><button type="button" class="btn ghost sm danger" data-delday="${di}">${t('Delete day')}</button></div></div>`;
    }).join('') || `<p class="muted">${t('No days yet. Tap "Build the plan for me" or add a day.')}</p>`;
  };
  const readTop = () => { const v = Object.fromEntries(new FormData(form)); return { ...v, daysPerWeek: +v.daysPerWeek, minutes: +v.minutes }; };
  $('#wgen').onclick = async () => {
    if (w.days.length && !(await confirmBox(t('Replace your current days with a new plan?'), t('Replace')))) return;
    Object.assign(w, readTop()); w.days = generateWorkout({ goal: w.goal, level: w.level, location: w.location, days: w.daysPerWeek, minutes: w.minutes }); draw();
  };
  $('#wadd').onclick = () => { w.days.push({ id: uid(), name: t('Day {x}', { x: w.days.length + 1 }), weekday: null, items: [] }); draw(); };
  $('#wdays').addEventListener('input', (e) => {
    const el = e.target, di = el.dataset.di, ii = el.dataset.ii, f = el.dataset.f; if (di == null || !f) return;
    if (ii != null) { const it = w.days[di].items[ii]; it[f] = f === 'reps' ? el.value : +el.value; }
    else w.days[di][f] = f === 'weekday' ? (el.value === '' ? null : +el.value) : el.value;
  });
  $('#wdays').addEventListener('change', (e) => { if (e.target.dataset.f && e.target.dataset.f !== 'name') draw(); });
  $('#wdays').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const pair = (s) => s.split(':').map(Number);
    if (b.dataset.info) return exInfo(b.dataset.info);
    if (b.dataset.up) { const [di, ii] = pair(b.dataset.up); if (ii > 0) { const a = w.days[di].items; [a[ii - 1], a[ii]] = [a[ii], a[ii - 1]]; draw(); } }
    if (b.dataset.down) { const [di, ii] = pair(b.dataset.down); const a = w.days[di].items; if (ii < a.length - 1) { [a[ii + 1], a[ii]] = [a[ii], a[ii + 1]]; draw(); } }
    if (b.dataset.rm) { const [di, ii] = pair(b.dataset.rm); w.days[di].items.splice(ii, 1); draw(); }
    if (b.dataset.swap) {
      const [di, ii] = pair(b.dataset.swap), it = w.days[di].items[ii], cur = exById(it.exId);
      chooseExercise({ muscle: cur.muscle, location: readTop().location, exclude: it.exId, title: t('Swap {x}', { x: exName(cur) }) }, (ex) => {
        const rx = prescription(ex, w.goal, w.level);
        w.days[di].items[ii] = ex.kind === 'cardio' ? { exId: ex.id, minutes: it.minutes || 15 } : { exId: ex.id, sets: it.sets || rx.sets, reps: ex.unit === cur.unit ? it.reps : rx.reps, rest: it.rest ?? rx.rest };
        draw();
      });
    }
    if (b.dataset.addex) {
      const di = +b.dataset.addex;
      chooseExercise({ location: readTop().location, title: t('Add exercise') }, (ex) => {
        const rx = prescription(ex, readTop().goal, readTop().level);
        w.days[di].items.push(ex.kind === 'cardio' ? { exId: ex.id, minutes: 15 } : { exId: ex.id, ...rx }); draw();
      });
    }
    if (b.dataset.dupday) { const c = JSON.parse(JSON.stringify(w.days[+b.dataset.dupday])); c.id = uid(); c.weekday = null; w.days.splice(+b.dataset.dupday + 1, 0, c); draw(); }
    if (b.dataset.delday) { if (await confirmBox(t('Delete this day?'))) { w.days.splice(+b.dataset.delday, 1); draw(); } }
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    const v = readTop();
    Object.assign(w, { name: v.name, goal: v.goal, level: v.level, location: v.location, daysPerWeek: v.daysPerWeek, minutes: v.minutes, updatedAt: new Date().toISOString() });
    if (isNew) { w.createdAt = new Date().toISOString(); db.workoutPlans.push(w); } else db.workoutPlans[db.workoutPlans.findIndex((x) => x.id === w.id)] = w;
    if (v.activate) db.activeWorkoutId = w.id;
    save(); toast(t('Plan saved')); location.hash = '#/workout';
  };
  draw();
}

function chooseExercise({ muscle = '', location = 'gym', exclude = '', title }, onPick) {
  const equip = new Set(LOCATIONS[location]?.[1] || []);
  const S = sheet(`<h3>${h(title)}</h3>
    <div class="toolbar"><input id="cxq" type="search" placeholder="${t('Search exercises…')}" dir="auto"></div>
    <label class="chk"><input type="checkbox" id="cxe" checked> <span>${t('Only exercises for my equipment')}</span></label>
    <div class="chips" id="cxm"><button class="chip ${muscle ? '' : 'on'}" data-m="">${t('All')}</button>${MUSCLES.map((m) => `<button class="chip ${m === muscle ? 'on' : ''}" data-m="${m}">${muscleName(m)}</button>`).join('')}</div>
    <ul class="flist" id="cxl"></ul>`);
  let mf = muscle;
  const run = () => {
    const q = norm($('#cxq', S.el).value), only = $('#cxe', S.el).checked;
    $('#cxl', S.el).innerHTML = EXERCISES.filter((e) => e.id !== exclude && (!mf || e.muscle === mf) && (!only || equip.has(e.equip)) && (!q || norm(e.en + ' ' + e.ar).includes(q)))
      .map((e) => `<li class="frow"><div class="f-main"><b>${h(exName(e))}</b> <span class="muted small">${h(exSub(e))}</span><div class="small muted">${muscleName(e.muscle)} · ${t(EQUIP_LABEL[e.equip])}</div></div><button class="btn sm" data-pickex="${e.id}">+</button></li>`).join('') || `<li class="muted">${t('No match.')}</li>`;
  };
  $('#cxq', S.el).oninput = run; $('#cxe', S.el).onchange = run;
  S.el.addEventListener('click', (e) => {
    const c = e.target.closest('#cxm [data-m]'); if (c) { mf = c.dataset.m; $$('#cxm .chip', S.el).forEach((x) => x.classList.toggle('on', x === c)); run(); }
    const p = e.target.closest('[data-pickex]'); if (p) { S.close(); onPick(exById(p.dataset.pickex)); }
  });
  run();
}

// ---------------- WORKOUT session (logging) ----------------
function startSession(date, wp, day) {
  if (!day) return;
  const tl = trainLog(date);
  const s = {
    id: uid(), planId: wp?.id || null, dayId: day.id, name: day.name, startedAt: Date.now(), done: false,
    items: day.items.map((it) => {
      const ex = exById(it.exId);
      if (ex?.kind === 'cardio') return { exId: it.exId, minutes: it.minutes || 15, target: it.minutes || 15, cardioDone: false };
      const last = lastPerformance(it.exId, date);
      const lastKg = last?.sets.reduce((m, x) => Math.max(m, +x.kg || 0), 0) || '';
      return { exId: it.exId, reps: it.reps, rest: it.rest || 60, sets: Array.from({ length: +it.sets || 3 }, () => ({ kg: lastKg, reps: '', done: false })) };
    }),
  };
  tl.sessions.push(s); save();
  location.hash = `#/session/${date}/${s.id}`;
}

let tickTimer = 0, restTimer = 0;
function stopTimers() { clearInterval(tickTimer); tickTimer = 0; }
function startRest(sec) {
  clearInterval(restTimer);
  let left = +sec || 60;
  let bar = $('#restbar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'restbar'; document.body.append(bar); }
  const paint = () => {
    bar.innerHTML = `<span>⏱️ ${t('Rest')}</span><b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b><button data-r="15">+15</button><button data-r="skip">${t('Skip')}</button>`;
  };
  const end = () => { clearInterval(restTimer); bar.remove(); };
  bar.onclick = (e) => { const r = e.target.dataset.r; if (r === 'skip') end(); else if (r) { left += 15; paint(); } };
  paint();
  restTimer = setInterval(() => {
    left--; if (left <= 0) { end(); try { navigator.vibrate?.([200, 100, 200]); } catch {} toast(t('Rest is over — next set!')); return; }
    paint();
  }, 1000);
}

function viewSession(date, sid) {
  const tl = trainLog(date), s = tl.sessions.find((x) => x.id === sid);
  if (!s) { location.hash = '#/workout'; return; }
  const elapsed = () => Math.max(0, Math.round((Date.now() - s.startedAt) / 60000));
  const draw = () => {
    app.innerHTML = `<p><a href="#/workout">${t('‹ Workout')}</a></p>
    <div class="row between"><h2>${h(trDay(s.name))}</h2>${s.done ? `<span class="pill good">✓ ${t('Done')}</span>` : `<span class="pill" id="elapsed">${elapsed()} ${t('min')}</span>`}</div>
    <p class="muted small">${niceDate(date)}${s.done ? ` · ${s.minutes} ${t('min')} · ${s.kcal} ${t('kcal')}` : ''}</p>
    ${s.items.map((it, ii) => {
      const ex = exById(it.exId);
      if (ex?.kind === 'cardio') {
        return `<div class="card sx"><div class="row between"><h3><button class="linkish" data-info="${it.exId}">${h(exName(ex))}</button></h3><button class="x" data-rmex="${ii}" aria-label="${t('Remove')}">×</button></div>
          <div class="row gap"><label class="fld"><span>${t('Minutes')}</span><input type="number" min="1" data-ii="${ii}" data-f="minutes" value="${it.minutes}"></label>
          <label class="chk big"><input type="checkbox" data-ii="${ii}" data-f="cardioDone" ${it.cardioDone ? 'checked' : ''}> <span>${t('Done')}</span></label>
          <span class="muted small">~${kcalBurn(ex.met, bodyKg(), +it.minutes || 0)} ${t('kcal')}</span></div></div>`;
      }
      const last = lastPerformance(it.exId, date);
      return `<div class="card sx"><div class="row between"><h3><button class="linkish" data-info="${it.exId}">${h(exName(ex))}</button></h3>
        <div class="row gap"><button class="btn sm ghost" data-swapex="${ii}" aria-label="${t('Swap exercise')}">⇄</button><button class="x" data-rmex="${ii}" aria-label="${t('Remove')}">×</button></div></div>
        <p class="small muted">${t('Target')}: ${it.sets.length} × ${h(it.reps)} ${ex?.unit === 'sec' ? t('sec') : t('reps')} · ${t('rest')} ${it.rest} ${t('s')}${last ? ` · ${t('Last time')}: ${h(setsTxt(last.sets))}` : ''}</p>
        <table class="sets"><thead><tr><th>${t('Set')}</th><th>${t('kg')}</th><th>${ex?.unit === 'sec' ? t('sec') : t('reps')}</th><th>✓</th></tr></thead><tbody>
        ${it.sets.map((st, si) => `<tr class="${st.done ? 'ok' : ''}"><td>${si + 1}</td>
          <td><input type="number" step="0.5" min="0" inputmode="decimal" data-ii="${ii}" data-si="${si}" data-f="kg" value="${st.kg}" placeholder="—"></td>
          <td><input type="number" min="0" inputmode="numeric" data-ii="${ii}" data-si="${si}" data-f="reps" value="${st.reps}" placeholder="${h(String(it.reps).split('-').pop())}"></td>
          <td><input type="checkbox" data-ii="${ii}" data-si="${si}" data-f="done" ${st.done ? 'checked' : ''} aria-label="${t('Done')}"></td></tr>`).join('')}
        </tbody></table>
        <div class="row gap"><button class="btn ghost sm" data-addset="${ii}">${t('+ Set')}</button>${it.sets.length > 1 ? `<button class="btn ghost sm" data-rmset="${ii}">${t('− Set')}</button>` : ''}</div></div>`;
    }).join('')}
    <button class="btn ghost" data-addex>${t('+ Add exercise')}</button>
    <div class="savebar">${s.done ? `<button class="btn ghost" data-reopen>${t('Edit again')}</button><button class="btn danger ghost" data-delsession>${t('Delete workout')}</button>`
      : `<button class="btn" data-finish>✓ ${t('Finish workout')}</button><button class="btn danger ghost" data-delsession>${t('Discard')}</button>`}</div>`;
  };
  draw();
  stopTimers();
  if (!s.done) tickTimer = setInterval(() => { const el = $('#elapsed'); if (el) el.textContent = `${elapsed()} ${t('min')}`; else stopTimers(); }, 20000);
  app.oninput = (e) => {
    const el = e.target, ii = el.dataset.ii, si = el.dataset.si, f = el.dataset.f; if (ii == null || !f) return;
    const it = s.items[ii];
    if (si != null) {
      const st = it.sets[si];
      if (f === 'done') {
        st.done = el.checked;
        if (st.done && !st.reps) st.reps = +String(it.reps).split('-').pop() || '';
        el.closest('tr').classList.toggle('ok', st.done);
        if (st.done && !s.done) startRest(it.rest);
        // carry the weight to the next set
        const nx = it.sets[+si + 1];
        if (st.done && nx && nx.kg === '' && st.kg !== '') { nx.kg = st.kg; const inp = app.querySelector(`[data-ii="${ii}"][data-si="${+si + 1}"][data-f="kg"]`); if (inp) inp.value = st.kg; }
        if (st.done && !st.reps) draw();
        if (st.done) { const r = el.closest('tr').querySelector('[data-f="reps"]'); if (r && !r.value) r.value = st.reps; }
      } else st[f] = el.value === '' ? '' : +el.value;
    } else it[f] = f === 'cardioDone' ? el.checked : +el.value;
    save();
  };
  app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.info) return exInfo(b.dataset.info);
    if (b.dataset.addset) { const it = s.items[+b.dataset.addset], l = it.sets.at(-1); it.sets.push({ kg: l?.kg ?? '', reps: '', done: false }); save(); return draw(); }
    if (b.dataset.rmset) { s.items[+b.dataset.rmset].sets.pop(); save(); return draw(); }
    if (b.dataset.rmex) { s.items.splice(+b.dataset.rmex, 1); save(); return draw(); }
    if (b.dataset.swapex) {
      const ii = +b.dataset.swapex, cur = exById(s.items[ii].exId), wp = db.workoutPlans.find((x) => x.id === s.planId);
      return chooseExercise({ muscle: cur.muscle, location: wp?.location || 'gym', exclude: cur.id, title: t('Swap {x}', { x: exName(cur) }) }, (ex) => {
        const it = s.items[ii];
        s.items[ii] = ex.kind === 'cardio' ? { exId: ex.id, minutes: 15, cardioDone: false } : { ...it, exId: ex.id, sets: it.sets.map((x) => ({ ...x, kg: x.done ? x.kg : '' })) };
        save(); draw();
      });
    }
    if ('addex' in b.dataset) {
      const wp = db.workoutPlans.find((x) => x.id === s.planId);
      return chooseExercise({ location: wp?.location || 'gym', title: t('Add exercise') }, (ex) => {
        const rx = prescription(ex, wp?.goal || 'general', wp?.level || 'beginner');
        s.items.push(ex.kind === 'cardio' ? { exId: ex.id, minutes: 15, cardioDone: false } : { exId: ex.id, reps: rx.reps, rest: rx.rest, sets: Array.from({ length: rx.sets }, () => ({ kg: '', reps: '', done: false })) });
        save(); draw();
      });
    }
    if ('reopen' in b.dataset) { s.done = false; save(); return viewSession(date, sid); }
    if ('delsession' in b.dataset) {
      if (!(await confirmBox(t('Delete this workout?')))) return;
      tl.sessions = tl.sessions.filter((x) => x.id !== s.id); save(); stopTimers(); location.hash = '#/workout'; return;
    }
    if ('finish' in b.dataset) finishSession(date, s);
  };
}

function finishSession(date, s) {
  const kg = bodyKg();
  const cardioMin = s.items.filter((it) => exById(it.exId)?.kind === 'cardio' && it.cardioDone).reduce((a, it) => a + (+it.minutes || 0), 0);
  const est = Math.round((Date.now() - s.startedAt) / 60000);
  const planned = dayEstimate({ items: s.items.map((it) => ({ exId: it.exId, sets: it.sets?.length, rest: it.rest, minutes: it.minutes })) }, kg).min;
  const guess = est >= 5 && est <= 240 ? est : planned;
  const calc = (min) => {
    const strengthMin = Math.max(0, min - cardioMin);
    const cardio = s.items.filter((it) => exById(it.exId)?.kind === 'cardio' && it.cardioDone).reduce((a, it) => a + kcalBurn(exById(it.exId).met, kg, +it.minutes || 0), 0);
    return kcalBurn(5, kg, strengthMin) + cardio;
  };
  const setsDone = s.items.reduce((a, it) => a + (it.sets || []).filter((x) => x.done).length, 0);
  const S = sheet(`<h3>✓ ${t('Finish workout')}</h3>
    <p class="muted small">${t('{x} sets done.', { x: setsDone })}</p>
    <label class="fld"><span>${t('How many minutes did you train?')}</span><input type="number" id="fmin" min="1" value="${guess}"></label>
    <p>${t('Estimated calories burned')}: <b id="fk">${calc(guess)}</b> ${t('kcal')}</p>
    <button class="btn" id="fok">${t('Save workout')}</button>`);
  $('#fmin', S.el).oninput = (e) => { $('#fk', S.el).textContent = calc(+e.target.value || 0); };
  $('#fok', S.el).onclick = () => {
    const before = personalRecords();
    s.minutes = +$('#fmin', S.el).value || guess; s.kcal = calc(s.minutes); s.done = true; s.finishedAt = Date.now();
    save(); S.close(); stopTimers(); clearInterval(restTimer); $('#restbar')?.remove();
    const after = personalRecords();
    const news = Object.keys(after).filter((id) => after[id].date === date && (!before[id] || after[id].v > before[id].v + 0.01) && s.items.some((it) => it.exId === id));
    toast(news.length ? `🏆 ${t('New record')}: ${exName(exById(news[0]))} ${after[news[0]].kg} ${t('kg')} × ${after[news[0]].reps}` : t('Great work! Workout saved.'));
    viewSession(date, s.id);
  };
}

// ---------------- activities ----------------
function openActivity(date, after) {
  const kg = bodyKg();
  const S = sheet(`<h3>${t('Log an activity')}</h3>
    <div class="actgrid">${ACTIVITIES.map((a) => `<button class="chip" data-a="${a.id}">${h(AR() ? a.ar : a.en)}</button>`).join('')}</div>
    <label class="fld"><span>${t('Minutes')}</span><input type="number" id="amin" value="30" min="1" inputmode="numeric"></label>
    <p>${t('Calories burned')}: <b id="ak">—</b> ${t('kcal')}</p>
    <button class="btn" id="aok" disabled>${t('Add activity')}</button>`);
  let act = null;
  const upd = () => { $('#ak', S.el).textContent = act ? kcalBurn(act.met, kg, +$('#amin', S.el).value || 0) : '—'; $('#aok', S.el).disabled = !act; };
  S.el.addEventListener('click', (e) => { const c = e.target.closest('[data-a]'); if (c) { act = ACTIVITIES.find((a) => a.id === c.dataset.a); $$('[data-a]', S.el).forEach((x) => x.classList.toggle('on', x === c)); upd(); } });
  $('#amin', S.el).oninput = upd;
  $('#aok', S.el).onclick = () => {
    const min = +$('#amin', S.el).value || 0;
    trainLog(date).activities.push({ id: uid(), type: act.id, minutes: min, kcal: kcalBurn(act.met, kg, min) });
    save(); S.close(); toast(t('Activity added')); after?.();
  };
}
const activityName = (id) => { const a = ACTIVITIES.find((x) => x.id === id); return a ? (AR() ? a.ar : a.en) : id; };

// Training card on the Today page
function trainingCard(d) {
  const plan = activePlan(), ti = trainingInfo(d, plan), tl = peekTrain(d);
  const open = tl.sessions.find((s) => !s.done);
  let main = '';
  if (ti.done.length) main = ti.done.map((s) => `<div class="tc-row"><span>✅ ${h(trDay(s.name))}</span><span class="muted small">${s.minutes} ${t('min')} · ${s.kcal} ${t('kcal')}</span><a class="btn sm ghost" href="#/session/${d}/${s.id}">${t('View')}</a></div>`).join('');
  else if (open) main = `<div class="tc-row"><span>⏱️ ${h(trDay(open.name))}</span><a class="btn sm" href="#/session/${d}/${open.id}">${t('Continue workout')}</a></div>`;
  else if (ti.day) { const e = dayEstimate(ti.day, bodyKg()); main = `<div class="tc-row"><span>💪 ${h(trDay(ti.day.name))}</span><span class="muted small">~${e.min} ${t('min')} · ~${e.kcal} ${t('kcal')}</span><button class="btn sm" data-wstart="${ti.day.id}">${t('Start')}</button></div>`; }
  else if (ti.wp) main = `<div class="tc-row"><span>😌 ${t('Rest day')}</span><a class="btn sm ghost" href="#/workout">${t('Workout')}</a></div>`;
  else main = `<div class="tc-row"><span class="muted">${t('No workout plan yet.')}</span><a class="btn sm ghost" href="#/wplan/new">${t('Build my workout plan')}</a></div>`;
  const acts = tl.activities.map((a) => `<div class="tc-row"><span>🏃 ${h(activityName(a.type))}</span><span class="muted small">${a.minutes} ${t('min')} · ${a.kcal} ${t('kcal')}</span><button class="x" data-delact="${a.id}" aria-label="${t('Remove')}">×</button></div>`).join('');
  const bonus = ti.extra + ti.eat;
  return `<div class="card training"><div class="row between"><b>🏋️ ${t('Training')}</b>${bonus ? `<span class="pill good">+${bonus} ${t('kcal')} ${t('to eat today')}</span>` : ''}</div>
    ${main}${acts}<button class="btn ghost sm" data-addact>${t('+ Log activity')}</button></div>`;
}

// ---------------- start ----------------
$('#langBtn')?.addEventListener('click', () => switchLang(AR() ? 'en' : 'ar'));
chrome();
window.__ntStarted = true;
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
