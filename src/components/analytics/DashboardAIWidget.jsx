import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Bot, X, Send, RefreshCw, Check } from 'lucide-react';
import {
  analyzeDashboardWithAI,
  getDashboardAIHistory,
  clearDashboardAIHistory,
  confirmDashboardAIAction,
  cancelDashboardAIAction,
  getToken
} from '../../services/api';
import './DashboardAIWidget.css';

const renderInlineBold = (text) =>
  String(text || '')
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, idx) =>
      part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
        <strong key={idx} className="da-ai-msg-strong">
          {part.slice(2, -2)}
        </strong>
      ) : (
        part
      )
    );

const renderFormattedMessage = (text) => {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  const blocks = [];
  let listItems = [];
  let listType = null;

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: listType, items: listItems });
      listItems = [];
      listType = null;
    }
  };

  lines.forEach((line) => {
    const bulletMatch = line.match(/^[-*\u2022]\s+(.+)$/);
    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);

    if (bulletMatch) {
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(bulletMatch[1]);
    } else if (orderedMatch) {
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(orderedMatch[1]);
    } else {
      flushList();
      blocks.push({ type: 'p', text: line });
    }
  });
  flushList();

  return (
    <div className="da-ai-msg-body">
      {blocks.map((block, idx) =>
        block.type === 'ul' ? (
          <ul key={idx} className="da-ai-msg-list">
            {block.items.map((item, itemIdx) => (
              <li key={itemIdx}>{renderInlineBold(item)}</li>
            ))}
          </ul>
        ) : block.type === 'ol' ? (
          <ol key={idx} className="da-ai-msg-list da-ai-msg-list--ordered">
            {block.items.map((item, itemIdx) => (
              <li key={itemIdx}>{renderInlineBold(item)}</li>
            ))}
          </ol>
        ) : (
          <p key={idx} className="da-ai-msg-text">
            {renderInlineBold(block.text)}
          </p>
        )
      )}
    </div>
  );
};

const ENTITY_LABELS = {
  id: {
    appointment: 'Janji Temu',
    doctor: 'Dokter & Kuota',
    urgent_alert: 'Peringatan Triase UGD',
    scribe_note: 'Catatan Medis',
    patient_bundle: 'Berkas Pasien'
  },
  en: {
    appointment: 'Patient Appointment',
    doctor: 'Doctor & Quota',
    urgent_alert: 'ER Triage Alert',
    scribe_note: 'Clinical Note',
    patient_bundle: 'Patient Records'
  }
};

const formatUserBubbleText = (text) =>
  String(text || '').replace(/\s*\(ref\s+[a-z0-9-]+\)/gi, '').trim();

const humanizeDisplayText = (value) => String(value || '').replace(/_/g, ' ');

const renderDiffRows = (pendingAction) => {
  const before = pendingAction?.before_summary || {};
  const after = pendingAction?.after_summary || {};
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  if (keys.length === 0) return null;

  return (
    <div className="da-ai-action-diff">
      {keys.map((key) => (
        <div key={key} className="da-ai-action-diff-row">
          <span className="da-ai-action-diff-key">{humanizeDisplayText(key)}:</span>
          {before[key] !== undefined && (
            <span className="da-ai-action-diff-old">{humanizeDisplayText(before[key])}</span>
          )}
          {after[key] !== undefined && (
            <span className="da-ai-action-diff-new">
              {before[key] !== undefined ? `-> ${humanizeDisplayText(after[key])}` : humanizeDisplayText(after[key])}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

const DashboardAIWidget = ({
  metrics,
  billingForecast,
  patientsForecast,
  timeframe,
  customStartDate,
  customEndDate,
  onDataMutated
}) => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [actionErrors, setActionErrors] = useState({});
  const [reviseActionId, setReviseActionId] = useState(null);
  const [reviseText, setReviseText] = useState('');

  const requestSeqRef = useRef(0);
  const msgCounterRef = useRef(0);
  const historyLoadedRef = useRef(false);
  const bodyEndRef = useRef(null);
  const messagesRef = useRef(messages);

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

    const revNote =
      revCur !== undefined && revFcst !== undefined
        ? isEn
          ? `IDR ${revCur.toFixed(2)}M -> IDR ${revFcst.toFixed(2)}M`
          : `Rp ${revCur.toFixed(2)} Jt -> Rp ${revFcst.toFixed(2)} Jt`
        : '';
    const patNote =
      patCur !== undefined && patFcst !== undefined
        ? `${patCur.toFixed(1)} -> ${patFcst.toFixed(1)}`
        : '';

    const topDiseasesText =
      (metrics?.diseases || [])
        .slice(0, 3)
        .map((d) => `${d.code ? `${d.code} ` : ''}${d.name} (${d.count} ${isEn ? 'cases' : 'kasus'})`)
        .join('; ') || (isEn ? 'not recorded yet' : 'belum tercatat');

    const trimmedQ = (customQuestion || '').trim();
    if (trimmedQ) {
      if (/bpjs|klaim|claim|asuransi|insurance|penjamin|jaminan|coverage|payer/i.test(trimmedQ)) {
        const nonBpjs = Math.max(0, 100 - Number(bpjsShare));
        const bpjsBilling = (Number(billingM) * (Number(bpjsShare) / 100)).toFixed(2);
        return {
          summary: isEn
            ? `BPJS covers ${bpjsShare}% of visits in the ${timeframe} window.\n- **Estimated BPJS Value:** ~IDR ${bpjsBilling}M out of IDR ${billingM}M (${totalPatients} patients)\n- **Private / Out-of-Pocket:** ${nonBpjs}% of visits\n- **Follow-up Rate:** ${Number(followUpRate).toFixed(1)}%`
            : `Jaminan BPJS mendominasi ${bpjsShare}% layanan pada periode ${timeframe}.\n- **Estimasi Nilai BPJS:** sekitar Rp ${bpjsBilling} juta dari total Rp ${billingM} juta (${totalPatients} pasien)\n- **Pasien Umum/Swasta:** ${nonBpjs}% dari total kunjungan\n- **Kepatuhan Kontrol:** ${Number(followUpRate).toFixed(1)}%`
        };
      }

      if (/penyakit|diagnos|icd|kasus|disease|sick|trend|tren/i.test(trimmedQ)) {
        const diagList = (metrics?.diseases || [])
          .slice(0, 3)
          .map((d) => `- **${d.code ? `${d.code} ` : ''}${d.name}:** ${d.count} ${isEn ? 'cases' : 'kasus'}`)
          .join('\n');
        return {
          summary: isEn
            ? `Top recorded diagnoses across ${totalPatients} visits (${timeframe}):\n${diagList || '- **Diagnoses:** not recorded yet'}\n- **ER Triage Alerts:** ${urgentCount} cases`
            : `Tiga diagnosis terbanyak dari ${totalPatients} kunjungan (${timeframe}):\n${diagList || '- **Diagnosis:** belum tercatat'}\n- **Triase UGD Aktif:** ${urgentCount} kasus`
        };
      }

      if (/pendapatan|revenue|tagihan|billing|uang|rupiah|keuangan|proyeksi|forecast|income|cashflow/i.test(trimmedQ)) {
        return {
          summary: isEn
            ? `Estimated billing stands at IDR ${billingM}M across ${totalPatients} patients (${timeframe}).\n- **Revenue Forecast:** ${revNote || 'stable trend'}\n- **BPJS Share:** ${bpjsShare}%\n- **Peak Unit:** ${topDept?.name || 'Primary clinic'} (utilization ${topDept?.utilizationRate || 0}%)`
            : `Total estimasi tagihan tercatat Rp ${billingM} juta dari ${totalPatients} pasien (${timeframe}).\n- **Proyeksi Pendapatan:** ${revNote || 'tren stabil'}\n- **Kontribusi BPJS:** ${bpjsShare}%\n- **Unit Beban Tertinggi:** ${topDept?.name || 'Poliklinik utama'} (utilisasi ${topDept?.utilizationRate || 0}%)`
        };
      }

      if (/triase|triage|ugd|igd|gawat|darurat|urgent|alert|kritis|antre|queue|poli|depart|load|beban|kapasitas|clinic|capacity|pasien|kunjungan|visit|follow|kontrol/i.test(trimmedQ)) {
        return {
          summary: isEn
            ? `Operational load is led by ${topDept?.name || 'Primary clinic'} with ${urgentCount} ER triage alerts (${timeframe}).\n- **Peak Unit:** ${topDept?.name || 'Primary clinic'} (${topDept?.patientVolume || 0} patients, utilization ${topDept?.utilizationRate || 0}%)\n- **Visit Forecast:** ${patNote || `${totalPatients} visits`}\n- **Follow-up Rate:** ${Number(followUpRate).toFixed(1)}%`
            : `Beban layanan tertinggi berada di ${topDept?.name || 'Poliklinik utama'} dengan ${urgentCount} triase UGD (${timeframe}).\n- **Poli Terpadat:** ${topDept?.name || 'Poliklinik utama'} (${topDept?.patientVolume || 0} pasien, utilisasi ${topDept?.utilizationRate || 0}%)\n- **Proyeksi Kunjungan:** ${patNote || `${totalPatients} kunjungan`}\n- **Laju Tindak Lanjut:** ${Number(followUpRate).toFixed(1)}%`
        };
      }

      if (!/\b(?:isi|dashboard|dasbor|ringkas(?:an)?|overview|summary|halo)\b/i.test(trimmedQ)) {
        return {
          summary: isEn
            ? `Summary for "${trimmedQ}" (${timeframe}):\n- **Volume & Triage:** ${totalPatients} patients, follow-up ${Number(followUpRate).toFixed(1)}%, ER triage ${urgentCount}\n- **Billing & BPJS:** IDR ${billingM}M (${bpjsShare}% BPJS)${revNote ? `, forecast ${revNote}` : ''}\n- **Top Diagnosis:** ${topDiag?.name || '-'} (${topDiag?.count || 0} cases)`
            : `Ringkasan terkait "${trimmedQ}" pada periode ${timeframe}:\n- **Volume & Triase:** ${totalPatients} pasien, tindak lanjut ${Number(followUpRate).toFixed(1)}%, triase UGD ${urgentCount}\n- **Tagihan & BPJS:** Rp ${billingM} juta (${bpjsShare}% BPJS)${revNote ? `, prakiraan ${revNote}` : ''}\n- **Diagnosis Tertinggi:** ${topDiag?.name || '-'} (${topDiag?.count || 0} kasus)`
        };
      }
    }

    return {
      summary: isEn
        ? `The ${timeframe} dashboard tracks ${totalPatients} patients with estimated billing of IDR ${billingM}M.\n- **Volume & UGD:** ${totalPatients} visits, ${Number(followUpRate).toFixed(1)}% follow-up rate, ${urgentCount} ER triage alerts\n- **BPJS & Revenue Forecast:** ${bpjsShare}% BPJS share${revNote ? `; revenue ${revNote}` : ''}\n- **Top Diagnoses:** ${topDiseasesText}\n- **Busiest Department:** ${topDept?.name || 'Primary clinic'} (${topDept?.patientVolume || 0} patients, utilization ${topDept?.utilizationRate || 0}%)`
        : `Dasbor periode ${timeframe} merangkum ${totalPatients} kunjungan pasien dengan total estimasi tagihan Rp ${billingM} juta.\n- **Volume & UGD:** ${totalPatients} pasien, laju tindak lanjut ${Number(followUpRate).toFixed(1)}%, dan ${urgentCount} triase UGD\n- **BPJS & Prakiraan Pendapatan:** Porsi BPJS ${bpjsShare}%${revNote ? `; pendapatan ${revNote}` : ''}\n- **Diagnosis Teratas:** ${topDiseasesText}\n- **Poli Terpadat:** ${topDept?.name || 'Poliklinik utama'} (${topDept?.patientVolume || 0} pasien, utilisasi ${topDept?.utilizationRate || 0}%)`
    };
  }, [i18n.language, metrics, billingForecast, patientsForecast, timeframe]);

  const runAnalysis = useCallback(async (customQuestion = '', options = {}) => {
    const { appendUserTurn = false, resetThread = false, replaceMessageId = null } = options;
    const trimmedQ = (customQuestion || '').trim();
    const seq = ++requestSeqRef.current;

    const historySnapshot = resetThread
      ? []
      : messagesRef.current
          .filter((m) => m.id !== replaceMessageId)
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text }));

    const upsertAssistantReply = (prev, entry) => {
      if (replaceMessageId && prev.some((m) => m.id === replaceMessageId)) {
        return prev.map((m) => (m.id === replaceMessageId ? entry : m));
      }
      return [...prev, entry];
    };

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
        start_date: timeframe === 'custom' ? (customStartDate || null) : null,
        end_date: timeframe === 'custom' ? (customEndDate || null) : null,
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
        setMessages((prev) =>
          upsertAssistantReply(prev, {
            id: replaceMessageId || nextId(),
            role: 'assistant',
            text: res.summary,
            pendingAction: res.pending_action || null,
            choiceOptions: Array.isArray(res.choice_options) ? res.choice_options : [],
            selectedChoiceId: null,
            source: res.source || 'ai',
            isFallback: res.source === 'fallback',
            retryQuestion: trimmedQ
          })
        );
      } else {
        const fb = buildLocalFallback(trimmedQ);
        setMessages((prev) =>
          upsertAssistantReply(prev, {
            id: replaceMessageId || nextId(),
            role: 'assistant',
            text: fb.summary,
            pendingAction: null,
            source: 'fallback',
            isFallback: true,
            retryQuestion: trimmedQ
          })
        );
      }
    } catch {
      if (seq !== requestSeqRef.current) return;
      const fb = buildLocalFallback(trimmedQ);
      setMessages((prev) =>
        upsertAssistantReply(prev, {
          id: replaceMessageId || nextId(),
          role: 'assistant',
          text: fb.summary,
          pendingAction: null,
          source: 'fallback',
          isFallback: true,
          retryQuestion: trimmedQ
        })
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [i18n.language, timeframe, customStartDate, customEndDate, metrics, billingForecast, patientsForecast, buildLocalFallback]);

  useEffect(() => {
    if (!isOpen || historyLoadedRef.current || !getToken()) return;
    let active = true;
    historyLoadedRef.current = true;
    getDashboardAIHistory()
      .then((res) => {
        if (!active || !Array.isArray(res?.items) || res.items.length === 0) return;
        setMessages(
          res.items.map((item) => ({
            id: item.id || nextId(),
            role: item.role,
            text: item.text,
            pendingAction: item.pending_action || null,
            choiceOptions: Array.isArray(item.choice_options) ? item.choice_options : [],
            selectedChoiceId: null,
            source: 'ai',
            isFallback: false
          }))
        );
      })
      .catch(() => {
        /* fallback gracefully to fresh session */
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleClearHistory = async () => {
    if (loading || actionBusyId) return;
    requestSeqRef.current += 1;
    setMessages([]);
    setActionErrors({});
    setReviseActionId(null);
    setReviseText('');
    if (getToken()) {
      try {
        await clearDashboardAIHistory();
      } catch {
        /* local reset still completes */
      }
    }
  };

  const handleSelectOption = (msgId, option) => {
    if (!option?.prompt_text || loading || actionBusyId) return;
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, selectedChoiceId: option.id } : m))
    );
    runAnalysis(option.prompt_text, { appendUserTurn: true });
  };

  const handleActionDecision = async (msgId, actionId, decision) => {
    if (!actionId || actionBusyId) return;
    setActionBusyId(actionId);
    setActionErrors((prev) => ({ ...prev, [actionId]: '' }));
    if (reviseActionId === actionId) {
      setReviseActionId(null);
      setReviseText('');
    }

    try {
      const res =
        decision === 'confirm'
          ? await confirmDashboardAIAction(actionId)
          : await cancelDashboardAIAction(actionId);

      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === msgId ? { ...m, pendingAction: res?.pending_action || m.pendingAction } : m
        ),
        {
          id: nextId(),
          role: 'assistant',
          text: res?.message || (decision === 'confirm' ? 'Aksi selesai dijalankan.' : 'Aksi dibatalkan.'),
          pendingAction: null,
          source: 'ai',
          isFallback: false
        }
      ]);

      if (res?.mutated && typeof onDataMutated === 'function') {
        await onDataMutated();
      }
    } catch (err) {
      setActionErrors((prev) => ({
        ...prev,
        [actionId]: err?.message || 'Gagal memproses konfirmasi.'
      }));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSubmitRevision = async (e, msgId, actionId) => {
    e.preventDefault();
    const trimmed = reviseText.trim();
    if (!trimmed || !actionId || actionBusyId || loading) return;

    setActionBusyId(actionId);
    setActionErrors((prev) => ({ ...prev, [actionId]: '' }));
    try {
      const res = await cancelDashboardAIAction(actionId);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                pendingAction: res?.pending_action || { ...m.pendingAction, status: 'cancelled' }
              }
            : m
        )
      );
      setReviseActionId(null);
      setReviseText('');
    } catch (err) {
      setActionErrors((prev) => ({
        ...prev,
        [actionId]: err?.message || 'Gagal membatalkan usulan sebelumnya.'
      }));
      setActionBusyId(null);
      return;
    }
    setActionBusyId(null);
    await runAnalysis(trimmed, { appendUserTurn: true });
  };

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
                onClick={handleClearHistory}
                disabled={loading || Boolean(actionBusyId)}
                title={i18n.language === 'en' ? 'Clear chat history' : 'Hapus riwayat percakapan'}
                aria-label={i18n.language === 'en' ? 'Clear chat history' : 'Hapus riwayat percakapan'}
              >
                <RefreshCw size={15} className={loading ? 'spin' : ''} aria-hidden="true" />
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
            <div className="da-ai-messages">
              {[
                { id: 'da-greeting', role: 'assistant', text: t('analytics.aiAnalyst.greeting') },
                ...messages
              ].map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="da-ai-msg da-ai-msg-user">
                    <p className="da-ai-msg-text">{formatUserBubbleText(msg.text)}</p>
                  </div>
                ) : (
                  <div key={msg.id} className="da-ai-msg-row">
                    <div className="da-ai-msg-avatar" aria-hidden="true">
                      <Bot size={15} />
                    </div>
                    <div className="da-ai-msg da-ai-msg-assistant">
                      {renderFormattedMessage(msg.text)}

                      {Array.isArray(msg.choiceOptions) && msg.choiceOptions.length > 0 && (
                        <div className="da-ai-choice-list" role="group" aria-label={i18n.language === 'en' ? 'Action options' : 'Pilihan tindakan'}>
                          {msg.choiceOptions.map((opt, idx) => {
                            const isSelected = msg.selectedChoiceId === opt.id;
                            const hasSelection = Boolean(msg.selectedChoiceId);
                            return (
                              <button
                                key={opt.id || idx}
                                type="button"
                                className={`da-ai-choice-btn ${isSelected ? 'da-ai-choice-btn--selected' : ''}`}
                                onClick={() => handleSelectOption(msg.id, opt)}
                                disabled={loading || Boolean(actionBusyId) || hasSelection}
                              >
                                <span className="da-ai-choice-num">{idx + 1}</span>
                                <span className="da-ai-choice-text">
                                  <span className="da-ai-choice-label">{opt.label}</span>
                                  {opt.description && (
                                    <span className="da-ai-choice-desc">{opt.description}</span>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {msg.pendingAction && (() => {
                        const act = msg.pendingAction;
                        const isEn = i18n.language === 'en';
                        const op = (act.operation || '').toLowerCase();
                        const isDelete = op === 'delete';
                        const isBusy = actionBusyId === act.id;
                        const entityMap = ENTITY_LABELS[isEn ? 'en' : 'id'];
                        const entityLabel = entityMap[act.entity_type] || humanizeDisplayText(act.entity_type);
                        const opLabel =
                          op === 'create'
                            ? isEn ? 'CREATE' : 'TAMBAH'
                            : isDelete
                              ? isEn ? 'DELETE' : 'HAPUS'
                              : isEn ? 'UPDATE' : 'UBAH';
                        const confirmLabel =
                          op === 'create'
                            ? isEn ? 'Yes, Create' : 'Ya, Buat'
                            : isDelete
                              ? isEn ? 'Yes, Delete' : 'Ya, Hapus'
                              : isEn ? 'Yes, Apply' : 'Ya, Jalankan';
                        const isRevising = reviseActionId === act.id;

                        return (
                          <div className={`da-ai-action-card ${isDelete ? 'da-ai-action-card--delete' : ''}`}>
                            <div className="da-ai-action-head">
                              <span
                                className={`da-ai-action-badge ${
                                  op === 'update'
                                    ? 'da-ai-action-badge--update'
                                    : isDelete
                                      ? 'da-ai-action-badge--delete'
                                      : ''
                                }`}
                              >
                                {opLabel}
                              </span>
                              <span className="da-ai-action-entity">{entityLabel}</span>
                            </div>

                            <p className="da-ai-action-target">{humanizeDisplayText(act.target_label)}</p>
                            {renderDiffRows(act)}

                            {act.warning_text && (
                              <p className={`da-ai-action-warning ${isDelete ? 'da-ai-action-warning--delete' : ''}`}>
                                {act.warning_text}
                              </p>
                            )}

                            {act.status === 'pending' ? (
                              <>
                                <div className="da-ai-action-controls">
                                  <button
                                    type="button"
                                    className={`da-ai-action-btn ${isDelete ? 'da-ai-action-btn--delete' : 'da-ai-action-btn--confirm'}`}
                                    onClick={() => handleActionDecision(msg.id, act.id, 'confirm')}
                                    disabled={isBusy}
                                  >
                                    <Check size={14} aria-hidden="true" />
                                    <span>{confirmLabel}</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="da-ai-action-btn da-ai-action-btn--revise"
                                    aria-expanded={isRevising}
                                    onClick={() => {
                                      setReviseActionId(isRevising ? null : act.id);
                                      setReviseText('');
                                    }}
                                    disabled={isBusy || loading}
                                  >
                                    <span>{isEn ? 'Revise' : 'Koreksi'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="da-ai-action-btn da-ai-action-btn--cancel"
                                    onClick={() => handleActionDecision(msg.id, act.id, 'cancel')}
                                    disabled={isBusy}
                                  >
                                    <span>{isEn ? 'Cancel' : 'Batal'}</span>
                                  </button>
                                </div>
                                {isRevising && (
                                  <form
                                    className="da-ai-action-revise-form"
                                    onSubmit={(e) => handleSubmitRevision(e, msg.id, act.id)}
                                  >
                                    <input
                                      type="text"
                                      className="da-ai-action-revise-input"
                                      value={reviseText}
                                      onChange={(e) => setReviseText(e.target.value)}
                                      placeholder={
                                        isEn
                                          ? 'Type what to adjust...'
                                          : 'Tulis perbaikan yang diinginkan...'
                                      }
                                      aria-label={isEn ? 'Revision instruction' : 'Instruksi koreksi'}
                                      disabled={isBusy || loading}
                                      autoFocus
                                    />
                                    <button
                                      type="submit"
                                      className="da-ai-action-revise-submit"
                                      disabled={!reviseText.trim() || isBusy || loading}
                                    >
                                      {isEn ? 'Send' : 'Kirim'}
                                    </button>
                                  </form>
                                )}
                              </>
                            ) : (
                              <span
                                className={`da-ai-action-status da-ai-action-status--${
                                  act.status === 'executed'
                                    ? 'executed'
                                    : act.status === 'expired'
                                      ? 'expired'
                                      : 'cancelled'
                                }`}
                              >
                                {act.status === 'executed'
                                  ? isEn ? 'Executed' : 'Selesai Dijalankan'
                                  : act.status === 'expired'
                                    ? isEn ? 'Expired' : 'Kedaluwarsa'
                                    : isEn ? 'Cancelled' : 'Dibatalkan'}
                              </span>
                            )}

                            {actionErrors[act.id] && (
                              <p className="da-ai-action-error" role="alert">
                                {actionErrors[act.id]}
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      {msg.isFallback && (
                        <div className="da-ai-msg-meta">
                          <span className="da-ai-fallback-note">
                            {t('analytics.aiAnalyst.fallbackNotice')}
                          </span>
                          <button
                            type="button"
                            className="da-ai-retry-btn"
                            onClick={() => runAnalysis(msg.retryQuestion || '', { appendUserTurn: false, replaceMessageId: msg.id })}
                            disabled={loading}
                          >
                            {t('analytics.aiAnalyst.retryAction')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>

            {loading && (
              <div className="da-ai-loading" role="status" aria-live="polite">
                <RefreshCw size={16} className="spin" />
                <span>{t('analytics.aiAnalyst.loading')}</span>
              </div>
            )}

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
