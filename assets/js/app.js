/* ==========================================================================
   Pastel retro portfolio — front-end
   Content comes from content/site.json and content/projects.json
   (both editable through the Sveltia CMS at /admin/).
   ========================================================================== */
(() => {
  'use strict';

  document.documentElement.classList.add('js');

  const SITE_ROOT = new URL('./', document.baseURI);
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const arr = (value) => (Array.isArray(value) ? value : []);
  const str = (value) => (typeof value === 'string' ? value : value == null ? '' : String(value));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  /* -------------------------------------------------------------- security helpers */

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => str(value).replace(/[&<>"']/g, (ch) => ESC[ch]);
  const unesc = (value) =>
    str(value)
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

  /**
   * Allow only http(s), mailto (for links) or relative URLs.
   * Rejects javascript:, data:, protocol-relative //host and other trick schemes.
   */
  function safeUrl(raw, { image = false } = {}) {
    const url = str(raw).trim();
    if (!url) return '';
    if (/[\u0000-\u001f\u007f\s]/.test(url)) return '';
    if (image) {
      if (/^https:\/\//i.test(url)) return url;
    } else if (/^(https?:|mailto:)/i.test(url)) {
      return url;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return '';
    if (/^[\\/]{2}/.test(url) || url.startsWith('\\')) return '';
    return url;
  }

  /** Resolve a stored asset path (e.g. "assets/uploads/pic.webp" or "/assets/...") against the site root. */
  function assetUrl(raw) {
    const safe = safeUrl(raw, { image: true });
    if (!safe) return '';
    if (/^https:\/\//i.test(safe)) return safe;
    return new URL(safe.replace(/^\/+/, ''), SITE_ROOT).href;
  }

  /* -------------------------------------------------------------- editor HTML sanitiser
     The CMS editor inserts images as raw HTML blocks such as
     <figure><img src="/assets/uploads/x.webp" title="…"><figcaption>…</figcaption></figure>.
     Only an allowlist of harmless tags/attributes is kept; everything is rebuilt
     through DOM APIs so event handlers, scripts and unsafe URLs never survive. */

  const HTML_TAGS_ALLOWED = new Set([
    'FIGURE', 'FIGCAPTION', 'IMG', 'A', 'BR', 'HR', 'P', 'STRONG', 'EM', 'B', 'I',
    'CODE', 'PRE', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'SPAN', 'SUB', 'SUP',
  ]);
  const HTML_TAGS_DROPPED = new Set([
    'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT',
    'BUTTON', 'TEXTAREA', 'SELECT', 'OPTION', 'LINK', 'META', 'BASE', 'TEMPLATE',
    'NOSCRIPT', 'VIDEO', 'AUDIO', 'SOURCE', 'CANVAS',
  ]);
  const RAW_HTML_BLOCK_START =
    /^<\/?(?:figure|figcaption|img|div|p|section|picture|a|span|strong|em|b|i|h[1-6]|ul|ol|li|blockquote|pre|table|hr|br)\b/i;

  function sanitizeHtml(raw) {
    const source = str(raw).trim();
    if (!source) return '';

    // Parsing inside a <template> is inert: scripts don't run and images don't load.
    const parsed = document.createElement('template');
    parsed.innerHTML = source;
    const output = document.createDocumentFragment();

    const copyAllowed = (from, to) => {
      Array.from(from.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          to.append(document.createTextNode(node.nodeValue || ''));
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const tag = node.tagName.toUpperCase();
        if (HTML_TAGS_DROPPED.has(tag)) return;
        if (!HTML_TAGS_ALLOWED.has(tag)) {
          copyAllowed(node, to);
          return;
        }

        if (tag === 'IMG') {
          // Resolves "/assets/uploads/…" and relative paths against the site base path.
          const src = assetUrl(node.getAttribute('src') || '');
          if (!src) return;
          const img = document.createElement('img');
          img.setAttribute('src', src);
          img.setAttribute('alt', node.getAttribute('alt') || '');
          const title = node.getAttribute('title');
          if (title) img.setAttribute('title', title);
          img.setAttribute('loading', 'lazy');
          img.setAttribute('decoding', 'async');
          to.append(img);
          return;
        }

        const clean = document.createElement(tag.toLowerCase());
        if (tag === 'A') {
          const href = safeUrl(node.getAttribute('href') || '');
          if (!href) {
            copyAllowed(node, to);
            return;
          }
          clean.setAttribute('href', href);
          if (/^https?:\/\//i.test(href)) {
            clean.setAttribute('target', '_blank');
            clean.setAttribute('rel', 'noopener noreferrer');
          }
          const title = node.getAttribute('title');
          if (title) clean.setAttribute('title', title);
        }
        copyAllowed(node, clean);
        to.append(clean);
      });
    };

    copyAllowed(parsed.content, output);
    const holder = document.createElement('div');
    holder.append(output);
    return holder.innerHTML;
  }

  /* -------------------------------------------------------------- tiny markdown renderer */

  function inlineMd(source) {
    const tokens = [];
    const hold = (html) => {
      tokens.push(html);
      return `\u0000${tokens.length - 1}\u0000`;
    };

    let text = str(source);

    // Inline HTML from the editor: void tags (<img>, <br>, <hr>) and simple paired tags
    const holdHtml = (match) => {
      const safe = sanitizeHtml(match);
      return safe ? hold(safe) : '';
    };
    text = text.replace(/<\/?(?:img|br|hr)\b[^>]*>/gi, holdHtml);
    text = text.replace(/<(a|strong|em|b|i|code|span|sub|sup)\b[^>]*>[\s\S]*?<\/\1>/gi, holdHtml);

    text = esc(text);

    // inline code
    text = text.replace(/`([^`]+)`/g, (_, code) => hold(`<code>${code}</code>`));

    // images
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (match, alt, url) => {
      const src = assetUrl(unesc(url));
      if (!src) return match;
      return hold(`<img src="${esc(src)}" alt="${alt}" loading="lazy" decoding="async">`);
    });

    // links
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, url) => {
      const href = safeUrl(unesc(url));
      if (!href) return match;
      const external = /^https?:\/\//i.test(href);
      const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return hold(`<a href="${esc(href)}"${attrs}>${label}</a>`);
    });

    // emphasis
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    return text.replace(/\u0000(\d+)\u0000/g, (_, index) => tokens[Number(index)] || '');
  }

  function renderMarkdown(markdown) {
    const lines = str(markdown).replace(/\r\n?/g, '\n').split('\n');
    let html = '';
    let paragraph = [];
    let i = 0;

    const flushParagraph = () => {
      if (paragraph.length) {
        html += `<p>${paragraph.map(inlineMd).join(' ')}</p>`;
        paragraph = [];
      }
    };

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        flushParagraph();
        i += 1;
        continue;
      }

      // fenced code block
      if (trimmed.startsWith('```')) {
        flushParagraph();
        const code = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          code.push(lines[i]);
          i += 1;
        }
        i += 1;
        html += `<pre><code>${esc(code.join('\n'))}</code></pre>`;
        continue;
      }

      // raw HTML block from the CMS editor (for example a <figure> image with caption)
      if (RAW_HTML_BLOCK_START.test(trimmed)) {
        flushParagraph();
        let chunk = '';
        let next = i;
        if (/^<figure\b/i.test(trimmed)) {
          while (next < lines.length) {
            const current = lines[next];
            chunk += `${chunk ? '\n' : ''}${current}`;
            next += 1;
            if (/<\/figure>/i.test(current) || !current.trim()) break;
          }
          if (!/<\/figure>/i.test(chunk)) {
            // Unclosed <figure>: only consume its opening line so the rest still renders.
            chunk = lines[i];
            next = i + 1;
          }
        } else {
          chunk = lines[i];
          next = i + 1;
        }
        const safe = sanitizeHtml(chunk);
        if (safe) html += safe;
        i = next;
        continue;
      }

      // heading
      const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        flushParagraph();
        const level = Math.min(heading[1].length + 1, 5);
        html += `<h${level}>${inlineMd(heading[2])}</h${level}>`;
        i += 1;
        continue;
      }

      // horizontal rule
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        flushParagraph();
        html += '<hr>';
        i += 1;
        continue;
      }

      // blockquote
      if (trimmed.startsWith('>')) {
        flushParagraph();
        const quote = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quote.push(lines[i].trim().replace(/^>\s?/, ''));
          i += 1;
        }
        html += `<blockquote><p>${quote.map(inlineMd).join(' ')}</p></blockquote>`;
        continue;
      }

      // unordered list
      if (/^[-*+]\s+/.test(trimmed)) {
        flushParagraph();
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
          i += 1;
        }
        html += `<ul>${items.map((item) => `<li>${inlineMd(item)}</li>`).join('')}</ul>`;
        continue;
      }

      // ordered list
      if (/^\d+[.)]\s+/.test(trimmed)) {
        flushParagraph();
        const items = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
          i += 1;
        }
        html += `<ol>${items.map((item) => `<li>${inlineMd(item)}</li>`).join('')}</ol>`;
        continue;
      }

      paragraph.push(trimmed);
      i += 1;
    }

    flushParagraph();
    return html;
  }

  /* -------------------------------------------------------------- tiny DOM helpers */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function dots() {
    const wrap = el('span', 'window-dots');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.append(el('i'), el('i'), el('i'));
    return wrap;
  }

  function fallbackCover(type) {
    const node = el('div', 'card-fallback', type === 'Project' ? '✦' : '★');
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  function setMeta(name, content) {
    let tag = document.querySelector(`meta[name="${name}"]`);
    if (!tag) {
      tag = document.createElement('meta');
      tag.setAttribute('name', name);
      document.head.append(tag);
    }
    tag.setAttribute('content', content);
  }

  /* -------------------------------------------------------------- data helpers */

  async function loadJson(path) {
    const response = await fetch(new URL(path, SITE_ROOT).href, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status})`);
    return response.json();
  }

  function normalizeList(value) {
    return arr(value)
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') return str(item.label || item.name || item.url || '').trim();
        return '';
      })
      .filter(Boolean);
  }

  function normalizeLink(raw) {
    return {
      label: str(raw && raw.label).trim(),
      url: safeUrl(raw && raw.url),
    };
  }

  function normalizeProject(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    return {
      slug: str(data.slug).trim().toLowerCase(),
      title: str(data.title).trim(),
      type: data.type === 'Project' ? 'Project' : 'Game',
      status: str(data.status).trim(),
      date: str(data.date).trim(),
      featured: data.featured === true,
      tagline: str(data.tagline).trim(),
      cover: str(data.cover).trim(),
      coverAlt: str(data.cover_alt).trim(),
      tags: normalizeList(data.tags),
      links: arr(data.links).map(normalizeLink).filter((link) => link.label && link.url),
      trailerUrl: str(data.trailer_url).trim(),
      description: str(data.description),
      gallery: arr(data.gallery)
        .map((item) => ({
          image: str(item && item.image).trim(),
          alt: str(item && item.alt).trim(),
        }))
        .filter((item) => item.image),
    };
  }

  function formatDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(value));
    if (!match) return '';
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  function yearOf(value) {
    const match = /^(\d{4})/.exec(str(value));
    return match ? match[1] : '';
  }

  function statusClass(status) {
    const slug = str(status).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return ['released', 'in-development', 'prototype', 'archived'].includes(slug) ? `dot--${slug}` : '';
  }

  /** Turn a YouTube / Vimeo URL into a privacy-friendly embed URL. Anything else returns ''. */
  function parseEmbed(raw) {
    let url;
    try {
      url = new URL(str(raw).trim());
    } catch (error) {
      return '';
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');

    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[\w-]{6,}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const fromQuery = url.searchParams.get('v');
      if (fromQuery && /^[\w-]{6,}$/.test(fromQuery)) return `https://www.youtube-nocookie.com/embed/${fromQuery}`;
      const match = /^\/(?:embed|shorts|live)\/([\w-]{6,})/.exec(url.pathname);
      return match ? `https://www.youtube-nocookie.com/embed/${match[1]}` : '';
    }
    if (host === 'vimeo.com') {
      const match = /^\/(\d+)/.exec(url.pathname);
      return match ? `https://player.vimeo.com/video/${match[1]}` : '';
    }
    if (host === 'player.vimeo.com') {
      const match = /^\/video\/(\d+)/.exec(url.pathname);
      return match ? `https://player.vimeo.com/video/${match[1]}` : '';
    }
    return '';
  }

  /* -------------------------------------------------------------- site content */

  /**
   * Fill a CMS-managed image frame. When no image is set (or it fails to load)
   * the frame shows a blank pastel placeholder panel instead.
   */
  function renderSiteImage(container, rawSrc, rawAlt) {
    if (!container) return;

    const showPlaceholder = () => {
      const panel = el('div', 'media-placeholder');
      panel.setAttribute('aria-hidden', 'true');
      container.textContent = '';
      container.append(panel);
      container.setAttribute('aria-hidden', 'true');
    };

    const src = assetUrl(rawSrc);
    if (!src) {
      showPlaceholder();
      return;
    }

    container.textContent = '';
    container.removeAttribute('aria-hidden');
    const img = document.createElement('img');
    img.src = src;
    img.alt = str(rawAlt).trim();
    img.decoding = 'async';
    img.addEventListener('error', showPlaceholder);
    container.append(img);
  }

  function applySite(site) {
    const data = site && typeof site === 'object' ? site : {};
    const siteTitle = str(data.site_title).trim() || 'Portfolio';
    const role = str(data.role).trim();
    const ownerName = str(data.owner_name).trim() || siteTitle;

    document.title = 'Portfolio';
    setMeta('description', str(data.hero_intro).trim() || `Portfolio of ${siteTitle}.`);

    // simple text bindings (textContent keeps CMS text safe)
    $$('[data-bind]').forEach((node) => {
      const key = node.getAttribute('data-bind');
      const value = str(data[key]).trim();
      if (value) node.textContent = value;
    });

    // hero heading: highlight the last words with a pastel marker
    const heroTitle = $('#hero-title');
    if (heroTitle) {
      const heading = str(data.hero_heading).trim();
      if (heading) {
        const words = heading.split(/\s+/);
        heroTitle.textContent = '';
        if (words.length > 2) {
          const tailCount = words.length > 4 ? 2 : 1;
          const head = words.slice(0, words.length - tailCount).join(' ');
          const tail = words.slice(-tailCount).join(' ');
          heroTitle.append(document.createTextNode(`${head} `), el('span', 'hl', tail));
        } else {
          heroTitle.textContent = heading;
        }
      }
    }

    // about body (sanitised markdown)
    const aboutBody = $('#about-body');
    if (aboutBody) {
      const markdown = str(data.about_body).trim();
      if (markdown) aboutBody.innerHTML = renderMarkdown(markdown);
    }

    // CMS-managed graphics: the hero illustration and the About profile picture
    renderSiteImage($('#hero-media'), data.hero_image, data.hero_image_alt);
    renderSiteImage($('#about-avatar'), data.about_image, data.about_image_alt);

    // skills
    const skills = normalizeList(data.skills);
    const skillList = $('#skill-list');
    const skillsBlock = $('#skills-block');
    if (skillList && skillsBlock) {
      skillList.textContent = '';
      if (skills.length) {
        skills.forEach((skill) => skillList.append(el('li', 'chip', skill)));
        skillsBlock.hidden = false;
      } else {
        skillsBlock.hidden = true;
      }
    }

    // email + copy button
    const rawEmail = str(data.email).trim();
    const email = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(rawEmail) ? rawEmail : '';
    const emailBtn = $('#contact-email-btn');
    const copyBtn = $('#copy-email');
    if (email && emailBtn) {
      emailBtn.href = `mailto:${email}`;
    }
    if (copyBtn) {
      if (email) copyBtn.dataset.email = email;
      else copyBtn.hidden = true;
    }

    // social links
    const links = arr(data.links)
      .map(normalizeLink)
      .filter((link) => link.label && /^https?:\/\//i.test(link.url));
    const socialList = $('#social-list');
    const socialBlock = $('#social-block');
    const contactCard = $('#contact-card');
    if (socialList && socialBlock) {
      socialList.textContent = '';
      if (links.length) {
        links.forEach((link) => {
          const item = el('li');
          const anchor = el('a', 'social-link');
          anchor.href = link.url;
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          anchor.setAttribute('aria-label', `${link.label} (opens in a new tab)`);
          anchor.append(el('span', '', link.label), el('span', 'social-arrow', '↗'));
          item.append(anchor);
          socialList.append(item);
        });
        socialBlock.hidden = false;
        if (contactCard) contactCard.classList.remove('is-single');
      } else {
        socialBlock.hidden = true;
        if (contactCard) contactCard.classList.add('is-single');
      }
    }

    return { siteTitle, role, ownerName };
  }

  function renderTicker(site) {
    const ticker = $('#ticker');
    const track = $('#ticker-track');
    if (!ticker || !track) return;
    const items = normalizeList(site && site.ticker);
    track.textContent = '';
    if (!items.length) {
      ticker.hidden = true;
      return;
    }

    const buildSequence = (repeats, decorative) => {
      const sequence = el('span', 'ticker-seq');
      if (decorative) sequence.setAttribute('aria-hidden', 'true');
      for (let repeat = 0; repeat < repeats; repeat += 1) {
        items.forEach((item) => {
          sequence.append(el('span', 'ticker-item', item), el('span', 'ticker-star', '✦'));
        });
      }
      return sequence;
    };

    // Natural width of one pass of the items. Measured off-screen with
    // nowrap so the reduced-motion wrapped layout can't skew the result.
    const measurePassWidth = () => {
      const probe = buildSequence(1, true);
      probe.style.cssText =
        'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;flex-wrap:nowrap;white-space:nowrap;width:max-content;';
      ticker.append(probe);
      const width = probe.getBoundingClientRect().width;
      probe.remove();
      return width;
    };

    let repeats = 0;
    const layout = () => {
      if (!track.isConnected || ticker.hidden) return;
      const passWidth = measurePassWidth();
      if (!passWidth) return;
      const viewportWidth = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
      // Each half of the track must be at least one full screen wide (plus one
      // extra pass as a buffer) so text always fills the banner while looping.
      const needed = Math.max(1, Math.ceil((viewportWidth + passWidth) / passWidth));
      if (needed !== repeats || track.children.length !== 2) {
        repeats = needed;
        track.textContent = '';
        track.append(buildSequence(repeats, false), buildSequence(repeats, true));
      }
      // Keep the scroll speed steady (~26px per second) however many copies fill the strip.
      const duration = Math.max(24, (repeats * passWidth) / 26);
      track.style.animationDuration = `${duration.toFixed(1)}s`;
    };

    ticker.hidden = false;
    layout();

    let resizeFrame = 0;
    window.addEventListener('resize', () => {
      if (resizeFrame) return;
      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = 0;
        layout();
      });
    });
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(() => layout());
    }
  }

  /* -------------------------------------------------------------- states */

  function showLoadError(error) {
    console.error(error);
    ['#work-loading', '#project-loading'].forEach((selector) => {
      const node = $(selector);
      if (node) node.hidden = true;
    });
    ['#work-toolbar', '#project-grid', '#work-empty', '#project-view', '#project-missing'].forEach((selector) => {
      const node = $(selector);
      if (node) node.hidden = true;
    });
    const box = $('#load-error');
    if (!box) return;
    const detail = $('#load-error-text');
    if (detail) {
      detail.textContent = `The portfolio content could not be loaded (${error && error.message ? error.message : 'unknown error'}).`;
    }
    box.hidden = false;
  }

  /* -------------------------------------------------------------- navigation + misc UI */

  function initNav() {
    const header = $('#site-header');
    if (header) {
      const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 6);
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    const toggle = $('#nav-toggle');
    const list = $('#nav-list');
    if (!toggle || !list) return;

    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      list.dataset.open = String(open);
    };

    setOpen(false);
    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    list.addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false);
    });
    document.addEventListener('click', (event) => {
      if (toggle.getAttribute('aria-expanded') === 'true' && !event.target.closest('.site-nav')) setOpen(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 860) setOpen(false);
    });
  }

  let revealObserver = null;

  function observeReveal(nodes) {
    const list = Array.from(nodes || []);
    if (!list.length) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window);
    if (reduced) {
      list.forEach((node) => node.classList.add('in-view'));
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('in-view');
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
      );
    }
    list.forEach((node) => {
      if (!node.classList.contains('in-view')) revealObserver.observe(node);
    });
  }

  function initCopyEmail() {
    const button = $('#copy-email');
    if (!button) return;
    const label = $('#copy-email-label');
    const defaultLabel = label ? label.textContent : 'Copy email';
    let timer = null;

    button.addEventListener('click', async () => {
      const email = button.dataset.email || '';
      if (!email) return;
      let copied = false;

      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(email);
          copied = true;
        }
      } catch (error) {
        copied = false;
      }

      if (!copied) {
        const helper = document.createElement('textarea');
        helper.value = email;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.append(helper);
        helper.select();
        try {
          copied = document.execCommand('copy');
        } catch (error) {
          copied = false;
        }
        helper.remove();
      }

      if (!copied) {
        // Last resort when the clipboard API is blocked: let the visitor copy it by hand.
        window.prompt('Copy this email address:', email);
        return;
      }

      if (label) {
        label.textContent = 'Copied!';
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          label.textContent = defaultLabel;
        }, 1800);
      }
    });
  }

  /* -------------------------------------------------------------- home page */

  function createCard(project) {
    const card = el('a', 'card window');
    card.href = `project.html?slug=${encodeURIComponent(project.slug)}`;
    card.dataset.type = project.type;
    card.dataset.slug = project.slug;

    // window bar
    const bar = el('div', 'window-bar');
    bar.append(dots(), el('span', 'window-title', [project.type, project.status].filter(Boolean).join(' · ')));
    if (project.featured) {
      const star = el('span', 'card-featured', '★');
      star.setAttribute('role', 'img');
      star.setAttribute('aria-label', 'Featured');
      star.setAttribute('title', 'Featured');
      bar.append(star);
    }
    card.append(bar);

    // media
    const media = el('div', 'card-media');
    const coverSrc = assetUrl(project.cover);
    if (coverSrc) {
      const img = document.createElement('img');
      img.src = coverSrc;
      img.alt = project.coverAlt;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.width = 960;
      img.height = 600;
      img.addEventListener('error', () => {
        img.remove();
        media.prepend(fallbackCover(project.type));
      });
      media.append(img);
    } else {
      media.append(fallbackCover(project.type));
    }
    media.append(el('span', 'card-type', project.type));
    card.append(media);

    // body
    const body = el('div', 'card-body');
    const top = el('div', 'card-top');
    top.append(el('h3', 'card-title', project.title));
    const year = yearOf(project.date);
    if (year) top.append(el('span', 'card-year', year));
    body.append(top);
    if (project.tagline) body.append(el('p', 'card-tagline', project.tagline));
    if (project.tags.length) {
      const tags = el('ul', 'tag-list');
      project.tags.slice(0, 6).forEach((tag) => tags.append(el('li', 'tag', tag)));
      body.append(tags);
    }
    card.append(body);

    // footer
    const footer = el('div', 'card-footer');
    const cta = el('span', 'card-cta');
    cta.append(document.createTextNode('View project '), el('span', 'arrow', '→'));
    footer.append(cta);
    const meta = [year, project.status].filter(Boolean).join(' · ');
    if (meta) footer.append(el('span', 'card-meta', meta));
    card.append(footer);

    return card;
  }

  function initFilters(projects) {
    const buttons = $$('.filter');
    const grid = $('#project-grid');
    const empty = $('#work-empty');
    const toolbar = $('#work-toolbar');
    const note = $('#work-count');
    if (!grid || !buttons.length) return;
    const cards = $$('.card', grid);
    const counts = {
      all: projects.length,
      Game: projects.filter((project) => project.type === 'Game').length,
      Project: projects.filter((project) => project.type === 'Project').length,
    };

    buttons.forEach((button) => {
      const badge = $('.filter-count', button);
      if (badge) badge.textContent = String(counts[button.dataset.filter || 'all'] ?? 0);
    });

    const apply = (filter) => {
      let visible = 0;
      cards.forEach((card) => {
        const show = filter === 'all' || card.dataset.type === filter;
        card.hidden = !show;
        if (show) visible += 1;
      });
      buttons.forEach((button) => {
        const active = (button.dataset.filter || 'all') === filter;
        button.setAttribute('aria-pressed', String(active));
        button.classList.toggle('is-active', active);
      });
      if (empty) empty.hidden = visible !== 0;
      if (note) note.textContent = `${visible} ${visible === 1 ? 'entry' : 'entries'}`;
    };

    buttons.forEach((button) => {
      button.addEventListener('click', () => apply(button.dataset.filter || 'all'));
    });
    if (toolbar) toolbar.hidden = false;
    apply('all');
  }

  function updateStats(projects) {
    const games = projects.filter((project) => project.type === 'Game').length;
    const others = projects.length - games;
    const gamesNode = $('#stat-games');
    const projectsNode = $('#stat-projects');
    if (gamesNode) gamesNode.textContent = String(games);
    if (projectsNode) projectsNode.textContent = String(others);
  }

  /* -------------------------------------------------------------- vertical scroll parallax
     Pure up/down motion: foreground elements slide vertically a little faster
     than the page as you scroll. No rotation, tilt, zoom or sideways movement. */

  const DEPTH_CELL_SELECTOR = '.filter, .tag, .chip, .social-link, .id-row, .side-row';
  const DEPTH_OFFSCREEN_MARGIN = 200;

  // Extra travel in the middle of the screen while keeping the same limits at
  // the screen edges: shift = max * (offset + BOOST * sin(pi * offset)).
  // 0 = uniform speed; 0.3 ≈ 1.9× faster through the centre, up to ~1.6× the
  // displacement mid-screen, and the same endpoints at the edges.
  const PARALLAX_MID_BOOST = 0.3;
  const shapeParallax = (offset) => offset + PARALLAX_MID_BOOST * Math.sin(Math.PI * offset);

  /** Untransformed document Y of an element's vertical centre (ignores CSS transforms). */
  function layoutCenterY(node) {
    let top = 0;
    let current = node;
    while (current) {
      top += current.offsetTop;
      current = current.offsetParent;
    }
    return top + node.offsetHeight / 2;
  }

  function initDepth(cards) {
    const heroVisual = $('.hero-visual');
    const heroCard = heroVisual ? $('.hero-card', heroVisual) : null;
    const items = [];

    const addItem = (node, max, img) => {
      if (node) items.push({ node, max, img: img || null });
    };

    // Project cards (cover images slide at their own rate inside the frame)
    Array.from(cards || []).forEach((card) => {
      if (card) addItem(card, 15, $('.card-media img', card));
    });

    // Larger blocks beside the copy on the home page
    addItem($('.id-card'), 22);
    addItem($('.contact-card'), 26);

    // Smaller cells: filter pills, tag chips, skill chips, social tiles and rows
    $$(DEPTH_CELL_SELECTOR).forEach((node) => {
      let max = 8;
      if (node.classList.contains('social-link') || node.classList.contains('chip')) max = 10;
      else if (node.classList.contains('tag')) max = 5;
      else if (node.classList.contains('id-row') || node.classList.contains('side-row')) max = 4;
      addItem(node, max);
    });

    if (!heroVisual && !items.length) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;

    const clear = () => {
      if (heroVisual) {
        heroVisual.style.removeProperty('--hero-scroll');
        heroVisual.style.removeProperty('--hero-shift');
        heroVisual.style.removeProperty('--hero-img-shift');
      }
      items.forEach((item) => {
        item.node.style.removeProperty('--shift-y');
        if (item.img) item.img.style.removeProperty('--img-shift');
      });
    };

    const update = () => {
      frame = 0;
      if (motionQuery.matches) {
        clear();
        return;
      }

      const viewport = window.innerHeight || 1;
      const center = viewport / 2;
      const scrollY = window.scrollY || 0;

      // Read layout positions first (offsetTop-based so transforms never feed back).
      const geoFor = (node) => {
        if (!node || !node.isConnected || node.hidden || !node.getClientRects().length) return null;
        const height = node.offsetHeight;
        if (!height) return null;
        const top = layoutCenterY(node) - height / 2 - scrollY;
        return { top, height, offscreen: top > viewport + DEPTH_OFFSCREEN_MARGIN || top + height < -DEPTH_OFFSCREEN_MARGIN };
      };
      const heroGeo = geoFor(heroCard);
      const reads = items.map((item) => geoFor(item.node));

      // Hero: pastel decorations keep their drift, the player window slides
      // vertically, and an uploaded hero image slides inside its frame.
      if (heroVisual) {
        const progress = clamp(scrollY / viewport, 0, 1);
        heroVisual.style.setProperty('--hero-scroll', progress.toFixed(3));
        if (heroGeo && !heroGeo.offscreen) {
          const offset = clamp(
            (heroGeo.top + heroGeo.height / 2 - center) / (viewport / 2 + heroGeo.height / 2),
            -1,
            1
          );
          const shaped = shapeParallax(offset);
          heroVisual.style.setProperty('--hero-shift', `${(shaped * 26).toFixed(2)}px`);
          heroVisual.style.setProperty('--hero-img-shift', `${(-shaped * 6).toFixed(2)}px`);
        } else {
          heroVisual.style.removeProperty('--hero-shift');
          heroVisual.style.removeProperty('--hero-img-shift');
        }
      }

      // +1 = element centre below the middle of the screen, -1 = above it.
      // A positive shift pushes an element down as it approaches and lifts it
      // faster than the page as it passes, so nearer layers move quicker.
      items.forEach((item, index) => {
        const geo = reads[index];
        if (!geo || geo.offscreen) {
          item.node.style.removeProperty('--shift-y');
          if (item.img) item.img.style.removeProperty('--img-shift');
          return;
        }
        const offset = clamp((geo.top + geo.height / 2 - center) / (viewport / 2 + geo.height / 2), -1, 1);
        const shaped = shapeParallax(offset);
        item.node.style.setProperty('--shift-y', `${(shaped * item.max).toFixed(2)}px`);
        if (item.img) item.img.style.setProperty('--img-shift', `${(-shaped * 8).toFixed(2)}px`);
      });
    };

    const request = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', request);
    } else if (typeof motionQuery.addListener === 'function') {
      motionQuery.addListener(request);
    }
    request();
  }

  async function initHome() {
    let siteData;
    let projectsData;
    try {
      [siteData, projectsData] = await Promise.all([loadJson('content/site.json'), loadJson('content/projects.json')]);
    } catch (error) {
      showLoadError(error);
      return;
    }

    const site = siteData && typeof siteData === 'object' ? siteData : {};
    applySite(site);

    const projects = arr(projectsData && projectsData.projects)
      .map(normalizeProject)
      .filter((project) => project.slug && project.title);

    renderTicker(site);
    updateStats(projects);

    const loading = $('#work-loading');
    if (loading) loading.hidden = true;

    const grid = $('#project-grid');
    const cards = [];
    if (grid) {
      grid.textContent = '';
      projects.forEach((project, index) => {
        const card = createCard(project);
        card.dataset.reveal = '';
        card.style.setProperty('--reveal-delay', `${Math.min(index, 5) * 60}ms`);
        cards.push(card);
        grid.append(card);
      });
      initFilters(projects);
      observeReveal(cards);
    }
    initDepth(cards);
  }

  /* -------------------------------------------------------------- project page */

  function buildProjectLink(link, primary) {
    const anchor = el('a', `btn${primary ? ' btn--primary' : ''}`);
    anchor.href = link.url;
    const external = /^https?:\/\//i.test(link.url);
    if (external) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.setAttribute('aria-label', `${link.label} (opens in a new tab)`);
    }
    const icon = el('span', `btn-icon${external ? '' : ' btn-icon--arrow'}`, external ? '↗' : '→');
    icon.setAttribute('aria-hidden', 'true');
    anchor.append(document.createTextNode(link.label), icon);
    return anchor;
  }

  function initLightbox(items) {
    const dialog = $('#lightbox');
    if (!dialog || !items.length) return;
    const img = $('#lightbox-img');
    const caption = $('#lightbox-caption');
    const counter = $('#lightbox-counter');
    const prev = $('#lightbox-prev');
    const next = $('#lightbox-next');
    const closeBtn = $('#lightbox-close');
    const multiple = items.length > 1;
    let index = 0;
    let lastFocus = null;

    const show = (nextIndex) => {
      index = (nextIndex + items.length) % items.length;
      const item = items[index];
      img.src = item.src;
      img.alt = item.alt || '';
      caption.textContent = item.alt || '';
      caption.hidden = !item.alt;
      counter.textContent = `${index + 1} / ${items.length}`;
      prev.hidden = !multiple;
      next.hidden = !multiple;
    };

    const open = (startIndex) => {
      lastFocus = document.activeElement;
      show(startIndex);
      document.body.classList.add('lightbox-open');
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      closeBtn.focus();
    };

    const close = () => {
      if (typeof dialog.close === 'function' && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
        document.body.classList.remove('lightbox-open');
        img.removeAttribute('src');
        if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
      }
    };

    $$('.gallery-btn').forEach((button) => {
      button.addEventListener('click', () => open(Number(button.dataset.index) || 0));
    });
    closeBtn.addEventListener('click', close);
    prev.addEventListener('click', () => show(index - 1));
    next.addEventListener('click', () => show(index + 1));
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) close();
    });
    dialog.addEventListener('keydown', (event) => {
      if (!multiple) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        show(index - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        show(index + 1);
      }
    });
    dialog.addEventListener('close', () => {
      document.body.classList.remove('lightbox-open');
      img.removeAttribute('src');
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    });
  }

  function renderProject(project, projects, info) {
    document.title = `${project.title} — Portfolio`;
    setMeta('description', project.tagline || `${project.title} — ${project.type}`);

    // pills
    const pills = $('#project-pills');
    pills.textContent = '';
    pills.append(el('span', `pill ${project.type === 'Project' ? 'pill--project' : 'pill--game'}`, project.type));
    if (project.status) {
      const statusPill = el('span', 'pill pill--status');
      const dot = el('span', `dot ${statusClass(project.status)}`);
      dot.setAttribute('aria-hidden', 'true');
      statusPill.append(dot, document.createTextNode(project.status));
      pills.append(statusPill);
    }
    if (project.featured) pills.append(el('span', 'pill pill--featured', '★ Featured'));

    // heading
    $('#project-title').textContent = project.title;
    const tagline = $('#project-tagline');
    tagline.textContent = project.tagline;
    tagline.hidden = !project.tagline;

    // external / primary links
    const actions = $('#project-actions');
    actions.textContent = '';
    project.links.forEach((link, index) => actions.append(buildProjectLink(link, index === 0)));
    actions.hidden = project.links.length === 0;

    // cover
    $('#cover-title').textContent = `${project.slug}.cover`;
    const coverMedia = $('#cover-media');
    coverMedia.textContent = '';
    const coverSrc = assetUrl(project.cover);
    if (coverSrc) {
      const img = document.createElement('img');
      img.src = coverSrc;
      img.alt = project.coverAlt || project.title;
      img.width = 960;
      img.height = 600;
      img.decoding = 'async';
      img.addEventListener('error', () => {
        img.remove();
        coverMedia.append(fallbackCover(project.type));
      });
      coverMedia.append(img);
    } else {
      coverMedia.append(fallbackCover(project.type));
    }

    // description
    const descriptionBlock = $('#description-block');
    const description = $('#project-description');
    description.textContent = '';
    if (project.description.trim()) {
      description.innerHTML = renderMarkdown(project.description);
      descriptionBlock.hidden = false;
    } else {
      descriptionBlock.hidden = true;
    }

    // trailer (YouTube / Vimeo only)
    const trailerBlock = $('#trailer-block');
    const trailerFrame = $('#trailer-frame');
    const embedSrc = parseEmbed(project.trailerUrl);
    trailerFrame.textContent = '';
    if (embedSrc) {
      const iframe = document.createElement('iframe');
      iframe.src = embedSrc;
      iframe.title = `Trailer for ${project.title}`;
      iframe.loading = 'lazy';
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
      iframe.setAttribute('allowfullscreen', '');
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      trailerFrame.append(iframe);
      trailerBlock.hidden = false;
    } else {
      trailerBlock.hidden = true;
    }

    // gallery + lightbox
    const galleryBlock = $('#gallery-block');
    const galleryGrid = $('#gallery-grid');
    const galleryItems = project.gallery
      .map((item) => ({ src: assetUrl(item.image), alt: item.alt }))
      .filter((item) => item.src);
    galleryGrid.textContent = '';
    if (galleryItems.length) {
      galleryItems.forEach((item, index) => {
        const figure = el('figure', 'gallery-figure window');
        const button = el('button', 'gallery-btn');
        button.type = 'button';
        button.dataset.index = String(index);
        button.setAttribute(
          'aria-label',
          `View screenshot ${index + 1} of ${galleryItems.length}${item.alt ? `: ${item.alt}` : ''}`
        );
        const img = document.createElement('img');
        img.src = item.src;
        img.alt = item.alt || `${project.title} screenshot ${index + 1}`;
        img.loading = 'lazy';
        img.decoding = 'async';
        button.append(img);
        figure.append(button);
        if (item.alt) figure.append(el('figcaption', '', item.alt));
        galleryGrid.append(figure);
      });
      galleryBlock.hidden = false;
      initLightbox(galleryItems);
    } else {
      galleryBlock.hidden = true;
    }

    // details sidebar
    const details = $('#project-details');
    details.textContent = '';
    const addRow = (label, value) => {
      const row = el('div', 'side-row');
      row.append(el('dt', '', label));
      const dd = el('dd');
      if (typeof value === 'string') dd.textContent = value;
      else dd.append(value);
      row.append(dd);
      details.append(row);
    };
    addRow('Type', project.type);
    if (project.status) addRow('Status', project.status);
    const dateText = formatDate(project.date);
    if (dateText) addRow('Date', dateText);
    if (project.tags.length) {
      const chips = el('ul', 'chip-list');
      project.tags.forEach((tag) => chips.append(el('li', 'chip', tag)));
      addRow('Tags', chips);
    }

    // next project
    const nextNav = $('#next-project');
    const currentIndex = projects.findIndex((item) => item.slug === project.slug);
    const next = projects.length > 1 && currentIndex >= 0 ? projects[(currentIndex + 1) % projects.length] : null;
    if (next && nextNav) {
      $('#next-link').href = `project.html?slug=${encodeURIComponent(next.slug)}`;
      $('#next-title').textContent = next.title;
      nextNav.hidden = false;
    } else if (nextNav) {
      nextNav.hidden = true;
    }

    const view = $('#project-view');
    if (view) view.hidden = false;

    // Vertical parallax for the cells on this page (chips, detail rows).
    initDepth([]);
  }

  async function initProject() {
    const params = new URLSearchParams(window.location.search);
    const wanted = str(params.get('slug')).trim().toLowerCase();

    let siteData;
    let projectsData;
    try {
      [siteData, projectsData] = await Promise.all([loadJson('content/site.json'), loadJson('content/projects.json')]);
    } catch (error) {
      showLoadError(error);
      return;
    }

    const site = siteData && typeof siteData === 'object' ? siteData : {};
    const info = applySite(site);

    const projects = arr(projectsData && projectsData.projects)
      .map(normalizeProject)
      .filter((project) => project.slug && project.title);
    const project = projects.find((item) => item.slug === wanted);

    const loading = $('#project-loading');
    if (loading) loading.hidden = true;

    if (!project) {
      const missing = $('#project-missing');
      if (missing) missing.hidden = false;
      document.title = 'Project not found — Portfolio';
      return;
    }

    renderProject(project, projects, info);
  }

  /* -------------------------------------------------------------- boot */

  function boot() {
    initNav();
    initCopyEmail();
    observeReveal($$('[data-reveal]'));

    // Safety net: never leave content hidden if the observer misses it
    // (full-page captures, odd embedded browsers, fast programmatic scrolls).
    window.setTimeout(() => {
      $$('[data-reveal]').forEach((node) => node.classList.add('in-view'));
    }, 1500);

    const page = document.body.dataset.page;
    if (page === 'home') initHome();
    else if (page === 'project') initProject();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
