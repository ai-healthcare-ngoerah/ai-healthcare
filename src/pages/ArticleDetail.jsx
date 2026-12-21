import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, Calendar, User, MessageSquare, Send, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { getPublicArticleBySlug } from '../services/api';
import { applyPageSeo, getSiteBaseUrl } from '../utils/seo';
import ClinicDemoModal from '../components/landing/ClinicDemoModal';
import './ArticleDetail.css';

const formatDate = (isoString, lang) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
};

const ArticleDetail = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const lang = i18n.language === 'en' ? 'en' : 'id';

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const data = await getPublicArticleBySlug(slug, lang);
        if (!cancelled) {
          setArticle(data);
        }
      } catch {
        if (!cancelled) {
          setArticle(null);
          setNotFound(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [slug, lang]);

  useEffect(() => {
    if (!article) {
      if (notFound) {
        applyPageSeo({
          title: lang === 'en' ? 'Article Not Found | USADA AI | SIMANIS' : 'Artikel Tidak Ditemukan | USADA AI | SIMANIS',
          description: lang === 'en'
            ? 'The requested article is unavailable or has not been published.'
            : 'Artikel yang Anda cari tidak tersedia atau belum dipublikasikan.',
          canonicalPath: `/artikel/${slug}`,
          lang,
        });
      }
      return;
    }

    const baseUrl = getSiteBaseUrl();
    const articleUrl = `${baseUrl}/artikel/${article.slug}`;
    const imageAbs = article.image_url
      ? article.image_url.startsWith('http')
        ? article.image_url
        : `${baseUrl}${article.image_url}`
      : `${baseUrl}/logos/usada-ai-icon.png`;

    const alternates = (article.available_locales || []).map((loc) => ({
      hrefLang: loc,
      path: `/artikel/${article.slug}`,
    }));

    applyPageSeo({
      title: article.meta_title || article.title,
      description: article.meta_description || article.summary,
      canonicalPath: `/artikel/${article.slug}`,
      lang,
      ogImage: imageAbs,
      ogType: 'article',
      publishedTime: article.published_at || null,
      modifiedTime: article.content_updated_at || article.published_at || null,
      alternates,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: article.title,
        description: article.meta_description || article.summary,
        image: [imageAbs],
        author: {
          '@type': 'Organization',
          name: article.author || 'Tim Editorial USADA AI | SIMANIS',
        },
        publisher: {
          '@type': 'Organization',
          name: 'USADA AI | SIMANIS (Usada Tech)',
          url: baseUrl,
        },
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': articleUrl,
        },
        inLanguage: article.locale,
        datePublished: article.published_at || undefined,
        dateModified: article.content_updated_at || article.published_at || undefined,
      },
    });
  }, [article, notFound, lang, slug]);

  const handleTryForFree = () => {
    if (user) {
      navigate('/options');
    } else {
      navigate('/login');
    }
  };

  const waText = encodeURIComponent(
    `Halo Tim Usada Tech, saya membaca artikel "${article ? article.title : ''}" dan ingin berkonsultasi mengenai USADA AI | SIMANIS.`
  );
  const waUrl = `https://wa.me/6285183071646?text=${waText}`;

  const publishedLabel = formatDate(article?.published_at, lang);
  const updatedLabel = formatDate(article?.content_updated_at, lang);
  const showUpdated =
    Boolean(updatedLabel) &&
    Boolean(article?.published_at) &&
    article.content_updated_at !== article.published_at;

  return (
    <div className="article-detail-page">
      <nav className="article-navbar">
        <div className="article-nav-left">
          <button className="nav-back-btn" onClick={() => navigate('/artikel')}>
            <ArrowLeft size={18} />
            <span>{lang === 'en' ? 'All Articles' : 'Semua Artikel'}</span>
          </button>
          <div className="nav-brand-wrap" onClick={() => navigate('/')}>
            <img src="/logos/usada-ai-icon.webp" alt="USADA AI" style={{ height: '32px', width: '32px', objectFit: 'contain' }} />
            <div className="nav-brand-title">
              <strong>USADA AI</strong>
              <span>{t('landing.nav.brandSubtitle', 'SIMANIS oleh Usada Tech')}</span>
            </div>
          </div>
        </div>

        <div className="article-nav-right">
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

      {loading ? (
        <main className="article-not-found-page">
          <p style={{ color: '#475569' }}>{lang === 'en' ? 'Loading article...' : 'Memuat artikel...'}</p>
        </main>
      ) : notFound || !article ? (
        <main className="article-not-found-page">
          <div className="not-found-card text-center">
            <h2>{lang === 'en' ? 'Article Not Found' : 'Artikel Tidak Ditemukan'}</h2>
            <p>
              {lang === 'en'
                ? 'This article is unavailable or has not been published in the selected language.'
                : 'Artikel ini tidak tersedia atau belum dipublikasikan dalam bahasa yang dipilih.'}
            </p>
            <button className="btn-primary" onClick={() => navigate('/artikel')}>
              <ArrowLeft size={16} />
              <span>{lang === 'en' ? 'Back to Articles' : 'Kembali ke Daftar Artikel'}</span>
            </button>
          </div>
        </main>
      ) : (
        <main className="article-main-container">
          <article>
            <header className="article-hero-header">
              <div className="article-meta-badges">
                <span className="article-category-badge">{article.topic}</span>
                <span className="article-read-time">
                  <Clock size={14} />
                  <span>
                    {lang === 'en'
                      ? `${article.read_time_minutes} min read`
                      : `${article.read_time_minutes} menit baca`}
                  </span>
                </span>
                {publishedLabel && (
                  <span className="article-date">
                    <Calendar size={14} />
                    <span>{publishedLabel}</span>
                  </span>
                )}
              </div>

              <h1 className="article-headline">{article.title}</h1>

              <div className="article-author-bar">
                <div className="author-avatar">
                  <User size={16} />
                </div>
                <div className="author-info">
                  <strong>{article.author}</strong>
                  <span>
                    {showUpdated
                      ? (lang === 'en' ? `Updated ${updatedLabel}` : `Diperbarui ${updatedLabel}`)
                      : (lang === 'en' ? 'USADA AI | SIMANIS Editorial' : 'Tim Editorial USADA AI | SIMANIS')}
                  </span>
                </div>
              </div>
            </header>

            {article.image_url && (
              <div className="article-featured-banner">
                <img src={article.image_url} alt={article.title} className="article-featured-img" />
              </div>
            )}

            <div className="article-lead-box">
              <p>{article.summary}</p>
            </div>

            <div className="article-content-body">
              {(article.sections || []).map((section, sectionIdx) => (
                <section key={sectionIdx} className="article-section-block">
                  <h2 className="article-subheading">{section.heading}</h2>
                  {(section.paragraphs || []).map((paragraph, pIdx) => (
                    <p key={pIdx} className="article-paragraph">{paragraph}</p>
                  ))}
                </section>
              ))}
            </div>

            {Array.isArray(article.sources) && article.sources.length > 0 && (
              <aside className="article-sources-box" aria-label={lang === 'en' ? 'Sources' : 'Sumber Referensi'}>
                <h2 className="article-sources-title">
                  {lang === 'en' ? 'Sources & References' : 'Sumber & Referensi'}
                </h2>
                <ul className="article-sources-list">
                  {article.sources.map((src, idx) => (
                    <li key={idx}>
                      <a href={src.url} target="_blank" rel="noopener noreferrer">
                        <span>{src.name}</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </aside>
            )}
          </article>

          <section className="article-cta-banner">
            <div className="cta-banner-content">
              <div className="cta-banner-badge">
                <span>USADA AI | SIMANIS</span>
              </div>
              <h2>
                {lang === 'en'
                  ? 'Discuss USADA AI | SIMANIS for your facility'
                  : 'Diskusikan penerapan USADA AI | SIMANIS di faskes Anda'}
              </h2>
              <p>
                {lang === 'en'
                  ? 'Schedule a session with Usada Tech to review SOAP scribing, WhatsApp patient booking, and BPJS claim verification workflows.'
                  : 'Jadwalkan sesi bersama tim Usada Tech untuk meninjau alur rekam medis SOAP, pendaftaran WhatsApp, dan verifikasi klaim BPJS.'}
              </p>
              <div className="cta-banner-buttons">
                <button className="btn-primary" onClick={() => setIsDemoModalOpen(true)}>
                  <Send size={16} />
                  <span>{lang === 'en' ? 'Request a Demo' : 'Minta Jadwal Demo'}</span>
                </button>
                <a href={waUrl} target="_blank" rel="noopener noreferrer" className="btn-wa-action">
                  <MessageSquare size={16} />
                  <span>{lang === 'en' ? 'Chat on WhatsApp' : 'Hubungi lewat WhatsApp'}</span>
                </a>
              </div>
            </div>
          </section>

          <div className="article-bottom-nav">
            <button className="nav-back-link" onClick={() => navigate('/artikel')}>
              <ArrowLeft size={16} />
              <span>{lang === 'en' ? 'Back to All Articles' : 'Kembali ke Semua Artikel'}</span>
            </button>
          </div>
        </main>
      )}

      <footer className="article-footer">
        <p>{t('landing.footer.copyright')}</p>
      </footer>

      <ClinicDemoModal
        isOpen={isDemoModalOpen}
        onClose={() => setIsDemoModalOpen(false)}
      />
    </div>
  );
};

export default ArticleDetail;
