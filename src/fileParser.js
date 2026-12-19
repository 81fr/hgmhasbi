/* ------------------------------------------------------------------ *
 *  أداة قراءة وتحليل الملفات المتعددة (Multi-Format File Analyzer)
 *  تدعم: Excel (.xlsx / .xls) • CSV / TSV • JSON • TXT / MD • DOCX • PDF
 *  تحسب إحصاءات محلية فورية (الصفوف، الأعمدة، المجاميع الرقمية) وتجهّز
 *  محتوى منظماً جاهزاً للتحليل العميق عبر وكلاء الذكاء الاصطناعي.
 * ------------------------------------------------------------------ */

const MAX_CONTEXT_CHARS = 11500;
const MAX_PREVIEW_ROWS = 80;
const MAX_SHEETS = 4;

const SKIP_SUM_COL_RE = /(?:^|[\s_-])(id|no|num|code|sku|year|phone|mobile|serial|رقم|معرف|رمز|كود|سنه|سنة|تاريخ|هاتف|جوال|تسلسل)/i;

const cleanCell = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

const parseNumericValue = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const normalized = v
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[,\s٬]/g, '')
    .replace(/ر\.?س\.?|SAR/gi, '')
    .trim();
  if (!normalized || !/^-?\d+(?:\.\d+)?$/.test(normalized)) return null;
  const x = Number(normalized);
  return Number.isFinite(x) ? x : null;
};

function computeNumericTotals(headers = [], rows = []) {
  const totals = [];
  for (let colIdx = 0; colIdx < headers.length; colIdx++) {
    const col = String(headers[colIdx] || `عمود ${colIdx + 1}`).trim();
    if (!col || SKIP_SUM_COL_RE.test(col)) continue;
    let countNum = 0;
    let countNonEmpty = 0;
    let sum = 0;
    for (const r of rows) {
      const val = Array.isArray(r) ? r[colIdx] : r?.[col];
      if (val === '' || val == null) continue;
      countNonEmpty += 1;
      const n = parseNumericValue(val);
      if (n !== null) {
        countNum += 1;
        sum += n;
      }
    }
    if (countNonEmpty > 0 && countNum >= Math.max(1, Math.ceil(countNonEmpty * 0.6))) {
      totals.push({ col, sum: Math.round(sum * 100) / 100 });
    }
  }
  return totals.slice(0, 6);
}

function parseDelimitedText(raw = '', delimiter = ',') {
  const text = String(raw || '').replace(/^\uFEFF/, '');
  const lines = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      if (row.some(c => c !== '')) lines.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some(c => c !== '')) lines.push(row);
  }
  return lines;
}

function formatTablePreview(headers = [], rows = [], maxRows = MAX_PREVIEW_ROWS) {
  const h = headers.map(cleanCell).join(' | ');
  const body = rows.slice(0, maxRows).map(r =>
    headers.map((_, idx) => cleanCell(Array.isArray(r) ? r[idx] : r?.[headers[idx]])).join(' | ')
  );
  return [h, ...body].filter(Boolean).join('\n');
}

function formatTotalsLine(numericTotals = []) {
  if (!numericTotals.length) return '';
  return 'مجاميع رقمية محسوبة محلياً: ' + numericTotals.map(t => `${t.col}: ${t.sum.toLocaleString('en-US')}`).join('، ');
}

function findZipEntryBytes(u8, entryName) {
  const dec = new TextDecoder('utf-8');
  let off = 0;
  while (off + 30 <= u8.length) {
    const sig = u8[off] | (u8[off + 1] << 8) | (u8[off + 2] << 16) | (u8[off + 3] << 24);
    if (sig !== 0x04034b50) break;
    const method = u8[off + 8] | (u8[off + 9] << 8);
    const compSize = (u8[off + 18] | (u8[off + 19] << 8) | (u8[off + 20] << 16) | (u8[off + 21] << 24)) >>> 0;
    const nameLen = u8[off + 26] | (u8[off + 27] << 8);
    const extraLen = u8[off + 28] | (u8[off + 29] << 8);
    const nameStart = off + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = dec.decode(u8.subarray(nameStart, nameStart + nameLen));
    const dataEnd = dataStart + compSize;
    if (dataEnd > u8.length) break;
    if (name === entryName) {
      return { method, data: u8.subarray(dataStart, dataEnd) };
    }
    off = dataEnd;
  }
  return null;
}

async function extractDocxText(arrayBuffer) {
  try {
    const u8 = new Uint8Array(arrayBuffer);
    const entry = findZipEntryBytes(u8, 'word/document.xml');
    if (!entry) return '';
    let xmlBytes = entry.data;
    if (entry.method === 8) {
      if (typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(xmlBytes);
        writer.close();
        const buf = await new Response(ds.readable).arrayBuffer();
        xmlBytes = new Uint8Array(buf);
      } else {
        return '';
      }
    }
    const xml = new TextDecoder('utf-8').decode(xmlBytes);
    return xml
      .replace(/<\/w:p>/g, '\n')
      .replace(/<\/w:tr>/g, '\n')
      .replace(/<\/w:tc>/g, ' | ')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } catch {
    return '';
  }
}

function extractPdfTextBestEffort(arrayBuffer) {
  try {
    const latin = new TextDecoder('latin1').decode(new Uint8Array(arrayBuffer));
    const parts = [];
    // استخراج النصوص بين الأقواس داخل كتل النص BT..ET أو النصوص الواضحة
    const btMatches = latin.match(/BT[\s\S]*?ET/g) || [];
    for (const block of btMatches) {
      const strMatches = block.match(/\(([^()]{2,})\)/g) || [];
      for (const sm of strMatches) {
        const inner = sm.slice(1, -1).replace(/\\n/g, '\n').replace(/\\\(/g, '(').replace(/\\\)/g, ')');
        if (/[A-Za-z0-9\u0600-\u06FF]{2,}/.test(inner)) parts.push(inner);
      }
    }
    const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (joined.length >= 25) return joined;

    // محاولة ثانية: استخراج سلاسل UTF-8 العربية/اللاتينية المقروءة
    const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(arrayBuffer));
    const readable = (utf8.match(/[\u0600-\u06FFA-Za-z0-9.,:;()/\-\s]{12,}/g) || [])
      .map(s => s.trim())
      .filter(s => /[A-Za-z\u0600-\u06FF]{3,}/.test(s) && !/obj|endobj|stream|endstream|FlateDecode|Type|Font|Length/i.test(s));
    return readable.join(' ').replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}

/** دالة نقية قابلة للاختبار في Node والمتصفح لتحليل أي ملف */
export async function parseFileBuffer({ name = 'file.txt', buffer = null, text = '', sizeBytes = 0 } = {}) {
  const safeName = String(name || 'file.txt');
  const dot = safeName.lastIndexOf('.');
  const ext = dot >= 0 ? safeName.slice(dot + 1).toLowerCase() : 'txt';
  const rawSize = sizeBytes || (buffer ? buffer.byteLength : new TextEncoder().encode(text || '').length);
  const sizeKB = Math.max(1, Math.round(rawSize / 1024));

  let rowsCount = 0;
  let columnsCount = 0;
  let sheetsCount = 0;
  let numericTotals = [];
  let summary = '';
  let content = '';
  let warning = '';

  if (ext === 'xlsx' || ext === 'xls') {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheetNames = (wb.SheetNames || []).slice(0, MAX_SHEETS);
    sheetsCount = wb.SheetNames?.length || sheetNames.length;
    const blocks = [];
    const allTotals = [];

    for (const sName of sheetNames) {
      const ws = wb.Sheets[sName];
      if (!ws) continue;
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }).filter(r => r.some(c => cleanCell(c) !== ''));
      if (!aoa.length) continue;
      const headers = aoa[0].map((c, idx) => cleanCell(c) || `عمود ${idx + 1}`);
      const rows = aoa.slice(1);
      rowsCount += rows.length;
      columnsCount = Math.max(columnsCount, headers.length);
      const totals = computeNumericTotals(headers, rows);
      if (totals.length && !allTotals.length) allTotals.push(...totals);
      const totLine = formatTotalsLine(totals);
      blocks.push(
        `### ورقة: ${sName} (${rows.length} صف × ${headers.length} عمود)\n` +
        (totLine ? `${totLine}\n` : '') +
        formatTablePreview(headers, rows, MAX_PREVIEW_ROWS)
      );
    }

    numericTotals = allTotals;
    content = blocks.join('\n\n').slice(0, MAX_CONTEXT_CHARS);
    summary = `ملف Excel (${sheetsCount} ورقة، ${rowsCount} صف، ${columnsCount} عمود)` + (numericTotals.length ? ` • ${formatTotalsLine(numericTotals)}` : '');
    if (!content.trim()) warning = 'لم يتم العثور على بيانات مقروءة داخل ملف Excel.';
  } else if (ext === 'csv' || ext === 'tsv') {
    const raw = text || new TextDecoder('utf-8').decode(buffer);
    const delimiter = ext === 'tsv' ? '\t' : ((raw.split('\n')[0] || '').split(';').length > (raw.split('\n')[0] || '').split(',').length ? ';' : ',');
    const aoa = parseDelimitedText(raw, delimiter);
    sheetsCount = 1;
    if (aoa.length) {
      const headers = aoa[0].map((c, idx) => cleanCell(c) || `عمود ${idx + 1}`);
      const rows = aoa.slice(1);
      rowsCount = rows.length;
      columnsCount = headers.length;
      numericTotals = computeNumericTotals(headers, rows);
      const totLine = formatTotalsLine(numericTotals);
      content = (`ملف ${ext.toUpperCase()} (${rowsCount} صف × ${columnsCount} عمود)\n` + (totLine ? `${totLine}\n` : '') + formatTablePreview(headers, rows, MAX_PREVIEW_ROWS)).slice(0, MAX_CONTEXT_CHARS);
      summary = `${rowsCount} صف × ${columnsCount} عمود` + (numericTotals.length ? ` • ${formatTotalsLine(numericTotals)}` : '');
    } else {
      warning = 'الملف فارغ أو لا يحتوي صفوفاً صالحة.';
    }
  } else if (ext === 'json') {
    const raw = text || new TextDecoder('utf-8').decode(buffer);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      rowsCount = parsed.length;
      const firstObj = parsed.find(x => x && typeof x === 'object' && !Array.isArray(x));
      if (firstObj) {
        const headers = Object.keys(firstObj);
        columnsCount = headers.length;
        numericTotals = computeNumericTotals(headers, parsed);
        const totLine = formatTotalsLine(numericTotals);
        content = (`ملف JSON مصفوفة (${rowsCount} سجل، الأعمدة: ${headers.join('، ')})\n` + (totLine ? `${totLine}\n` : '') + formatTablePreview(headers, parsed, 60)).slice(0, MAX_CONTEXT_CHARS);
        summary = `JSON: ${rowsCount} سجل × ${columnsCount} حقل` + (numericTotals.length ? ` • ${formatTotalsLine(numericTotals)}` : '');
      } else {
        content = JSON.stringify(parsed.slice(0, 80), null, 2).slice(0, MAX_CONTEXT_CHARS);
        summary = `JSON: مصفوفة تحتوي ${rowsCount} عنصر`;
      }
    } else if (parsed && typeof parsed === 'object') {
      const keys = Object.keys(parsed);
      columnsCount = keys.length;
      content = JSON.stringify(parsed, null, 2).slice(0, MAX_CONTEXT_CHARS);
      summary = `JSON: كائن يحتوي ${keys.length} مفتاحاً (${keys.slice(0, 5).join('، ')})`;
    } else {
      content = String(parsed).slice(0, MAX_CONTEXT_CHARS);
      summary = `JSON: قيمة نصية أو رقمية`;
    }
  } else if (ext === 'docx') {
    const extracted = await extractDocxText(buffer);
    if (extracted && extracted.length >= 10) {
      const words = extracted.split(/\s+/).filter(Boolean).length;
      rowsCount = extracted.split('\n').filter(Boolean).length;
      content = extracted.slice(0, MAX_CONTEXT_CHARS);
      summary = `مستند Word (DOCX): حوالي ${words} كلمة / ${rowsCount} فقرة`;
    } else {
      warning = 'تعذّر استخراج النص من ملف DOCX بالكامل؛ جرّب حفظه كـ TXT أو Excel أو نسخ النص مباشرة.';
      summary = 'مستند Word (استخراج جزئي)';
    }
  } else if (ext === 'pdf') {
    const extracted = extractPdfTextBestEffort(buffer);
    if (extracted && extracted.length >= 25) {
      const words = extracted.split(/\s+/).filter(Boolean).length;
      content = extracted.slice(0, MAX_CONTEXT_CHARS);
      summary = `ملف PDF: تم استخراج حوالي ${words} كلمة نصية`;
    } else {
      warning = 'هذا الملف يبدو كـ PDF مصوّر بدون طبقة نصية؛ يُفضّل تحويله إلى Excel أو Word أو نص.';
      summary = 'ملف PDF بدون طبقة نصية مقروءة';
    }
  } else {
    const raw = (text || new TextDecoder('utf-8').decode(buffer)).replace(/^\uFEFF/, '').trim();
    const lines = raw.split(/\r?\n/).filter(l => l.trim().length > 0);
    const words = raw.split(/\s+/).filter(Boolean).length;
    rowsCount = lines.length;
    content = raw.slice(0, MAX_CONTEXT_CHARS);
    summary = `ملف نصي (${ext.toUpperCase()}): ${lines.length} سطر • ${words} كلمة`;
    if (!raw) warning = 'الملف النصي فارغ.';
  }

  return {
    name: safeName,
    ext,
    sizeKB,
    rowsCount,
    columnsCount,
    sheetsCount,
    numericTotals,
    summary: summary || `${safeName} (${sizeKB} KB)`,
    content,
    warning
  };
}

/** يقرأ ملفاً مرفوعاً من المتصفح (<input type="file">) ويعيد تقريراً منظماً جاهزاً للتحليل */
export async function parseUploadedFile(file) {
  if (!file) throw new Error('لم يتم اختيار أي ملف.');
  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || 'txt';
  const binaryTypes = ['xlsx', 'xls', 'docx', 'pdf'];
  if (binaryTypes.includes(ext)) {
    const buffer = await file.arrayBuffer();
    return parseFileBuffer({ name: file.name, buffer, sizeBytes: file.size });
  }
  const text = await file.text();
  return parseFileBuffer({ name: file.name, text, sizeBytes: file.size });
}
