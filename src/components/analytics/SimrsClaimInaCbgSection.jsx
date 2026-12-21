import { FileCheck2, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './SimrsCharts.css';

const SimrsClaimInaCbgSection = ({ data, loading, error, onRetry, formatIDR }) => {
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

  const cbg = data.ina_cbg_summary;
  const deficits = data.ina_cbg_top_deficits || [];
  const cq = data.claim_quality;

  const maxBarCompare = Math.max(1, cbg?.total_tarif_rs_idr || 0, cbg?.total_ina_cbg_idr || 0, cbg?.total_biaya_pokok_idr || 0);
  const compareBars = [
    { label: isEn ? 'INA-CBG Ceiling' : 'Plafon INA-CBG', value: cbg?.total_ina_cbg_idr || 0, color: '#047857' },
    { label: isEn ? 'Hospital Unit Cost' : 'Biaya Pokok RS', value: cbg?.total_biaya_pokok_idr || 0, color: '#1d4ed8' },
    { label: isEn ? 'Hospital Billed Tariff' : 'Tarif Jual RS', value: cbg?.total_tarif_rs_idr || 0, color: '#475569' },
  ];

  const catColors = ['#b91c1c', '#b45309', '#1d4ed8', '#334155'];
  const recentChecks = cq?.recent_checks || [];

  return (
    <div className="simrs-grid-2">
      {/* Paket 1: Kendali Biaya & Margin INA-CBG */}
      <section className="simrs-panel" aria-label={t('analytics.simrs.inaCbgTitle')}>
        <div className="simrs-head">
          <div className="simrs-title-wrap">
            <div className="simrs-title-row">
              <ShieldAlert size={18} color="#b45309" aria-hidden="true" />
              <h2 className="simrs-title">{t('analytics.simrs.inaCbgTitle')}</h2>
            </div>
            <p className="simrs-subtitle">{t('analytics.simrs.inaCbgSub')}</p>
          </div>
          <span className="simrs-source-tag simrs-source-tag--db">
            {t('analytics.simrs.sourceBillingDb')}
          </span>
        </div>

        <div className="simrs-metric-pills">
          <div className="simrs-stat-tile">
            <span className="simrs-stat-tile-lbl">Surplus</span>
            <span className="simrs-stat-tile-val" style={{ color: '#065f46' }}>{cbg?.surplus_pct ?? 0}%</span>
            <span className="simrs-stat-tile-sub">{cbg?.surplus_count ?? 0} {isEn ? 'cases' : 'kasus'}</span>
          </div>
          <div className="simrs-stat-tile">
            <span className="simrs-stat-tile-lbl">Warning</span>
            <span className="simrs-stat-tile-val" style={{ color: '#92400e' }}>{cbg?.warning_pct ?? 0}%</span>
            <span className="simrs-stat-tile-sub">{cbg?.warning_count ?? 0} {isEn ? 'cases' : 'kasus'}</span>
          </div>
          <div className="simrs-stat-tile">
            <span className="simrs-stat-tile-lbl">{isEn ? 'Deficit' : 'Defisit'}</span>
            <span className="simrs-stat-tile-val" style={{ color: '#991b1b' }}>{cbg?.deficit_pct ?? 0}%</span>
            <span className="simrs-stat-tile-sub">{cbg?.deficit_count ?? 0} {isEn ? 'cases' : 'kasus'}</span>
          </div>
        </div>

        <div className="simrs-hbar-list">
          {compareBars.map((item) => (
            <div key={item.label} className="simrs-hbar-row">
              <div className="simrs-hbar-meta">
                <span>{item.label}</span>
                <span className="simrs-hbar-sub">{formatIDR(item.value)}</span>
              </div>
              <div className="simrs-track" aria-hidden="true">
                <div
                  className="simrs-fill"
                  style={{ width: `${Math.min(100, (item.value / maxBarCompare) * 100)}%`, backgroundColor: item.color }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="simrs-table-wrap">
          <table className="simrs-table">
            <thead>
              <tr>
                <th>{isEn ? 'Diagnosis & Grouper' : 'Diagnosis & Grouper'}</th>
                <th>{isEn ? 'Cases' : 'Kasus'}</th>
                <th>{isEn ? 'Net Margin' : 'Selisih Margin'}</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {deficits.map((row) => {
                const badgeCls =
                  row.status === 'Defisit'
                    ? 'simrs-status-badge--deficit'
                    : row.status === 'Warning'
                      ? 'simrs-status-badge--warning'
                      : 'simrs-status-badge--surplus';
                return (
                  <tr key={row.icd10_code}>
                    <td>
                      <strong>{row.icd10_code}</strong> ({row.grouper_code})<br />
                      <span style={{ color: '#475569', fontSize: '0.74rem' }}>{row.diagnosis_name}</span>
                    </td>
                    <td>{row.cases_count}</td>
                    <td style={{ fontWeight: 700, color: row.margin_idr < 0 ? '#b91c1c' : '#047857' }}>
                      {row.margin_idr < 0 ? `-${formatIDR(Math.abs(row.margin_idr))}` : `+${formatIDR(row.margin_idr)}`}
                    </td>
                    <td>
                      <span className={`simrs-status-badge ${badgeCls}`}>{row.status}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Paket 2: Kualitas Audit Klaim BPJS AI (DocumentCheck Nyata, Tanpa Approved Rate) */}
      <section className="simrs-panel" aria-label={t('analytics.simrs.claimQualityTitle')}>
        <div className="simrs-head">
          <div className="simrs-title-wrap">
            <div className="simrs-title-row">
              <FileCheck2 size={18} color="#047857" aria-hidden="true" />
              <h2 className="simrs-title">{t('analytics.simrs.claimQualityTitle')}</h2>
            </div>
            <p className="simrs-subtitle">{t('analytics.simrs.claimQualitySub')}</p>
          </div>
          <span className="simrs-source-tag simrs-source-tag--db">
            {t('analytics.simrs.sourceActualDb')}
          </span>
        </div>

        <div className="simrs-metric-pills">
          <div className="simrs-stat-tile">
            <span className="simrs-stat-tile-lbl">{isEn ? 'Audited Claims' : 'Berkas Diaudit'}</span>
            <span className="simrs-stat-tile-val">{cq?.total_checks ?? 0}</span>
            <span className="simrs-stat-tile-sub">{isEn ? 'BPJS PDF Checks' : 'Evaluasi Klaim PDF'}</span>
          </div>
          <div className="simrs-stat-tile">
            <span className="simrs-stat-tile-lbl">{isEn ? 'Complete / Clean' : 'Dokumen Lengkap'}</span>
            <span className="simrs-stat-tile-val" style={{ color: '#065f46' }}>{cq?.complete_checks ?? 0}</span>
            <span className="simrs-stat-tile-sub">{cq?.needs_review_checks ?? 0} {isEn ? 'need revision' : 'perlu perbaikan'}</span>
          </div>
          <div className="simrs-stat-tile">
            <span className="simrs-stat-tile-lbl">{isEn ? 'Avg Dispute Risk' : 'Rata-rata Risiko Dispute'}</span>
            <span className="simrs-stat-tile-val" style={{ color: '#92400e' }}>{cq?.avg_dispute_risk ?? 0}</span>
            <span className="simrs-stat-tile-sub">{isEn ? 'Scale 0-100' : 'Skor Risiko 0-100'}</span>
          </div>
        </div>

        {(cq?.total_checks ?? 0) === 0 ? (
          <div className="simrs-state-box">{t('analytics.simrs.empty')}</div>
        ) : (
          <>
            <div className="simrs-hbar-list">
              {(cq?.categories || []).map((cat, idx) => (
                <div key={cat.key} className="simrs-hbar-row">
                  <div className="simrs-hbar-meta">
                    <span>{cat.label}</span>
                    <span className="simrs-hbar-sub">
                      {cat.count} {isEn ? 'findings' : 'temuan'} ({cat.percentage}%)
                    </span>
                  </div>
                  <div className="simrs-track" aria-hidden="true">
                    <div
                      className="simrs-fill"
                      style={{
                        width: `${Math.min(100, cat.percentage)}%`,
                        backgroundColor: catColors[idx % catColors.length],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {recentChecks.length > 0 && (
              <div className="simrs-table-wrap">
                <table className="simrs-table">
                  <thead>
                    <tr>
                      <th>{isEn ? 'Recent Claim File' : 'Berkas Klaim Terbaru'}</th>
                      <th>{isEn ? 'Date' : 'Tanggal'}</th>
                      <th>{isEn ? 'Dispute Risk' : 'Risiko'}</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentChecks.map((rc) => {
                      const isClean = rc.status_label === 'Lengkap';
                      return (
                        <tr key={rc.id}>
                          <td>
                            <strong>{rc.file_name}</strong>
                            <br />
                            <span style={{ color: '#475569', fontSize: '0.74rem' }}>
                              {rc.issues_count} {isEn ? 'findings' : 'temuan'}
                            </span>
                          </td>
                          <td>{rc.checked_at}</td>
                          <td style={{ fontWeight: 700, color: rc.dispute_risk_score >= 60 ? '#b91c1c' : '#334155' }}>
                            {rc.dispute_risk_score}
                          </td>
                          <td>
                            <span className={`simrs-status-badge ${isClean ? 'simrs-status-badge--surplus' : 'simrs-status-badge--warning'}`}>
                              {rc.status_label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};

export default SimrsClaimInaCbgSection;
