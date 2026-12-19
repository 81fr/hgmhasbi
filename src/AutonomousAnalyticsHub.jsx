import React, { useMemo, useState } from 'react';
import {
  Sparkles, Volume2, Pause, Printer, RefreshCw, Brain, Search,
  AlertTriangle, ArrowLeft, ShieldCheck, TrendingUp,
  Package, Tag, PlusCircle, Target
} from 'lucide-react';
import { runAutonomousAgents, AUTONOMOUS_AGENT_CATALOG } from './autonomousAgents.js';
import { AnalyticsService } from './analyticsService.js';
import { AIService } from './aiService.js';
import { stopAllSpeech } from './voiceLibrary.js';

const fmtSAR = (v) => `${Math.round(Number(v) || 0).toLocaleString('en-US')} ر.س`;
const fmtCompact = (v) => {
  const x = Number(v) || 0;
  if (Math.abs(x) >= 1e6) return `${(x / 1e6).toFixed(2)} مليون ر.س`;
  if (Math.abs(x) >= 1e3) return `${Math.round(x).toLocaleString('en-US')} ر.س`;
  return `${Math.round(x)} ر.س`;
};

const SEVERITY_STYLE = {
  critical: { bg: 'rgba(239, 68, 68, 0.12)', border: '#ef4444', label: 'حرج', color: '#ef4444' },
  high: { bg: 'rgba(245, 158, 11, 0.12)', border: '#f59e0b', label: 'عالي', color: '#f59e0b' },
  opportunity: { bg: 'rgba(14, 165, 233, 0.12)', border: '#0ea5e9', label: 'فرصة', color: '#0ea5e9' },
  good: { bg: 'rgba(16, 185, 129, 0.12)', border: '#10b981', label: 'ممتاز', color: '#10b981' }
};

export default function AutonomousAnalyticsHub({
  assets = [],
  warehouseItems = [],
  journals = [],
  transfers = [],
  employees = [],
  fiscalYear = '2025',
  onNavigate,
  showToast,
  aiApiKey = '',
  aiProvider = 'groq'
}) {
  const [activeAgent, setActiveAgent] = useState('disposal');
  const [disposalFilter, setDisposalFilter] = useState('all');
  const [disposalSearch, setDisposalSearch] = useState('');
  const [newItemsTab, setNewItemsTab] = useState('additions');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [llmReport, setLlmReport] = useState('');

  // يعمل تلقائياً ولحظياً عند فتح الصفحة أو أي تغيير في البيانات دون أي تدخل يدوي
  const report = useMemo(() => {
    return runAutonomousAgents({
      assets,
      warehouseItems,
      journals,
      transfers,
      employees,
      fiscalYear
    });
  }, [assets, warehouseItems, journals, transfers, employees, fiscalYear]);

  const { disposal, newItems, forecast, warehouse, audit, advisor, meta } = report;

  const agentKPI = (id) => {
    switch (id) {
      case 'disposal':
        return { value: `${disposal.fullyDepCount} أصل`, sub: `عائد بيع تقديري ${fmtCompact(disposal.estimatedResaleTotal)}` };
      case 'newItems':
        return { value: `${newItems.additionsCount} إضافة`, sub: `بقيمة ${fmtCompact(newItems.totalAdditionsValue)}` };
      case 'forecast':
        return { value: fmtCompact(forecast.annualDepRunRate), sub: `إهلاك سنوي • فجوة ${fmtCompact(forecast.netFundingGap)}` };
      case 'warehouse':
        return { value: `${warehouse.criticalLowCount} حرج`, sub: `${warehouse.surplusCount} فائض • ${warehouse.inAuditCount} قيد المراجعة` };
      case 'audit':
        return { value: `${audit.misclassifiedCount} شذوذ`, sub: `جودة ${audit.dataQualityScore}% • ${audit.journalsSummary.balanced ? 'قيود متوازنة' : 'فارق قيود'}` };
      case 'advisor':
        return { value: `${advisor.healthScore} / 100`, sub: `${advisor.actions.length} توصيات فورية مرتبة` };
      default:
        return { value: '—', sub: '' };
    }
  };

  const filteredDisposalItems = useMemo(() => {
    const q = disposalSearch.trim().toLowerCase();
    return disposal.items.filter(it => {
      if (disposalFilter === 'auction' && it.recommendation !== 'طرح للبيع / مزاد') return false;
      if (disposalFilter === 'nearEnd' && it.bucket !== 'nearEnd') return false;
      if (disposalFilter === 'writeoff' && it.recommendation !== 'استبعاد / تقييم دفتري') return false;
      if (q) {
        const hay = `${it.id} ${it.name} ${it.category} ${it.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [disposal.items, disposalFilter, disposalSearch]);

  const handleToggleBriefingVoice = async () => {
    if (isSpeaking) {
      stopAllSpeech();
      setIsSpeaking(false);
      return;
    }
    setIsSpeaking(true);
    try {
      const ai = new AIService(aiApiKey || null, aiProvider || 'groq');
      const res = ai.speak(advisor.voiceSummary, { exactText: true });
      await res.done;
    } catch {
      if (showToast) showToast('⚠️ تعذر تشغيل الموجز الصوتي حالياً.');
    } finally {
      setIsSpeaking(false);
    }
  };

  const handleGenerateDeepLLMReport = async () => {
    setIsGenerating(true);
    if (showToast) showToast('جاري توليد التقرير التنفيذي الموسّع من مخرجات الوكلاء الستة...');
    try {
      const analytics = new AnalyticsService(aiApiKey || localStorage.getItem('aiApiKey') || '', aiProvider || localStorage.getItem('aiProvider') || 'groq');
      const result = await analytics.generateAIExecutiveSummary({
        assets, warehouseItems, journals, transfers, employees, fiscalYear
      });
      setLlmReport(result.report || '');
      if (showToast) showToast('✅ تم توليد التقرير التنفيذي بنجاح!');
    } catch (err) {
      if (showToast) showToast('⚠️ تعذر توليد التقرير النصي: ' + (err?.message || 'تحقق من الاتصال'));
    } finally {
      setIsGenerating(false);
    }
  };

  const scoreColor = advisor.healthScore >= 80 ? '#10b981' : advisor.healthScore >= 60 ? '#f59e0b' : '#ef4444';

  return (
    <div className="view-anim" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Hero Header */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, rgba(13, 148, 136, 0.14), rgba(16, 185, 129, 0.08))',
          border: '1px solid rgba(13, 148, 136, 0.35)',
          padding: '1.4rem 1.5rem'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ flex: '1 1 320px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
              <span
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                  background: 'rgba(16, 185, 129, 0.16)', color: '#10b981',
                  padding: '0.2rem 0.65rem', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800
                }}
              >
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' }} />
                6 وكلاء تحليل وتنبؤ يعملون لحظياً وتلقائياً
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                السنة المالية {meta.fiscalYear} • {meta.totalRecordsAnalyzed.toLocaleString('en-US')} سجل مُحلّل تلقائياً
              </span>
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
              <Sparkles size={22} color="var(--brand-teal)" />
              مركز الوكلاء التحليليين التلقائيين والتنبؤات اللحظية
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>
              تعمل هذه الوكلاء باستمرار دون حاجة لأي أمر أو طلب يدوي؛ وتكشف فورياً الأصول الهالكة المقترحة للبيع أو الاستبعاد،
              الأصناف والإضافات الجديدة، تنبؤات الإهلاك والميزانية، تنبيهات المستودع (RADAR)، وشذوذات التدقيق.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div
              style={{
                textAlign: 'center', padding: '0.6rem 1rem', borderRadius: '14px',
                background: 'var(--card-bg)', border: `2px solid ${scoreColor}`, minWidth: '108px'
              }}
            >
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>صحة المحفظة</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: scoreColor }}>{advisor.healthScore}<span style={{ fontSize: '0.8rem' }}>/100</span></div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleToggleBriefingVoice}
                  style={{ fontSize: '0.8rem', padding: '0.5rem 0.9rem', background: 'linear-gradient(135deg, var(--brand-teal), #10b981)', border: 'none' }}
                >
                  {isSpeaking ? <><Pause size={15} /> إيقاف الموجز</> : <><Volume2 size={15} /> استمع لموجز الوكلاء</>}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => window.print()}
                  style={{ fontSize: '0.8rem', padding: '0.5rem 0.85rem', border: '1px solid var(--border)' }}
                >
                  <Printer size={15} /> طباعة
                </button>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={isGenerating}
                onClick={handleGenerateDeepLLMReport}
                style={{ fontSize: '0.78rem', padding: '0.42rem 0.85rem', border: '1px solid rgba(139, 92, 246, 0.45)', color: '#8b5cf6', fontWeight: 700 }}
              >
                {isGenerating ? <><RefreshCw size={14} className="spin" /> جاري التحليل العميق...</> : <><Brain size={14} /> توليد سرد تنفيذي بالذكاء الاصطناعي (اختياري)</>}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Optional LLM Executive Narrative */}
      {llmReport && (
        <div className="card" style={{ border: '1px solid rgba(139, 92, 246, 0.45)', background: 'rgba(139, 92, 246, 0.05)' }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#8b5cf6', marginBottom: '0.75rem', fontSize: '1.02rem' }}>
            <Brain size={18} /> التقرير التنفيذي الموسّع (مولّد من مخرجات الوكلاء الستة)
          </h3>
          <div style={{ lineHeight: 1.85, fontSize: '0.9rem', whiteSpace: 'pre-wrap', color: 'var(--text)' }}>{llmReport}</div>
        </div>
      )}

      {/* 6 Autonomous Agent Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
        {AUTONOMOUS_AGENT_CATALOG.map(agent => {
          const kpi = agentKPI(agent.id);
          const isActive = activeAgent === agent.id;
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => setActiveAgent(agent.id)}
              data-testid={`agent-card-${agent.id}`}
              style={{
                textAlign: 'right',
                cursor: 'pointer',
                padding: '1rem',
                borderRadius: '14px',
                background: isActive ? 'var(--card-bg)' : 'var(--thead-bg)',
                border: isActive ? `2px solid ${agent.accent}` : '1px solid var(--border)',
                boxShadow: isActive ? `0 8px 20px -6px ${agent.accent}40` : 'none',
                transition: 'all 0.2s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                color: 'var(--text)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '1.35rem' }}>{agent.icon}</span>
                <span style={{ fontSize: '0.66rem', fontWeight: 800, color: agent.accent, background: `${agent.accent}1a`, padding: '2px 8px', borderRadius: '999px' }}>
                  ● نشط لحظياً
                </span>
              </div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, lineHeight: 1.35 }}>{agent.shortName}</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 900, color: agent.accent }}>{kpi.value}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Active Agent Deep Dive */}
      <div className="card" style={{ padding: '1.25rem' }}>
        {(() => {
          const cur = AUTONOMOUS_AGENT_CATALOG.find(a => a.id === activeAgent) || AUTONOMOUS_AGENT_CATALOG[0];
          return (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--border)' }}>
              <div>
                <h3 style={{ fontSize: '1.12rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                  <span>{cur.icon}</span> {cur.name}
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.3rem', marginBottom: 0 }}>{cur.role}</p>
              </div>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.28rem 0.7rem', borderRadius: '999px', background: `${cur.accent}1a`, color: cur.accent, border: `1px solid ${cur.accent}44` }}>
                {cur.autoMode}
              </span>
            </div>
          );
        })()}

        {/* 1) Disposal & End-of-Life Agent */}
        {activeAgent === 'disposal' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="summary-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <div className="stat-card" style={{ borderTop: '3px solid #ef4444' }}>
                <div className="val-sub">مستهلك دفترياً بالكامل (هالك)</div>
                <div className="val-big" style={{ color: '#ef4444' }}>{disposal.fullyDepCount} <span style={{ fontSize: '0.85rem' }}>أصل</span></div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>تكلفة تاريخية {fmtCompact(disposal.totalFullyDepOrigCost)}</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #f97316' }}>
                <div className="val-sub">مرشح للطرح بالمزاد / البيع</div>
                <div className="val-big" style={{ color: '#f97316' }}>{disposal.auctionCandidatesCount} <span style={{ fontSize: '0.85rem' }}>أصل</span></div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>مركبات وتقنية ومعدات قابلة للبيع</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #10b981' }}>
                <div className="val-sub">العائد الاستردادي التقديري</div>
                <div className="val-big" style={{ color: '#10b981' }}>{fmtCompact(disposal.estimatedResaleTotal)}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>تقدير محافظ لدعم ميزانية الإحلال</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #f59e0b' }}>
                <div className="val-sub">قريب من الهلاك (80%–99%)</div>
                <div className="val-big" style={{ color: '#f59e0b' }}>{disposal.nearEndCount} <span style={{ fontSize: '0.85rem' }}>أصل</span></div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>يوصى بتخطيط إحلال استباقي</div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                {[
                  { key: 'all', label: `الكل (${disposal.items.length})` },
                  { key: 'auction', label: `طرح للبيع / مزاد (${disposal.auctionCandidatesCount})` },
                  { key: 'nearEnd', label: `إحلال استباقي (${disposal.nearEndCount})` },
                  { key: 'writeoff', label: `استبعاد / تقييم دفتري (${disposal.fullyDepCount - disposal.auctionCandidatesCount})` }
                ].map(f => (
                  <button
                    key={f.key}
                    type="button"
                    className={disposalFilter === f.key ? 'btn btn-primary' : 'btn btn-ghost'}
                    onClick={() => setDisposalFilter(f.key)}
                    style={{ fontSize: '0.76rem', padding: '0.35rem 0.75rem', border: disposalFilter === f.key ? 'none' : '1px solid var(--border)' }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div style={{ position: 'relative', minWidth: '220px' }}>
                <Search size={14} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={disposalSearch}
                  onChange={e => setDisposalSearch(e.target.value)}
                  placeholder="بحث باسم الأصل أو رقمه..."
                  style={{ width: '100%', padding: '0.42rem 2rem 0.42rem 0.7rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--thead-bg)', color: 'var(--text)', fontSize: '0.8rem' }}
                />
              </div>
            </div>

            <div className="table-wrap" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.81rem', minWidth: '720px' }}>
                <thead>
                  <tr style={{ background: 'var(--thead-bg)', textAlign: 'right' }}>
                    <th style={{ padding: '0.65rem' }}>رقم الأصل</th>
                    <th style={{ padding: '0.65rem' }}>اسم الأصل</th>
                    <th style={{ padding: '0.65rem' }}>الفئة</th>
                    <th style={{ padding: '0.65rem' }}>التكلفة التاريخية</th>
                    <th style={{ padding: '0.65rem' }}>نسبة الإهلاك</th>
                    <th style={{ padding: '0.65rem' }}>الدفترية (NBV)</th>
                    <th style={{ padding: '0.65rem' }}>عائد بيع تقديري</th>
                    <th style={{ padding: '0.65rem' }}>توصية الوكيل</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDisposalItems.slice(0, 25).map(it => {
                    const isAuction = it.recommendation === 'طرح للبيع / مزاد';
                    const isNear = it.bucket === 'nearEnd';
                    const badgeColor = isAuction ? '#ef4444' : isNear ? '#f59e0b' : '#64748b';
                    return (
                      <tr key={`${it.bucket}-${it.id}`} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.6rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{it.id}</td>
                        <td style={{ padding: '0.6rem', fontWeight: 600 }}>{it.name}</td>
                        <td style={{ padding: '0.6rem', color: 'var(--text-muted)' }}>{it.category}</td>
                        <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{fmtSAR(it.cost)}</td>
                        <td style={{ padding: '0.6rem', fontWeight: 800, color: it.depPct >= 99 ? '#ef4444' : '#f59e0b' }}>{it.depPct}%</td>
                        <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{fmtSAR(it.nbv)}</td>
                        <td style={{ padding: '0.6rem', fontWeight: 700, color: it.estimatedResale > 0 ? '#10b981' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                          {it.estimatedResale > 0 ? fmtSAR(it.estimatedResale) : '—'}
                        </td>
                        <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800, background: `${badgeColor}1a`, color: badgeColor }}>
                            <Tag size={11} /> {it.recommendation}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredDisposalItems.length === 0 && (
                    <tr><td colSpan={8} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>لا توجد نتائج مطابقة للبحث.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {filteredDisposalItems.length > 25 && (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                يُعرض أعلى 25 أصلاً من أصل {filteredDisposalItems.length} (مرتبة حسب الأولوية والتكلفة).
              </div>
            )}
          </div>
        )}

        {/* 2) New Items & Additions Agent */}
        {activeAgent === 'newItems' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="summary-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <div className="stat-card" style={{ borderTop: '3px solid #0ea5e9' }}>
                <div className="val-sub">إضافات رأسمالية جديدة</div>
                <div className="val-big" style={{ color: '#0ea5e9' }}>{newItems.additionsCount} <span style={{ fontSize: '0.85rem' }}>أصل</span></div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>أصول سُجلت لها إضافات مالية</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #10b981' }}>
                <div className="val-sub">إجمالي قيمة الإضافات</div>
                <div className="val-big" style={{ color: '#10b981' }}>{fmtCompact(newItems.totalAdditionsValue)}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>موزعة على {newItems.byCategory.length} فئات</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #8b5cf6' }}>
                <div className="val-sub">عُهَد ميدانية حديثة (2025م+)</div>
                <div className="val-big" style={{ color: '#8b5cf6' }}>{newItems.recentCustodyCount.toLocaleString('en-US')}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>مرتبطة بالسنة المالية {meta.fiscalYear}م وما بعدها</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #f59e0b' }}>
                <div className="val-sub">أصناف المستودع النشطة</div>
                <div className="val-big" style={{ color: '#f59e0b' }}>{newItems.warehouseActiveCount}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>مربوطة بدورة RADAR</div>
              </div>
            </div>

            {newItems.byCategory.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.85rem', borderRadius: '12px', background: 'var(--thead-bg)' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, marginBottom: '0.15rem' }}>توزيع قيمة الإضافات الجديدة حسب الفئة</div>
                {newItems.byCategory.map(c => {
                  const pct = newItems.totalAdditionsValue > 0 ? Math.round((c.value / newItems.totalAdditionsValue) * 100) : 0;
                  return (
                    <div key={c.category} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 125px', alignItems: 'center', gap: '0.6rem', fontSize: '0.78rem' }}>
                      <span style={{ fontWeight: 700 }}>{c.category} ({c.count})</span>
                      <div style={{ height: '8px', borderRadius: '999px', background: 'var(--border)', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(3, pct)}%`, height: '100%', background: 'linear-gradient(90deg, #0ea5e9, #10b981)' }} />
                      </div>
                      <span style={{ textAlign: 'left', fontWeight: 700, whiteSpace: 'nowrap' }}>{fmtCompact(c.value)} ({pct}%)</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              {[
                { key: 'additions', label: `الإضافات الرأسمالية الجديدة (${newItems.capitalAdditions.length})` },
                { key: 'custody', label: `أحدث العُهَد الميدانية (${newItems.recentCustodyItems.length})` },
                { key: 'warehouse', label: `أصناف المستودع (${newItems.recentWarehouseItems.length})` }
              ].map(t => (
                <button
                  key={t.key}
                  type="button"
                  className={newItemsTab === t.key ? 'btn btn-primary' : 'btn btn-ghost'}
                  onClick={() => setNewItemsTab(t.key)}
                  style={{ fontSize: '0.77rem', padding: '0.35rem 0.8rem', border: newItemsTab === t.key ? 'none' : '1px solid var(--border)' }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="table-wrap" style={{ overflowX: 'auto' }}>
              {newItemsTab === 'additions' && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.81rem', minWidth: '640px' }}>
                  <thead>
                    <tr style={{ background: 'var(--thead-bg)', textAlign: 'right' }}>
                      <th style={{ padding: '0.6rem' }}>رقم الأصل</th>
                      <th style={{ padding: '0.6rem' }}>الأصل / الصنف المضاف</th>
                      <th style={{ padding: '0.6rem' }}>الفئة</th>
                      <th style={{ padding: '0.6rem' }}>التاريخ</th>
                      <th style={{ padding: '0.6rem' }}>قيمة الإضافة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {newItems.capitalAdditions.slice(0, 20).map(a => (
                      <tr key={a.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.58rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{a.id}</td>
                        <td style={{ padding: '0.58rem', fontWeight: 600 }}>{a.name}</td>
                        <td style={{ padding: '0.58rem', color: 'var(--text-muted)' }}>{a.category}</td>
                        <td style={{ padding: '0.58rem', whiteSpace: 'nowrap' }}>{a.date}</td>
                        <td style={{ padding: '0.58rem', fontWeight: 800, color: '#0ea5e9', whiteSpace: 'nowrap' }}>
                          <PlusCircle size={12} style={{ verticalAlign: 'middle', marginLeft: '4px' }} />{fmtSAR(a.additionValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {newItemsTab === 'custody' && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.81rem', minWidth: '640px' }}>
                  <thead>
                    <tr style={{ background: 'var(--thead-bg)', textAlign: 'right' }}>
                      <th style={{ padding: '0.6rem' }}>الرمز</th>
                      <th style={{ padding: '0.6rem' }}>اسم العُهْدَة</th>
                      <th style={{ padding: '0.6rem' }}>الموظف</th>
                      <th style={{ padding: '0.6rem' }}>التاريخ</th>
                      <th style={{ padding: '0.6rem' }}>القيمة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {newItems.recentCustodyItems.map(c => (
                      <tr key={c.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.58rem', fontWeight: 700 }}>{c.id}</td>
                        <td style={{ padding: '0.58rem', fontWeight: 600 }}>{c.name}</td>
                        <td style={{ padding: '0.58rem' }}>{c.custody}</td>
                        <td style={{ padding: '0.58rem', whiteSpace: 'nowrap' }}>{c.date}</td>
                        <td style={{ padding: '0.58rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{fmtSAR(c.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {newItemsTab === 'warehouse' && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.81rem', minWidth: '640px' }}>
                  <thead>
                    <tr style={{ background: 'var(--thead-bg)', textAlign: 'right' }}>
                      <th style={{ padding: '0.6rem' }}>SKU</th>
                      <th style={{ padding: '0.6rem' }}>الصنف</th>
                      <th style={{ padding: '0.6rem' }}>الكمية / الأدنى</th>
                      <th style={{ padding: '0.6rem' }}>مرحلة RADAR</th>
                      <th style={{ padding: '0.6rem' }}>آخر جرد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {newItems.recentWarehouseItems.map(w => (
                      <tr key={w.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.58rem', fontWeight: 700 }}>{w.sku}</td>
                        <td style={{ padding: '0.58rem', fontWeight: 600 }}>{w.name}</td>
                        <td style={{ padding: '0.58rem' }}>{w.qty} / {w.minQty}</td>
                        <td style={{ padding: '0.58rem' }}>{w.stage}</td>
                        <td style={{ padding: '0.58rem', whiteSpace: 'nowrap' }}>{w.lastAudit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* 3) Financial Forecast Agent */}
        {activeAgent === 'forecast' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="summary-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <div className="stat-card" style={{ borderTop: '3px solid #8b5cf6' }}>
                <div className="val-sub">معدل الإهلاك السنوي المتوقع</div>
                <div className="val-big" style={{ color: '#8b5cf6' }}>{fmtCompact(forecast.annualDepRunRate)}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>نسبة التآكل التراكمي {forecast.depCoveragePct}%</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #0ea5e9' }}>
                <div className="val-sub">القيمة الدفترية بعد 12 شهراً</div>
                <div className="val-big" style={{ color: '#0ea5e9' }}>{fmtCompact(forecast.projectedNBV12m)}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>من أصل {fmtCompact(forecast.totalNBV)} حالياً</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #14b8a6' }}>
                <div className="val-sub">القيمة الدفترية بعد 24 شهراً</div>
                <div className="val-big" style={{ color: '#14b8a6' }}>{fmtCompact(forecast.projectedNBV24m)}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>تشمل أراضي ثابتة {fmtCompact(forecast.landValue)}</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #ef4444' }}>
                <div className="val-sub">صافي فجوة ميزانية الإحلال ({forecast.nextFiscalYear})</div>
                <div className="val-big" style={{ color: '#ef4444' }}>{fmtCompact(forecast.netFundingGap)}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>الميزانية {fmtCompact(forecast.estimatedReplacementBudget)} − عائد بيع {fmtCompact(disposal.estimatedResaleTotal)}</div>
              </div>
            </div>

            <div style={{ padding: '1rem', borderRadius: '12px', background: 'var(--thead-bg)', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <TrendingUp size={16} color="#8b5cf6" /> مسار القيمة الدفترية المتوقع (NBV Trajectory)
              </div>
              {[
                { label: `الآن (${forecast.fiscalYear})`, value: forecast.totalNBV, color: '#10b981' },
                { label: `بعد 12 شهراً (${forecast.nextFiscalYear})`, value: forecast.projectedNBV12m, color: '#0ea5e9' },
                { label: `بعد 24 شهراً`, value: forecast.projectedNBV24m, color: '#8b5cf6' }
              ].map(bar => {
                const max = Math.max(forecast.totalNBV, 1);
                return (
                  <div key={bar.label} style={{ display: 'grid', gridTemplateColumns: '150px 1fr 125px', alignItems: 'center', gap: '0.65rem', fontSize: '0.8rem' }}>
                    <span style={{ fontWeight: 700 }}>{bar.label}</span>
                    <div style={{ height: '12px', borderRadius: '999px', background: 'var(--border)', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(4, Math.round((bar.value / max) * 100))}%`, height: '100%', background: bar.color }} />
                    </div>
                    <span style={{ textAlign: 'left', fontWeight: 800, whiteSpace: 'nowrap' }}>{fmtCompact(bar.value)}</span>
                  </div>
                );
              })}
            </div>

            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, marginBottom: '0.5rem' }}>
                أصول ستصل للهلاك الكامل خلال الـ 24 شهراً القادمة ({forecast.soonToFinishCount} أصل)
              </div>
              <div className="table-wrap" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', minWidth: '620px' }}>
                  <thead>
                    <tr style={{ background: 'var(--thead-bg)', textAlign: 'right' }}>
                      <th style={{ padding: '0.6rem' }}>الرقم</th>
                      <th style={{ padding: '0.6rem' }}>الأصل</th>
                      <th style={{ padding: '0.6rem' }}>الفئة</th>
                      <th style={{ padding: '0.6rem' }}>الدفترية المتبقية</th>
                      <th style={{ padding: '0.6rem' }}>الإهلاك السنوي</th>
                      <th style={{ padding: '0.6rem' }}>المدة المتبقية</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecast.soonToFinishDep.slice(0, 12).map(a => (
                      <tr key={a.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.55rem', fontWeight: 700 }}>{a.id}</td>
                        <td style={{ padding: '0.55rem', fontWeight: 600 }}>{a.name}</td>
                        <td style={{ padding: '0.55rem', color: 'var(--text-muted)' }}>{a.category}</td>
                        <td style={{ padding: '0.55rem' }}>{fmtSAR(a.nbv)}</td>
                        <td style={{ padding: '0.55rem' }}>{fmtSAR(a.annualDep)}</td>
                        <td style={{ padding: '0.55rem', fontWeight: 800, color: a.monthsLeft <= 12 ? '#ef4444' : '#f59e0b' }}>
                          {a.monthsLeft} شهر
                        </td>
                      </tr>
                    ))}
                    {forecast.soonToFinishDep.length === 0 && (
                      <tr><td colSpan={6} style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)' }}>لا توجد أصول ستصل للهلاك الكامل خلال 24 شهراً بناءً على العمر الافتراضي المسجّل.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 4) Warehouse RADAR Agent */}
        {activeAgent === 'warehouse' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="summary-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
              <div className="stat-card" style={{ borderTop: '3px solid #ef4444' }}>
                <div className="val-sub">حد إعادة الطلب / نافد</div>
                <div className="val-big" style={{ color: '#ef4444' }}>{warehouse.criticalLowCount}</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #f59e0b' }}>
                <div className="val-sub">إنذار مبكر (≤ 150%)</div>
                <div className="val-big" style={{ color: '#f59e0b' }}>{warehouse.earlyWarningCount}</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #0ea5e9' }}>
                <div className="val-sub">فائض قابل للتدوير</div>
                <div className="val-big" style={{ color: '#0ea5e9' }}>{warehouse.surplusCount}</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #8b5cf6' }}>
                <div className="val-sub">قيد المراجعة (Audit)</div>
                <div className="val-big" style={{ color: '#8b5cf6' }}>{warehouse.inAuditCount}</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', padding: '0.75rem', borderRadius: '12px', background: 'var(--thead-bg)' }}>
              {Object.entries(warehouse.byStage).map(([stage, count]) => (
                <span key={stage} style={{ padding: '0.3rem 0.75rem', borderRadius: '999px', background: 'var(--card-bg)', border: '1px solid var(--border)', fontSize: '0.78rem', fontWeight: 700 }}>
                  <Package size={12} style={{ verticalAlign: 'middle', marginLeft: '4px', color: 'var(--brand-teal)' }} />
                  {stage}: <strong>{count}</strong>
                </span>
              ))}
            </div>

            <div className="table-wrap" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', minWidth: '640px' }}>
                <thead>
                  <tr style={{ background: 'var(--thead-bg)', textAlign: 'right' }}>
                    <th style={{ padding: '0.6rem' }}>SKU</th>
                    <th style={{ padding: '0.6rem' }}>الصنف</th>
                    <th style={{ padding: '0.6rem' }}>الكمية / الأدنى</th>
                    <th style={{ padding: '0.6rem' }}>الحالة</th>
                    <th style={{ padding: '0.6rem' }}>كمية مقترحة</th>
                    <th style={{ padding: '0.6rem' }}>الإجراء الموصى به</th>
                  </tr>
                </thead>
                <tbody>
                  {[...warehouse.criticalLow, ...warehouse.earlyWarning, ...warehouse.surplusItems].map(w => {
                    const color = w.coverageStatus.includes('فائض') ? '#0ea5e9' : w.coverageStatus.includes('إنذار') ? '#f59e0b' : '#ef4444';
                    return (
                      <tr key={`${w.coverageStatus}-${w.id}`} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.55rem', fontWeight: 700 }}>{w.sku}</td>
                        <td style={{ padding: '0.55rem', fontWeight: 600 }}>{w.name}</td>
                        <td style={{ padding: '0.55rem' }}>{w.qty} / {w.minQty}</td>
                        <td style={{ padding: '0.55rem' }}>
                          <span style={{ padding: '0.18rem 0.55rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800, background: `${color}1a`, color }}>
                            {w.coverageStatus}
                          </span>
                        </td>
                        <td style={{ padding: '0.55rem', fontWeight: 700 }}>{w.suggestedReorderQty > 0 ? `+${w.suggestedReorderQty}` : '—'}</td>
                        <td style={{ padding: '0.55rem' }}>{w.action}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 5) Audit & Anomaly Agent */}
        {activeAgent === 'audit' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="summary-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))' }}>
              <div className="stat-card" style={{ borderTop: '3px solid #f59e0b' }}>
                <div className="val-sub">شذوذات تصنيف الأصول</div>
                <div className="val-big" style={{ color: '#f59e0b' }}>{audit.misclassifiedCount}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>مكتشفة آلياً بالاسم مقابل الفئة</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #0d9488' }}>
                <div className="val-sub">جودة البيانات</div>
                <div className="val-big" style={{ color: '#0d9488' }}>{audit.dataQualityScore}%</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>استُبعد {audit.summaryRowsDetected} صف إجمالي مكرر</div>
              </div>
              <div className="stat-card" style={{ borderTop: `3px solid ${audit.journalsSummary.balanced ? '#10b981' : '#ef4444'}` }}>
                <div className="val-sub">توازن قيود اليومية</div>
                <div className="val-big" style={{ color: audit.journalsSummary.balanced ? '#10b981' : '#ef4444' }}>
                  {audit.journalsSummary.balanced ? '100%' : 'فرق!'}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{audit.journalsSummary.total} قيداً ({audit.journalsSummary.posted} مرحّل)</div>
              </div>
              <div className="stat-card" style={{ borderTop: '3px solid #8b5cf6' }}>
                <div className="val-sub">إجمالي سجلات العُهَد</div>
                <div className="val-big" style={{ color: '#8b5cf6' }}>{audit.custodyTotalCount.toLocaleString('en-US')}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>موزعة على {audit.employeesCount} موظفاً وموظفة</div>
              </div>
            </div>

            {audit.misclassifiedAssets.length > 0 && (
              <div style={{ padding: '0.9rem', borderRadius: '12px', border: '1px solid rgba(245, 158, 11, 0.45)', background: 'rgba(245, 158, 11, 0.06)' }}>
                <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#f59e0b', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <AlertTriangle size={16} /> شذوذات تصنيف مكتشفة تلقائياً (تؤثر على دقة الإهلاك)
                </div>
                <div className="table-wrap" style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', minWidth: '580px' }}>
                    <thead>
                      <tr style={{ textAlign: 'right', borderBottom: '1px solid var(--border)' }}>
                        <th style={{ padding: '0.45rem' }}>رقم الأصل</th>
                        <th style={{ padding: '0.45rem' }}>الاسم</th>
                        <th style={{ padding: '0.45rem' }}>الفئة الحالية</th>
                        <th style={{ padding: '0.45rem' }}>الفئة المقترحة</th>
                        <th style={{ padding: '0.45rem' }}>التكلفة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.misclassifiedAssets.map(m => (
                        <tr key={m.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '0.48rem', fontWeight: 700 }}>{m.id}</td>
                          <td style={{ padding: '0.48rem', fontWeight: 600 }}>{m.name}</td>
                          <td style={{ padding: '0.48rem', color: '#ef4444', fontWeight: 700 }}>{m.currentCategory}</td>
                          <td style={{ padding: '0.48rem', color: '#10b981', fontWeight: 800 }}>{m.suggestedCategory}</td>
                          <td style={{ padding: '0.48rem' }}>{fmtSAR(m.cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
              <div style={{ padding: '0.9rem', borderRadius: '12px', background: 'var(--thead-bg)' }}>
                <div style={{ fontWeight: 800, fontSize: '0.85rem', marginBottom: '0.55rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <ShieldCheck size={16} color="var(--brand-teal)" /> أكثر 5 موظفين في العُهَد الميدانية
                </div>
                {audit.topCustodians.map((c, idx) => (
                  <div key={c.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.42rem 0', borderBottom: idx < audit.topCustodians.length - 1 ? '1px solid var(--border)' : 'none', fontSize: '0.8rem' }}>
                    <span><strong>{idx + 1}.</strong> {c.name}</span>
                    <span style={{ fontWeight: 800, color: 'var(--brand-teal)', whiteSpace: 'nowrap' }}>{c.count} عُهْدَة</span>
                  </div>
                ))}
              </div>
              <div style={{ padding: '0.9rem', borderRadius: '12px', background: 'var(--thead-bg)' }}>
                <div style={{ fontWeight: 800, fontSize: '0.85rem', marginBottom: '0.55rem' }}>توزيع حالات العُهَد</div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {Object.entries(audit.custodyStatusBreakdown).map(([st, cnt]) => (
                    <span key={st} style={{ padding: '0.32rem 0.7rem', borderRadius: '999px', background: 'var(--card-bg)', border: '1px solid var(--border)', fontSize: '0.78rem', fontWeight: 700 }}>
                      {st}: <strong>{cnt.toLocaleString('en-US')}</strong>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 6) Executive Advisor Agent */}
        {activeAgent === 'advisor' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {advisor.actions.map(act => {
              const st = SEVERITY_STYLE[act.severity] || SEVERITY_STYLE.good;
              return (
                <div
                  key={act.id}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap',
                    padding: '0.9rem 1rem', borderRadius: '12px', background: st.bg, borderRight: `4px solid ${st.border}`
                  }}
                >
                  <div style={{ flex: '1 1 280px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.25rem' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '1px 8px', borderRadius: '999px', background: st.border, color: '#fff' }}>{st.label}</span>
                      <span style={{ fontSize: '0.78rem', fontWeight: 800, color: st.color }}>{act.metric}</span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{act.title}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{act.detail}</div>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onNavigate(act.targetView)}
                      style={{ border: `1px solid ${st.border}`, color: st.color, fontWeight: 800, fontSize: '0.78rem', padding: '0.45rem 0.85rem', whiteSpace: 'nowrap' }}
                    >
                      {act.actionLabel} <ArrowLeft size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Always-visible Priority Strip when viewing any other agent */}
      {activeAgent !== 'advisor' && advisor.actions.length > 0 && (
        <div className="card" style={{ padding: '1rem 1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Target size={16} color="#10b981" /> أهم القرارات الفورية المقترحة تلقائياً من الوكلاء
            </h4>
            <button type="button" className="btn btn-ghost" onClick={() => setActiveAgent('advisor')} style={{ fontSize: '0.76rem', color: 'var(--brand-teal)', fontWeight: 700, padding: '0.25rem 0.6rem' }}>
              عرض جميع التوصيات ({advisor.actions.length})
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.65rem' }}>
            {advisor.actions.slice(0, 4).map(act => {
              const st = SEVERITY_STYLE[act.severity] || SEVERITY_STYLE.good;
              return (
                <div
                  key={act.id}
                  onClick={() => onNavigate && onNavigate(act.targetView)}
                  style={{ cursor: 'pointer', padding: '0.7rem 0.85rem', borderRadius: '10px', background: 'var(--thead-bg)', borderRight: `3px solid ${st.border}`, fontSize: '0.78rem' }}
                >
                  <div style={{ fontWeight: 800, color: st.color, marginBottom: '0.2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>{st.label}</span>
                    <span>{act.metric}</span>
                  </div>
                  <div style={{ fontWeight: 700, lineHeight: 1.4 }}>{act.title}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
