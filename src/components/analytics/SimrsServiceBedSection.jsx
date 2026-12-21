import { useState } from 'react';
import { BedDouble, Scissors, Users, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './SimrsCharts.css';

const PAYER_SERIES = [
  { key: 'jkn_non_pbi', labelId: 'JKN Non PBI', labelEn: 'JKN Non-PBI', color: '#047857' },
  { key: 'jkn_pbi', labelId: 'JKN PBI', labelEn: 'JKN PBI', color: '#1d4ed8' },
  { key: 'umum', labelId: 'Umum / Mandiri', labelEn: 'Self-Pay', color: '#b45309' },
  { key: 'lainnya', labelId: 'Asuransi Lainnya', labelEn: 'Private / Other', color: '#334155' },
];

const UNITS = ['ALL', 'IRJ', 'IGD', 'IRNA', 'PNJ'];

const SimrsServiceBedSection = ({ data, loading, error, onRetry, formatIDR }) => {
  const { i18n, t } = useTranslation();
  const isEn = i18n.language === 'en';
  const [chartMode, setChartMode] = useState('visits');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [activePayerIdx, setActivePayerIdx] = useState(0);
  const [activeCohortIdx, setActiveCohortIdx] = useState(0);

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

  const buckets = data.service_payer_by_unit?.[unitFilter] || [];
  const cohortDays = data.new_vs_returning || [];
  const beds = data.bed_occupancy || [];
  const surgeries = data.surgeries || [];

  const maxPayerVal = Math.max(
    1,
    ...buckets.map((b) => (chartMode === 'visits' ? b.total_visits : b.total_rev))
  );
  const selectedBucket = buckets[Math.min(activePayerIdx, Math.max(0, buckets.length - 1))];

  const maxCohortVal = Math.max(
    1,
    ...cohortDays.flatMap((c) => [c.new_patients, c.returning_patients])
  );
  const selectedCohort = cohortDays[Math.min(activeCohortIdx, Math.max(0, cohortDays.length - 1))];

  const totalNewCohort = cohortDays.reduce((acc, c) => acc + c.new_patients, 0);
  const totalRetCohort = cohortDays.reduce((acc, c) => acc + c.returning_patients, 0);
  const totalCohortAll = Math.max(1, totalNewCohort + totalRetCohort);
  const newSharePct = ((totalNewCohort / totalCohortAll) * 100).toFixed(1);

  const svgW = 540;
  const svgH = 220;
  const padL = 48;
  const padR = 14;
  const padT = 16;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const formatAxisVal = (val) => {
    if (chartMode === 'visits') return String(Math.round(val));
    if (val >= 1000000000) return `${(val / 1000000000).toFixed(1)}M`;
    if (val >= 1000000) return `${Math.round(val / 1000000)}Jt`;
    if (val >= 1000) return `${Math.round(val / 1000)}rb`;
    return String(Math.round(val));
  };

  return (
    <>
      <div className="simrs-grid-2">
        {/* Panel 1: Kunjungan & Pendapatan Harian per Cara Bayar */}
        <section className="simrs-panel" aria-label={t('analytics.simrs.servicePayerTitle')}>
          <div className="simrs-head">
            <div className="simrs-title-wrap">
              <div className="simrs-title-row">
                <Wallet size={18} color="#047857" aria-hidden="true" />
                <h2 className="simrs-title">{t('analytics.simrs.servicePayerTitle')}</h2>
              </div>
              <p className="simrs-subtitle">{t('analytics.simrs.servicePayerSub')}</p>
            </div>
            <span className="simrs-source-tag simrs-source-tag--db">
              {t('analytics.simrs.sourceSeed')}
            </span>
          </div>

          <div className="simrs-controls-row">
            <div className="simrs-chip-group" role="group" aria-label={isEn ? 'Metric toggle' : 'Pilih metrik'}>
              <button
                type="button"
                className={`simrs-chip-btn ${chartMode === 'visits' ? 'active' : ''}`}
                onClick={() => setChartMode('visits')}
              >
                {t('analytics.simrs.modeVisits')}
              </button>
              <button
                type="button"
                className={`simrs-chip-btn ${chartMode === 'revenue' ? 'active' : ''}`}
                onClick={() => setChartMode('revenue')}
              >
                {t('analytics.simrs.modeRevenue')}
              </button>
            </div>

            <div className="simrs-chip-group" role="group" aria-label={isEn ? 'Unit filter' : 'Filter unit'}>
              {UNITS.map((u) => (
                <button
                  key={u}
                  type="button"
                  className={`simrs-chip-btn ${unitFilter === u ? 'active' : ''}`}
                  onClick={() => setUnitFilter(u)}
                >
                  {u === 'ALL' ? (isEn ? 'All' : 'Semua') : u}
                </button>
              ))}
            </div>
          </div>

          {buckets.length === 0 ? (
            <div className="simrs-state-box">{t('analytics.simrs.empty')}</div>
          ) : (
            <>
              <div className="simrs-svg-wrap">
                <svg className="simrs-svg" viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label={t('analytics.simrs.servicePayerTitle')}>
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padT + plotH - ratio * plotH;
                    return (
                      <g key={ratio}>
                        <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                        <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#475569" fontWeight="600">
                          {formatAxisVal(maxPayerVal * ratio)}
                        </text>
                      </g>
                    );
                  })}

                  {buckets.map((b, idx) => {
                    const colSlot = plotW / buckets.length;
                    const barW = Math.min(36, colSlot * 0.56);
                    const x = padL + idx * colSlot + (colSlot - barW) / 2;
                    let currY = padT + plotH;

                    const segments = PAYER_SERIES.map((ps) => {
                      const raw = chartMode === 'visits' ? b[`${ps.key}_visits`] : b[`${ps.key}_rev`];
                      const h = (raw / maxPayerVal) * plotH;
                      currY -= h;
                      return { ...ps, val: raw, y: currY, h };
                    });

                    const totLabel = chartMode === 'visits' ? `${b.total_visits} pasien` : formatIDR(b.total_rev);
                    const isFocused = activePayerIdx === idx;

                    return (
                      <g
                        key={b.date_label}
                        className="simrs-bar-focusable"
                        role="button"
                        tabIndex={0}
                        aria-label={`${b.date_label}: ${totLabel}`}
                        onMouseEnter={() => setActivePayerIdx(idx)}
                        onFocus={() => setActivePayerIdx(idx)}
                        onClick={() => setActivePayerIdx(idx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActivePayerIdx(idx);
                          }
                        }}
                      >
                        {isFocused && (
                          <rect
                            x={x - 3}
                            y={padT}
                            width={barW + 6}
                            height={plotH}
                            rx="4"
                            fill="#f1f5f9"
                          />
                        )}
                        {segments.map((seg) =>
                          seg.h > 0 ? (
                            <rect
                              key={seg.key}
                              x={x}
                              y={seg.y}
                              width={barW}
                              height={Math.max(2, seg.h)}
                              fill={seg.color}
                            />
                          ) : null
                        )}
                        <text x={x + barW / 2} y={svgH - 12} textAnchor="middle" fontSize="10" fill="#334155" fontWeight="700">
                          {b.date_label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {selectedBucket && (
                <div className="simrs-inspect-strip" aria-live="polite">
                  <strong>{selectedBucket.date_label} ({unitFilter})</strong>
                  <span>
                    {chartMode === 'visits'
                      ? `Non PBI: ${selectedBucket.jkn_non_pbi_visits} | PBI: ${selectedBucket.jkn_pbi_visits} | Umum: ${selectedBucket.umum_visits} | Lainnya: ${selectedBucket.lainnya_visits} (Total ${selectedBucket.total_visits})`
                      : `Non PBI: ${formatIDR(selectedBucket.jkn_non_pbi_rev)} | PBI: ${formatIDR(selectedBucket.jkn_pbi_rev)} | Umum: ${formatIDR(selectedBucket.umum_rev)} | Total: ${formatIDR(selectedBucket.total_rev)}`}
                  </span>
                </div>
              )}

              <div className="simrs-legend">
                {PAYER_SERIES.map((ps) => (
                  <span key={ps.key} className="simrs-legend-item">
                    <span className="simrs-swatch" style={{ backgroundColor: ps.color }} />
                    <span>{isEn ? ps.labelEn : ps.labelId}</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </section>

        {/* Panel 2: Tren Pasien Baru vs Pasien Lama */}
        <section className="simrs-panel" aria-label={t('analytics.simrs.cohortTitle')}>
          <div className="simrs-head">
            <div className="simrs-title-wrap">
              <div className="simrs-title-row">
                <Users size={18} color="#1d4ed8" aria-hidden="true" />
                <h2 className="simrs-title">{t('analytics.simrs.cohortTitle')}</h2>
              </div>
              <p className="simrs-subtitle">{t('analytics.simrs.cohortSub')}</p>
            </div>
            <span className="simrs-source-tag simrs-source-tag--db">
              {t('analytics.simrs.sourceSeed')}
            </span>
          </div>

          {cohortDays.length === 0 ? (
            <div className="simrs-state-box">{t('analytics.simrs.empty')}</div>
          ) : (
            <>
              <div className="simrs-controls-summary">
                <span>
                  {isEn
                    ? `Period share: ${newSharePct}% New`
                    : `Proporsi periode: ${newSharePct}% Pasien Baru`}
                </span>
                <span>
                  {isEn
                    ? `Total ${totalNewCohort + totalRetCohort} visits`
                    : `Total ${totalNewCohort + totalRetCohort} kunjungan`}
                </span>
              </div>

              <div className="simrs-svg-wrap">
                <svg className="simrs-svg" viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label={t('analytics.simrs.cohortTitle')}>
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padT + plotH - ratio * plotH;
                    return (
                      <g key={ratio}>
                        <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                        <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#475569" fontWeight="600">
                          {Math.round(maxCohortVal * ratio)}
                        </text>
                      </g>
                    );
                  })}

                  {cohortDays.map((c, idx) => {
                    const colSlot = plotW / cohortDays.length;
                    const barW = Math.min(18, colSlot * 0.34);
                    const gx = padL + idx * colSlot + (colSlot - barW * 2 - 4) / 2;
                    const newH = (c.new_patients / maxCohortVal) * plotH;
                    const retH = (c.returning_patients / maxCohortVal) * plotH;
                    const isFocused = activeCohortIdx === idx;

                    return (
                      <g
                        key={c.date_label}
                        className="simrs-bar-focusable"
                        role="button"
                        tabIndex={0}
                        aria-label={`${c.date_label}: Baru ${c.new_patients}, Lama ${c.returning_patients}`}
                        onMouseEnter={() => setActiveCohortIdx(idx)}
                        onFocus={() => setActiveCohortIdx(idx)}
                        onClick={() => setActiveCohortIdx(idx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveCohortIdx(idx);
                          }
                        }}
                      >
                        {isFocused && (
                          <rect x={gx - 3} y={padT} width={barW * 2 + 10} height={plotH} rx="4" fill="#f1f5f9" />
                        )}
                        <rect
                          x={gx}
                          y={padT + plotH - newH}
                          width={barW}
                          height={Math.max(2, newH)}
                          rx="3"
                          fill="#047857"
                        />
                        <rect
                          x={gx + barW + 4}
                          y={padT + plotH - retH}
                          width={barW}
                          height={Math.max(2, retH)}
                          rx="3"
                          fill="#1d4ed8"
                        />
                        <text x={gx + barW + 2} y={svgH - 12} textAnchor="middle" fontSize="10" fill="#334155" fontWeight="700">
                          {c.date_label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {selectedCohort && (
                <div className="simrs-inspect-strip" aria-live="polite">
                  <strong>{selectedCohort.date_label}</strong>
                  <span>
                    {isEn
                      ? `New: ${selectedCohort.new_patients} | Returning: ${selectedCohort.returning_patients} | Total: ${selectedCohort.total_patients}`
                      : `Pasien Baru: ${selectedCohort.new_patients} | Pasien Lama: ${selectedCohort.returning_patients} | Total: ${selectedCohort.total_patients}`}
                  </span>
                </div>
              )}

              <div className="simrs-legend">
                <span className="simrs-legend-item">
                  <span className="simrs-swatch" style={{ backgroundColor: '#047857' }} />
                  <span>{isEn ? 'New Patients' : 'Pasien Baru'}</span>
                </span>
                <span className="simrs-legend-item">
                  <span className="simrs-swatch" style={{ backgroundColor: '#1d4ed8' }} />
                  <span>{isEn ? 'Returning Patients' : 'Pasien Lama / Kontrol'}</span>
                </span>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Row 2: Okupansi Tempat Tidur & Tindakan Operasi */}
      <div className="simrs-grid-2">
        <section className="simrs-panel" aria-label={t('analytics.simrs.bedTitle')}>
          <div className="simrs-head">
            <div className="simrs-title-wrap">
              <div className="simrs-title-row">
                <BedDouble size={18} color="#0369a1" aria-hidden="true" />
                <h2 className="simrs-title">{t('analytics.simrs.bedTitle')}</h2>
              </div>
              <p className="simrs-subtitle">{t('analytics.simrs.bedSub')}</p>
            </div>
            <span className="simrs-source-tag">{t('analytics.simrs.sourceSimrs')}</span>
          </div>

          <div className="simrs-hbar-list">
            {beds.map((b) => {
              const barColor = b.bor_pct >= 85 ? '#b91c1c' : b.bor_pct >= 75 ? '#b45309' : '#047857';
              const badgeCls =
                b.bor_pct >= 85
                  ? 'simrs-status-badge--deficit'
                  : b.bor_pct >= 75
                    ? 'simrs-status-badge--warning'
                    : 'simrs-status-badge--surplus';
              return (
                <div key={b.ward_class} className="simrs-hbar-row">
                  <div className="simrs-hbar-meta">
                    <span>{b.ward_class}</span>
                    <span className="simrs-hbar-sub">
                      {b.occupied}/{b.capacity} ({isEn ? `${b.available} free` : `${b.available} tersedia`})
                      {' '}
                      <span className={`simrs-status-badge ${badgeCls}`}>BOR {b.bor_pct}%</span>
                    </span>
                  </div>
                  <div className="simrs-track" aria-hidden="true">
                    <div className="simrs-fill" style={{ width: `${Math.min(100, b.bor_pct)}%`, backgroundColor: barColor }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="simrs-panel" aria-label={t('analytics.simrs.surgeryTitle')}>
          <div className="simrs-head">
            <div className="simrs-title-wrap">
              <div className="simrs-title-row">
                <Scissors size={18} color="#0369a1" aria-hidden="true" />
                <h2 className="simrs-title">{t('analytics.simrs.surgeryTitle')}</h2>
              </div>
              <p className="simrs-subtitle">{t('analytics.simrs.surgerySub')}</p>
            </div>
            <span className="simrs-source-tag">{t('analytics.simrs.sourceSimrs')}</span>
          </div>

          <div className="simrs-hbar-list">
            {surgeries.map((s) => (
              <div key={s.procedure_name} className="simrs-hbar-row">
                <div className="simrs-hbar-meta">
                  <span>{s.procedure_name}</span>
                  <span className="simrs-hbar-sub">
                    {s.count} {isEn ? 'procedures' : 'tindakan'} ({s.share_pct}%)
                  </span>
                </div>
                <div className="simrs-track" aria-hidden="true">
                  <div className="simrs-fill" style={{ width: `${Math.min(100, s.share_pct * 2.6)}%`, backgroundColor: '#0369a1' }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
};

export default SimrsServiceBedSection;
