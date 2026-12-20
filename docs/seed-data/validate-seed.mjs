#!/usr/bin/env node
// Validates JAF seed files against the exact answers1010 chrome.storage.local schema.
// Usage: node validate-seed.mjs [file ...]   (defaults to the seeds in this folder)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url));

export const FIELD_TYPES = new Set([
  'TextInput', 'PasswordInput', 'SimpleDropdown', 'SingleCheckbox', 'MultiCheckbox', 'BooleanRadio',
  'SingleFileUpload', 'MultiFileUpload', 'MonthDayYear', 'MonthYear', 'Year',
]);
const RECORD_KEYS = new Set(['id', 'page', 'section', 'fieldType', 'fieldName', 'answer', 'matchType']);
const isStr = (x) => typeof x === 'string';
const isStrArr = (x) => Array.isArray(x) && x.length > 0 && x.every(isStr);
const digits = (x, n) => isStr(x) && new RegExp('^\\d{' + n + '}$').test(x);

function isFile(x) {
  return x && typeof x === 'object' && !Array.isArray(x) && isStr(x.name) && typeof x.size === 'number' &&
    isStr(x.type) && isStr(x.body) && typeof x.lastModified === 'number';
}
function fileBodyOk(x, errs, where) {
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(x.body);
  if (!m) { errs.push(where + ': file body is not a base64 data URL'); return; }
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length !== x.size) errs.push(where + ': file size ' + x.size + ' != decoded body length ' + bytes.length);
}
const isMDYTuple = (x) => Array.isArray(x) && x.length === 3 && x.every(isStr);

export function validateAnswers1010(data, { allowPlaceholders = false } = {}) {
  const errors = [], warnings = [];
  const stats = { entries: 0, byFieldType: {} };
  if (!data || typeof data !== 'object' || Array.isArray(data)) { errors.push('root must be an object'); return { errors, warnings, stats }; }
  for (const k of Object.keys(data)) if (k !== 'answers1010') warnings.push('unexpected top-level key "' + k + '"');
  const a = data.answers1010;
  if (!a || typeof a !== 'object') { errors.push('missing answers1010'); return { errors, warnings, stats }; }
  if (!Array.isArray(a.store)) { errors.push('answers1010.store must be an array of [id, record] pairs'); return { errors, warnings, stats }; }
  if (!Number.isInteger(a.autoIncrement) || a.autoIncrement < 0) errors.push('answers1010.autoIncrement must be a non-negative integer');
  const ids = new Set();
  const keySeen = new Map();
  let maxId = -1;
  a.store.forEach((pair, idx) => {
    const where = 'store[' + idx + ']';
    if (!Array.isArray(pair) || pair.length !== 2) { errors.push(where + ': must be [id, record]'); return; }
    const [id, r] = pair;
    if (!Number.isInteger(id)) errors.push(where + ': id must be an integer');
    if (ids.has(id)) errors.push(where + ': duplicate id ' + id);
    ids.add(id); maxId = Math.max(maxId, id);
    if (!r || typeof r !== 'object' || Array.isArray(r)) { errors.push(where + ': record must be an object'); return; }
    stats.entries++;
    for (const k of Object.keys(r)) if (!RECORD_KEYS.has(k)) errors.push(where + ': unknown record key "' + k + '"');
    if (r.id !== id) errors.push(where + ': record.id ' + r.id + ' != pair id ' + id);
    for (const k of ['section', 'fieldType', 'fieldName']) if (!isStr(r[k])) errors.push(where + ': ' + k + ' must be a string');
    if ('page' in r && !isStr(r.page)) errors.push(where + ': page must be a string when present');
    if ('matchType' in r) warnings.push(where + ': matchType is search-result metadata, normally not persisted');
    if (isStr(r.fieldName)) {
      if (!r.fieldName.trim()) errors.push(where + ': empty fieldName');
      if (r.fieldName !== r.fieldName.trim()) errors.push(where + ': fieldName has leading/trailing whitespace');
      if (/[*✱]\s*$/.test(r.fieldName)) warnings.push(where + ': fieldName ends with a required marker');
    }
    if (isStr(r.section) && /^\d$/.test(r.section)) warnings.push(where + ': bare numeric section "' + r.section + '" would be rewritten by the education-section migration');
    if (!('answer' in r)) { errors.push(where + ': missing answer'); return; }
    const ans = r.answer, ft = r.fieldType;
    if (!FIELD_TYPES.has(ft)) errors.push(where + ': unknown fieldType "' + ft + '"');
    stats.byFieldType[ft] = (stats.byFieldType[ft] || 0) + 1;
    const bad = (msg) => errors.push(where + ' (' + ft + ' "' + r.fieldName + '"): ' + msg);
    switch (ft) {
      case 'TextInput': case 'PasswordInput':
        if (!isStr(ans)) bad('answer must be a string'); break;
      case 'Year':
        if (!digits(ans, 4)) bad('answer must be a 4-digit year string'); break;
      case 'SimpleDropdown': case 'MultiCheckbox':
        if (!isStrArr(ans)) bad('answer must be a non-empty string[] (backup list, as saved by prepForSave)'); break;
      case 'BooleanRadio':
        if (!isStr(ans) || !ans) bad('answer must be the option label string, e.g. "Yes"/"No"'); break;
      case 'SingleCheckbox':
        if (typeof ans !== 'boolean') bad('answer must be a boolean'); break;
      case 'MonthYear':
        if (!(Array.isArray(ans) && ans.length === 2 && ans.every(isStr))) bad('answer must be [month, year] strings');
        else if (!(+ans[0] >= 1 && +ans[0] <= 12) || !digits(ans[1], 4)) bad('invalid month/year');
        break;
      case 'MonthDayYear':
        if (Array.isArray(ans)) { if (!isMDYTuple(ans)) bad('legacy array must be [month, day, year] strings'); }
        else if (ans && typeof ans === 'object') {
          if (typeof ans.relative !== 'boolean') bad('relative must be boolean');
          else if (ans.relative) { if (ans.value !== 'today') bad('relative value must be "today"'); }
          else if (!isMDYTuple(ans.value)) bad('absolute value must be [month, day, year] strings');
        } else bad('answer must be {relative, value} or [month, day, year]');
        break;
      case 'SingleFileUpload':
        if (!isFile(ans)) bad('answer must be LocalStorageFile {name,size,type,body,lastModified}'); else fileBodyOk(ans, errors, where); break;
      case 'MultiFileUpload':
        if (!(Array.isArray(ans) && ans.length && ans.every(isFile))) bad('answer must be LocalStorageFile[]'); else ans.forEach((f) => fileBodyOk(f, errors, where)); break;
    }
    const key = JSON.stringify([r.section, ft, r.fieldName]);
    if (keySeen.has(key)) warnings.push(where + ': same section/fieldType/fieldName as store[' + keySeen.get(key) + ']');
    else keySeen.set(key, idx);
    if (!allowPlaceholders && /PLACEHOLDER/.test(JSON.stringify(ans))) errors.push(where + ': contains PLACEHOLDER but file is not marked local-only');
  });
  if (Number.isInteger(a.autoIncrement) && a.autoIncrement <= maxId) errors.push('autoIncrement ' + a.autoIncrement + ' must be > max id ' + maxId);
  return { errors, warnings, stats };
}

export function validateHistory(data) {
  const errors = [], warnings = [];
  const h = data && data.applicationHistory;
  if (!h) return { errors: ['missing applicationHistory'], warnings, stats: {} };
  if (!Number.isInteger(h.schemaVersion)) errors.push('schemaVersion must be an integer');
  const postings = new Map();
  for (const p of h.postings || []) {
    for (const k of ['postingId', 'company', 'ats', 'atsJobId', 'title', 'postingUrl']) if (!isStr(p[k])) errors.push('posting ' + p.postingId + ': ' + k + ' must be string');
    if (postings.has(p.postingId)) errors.push('duplicate postingId ' + p.postingId);
    postings.set(p.postingId, p);
  }
  const sids = new Set();
  for (const s of h.sessions || []) {
    if (sids.has(s.sessionId)) errors.push('duplicate sessionId ' + s.sessionId);
    sids.add(s.sessionId);
    if (!postings.has(s.postingId)) errors.push('session ' + s.sessionId + ': unknown postingId ' + s.postingId);
    else if (!(postings.get(s.postingId).sessionIds || []).includes(s.sessionId)) errors.push('session ' + s.sessionId + ': not listed in posting.sessionIds');
    for (const k of ['applicationUrl', 'startedAt', 'jobDescriptionMarkdown']) if (!isStr(s[k]) || !s[k]) errors.push('session ' + s.sessionId + ': ' + k + ' required');
    if (s.submitted !== false) errors.push('session ' + s.sessionId + ': sample sessions must be submitted:false (QA stops before Submit)');
    const counts = { filled: 0, skipped: 0, unmatched: 0, error: 0 };
    for (const q of s.qaLog || []) {
      if (!isStr(q.fieldName) || !isStr(q.section) || !FIELD_TYPES.has(q.fieldType)) errors.push('session ' + s.sessionId + ': bad qa entry ' + JSON.stringify(q).slice(0, 80));
      if (!(q.status in counts)) errors.push('session ' + s.sessionId + ': bad status ' + q.status); else counts[q.status]++;
    }
    if (s.counts && (s.counts.total !== (s.qaLog || []).length || Object.entries(counts).some(([k, val]) => s.counts[k] !== val))) errors.push('session ' + s.sessionId + ': counts do not match qaLog');
  }
  for (const p of postings.values()) for (const id of p.sessionIds || []) if (!sids.has(id)) errors.push('posting ' + p.postingId + ': unknown sessionId ' + id);
  return { errors, warnings, stats: { postings: postings.size, sessions: sids.size } };
}

// Public seeds must use synthetic contact data only: example.* emails/domains and 555-01xx phone numbers.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g;
function findRealContactData(raw) {
  const hits = [];
  for (const e of raw.match(EMAIL) || []) if (!/@(?:[a-z0-9-]+\.)*example\.(?:com|org|net)$/i.test(e)) hits.push('non-example email');
  for (const p of raw.match(PHONE) || []) if (!/^\(?555\)?[-. ]01\d[-. ]\d{4}$/.test(p)) hits.push('non-fictional phone number');
  return [...new Set(hits)];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2).length ? process.argv.slice(2) :
    ['jaf-test-seed.json', 'jaf-sample-history-seed.json'].map((f) => path.join(DIR, f)).filter((f) => fs.existsSync(f));
  let failed = false;
  for (const f of files) {
    const raw = fs.readFileSync(f, 'utf8');
    let data;
    try { data = JSON.parse(raw); } catch (e) { console.log('FAIL ' + f + ': invalid JSON: ' + e.message); failed = true; continue; }
    const local = /local/.test(path.basename(f));
    let res;
    if (data.applicationHistory && data.answers1010) {
      const h = validateHistory(data), a = validateAnswers1010({ answers1010: data.answers1010 }, { allowPlaceholders: local });
      res = { errors: [...h.errors, ...a.errors], warnings: [...h.warnings, ...a.warnings], stats: { ...h.stats, ...a.stats } };
    } else res = data.applicationHistory ? validateHistory(data) : validateAnswers1010(data, { allowPlaceholders: local });
    if (!local) for (const h of findRealContactData(raw)) res.errors.push('possible real PII: ' + h + ' in a public seed');
    if (res.errors.length) failed = true;
    console.log((res.errors.length ? 'FAIL ' : 'PASS ') + path.basename(f) + ' ' + JSON.stringify(res.stats));
    res.errors.forEach((e) => console.log('   ERROR ' + e));
    res.warnings.forEach((w) => console.log('   warn  ' + w));
  }
  process.exit(failed ? 1 : 0);
}
