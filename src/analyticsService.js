import { supabase } from './supabaseClient.js';
import { AIService } from './aiService.js';
import { runAutonomousAgents } from './autonomousAgents.js';

export class AnalyticsService {
  constructor(apiKey, provider = "groq") {
    this.provider = provider;
    this.ai = new AIService(apiKey, provider);
  }

  // 1. Backend Calculations for Analytics
  async calculateAnalytics() {
    try {
      const { data: assets } = await supabase.from('assets').select('*');
      const { data: stock } = await supabase.from('warehouse_items').select('*');
      
      const totalCost = assets.reduce((s, a) => s + (Number(a.cost) || 0), 0);
      
      // Calculate missing data (Anomalies)
      const missingCustody = assets.filter(a => !a.custody).length;
      const missingLocation = assets.filter(a => !a.location).length;
      const dataQualityScore = Math.max(0, 100 - ((missingCustody + missingLocation) / (assets.length || 1) * 100));

      // Calculate Stock Movements
      const deadStock = stock.filter(s => (s.quantity > 0 && s.status === 'تالف') || s.quantity > (s.min_quantity * 5)).length;
      const fastMovingStock = stock.filter(s => s.quantity <= s.min_quantity && s.quantity > 0).length;
      const outOfStock = stock.filter(s => s.quantity === 0).length;

      // Depreciation & Value
      // Dummy calculation for Net Book Value (assuming straight line for 5 years if not specified)
      let totalAccumulatedDepreciation = 0;
      let totalNetBookValue = 0;
      
      const currentYear = new Date().getFullYear();
      assets.forEach(a => {
        if (!a.purchase_date || !a.cost) {
          totalNetBookValue += (Number(a.cost) || 0);
          return;
        }
        const pYear = new Date(a.purchase_date).getFullYear();
        const age = currentYear - pYear;
        const life = Number(a.useful_life) || 5;
        const cost = Number(a.cost);
        const salvage = Number(a.salvage_value) || 0;
        
        let yearlyDep = (cost - salvage) / life;
        let accDep = Math.min(yearlyDep * age, cost - salvage);
        if (age < 0) accDep = 0;
        
        totalAccumulatedDepreciation += accDep;
        totalNetBookValue += (cost - accDep);
      });

      return {
        totalAssetsCount: assets.length,
        totalCost,
        totalAccumulatedDepreciation,
        totalNetBookValue,
        missingCustody,
        missingLocation,
        dataQualityScore,
        stockCount: stock.length,
        deadStock,
        fastMovingStock,
        outOfStock
      };
    } catch (e) {
      console.error("Analytics Calculation Error:", e);
      return null;
    }
  }

  // 2. Predictive Models (Backend logic)
  async calculatePredictions() {
    try {
      const { data: stock } = await supabase.from('warehouse_items').select('sku, name, quantity, min_quantity');
      const { data: assets } = await supabase.from('assets').select('asset_no, name, purchase_date, useful_life, status');
      
      const currentYear = new Date().getFullYear();

      // Stock Runout Predictions (deterministic coverage ratio)
      const stockRunout = (stock || []).filter(s => s.quantity <= s.min_quantity * 1.5 && s.quantity > 0).map(s => {
        const minQ = Math.max(1, Number(s.min_quantity) || 1);
        const qty = Number(s.quantity) || 0;
        const estimatedDays = Math.max(1, Math.round((qty / minQ) * 14));
        return {
          item: s.name,
          risk: qty <= minQ ? 'حرج' : 'عالي',
          estimated_days_left: estimatedDays
        };
      });

      // Asset Replacement Priority
      const replacementPriority = (assets || []).filter(a => {
        if (!a.purchase_date) return false;
        const age = currentYear - new Date(a.purchase_date).getFullYear();
        return age >= (Number(a.useful_life) || 5);
      }).map(a => ({
        asset: a.name,
        asset_no: a.asset_no,
        priority: 'حرجة',
        reason: 'تجاوز العمر الافتراضي'
      }));

      // Maintenance Risk (deterministic selection by asset status/age)
      const maintenanceRisk = (assets || [])
        .filter(a => /صيانة|متوقف|تالف/.test(String(a.status || '')) || (a.purchase_date && currentYear - new Date(a.purchase_date).getFullYear() >= 4))
        .slice(0, 5)
        .map(a => ({
          asset: a.name,
          risk_level: /تالف|متوقف/.test(String(a.status || '')) ? 'عالي' : 'متوسط',
          recommendation: 'فحص وقائي خلال 30 يوم'
        }));

      return {
        stockRunout,
        replacementPriority,
        maintenanceRisk,
        estimatedBudgetNeeded: stockRunout.length * 15000 + replacementPriority.length * 20000
      };
    } catch (e) {
      console.error("Prediction Error:", e);
      return null;
    }
  }

  // 3. AI Executive Summary powered by the 6 real-time autonomous agents
  async generateAIExecutiveSummary(liveDataset = null) {
    if (liveDataset && Array.isArray(liveDataset.assets)) {
      const report = runAutonomousAgents(liveDataset);
      const { disposal, newItems, forecast, warehouse, audit, advisor } = report;

      const topDisposal = disposal.fullyDepreciated.slice(0, 6).map(a => `${a.id} ${a.name} (${Math.round(a.cost).toLocaleString()} ر.س — ${a.recommendation})`).join('؛ ');
      const topNew = newItems.capitalAdditions.slice(0, 6).map(a => `${a.id} ${a.name} (${Math.round(a.additionValue).toLocaleString()} ر.س)`).join('؛ ');
      const topAnomalies = audit.misclassifiedAssets.map(m => `${m.id} ${m.name} (مصنّف ${m.currentCategory} والأصح ${m.suggestedCategory})`).join('؛ ');

      const prompt = `
أنت مستشار مالي ومحلل بيانات خبير في جمعية تراؤف لرعاية الأيتام.
تم تزويدك بنتائج **الوكلاء التحليليين الستة التلقائيين** للسنة المالية ${report.meta.fiscalYear}.
اكتب "موجزاً تنفيذياً ذكياً" منظماً ومختصراً باللغة العربية الفصيحة الواضحة مع تشكيل مصطلحات العُهَد (عُهْدَة / عُهَد) عند ذكرها:
1. نظرة عامة على صحة المنصة (${advisor.healthScore}/100).
2. أبرز الأصول الهالكة المرشحة للبيع بالمزاد أو الاستبعاد.
3. أبرز الإضافات والأصناف الجديدة المرصودة تلقائياً.
4. التنبؤ المالي للسنة القادمة ${forecast.nextFiscalYear} وفجوة ميزانية الإحلال.
5. أهم 3 قرارات تنفيذية فورية للإدارة.

[مخرجات الوكلاء الحية]:
- وكيل التصريف والبيع: ${disposal.fullyDepCount} أصلاً مستهلكاً دفترياً بالكامل (تكلفة تاريخية ${disposal.totalFullyDepOrigCost.toLocaleString()} ر.س)، منها ${disposal.auctionCandidatesCount} مؤهلاً للطرح بالمزاد بعائد استردادي تقديري ${disposal.estimatedResaleTotal.toLocaleString()} ر.س، و${disposal.nearEndCount} قريباً من الهلاك. أمثلة: ${topDisposal || 'لا يوجد'}.
- وكيل الأصناف الجديدة: ${newItems.additionsCount} إضافة رأسمالية بقيمة ${newItems.totalAdditionsValue.toLocaleString()} ر.س و${newItems.recentCustodyCount} عُهْدَة حديثة (2025+). أبرز الإضافات: ${topNew || 'لا يوجد'}.
- وكيل التنبؤ المالي: التكلفة التاريخية ${forecast.totalCost.toLocaleString()} ر.س، القيمة الدفترية الحالية ${forecast.totalNBV.toLocaleString()} ر.س، الإهلاك السنوي المتوقع ${forecast.annualDepRunRate.toLocaleString()} ر.س، القيمة الدفترية المتوقعة بعد 12 شهراً ${forecast.projectedNBV12m.toLocaleString()} ر.س، ميزانية الإحلال المقدّرة ${forecast.estimatedReplacementBudget.toLocaleString()} ر.س، وصافي الفجوة التمويلية ${forecast.netFundingGap.toLocaleString()} ر.س.
- وكيل المستودع (RADAR): ${warehouse.totalItems} صنفاً (${warehouse.totalUnits} وحدة)، ${warehouse.criticalLowCount} عند حد إعادة الطلب، ${warehouse.surplusCount} فائض قابل للتدوير، ${warehouse.inAuditCount} قيد المراجعة.
- وكيل التدقيق والشذوذات: جودة البيانات ${audit.dataQualityScore}%، توازن القيود ${audit.journalsSummary.balanced ? 'متوازنة 100%' : 'غير متوازنة'} (${audit.journalsSummary.total} قيداً)، شذوذات التصنيف ${audit.misclassifiedCount}: ${topAnomalies || 'لا يوجد'}.
- أكثر موظف في العُهَد: ${audit.topCustodians[0] ? `${audit.topCustodians[0].name} (${audit.topCustodians[0].count} عُهْدَة)` : 'غير متوفر'}.

لا تستخدم Tool Calling، واعتمد فقط على هذه الأرقام الدقيقة. استخدم Markdown منظم.
`;

      const response = await this.ai.sendChat([{ role: 'user', content: prompt }], false);
      return {
        report: response.content,
        autonomousReport: report,
        rawAnalytics: {
          totalAssetsCount: audit.fixedAssetsCount,
          totalCost: forecast.totalCost,
          totalAccumulatedDepreciation: forecast.totalAccDep,
          totalNetBookValue: forecast.totalNBV,
          missingCustody: audit.missingCustodyCount,
          missingLocation: audit.missingLocationCount,
          dataQualityScore: audit.dataQualityScore,
          stockCount: warehouse.totalItems,
          deadStock: disposal.damagedCount,
          fastMovingStock: warehouse.criticalLowCount,
          outOfStock: warehouse.criticalLow.filter(w => w.qty === 0).length
        },
        rawPredictions: {
          stockRunout: warehouse.criticalLow,
          replacementPriority: disposal.fullyDepreciated,
          maintenanceRisk: disposal.nearEndOfLife,
          estimatedBudgetNeeded: forecast.estimatedReplacementBudget
        }
      };
    }

    const analytics = await this.calculateAnalytics();
    const predictions = await this.calculatePredictions();

    if (!analytics || !predictions) throw new Error("فشل في حساب البيانات الأساسية");

    const prompt = `
أنت مستشار مالي ومحلل بيانات خبير. تم إمدادك بالبيانات الحية المجمعة التالية من نظام إدارة الأصول والمستودعات.
المطلوب منك كتابة "ملخص تنفيذي ذكي" باللغة العربية بناءً على هذه الأرقام فقط.
يجب أن يحتوي الملخص على:
1. نظرة عامة على صحة الأصول والمخزون.
2. التنبؤات الاستباقية (مع ذكر أن هذه التوقعات تعتمد على الخوارزميات وليست حقائق مطلقة).
3. توصيات فورية للإدارة.

[بيانات التحليلات]:
- إجمالي عدد الأصول: ${analytics.totalAssetsCount}
- التكلفة التاريخية الإجمالية: ${analytics.totalCost} ريال
- مجمع الإهلاك التقديري: ${analytics.totalAccumulatedDepreciation} ريال
- القيمة الدفترية الصافية: ${analytics.totalNetBookValue} ريال
- درجة جودة البيانات: ${analytics.dataQualityScore.toFixed(2)}%
- الأصول بلا عهدة: ${analytics.missingCustody}
- الأصناف سريعة الحركة: ${analytics.fastMovingStock}
- الأصناف النافدة تماماً: ${analytics.outOfStock}
- المخزون الراكد/التالف: ${analytics.deadStock}

[بيانات التنبؤات والمخاطر]:
- أصناف مهددة بالنفاد قريباً: ${predictions.stockRunout.map(s => s.item).join('، ')}
- أصول ذات أولوية استبدال حرجة: ${predictions.replacementPriority.map(s => s.asset).join('، ')}
- الميزانية التقديرية المطلوبة للربع القادم: ${predictions.estimatedBudgetNeeded} ريال

لا تستخدم الـ Tool Calling هنا، فقط أجب بالملخص النصي المنظم بأسلوب احترافي وجذاب (استخدم Markdown).
`;

    // Disable tools for summary generation
    const response = await this.ai.sendChat([{ role: 'user', content: prompt }], false);
    return {
      report: response.content,
      rawAnalytics: analytics,
      rawPredictions: predictions
    };
  }
}
