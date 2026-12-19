/* ------------------------------------------------------------------ *
 *  محرك الوكلاء التحليليين التلقائيين (Autonomous Multi-Agent Engine)
 *  يعمل لحظياً وبشكل تلقائي بالكامل بدون أي تدخل أو طلب يدوي
 *  6 وكلاء متخصصين: البيع/التصريف، الأصناف الجديدة، التنبؤ المالي،
 *  تنبؤات المستودع (RADAR)، التدقيق والشذوذات، والتوصيات التنفيذية.
 * ------------------------------------------------------------------ */

import { maskPersonName } from './privacyUtils.js';

const num = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

export const isCustodyRecord = (a) => String(a?.id || '').toUpperCase().includes('CUST');
export const isSummaryAssetRow = (a) => /^(اجمالي|إجمالي|المجموع)/.test(String(a?.name || '').trim());
export const isLandAsset = (a) => /أراض|اراض/.test(String(a?.category || ''));

const formatCompactSAR = (v) => {
  const x = num(v);
  if (Math.abs(x) >= 1e6) return `${(x / 1e6).toFixed(2)} مليون ر.س`;
  if (Math.abs(x) >= 1e3) return `${Math.round(x).toLocaleString('en-US')} ر.س`;
  return `${Math.round(x)} ر.س`;
};

const VEHICLE_NAME_RE = /باص|سيار|جيب|هايلكس|فورتشنر|حافل|هايس|فان|ميتسوبيشي|هواندي|هونداي|تويوتا|نيسان/;
const NON_AUCTIONABLE_NAME_RE = /بواب|برنامج|نظام|تطبيق|تطوير|ترخيص|رخصة|موقع|تصميم|دراسة|لوحات الدعاية|إعلان|اعلان|ترميم|تأسيس|اثاث المكاتب الإدارية|أثاث المكاتب الإدارية/;

export const isNonAuctionableAsset = (a = {}) => {
  const cat = String(a?.category || '');
  const nm = String(a?.name || '');
  if (NON_AUCTIONABLE_NAME_RE.test(nm)) return true;
  if (/مبان|عقار|أوقاف|اوقاف/.test(cat) && !VEHICLE_NAME_RE.test(nm)) return true;
  return false;
};

const resaleRateForCategory = (cat = '', name = '') => {
  const c = String(cat);
  const nm = String(name);
  if (NON_AUCTIONABLE_NAME_RE.test(nm)) return 0;
  if (VEHICLE_NAME_RE.test(nm) || /مركب|سيار|باص/.test(c)) return 0.12;
  if (/مبان|عقار|أوقاف|اوقاف/.test(c)) return 0;
  if (/تقني|حاسب|أجهز|آلات|معدات/.test(c)) return 0.08;
  if (/أثاث|اثاث/.test(c)) return 0.05;
  return 0.05;
};

export const AUTONOMOUS_AGENT_CATALOG = [
  {
    id: 'disposal',
    name: 'وكيل البيع وتصريف الأصول الهالكة',
    shortName: 'الهالكة والبيع',
    icon: '🏷️',
    accent: '#ef4444',
    role: 'يرصد تلقائياً الأصول المستهلكة دفترياً بالكامل أو القريبة من الهلاك أو التالفة، ويقدّر عائد البيع بالمزاد ويوصي بإجراءات التصريف أو الإحلال.',
    autoMode: 'تحليل لحظي مستمر'
  },
  {
    id: 'newItems',
    name: 'وكيل رصد الأصناف والإضافات الجديدة',
    shortName: 'الأصناف الجديدة',
    icon: '🆕',
    accent: '#0ea5e9',
    role: 'يكتشف تلقائياً الإضافات الرأسمالية الجديدة خلال السنة المالية، وأحدث العُهَد الميدانية المسندة، وحركة الأصناف الجديدة في المستودع.',
    autoMode: 'مراقبة لحظية مستمرة'
  },
  {
    id: 'forecast',
    name: 'وكيل التنبؤ المالي وميزانية الإحلال',
    shortName: 'التنبؤ المالي',
    icon: '📈',
    accent: '#8b5cf6',
    role: 'يتنبأ بمعدل الإهلاك السنوي وصافي القيمة الدفترية بعد 12 و24 شهراً، والأصول التي ستُستهلَك قريباً، وفجوة ميزانية الإحلال.',
    autoMode: 'نمذجة حتمية لحظية'
  },
  {
    id: 'warehouse',
    name: 'وكيل التنبؤ بالمستودعات والمخزون (RADAR)',
    shortName: 'المستودع RADAR',
    icon: '📦',
    accent: '#f59e0b',
    role: 'يرصد الأصناف عند حد إعادة الطلب والإنذارات المبكرة وفرص إعادة التوزيع للفوائض، ويوزع المخزون على مراحل دورة RADAR الخماسية.',
    autoMode: 'رصد لحظي للمخزون'
  },
  {
    id: 'audit',
    name: 'وكيل التدقيق والشذوذات والحوكمة',
    shortName: 'التدقيق والشذوذات',
    icon: '🛡️',
    accent: '#0d9488',
    role: 'يكتشف تلقائياً الأصول المصنّفة خطأً، وصفوف الإجمالي المكررة، وفجوات العُهَد والمواقع، ويتحقق من توازن قيود اليومية.',
    autoMode: 'تدقيق رقابي فوري'
  },
  {
    id: 'advisor',
    name: 'وكيل التوصيات التنفيذية اللحظية',
    shortName: 'التوصيات التنفيذية',
    icon: '🎯',
    accent: '#10b981',
    role: 'يجمع مخرجات الوكلاء الخمسة في درجة صحة مؤسسية من 100 وخطة قرارات مرتبة بالأولوية مع موجز صوتي جاهز للقيادة.',
    autoMode: 'تجميع قراري آلي'
  }
];

function computeAnnualDep(a) {
  if (isLandAsset(a)) return 0;
  const direct = num(a.annualDep || a.periodDep);
  if (direct > 0) return direct;
  const cost = num(a.cost);
  const salvage = num(a.salvage);
  const life = num(a.life ?? a.usefulLife ?? a.useful_life);
  if (cost > salvage && life > 0) return (cost - salvage) / life;
  return 0;
}

export function runAutonomousAgents({
  assets = [],
  warehouseItems = [],
  journals = [],
  transfers = [],
  employees = [],
  fiscalYear = '2025'
} = {}) {
  const safeAssets = Array.isArray(assets) ? assets : [];
  const safeWH = Array.isArray(warehouseItems) ? warehouseItems : [];
  const safeJournals = Array.isArray(journals) ? journals : [];
  const safeTransfers = Array.isArray(transfers) ? transfers : [];
  const safeEmployees = Array.isArray(employees) ? employees : [];

  const summaryRows = safeAssets.filter(a => !isCustodyRecord(a) && isSummaryAssetRow(a));
  const fixedAssets = safeAssets.filter(a => !isCustodyRecord(a) && !isSummaryAssetRow(a));
  const custodyItems = safeAssets.filter(isCustodyRecord);
  const depreciableAssets = fixedAssets.filter(a => !isLandAsset(a));

  const yearStr = String(fiscalYear || '2025');
  const nextFiscalYear = String((Number(yearStr) || 2025) + 1);

  /* ---------------- 1) وكيل البيع وتصريف الأصول الهالكة ---------------- */
  const fullyDepreciated = [];
  const nearEndOfLife = [];

  for (const a of depreciableAssets) {
    const cost = num(a.cost);
    if (cost <= 0) continue;
    const dep = num(a.accumulatedDep);
    const nbv = a.netBookValue != null ? num(a.netBookValue) : Math.max(0, cost - dep);
    const depPct = Math.min(100, Math.max(0, (dep / cost) * 100));
    const nonAuctionable = isNonAuctionableAsset(a);
    const resaleRate = nonAuctionable ? 0 : resaleRateForCategory(a.category, a.name);
    const estimatedResale = nonAuctionable ? 0 : Math.round(cost * resaleRate);

    if (nbv <= 1 || dep >= cost * 0.99) {
      const canAuction = !nonAuctionable && cost >= 5000 && resaleRate > 0;
      fullyDepreciated.push({
        id: a.id || a.code || '—',
        name: a.name || 'أصل بدون اسم',
        category: a.category || 'غير مصنف',
        department: a.department || 'غير محدد',
        location: a.location || 'غير محدد',
        cost,
        accumulatedDep: dep,
        nbv: Math.max(0, Math.round(nbv * 100) / 100),
        depPct: Math.round(depPct),
        estimatedResale,
        bucket: 'fullyDep',
        priority: canAuction ? 1 : 2,
        recommendation: canAuction ? 'طرح للبيع / مزاد' : 'استبعاد / تقييم دفتري'
      });
    } else if (depPct >= 80 && depPct < 99 && nbv > 1) {
      nearEndOfLife.push({
        id: a.id || a.code || '—',
        name: a.name || 'أصل بدون اسم',
        category: a.category || 'غير مصنف',
        department: a.department || 'غير محدد',
        location: a.location || 'غير محدد',
        cost,
        accumulatedDep: dep,
        nbv: Math.max(0, Math.round(nbv * 100) / 100),
        depPct: Math.round(depPct),
        estimatedResale: nonAuctionable ? 0 : Math.round(nbv * 0.5 + cost * resaleRate * 0.5),
        bucket: 'nearEnd',
        priority: 3,
        recommendation: 'إحلال استباقي'
      });
    }
  }

  const damagedOrStopped = [...fixedAssets, ...custodyItems]
    .filter(a => /تالف|معطل|متوقف|مستبعد|خردة/.test(String(a.status || '')))
    .map(a => {
      const cost = num(a.cost);
      const resale = Math.round(cost * resaleRateForCategory(a.category, a.name) * 0.5);
      return {
        id: a.id || a.code || '—',
        name: a.name || 'صنف',
        category: a.category || 'غير مصنف',
        department: a.department || 'غير محدد',
        location: a.location || 'غير محدد',
        cost,
        accumulatedDep: num(a.accumulatedDep),
        nbv: Math.max(0, num(a.netBookValue ?? cost)),
        depPct: cost > 0 ? Math.min(100, Math.round((num(a.accumulatedDep) / cost) * 100)) : 0,
        estimatedResale: resale,
        status: a.status,
        bucket: 'damaged',
        priority: 0,
        recommendation: 'قرار فوري (صيانة / بيع)'
      };
    });

  fullyDepreciated.sort((a, b) => b.cost - a.cost);
  nearEndOfLife.sort((a, b) => b.depPct - a.depPct || b.cost - a.cost);
  const disposalItems = [...damagedOrStopped, ...fullyDepreciated, ...nearEndOfLife].sort(
    (a, b) => a.priority - b.priority || b.cost - a.cost
  );
  const totalFullyDepOrigCost = Math.round(fullyDepreciated.reduce((s, a) => s + a.cost, 0));
  const estimatedResaleTotal = Math.round(fullyDepreciated.reduce((s, a) => s + a.estimatedResale, 0));
  const auctionCandidatesCount = fullyDepreciated.filter(a => a.recommendation === 'طرح للبيع / مزاد').length;

  const disposal = {
    fullyDepCount: fullyDepreciated.length,
    nearEndCount: nearEndOfLife.length,
    damagedCount: damagedOrStopped.length,
    auctionCandidatesCount,
    totalFullyDepOrigCost,
    estimatedResaleTotal,
    fullyDepreciated,
    nearEndOfLife,
    damagedOrStopped,
    items: disposalItems
  };

  /* ---------------- 2) وكيل رصد الأصناف والإضافات الجديدة ---------------- */
  const capitalAdditions = fixedAssets
    .filter(a => num(a.additions) > 0)
    .map(a => ({
      id: a.id || a.code || '—',
      name: a.name || 'أصل مضاف',
      category: a.category || 'غير مصنف',
      department: a.department || 'غير محدد',
      location: a.location || 'غير محدد',
      date: a.date || yearStr,
      additionValue: num(a.additions),
      cost: num(a.cost)
    }))
    .sort((a, b) => b.additionValue - a.additionValue);

  const additionsByCatMap = {};
  for (const it of capitalAdditions) {
    additionsByCatMap[it.category] = additionsByCatMap[it.category] || { category: it.category, count: 0, value: 0 };
    additionsByCatMap[it.category].count += 1;
    additionsByCatMap[it.category].value += it.additionValue;
  }
  const additionsByCategory = Object.values(additionsByCatMap).sort((a, b) => b.value - a.value);
  const totalAdditionsValue = Math.round(capitalAdditions.reduce((s, a) => s + a.additionValue, 0));

  const recentFixedAssets = [...fixedAssets]
    .filter(a => String(a.date || '').startsWith(yearStr) || a.date)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || num(b.cost) - num(a.cost))
    .slice(0, 15)
    .map(a => ({
      id: a.id || a.code || '—',
      name: a.name || 'أصل',
      category: a.category || 'غير مصنف',
      date: a.date || '—',
      cost: num(a.cost),
      additionValue: num(a.additions)
    }));

  const recentCustodySorted = [...custodyItems]
    .filter(c => c.date)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const recentCustodyItems = recentCustodySorted.slice(0, 15).map(c => ({
    id: c.id || c.code || '—',
    name: c.name || 'عُهْدَة',
    category: c.category || 'غير مصنف',
    custody: maskPersonName(c.custody || 'غير محدد'),
    department: c.department || 'غير محدد',
    date: c.date || '—',
    cost: num(c.cost),
    status: c.status || 'نشط'
  }));
  const recentCustody2025Plus = custodyItems.filter(c => {
    const y = Number(String(c.date || '').slice(0, 4));
    return Number.isFinite(y) && y >= 2025;
  }).length;

  const recentWarehouseItems = [...safeWH]
    .sort((a, b) => String(b.lastAudit || '').localeCompare(String(a.lastAudit || '')))
    .slice(0, 15)
    .map(w => ({
      id: w.id || w.sku || '—',
      sku: w.sku || '—',
      name: w.name || 'صنف',
      category: w.category || 'غير مصنف',
      qty: num(w.qty),
      minQty: num(w.minQty),
      stage: w.stage || 'Deploy',
      lastAudit: w.lastAudit || '—',
      status: w.status || 'متاح'
    }));

  const newItems = {
    additionsCount: capitalAdditions.length,
    totalAdditionsValue,
    recentCustodyCount: recentCustody2025Plus,
    warehouseActiveCount: safeWH.length,
    capitalAdditions,
    byCategory: additionsByCategory,
    recentFixedAssets,
    recentCustodyItems,
    recentWarehouseItems
  };

  /* ---------------- 3) وكيل التنبؤ المالي وميزانية الإحلال ---------------- */
  const totalCost = Math.round(fixedAssets.reduce((s, a) => s + num(a.cost), 0));
  const totalAccDep = Math.round(fixedAssets.reduce((s, a) => s + num(a.accumulatedDep), 0));
  const totalNBV = Math.round(fixedAssets.reduce((s, a) => s + (a.netBookValue != null ? num(a.netBookValue) : Math.max(0, num(a.cost) - num(a.accumulatedDep))), 0));
  const landValue = Math.round(fixedAssets.filter(isLandAsset).reduce((s, a) => s + num(a.cost), 0));
  const annualDepRunRate = Math.round(depreciableAssets.reduce((s, a) => s + computeAnnualDep(a), 0));
  const depCoveragePct = totalCost > 0 ? Math.round((totalAccDep / totalCost) * 1000) / 10 : 0;

  const projectedNBV12m = Math.max(landValue, Math.round(totalNBV - annualDepRunRate));
  const projectedNBV24m = Math.max(landValue, Math.round(totalNBV - annualDepRunRate * 2));

  const soonToFinishDep = depreciableAssets
    .map(a => {
      const annualDep = computeAnnualDep(a);
      const nbv = a.netBookValue != null ? num(a.netBookValue) : Math.max(0, num(a.cost) - num(a.accumulatedDep));
      if (nbv <= 1 || annualDep <= 0) return null;
      const yearsLeft = nbv / annualDep;
      if (yearsLeft > 2.0) return null;
      return {
        id: a.id || a.code || '—',
        name: a.name || 'أصل',
        category: a.category || 'غير مصنف',
        cost: num(a.cost),
        nbv: Math.round(nbv),
        annualDep: Math.round(annualDep),
        monthsLeft: Math.max(1, Math.round(yearsLeft * 12))
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.monthsLeft - b.monthsLeft || b.cost - a.cost);

  const nonBuildingFullyDepCost = fullyDepreciated
    .filter(a => !/مبان|عقار|أوقاف|اوقاف/.test(String(a.category || '')))
    .reduce((s, a) => s + a.cost, 0);
  const nearEndCost = nearEndOfLife.reduce((s, a) => s + a.cost, 0);
  const lowStockCountEst = safeWH.filter(w => num(w.qty) <= num(w.minQty)).length;

  const phasedReplacementBase = Math.round(nonBuildingFullyDepCost * 0.35 + nearEndCost * 0.5);
  const warehouseReorderEst = lowStockCountEst * 15000;
  const estimatedReplacementBudget = phasedReplacementBase + warehouseReorderEst;
  const netFundingGap = Math.max(0, estimatedReplacementBudget - estimatedResaleTotal);

  const forecast = {
    fiscalYear: yearStr,
    nextFiscalYear,
    totalCost,
    totalAccDep,
    totalNBV,
    landValue,
    annualDepRunRate,
    depCoveragePct,
    projectedNBV12m,
    projectedNBV24m,
    soonToFinishCount: soonToFinishDep.length,
    soonToFinishDep,
    estimatedReplacementBudget,
    warehouseReorderEst,
    phasedReplacementBase,
    netFundingGap
  };

  /* ---------------- 4) وكيل التنبؤ بالمستودعات (RADAR) ---------------- */
  const criticalLow = [];
  const earlyWarning = [];
  const surplusItems = [];
  const inAudit = [];
  const byStage = { Receive: 0, Allocate: 0, Deploy: 0, Audit: 0, Replace: 0 };

  for (const w of safeWH) {
    const qty = num(w.qty);
    const minQty = num(w.minQty);
    const stage = w.stage || 'Deploy';
    byStage[stage] = (byStage[stage] || 0) + 1;

    const base = {
      id: w.id || w.sku || '—',
      sku: w.sku || '—',
      name: w.name || 'صنف',
      category: w.category || 'غير مصنف',
      qty,
      minQty,
      location: w.location || '—',
      stage,
      status: w.status || 'متاح',
      lastAudit: w.lastAudit || '—'
    };

    if (qty <= minQty) {
      criticalLow.push({
        ...base,
        coverageStatus: qty === 0 ? 'نافد فوراً' : 'حد إعادة الطلب',
        suggestedReorderQty: Math.max(minQty * 2 - qty, 1),
        action: 'إصدار طلب توريد فوري'
      });
    } else if (minQty > 0 && qty <= minQty * 1.5) {
      earlyWarning.push({
        ...base,
        coverageStatus: 'إنذار مبكر',
        suggestedReorderQty: Math.max(minQty * 2 - qty, 1),
        action: 'جدولة إعادة طلب وقائية'
      });
    }

    if (qty >= Math.max(minQty * 4, 10)) {
      surplusItems.push({
        ...base,
        coverageStatus: 'فائض قابل للتدوير',
        suggestedReorderQty: 0,
        action: 'مراجعة إعادة التوزيع قبل الشراء'
      });
    }

    if (stage === 'Audit') inAudit.push(base);
  }

  const warehouse = {
    totalItems: safeWH.length,
    totalUnits: safeWH.reduce((s, w) => s + num(w.qty), 0),
    criticalLowCount: criticalLow.length,
    earlyWarningCount: earlyWarning.length,
    surplusCount: surplusItems.length,
    inAuditCount: inAudit.length,
    byStage,
    criticalLow,
    earlyWarning,
    surplusItems,
    inAudit
  };

  /* ---------------- 5) وكيل التدقيق والشذوذات والحوكمة ---------------- */
  const misclassifiedAssets = [];
  for (const a of fixedAssets) {
    const nm = String(a.name || '');
    const cat = String(a.category || '');
    if (/باص|سيار|مركب|جيب|هايلكس|فورتشنر|حافل/.test(nm) && !/مركب/.test(cat) && !/كاميرا|شاش|جهاز|تتبع|ملحق|بطاري|كفرات/.test(nm)) {
      misclassifiedAssets.push({
        id: a.id || a.code || '—',
        name: nm,
        currentCategory: cat || 'غير مصنف',
        suggestedCategory: 'مركبات',
        reason: 'اسم الأصل يدل على مركبة لكنه مصنّف ضمن فئة أخرى',
        cost: num(a.cost)
      });
    } else if (/أرض|ارض/.test(nm) && !/أراض|اراض/.test(cat) && !/أرضي/.test(nm)) {
      misclassifiedAssets.push({
        id: a.id || a.code || '—',
        name: nm,
        currentCategory: cat || 'غير مصنف',
        suggestedCategory: 'أراضي',
        reason: 'اسم الأصل يدل على أرض لكنه مصنّف ضمن فئة قابلة للإهلاك',
        cost: num(a.cost)
      });
    }
  }

  const missingCustodyCount = fixedAssets.filter(a => !a.custody || /غير محدد|غير مخصص/.test(String(a.custody))).length;
  const missingLocationCount = fixedAssets.filter(a => !a.location || /غير محدد/.test(String(a.location))).length;

  const custodyMap = {};
  const custodyStatusMap = {};
  for (const c of custodyItems) {
    const st = c.status || 'نشط';
    custodyStatusMap[st] = (custodyStatusMap[st] || 0) + 1;
    const emp = maskPersonName(c.custody);
    if (!emp || /غير محدد|غير مخصص/.test(emp)) continue;
    custodyMap[emp] = custodyMap[emp] || { name: emp, count: 0, value: 0 };
    custodyMap[emp].count += 1;
    custodyMap[emp].value += num(c.cost);
  }
  const topCustodians = Object.values(custodyMap)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map(c => ({ ...c, value: Math.round(c.value) }));

  const completenessBase = fixedAssets.length || 1;
  const weightedIssues = missingCustodyCount * 0.4 + missingLocationCount * 0.3 + misclassifiedAssets.length * 4;
  const dataQualityScore = Math.max(0, Math.min(100, Math.round(100 - (weightedIssues / completenessBase) * 30)));

  const postedJournals = safeJournals.filter(j => /مرحل|معتمد/.test(String(j.status || '')));
  const draftJournals = safeJournals.filter(j => /مسودة|معلق|انتظار|جديد/.test(String(j.status || '')));
  const jDebit = Math.round(safeJournals.reduce((s, j) => s + num(j.debit), 0) * 100) / 100;
  const jCredit = Math.round(safeJournals.reduce((s, j) => s + num(j.credit), 0) * 100) / 100;
  const journalsBalanced = Math.abs(jDebit - jCredit) < 0.01;

  const audit = {
    fixedAssetsCount: fixedAssets.length,
    custodyTotalCount: custodyItems.length,
    employeesCount: safeEmployees.length,
    transfersCount: safeTransfers.length,
    misclassifiedCount: misclassifiedAssets.length,
    misclassifiedAssets,
    summaryRowsDetected: summaryRows.length,
    missingCustodyCount,
    missingLocationCount,
    dataQualityScore,
    topCustodians,
    custodyStatusBreakdown: custodyStatusMap,
    journalsSummary: {
      total: safeJournals.length,
      posted: postedJournals.length,
      drafts: draftJournals.length,
      debit: jDebit,
      credit: jCredit,
      balanced: journalsBalanced
    }
  };

  /* ---------------- 6) وكيل التوصيات التنفيذية اللحظية ---------------- */
  const actions = [];

  if (disposal.damagedCount > 0) {
    actions.push({
      id: 'act-damaged',
      severity: 'critical',
      agentId: 'disposal',
      title: `معالجة فورية لعدد ${disposal.damagedCount} أصل/عُهْدَة بحالة تالف أو متوقف`,
      detail: 'اتخاذ قرار عاجل بين الصيانة أو طرحها للبيع أو الاستبعاد الدفتري الرسمي.',
      metric: `${disposal.damagedCount} عنصر`,
      targetView: 'register',
      actionLabel: 'فتح سجل الأصول'
    });
  }

  if (disposal.fullyDepCount > 0) {
    actions.push({
      id: 'act-disposal',
      severity: 'high',
      agentId: 'disposal',
      title: `دراسة بيع أو استبعاد ${disposal.fullyDepCount} أصلاً مستهلكاً دفترياً بالكامل`,
      detail: `منها ${disposal.auctionCandidatesCount} أصلاً مؤهلاً للطرح بالمزاد بعائد استردادي تقديري ${formatCompactSAR(disposal.estimatedResaleTotal)}.`,
      metric: formatCompactSAR(disposal.estimatedResaleTotal),
      targetView: 'depreciation',
      actionLabel: 'مراجعة الإهلاك'
    });
  }

  if (warehouse.criticalLowCount > 0) {
    const names = warehouse.criticalLow.slice(0, 2).map(w => w.name).join('، ');
    actions.push({
      id: 'act-wh-low',
      severity: 'high',
      agentId: 'warehouse',
      title: `إعادة طلب ${warehouse.criticalLowCount} صنف في المستودع وصل للحد الأدنى`,
      detail: `الأصناف الحرجة: ${names}. يُنصح بإصدار أمر توريد أو مراجعة البدائل المتاحة.`,
      metric: `${warehouse.criticalLowCount} صنف`,
      targetView: 'warehouse',
      actionLabel: 'إدارة المستودع'
    });
  }

  if (audit.misclassifiedCount > 0) {
    const ids = audit.misclassifiedAssets.slice(0, 3).map(m => m.id).join('، ');
    actions.push({
      id: 'act-misclassified',
      severity: 'high',
      agentId: 'audit',
      title: `تصحيح تصنيف ${audit.misclassifiedCount} أصل مكتشف آلياً (${ids})`,
      detail: 'تصحيح فئة الأصل يضمن دقة حساب الإهلاك والتقارير المالية المرفوعة للمراجع الخارجي.',
      metric: `${audit.misclassifiedCount} شذوذ`,
      targetView: 'register',
      actionLabel: 'تصحيح التصنيف'
    });
  }

  if (newItems.additionsCount > 0) {
    actions.push({
      id: 'act-new-items',
      severity: 'opportunity',
      agentId: 'newItems',
      title: `رصد ${newItems.additionsCount} إضافة رأسمالية جديدة بقيمة ${formatCompactSAR(newItems.totalAdditionsValue)}`,
      detail: `تم توثيق ${newItems.recentCustodyCount} عُهْدَة ميدانية حديثة (2025+)؛ يُوصى بالتحقق من ترميز الباركود لها.`,
      metric: formatCompactSAR(newItems.totalAdditionsValue),
      targetView: 'register',
      actionLabel: 'استعراض الإضافات'
    });
  }

  if (warehouse.surplusCount > 0) {
    actions.push({
      id: 'act-wh-surplus',
      severity: 'opportunity',
      agentId: 'warehouse',
      title: `فرصة تدوير ${warehouse.surplusCount} أصناف فائضة في المستودع`,
      detail: 'كمياتها تتجاوز 4 أضعاف الحد الأدنى؛ إعادة توزيعها تخفّض مصاريف الشراء الجديد.',
      metric: `${warehouse.surplusCount} أصناف`,
      targetView: 'warehouse',
      actionLabel: 'مراجعة الفائض'
    });
  }

  if (audit.journalsSummary.balanced) {
    actions.push({
      id: 'act-journals-ok',
      severity: 'good',
      agentId: 'audit',
      title: `قيود اليومية متوازنة بنسبة 100% (${audit.journalsSummary.total} قيداً)`,
      detail: `إجمالي المدين يطابق الدائن (${formatCompactSAR(audit.journalsSummary.debit)}) دون أي فارق رقابي.`,
      metric: 'متوازن ✓',
      targetView: 'journal',
      actionLabel: 'عرض القيود'
    });
  } else {
    actions.push({
      id: 'act-journals-err',
      severity: 'critical',
      agentId: 'audit',
      title: 'تحقق عاجل: يوجد فرق بين المدين والدائن في قيود اليومية',
      detail: `المدين ${formatCompactSAR(audit.journalsSummary.debit)} مقابل الدائن ${formatCompactSAR(audit.journalsSummary.credit)}.`,
      metric: 'غير متوازن',
      targetView: 'journal',
      actionLabel: 'تدقيق القيود'
    });
  }

  const lifecyclePenalty = fixedAssets.length > 0 ? Math.min(20, (disposal.fullyDepCount / fixedAssets.length) * 60) : 0;
  const stockPenalty = warehouse.criticalLowCount * 3;
  const journalPenalty = audit.journalsSummary.balanced ? 0 : 25;
  const healthScore = Math.max(
    10,
    Math.min(100, Math.round(audit.dataQualityScore * 0.55 + 45 - lifecyclePenalty - stockPenalty - journalPenalty))
  );

  const topCust = audit.topCustodians[0];
  const topCustPhrase = topCust
    ? ` وأكثر موظف في العُهَد هو ${topCust.name.replace(/(?<![\u0621-\u065F])نوف(?![\u0621-\u065F])/g, 'نَوْف')} بعدد ${topCust.count} عُهْدَة.`
    : '';
  const voiceSummary = `أبشر، هذا موجز الوكلاء التحليليين الستة للسنة المالية ${yearStr}: رصد وكيل التصريف ${disposal.fullyDepCount} أصلاً مستهلكاً دفترياً بالكامل، منها ${disposal.auctionCandidatesCount} مؤهلاً للطرح بالمزاد بعائد تقديري ${formatCompactSAR(disposal.estimatedResaleTotal)}. ورصد وكيل الأصناف الجديدة ${newItems.additionsCount} إضافة رأسمالية بقيمة ${formatCompactSAR(newItems.totalAdditionsValue)}. كما اكتشف وكيل التدقيق ${audit.misclassifiedCount} أصول تحتاج تصحيح تصنيف ووصلت درجة صحة المنصة إلى ${healthScore} من مئة.${topCustPhrase}`;

  const advisor = {
    healthScore,
    actions,
    voiceSummary,
    generatedAt: new Date().toISOString()
  };

  return {
    catalog: AUTONOMOUS_AGENT_CATALOG,
    disposal,
    newItems,
    forecast,
    warehouse,
    audit,
    advisor,
    meta: {
      fiscalYear: yearStr,
      fixedAssetsCount: fixedAssets.length,
      custodyCount: custodyItems.length,
      summaryRowsExcluded: summaryRows.length,
      totalRecordsAnalyzed: safeAssets.length + safeWH.length + safeJournals.length + safeTransfers.length
    }
  };
}
