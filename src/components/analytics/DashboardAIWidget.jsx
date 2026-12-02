import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Bot, X, Send, RefreshCw } from 'lucide-react';
import { analyzeDashboardWithAI } from '../../services/api';
import './DashboardAIWidget.css';

const DashboardAIWidget = ({
  metrics,
  billingForecast,
  patientsForecast,
  timeframe
}) => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);

  const requestSeqRef = useRef(0);
  const msgCounterRef = useRef(0);
  const bodyEndRef = useRef(null);
  const messagesRef = useRef(messages);
  const prevLangRef = useRef(i18n.language);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const nextId = () => {
    msgCounterRef.current += 1;
    return `da-msg-${msgCounterRef.current}`;
  };

  const buildLocalFallback = useCallback((customQuestion = '') => {
    const isEn = i18n.language === 'en';
    const topDiag = metrics?.diseases?.[0];
    const topDept = metrics?.departments?.reduce(
      (max, cur) => (cur.utilizationRate > (max?.utilizationRate || 0) ? cur : max),
      metrics?.departments?.[0]
    );
    const totalPatients = metrics?.totalPatients || 0;
    const bpjsShare = metrics?.bpjsShare ?? 68;
    const followUpRate = metrics?.followUpRate ?? 64;
    const urgentCount = metrics?.urgentAlertsCount || 0;
    const billingM = ((metrics?.totalBillingIDR || 0) / 1000000).toFixed(1);
    const revCur = billingForecast?.current_value;
    const revFcst = billingForecast?.after_hours_forecast;
    const patCur = patientsForecast?.current_value;
    const patFcst = patientsForecast?.after_hours_forecast;

    const highlights = [];
    if (topDiag) {
      highlights.push(
        isEn
          ? `Top diagnosis: ${topDiag.name} (${topDiag.count} cases)`
          : `Diagnosis terbanyak: ${topDiag.name} (${topDiag.count} kasus)`
      );
    }
    if (topDept) {
      highlights.push(
        isEn
          ? `Highest clinic load: ${topDept.name} (${topDept.utilizationRate}%)`
          : `Beban poli tertinggi: ${topDept.name} (${topDept.utilizationRate}%)`
      );
    }
    highlights.push(
      isEn
        ? `BPJS share: ${bpjsShare}% | ER Triage: ${urgentCount}`
        : `Porsi BPJS: ${bpjsShare}% | Triase UGD: ${urgentCount}`
    );

    const revNote =
      revCur !== undefined && revFcst !== undefined
        ? isEn
          ? ` Revenue is projected from ${revCur.toFixed(2)}M to ${revFcst.toFixed(2)}M IDR.`
          : ` Pendapatan diproyeksikan dari ${revCur.toFixed(2)} Jt ke ${revFcst.toFixed(2)} Jt IDR.`
        : '';
    const patNote =
      patCur !== undefined && patFcst !== undefined
        ? isEn
          ? ` Visits move from ${patCur.toFixed(1)} to ${patFcst.toFixed(1)}.`
          : ` Kunjungan diprediksi dari ${patCur.toFixed(1)} ke ${patFcst.toFixed(1)}.`
        : '';

    const trimmedQ = (customQuestion || '').trim();
    if (trimmedQ) {
      if (/bpjs|klaim|claim|asuransi|insurance|penjamin|jaminan|coverage|payer/i.test(trimmedQ)) {
        const nonBpjs = Math.max(0, 100 - Number(bpjsShare));
        const bpjsBilling = (Number(billingM) * (Number(bpjsShare) / 100)).toFixed(1);
        return {
          summary: isEn
            ? `BPJS covers ${bpjsShare}% of visits (~Rp ${bpjsBilling}M of Rp ${billingM}M total billing across ${totalPatients} patients), while ${nonBpjs}% comes from private/out-of-pocket payers. Follow-up adherence stands at ${Number(followUpRate).toFixed(1)}%.`
            : `Porsi jaminan BPJS mencapai ${bpjsShare}% dari ${totalPatients} pasien (estimasi tagihan Rp ${bpjsBilling} Jt dari total Rp ${billingM} Jt), sedangkan ${nonBpjs}% berasal dari pasien umum/asuransi swasta. Laju kontrol lanjutan tercatat ${Number(followUpRate).toFixed(1)}%.`,
          highlights
        };
      }

      if (/penyakit|diagnos|icd|kasus|disease|sick|trend|tren/i.test(trimmedQ)) {
        const topList = (metrics?.diseases || [])
          .slice(0, 3)
          .map((d) => `${d.name} (${d.count})`)
          .join(', ');
        return {
          summary: isEn
            ? `Across ${totalPatients} visits in the ${timeframe} window, leading diagnoses are ${topList || 'not recorded yet'}. ER triage alerts currently stand at ${urgentCount}.`
            : `Dari ${totalPatients} kunjungan pada periode ${timeframe}, diagnosis tertinggi meliputi ${topList || 'belum tercatat'}. Peringatan triase UGD saat ini tercatat ${urgentCount} kasus.`,
          highlights
        };
      }

      if (/pendapatan|revenue|tagihan|billing|uang|rupiah|keuangan|proyeksi|forecast|income|cashflow/i.test(trimmedQ)) {
        return {
          summary: (isEn
            ? `Estimated billing is Rp ${billingM}M with ${bpjsShare}% BPJS coverage.${revNote} Highest utilization is in ${topDept?.name || 'Primary clinic'} (${topDept?.utilizationRate || 0}%).`
            : `Estimasi tagihan tercatat Rp ${billingM} Jt dengan porsi BPJS ${bpjsShare}%.${revNote} Beban tertinggi berada di ${topDept?.name || 'Poliklinik utama'} (${topDept?.utilizationRate || 0}%).`).trim(),
          highlights
        };
      }

      if (/triase|triage|ugd|igd|gawat|darurat|urgent|alert|kritis/i.test(trimmedQ)) {
        return {
          summary: isEn
            ? `Active ER triage alerts stand at ${urgentCount} across ${totalPatients} patients (${timeframe}). Highest department utilization is ${topDept?.name || 'Primary clinic'} at ${topDept?.utilizationRate || 0}%.`
            : `Peringatan triase UGD aktif berjumlah ${urgentCount} kasus dari total ${totalPatients} pasien (${timeframe}). Tekanan kapasitas tertinggi ada pada ${topDept?.name || 'Poliklinik utama'} sebesar ${topDept?.utilizationRate || 0}%.`,
          highlights
        };
      }

      if (/pasien|kunjungan|visit|follow|kontrol|demograf|volume/i.test(trimmedQ)) {
        return {
          summary: (isEn
            ? `Patient volume is ${totalPatients} visits (${timeframe}) with a ${Number(followUpRate).toFixed(1)}% follow-up rate.${patNote}`
            : `Volume kunjungan tercatat ${totalPatients} pasien pada periode ${timeframe} dengan laju kontrol ulang ${Number(followUpRate).toFixed(1)}%.${patNote}`).trim(),
          highlights
        };
      }

      if (/antre|queue|poli|depart|load|beban|kapasitas|clinic|capacity/i.test(trimmedQ)) {
        return {
          summary: isEn
            ? `${topDept?.name || 'Primary clinic'} leads utilization at ${topDept?.utilizationRate || 0}% across ${totalPatients} patients. Shifting overflow slots will reduce waiting queues.`
            : `${topDept?.name || 'Poliklinik utama'} mencatat utilisasi tertinggi sebesar ${topDept?.utilizationRate || 0}% dari total ${totalPatients} pasien. Penambahan slot dokter jaga membantu mengurai antrean.`,
          highlights
        };
      }

      return {
        summary: (isEn
          ? `Regarding "${trimmedQ}": across ${totalPatients} patients (${timeframe}), estimated billing is Rp ${billingM}M (${bpjsShare}% BPJS), follow-up rate is ${Number(followUpRate).toFixed(1)}%, ER alerts are ${urgentCount}, and top diagnosis is ${topDiag?.name || '-'}.${revNote}`
          : `Terkait "${trimmedQ}": dari ${totalPatients} pasien (${timeframe}), estimasi tagihan Rp ${billingM} Jt (${bpjsShare}% BPJS), kontrol lanjutan ${Number(followUpRate).toFixed(1)}%, triase UGD ${urgentCount}, dengan diagnosis terbanyak ${topDiag?.name || '-'}.${revNote}`).trim(),
        highlights
      };
    }

    return {
      summary: (
        isEn
          ? `Total volume is ${totalPatients} patients with estimated billing of Rp ${billingM}M.`
          : `Total volume tercatat ${totalPatients} pasien dengan estimasi tagihan Rp ${billingM} Jt.`
      ) + revNote + patNote,
      highlights
    };
  }, [i18n.language, metrics, billingForecast, patientsForecast, timeframe]);

  const runAnalysis = useCallback(async (customQuestion = '', options = {}) => {
    const { appendUserTurn = false, resetThread = false } = options;
    const trimmedQ = (customQuestion || '').trim();
    const seq = ++requestSeqRef.current;

    const historySnapshot = resetThread
      ? []
      : messagesRef.current
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text }));

    if (resetThread) {
      setMessages([]);
    } else if (appendUserTurn && trimmedQ) {
      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: 'user', text: trimmedQ }
      ]);
    }

    setLoading(true);
    try {
      const payload = {
        language: i18n.language === 'en' ? 'en' : 'id',
        timeframe,
        question: trimmedQ || null,
        conversation_history: historySnapshot,
        total_patients: metrics?.totalPatients || 0,
        total_billing_idr: metrics?.totalBillingIDR || 0,
        bpjs_share: metrics?.bpjsShare || 68,
        follow_up_rate: metrics?.followUpRate || 64,
        urgent_alerts_count: metrics?.urgentAlertsCount || 0,
        revenue_current: billingForecast?.current_value ?? null,
        revenue_forecast: billingForecast?.after_hours_forecast ?? null,
        patients_current: patientsForecast?.current_value ?? null,
        patients_forecast: patientsForecast?.after_hours_forecast ?? null,
        top_diseases: (metrics?.diseases || []).slice(0, 3).map((d) => ({
          code: d.code,
          name: d.name,
          count: d.count
        })),
        departments: (metrics?.departments || []).map((d) => ({
          name: d.name,
          patientVolume: d.patientVolume,
          utilizationRate: d.utilizationRate
        }))
      };

      const res = await analyzeDashboardWithAI(payload);
      if (seq !== requestSeqRef.current) return;

      if (res && res.summary) {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: 'assistant',
            text: res.summary,
            highlights: res.highlights || [],
            source: res.source || 'ai',
            isFallback: res.source === 'fallback',
            retryQuestion: trimmedQ
          }
        ]);
      } else {
        const fb = buildLocalFallback(trimmedQ);
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: 'assistant',
            text: fb.summary,
            highlights: fb.highlights,
            source: 'fallback',
            isFallback: true,
            retryQuestion: trimmedQ
          }
        ]);
      }
    } catch {
      if (seq !== requestSeqRef.current) return;
      const fb = buildLocalFallback(trimmedQ);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId(),
          role: 'assistant',
          text: fb.summary,
          highlights: fb.highlights,
          source: 'fallback',
          isFallback: true,
          retryQuestion: trimmedQ
        }
      ]);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [i18n.language, timeframe, metrics, billingForecast, patientsForecast, buildLocalFallback]);

  useEffect(() => {
    if (isOpen && messagesRef.current.length === 0) {
      runAnalysis('', { resetThread: true });
    }
  }, [isOpen, runAnalysis]);

  useEffect(() => {
    if (prevLangRef.current !== i18n.language) {
      prevLangRef.current = i18n.language;
      if (isOpen && messagesRef.current.length <= 1 && !messagesRef.current.some((m) => m.role === 'user')) {
        runAnalysis('', { resetThread: true });
      }
    }
  }, [i18n.language, isOpen, runAnalysis]);

  useEffect(() => {
    if (isOpen && bodyEndRef.current) {
      bodyEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [isOpen, messages, loading]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    setQuestion('');
    runAnalysis(trimmed, { appendUserTurn: true });
  };

  const handleQuickPrompt = (promptText) => {
    if (loading) return;
    runAnalysis(promptText, { appendUserTurn: true });
  };

  const content = (
    <>
      {isOpen && (
        <aside
          className="da-ai-drawer"
          role="dialog"
          aria-label={t('analytics.aiAnalyst.drawerTitle')}
        >
          <div className="da-ai-drawer-head">
            <div className="da-ai-drawer-title-group">
              <div className="da-ai-drawer-icon">
                <Bot size={18} />
              </div>
              <h2 className="da-ai-drawer-title">{t('analytics.aiAnalyst.drawerTitle')}</h2>
            </div>

            <div className="da-ai-drawer-actions">
              <button
                type="button"
                className="da-ai-icon-btn"
                onClick={() => runAnalysis('', { resetThread: true })}
                disabled={loading}
                title={t('analytics.aiAnalyst.refreshAria')}
                aria-label={t('analytics.aiAnalyst.refreshAria')}
              >
                <RefreshCw size={15} className={loading ? 'spin' : ''} />
              </button>
              <button
                type="button"
                className="da-ai-icon-btn"
                onClick={() => setIsOpen(false)}
                title={t('analytics.aiAnalyst.closeAria')}
                aria-label={t('analytics.aiAnalyst.closeAria')}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="da-ai-drawer-body">
            {messages.length > 0 && (
              <div className="da-ai-messages">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`da-ai-msg ${msg.role === 'user' ? 'da-ai-msg-user' : 'da-ai-msg-assistant'}`}
                  >
                    <p className="da-ai-msg-text">{msg.text}</p>

                    {msg.role === 'assistant' && msg.highlights && msg.highlights.length > 0 && (
                      <div className="da-ai-highlights">
                        <span className="da-ai-highlights-label">
                          {t('analytics.aiAnalyst.highlightsLabel')}
                        </span>
                        <ul className="da-ai-highlights-list">
                          {msg.highlights.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.role === 'assistant' && msg.isFallback && (
                      <div className="da-ai-msg-meta">
                        <span className="da-ai-fallback-note">
                          {t('analytics.aiAnalyst.fallbackNotice')}
                        </span>
                        <button
                          type="button"
                          className="da-ai-retry-btn"
                          onClick={() => runAnalysis(msg.retryQuestion || '', { appendUserTurn: false })}
                          disabled={loading}
                        >
                          {t('analytics.aiAnalyst.retryAction')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {loading && (
              <div className="da-ai-loading" role="status" aria-live="polite">
                <RefreshCw size={16} className="spin" />
                <span>{t('analytics.aiAnalyst.loading')}</span>
              </div>
            )}

            <div className="da-ai-quick-prompts">
              <button
                type="button"
                className="da-ai-prompt-chip"
                onClick={() => handleQuickPrompt(t('analytics.aiAnalyst.quickPrompt1'))}
                disabled={loading}
              >
                {t('analytics.aiAnalyst.quickPrompt1')}
              </button>
              <button
                type="button"
                className="da-ai-prompt-chip"
                onClick={() => handleQuickPrompt(t('analytics.aiAnalyst.quickPrompt2'))}
                disabled={loading}
              >
                {t('analytics.aiAnalyst.quickPrompt2')}
              </button>
            </div>
            <div ref={bodyEndRef} aria-hidden="true" />
          </div>

          <form className="da-ai-drawer-form" onSubmit={handleSubmit}>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t('analytics.aiAnalyst.inputPlaceholder')}
              aria-label={t('analytics.aiAnalyst.inputPlaceholder')}
              className="da-ai-input"
              disabled={loading}
            />
            <button
              type="submit"
              className="da-ai-send-btn"
              disabled={loading || !question.trim()}
              aria-label={t('analytics.aiAnalyst.sendAria')}
            >
              <Send size={15} />
            </button>
          </form>
        </aside>
      )}

      <button
        type="button"
        className="da-ai-fab"
        onClick={() => setIsOpen((prev) => !prev)}
        title={t('analytics.aiAnalyst.fabAria')}
        aria-label={t('analytics.aiAnalyst.fabAria')}
        aria-expanded={isOpen}
      >
        {isOpen ? <X size={22} aria-hidden="true" /> : <Bot size={24} aria-hidden="true" />}
      </button>
    </>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export default DashboardAIWidget;
