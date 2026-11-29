// =====================================================================
//  importer.js — reads a patient profile and lab results that were copied
//  (pasted text) or exported (JSON / CSV / text file) from the HIS or from
//  NCI orders. Nothing is sent anywhere: everything is read on this device.
//  The result is always shown to the user for checking before it is saved.
// =====================================================================
import { LABS } from './labs.js';

// Words that may appear in front of each lab value (lower case). Longest first wins.
const LAB_NAMES = {
  na: ['sodium', 'na+', 'na'],
  k: ['potassium', 'k+', 'k'],
  tca: ['total calcium', 'calcium total', 't.ca', 't ca', 'calcium', 'ca++', 'ca'],
  ica: ['ionized calcium', 'ionised calcium', 'i.ca', 'ica'],
  mg: ['magnesium', 'mg++', 'mg'],
  po4: ['phosphorus', 'phosphate', 'po4', 'phos', 'p'],
  tbil: ['total bilirubin', 'bilirubin total', 't.bil', 't bil', 'tbil'],
  dbil: ['direct bilirubin', 'bilirubin direct', 'd.bil', 'd bil', 'dbil'],
  idbil: ['indirect bilirubin', 'bilirubin indirect', 'id.bil', 'idbil'],
  uric: ['uric acid', 'uric a', 'uric'],
  alt: ['alt', 'sgpt', 'gpt'],
  ast: ['ast', 'sgot', 'got'],
  urea: ['blood urea', 'urea', 'bun'],
  creat: ['serum creatinine', 'creatinine', 'creat', 'cr'],
  gfr: ['egfr', 'gfr'],
  alb: ['serum albumin', 'albumin', 'alb'],
  tp: ['total protein', 't.protein', 't.p', 'tp'],
  tg: ['triglycerides', 'triglyceride', 'tg'],
  crp: ['c-reactive protein', 'crp'],
  tlc: ['total leucocytic count', 'total leukocyte count', 'wbcs', 'wbc', 'tlc'],
  hb: ['hemoglobin', 'haemoglobin', 'hgb', 'hb'],
  plt: ['platelets', 'platelet count', 'plt'],
  bglu: ['random blood sugar', 'blood glucose', 'glucose', 'rbs', 'b.glu', 'bglu'],
  lipase: ['lipase'],
  amylase: ['amylase'],
  ph: ['ph'],
  pco2: ['pco2', 'paco2'],
  hco3: ['bicarbonate', 'hco3'],
};
const NAME_LIST = Object.entries(LAB_NAMES).flatMap(([k, arr]) => arr.map((w) => [w, k])).sort((a, b) => b[0].length - a[0].length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd, d.m.yyyy → yyyy-mm-dd (day first, as used in Egypt)
export function normDate(s) {
  if (!s) return '';
  s = String(s).trim();
  let m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return '';
}
function normSex(s) {
  const v = String(s || '').trim().toLowerCase();
  if (/^(f|female|girl|أنثى|انثى|انثي)/.test(v)) return 'F';
  if (/^(m|male|boy|ذكر)/.test(v)) return 'M';
  return '';
}
const labKey = (name) => {
  const n = String(name || '').trim().toLowerCase();
  if (LABS.some((l) => l[0] === n)) return n;
  const hit = NAME_LIST.find(([w]) => n === w || n.startsWith(w + ' ') || n.startsWith(w + '('));
  return hit ? hit[1] : null;
};

// ---- JSON (e.g. an export from NCI orders) ----
function fromJSON(obj) {
  const p = Array.isArray(obj) ? obj[0] : obj.patient || obj.patients?.[0] || obj;
  if (!p || typeof p !== 'object') return null;
  const pick = (...keys) => { for (const k of keys) if (p[k] != null && p[k] !== '') return p[k]; return ''; };
  const out = {
    profile: {
      name: pick('name', 'patientName', 'fullName'),
      mrn: String(pick('mrn', 'hospitalNo', 'hospitalNumber', 'medicalRecordNo', 'fileNo', 'id') || ''),
      dob: normDate(pick('dob', 'dateOfBirth', 'birthDate')),
      sex: normSex(pick('sex', 'gender')),
      ward: pick('ward', 'room', 'department'),
      diagnosis: pick('diagnosis', 'dx'),
      weight: pick('weight', 'wt'), height: pick('height', 'ht'),
    },
    labs: {}, labDate: normDate(pick('labDate', 'date')),
  };
  const labs = p.labs || p.labResults || obj.labs || [];
  if (Array.isArray(labs)) labs.forEach((l) => { const k = labKey(l.test || l.name || l.code); const v = l.value ?? l.result; if (k && v !== '' && !isNaN(parseFloat(v))) { out.labs[k] = parseFloat(v); if (!out.labDate && l.date) out.labDate = normDate(l.date); } });
  else if (labs && typeof labs === 'object') Object.entries(labs).forEach(([n, v]) => { const k = labKey(n); if (k && !isNaN(parseFloat(v))) out.labs[k] = parseFloat(v); });
  return out;
}

// ---- Text / CSV (copied from the HIS screen or a report) ----
function fromText(text) {
  const out = { profile: {}, labs: {}, labDate: '' };
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\t+/g, '  ').trim()).filter(Boolean);
  const field = (re) => { for (const l of lines) { const m = l.match(re); if (m) return m[m.length - 1].trim(); } return ''; };
  const val = (labels) => field(new RegExp(`^(?:${labels})\\s*[:：\\-=]\\s*(.+)$`, 'i'));
  out.profile.name = val('patient name|patient|name|الاسم|اسم المريض');
  out.profile.mrn = val('hospital no\\.?|hospital number|mrn|medical record no\\.?|medical record number|file no\\.?|record no\\.?|رقم الملف|الرقم الطبي').replace(/\s+/g, '');
  out.profile.dob = normDate(val('date of birth|dob|birth date|تاريخ الميلاد'));
  const age = val('age|السن');
  if (!out.profile.dob && age) {
    const y = parseFloat(age); const isMonths = /m(onth)?|شهر/i.test(age) && !/y/i.test(age);
    if (!isNaN(y)) { const d = new Date(); d.setMonth(d.getMonth() - Math.round(isMonths ? y : y * 12)); out.profile.dob = d.toISOString().slice(0, 10); out.profile.dobApprox = true; }
  }
  out.profile.sex = normSex(val('sex|gender|النوع|الجنس'));
  out.profile.ward = val('ward|room|department|unit|القسم');
  out.profile.diagnosis = val('diagnosis|dx|التشخيص');
  out.profile.weight = parseFloat(val('weight|wt|الوزن')) || '';
  out.profile.height = parseFloat(val('height|length|ht|الطول')) || '';
  out.labDate = normDate(val('lab date|sample date|collection date|result date|date|التاريخ'));
  // labs: "Na 136", "Sodium: 136 mEq/L", "K,5.6,mEq/L", "Urea  79  mg/dL"
  lines.forEach((l) => {
    const low = l.toLowerCase().replace(/,/g, ' ');
    for (const [w, k] of NAME_LIST) {
      const m = low.match(new RegExp(`^${esc(w)}(?![a-z])[^0-9\\-]{0,25}?(-?\\d+(?:\\.\\d+)?)`));
      if (m) { if (out.labs[k] == null) out.labs[k] = parseFloat(m[1]); break; }
    }
  });
  return out;
}

export function parseImport(text) {
  const t = String(text || '').trim();
  if (!t) return { profile: {}, labs: {}, labDate: '' };
  if (/^[[{]/.test(t)) { try { const r = fromJSON(JSON.parse(t)); if (r) return r; } catch { /* not JSON */ } }
  return fromText(t);
}
