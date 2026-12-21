import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, Calendar, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { getPublicArticles } from '../services/api';
import { applyPageSeo } from '../utils/seo';
import './ArticlesList.css';

const formatPublishedDate = (isoString, lang) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
};

const ArticlesList = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const lang = i18n.language === 'en' ? 'en' : 'id';

  useEffect(() => {
    const title = lang === 'en'
      ? 'Healthcare AI Articles & Guides | USADA AI | SIMANIS'
      : 'Artikel & Panduan Otomasi Klinis | USADA AI | SIMANIS';
    const description = lang === 'en'
      ? 'Guides on clinical documentation, WhatsApp patient booking, PMK 24/2022 electronic medical records, and outpatient workflows from USADA AI | SIMANIS.'
      : 'Panduan dokumentasi klinis SOAP, pendaftaran pasien via WhatsApp, keamanan rekam medis PMK 24/2022, dan alur poli rawat jalan dari USADA AI | SIMANIS.';

    applyPageSeo({
      title,
      description,
      canonicalPath: '/artikel',
      lang,
      alternates: [
        { hrefLang: 'id', path: '/artikel' },
        { hrefLang: 'en', path: '/artikel' },
      ],
    });
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await getPublicArticles(lang, 50);
        if (!cancelled) {
          setArticles(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            lang === 'en'
              ? 'Unable to load articles right now. Please try again shortly.'
              : 'Artikel belum dapat dimuat saat ini. Silakan coba beberapa saat lagi.'
          );
          console.error('Failed to load articles:', err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [lang]);

  const handleTryForFree = () => {
    if (user) {
      navigate('/options');
    } else {
      navigate('/login');
    }
  };

  return (
    <div className="articles-list-page">
      <nav className="articles-navbar">
        <div className="articles-nav-left">
          <button className="nav-back-btn" onClick={() => navigate('/')}>
            <ArrowLeft size={18} />
            <span>{lang === 'en' ? 'Back to Home' : 'Kembali ke Beranda'}</span>
          </button>
          <div className="nav-brand-wrap" onClick={() => navigate('/')}>
            <img src="/logos/usada-ai-icon.webp" alt="USADA AI" style={{ height: '32px', width: '32px', objectFit: 'contain' }} />
            <div className="nav-brand-title">
              <strong>USADA AI</strong>
              <span>{t('landing.nav.brandSubtitle', 'SIMANIS oleh Usada Tech')}</span>
            </div>
          </div>
        </div>

        <div className="articles-nav-right">
          <button
            onClick={() => i18n.changeLanguage(lang === 'en' ? 'id' : 'en')}
            className="lang-toggle-btn"
            style={{
              background: 'transparent',
              border: '1px solid var(--border-color, #cbd5e1)',
              borderRadius: '8px',
              padding: '0.4rem 0.8rem',
              fontWeight: 600,
              fontSize: '0.875rem',
              color: 'var(--text-main, #0f172a)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              transition: 'all 0.2s ease'
            }}
          >
            {lang === 'en' ? 'EN' : 'ID'}
          </button>
          <button className="btn-primary btn-sm" onClick={handleTryForFree}>
            {t('landing.nav.tryFree')}
          </button>
        </div>
      </nav>

      <main className="articles-directory-container">
        <header className="articles-directory-header text-center">
          <span className="directory-badge">
            <span>{t('landing.articlesDirectory.badge', 'Pusat Edukasi Medis')}</span>
          </span>
          <h1>{t('landing.articlesDirectory.title', 'Wawasan & Panduan Digitalisasi Klinik')}</h1>
        </header>

        {loading && (
          <p className="text-center" style={{ color: '#475569', padding: '2rem 0' }}>
            {lang === 'en' ? 'Loading articles...' : 'Memuat daftar artikel...'}
          </p>
        )}

        {!loading && error && (
          <p className="text-center" style={{ color: '#b91c1c', padding: '2rem 0' }}>
            {error}
          </p>
        )}

        {!loading && !error && articles.length === 0 && (
          <p className="text-center" style={{ color: '#475569', padding: '2rem 0' }}>
            {lang === 'en' ? 'No published articles available yet.' : 'Belum ada artikel yang dipublikasikan.'}
          </p>
        )}

        {!loading && !error && articles.length > 0 && (
          <div className="directory-cards-grid">
            {articles.map((art) => (
              <article key={art.slug} className="directory-article-card">
                {art.image_url && (
                  <div className="directory-thumb-wrapper">
                    <img
                      src={art.image_url}
                      alt={art.title}
                      className="directory-thumb-img"
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="directory-card-body">
                  <div className="card-top-meta">
                    <span className="card-tag">{art.topic}</span>
                    <span className="card-read-time">
                      <Clock size={13} />
                      <span>
                        {lang === 'en'
                          ? `${art.read_time_minutes} min read`
                          : `${art.read_time_minutes} menit baca`}
                      </span>
                    </span>
                  </div>

                  <h2>{art.title}</h2>
                  <p>{art.summary}</p>

                  <div className="card-bottom-bar">
                    <span className="card-date">
                      <Calendar size={13} />
                      <span>{formatPublishedDate(art.published_at, lang)}</span>
                    </span>
                    <button
                      className="card-read-more-btn"
                      onClick={() => navigate(`/artikel/${art.slug}`)}
                    >
                      <span>{t('landing.articles.readMore', 'Selengkapnya')}</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer className="articles-footer text-center">
        <p>{t('landing.footer.copyright')}</p>
      </footer>
    </div>
  );
};

export default ArticlesList;
