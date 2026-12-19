/* ------------------------------------------------------------------ *
 *  أداة حماية خصوصية الأسماء وتقليص البيانات (Data Minimization)
 *  تحوّل الأسماء الرباعية أو الثلاثية إلى: الاسم الأول + الاسم الأخير فقط
 *  وفق سياسة خصوصية البيانات ودليل نظم وتقنية المعلومات (115–د / ISO 27001)
 * ------------------------------------------------------------------ */

const NON_PERSON_RE = /(جمعي|مركز|قسم|إدار|ادار|مستودع|عامة|غير محدد|غير مخصص|(^|\s)نادي(\s|$))/;
const COMPOUND_FIRST_RE = /^(عبد|أبو|ابو|أم|ام)$/;
const COMPOUND_LAST_RE = /^(آل|بن|أبو|ابو|عبد)$/;

export function maskPersonName(raw) {
  const s = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!s) return s;
  if (NON_PERSON_RE.test(s)) return s;

  const parts = s.split(' ');
  if (parts.length <= 2) return s;

  const first = COMPOUND_FIRST_RE.test(parts[0]) && parts.length >= 3
    ? `${parts[0]} ${parts[1]}`
    : parts[0];

  const lastIdx = parts.length - 1;
  const last = COMPOUND_LAST_RE.test(parts[lastIdx - 1]) && parts.length >= 3
    ? `${parts[lastIdx - 1]} ${parts[lastIdx]}`
    : parts[lastIdx];

  return first === last ? first : `${first} ${last}`;
}

export function sanitizeAssetRecord(a) {
  if (!a || typeof a !== 'object') return a;
  if (!a.custody) return a;
  const masked = maskPersonName(a.custody);
  return masked === a.custody ? a : { ...a, custody: masked };
}

export function sanitizeEmployeeRecord(e) {
  if (!e || typeof e !== 'object') return e;
  let next = e;
  if (e.full_name) {
    const maskedFull = maskPersonName(e.full_name);
    if (maskedFull !== e.full_name) next = { ...next, full_name: maskedFull };
  }
  if (e.name) {
    const maskedName = maskPersonName(e.name);
    if (maskedName !== e.name) next = { ...next, name: maskedName };
  }
  return next;
}
