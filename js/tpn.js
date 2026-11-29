// =====================================================================
//  tpn.js — Parenteral nutrition (TPN) calculations.
//  Ranges: ASPEN "Appropriate Parenteral Nutrition Dosing for Neonatal and
//  Pediatric Patients" (Tables 5–8). Product concentrations follow your
//  Clinical Pharmacy Pediatric Oncology NST order form (all editable).
// =====================================================================

// ---- Table 5: macronutrients. [min, max]; "max" = absolute maximum ----
export const MACRO = {
  preterm: { label: 'Preterm infant (< 1 y)',
    protein: { init: [1, 3], goal: [3, 4], max: 4 },
    gir: { init: [6, 8], adv: [1, 2], goal: [10, 14], max: 18 },
    lipid: { init: [0.5, 1], adv: [0.5, 1], goal: [3, 3] } },
  term: { label: 'Term infant (< 1 y)',
    protein: { init: [2.5, 3], goal: [2.5, 3] },
    gir: { init: [6, 8], adv: [1, 2], goal: [10, 14], max: 18 },
    lipid: { init: [0.5, 1], adv: [0.5, 1], goal: [2.5, 3] } },
  child: { label: 'Child (1–10 y)',
    protein: { init: [1.5, 2.5], goal: [1.5, 2.5] },
    gir: { init: [3, 6], adv: [1, 2], goal: [8, 10] },
    lipid: { init: [1, 2], adv: [0.5, 1], goal: [2, 2.5] } },
  adolescent: { label: 'Adolescent (> 10 y)',
    protein: { init: [0.8, 2], goal: [0.8, 2] },
    gir: { init: [2.5, 3], adv: [1, 2], goal: [5, 6] },
    lipid: { init: [1, 1], adv: [1, 1], goal: [1, 2] } },
};
export const LIPID_MAX_RATE = 0.15; // g/kg/h (infants)
// Line limits (your unit's rules): osmolarity mOsm/L, final dextrose %, K and Ca (with phosphate) per 1000 mL
export const LINE_LIMITS = {
  peripheral: { osm: 870, dex: 12.5, k: 40, ca: 5 },
  central: { osm: null, dex: null, k: 60, ca: 6 },
};

// ---- Table 6: electrolytes per kg/day (big = adolescents & children > 50 kg: Ca/P/Mg per DAY) ----
export const LYTES = {
  preterm: { na: [2, 5], k: [2, 4], ca: [2, 4], p: [1, 2], mg: [0.3, 0.5] },
  infantChild: { na: [2, 5], k: [2, 4], ca: [0.5, 4], p: [0.5, 2], mg: [0.3, 0.5] },
  big: { na: [1, 2], k: [1, 2], caDay: [10, 20], pDay: [10, 40], mgDay: [10, 30] },
};
export const LYTE_INFO = [
  ['na', 'Sodium', 'mEq'], ['k', 'Potassium', 'mEq'], ['ca', 'Calcium', 'mEq'], ['p', 'Phosphorus', 'mmol'], ['mg', 'Magnesium', 'mEq'],
];

// ---- Products (concentrations editable per order) ----
// [id, name, % (g/100 mL), osmolarity mOsm/L, Na mEq/L, indication]
// From "IV Amino Acid Solutions — Composition Comparison" (Nov 2026). null = not in the table.
export const AA_PRODUCTS = [
  ['amiparen', 'Amiparen 10%', 10, 963, 2, 'Branched-chain AA support (stress, trauma, liver disease). Cl 120 mEq/L'],
  ['aminoven', 'Aminoven 10%', 10, 990, 0, 'General parenteral nutrition (adult profile + taurine). N 16.2 g/L'],
  ['aminoveninf', 'Aminoven Infant 10%', 10, 885, 0, 'Neonates & infants: taurine, tyrosine, cysteine, malic acid. N 14.9 g/L'],
  ['kidmin', 'Kidmin 7.2%', 7.2, 600, 2, 'Renal failure: high BCAA 45.8%, no chloride, low Na, acetate 46 mEq/L'],
  ['aminoleban', 'Aminoleban 8%', 8, 768, 12, 'Hepatic encephalopathy / liver failure: high BCAA, low AAA (Fischer ratio 37). Cl 94 mEq/L'],
  ['nephrosteril', 'Nephrosteril 7%', 7, null, 0, 'Renal (not in the comparison table)'],
  ['nhepa', 'N-Hepa 8%', 8, null, 0, 'Hepatic (not in the comparison table)'],
];
export const DIPEPTIVEN = { osm: 921, maxMlKg: 2, maxPctAA: 20, maxWeeks: 3 };
export const LIPID_PRODUCTS = [['smof', 'SMOFlipid 20%', 20]];
export const DEX_STOCKS = [5, 10, 20, 25, 50];
export const DEFAULT_CONC = {
  nacl: 0.155,   // mEq/mL (155 mEq/L, as on the order form)
  kcl: 2,        // mEq/mL (10 mEq/5 mL)
  glycoP: 1,     // mmol P/mL (Glycophos)
  glycoNa: 1.3,  // mEq Na/mL (as written on the order form — check your product label)
  mgso4: 0.81,   // mEq/mL
  cagluc: 0.45,  // mEq/mL (Ca gluconate 10%)
  dipeptiven: 20,// g/100 mL
  lipidKcal: 10, // kcal per g of 20% emulsion (ASPEN: 2 kcal/mL); your sheet used 9
};

// ---- Tables 7 & 8: vitamins and trace elements (reference) ----
export function mviRef(w) { return w < 1 ? 1.5 : w < 3 ? 3.25 : 5; }
export function traceRef(w, preterm) {
  if (preterm) return { label: 'Preterm neonate', zn: '400 mcg/kg', cu: '20 mcg/kg', mn: '1 mcg/kg', cr: '0.05–0.3 mcg/kg', se: '2 mcg/kg', calc: { zn: 400 * w, cu: 20 * w, mn: w, se: 2 * w } };
  if (w < 10) return { label: 'Term neonate / infant 3–10 kg', zn: '250 mcg/kg', cu: '20 mcg/kg', mn: '1 mcg/kg', cr: '0.2 mcg/kg', se: '2 mcg/kg', calc: { zn: 250 * w, cu: 20 * w, mn: w, se: 2 * w } };
  if (w <= 40) return { label: 'Child 10–40 kg', zn: '50 mcg/kg (max 5000 mcg/d)', cu: '20 mcg/kg (max 500 mcg/d)', mn: '1 mcg/kg (max 55 mcg/d)', cr: '0.2 mcg/kg (max 5 mcg/d)', se: '2 mcg/kg (max 100 mcg/d)',
    calc: { zn: Math.min(50 * w, 5000), cu: Math.min(20 * w, 500), mn: Math.min(w, 55), se: Math.min(2 * w, 100) } };
  return { label: 'Adolescent > 40 kg', zn: '2–5 mg/d', cu: '200–500 mcg/d', mn: '40–100 mcg/d', cr: '5–15 mcg/d', se: '40–60 mcg/d', calc: null };
}

// ---- Patient group ----
export function tpnGroup(ageY, preterm) {
  if (ageY == null) return null;
  if (ageY < 1) return preterm ? 'preterm' : 'term';
  return ageY <= 10 ? 'child' : 'adolescent';
}
export function lyteGroup(ageY, w, preterm) {
  if (w > 50) return 'big';
  if (ageY != null && ageY < 1 && preterm) return 'preterm';
  return 'infantChild';
}
// Range for a stage: init / adv (between init and goal) / goal
export function stageRange(r, stage) {
  if (!r) return null;
  if (stage === 'init') return r.init;
  if (stage === 'adv') return [r.init[0], r.goal[1]];
  return r.goal;
}
// Electrolyte range per kg for this patient (big group Ca/P/Mg given per day → per kg)
export function lyteRange(key, lg, w) {
  const t = LYTES[lg];
  if (t[key]) return { perKg: t[key], text: `${t[key][0]}–${t[key][1]} per kg` };
  const d = t[key + 'Day'];
  return { perKg: w ? [d[0] / w, d[1] / w] : null, text: `${d[0]}–${d[1]} per day` };
}

const n = (x) => (x === '' || x == null || isNaN(+x) ? null : +x);

// Suggested starting values (lab-aware): high lab → 0, low lab → top of range, else bottom of range.
export function suggestLytes(lg, w, labStatus = {}) {
  const out = {};
  ['na', 'k', 'ca', 'p', 'mg'].forEach((k) => {
    const r = lyteRange(k, lg, w).perKg;
    if (!r) return;
    out[k] = labStatus[k] === 'high' ? 0 : labStatus[k] === 'low' ? +r[1].toFixed(2) : +r[0].toFixed(2);
  });
  return out;
}

// ---- Main calculation ----
//  t = order inputs, ctx = { w, ageY, tee, maintenance, labs: {key:{v}}, labFlag }
export function computeTPN(t, ctx) {
  const w = ctx.w, ageY = ctx.ageY;
  const conc = { ...DEFAULT_CONC, ...(t.conc || {}) };
  Object.keys(conc).forEach((k) => { conc[k] = n(conc[k]) ?? DEFAULT_CONC[k]; });
  const g = tpnGroup(ageY, t.preterm), lg = lyteGroup(ageY, w, t.preterm);
  const macro = g ? MACRO[g] : null, stage = t.stage || 'goal';
  const hours = n(t.hours) || 24;
  const res = { w, g, lg, macro, stage, hours, conc, warnings: [], errors: [] };
  if (!w || !macro) { res.errors.push('Enter the date of birth and a weight to calculate.'); return res; }

  // Energy target
  const tee = n(t.tee) ?? ctx.tee;
  const pct = n(t.teePct);
  res.tee = tee; res.pct = pct;
  res.target = tee && pct ? tee * pct / 100 : null;

  // Protein (amino acids)
  const aa = AA_PRODUCTS.find((x) => x[0] === t.aaProduct) || AA_PRODUCTS[0];
  const aaConc = n(t.aaConc) ?? aa[2];
  res.aa = { name: aa[1], conc: aaConc, gkg: n(t.proteinGkg) ?? 0, info: aa[5] || '' };
  res.aa.g = res.aa.gkg * w; res.aa.ml = res.aa.g / (aaConc / 100);
  res.aa.na = res.aa.ml * (aa[4] || 0) / 1000;                                  // mEq Na in the AA solution
  res.aa.osm = aa[3] != null && n(t.aaConc) == null ? res.aa.ml * aa[3] / 1000 : res.aa.g * 10; // mOsm
  res.glut = t.glutamine ? { gkg: n(t.glutGkg) ?? 0.3 } : null;
  if (res.glut) { res.glut.g = res.glut.gkg * w; res.glut.ml = res.glut.g / (conc.dipeptiven / 100); }
  const proteinG = res.aa.g + (res.glut?.g || 0);
  if (res.glut) {
    const mlkg = res.glut.ml / w, pct = proteinG ? res.glut.g / proteinG * 100 : 0;
    if (mlkg > DIPEPTIVEN.maxMlKg + 1e-9) res.warnings.push(['bad', `Dipeptiven ${mlkg.toFixed(2)} mL/kg/day is above the maximum ${DIPEPTIVEN.maxMlKg} mL/kg/day.`]);
    if (pct > DIPEPTIVEN.maxPctAA + 1e-9) res.warnings.push(['warn', `Dipeptiven is ${pct.toFixed(0)}% of the total amino acids (should be ≤ ${DIPEPTIVEN.maxPctAA}%).`]);
    res.warnings.push(['warn', `Dipeptiven: give for ≤ ${DIPEPTIVEN.maxWeeks} weeks; it must be diluted (mixed into the amino acid / PN bag).`]);
  }
  res.proteinKcal = proteinG * 4;

  // Lipid
  const lp = LIPID_PRODUCTS.find((x) => x[0] === t.lipidProduct) || LIPID_PRODUCTS[0];
  res.lipid = { name: lp[1], conc: lp[2], gkg: n(t.lipidGkg) ?? 0 };
  res.lipid.g = res.lipid.gkg * w; res.lipid.ml = res.lipid.g / (lp[2] / 100);
  res.lipid.kcal = res.lipid.g * conc.lipidKcal;
  res.lipid.inBag = t.lipidInBag !== 'separate';
  res.lipid.rate = res.lipid.g / w / hours; // g/kg/h

  // Dextrose: fills the rest of the energy target, or set by GIR
  let dexG;
  if (t.dexMode === 'gir') dexG = (n(t.gir) || 0) * w * hours * 60 / 1000;
  else dexG = res.target ? Math.max(0, (res.target - res.proteinKcal - res.lipid.kcal) / 3.4) : 0;
  res.dex = { g: dexG, kcal: dexG * 3.4, gir: dexG * 1000 / (w * hours * 60) };
  if (t.dexMode !== 'gir' && res.target && res.target - res.proteinKcal - res.lipid.kcal < 0)
    res.errors.push('Protein + lipid already give more energy than the target. Lower them or raise the % of TEE.');

  // Electrolytes
  const L = {}; ['na', 'k', 'ca', 'p', 'mg'].forEach((k) => { L[k] = n(t.lytes?.[k]) ?? 0; });
  res.lytes = {};
  ['na', 'k', 'ca', 'p', 'mg'].forEach((k) => { res.lytes[k] = { perKg: L[k], day: L[k] * w, range: lyteRange(k, lg, w) }; });
  const pMl = res.lytes.p.day / conc.glycoP;
  const naFromGlyco = pMl * conc.glycoNa;
  const naclMeq = Math.max(0, res.lytes.na.day - naFromGlyco - res.aa.na);
  if (naFromGlyco > res.lytes.na.day + 0.01 && res.lytes.p.day > 0) res.warnings.push(['warn', `Glycophos alone gives ${naFromGlyco.toFixed(1)} mEq Na, more than the ${res.lytes.na.day.toFixed(1)} mEq Na ordered.`]);
  // Vitamins & trace elements (local products, mL/day)
  res.vit = [
    { key: 'soluvit', name: 'Soluvit N', ml: n(t.soluvit) ?? 0 },
    { key: 'vitalipid', name: 'Vitalipid N', ml: n(t.vitalipid) ?? 0 },
    { key: 'addamel', name: 'Addamel N', ml: n(t.addamel) ?? 0 },
  ];

  // Volume — no sterile water by default. Water is added ONLY when needed to meet the
  // line limits (LINE_LIMITS): peripheral osmolarity < 870 mOsm/L and dextrose ≤ 12.5%,
  // potassium ≤ 40 (peripheral) / 60 (central) mEq per 1000 mL; plus any extra water you add.
  // Calcium: when phosphate is in the bag, Ca is capped at 5 (peripheral) / 6 (central)
  // mEq per 1000 mL; without phosphate, Ca is given as ordered (ASPEN table).
  const line = t.line === 'central' ? 'central' : 'peripheral';
  const lim = LINE_LIMITS[line];
  res.lineChosen = line; res.lim = lim;
  const allowance = n(t.volume) ?? ctx.maintenance;  // fluid allowance (maximum TPN volume)
  res.volTarget = allowance;
  const extra = Math.max(0, n(t.extraWater) || 0);
  const lipidBagMl = res.lipid.inBag ? res.lipid.ml : 0;
  const caOrdered = res.lytes.ca.day, hasP = res.lytes.p.day > 0;
  const fixedStock = t.dexStock && t.dexStock !== 'auto' ? +t.dexStock : null;
  let caDay = caOrdered, v;
  const build = (ca) => {
    const add = [
      { key: 'nacl', name: 'NaCl', amount: naclMeq, unit: 'mEq', ml: naclMeq / conc.nacl, conc: `${conc.nacl * 1000} mEq/L` },
      { key: 'kcl', name: 'KCl', amount: res.lytes.k.day, unit: 'mEq', ml: res.lytes.k.day / conc.kcl, conc: `${conc.kcl} mEq/mL` },
      { key: 'glyco', name: 'Na PO4 (Glycophos)', amount: res.lytes.p.day, unit: 'mmol', ml: pMl, conc: `${conc.glycoP} mmol P/mL (Na ${conc.glycoNa})` },
      { key: 'mgso4', name: 'MgSO4', amount: res.lytes.mg.day, unit: 'mEq', ml: res.lytes.mg.day / conc.mgso4, conc: `${conc.mgso4} mEq/mL` },
      { key: 'cagluc', name: 'Ca gluconate', amount: ca, unit: 'mEq', ml: ca / conc.cagluc, conc: `${conc.cagluc} mEq/mL` },
    ];
    const fixed = res.aa.ml + (res.glut?.ml || 0) + add.reduce((s, x) => s + x.ml, 0) + res.vit.reduce((s, x) => s + x.ml, 0) + lipidBagMl;
    // auto: the lowest dextrose concentration that still fits inside the fluid allowance
    const stock = fixedStock || DEX_STOCKS.find((c) => !allowance || fixed + dexG / (c / 100) <= allowance + 1e-9) || 50;
    const dexMl = dexG / (stock / 100);
    const base = fixed + dexMl + extra;
    // Osmolarity numerator: AA (product osmolarity, else g×10) + dextrose g×5 + lipid g×1.3 (in bag) + (Na+K+Ca+Mg mEq + P mmol)×2
    const lyteSum = res.lytes.na.day + res.lytes.k.day + ca + res.lytes.mg.day + res.lytes.p.day;
    const osm = res.aa.osm + (res.glut ? res.glut.ml * DIPEPTIVEN.osm / 1000 : 0) + dexG * 5 + (res.lipid.inBag ? res.lipid.g * 1.3 : 0) + lyteSum * 2;
    const need = [
      [base, ''],
      [lim.osm ? osm / lim.osm * 1000 : 0, `to keep osmolarity below ${lim.osm} mOsm/L (peripheral)`],
      [lim.dex ? dexG / (lim.dex / 100) + lipidBagMl : 0, `to keep dextrose ≤ ${lim.dex}% (peripheral)`],
      [res.lytes.k.day / lim.k * 1000, `to keep potassium ≤ ${lim.k} mEq/1000 mL (${line})`],
    ].sort((x, y) => y[0] - x[0])[0];
    return { add, stock, dexMl, base, osm, bagVol: need[0], swfiAuto: Math.max(0, need[0] - base), reason: need[0] > base + 1e-9 ? need[1] : '' };
  };
  for (let i = 0; i < 6; i++) {
    v = build(caDay);
    if (!hasP) break;
    const capped = Math.min(caOrdered, lim.ca * v.bagVol / 1000);
    if (Math.abs(capped - caDay) < 0.005) break;
    caDay = capped;
  }
  res.add = v.add;
  res.lytes.ca.ordered = caOrdered; res.lytes.ca.day = caDay; res.lytes.ca.perKgOrdered = res.lytes.ca.perKg; res.lytes.ca.perKg = caDay / w;
  res.caCapped = hasP && caDay < caOrdered - 0.005;
  res.dex.stock = v.stock; res.dex.ml = v.dexMl;
  res.osmTotal = v.osm;
  res.swfiAuto = v.swfiAuto; res.swfiExtra = extra; res.swfi = extra + v.swfiAuto; res.swfiReason = v.reason;
  res.bagVol = v.bagVol; // main bag (includes lipid when in bag)
  res.finalVol = res.bagVol + (res.lipid.inBag ? 0 : res.lipid.ml);
  res.rate = res.bagVol / hours;
  res.lipidRate = res.lipid.inBag ? null : res.lipid.ml / hours;
  res.bags = Math.max(1, Math.round(n(t.bags) || 1));
  res.kConc = res.bagVol ? res.lytes.k.day / (res.bagVol / 1000) : null;   // mEq per 1000 mL
  if (res.caCapped) res.warnings.push(['warn', `Calcium reduced from ${caOrdered.toFixed(1)} to ${caDay.toFixed(1)} mEq: with phosphate in the bag the maximum is ${lim.ca} mEq/1000 mL (${line} line).`]);
  if (!hasP && caOrdered > 0) res.warnings.push(['warn', 'No phosphate in this bag: calcium is given as ordered from the ASPEN table.']);
  if (allowance && res.finalVol > allowance + 0.5) {
    if (res.swfiAuto > 0) res.errors.push(`This order needs ${Math.round(res.finalVol)} mL (sterile water ${Math.round(res.swfiAuto)} mL added ${res.swfiReason}), which is more than the fluid allowance of ${Math.round(allowance)} mL. ${line === 'peripheral' ? 'Use a central line, or lower' : 'Lower'} the dextrose / potassium / electrolytes.`);
    else res.warnings.push(['bad', `The order needs ${Math.round(res.finalVol)} mL, more than the fluid allowance of ${Math.round(allowance)} mL. Choose a stronger dextrose stock or lower the doses.`]);
  }

  // Energy summary
  res.totalKcal = res.proteinKcal + res.dex.kcal + res.lipid.kcal;
  res.pctTEE = tee ? res.totalKcal / tee * 100 : null;
  const N = proteinG / 6.25;
  res.npcN = N ? (res.dex.kcal + res.lipid.kcal) / N : null;
  res.dexN = N ? res.dex.kcal / N : null;
  res.kcalPerKg = res.totalKcal / w;

  res.osmolarity = res.bagVol ? res.osmTotal / (res.bagVol / 1000) : null;
  const aqVol = res.bagVol - (res.lipid.inBag ? res.lipid.ml : 0);
  res.dexConcFinal = aqVol ? dexG / aqVol * 100 : null;
  res.caConc = res.bagVol ? res.lytes.ca.day / (res.bagVol / 1000) : null; // mEq per 1000 mL of bag
  res.pConc = res.bagVol ? res.lytes.p.day / (res.bagVol / 1000) : null;   // mmol per 1000 mL of bag
  res.line = line;

  // ---- Range checks (ASPEN) ----
  const chk = (val, r, label, unit) => {
    if (!r || val == null) return;
    if (val < r[0] - 1e-9) res.warnings.push(['warn', `${label} ${val.toFixed(2)} ${unit} is below the ASPEN range (${r[0]}–${r[1]}).`]);
    else if (val > r[1] + 1e-9) res.warnings.push(['bad', `${label} ${val.toFixed(2)} ${unit} is above the ASPEN range (${r[0]}–${r[1]}).`]);
  };
  res.ranges = { protein: stageRange(macro.protein, stage), gir: stageRange(macro.gir, stage), lipid: stageRange(macro.lipid, stage) };
  chk(proteinG / w, res.ranges.protein, 'Protein', 'g/kg/day');
  chk(res.dex.gir, res.ranges.gir, 'GIR', 'mg/kg/min');
  chk(res.lipid.gkg, res.ranges.lipid, 'Lipid', 'g/kg/day');
  if (macro.gir.max && res.dex.gir > macro.gir.max) res.warnings.push(['bad', `GIR is above the absolute maximum of ${macro.gir.max} mg/kg/min.`]);
  if ((g === 'preterm' || g === 'term') && res.lipid.rate > LIPID_MAX_RATE) res.warnings.push(['bad', `Lipid rate ${res.lipid.rate.toFixed(3)} g/kg/h is above the maximum 0.15 g/kg/h.`]);
  ['na', 'k', 'ca', 'p', 'mg'].forEach((k) => {
    const r = res.lytes[k].range.perKg; const info = LYTE_INFO.find((x) => x[0] === k);
    if (r && res.lytes[k].perKg > r[1] + 1e-9) res.warnings.push(['warn', `${info[1]} ${res.lytes[k].perKg} ${info[2]}/kg is above the ASPEN range (${res.lytes[k].range.text}).`]);
  });
  if (ctx.maintenance) res.volPct = res.finalVol / ctx.maintenance * 100;
  if (res.volPct > 120) res.warnings.push(['warn', `TPN volume is ${res.volPct.toFixed(0)}% of maintenance fluid (${Math.round(ctx.maintenance)} mL).`]);
  if (line === 'peripheral' && res.swfiAuto > 0) res.warnings.push(['warn', `Sterile water ${Math.round(res.swfiAuto)} mL added ${res.swfiReason}.`]);
  if (line === 'central' && (res.osmolarity > LINE_LIMITS.peripheral.osm || res.dexConcFinal > LINE_LIMITS.peripheral.dex)) res.warnings.push(['warn', `Osmolarity ${res.osmolarity.toFixed(0)} mOsm/L, dextrose ${res.dexConcFinal.toFixed(1)}%: central line only. Do not give peripherally.`]);
  res.warnings.push(['warn', 'Use caution with calcium and phosphate together (compatibility): check with pharmacy.']);

  // ---- Lab-based warnings ----
  const labs = ctx.labs || {}, flag = ctx.labFlag;
  const lab = (k) => (labs[k] ? { v: labs[k].v, f: flag(k, labs[k].v) } : null);
  const map = [['na', 'na', 'Sodium'], ['k', 'k', 'Potassium'], ['tca', 'ca', 'Calcium'], ['po4', 'p', 'Phosphate'], ['mg', 'mg', 'Magnesium']];
  map.forEach(([lk, key, name]) => {
    const l = lab(lk); if (!l?.f) return;
    const dose = res.lytes[key].perKg;
    if (l.f === 'high' && dose > 0) res.warnings.unshift(['bad', `${name} is HIGH in the labs (${l.v}) but ${dose} per kg is ordered. Consider reducing or removing it.`]);
    if (l.f === 'low') res.warnings.unshift(['warn', `${name} is LOW in the labs (${l.v}). Consider the upper part of the range (${res.lytes[key].range.text}) or a correction dose.`]);
  });
  const tg = lab('tg'); if (tg?.f === 'high' && res.lipid.gkg > 0) res.warnings.unshift(['bad', `Triglycerides are HIGH (${tg.v} mg/dL). ASPEN: reduce the lipid dose when TG > 400 mg/dL.`]);
  const glu = lab('bglu'); if (glu?.f === 'high') res.warnings.unshift(['bad', `Blood glucose is HIGH (${glu.v} mg/dL). Consider lowering the GIR or starting insulin per protocol.`]);
  if (glu?.f === 'low') res.warnings.unshift(['warn', `Blood glucose is LOW (${glu.v} mg/dL). Consider raising the GIR.`]);
  const ur = lab('urea'), cr = lab('creat');
  if (ur?.f === 'high' || cr?.f === 'high') res.warnings.unshift(['warn', 'Urea / creatinine are HIGH: review the protein dose, fluid volume and K, P and Mg.']);
  const db = lab('dbil'); if (db?.f === 'high') res.warnings.unshift(['warn', `Direct bilirubin is HIGH (${db.v}): watch for PN-associated cholestasis (lipid dose, manganese and copper).`]);
  return res;
}
