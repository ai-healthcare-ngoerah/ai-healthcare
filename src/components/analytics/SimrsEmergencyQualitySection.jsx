import { Activity, Award, Globe2, Share2, Siren } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './SimrsCharts.css';

const DONUT_COLORS = ['#047857', '#1d4ed8', '#0369a1', '#b45309', '#334155', '#0f172a', '#b91c1c'];

const SimrsEmergencyQualitySection = ({ data, loading, error, onRetry }) => {
  const { i18n, t } = useTranslation();
  const isEn = i18n.language === 'en';

  if (loading) {
    return (
      <div className="simrs-band">
        <div className="simrs-state-box" role="status">
          {t('analytics.simrs.loading')}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="simrs-band">
        <div className="simrs-state-box" role="alert">
          <span>{t('analytics.simrs.error')}</span>
          <button type="button" className="simrs-retry-btn" onClick={onRetry}>
            {t('analytics.simrs.retry')}
          </button>
        </div>
      </div>
    );
  }

  const ed = data.emergency_load;
  const topDiseases = data.top_diseases || [];
  const regions = data.region_demographics || [];
  const ikt = data.ikt_indicators || [];
  const satusehat = data.satusehat_delivery || [];

  const gaugePct = Math.min(1, Math.max(0, (ed?.current_score || 0) / 200));
  const gaugeAngle = -180 + gaugePct * 180;
  const rad = (gaugeAngle * Math.PI) / 180;
  const cx = 100;
  const cy = 100;
  const r = 74;
  const nx = cx + (r - 12) * Math.cos(rad);
  const ny = cy + (r - 12) * Math.sin(rad);

  const gaugeToneColor =
    ed?.status_tone === 'critical'
      ? '#b91c1c'
      : ed?.status_tone === 'warning'
        ? '#b45309'
        : ed?.status_tone === 'busy'
          ? '#1d4ed8'
          : '#047857';

  const maxDiseaseVal = Math.max(1, ...topDiseases.map((d) => d.total_cases));
  const topLeft = topDiseases.slice(0, 5);
  const topRight = topDiseases.slice(5, 10);

  const totalRegionPatients = Math.max(1, regions.reduce((acc, item) => acc + item.patients_count, 0));
  const donutR = 52;
  const donutCircumference = 2 * Math.PI * donutR;
  const donutSegments = regions.reduce((acc, reg, idx) => {
    const dashLen = (reg.patients_count / totalRegionPatients) * donutCircumference;
    const prevEnd = acc.length > 0 ? acc[acc.length - 1].nextOffset : 0;
    acc.push({
      regionName: reg.region_name,
      dashLen,
      offset: prevEnd,
      nextOffset: prevEnd + dashLen,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
    });
    return acc;
  }, []);

  const renderDiseaseRow = (d, rankNum) => {
    const newW = (d.new_cases / maxDiseaseVal) * 100;
    const retW = (d.returning_cases / maxDiseaseVal) * 100;
    return (
      <div key={d.icd10_code} className="simrs-hbar-row">
        <div className="simrs-hbar-meta">
          <span>
            <strong>#{rankNum} {d.icd10_code}</strong> {d.diagnosis_name}
          </span>
          <span className="simrs-hbar-sub">
            {isEn ? `New ${d.new_cases} / Ret ${d.returning_cases}` : `Baru ${d.new_cases} / Lama ${d.returning_cases}`} ({d.total_cases})
          </span>
        </div>
        <div className="simrs-track" style={{ display: 'flex' }} aria-hidden="true">
          <div style={{ width: `${newW}%`, height: '100%', backgroundColor: '#047857' }} />
          <div style={{ width: `${retW}%`, height: '100%', backgroundColor: '#1d4ed8' }} />
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Baris 1: Kepadatan Triase UGD & Demografi Asal Pasien Bali */}
      <div className="simrs-grid-2">
        <section className="simrs-panel" aria-label={t('analytics.simrs.edTitle')}>
          <div className="simrs-head">
            <div className="simrs-title-wrap">
              <div className="simrs-title-row">
                <Siren size={18} color="#b91c1c" aria-hidden="true" />
                <h2 className="simrs-title">{t('analytics.simrs.edTitle')}</h2>
              </div>
              <p className="simrs-subtitle">{t('analytics.simrs.edSub')}</p>
            </div>
            <span className="simrs-source-tag simrs-source-tag--db">
              {t('analytics.simrs.sourceActualDb')}
            </span>
          </div>

          <div className="simrs-gauge-row">
            <svg width="200" height="122" viewBox="0 0 200 122" role="img" aria-label={`${t('analytics.simrs.edTitle')}: ${ed?.current_score ?? 0} (${ed?.status_label || 'Normal'})`}>
              <path d="M 26 100 A 74 74 0 0 1 70 33" fill="none" stroke="#047857" strokeWidth="14" />
              <path d="M 72 32 A 74 74 0 0 1 128 32" fill="none" stroke="#b45309" strokeWidth="14" />
              <path d="M 130 33 A 74 74 0 0 1 174 100" fill="none" stroke="#b91c1c" strokeWidth="14" />
              <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#0f172a" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx={cx} cy={cy} r="6" fill="#0f172a" />
              <text x={cx} y={cy + 20} textAnchor="middle" fontSize="14" fontWeight="800" fill={gaugeToneColor}>
                {ed?.current_score ?? 0} / 200 ({ed?.status_label})
              </text>
            </svg>

            <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div className="simrs-stat-tile">
                <span className="simrs-stat-tile-lbl">{isEn ? 'Unacknowledged Triage' : 'Triase Belum Dikonfirmasi'}</span>
                <span className="simrs-stat-tile-val" style={{ color: '#b91c1c' }}>{ed?.unacknowledged_alerts ?? 0}</span>
                <span className="simrs-stat-tile-sub">
                  Life Threatening: {ed?.life_threatening_count ?? 0} | Watch: {ed?.watch_count ?? 0}
                </span>
              </div>
              <div className="simrs-hbar-list">
                {(ed?.shift_trend || []).map((sh) => (
                  <div key={sh.shift_label} className="simrs-hbar-row">
                    <div className="simrs-hbar-meta">
                      <span>{sh.shift_label}</span>
                      <span className="simrs-hbar-sub">{sh.alerts_count} alert (Skor {sh.score})</span>
                    </div>
                    <div className="simrs-track" aria-hidden="true">
                      <div className="simrs-fill" style={{ width: `${Math.min(100, (sh.score / 200) * 100)}%`, backgroundColor: '#b91c1c' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="simrs-panel" aria-label={t('analytics.simrs.geoTitle')}>
          <div className="simrs-head">
            <div className="simrs-title-wrap">
              <div className="simrs-title-row">
                <Globe2 size={18} color="#0369a1" aria-hidden="true" />
                <h2 className="simrs-title">{t('analytics.simrs.geoTitle')}</h2>
              </div>
              <p className="simrs-subtitle">{t('analytics.simrs.geoSub')}</p>
            </div>
            <span className="simrs-source-tag">{t('analytics.simrs.sourceSimrs')}</span>
          </div>

          <div className="simrs-donut-row">
            <svg width="144" height="144" viewBox="0 0 144 144" role="img" aria-label={t('analytics.simrs.geoTitle')}>
              <g transform="rotate(-90 72 72)">
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.regionName}
                    cx="72"
                    cy="72"
                    r={donutR}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="22"
                    strokeDasharray={`${seg.dashLen} ${donutCircumference - seg.dashLen}`}
                    strokeDashoffset={-seg.offset}
                  />
                ))}
              </g>
              <text x="72" y="69" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
                {totalRegionPatients}
              </text>
              <text x="72" y="84" textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
                {isEn ? 'Patients' : 'Pasien'}
              </text>
            </svg>

            <div className="simrs-hbar-list" style={{ flex: 1, minWidth: '200px' }}>
              {regions.map((reg, idx) => (
                <div key={reg.region_name} className="simrs-hbar-meta">
                  <span className="simrs-legend-item">
                    <span className="simrs-swatch" style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }} />
                    <span>{reg.region_name}</span>
                  </span>
                  <span className="simrs-hbar-sub">{reg.patients_count} ({reg.percentage}%)</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Baris 2 Full-Width: Top 10 Penyakit ICD-10 (Peringkat 1-5 Kiri | 6-10 Kanan) */}
      <section className="simrs-band" aria-label={t('analytics.simrs.topTenTitle')}>
        <div className="simrs-head">
          <div className="simrs-title-wrap">
            <div className="simrs-title-row">
              <Activity size={18} color="#047857" aria-hidden="true" />
              <h2 className="simrs-title">{t('analytics.simrs.topTenTitle')}</h2>
            </div>
            <p className="simrs-subtitle">{t('analytics.simrs.topTenSub')}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div className="simrs-legend">
              <span className="simrs-legend-item">
                <span className="simrs-swatch" style={{ backgroundColor: '#047857' }} />
                <span>{isEn ? 'New' : 'Baru'}</span>
              </span>
              <span className="simrs-legend-item">
                <span className="simrs-swatch" style={{ backgroundColor: '#1d4ed8' }} />
                <span>{isEn ? 'Returning' : 'Lama'}</span>
              </span>
            </div>
            <span className="simrs-source-tag simrs-source-tag--db">
              {t('analytics.simrs.sourceCombined')}
            </span>
          </div>
        </div>

        <div className="simrs-two-col-bars">
          <div className="simrs-hbar-list">
            {topLeft.map((d, i) => renderDiseaseRow(d, i + 1))}
          </div>
          <div className="simrs-hbar-list">
            {topRight.map((d, i) => renderDiseaseRow(d, i + 6))}
          </div>
        </div>
      </section>

      {/* Baris 3 Simetris: IKT Mutu RS & Pengiriman Data SATUSEHAT FHIR */}
      <div className="simrs-grid-2">
        <section className="simrs-panel" aria-label={t('analytics.simrs.qualitySatusehatTitle')}>
          <div className="simrs-head">
            <div className="simrs-title-wrap">
              <div className="simrs-title-row">
                <Award size={18} color="#047857" aria-hidden="true" />
                <h2 className="simrs-title">{t('analytics.simrs.qualitySatusehatTitle')}</h2>
              </div>
              <p className="simrs-subtitle">{t('analytics.simrs.qualitySatusehatSub')}</p>
            </div>
            <span className="simrs-source-tag">{t('analytics.simrs.sourceSimrs')}</span>
          </div>

          <div className="simrs-hbar-list">
            {ikt.map((ind) => {
              const ok = ind.realisasi >= ind.target;
              return (
                <div key={ind.code} className="simrs-hbar-row">
                  <div className="simrs-hbar-meta">
                    <span>{ind.code}: {ind.name}</span>
                    <span className="simrs-hbar-sub">
                      {ind.realisasi}% / Target {ind.target}%
                      {' '}
                      <span className={`simrs-status-badge ${ok ? 'simrs-status-badge--surplus' : 'simrs-status-badge--warning'}`}>
                        {ind.status}
                      </span>
                    </span>
                  </div>
                  <div className="simrs-track" aria-hidden="true">
                    <div
                      className="simrs-fill"
                      style={{ width: `${Math.min(100, ind.realisasi)}%`, backgroundColor: ok ? '#047857' : '#b45309' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: `${Math.min(99, ind.target)}%`,
                        width: '2px',
                        backgroundColor: '#0f172a',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="simrs-panel" aria-label={t('analytics.simrs.satusehatTitle')}>
          <div className="simrs-head">
            <div className="simrs-title-wrap">
              <div className="simrs-title-row">
                <Share2 size={18} color="#1d4ed8" aria-hidden="true" />
                <h2 className="simrs-title">{t('analytics.simrs.satusehatTitle')}</h2>
              </div>
              <p className="simrs-subtitle">
                {isEn ? 'Monthly FHIR delivery rate across hospital installations' : 'Tingkat pengiriman dan keberhasilan FHIR per instalasi'}
              </p>
            </div>
            <span className="simrs-source-tag">{t('analytics.simrs.sourceSimrs')}</span>
          </div>

          <div className="simrs-table-wrap">
            <table className="simrs-table">
              <thead>
                <tr>
                  <th>{isEn ? 'Unit' : 'Instalasi'}</th>
                  <th>{isEn ? 'Visits' : 'Kunjungan'}</th>
                  <th>{isEn ? 'Sent' : 'Kirim'}</th>
                  <th>{isEn ? 'Success' : 'Berhasil'}</th>
                  <th>{isEn ? 'Failed' : 'Gagal'}</th>
                </tr>
              </thead>
              <tbody>
                {satusehat.map((ss) => (
                  <tr key={ss.installation}>
                    <td><strong>{ss.installation}</strong></td>
                    <td>{ss.visits}</td>
                    <td>{ss.sent} ({ss.send_pct}%)</td>
                    <td style={{ color: '#065f46', fontWeight: 700 }}>{ss.success} ({ss.success_pct}%)</td>
                    <td style={{ color: ss.failed > 0 ? '#991b1b' : '#334155', fontWeight: 700 }}>{ss.failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
};

export default SimrsEmergencyQualitySection;
