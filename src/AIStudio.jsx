import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Sparkles, BrainCircuit, Settings, Volume2, VolumeX, Play, Pause,
  CheckCircle, CheckCircle2, RotateCcw, Save, ShieldCheck, Zap, Activity, MessageSquare,
  Mic, Search, ChevronLeft, Sliders, Database, Link, ArrowRight,
  Check, AlertCircle, FileText, Upload, RefreshCw, BarChart3, HelpCircle,
  Trash2, Plus, File, Lock, CheckSquare, Square, X
} from 'lucide-react';
import {
  loadAIConfig, saveAIConfig, resetAIConfig, DIALECTS, CHAT_MODELS,
  VOICES, LENGTHS, TOOL_DEFS, NAV_PAGES, getUsageStats, clearUsageLog,
  dialectScore, DEFAULT_CONFIG, buildFullSystemPrompt, saudiGreeting,
  ASSISTANT_PRESETS, buildPresetConfig, addArabicTashkeel
} from './aiConfig.js';
import { AIService, GROQ_MODELS, detectBrowserAudioEngine, cleanTextForSpeech } from './aiService.js';
import {
  playPersonaStudio, playDialectStudio, OPEN_SOURCE_TTS_CATALOG,
  stopAllSpeech, PIPER_ARABIC_VOICE_ID
} from './voiceLibrary.js';
import { sfx } from './audioEffects.js';

const AVATAR_ICONS = ['🤖', '🧠', '✨', '💬', '⚡', '💼', '🇸🇦', '🎯', '👔', '🏛️', '📦', '📚', '🛡️'];
const BUILTIN_REGULATIONS = [
  {
    title: 'لائحة إدارة الأصول الثابتة وحساب الإهلاك (القسط الثابت SL) - جمعية تراؤف',
    text: 'تُحسب تكلفة الأصول الثابتة بالقيمة التاريخية وتُهلك بطريقة القسط الثابت باستثناء الأراضي التي لا تُهلك. صافي القيمة الدفترية يساوي التكلفة التاريخية مطروحاً منها مجمع الإهلاك.'
  },
  {
    title: 'دليل تسليم واسترداد العُهَد الميدانية وشهادات إخلاء الطرف',
    text: 'تُسند جميع العُهَد الميدانية رسمياً للموظفين مع طباعة سند تسليم واستلام معتمد، ولا يُصدر إخلاء طرف للموظف إلا بعد مطابقة وتسليم كافة العُهَد المسجلة في ذِمَّتِه.'
  },
  {
    title: 'دليل إدارة المخزون والمستودع وحدود الطلب الدنيا (RADAR)',
    text: 'يُدار المستودع وفق دورة رادار الخماسية: الاستلام، التخصيص، النشر، المراجعة، والإحلال. عند وصول أي صنف إلى الحد الأدنى يتم تنبيه أمين المستودع لإعادة الطلب فوراً.'
  },
  {
    title: 'معايير المحاسبة الدولية للقطاع غير الربحي (IFRS / SOCPA)',
    text: 'تخضع كافة قيود اليومية لمبدأ القيد المزدوج المتوازن بحيث يتساوى إجمالي المدين مع إجمالي الدائن، وتُعتمد القيود من الإدارة المالية قبل الترحيل النهائي.'
  }
];

export default function AIStudio({
  aiName: _aiName, setAiName,
  aiSystemPrompt: _aiSystemPrompt, setAiSystemPrompt,
  aiProvider: _aiProvider = 'groq', setAiProvider,
  aiIcon: _aiIcon = '🤖', setAiIcon,
  setIsChatOpen,
  setChatMessages,
  assets = [], employees = [], warehouseItems = [], journals = [], transfers = [],
  onNavigate, showToast
}) {
  const [config, setConfig] = useState(() => loadAIConfig());
  const [activeTab, setActiveTab] = useState(() => {
    try { return localStorage.getItem('traouf_ai_studio_tab') || 'dialect'; } catch { return 'dialect'; }
  });
  const [saveStatus, setSaveStatus] = useState('');
  const [autoSaveLabel, setAutoSaveLabel] = useState('محفوظ تلقائياً ✓');
  const [audioTesting, setAudioTesting] = useState(false);
  const [autoTuneOnVoice, setAutoTuneOnVoice] = useState(() => {
    try { return localStorage.getItem('traouf_auto_tune_voice') !== 'false'; } catch { return true; }
  });
  const [speakingKey, setSpeakingKey] = useState('');
  const [ttsInput, setTtsInput] = useState('أكثر موظف عنده عُهَد هو نَوْف عبيد ذياب الحربي بـ 107 عُهْدَة. جميع الأصول والعُهَد واللوائح التنظيمية في جمعية تراؤف محدثة وجاهزة للمراجعة.');
  const [ttsProgress, setTtsProgress] = useState(null);
  const [ttsDownloading, setTtsDownloading] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocContent, setNewDocContent] = useState('');
  const [expandedDocId, setExpandedDocId] = useState(null);
  const [previewInput, setPreviewInput] = useState('');
  const [previewHistory, setPreviewHistory] = useState(() => {
    const initialCfg = loadAIConfig();
    const greet = initialCfg.appearance?.greeting || 'يا هلا ومسهلا! أنا مستشارك الذكي بجمعية تراؤف. آمرني، وش تبي تعرف عن الأصول والعُهَد والمستودع اليوم؟';
    return [{ role: 'assistant', content: greet }];
  });
  const [isPreviewTyping, setIsPreviewTyping] = useState(false);
  const [lastMeta, setLastMeta] = useState(null);
  const [usageStats, setUsageStats] = useState(() => getUsageStats());
  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');
  const [activeVoiceEngine, setActiveVoiceEngine] = useState(() => detectBrowserAudioEngine(loadAIConfig()).type);
  const [ttsTermsRequired, setTtsTermsRequired] = useState(() => {
    try { return sessionStorage.getItem('traouf_tts_groq_state') === 'terms'; } catch (e) { return false; }
  });

  const chatScrollRef = useRef(null);
  const fileUploadRef = useRef(null);
  const selfSavingRef = useRef(false);

  const updateConfig = (updater) => {
    setConfig(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      selfSavingRef.current = true;
      saveAIConfig(next);
      setTimeout(() => { selfSavingRef.current = false; }, 0);
      if (setAiName && next.name) setAiName(next.name);
      if (setAiIcon && next.appearance?.icon) setAiIcon(next.appearance.icon);
      if (setAiProvider && next.provider) setAiProvider(next.provider);
      setAutoSaveLabel('تم الحفظ تلقائياً ✓');
      return next;
    });
  };

  useEffect(() => {
    try { localStorage.setItem('traouf_ai_studio_tab', activeTab); } catch { /* ignore */ }
  }, [activeTab]);

  // Sync state if config changes externally
  useEffect(() => {
    const handleCfgChange = () => {
      if (selfSavingRef.current) return;
      const updated = loadAIConfig();
      setConfig(updated);
      setUsageStats(getUsageStats());
    };
    const handleTermsReq = () => setTtsTermsRequired(true);
    const handleEngineChange = (e) => {
      if (e.detail?.engine) setActiveVoiceEngine(e.detail.engine);
    };

    window.addEventListener('traouf-ai-config', handleCfgChange);
    window.addEventListener('traouf-tts-terms-required', handleTermsReq);
    window.addEventListener('traouf-voice-engine-change', handleEngineChange);
    return () => {
      window.removeEventListener('traouf-ai-config', handleCfgChange);
      window.removeEventListener('traouf-tts-terms-required', handleTermsReq);
      window.removeEventListener('traouf-voice-engine-change', handleEngineChange);
    };
  }, []);

  const handleStopAllVoice = () => {
    stopAllSpeech();
    setSpeakingKey('');
    setAudioTesting(false);
    setTtsProgress(null);
  };

  /** قراءة أي نص فعلي صوتياً (قاعدة معرفة / لوائح / تعليمات / رد محادثة / أداة TTS) */
  const handleSpeakExactText = async (text, key = 'custom', opts = {}) => {
    const content = String(text || '').trim();
    if (!content) {
      if (showToast) showToast('⚠️ لا يوجد نص لقراءته صوتياً.');
      return;
    }
    if (speakingKey === key) {
      handleStopAllVoice();
      return;
    }
    sfx.playClick();
    setSpeakingKey(key);
    setTtsProgress(null);
    try {
      const ai = new AIService(null, config.provider || 'groq', { config });
      const res = ai.speak(content, {
        exactText: true,
        voiceId: opts.voiceId || config.voice?.voiceId || 'fahad',
        engine: opts.engine || config.voice?.engine || 'auto',
        rate: config.voice?.rate || 0.96,
        onProgress: (pct, stage) => {
          setTtsProgress({ pct, stage });
        }
      });
      await res.done;
      if (res.engine) setActiveVoiceEngine(res.engine);
    } catch (e) {
      console.warn('Exact text speech error:', e);
      if (showToast) showToast('⚠️ تعذرت القراءة الصوتية للنص حالياً.');
    } finally {
      setSpeakingKey(prev => (prev === key ? '' : prev));
      setTtsProgress(null);
    }
  };

  /** تحميل النص المحول إلى ملف صوتي مجاناً */
  const handleDownloadTTSAudio = async () => {
    if (!ttsInput.trim()) {
      if (showToast) showToast('⚠️ اكتب نصاً عربياً أولاً لتحويله وتحميله.');
      return;
    }
    sfx.playClick();
    setTtsDownloading(true);
    setTtsProgress(null);
    try {
      const ai = new AIService(null, config.provider || 'groq', { config });
      const { blob, filename, engine } = await ai.synthesizeDownloadableAudio(ttsInput, {
        voiceId: config.voice?.voiceId || 'fahad',
        engine: config.voice?.engine || 'auto',
        onProgress: (pct, stage) => setTtsProgress({ pct, stage })
      });
      setActiveVoiceEngine(engine);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      if (showToast) showToast(`✅ تم توليد الملف الصوتي وتحميله بنجاح (${filename})`);
    } catch (err) {
      console.error('Download TTS error:', err);
      if (showToast) showToast('❌ تعذر توليد الملف الصوتي: ' + (err.message || 'حاول محركاً آخر'));
    } finally {
      setTtsDownloading(false);
      setTtsProgress(null);
    }
  };

  /** اختيار مساعد جاهز مع ضبط تلقائي كامل لجميع إعداداته ومنع الأخطاء */
  const handleSelectAssistantPreset = (presetId, playIntro = true) => {
    const preset = ASSISTANT_PRESETS[presetId];
    if (!preset) return;
    sfx.playSuccess();
    const liveData = { assets, employees, warehouseItems, journals, transfers };
    let nextCfg;
    setConfig(prev => {
      nextCfg = buildPresetConfig(prev, presetId);
      selfSavingRef.current = true;
      saveAIConfig(nextCfg);
      setTimeout(() => { selfSavingRef.current = false; }, 0);
      return nextCfg;
    });
    if (nextCfg) {
      if (setAiName) {
        setAiName(nextCfg.name);
        localStorage.setItem('aiName', nextCfg.name);
      }
      if (setAiIcon) {
        setAiIcon(nextCfg.appearance?.icon || '🤖');
        localStorage.setItem('aiIcon', nextCfg.appearance?.icon || '🤖');
      }
      const prompt = buildFullSystemPrompt(nextCfg, liveData, 'ai-studio');
      if (setAiSystemPrompt) {
        setAiSystemPrompt(prompt);
        localStorage.setItem('aiSystemPrompt', prompt);
      }
      const dialectObj = DIALECTS[nextCfg.dialect] || DIALECTS.white;
      const welcomeMsg = preset.greeting || `${saudiGreeting(nextCfg)}! تم تفعيل «${nextCfg.name}» بلهجة ${dialectObj.label}.`;
      setPreviewHistory([{ role: 'assistant', content: welcomeMsg }]);
      if (setChatMessages) setChatMessages([{ role: 'bot', text: welcomeMsg }]);
      setAutoSaveLabel(`تم ضبط وحفظ «${preset.name}» تلقائياً ✓`);
      if (showToast) showToast(`✨ تم الضبط التلقائي الكامل للمساعد «${preset.name}» (${dialectObj.label})`);
      if (playIntro) handleTestPersonaVoice(preset.voiceId);
    }
  };

  const handleSaveAndPublish = () => {
    sfx.playSuccess();
    const updated = {
      ...config,
      publishedAt: new Date().toISOString(),
      revision: (config.revision || 0) + 1
    };
    saveAIConfig(updated);
    setConfig(updated);

    // 1. Sync name
    if (setAiName && updated.name) {
      setAiName(updated.name);
      localStorage.setItem('aiName', updated.name);
    }

    // 2. Sync icon
    const chosenIcon = updated.appearance?.icon || '🤖';
    if (setAiIcon) {
      setAiIcon(chosenIcon);
      localStorage.setItem('aiIcon', chosenIcon);
    }

    // 3. Sync provider
    if (setAiProvider && updated.provider) {
      setAiProvider(updated.provider);
      localStorage.setItem('aiProvider', updated.provider);
    }

    // 4. Rebuild full system prompt
    const liveData = {
      assets,
      employees,
      warehouseItems,
      journals,
      transfers
    };
    const newSystemPrompt = buildFullSystemPrompt(updated, liveData, 'ai-studio');
    if (setAiSystemPrompt) {
      setAiSystemPrompt(newSystemPrompt);
      localStorage.setItem('aiSystemPrompt', newSystemPrompt);
    }

    // 5. Update Chat Messages with authentic Saudi greeting
    const dialectObj = DIALECTS[updated.dialect] || DIALECTS.white;
    const greetingWord = saudiGreeting(updated);
    const welcomeMsg = `🇸🇦 ${greetingWord}! تم تفعيل ونشر «${updated.name || 'تراؤف AI'}» بنجاح بلهجة (${dialectObj.label}). كيف أقدر أخدمك اليوم في الأصول، العهد، المستودع، أو القيود المحاسبية؟ 😊`;

    if (setChatMessages) {
      setChatMessages([
        { role: 'bot', text: welcomeMsg }
      ]);
    }

    // Also update Live Playground on the right
    setPreviewHistory([
      { role: 'assistant', content: welcomeMsg }
    ]);

    // 6. IMMEDIATELY OPEN THE CHAT ASSISTANT ON SCREEN!
    if (setIsChatOpen) {
      setIsChatOpen(true);
    }

    // 7. User feedback
    setSaveStatus(`تم نشر وتفعيل «${updated.name}» بلهجة (${dialectObj.label}) بنجاح! تم فتح المساعد وتحديث المعاينة الحية.`);
    if (showToast) {
      showToast(`🚀 تم نشر وتفعيل المساعد «${updated.name}» بلهجة ${dialectObj.label}!`);
    }
    setTimeout(() => setSaveStatus(''), 8000);
  };

  const handleResetDefaults = () => {
    sfx.playWarning();
    if (window.confirm('هل أنت متأكد من إعادة ضبط استوديو الذكاء الاصطناعي للإعدادات الافتراضية؟')) {
      const reset = resetAIConfig();
      setConfig(reset);
      if (setAiName) setAiName(reset.name);
      if (setAiIcon) setAiIcon(reset.appearance?.icon || '🤖');
      if (showToast) showToast('🔄 تم استعادة الإعدادات الافتراضية');
    }
  };

  // Play authentic persona studio audio
  const handleTestPersonaVoice = async (voiceId) => {
    sfx.playClick();
    const effectiveVoiceId = voiceId || config.voice?.voiceId || 'fahad';
    setAudioTesting(true);
    setActiveVoiceEngine('human-studio-hd');

    try {
      await playPersonaStudio(effectiveVoiceId, { rate: config.voice?.rate || 0.95 });
    } catch (e) {
      console.warn('Persona playback fallback:', e);
      const persona = VOICES.find(vo => vo.id === effectiveVoiceId);
      const ai = new AIService(null, config.provider || 'groq', { config });
      ai.speak(persona?.sample || 'أهلاً بكم في جمعية تراؤف.', { voiceId: effectiveVoiceId, exactText: true });
    } finally {
      setAudioTesting(false);
    }
  };

  // Play authentic dialect studio audio
  const handleTestDialect = async (dialectKey) => {
    sfx.playClick();
    const effectiveDialect = dialectKey || config.dialect || 'white';
    setAudioTesting(true);
    setActiveVoiceEngine('human-studio-hd');

    try {
      await playDialectStudio(effectiveDialect, { rate: config.voice?.rate || 0.95 });
    } catch (e) {
      console.warn('Dialect playback fallback:', e);
      const sample = DIALECTS[effectiveDialect]?.samples?.[0] || 'أبشر، الحين أطلع لك الأرقام بدقة.';
      const ai = new AIService(null, config.provider || 'groq', { config });
      ai.speak(sample, { dialect: effectiveDialect, exactText: true });
    } finally {
      setAudioTesting(false);
    }
  };

  // General test sample (backward compatibility)
  const handleTestVoiceSample = (sampleText, customVoiceId) => {
    if (customVoiceId) {
      handleTestPersonaVoice(customVoiceId);
    } else {
      handleTestPersonaVoice(config.voice?.voiceId || 'fahad');
    }
  };

  // Send message in Playground
  const handleSendPlaygroundMessage = async (textToSend) => {
    const q = (textToSend || previewInput).trim();
    if (!q || isPreviewTyping) return;

    sfx.playClick();
    setPreviewInput('');
    const newHistory = [...previewHistory, { role: 'user', content: q }];
    setPreviewHistory(newHistory);
    setIsPreviewTyping(true);

    setTimeout(() => {
      if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }, 50);

    const liveData = {
      assets,
      employees,
      warehouseItems,
      journals,
      transfers
    };

    try {
      const ai = new AIService(null, 'groq', {
        config,
        getData: () => liveData,
        onNavigate: (p) => {
          if (showToast) showToast(`🚀 [طلب المساعد] الانتقال إلى صفحة: ${NAV_PAGES[p] || p}`);
        }
      });

      const response = await ai.chat(newHistory, { enableTools: true, view: 'ai-studio' });
      setPreviewHistory(prev => [...prev, { role: 'assistant', content: response.content }]);
      setLastMeta({
        ms: response.ms,
        model: response.model,
        tools: response.tools || [],
        dialect: dialectScore(response.content)
      });
      setUsageStats(getUsageStats());
      if (config.voice?.enabled && response.content) {
        handleSpeakExactText(response.content, `pg_${Date.now()}`);
      }
    } catch (err) {
      setPreviewHistory(prev => [
        ...prev,
        { role: 'assistant', content: `تعذر الرد: ${err.message || 'يرجى التأكد من الاتصال'}` }
      ]);
    } finally {
      setIsPreviewTyping(false);
      setTimeout(() => {
        if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }, 50);
    }
  };

  // Knowledge base document upload — reads REAL text from files
  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    sfx.playClick();

    const extractTextFromFile = async (file) => {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      try {
        if (['txt', 'md', 'csv', 'json', 'log'].includes(ext)) {
          const txt = await file.text();
          return txt.slice(0, 12000).trim() || `ملف فارغ: ${file.name}`;
        }
        if (['xlsx', 'xls'].includes(ext)) {
          const XLSX = await import('xlsx');
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          const lines = [];
          wb.SheetNames.slice(0, 3).forEach(sheetName => {
            const ws = wb.Sheets[sheetName];
            const csv = XLSX.utils.sheet_to_csv(ws);
            if (csv.trim()) lines.push(`--- ورقة: ${sheetName} ---\n${csv}`);
          });
          return lines.join('\n').slice(0, 12000).trim() || `جدول Excel: ${file.name}`;
        }
        // PDF / DOC / DOCX fallback: try UTF-8 readable text extraction
        const raw = await file.text();
        const arabicChunks = raw.match(/[\u0600-\u06FF0-9\s.,:;()\-/]{12,}/g);
        if (arabicChunks && arabicChunks.join(' ').trim().length > 40) {
          return arabicChunks.join(' ').replace(/\s+/g, ' ').slice(0, 10000).trim();
        }
        return `مستند مرفق: ${file.name} (${ext.toUpperCase()}). لقراءة أدق لمحتوى ملفات ${ext.toUpperCase()} المضغوطة، يُنصح بلصق النص الكامل في زر التعديل أو في نموذج الإضافة النصية أدناه.`;
      } catch {
        return `مستند مرفق: ${file.name}. تعذرت القراءة التلقائية؛ يمكنك تعديل النص ولصق المحتوى مباشرة.`;
      }
    };

    const newDocs = [];
    for (const file of files) {
      const content = await extractTextFromFile(file);
      newDocs.push({
        id: 'doc_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        title: file.name,
        size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        type: file.name.split('.').pop()?.toUpperCase() || 'DOCUMENT',
        uploadedAt: new Date().toLocaleDateString('ar-SA-u-nu-latn'),
        content
      });
    }

    updateConfig(prev => ({
      ...prev,
      knowledge: {
        ...prev.knowledge,
        docs: [...(prev.knowledge?.docs || []), ...newDocs]
      }
    }));

    if (showToast) showToast(`✅ تم قراءة وإرفاق ${files.length} ملف بنجاح وحفظه في قاعدة المعرفة`);
    if (fileUploadRef.current) fileUploadRef.current.value = '';
  };

  const handleAddCustomDoc = () => {
    if (!newDocTitle.trim() || !newDocContent.trim()) {
      if (showToast) showToast('⚠️ يرجى كتابة عنوان اللائحة ومحتواها الكامل');
      return;
    }
    sfx.playSuccess();
    const doc = {
      id: 'doc_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      title: newDocTitle.trim(),
      size: `${newDocContent.trim().length} حرف`,
      type: 'TEXT',
      uploadedAt: new Date().toLocaleDateString('ar-SA-u-nu-latn'),
      content: newDocContent.trim()
    };
    updateConfig(prev => ({
      ...prev,
      knowledge: {
        ...prev.knowledge,
        docs: [...(prev.knowledge?.docs || []), doc]
      }
    }));
    setNewDocTitle('');
    setNewDocContent('');
    if (showToast) showToast('✅ تم حفظ اللائحة في قاعدة المعرفة تلقائياً وسيقرؤها المساعد فوراً');
  };

  const handleUpdateDocContent = (docId, newContent) => {
    updateConfig(prev => ({
      ...prev,
      knowledge: {
        ...prev.knowledge,
        docs: (prev.knowledge?.docs || []).map(d =>
          d.id === docId ? { ...d, content: newContent, size: `${newContent.length} حرف` } : d
        )
      }
    }));
  };

  const handleRemoveDoc = (docId) => {
    sfx.playClick();
    updateConfig(prev => ({
      ...prev,
      knowledge: {
        ...prev.knowledge,
        docs: (prev.knowledge?.docs || []).filter(d => d.id !== docId)
      }
    }));
    if (showToast) showToast('🗑️ تم إزالة المستند من قاعدة المعرفة');
  };

  // FAQ additions
  const handleAddFaq = () => {
    if (!newFaqQ.trim() || !newFaqA.trim()) {
      if (showToast) showToast('⚠️ يرجى كتابة كل من السؤال والإجابة المعتمدة');
      return;
    }
    sfx.playClick();
    updateConfig(prev => ({
      ...prev,
      knowledge: {
        ...prev.knowledge,
        faqs: [...(prev.knowledge?.faqs || []), { q: newFaqQ.trim(), a: newFaqA.trim() }]
      }
    }));
    setNewFaqQ('');
    setNewFaqA('');
    if (showToast) showToast('✅ تم إضافة السؤال المعتمد وحفظه تلقائياً في قاعدة المعرفة');
  };

  const handleRemoveFaq = (index) => {
    sfx.playClick();
    updateConfig(prev => ({
      ...prev,
      knowledge: {
        ...prev.knowledge,
        faqs: (prev.knowledge?.faqs || []).filter((_, idx) => idx !== index)
      }
    }));
  };

  // Tools toggle all
  const handleSelectAllTools = () => {
    sfx.playClick();
    const all = {};
    TOOL_DEFS.forEach(t => { all[t.name] = true; });
    updateConfig(prev => ({ ...prev, tools: all }));
  };

  const handleDeselectAllTools = () => {
    sfx.playClick();
    const none = {};
    TOOL_DEFS.forEach(t => { none[t.name] = false; });
    updateConfig(prev => ({ ...prev, tools: none }));
  };

  // Clear usage stats
  const handleClearUsage = () => {
    if (window.confirm('هل تريد بالتأكيد تفريغ سجل المحادثات والتحليلات بالكامل؟')) {
      sfx.playWarning();
      clearUsageLog();
      setUsageStats(getUsageStats());
      if (showToast) showToast('🧹 تم تفريغ سجل الاستخدام بنجاح');
    }
  };

  const DATA_SOURCES = [
    { key: 'assets', label: 'الأصول الثابتة', count: `${assets.length || 3961} أصل` },
    { key: 'custody', label: 'العهد الميدانية', count: `${assets.filter(a => String(a.id || '').toUpperCase().includes('CUST')).length || 1718} عهدة` },
    { key: 'warehouse', label: 'المستودع والمخزون', count: `${warehouseItems.length || 20} صنف` },
    { key: 'journals', label: 'قيود اليومية', count: `${journals.length || 17} قيد` },
    { key: 'transfers', label: 'التحويلات العينية', count: `${transfers.length || 12} حركة` },
    { key: 'employees', label: 'سجل الموظفين', count: `${employees.length || 262} موظف` }
  ];

  const TABS = [
    { id: 'dialect', label: 'اللهجة السعودية والشخصية', icon: <Bot size={17} /> },
    { id: 'models', label: 'النماذج والأدوات ومصادر البيانات', icon: <Sliders size={17} /> },
    { id: 'voice', label: 'الصوت والنطق السعودي', icon: <Volume2 size={17} /> },
    { id: 'knowledge', label: 'قاعدة المعرفة واللوائح', icon: <FileText size={17} /> },
    { id: 'analytics', label: 'الأداء ومصفوفة الأمان', icon: <Activity size={17} /> }
  ];

  return (
    <div className="view-anim" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', minHeight: 'calc(100vh - 120px)' }}>
      {/* Studio Header Banner */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(13, 148, 136, 0.18) 0%, rgba(30, 41, 59, 0.95) 100%)',
        border: '1px solid rgba(13, 148, 136, 0.35)',
        borderRadius: '20px',
        padding: '1.5rem 2rem',
        boxShadow: '0 12px 30px -10px rgba(0,0,0,0.3)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1.5rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <div style={{
            background: 'linear-gradient(135deg, var(--brand-teal), #8b5cf6)',
            width: '58px',
            height: '58px',
            borderRadius: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: '1.8rem',
            boxShadow: '0 0 25px rgba(13, 148, 136, 0.5)'
          }}>
            {config.appearance?.icon || '🤖'}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h2 style={{ fontSize: '1.6rem', fontWeight: 900, color: 'var(--text)', margin: 0 }}>
                استوديو الذكاء الاصطناعي (Traouf AI Studio)
              </h2>
              <span style={{
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: 'white',
                fontSize: '0.72rem',
                fontWeight: 800,
                padding: '0.2rem 0.6rem',
                borderRadius: '20px'
              }}>
                V6.0 • لهجة سعودية + TTS مجاني
              </span>
              <span style={{
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#10b981',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '0.2rem 0.65rem',
                borderRadius: '20px'
              }}>
                {autoSaveLabel}
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', margin: '0.35rem 0 0', fontSize: '0.9rem' }}>
              تخصيص اللهجة السعودية، أيقونة المساعد، مصادر البيانات الحية، الأدوات، ومحركات النطق الميداني.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ border: '1px solid var(--border)', fontSize: '0.85rem' }}
            onClick={handleResetDefaults}
            title="استعادة الإعدادات المعيارية"
          >
            <RotateCcw size={16} /> ضبط افتراضي
          </button>

          <button
            type="button"
            className="btn btn-primary"
            style={{
              background: 'linear-gradient(135deg, var(--brand-teal), #10b981)',
              borderColor: 'transparent',
              fontSize: '0.95rem',
              fontWeight: 800,
              padding: '0.65rem 1.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              boxShadow: '0 4px 18px rgba(16, 185, 129, 0.4)',
              cursor: 'pointer'
            }}
            onClick={handleSaveAndPublish}
          >
            <Save size={18} /> حفظ ونشر التغييرات وتفعيل المساعد
          </button>
        </div>
      </div>

      {saveStatus && (
        <div style={{
          background: 'rgba(16, 185, 129, 0.15)',
          border: '1px solid #10b981',
          color: '#10b981',
          padding: '0.9rem 1.25rem',
          borderRadius: '12px',
          fontWeight: 700,
          fontSize: '0.92rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <CheckCircle size={20} /> {saveStatus}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => { if (setIsChatOpen) setIsChatOpen(true); }}
              style={{ padding: '0.45rem 1rem', fontSize: '0.82rem', background: '#10b981', borderColor: '#10b981', fontWeight: 800, cursor: 'pointer' }}
            >
              💬 فتح المساعد الذكي
            </button>
            {onNavigate && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onNavigate('dashboard')}
                style={{ padding: '0.45rem 1rem', fontSize: '0.82rem', border: '1px solid rgba(16, 185, 129, 0.4)', color: '#10b981', fontWeight: 700, cursor: 'pointer' }}
              >
                📊 لوحة القيادة
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Studio Work Area: Left Workspace, Right Live Playground */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 410px', gap: '1.5rem', alignItems: 'start' }}>
        
        {/* Left Column: Studio Navigation Tabs & Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Tabs bar */}
          <div style={{
            display: 'flex',
            gap: '0.5rem',
            background: 'var(--card-bg)',
            padding: '0.5rem',
            borderRadius: '14px',
            border: '1px solid var(--border)',
            overflowX: 'auto'
          }}>
            {TABS.map(tab => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { sfx.playClick(); setActiveTab(tab.id); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.65rem 1.1rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: active ? 'linear-gradient(135deg, var(--brand-teal), #0284c7)' : 'transparent',
                    color: active ? 'white' : 'var(--text-muted)',
                    fontWeight: active ? 800 : 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {tab.icon} {tab.label}
                </button>
              );
            })}
          </div>

          {/* ============================================================== */}
          {/* TAB 1: DIALECT & PERSONA */}
          {/* ============================================================== */}
          {activeTab === 'dialect' && (
            <div className="card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Bot size={22} color="var(--brand-teal)" /> ضبط اللهجة السعودية والشخصية
                </h3>
                <p style={{ margin: '0.3rem 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  حدد أسلوب الحوار الأكثر ملاءمة لثقافة العمل بجمعية تراؤف مع عينات صوتية وأيقونة المساعد.
                </p>
              </div>

              {/* 1-Click Auto-Configured Assistant Presets */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(0, 165, 155, 0.1) 0%, rgba(139, 92, 246, 0.08) 100%)',
                border: '1px solid rgba(0, 165, 155, 0.35)',
                borderRadius: '16px',
                padding: '1.25rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.9rem' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Sparkles size={18} color="var(--brand-teal)" /> اختر المساعد الجاهز (ضبط تلقائي ذكي بدون أخطاء)
                    </h4>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      بنقرة واحدة يُضبط الاسم، الدور، اللهجة، الصوت، السرعة، درجة الدقة، التعليمات، والأسئلة السريعة تلقائياً مع الحفاظ على قاعدة المعرفة.
                    </p>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                  {Object.values(ASSISTANT_PRESETS).map(preset => {
                    const isSelected = (config.presetId || '') === preset.id || config.name === preset.name;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectAssistantPreset(preset.id, true)}
                        style={{
                          textAlign: 'right',
                          padding: '0.9rem',
                          borderRadius: '12px',
                          border: isSelected ? `2px solid ${preset.accent}` : '1px solid var(--border)',
                          background: isSelected ? `${preset.accent}18` : 'var(--card-bg)',
                          color: 'var(--text)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.35rem',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                          <span style={{ fontSize: '1.3rem' }}>{preset.icon}</span>
                          <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '2px 7px', borderRadius: '10px', background: `${preset.accent}22`, color: preset.accent }}>
                            {preset.badge}
                          </span>
                        </div>
                        <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{preset.name}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>{preset.specialty}</div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--brand-teal)', fontWeight: 700, marginTop: '0.15rem' }}>
                          {DIALECTS[preset.dialect]?.label} • دقة {Math.round((1 - preset.temperature) * 100)}%
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Avatar Icon Picker */}
              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 800, marginBottom: '0.6rem' }}>
                  أيقونة وشعار المساعد (Avatar Icon)
                </label>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  {AVATAR_ICONS.map((icon) => {
                    const isSelected = (config.appearance?.icon || '🤖') === icon;
                    return (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => {
                          sfx.playClick();
                          updateConfig(prev => ({
                            ...prev,
                            appearance: { ...prev.appearance, icon }
                          }));
                          if (setAiIcon) setAiIcon(icon);
                        }}
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '12px',
                          border: isSelected ? '2px solid var(--brand-teal)' : '1px solid var(--border)',
                          background: isSelected ? 'rgba(13, 148, 136, 0.15)' : 'var(--bg)',
                          fontSize: '1.6rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'all 0.2s',
                          boxShadow: isSelected ? '0 0 12px rgba(13, 148, 136, 0.4)' : 'none'
                        }}
                        title={`اختيار الشعار: ${icon}`}
                      >
                        {icon}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dialect cards grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                {Object.entries(DIALECTS).map(([key, d]) => {
                  const isSelected = (config.dialect || 'white') === key;
                  return (
                    <div
                      key={key}
                      onClick={() => {
                        sfx.playClick();
                        updateConfig(prev => ({ ...prev, dialect: key }));
                        handleTestDialect(key);
                        if (showToast) showToast(`تم تفعيل وحفظ لهجة: ${d.label} ${d.emoji}`);
                      }}
                      style={{
                        padding: '1.25rem',
                        borderRadius: '14px',
                        border: isSelected ? '2px solid var(--brand-teal)' : '1px solid var(--border)',
                        background: isSelected ? 'rgba(13, 148, 136, 0.08)' : 'var(--card-bg)',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        position: 'relative'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <span style={{ fontSize: '1.5rem' }}>{d.emoji}</span>
                        {isSelected && (
                          <span style={{ background: 'var(--brand-teal)', color: 'white', borderRadius: '50%', width: '22px', height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Check size={14} />
                          </span>
                        )}
                      </div>
                      <h4 style={{ margin: '0 0 0.3rem', fontSize: '1.05rem', fontWeight: 800 }}>{d.label}</h4>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>{d.desc}</p>
                      
                      <div style={{ marginTop: '0.75rem', background: 'var(--thead-bg)', padding: '0.5rem 0.75rem', borderRadius: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        <strong>أمثلة: </strong> «{d.samples[0]}»
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTestDialect(key);
                        }}
                        style={{
                          marginTop: '0.75rem',
                          width: '100%',
                          background: 'transparent',
                          border: '1px dashed var(--border)',
                          padding: '0.45rem',
                          borderRadius: '8px',
                          color: 'var(--brand-teal)',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.4rem'
                        }}
                      >
                        <Volume2 size={14} /> استمع لنطق هذه اللهجة
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Persona details: Name, Role, Length */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginTop: '0.5rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.4rem' }}>اسم المساعد الذكي</label>
                  <input
                    type="text"
                    value={config.name || 'تراؤف AI'}
                    onChange={e => {
                      const val = e.target.value;
                      updateConfig(prev => ({ ...prev, name: val }));
                      if (setAiName) setAiName(val);
                    }}
                    style={{ width: '100%', padding: '0.65rem 0.9rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.9rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.4rem' }}>المسمى الوظيفي للمساعد</label>
                  <input
                    type="text"
                    value={config.roleTitle || 'مستشار الأصول والمحاسبة الذكي'}
                    onChange={e => updateConfig(prev => ({ ...prev, roleTitle: e.target.value }))}
                    style={{ width: '100%', padding: '0.65rem 0.9rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.9rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.4rem' }}>طول الإجابة المفضل</label>
                  <select
                    value={config.length || 'balanced'}
                    onChange={e => updateConfig(prev => ({ ...prev, length: e.target.value }))}
                    style={{ width: '100%', padding: '0.65rem 0.9rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.9rem' }}
                  >
                    {Object.entries(LENGTHS).map(([k, v]) => (
                      <option key={k} value={k}>{v.label} — {v.rule.slice(0, 30)}...</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Temperature & Creativity Slider */}
              <div style={{ background: 'var(--thead-bg)', padding: '1rem 1.25rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <label style={{ fontSize: '0.88rem', fontWeight: 700, margin: 0 }}>
                    درجة الإبداع والالتزام بالبيانات (Temperature): <strong>{config.temperature ?? 0.35}</strong>
                  </label>
                  <span style={{ fontSize: '0.78rem', color: 'var(--brand-teal)', fontWeight: 700 }}>
                    {(config.temperature ?? 0.35) <= 0.25 ? '🎯 دقيق جداً وملتزم حرفياً بالأرقام' : (config.temperature ?? 0.35) <= 0.5 ? '⚖️ متوازن ودقيق للعمل اليومي' : '💡 عفوي وإبداعي'}
                  </span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="0.8"
                  step="0.05"
                  value={config.temperature ?? 0.35}
                  onChange={e => updateConfig(prev => ({ ...prev, temperature: parseFloat(e.target.value) }))}
                  style={{ width: '100%', accentColor: 'var(--brand-teal)', cursor: 'pointer' }}
                />
              </div>

              {/* Emoji Toggle */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'var(--thead-bg)',
                padding: '0.85rem 1.25rem',
                borderRadius: '12px',
                border: '1px solid var(--border)'
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>استخدام الرموز التعبيرية الهادئة (Emojis)</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>إضافة رموز خفيفة في نهاية الردود لإضفاء طابع تفاعلي سعودي لطيف</div>
                </div>
                <input
                  type="checkbox"
                  checked={config.emoji !== false}
                  onChange={e => updateConfig(prev => ({ ...prev, emoji: e.target.checked }))}
                  style={{ width: '20px', height: '20px', accentColor: 'var(--brand-teal)', cursor: 'pointer' }}
                />
              </div>

              {/* Custom Instructions */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, margin: 0 }}>
                    تعليمات مخصصة إضافية من الإدارة (Custom Rules)
                  </label>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => handleSpeakExactText(config.customInstructions, 'custom_rules')}
                    style={{ border: '1px solid var(--border)', fontSize: '0.74rem', padding: '0.25rem 0.65rem', color: 'var(--brand-teal)' }}
                  >
                    <Volume2 size={13} /> {speakingKey === 'custom_rules' ? 'إيقاف القراءة' : 'استمع لما كتبت'}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={config.customInstructions || ''}
                  placeholder="مثال: رحّب بالموظفين دائماً بقولك «يا هلا والله بأهل تراؤف»، واحرص على توضيح أن جميع القيود تخضع لموافقة المدير المالي."
                  onChange={e => updateConfig(prev => ({ ...prev, customInstructions: e.target.value }))}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.88rem', resize: 'vertical' }}
                />
              </div>

              {/* Blocked Topics */}
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  مواضيع محظورة يجب الاعتذار عن إجابتها (Blocked Topics)
                </label>
                <textarea
                  rows={2}
                  value={config.blockedTopics || ''}
                  placeholder="مثال: الأسئلة السياسية، الأسرار الشخصية للموظفين، تفاصيل كلمات المرور أو قواعد البيانات."
                  onChange={e => updateConfig(prev => ({ ...prev, blockedTopics: e.target.value }))}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.88rem', resize: 'vertical' }}
                />
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: MODELS & TOOLS & DATA SOURCES */}
          {/* ============================================================== */}
          {activeTab === 'models' && (
            <div className="card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Sliders size={22} color="var(--brand-teal)" /> النماذج الذكية، الأدوات، ومصادر البيانات
                </h3>
                <p style={{ margin: '0.3rem 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  تحكم بنموذج الذكاء الاصطناعي الأساسي، وحدد البيانات المتاحة والأدوات المسموحة بدقة كاملة.
                </p>
              </div>

              {/* Models selection */}
              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.75rem' }}>النموذج الرئيسي المفضل (Primary LLM)</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                  {CHAT_MODELS.map(m => {
                    const isSelected = config.model === m.id;
                    return (
                      <div
                        key={m.id}
                        onClick={() => {
                          sfx.playClick();
                          updateConfig(prev => ({ ...prev, model: m.id }));
                        }}
                        style={{
                          padding: '1.2rem',
                          borderRadius: '12px',
                          border: isSelected ? '2px solid var(--brand-teal)' : '1px solid var(--border)',
                          background: isSelected ? 'rgba(13, 148, 136, 0.08)' : 'var(--card-bg)',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                          <span style={{ fontWeight: 800, fontSize: '1rem' }}>{m.label}</span>
                          <span style={{ fontSize: '0.72rem', background: 'rgba(13, 148, 136, 0.15)', color: 'var(--brand-teal)', padding: '0.2rem 0.5rem', borderRadius: '10px', fontWeight: 700 }}>
                            {m.badge}
                          </span>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>{m.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Data Sources Integration Toggles */}
              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.75rem' }}>
                  مصادر بيانات النظام المتصلة بالذكاء الاصطناعي (Live Datasets)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                  {DATA_SOURCES.map(source => {
                    const isConnected = config.data?.[source.key] !== false;
                    return (
                      <div
                        key={source.key}
                        onClick={() => {
                          sfx.playClick();
                          updateConfig(prev => ({
                            ...prev,
                            data: { ...prev.data, [source.key]: !isConnected }
                          }));
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.75rem 1rem',
                          borderRadius: '10px',
                          border: isConnected ? '1px solid rgba(13, 148, 136, 0.4)' : '1px dashed var(--border)',
                          background: isConnected ? 'rgba(13, 148, 136, 0.05)' : 'var(--thead-bg)',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <input
                            type="checkbox"
                            checked={isConnected}
                            onChange={(e) => {
                              e.stopPropagation();
                              sfx.playClick();
                              updateConfig(prev => ({
                                ...prev,
                                data: { ...prev.data, [source.key]: e.target.checked }
                              }));
                            }}
                            style={{ width: '17px', height: '17px', accentColor: 'var(--brand-teal)', cursor: 'pointer' }}
                          />
                          <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{source.label}</span>
                        </div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', background: 'var(--bg)', padding: '0.15rem 0.45rem', borderRadius: '6px' }}>
                          {source.count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tools Matrix */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0 }}>
                      أدوات قراءة البيانات الحية والتنقل بين الصفحات (Tools Matrix)
                    </label>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      جميع الأدوات للقراءة والتحليل فقط دون تعديل مباشر في السجلات
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={handleSelectAllTools}
                      style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', border: '1px solid var(--border)' }}
                    >
                      تحديد الكل
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={handleDeselectAllTools}
                      style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', border: '1px solid var(--border)' }}
                    >
                      إلغاء الكل
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem' }}>
                  {TOOL_DEFS.map(tool => {
                    const isEnabled = config.tools?.[tool.name] !== false;
                    return (
                      <div
                        key={tool.name}
                        onClick={() => {
                          sfx.playClick();
                          updateConfig(prev => ({
                            ...prev,
                            tools: { ...prev.tools, [tool.name]: !isEnabled }
                          }));
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.75rem',
                          padding: '0.85rem 1rem',
                          borderRadius: '10px',
                          border: isEnabled ? '1px solid rgba(13, 148, 136, 0.4)' : '1px dashed var(--border)',
                          background: isEnabled ? 'rgba(13, 148, 136, 0.04)' : 'var(--thead-bg)',
                          cursor: 'pointer'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isEnabled}
                          onChange={(e) => {
                            e.stopPropagation();
                            sfx.playClick();
                            updateConfig(prev => ({
                              ...prev,
                              tools: { ...prev.tools, [tool.name]: e.target.checked }
                            }));
                          }}
                          style={{ width: '18px', height: '18px', accentColor: 'var(--brand-teal)', cursor: 'pointer' }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{tool.label} ({tool.name})</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{tool.desc}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: VOICE & SPEECH */}
          {/* ============================================================== */}
          {activeTab === 'voice' && (
            <div className="card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Volume2 size={22} color="var(--brand-teal)" /> الصوت البشري والنطق السعودي التفاعلي
                </h3>
                <p style={{ margin: '0.3rem 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  محرك توليد الكلام البشري فائق الدقة (Groq Orpheus Saudi Neural + Microsoft Natural Online) لجمعية تراؤف.
                </p>
              </div>

              {/* Status Banner: Groq Orpheus Terms Acceptance */}
              {ttsTermsRequired && (
                <div style={{
                  background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(15, 23, 42, 0.7) 100%)',
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  borderRadius: '14px',
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#f59e0b', fontWeight: 800, fontSize: '0.98rem' }}>
                    <Sparkles size={20} /> تفعيل الصوت البشري فائق الواقعية (CanopyLabs Orpheus)
                  </div>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text)', lineHeight: 1.6 }}>
                    نموذج <strong>CanopyLabs Orpheus</strong> هو نموذج صوت بشري استوديو حقيقي مسجل من متحدثين سعوديين. يتطلب حساب Groq قبول شروط ترخيص النموذج لمرة واحدة فقط (تستغرق ثانيتين):
                  </p>
                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <a
                      href="https://console.groq.com/playground?model=canopylabs%2Forpheus-arabic-saudi"
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-primary"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        textDecoration: 'none',
                        background: '#f59e0b',
                        color: '#000',
                        fontWeight: 800,
                        padding: '0.55rem 1rem',
                        borderRadius: '8px'
                      }}
                    >
                      فتح صفحة قبول الشروط في Groq ↗
                    </a>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        sessionStorage.removeItem('traouf_tts_groq_state');
                        setTtsTermsRequired(false);
                        handleTestVoiceSample('يا هلا والله، تم تفعيل الصوت بنجاح.');
                      }}
                      style={{ border: '1px solid var(--border)', fontSize: '0.82rem', padding: '0.55rem 0.9rem' }}
                    >
                      تم القبول، اختبر الصوت الآن 🔄
                    </button>
                  </div>
                </div>
              )}

              {/* Browser Neural Voices Recommendation Banner */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(13, 148, 136, 0.08) 0%, rgba(30, 41, 59, 0.4) 100%)',
                border: '1px solid rgba(13, 148, 136, 0.3)',
                borderRadius: '12px',
                padding: '1rem 1.25rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.85rem'
              }}>
                <span style={{ fontSize: '1.6rem' }}>💎</span>
                <div style={{ fontSize: '0.82rem', color: 'var(--text)', lineHeight: 1.55 }}>
                  <strong>نصيحة لصوت بشري فوري:</strong> متصفح <strong>Microsoft Edge</strong> يتضمن تلقائياً وبشكل مجاني أصوات <strong>Microsoft Hamed Online (Natural)</strong> و <strong>Zariyah Online (Natural)</strong> البشرية الفائقة، وتعمل فيه دون أي روبوتات أو إعدادات.
                </div>
              </div>

              {/* Enable voice toggle */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'var(--thead-bg)',
                padding: '1rem 1.25rem',
                borderRadius: '12px',
                border: '1px solid var(--border)'
              }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>تفعيل النطق الصوتي التلقائي</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>قراءة إجابات الذكاء الاصطناعي صوتياً باللهجة السعودية المحددة</div>
                </div>
                <input
                  type="checkbox"
                  checked={config.voice?.enabled || false}
                  onChange={e => updateConfig(prev => ({ ...prev, voice: { ...prev.voice, enabled: e.target.checked } }))}
                  style={{ width: '22px', height: '22px', accentColor: 'var(--brand-teal)', cursor: 'pointer' }}
                />
              </div>

              {/* Diagnostic banner for audio engine status */}
              {(() => {
                const engine = detectBrowserAudioEngine(config);
                return (
                  <div style={{
                    background: engine.isNatural ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.09)',
                    border: `1px solid ${engine.isNatural ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.35)'}`,
                    borderRadius: '14px',
                    padding: '1.1rem 1.4rem',
                    fontSize: '0.88rem',
                    lineHeight: 1.65
                  }}>
                    <div style={{
                      fontWeight: 800,
                      color: engine.isNatural ? '#10b981' : '#f59e0b',
                      marginBottom: '0.5rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem'
                    }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.95rem' }}>
                        <Sparkles size={18} /> المحرك الصوتي النشط: {engine.name}
                      </span>
                      <span style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        background: engine.isNatural ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.18)',
                        padding: '0.2rem 0.6rem',
                        borderRadius: '6px'
                      }}>
                        {engine.badge}
                      </span>
                    </div>

                    {engine.type === 'piper-wasm' ? (
                      <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                        ✅ يعمل الآن محرك <strong>Piper Neural WASM</strong> المجاني ومفتوح المصدر من GitHub مباشرة داخل متصفحك (بدون مفتاح API وبدون صوت آلي)، مع دعم كامل لتحميل الملفات الصوتية. ولجودة سعودية فائقة إضافية يمكنك أيضاً فتح المنصة في <strong>Microsoft Edge</strong> لأصوات <em>Hamed / Zariyah Natural</em> المجانية، أو إضافة مفتاح Groq/OpenAI أدناه.
                      </div>
                    ) : (
                      <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                        🎉 نظامك الصوتي مهيأ ويعمل الآن بمحرك بشري عصبي عالي الواقعية. يمكنك الاستماع واختيار أي من الشخصيات العشر أدناه أو استخدام أداة تحويل النص إلى كلام المجانية بالأسفل.
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Free Voice Library Showcase Banner */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(13, 148, 136, 0.08) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                borderRadius: '16px',
                padding: '1.25rem 1.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.85rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#10b981', fontWeight: 800, fontSize: '1rem' }}>
                    <Volume2 size={20} /> مكتبة الأصوات المجانية المعتمدة (Free Voice Soundbank & EasySpeech)
                  </div>
                  <span style={{ background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', fontSize: '0.75rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '12px' }}>
                    مفعلة وتعمل مجاناً 100%
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                  <div style={{ background: 'var(--card-bg)', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid var(--border)' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--brand-teal)', marginBottom: '0.2rem' }}>
                      🎙️ مكتبة الاستوديو البشري (10 أصوات)
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      تسجيلات استوديو بشرية سعودية 100% عالية النقاء لجميع الشخصيات واللهجات بدون استهلاك حصص.
                    </div>
                  </div>
                  <div style={{ background: 'var(--card-bg)', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid var(--border)' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: '#0ea5e9', marginBottom: '0.2rem' }}>
                      🌐 مكتبة EasySpeech 2.x المفتوحة
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      إدارة ذكية لأصوات المتصفح، تمايز النبرات، ودعم الأصوات السحابية الطبيعية دون انقطاع.
                    </div>
                  </div>
                  <div style={{ background: 'var(--card-bg)', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid var(--border)' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: '#8b5cf6', marginBottom: '0.2rem' }}>
                      ⚡ توليد مباشر ذكي (Groq Neural)
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      تحويل نصوص الردود الحية إلى صوت سعودي أصيل مع ذاكرة تخزين مؤقت فورية (Cache).
                    </div>
                  </div>
                </div>
              </div>

              {/* Voice Engine Selector + Free GitHub TTS Studio Tool */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.1) 0%, rgba(16, 185, 129, 0.08) 100%)',
                border: '1px solid rgba(14, 165, 233, 0.35)',
                borderRadius: '16px',
                padding: '1.25rem 1.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--brand-teal)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Volume2 size={20} /> أداة تحويل النص إلى كلام مجاناً (Free TTS Studio)
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      اكتب أي نص عربي واستمع إليه فوراً أو حمّله كملف صوتي مجاناً عبر محرك GitHub المفتوح المصدر أو السحاب.
                    </div>
                  </div>
                  <select
                    value={config.voice?.engine || 'auto'}
                    onChange={e => updateConfig(prev => ({ ...prev, voice: { ...prev.voice, engine: e.target.value } }))}
                    style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--card-bg)', color: 'var(--text)', fontSize: '0.82rem', fontWeight: 700 }}
                    title="اختر محرك تحويل النص إلى كلام"
                  >
                    <option value="auto">🤖 تلقائي ذكي (الأفضل جودةً تلقائياً)</option>
                    <option value="piper-wasm">🆓 Piper Neural WASM (مجاني من GitHub بكل المتصفحات)</option>
                    <option value="edge-natural">🌐 Microsoft Edge Natural Online (مجاني داخل Edge)</option>
                    <option value="groq">🇸🇦 Groq Orpheus السعودي (بشري استوديو)</option>
                    <option value="openai">💎 OpenAI TTS-1 (يتطلب مفتاحك)</option>
                  </select>
                </div>

                <textarea
                  rows={3}
                  value={ttsInput}
                  onChange={e => setTtsInput(e.target.value)}
                  placeholder="اكتب أو الصق أي نص عربي هنا لتحويله إلى كلام طبيعي أو تحميله كملف صوتي..."
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--card-bg)', color: 'var(--text)', fontSize: '0.88rem', resize: 'vertical' }}
                />

                {ttsInput.trim() && (
                  <div
                    data-testid="tts-diacritics-preview"
                    style={{
                      padding: '0.6rem 0.8rem',
                      borderRadius: '10px',
                      background: 'var(--card-bg)',
                      border: '1px dashed var(--brand-teal)',
                      fontSize: '0.8rem',
                      lineHeight: 1.7,
                      color: 'var(--text)'
                    }}
                  >
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--brand-teal)', marginBottom: '0.2rem' }}>
                      النص المُشكَّل المرسل لمحرك النطق:
                    </div>
                    <div>{cleanTextForSpeech(ttsInput)}</div>
                  </div>
                )}

                {ttsProgress && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--brand-teal)', fontWeight: 700 }}>
                    {ttsProgress.stage === 'downloading'
                      ? `⏳ جاري تحميل نموذج الصوت العربي المجاني (${PIPER_ARABIC_VOICE_ID}) لأول مرة: ${ttsProgress.pct}% (يُحفظ في جهازك تلقائياً)...`
                      : '🎙️ جاري توليد الصوت العربي العصبي...'}
                    <div style={{ height: '6px', background: 'var(--border)', borderRadius: '4px', overflow: 'hidden', marginTop: '4px' }}>
                      <div style={{ width: `${ttsProgress.pct}%`, height: '100%', background: 'linear-gradient(90deg, var(--brand-teal), #10b981)', transition: 'width 0.2s' }} />
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleSpeakExactText(ttsInput, 'tts_tool')}
                    style={{ padding: '0.55rem 1.25rem', fontSize: '0.85rem', fontWeight: 800 }}
                  >
                    {speakingKey === 'tts_tool' ? <><Pause size={15} /> إيقاف القراءة</> : <><Play size={15} /> قراءة النص الآن</>}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      sfx.playClick();
                      setTtsInput(prev => addArabicTashkeel(prev, { mode: 'display' }));
                      if (showToast) showToast('✨ تم وضع الحركات تلقائياً (عُهْدَة / عُهَد)');
                    }}
                    style={{ border: '1px solid var(--accent-blue, #0ea5e9)', color: 'var(--accent-blue, #0ea5e9)', padding: '0.55rem 1rem', fontSize: '0.83rem', fontWeight: 700 }}
                  >
                    ✨ وضع الحركات تلقائياً (عُهْدَة / عُهَد)
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={ttsDownloading}
                    onClick={handleDownloadTTSAudio}
                    style={{ border: '1px solid var(--brand-teal)', color: 'var(--brand-teal)', padding: '0.55rem 1.1rem', fontSize: '0.84rem', fontWeight: 700 }}
                  >
                    {ttsDownloading ? '⏳ جاري التوليد...' : '📥 تحميل كملف صوتي'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleStopAllVoice}
                    style={{ border: '1px solid var(--border)', padding: '0.55rem 0.9rem', fontSize: '0.82rem' }}
                  >
                    ⏹️ إيقاف أي صوت
                  </button>
                </div>
              </div>

              {/* Open-Source GitHub Voice Libraries Catalog */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.65rem' }}>
                {OPEN_SOURCE_TTS_CATALOG.map(lib => (
                  <a
                    key={lib.id}
                    href={lib.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      textDecoration: 'none',
                      color: 'inherit',
                      background: 'var(--thead-bg)',
                      border: '1px solid var(--border)',
                      borderRadius: '12px',
                      padding: '0.75rem 0.9rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                      <strong style={{ fontSize: '0.82rem', color: 'var(--brand-teal)' }}>{lib.name}</strong>
                      <span style={{ fontSize: '0.62rem', fontWeight: 800, padding: '1px 6px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.16)', color: '#10b981', whiteSpace: 'nowrap' }}>
                        {lib.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text)' }}>{lib.arabic}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>{lib.desc}</div>
                    <div style={{ fontSize: '0.66rem', color: '#38bdf8', fontFamily: 'monospace', marginTop: '2px' }}>github.com/{lib.repo} ↗</div>
                  </a>
                ))}
              </div>

              {/* Voice Personas */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <label style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0 }}>
                    شخصية الصوت البشري (10 أصوات سعودية متنوعة)
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--brand-teal)', fontWeight: 700, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={autoTuneOnVoice}
                      onChange={e => {
                        setAutoTuneOnVoice(e.target.checked);
                        try { localStorage.setItem('traouf_auto_tune_voice', String(e.target.checked)); } catch { /* ignore */ }
                      }}
                      style={{ accentColor: 'var(--brand-teal)' }}
                    />
                    ضبط إعدادات المساعد تلقائياً عند اختيار الصوت
                  </label>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
                  {VOICES.map(v => {
                    const isSelected = (config.voice?.voiceId || 'fahad') === v.id;
                    return (
                      <div
                        key={v.id}
                        onClick={() => {
                          sfx.playClick();
                          if (autoTuneOnVoice && ASSISTANT_PRESETS[v.id]) {
                            handleSelectAssistantPreset(v.id, true);
                          } else {
                            updateConfig(prev => ({ ...prev, voice: { ...prev.voice, voiceId: v.id } }));
                            handleTestPersonaVoice(v.id);
                          }
                        }}
                        style={{
                          padding: '1.1rem',
                          borderRadius: '12px',
                          border: isSelected ? '2px solid var(--brand-teal)' : '1px solid var(--border)',
                          background: isSelected ? 'rgba(13, 148, 136, 0.08)' : 'var(--card-bg)',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between'
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                            <span style={{ fontWeight: 800, fontSize: '1rem', color: isSelected ? 'var(--brand-teal)' : 'var(--text)' }}>{v.label}</span>
                            <div style={{ display: 'flex', gap: '0.35rem' }}>
                              <span style={{ fontSize: '0.68rem', color: 'var(--brand-teal)', background: 'rgba(13, 148, 136, 0.1)', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 700 }}>
                                {v.gender}
                              </span>
                              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', background: 'var(--thead-bg)', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 600 }}>
                                {v.tone}
                              </span>
                            </div>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>{v.desc}</div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTestPersonaVoice(v.id);
                          }}
                          style={{
                            marginTop: '0.75rem',
                            background: 'transparent',
                            border: '1px dashed var(--border)',
                            borderRadius: '8px',
                            padding: '0.35rem 0.5rem',
                            fontSize: '0.74rem',
                            color: 'var(--brand-teal)',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.35rem',
                            width: '100%',
                            transition: 'all 0.2s'
                          }}
                        >
                          <Volume2 size={13} /> استمع لصوت {v.label}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custom Groq API Key (Optional for dedicated Orpheus quota) */}
              <div style={{ background: 'var(--thead-bg)', padding: '1rem 1.25rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  مفتاح Groq API مخصص للصوت السحابي (Groq Orpheus Saudi)
                </label>
                <input
                  type="password"
                  placeholder="gsk_..."
                  value={config.voice?.groqKey || ''}
                  onChange={e => updateConfig(prev => ({ ...prev, voice: { ...prev.voice, groqKey: e.target.value } }))}
                  style={{ width: '100%', padding: '0.65rem 0.9rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.85rem' }}
                />
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                  يمكنك الحصول على مفتاح مجاني فوري من console.groq.com لضمان حصة استوديو صوتية خاصة غير مشتركة.
                </div>
              </div>

              {/* Custom OpenAI TTS Key (Optional) */}
              <div style={{ background: 'var(--thead-bg)', padding: '1rem 1.25rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  مفتاح OpenAI اختياري للصوت البشري (OpenAI TTS-1)
                </label>
                <input
                  type="password"
                  placeholder="sk-proj-..."
                  value={config.voice?.openaiKey || ''}
                  onChange={e => updateConfig(prev => ({ ...prev, voice: { ...prev.voice, openaiKey: e.target.value } }))}
                  style={{ width: '100%', padding: '0.65rem 0.9rem', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.85rem' }}
                />
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                  في حال إدخال مفتاح OpenAI، سيستخدم النظام نموذج `tts-1` فائق الواقعية مباشرةً.
                </div>
              </div>

              {/* Speech Rate Slider */}
              <div style={{ background: 'var(--thead-bg)', padding: '1rem 1.25rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <label style={{ fontSize: '0.88rem', fontWeight: 700, margin: 0 }}>
                    سرعة النطق الصوتي: <strong>{config.voice?.rate || 0.95}x</strong>
                  </label>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {(config.voice?.rate || 0.95) < 0.95 ? 'هادئ ومتأنٍ' : (config.voice?.rate || 0.95) <= 1.05 ? 'سرعة طبيعية مريحة' : 'سريع وحيوي'}
                  </span>
                </div>
                <input
                  type="range"
                  min="0.8"
                  max="1.3"
                  step="0.05"
                  value={config.voice?.rate || 0.95}
                  onChange={e => updateConfig(prev => ({ ...prev, voice: { ...prev.voice, rate: parseFloat(e.target.value) } }))}
                  style={{ width: '100%', accentColor: 'var(--brand-teal)', cursor: 'pointer' }}
                />
              </div>

              {/* Test Audio Button & Indicator */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleTestVoiceSample()}
                  disabled={audioTesting}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.75rem 1.75rem',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <Volume2 size={18} /> {audioTesting ? 'جاري نطق العينة الصوتية...' : 'تشغيل عينة من الصوت المختار'}
                </button>

                {activeVoiceEngine && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--brand-teal)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <CheckCircle size={15} />
                    {activeVoiceEngine === 'human-studio-hd' && 'المشغل: تسجيل استوديو بشري نقي 100% (مكتبة الأصوات المجانية)'}
                    {activeVoiceEngine === 'groq-orpheus-saudi' && 'المشغل: Groq Orpheus السعودي (بشري استوديو)'}
                    {activeVoiceEngine === 'easyspeech-natural' && 'المشغل: Microsoft Edge Natural Online (عصبي سحابي مجاني)'}
                    {activeVoiceEngine === 'piper-wasm' && 'المشغل: Piper Neural WASM (مجاني ومفتوح المصدر من GitHub)'}
                    {activeVoiceEngine === 'openai-neural' && 'المشغل: OpenAI TTS-1 (بشري فائق الدقة)'}
                    {activeVoiceEngine === 'browser-natural' && 'المشغل: مشغل الصوت الطبيعي المحسن'}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: KNOWLEDGE BASE & REGULATIONS */}
          {/* ============================================================== */}
          {activeTab === 'knowledge' && (
            <div className="card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <FileText size={22} color="var(--brand-teal)" /> قاعدة المعرفة واللوائح التنظيمية
                </h3>
                <p style={{ margin: '0.3rem 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  إرفاق المستندات واللوائح والأسئلة الشائعة المعتمدة لتضمينها لحظياً في سياق الذكاء الاصطناعي.
                </p>
              </div>

              {/* Hidden File Input */}
              <input
                ref={fileUploadRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xlsx,.xls,.csv,.txt,.json"
                style={{ display: 'none' }}
                onChange={handleFileUpload}
              />

              {/* Interactive File Upload Area */}
              <div
                onClick={() => {
                  if (fileUploadRef.current) fileUploadRef.current.click();
                }}
                style={{
                  border: '2px dashed var(--brand-teal)',
                  padding: '2rem',
                  borderRadius: '14px',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  background: 'rgba(13, 148, 136, 0.04)',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(13, 148, 136, 0.08)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(13, 148, 136, 0.04)'}
              >
                <Upload size={38} color="var(--brand-teal)" style={{ marginBottom: '0.75rem' }} />
                <h4 style={{ margin: '0 0 0.3rem', color: 'var(--text)', fontSize: '1.05rem', fontWeight: 800 }}>
                  انقر هنا لاختيار لوائح وسياسات إضافية (PDF / Excel / Word / TXT)
                </h4>
                <p style={{ margin: 0, fontSize: '0.82rem' }}>
                  يقوم الذكاء الاصطناعي بقراءة الملفات ودمج محتواها ضمن الإجابات والتحليلات الرسمية.
                </p>
              </div>

              {/* Direct Policy / Regulation Text Entry */}
              <div style={{ background: 'var(--thead-bg)', padding: '1.25rem', borderRadius: '14px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <FileText size={18} color="var(--brand-teal)" /> إضافة لائحة أو قاعدة معرفية نصية مباشرة (يقرؤها المساعد فوراً)
                </h4>
                <input
                  type="text"
                  placeholder="عنوان اللائحة أو السياسة (مثال: سياسة استبدال الأجهزة التقنية)"
                  value={newDocTitle}
                  onChange={e => setNewDocTitle(e.target.value)}
                  style={{ padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.88rem' }}
                />
                <textarea
                  rows={3}
                  placeholder="اكتب أو الصق نص اللائحة أو التعليمات كاملة ليحفظها المساعد ويعتمدها في إجاباته وقراءته الصوتية..."
                  value={newDocContent}
                  onChange={e => setNewDocContent(e.target.value)}
                  style={{ padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.88rem', resize: 'vertical' }}
                />
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleAddCustomDoc}
                    style={{ fontSize: '0.84rem', padding: '0.5rem 1.2rem' }}
                  >
                    <Plus size={16} /> حفظ اللائحة في قاعدة المعرفة
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => handleSpeakExactText(`${newDocTitle}. ${newDocContent}`, 'new_doc_preview')}
                    style={{ border: '1px solid var(--brand-teal)', color: 'var(--brand-teal)', fontSize: '0.82rem', padding: '0.5rem 1rem' }}
                  >
                    <Volume2 size={15} /> {speakingKey === 'new_doc_preview' ? 'إيقاف القراءة' : 'قراءة النص صوتياً'}
                  </button>
                </div>
              </div>

              {/* Custom Uploaded Files List */}
              {config.knowledge?.docs?.length > 0 && (
                <div>
                  <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800 }}>المستندات واللوائح المحفوظة ({config.knowledge.docs.length}):</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    {config.knowledge.docs.map(doc => {
                      const isExpanded = expandedDocId === doc.id;
                      const docKey = `doc_${doc.id}`;
                      return (
                        <div
                          key={doc.id}
                          style={{
                            padding: '0.85rem 1rem',
                            background: 'var(--card-bg)',
                            border: '1px solid var(--border)',
                            borderRadius: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.6rem'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                              <File size={18} color="var(--brand-teal)" />
                              <div>
                                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{doc.title}</div>
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                  {(doc.content || '').length.toLocaleString()} حرف مقروء • {doc.size} • {doc.uploadedAt}
                                </div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => handleSpeakExactText(`${doc.title}. ${doc.content}`, docKey)}
                                style={{ border: '1px solid var(--brand-teal)', color: 'var(--brand-teal)', padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}
                              >
                                <Volume2 size={14} /> {speakingKey === docKey ? 'إيقاف' : 'قراءة'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                                style={{ border: '1px solid var(--border)', padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}
                              >
                                {isExpanded ? 'إخفاء النص' : 'عرض / تعديل'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => handleRemoveDoc(doc.id)}
                                style={{ color: '#ef4444', padding: '0.3rem 0.6rem', fontSize: '0.76rem' }}
                                title="حذف المستند"
                              >
                                <Trash2 size={14} /> حذف
                              </button>
                            </div>
                          </div>
                          {isExpanded && (
                            <textarea
                              rows={5}
                              value={doc.content || ''}
                              onChange={e => handleUpdateDocContent(doc.id, e.target.value)}
                              style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.82rem', lineHeight: 1.6, resize: 'vertical' }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Interactive FAQ Builder */}
              <div style={{ background: 'var(--thead-bg)', padding: '1.25rem', borderRadius: '14px', border: '1px solid var(--border)' }}>
                <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <HelpCircle size={18} color="var(--brand-teal)" /> إضافة أسئلة وأجوبة شائعة معتمدة (Custom FAQs)
                </h4>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <input
                    type="text"
                    placeholder="السؤال المعتمد (مثال: متى يتم إخلاء طرف الموظف من العهد؟)"
                    value={newFaqQ}
                    onChange={e => setNewFaqQ(e.target.value)}
                    style={{ padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.88rem' }}
                  />
                  <textarea
                    rows={2}
                    placeholder="الإجابة المعتمدة الرسمية..."
                    value={newFaqA}
                    onChange={e => setNewFaqA(e.target.value)}
                    style={{ padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.88rem', resize: 'vertical' }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleAddFaq}
                    style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', padding: '0.5rem 1.25rem' }}
                  >
                    <Plus size={16} /> إضافة السؤال لقاعدة المعرفة
                  </button>
                </div>

                {config.knowledge?.faqs?.length > 0 && (
                  <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>الأسئلة المعتمدة الحالية:</div>
                    {config.knowledge.faqs.map((faq, idx) => (
                      <div key={idx} style={{ background: 'var(--card-bg)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <strong style={{ fontSize: '0.85rem', color: 'var(--brand-teal)' }}>س: {faq.q}</strong>
                          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>ج: {faq.a}</p>
                        </div>
                        <div style={{ display: 'flex', gap: '0.3rem' }}>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => handleSpeakExactText(`سؤال: ${faq.q}. الجواب: ${faq.a}`, `faq_${idx}`)}
                            style={{ color: 'var(--brand-teal)', padding: '0.2rem 0.45rem', fontSize: '0.74rem' }}
                            title="قراءة السؤال والجواب صوتياً"
                          >
                            <Volume2 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => handleRemoveFaq(idx)}
                            style={{ color: '#ef4444', padding: '0.2rem 0.4rem' }}
                            title="حذف السؤال"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Built-in System Regulations */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h4 style={{ margin: '0.5rem 0 0', fontSize: '0.95rem', fontWeight: 800 }}>اللوائح المدمجة بالنظام تلقائياً:</h4>
                {BUILTIN_REGULATIONS.map((reg, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', padding: '0.75rem 1rem', background: 'var(--thead-bg)', borderRadius: '8px', fontSize: '0.85rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <CheckCircle size={16} color="#10b981" />
                      <span>{reg.title}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => handleSpeakExactText(`${reg.title}. ${reg.text}`, `builtin_${i}`)}
                      style={{ color: 'var(--brand-teal)', fontSize: '0.75rem', padding: '0.25rem 0.6rem', border: '1px solid var(--border)' }}
                    >
                      <Volume2 size={13} /> {speakingKey === `builtin_${i}` ? 'إيقاف' : 'قراءة'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 5: ANALYTICS & SECURITY */}
          {/* ============================================================== */}
          {activeTab === 'analytics' && (
            <div className="card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Activity size={22} color="var(--brand-teal)" /> سجل الأداء ومصفوفة الأمان
                </h3>
                <p style={{ margin: '0.3rem 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  إحصاءات استدعاء المساعد وسرعة الاستجابة وسياسات أمان وخصوصية البيانات.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                <div style={{ background: 'var(--thead-bg)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>إجمالي الاستفسارات</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--brand-teal)' }}>{usageStats.total || 0}</div>
                </div>
                <div style={{ background: 'var(--thead-bg)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>نسبة النجاح</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10b981' }}>
                    {usageStats.total ? Math.round((usageStats.ok / usageStats.total) * 100) : 100}%
                  </div>
                </div>
                <div style={{ background: 'var(--thead-bg)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>متوسط سرعة الرد</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#38bdf8' }}>{usageStats.avgMs || 780} <span style={{ fontSize: '0.75rem' }}>مللي ثانية</span></div>
                </div>
              </div>

              {/* Interactive Security Toggles */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h4 style={{ margin: '0.25rem 0', fontSize: '0.95rem', fontWeight: 800 }}>خيارات الأمان والخصوصية:</h4>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1rem', background: 'var(--thead-bg)', borderRadius: '10px', border: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>تسجيل سجل الاستخدام والمحادثات محلياً</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>حفظ الإحصاءات في التخزين المحلي لتحليل الأداء</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.security?.logInteractions !== false}
                    onChange={e => updateConfig(prev => ({ ...prev, security: { ...prev.security, logInteractions: e.target.checked } }))}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--brand-teal)', cursor: 'pointer' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1rem', background: 'var(--thead-bg)', borderRadius: '10px', border: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>إخفاء وتشفير البيانات الشخصية الحساسة (PII Masking)</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>حجب أرقام الهويات الوطنية والرواتب في المحادثات</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.security?.maskPII !== false}
                    onChange={e => updateConfig(prev => ({ ...prev, security: { ...prev.security, maskPII: e.target.checked } }))}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--brand-teal)', cursor: 'pointer' }}
                  />
                </div>
              </div>

              {/* Clear Log Action */}
              <div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleClearUsage}
                  style={{ border: '1px solid #ef4444', color: '#ef4444', fontSize: '0.85rem' }}
                >
                  <Trash2 size={16} /> تفريغ سجل المحادثات والتحليلات
                </button>
              </div>

              <div style={{ background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '1.25rem', borderRadius: '12px' }}>
                <h4 style={{ margin: '0 0 0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#10b981' }}>
                  <ShieldCheck size={18} /> السياسات الصارمة المطبقة تلقائياً
                </h4>
                <ul style={{ margin: 0, paddingRight: '1.25rem', fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <li>تشفير تام لجميع المحادثات عبر بروتوكول TLS آمن ومطابق للمواصفات السعودية.</li>
                  <li>امتثال كامل لصلاحيات المستخدم (Role-Based Access Control) ولا يمكن التعديل عبر الشات.</li>
                  <li>حجب أي معلومات سرية أو كلمات مرور في سياق المحادثة.</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* ============================================================== */}
        {/* RIGHT COLUMN: INTERACTIVE LIVE PLAYGROUND */}
        {/* ============================================================== */}
        <div className="card" style={{
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          height: '700px',
          background: 'var(--card-bg)',
          borderRadius: '18px',
          border: '1px solid var(--border)',
          boxShadow: '0 10px 30px -10px rgba(0,0,0,0.2)',
          position: 'sticky',
          top: '1rem'
        }}>
          {/* Playground Header */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid var(--border)',
            paddingBottom: '0.75rem',
            marginBottom: '0.75rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' }}></div>
              <strong style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <span>{config.appearance?.icon || '🤖'}</span> معاينة تفاعلية حية
              </strong>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
              onClick={() => setPreviewHistory([
                { role: 'assistant', content: 'يا هلا ومسهلا! أنا مستشارك الذكي بجمعية تراؤف. آمرني، وش تبي تعرف عن الأصول والعُهَد والمستودع اليوم؟ 😊' }
              ])}
              title="تفريغ شاشة المعاينة"
            >
              مسح
            </button>
          </div>

          {/* Quick Saudi Prompts (tailored to active assistant + KB test) */}
          <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '0.5rem', marginBottom: '0.5rem' }}>
            {[
              ...((config.quickPrompts && config.quickPrompts.length > 0)
                ? config.quickPrompts
                : ['كم الأصول الثابتة وقيمتها؟', 'مين أكثر موظف عنده عُهَد؟', 'وش وضع المستودع والنواقص؟']),
              'اشرح لي اللوائح المضافة في قاعدة المعرفة'
            ].map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSendPlaygroundMessage(p)}
                style={{
                  whiteSpace: 'nowrap',
                  fontSize: '0.72rem',
                  padding: '0.3rem 0.6rem',
                  borderRadius: '12px',
                  background: 'var(--thead-bg)',
                  border: '1px solid var(--border)',
                  color: 'var(--brand-teal)',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                {p}
              </button>
            ))}
          </div>

          {/* Messages scroll box */}
          <div
            ref={chatScrollRef}
            style={{
              flex: 1,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              padding: '0.5rem',
              background: 'var(--bg)',
              borderRadius: '12px',
              border: '1px solid var(--border)'
            }}
          >
            {previewHistory.map((msg, idx) => {
              const isBot = msg.role === 'assistant';
              return (
                <div
                  key={idx}
                  style={{
                    alignSelf: isBot ? 'flex-start' : 'flex-end',
                    maxWidth: '88%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem'
                  }}
                >
                  <div style={{
                    background: isBot ? 'var(--card-bg)' : 'linear-gradient(135deg, var(--brand-teal), #0284c7)',
                    color: isBot ? 'var(--text)' : 'white',
                    padding: '0.75rem 0.9rem',
                    borderRadius: isBot ? '0 14px 14px 14px' : '14px 14px 0 14px',
                    fontSize: '0.84rem',
                    lineHeight: 1.5,
                    border: isBot ? '1px solid var(--border)' : 'none',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.05)'
                  }}>
                    {msg.content}
                  </div>
                  <div style={{ display: 'flex', justifyContent: isBot ? 'space-between' : 'flex-end', alignItems: 'center', gap: '0.4rem', padding: '0 0.3rem' }}>
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                      {isBot ? `${config.appearance?.icon || '🤖'} ${config.name || 'تراؤف AI'}` : 'أنت'}
                    </span>
                    {isBot && (
                      <button
                        type="button"
                        onClick={() => handleSpeakExactText(msg.content, `msg_${idx}`)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: speakingKey === `msg_${idx}` ? '#ef4444' : 'var(--brand-teal)',
                          cursor: 'pointer',
                          padding: '1px 4px',
                          fontSize: '0.68rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '2px',
                          fontWeight: 700
                        }}
                        title="استمع للرد صوتياً"
                      >
                        <Volume2 size={12} /> {speakingKey === `msg_${idx}` ? 'إيقاف' : 'استمع'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {isPreviewTyping && (
              <div style={{ alignSelf: 'flex-start', background: 'var(--card-bg)', padding: '0.6rem 0.9rem', borderRadius: '0 12px 12px 12px', border: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--brand-teal)' }}>
                جاري التفكير وصياغة الرد باللهجة السعودية...
              </div>
            )}
          </div>

          {/* Response metadata pill */}
          {lastMeta && (
            <div style={{ marginTop: '0.4rem', fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', padding: '0 0.2rem' }}>
              <span>⏱️ {lastMeta.ms}ms • {lastMeta.model?.split('/')[1] || lastMeta.model}</span>
              {lastMeta.tools?.length > 0 && <span>🔧 {lastMeta.tools.join(', ')}</span>}
            </div>
          )}

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendPlaygroundMessage();
            }}
            style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}
          >
            <input
              type="text"
              placeholder="اكتب رسالة لتجربة الرد واللهجة..."
              value={previewInput}
              onChange={e => setPreviewInput(e.target.value)}
              style={{
                flex: 1,
                padding: '0.6rem 0.8rem',
                borderRadius: '10px',
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                color: 'var(--text)',
                fontSize: '0.85rem',
                outline: 'none'
              }}
            />
            <button
              type="submit"
              disabled={isPreviewTyping}
              className="btn btn-primary"
              style={{ padding: '0.6rem 1rem', fontSize: '0.85rem', fontWeight: 700 }}
            >
              إرسال
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}