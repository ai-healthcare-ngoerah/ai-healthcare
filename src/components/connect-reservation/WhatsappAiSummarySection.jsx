import React from 'react';
import { RefreshCw, Sparkles, ListChecks, Zap } from 'lucide-react';

const WhatsappAiSummarySection = ({
  summaryTimeframe,
  setSummaryTimeframe,
  summaryData,
  loadingSummary,
  fetchAISummary,
}) => {
  return (
    <div className="cr-tab-content-card">
      <div className="cr-summary-header-row">
        <div>
          <h3>Ringkasan Eksekutif &amp; Analitik Triase AI</h3>
          <p>Rekapitulasi otomatis tren keluhan pasien, efektivitas pendaftaran mandiri, dan rekomendasi operasional faskes.</p>
        </div>

        <div className="cr-summary-actions">
          <div className="cr-timeframe-selector">
            <button
              className={`cr-tf-btn ${summaryTimeframe === 'day' ? 'active' : ''}`}
              onClick={() => setSummaryTimeframe('day')}
            >
              Hari Ini
            </button>
            <button
              className={`cr-tf-btn ${summaryTimeframe === 'week' ? 'active' : ''}`}
              onClick={() => setSummaryTimeframe('week')}
            >
              7 Hari Terakhir
            </button>
            <button
              className={`cr-tf-btn ${summaryTimeframe === 'month' ? 'active' : ''}`}
              onClick={() => setSummaryTimeframe('month')}
            >
              30 Hari
            </button>
          </div>

          <button
            className="cr-btn-outline"
            onClick={() => fetchAISummary(summaryTimeframe)}
            disabled={loadingSummary}
          >
            <RefreshCw size={15} className={loadingSummary ? 'cr-spin' : ''} />
            <span>{loadingSummary ? 'Memuat...' : 'Analisis Ulang'}</span>
          </button>
        </div>
      </div>

      {loadingSummary ? (
        <div className="cr-loading-state" style={{ padding: '60px 0' }}>
          <Sparkles size={28} className="cr-spin" color="#10b981" />
          <p>Kecerdasan Buatan sedang mengekstrak analitik konsultasi...</p>
        </div>
      ) : (
        <div className="cr-summary-grid">
          {/* Metrics KPI Cards */}
          <div className="cr-summary-kpi-row">
            <div className="cr-kpi-card">
              <span className="cr-kpi-label">Total Pesan Diproses</span>
              <div className="cr-kpi-val">
                {summaryData?.metrics?.total_messages ?? summaryData?.total_messages ?? 0}
              </div>
              <span className="cr-kpi-hint">Dari seluruh saluran faskes</span>
            </div>
            <div className="cr-kpi-card">
              <span className="cr-kpi-label">Tingkat Konfirmasi Tiket</span>
              <div className="cr-kpi-val text-emerald">
                {summaryData?.metrics?.confirmation_rate_percent ?? summaryData?.confirmation_rate ?? 0}%
              </div>
              <span className="cr-kpi-hint">Reservasi terbit dari pesan masuk</span>
            </div>
            <div className="cr-kpi-card">
              <span className="cr-kpi-label">Pasien Unik Terlayani</span>
              <div className="cr-kpi-val text-blue">
                {summaryData?.metrics?.unique_patients ?? 0}
              </div>
              <span className="cr-kpi-hint">Kontak pasien terdata pada periode ini</span>
            </div>
          </div>

          {/* Executive Overview & Action Items */}
          <div className="cr-summary-insights-row">
            <div className="cr-insight-box">
              <div className="cr-insight-title">
                <ListChecks size={18} color="#059669" />
                <h4>Ringkasan Eksekutif Pola Pasien</h4>
              </div>
              <p className="cr-insight-text">
                {Array.isArray(summaryData?.summary?.executive_overview)
                  ? summaryData.summary.executive_overview.join(' ')
                  : (summaryData?.summary?.executive_overview || 'Belum ada data ringkasan untuk periode yang dipilih.')}
              </p>
            </div>

            <div className="cr-insight-box">
              <div className="cr-insight-title">
                <Zap size={18} color="#0284c7" />
                <h4>Rekomendasi Tindakan Staf Loket</h4>
              </div>
              {(() => {
                const rawItems = summaryData?.summary?.staff_action_items;
                const actionItems = Array.isArray(rawItems)
                  ? rawItems.filter(Boolean)
                  : (typeof rawItems === 'string' && rawItems.trim() ? [rawItems.trim()] : []);
                if (actionItems.length === 0) {
                  return (
                    <p className="cr-insight-text">
                      Belum ada rekomendasi tindakan untuk periode ini. Klik Analisis Ulang setelah ada interaksi masuk.
                    </p>
                  );
                }
                return (
                  <ul className="cr-action-list">
                    {actionItems.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WhatsappAiSummarySection;
