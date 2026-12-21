export const getSiteBaseUrl = () => {
  const configured = import.meta.env.VITE_SITE_URL || 'https://usadaai.vercel.app';
  return configured.replace(/\/+$/, '');
};

const upsertMeta = (selector, attrs) => {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([key, value]) => {
    if (value) el.setAttribute(key, value);
  });
};

const upsertLink = (selector, attrs) => {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('link');
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([key, value]) => {
    if (value) el.setAttribute(key, value);
  });
};

const removeMatchingLinks = (selector) => {
  document.head.querySelectorAll(selector).forEach((node) => node.remove());
};

export const applyPageSeo = ({
  title,
  description,
  canonicalPath = '/',
  lang = 'id',
  ogImage = '/logos/usada-ai-icon.png',
  ogType = 'website',
  publishedTime = null,
  modifiedTime = null,
  alternates = [],
  jsonLd = null,
}) => {
  const baseUrl = getSiteBaseUrl();
  const normalizedPath = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`;
  const canonicalUrl = `${baseUrl}${normalizedPath}`;
  const absoluteImage = ogImage.startsWith('http')
    ? ogImage
    : `${baseUrl}${ogImage.startsWith('/') ? ogImage : `/${ogImage}`}`;

  document.documentElement.lang = lang === 'en' ? 'en' : 'id';
  if (title) document.title = title;

  if (description) {
    upsertMeta('meta[name="description"]', { name: 'description', content: description });
    upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description });
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description });
  }

  if (title) {
    upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title });
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
  }

  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: ogType });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: absoluteImage });
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: 'USADA AI | SIMANIS' });
  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: absoluteImage });

  upsertLink('link[rel="canonical"]', { rel: 'canonical', href: canonicalUrl });

  if (publishedTime) {
    upsertMeta('meta[property="article:published_time"]', {
      property: 'article:published_time',
      content: publishedTime,
    });
  } else {
    document.head.querySelector('meta[property="article:published_time"]')?.remove();
  }

  if (modifiedTime) {
    upsertMeta('meta[property="article:modified_time"]', {
      property: 'article:modified_time',
      content: modifiedTime,
    });
  } else {
    document.head.querySelector('meta[property="article:modified_time"]')?.remove();
  }

  removeMatchingLinks('link[rel="alternate"][data-seo-hreflang="true"]');
  if (Array.isArray(alternates)) {
    alternates.forEach(({ hrefLang, path }) => {
      if (!hrefLang || !path) return;
      const link = document.createElement('link');
      link.setAttribute('rel', 'alternate');
      link.setAttribute('hreflang', hrefLang);
      link.setAttribute('href', path.startsWith('http') ? path : `${baseUrl}${path}`);
      link.setAttribute('data-seo-hreflang', 'true');
      document.head.appendChild(link);
    });
  }

  const ldId = 'simanis-structured-data';
  document.getElementById(ldId)?.remove();
  if (jsonLd) {
    const script = document.createElement('script');
    script.id = ldId;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(jsonLd);
    document.head.appendChild(script);
  }
};
