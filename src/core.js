(function (global) {
  'use strict';

  var BAR_ATTR = 'data-chat-export-bar';
  // Unique per content-script injection. Version alone is not enough: reloading the
  // same build leaves zombie scripts that fight the new injection over the bar.
  var BOOT_GEN = (Number(global.__chatExportBootGen) || 0) + 1;
  global.__chatExportBootGen = BOOT_GEN;
  var contentObservers = [];
  var contentTornDown = false;

  function runtimeAlive() {
    try {
      // No chrome.runtime → not an extension page / unit DOM harness: allow UI.
      // chrome.runtime without .id → extension was reloaded; content script is a zombie.
      if (!global.chrome || !global.chrome.runtime) return true;
      return !!global.chrome.runtime.id;
    } catch (e) {
      return false;
    }
  }

  function teardownContentUi() {
    if (contentTornDown) return;
    contentTornDown = true;
    for (var i = 0; i < contentObservers.length; i++) {
      try {
        contentObservers[i].disconnect();
      } catch (eObs) {}
    }
    contentObservers = [];
    var boot = String(BOOT_GEN);
    var nodes = document.querySelectorAll('[' + BAR_ATTR + '], [data-ce-host], [data-chat-export-menu]');
    for (var j = 0; j < nodes.length; j++) {
      var el = nodes[j];
      if (el.getAttribute('data-chat-export-boot') !== boot) continue;
      var host = el.parentElement;
      el.remove();
      if (host && host.getAttribute('data-ce-host') && !host.querySelector('[' + BAR_ATTR + ']')) {
        host.remove();
      }
    }
  }

  var EXT_VERSION = (function () {
    try {
      if (runtimeAlive() && chrome.runtime.getManifest) return chrome.runtime.getManifest().version;
    } catch (e2) {
      /* invalidated */
    }
    return 'dev';
  })();
  var HTTP_RE = /^https?:\/\//i;
  var URL_KEYS = /^(url|uri|href|link|sourceUrl|canonicalUrl|webUrl|targetUrl)$/i;
  var TITLE_KEYS = /^(title|name|label|text|snippet|domain|publisher|siteName)$/i;
  var SOURCE_KEYS = /^(citations|sources|webResults|searchResults|webSearchResults|citedWebSearchResults|xposts|references|results|items|links|webPages|cards)$/i;

  function isSkippableHref(href) {
    if (!href) return true;
    var h = String(href).trim();
    if (!h) return true;
    if (/^javascript:/i.test(h)) return true;
    if (/^data:/i.test(h)) return true;
    if (h === '#') return true;
    if (h.charAt(0) === '#' && h.length > 1) return true;
    return false;
  }

  function absUrl(href) {
    try {
      return new URL(href, location.href).href;
    } catch (e) {
      return href;
    }
  }

  function isNoiseUrl(url) {
    if (!url || isSkippableHref(url)) return true;
    if (!HTTP_RE.test(url)) return true;
    if (/\.(js|css|woff2?|map|png|jpe?g|gif|svg|webp|ico|avif)(\?|$)/i.test(url)) return true;
    if (/\/_next\/|\/static\/chunks\/|\/assets\/media\//i.test(url)) return true;
    if (/googleapis\.com|gstatic\.com|google-analytics|doubleclick\.net/i.test(url)) return true;
    if (/cookielaw\.org|onetrust\.com|cookiepedia\.co/i.test(url)) return true;
    if (/google\.com\/s2\/favicons|images\.openai\.com\/static-rsc/i.test(url)) return true;
    return false;
  }

  function extractHttpUrl(str) {
    var s = String(str || '');
    var m = s.match(/https?:\/\/[^\s<>"']+/i);
    if (!m) return '';
    return m[0].replace(/[),.;:]+$/, '');
  }

  function cleanSourceUrl(url) {
    try {
      var u = new URL(url);
      if (u.searchParams.get('utm_source') === 'chatgpt.com') u.searchParams.delete('utm_source');
      return u.href;
    } catch (e) {
      return url;
    }
  }

  function urlFromFaviconSrc(src) {
    if (!src) return '';
    try {
      var u = new URL(src, location.href);
      var raw = u.searchParams.get('url') || u.searchParams.get('domain') || '';
      if (!raw) {
        var m = String(src).match(/[?&](?:url|domain)=([^&]+)/i);
        if (m) raw = decodeURIComponent(m[1].replace(/\+/g, ' '));
      }
      if (!raw) return '';
      if (HTTP_RE.test(raw)) return cleanSourceUrl(raw);
      if (raw.indexOf('.') !== -1 && !/gstatic|google\.com|grok\.com|openai\.com|chatgpt\.com/i.test(raw)) {
        return 'https://' + raw.replace(/^\/\//, '');
      }
    } catch (e) {}
    return '';
  }

  function citationTitle(el) {
    if (!el) return '';
    var t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    t = t.replace(/\s*\+\d+\s*$/, '').trim();
    if (t && t.length < 180) return t;
    var aria = el.getAttribute('aria-label') || '';
    var labeled = aria.split(',')[0].replace(/\s+/g, ' ').trim();
    return labeled;
  }

  function isCitationEl(el) {
    if (!el || el.nodeType !== 1) return false;
    var testid = el.getAttribute('data-testid') || '';
    if (/citation/i.test(testid)) return true;
    var role = el.getAttribute('role') || '';
    if (role === 'link') return true;
    var cls = String(el.className || '');
    var hasFav = false;
    try {
      hasFav = !!el.querySelector(
        'img[src*="favicon"], img[src*="favicons"], img[src*="Favicon"]'
      );
    } catch (e) {}
    if (hasFav && (role === 'button' || /\b(Trigger-|Pill-|Favicon)/.test(cls))) return true;
    return false;
  }

  function resolveHref(el) {
    if (!el || el.nodeType !== 1) return '';
    var named = el.getAttribute('href') || el.getAttribute('data-url') || el.getAttribute('data-href') || '';
    if (named && HTTP_RE.test(named.trim())) return cleanSourceUrl(absUrl(named.trim()));
    var fromAttr = httpFromAttrs(el);
    if (fromAttr) return cleanSourceUrl(absUrl(fromAttr));
    var aria = extractHttpUrl(el.getAttribute('aria-label') || el.getAttribute('title') || '');
    if (aria) return cleanSourceUrl(absUrl(aria));
    var img = null;
    try {
      img = el.querySelector && el.querySelector('img[src*="favicon"], img[src*="favicons"]');
    } catch (e) {}
    if (img) {
      var fav = urlFromFaviconSrc(img.getAttribute('src') || img.src || '');
      if (fav) return fav;
    }
    return '';
  }

  function collectFaviconSources(root) {
    if (!root) return [];
    var raw = [];
    var imgs = root.querySelectorAll('img[src*="favicon"], img[src*="favicons"]');
    for (var i = 0; i < imgs.length; i++) {
      var url = urlFromFaviconSrc(imgs[i].getAttribute('src') || imgs[i].src || '');
      if (!url) continue;
      raw.push({
        title: citationTitle(imgs[i].closest('a, [data-testid*="citation" i], [role="button"], [role="link"]') || imgs[i].parentElement) || url,
        url: url
      });
    }
    var cites = root.querySelectorAll('[data-testid*="citation" i], a[data-testid*="citation" i]');
    for (var c = 0; c < cites.length; c++) {
      var href = resolveHref(cites[c]);
      if (!href) continue;
      raw.push({
        title: citationTitle(cites[c]) || href,
        url: href
      });
    }
    return dedupeSources(raw);
  }

  function isCitationish(el) {
    return isCitationEl(el);
  }

  function httpFromAttrs(el) {
    if (!el || !el.attributes) return '';
    var named = el.getAttribute('href') || el.getAttribute('data-url') || el.getAttribute('data-href') || '';
    if (named && HTTP_RE.test(named.trim())) return named.trim();
    for (var i = 0; i < el.attributes.length; i++) {
      var val = (el.attributes[i].value || '').trim();
      if (HTTP_RE.test(val)) return val;
      var embedded = extractHttpUrl(val);
      if (embedded) return embedded;
    }
    return '';
  }

  function collectLinks(root) {
    if (!root) return [];
    var out = [];
    var seen = Object.create(null);

    function push(el, href) {
      if (isSkippableHref(href) || isNoiseUrl(href)) return;
      var url = absUrl(href);
      if (seen[url]) return;
      seen[url] = true;
      out.push({
        text: ((el && el.textContent) || '').replace(/\s+/g, ' ').trim() || url,
        href: url
      });
    }

    var nodes = root.querySelectorAll(
      'a[href], a[data-testid*="citation" i], [role="link"], [data-url], [data-href], [data-testid*="citation" i]'
    );
    for (var i = 0; i < nodes.length; i++) {
      var href = resolveHref(nodes[i]) || httpFromAttrs(nodes[i]);
      if (href) push(nodes[i], href);
    }

    var extra = root.querySelectorAll(
      '[data-testid*="citation" i], [aria-label*="citation" i], [aria-label*="source" i], [data-testid*="source" i]'
    );
    for (var e = 0; e < extra.length; e++) {
      var h2 = httpFromAttrs(extra[e]);
      if (h2) push(extra[e], h2);
    }

    return out;
  }

  function dedupeSources(items) {
    var out = [];
    var seen = Object.create(null);
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.url) continue;
      if (isSkippableHref(it.url) || isNoiseUrl(it.url)) continue;
      var url = absUrl(it.url);
      if (seen[url]) continue;
      seen[url] = true;
      out.push({
        title: (it.title || url).replace(/\s+/g, ' ').trim() || url,
        url: url
      });
    }
    return out;
  }

  function reactExpando(el, prefix) {
    if (!el) return null;
    var keys = Object.keys(el);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf(prefix) === 0) return el[keys[i]];
    }
    return null;
  }

  function reactFiber(el) {
    return reactExpando(el, '__reactFiber$') || reactExpando(el, '__reactInternalInstance$');
  }

  function reactProps(el) {
    return reactExpando(el, '__reactProps$');
  }

  function collectSourcesFromValue(val, out, depth, bag) {
    if (val == null || depth > 8) return;
    if (typeof val === 'string') {
      if (HTTP_RE.test(val) && !isNoiseUrl(val) && !bag.seen[val]) {
        bag.seen[val] = true;
        out.push({ title: val, url: val });
      }
      return;
    }
    if (typeof val !== 'object') return;
    if (val instanceof Node) return;
    if (val.$$typeof) return;
    if (typeof val.tag === 'number' && val.stateNode && val.return) return;
    try {
      if (bag.objs.has(val)) return;
      bag.objs.add(val);
    } catch (e) {
      return;
    }

    if (Array.isArray(val)) {
      for (var i = 0; i < val.length; i++) collectSourcesFromValue(val[i], out, depth + 1, bag);
      return;
    }

    var url = '';
    var title = '';
    var keys = Object.keys(val);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      var v = val[key];
      if (typeof v === 'string') {
        if (URL_KEYS.test(key) && HTTP_RE.test(v) && !isNoiseUrl(v)) url = v;
        else if (TITLE_KEYS.test(key) && v.length && v.length < 240 && !title) title = v;
      }
    }
    if (url && !bag.seen[url]) {
      bag.seen[url] = true;
      out.push({ title: title || url, url: url });
    }

    for (var k2 = 0; k2 < keys.length; k2++) {
      var key2 = keys[k2];
      var v2 = val[key2];
      if (!v2 || typeof v2 !== 'object') continue;
      if (SOURCE_KEYS.test(key2) || Array.isArray(v2)) {
        collectSourcesFromValue(v2, out, depth + 1, bag);
      } else if (v2.url || v2.href || v2.uri) {
        collectSourcesFromValue(v2, out, depth + 1, bag);
      } else if (objectHasSourceKey(v2)) {
        collectSourcesFromValue(v2, out, depth + 1, bag);
      }
    }
  }

  function objectHasSourceKey(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    try {
      var ks = Object.keys(obj);
      for (var i = 0; i < ks.length; i++) {
        if (SOURCE_KEYS.test(ks[i])) return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  }

  function collectSourcesFromFiber(el) {
    var out = [];
    var bag = { seen: Object.create(null), objs: typeof WeakSet === 'function' ? new WeakSet() : { has: function () { return false; }, add: function () {} } };
    var props = reactProps(el);
    if (props) collectSourcesFromValue(props, out, 0, bag);
    var fiber = reactFiber(el);
    var hops = 0;
    while (fiber && hops < 28) {
      if (fiber.memoizedProps) collectSourcesFromValue(fiber.memoizedProps, out, 0, bag);
      fiber = fiber.return;
      hops += 1;
    }
    return dedupeSources(out);
  }

  function snapshotHttpMap() {
    var map = Object.create(null);
    var nodes = document.querySelectorAll('a[href], [role="link"], [data-url], [data-href]');
    for (var i = 0; i < nodes.length; i++) {
      var href = httpFromAttrs(nodes[i]);
      if (isSkippableHref(href) || isNoiseUrl(href)) continue;
      var url = absUrl(href);
      map[url] = ((nodes[i].textContent || '').replace(/\s+/g, ' ').trim() || url);
    }
    return map;
  }

  function captchaOnScreen() {
    // Policy guard: Escape closes full-screen challenges — never dismiss a visible
    // captcha on the operator's behalf.
    try {
      var Ops = global.ChatExport && global.ChatExport.Ops;
      if (Ops && typeof Ops.findCaptchaWidgets === 'function') {
        var hits = Ops.findCaptchaWidgets(global.document);
        return !!(hits && hits.length);
      }
    } catch (e) {}
    return false;
  }

  function closeOverlays() {
    if (captchaOnScreen()) return;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
  }

  function waitMs(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function findSourcesTrigger(turn) {
    if (!turn) return null;
    var btn =
      turn.querySelector('button[aria-label="citation.sources-pill-sources"]') ||
      turn.querySelector('button[aria-label*="sources-pill" i]') ||
      turn.querySelector('button[aria-label*="citation.sources" i]');
    if (btn) return btn;
    var fallback = turn.querySelector('button[aria-label*="source" i], button[aria-label*="citation" i]');
    if (fallback && fallback.tagName === 'BUTTON' && !fallback.getAttribute('href')) return fallback;
    return null;
  }

  function scrapeSourcesPill(turn) {
    var trigger = findSourcesTrigger(turn);
    if (!trigger) return Promise.resolve([]);
    var before = snapshotHttpMap();
    try {
      trigger.click();
    } catch (e) {
      return Promise.resolve([]);
    }

    var tries = 0;
    function tick() {
      tries += 1;
      var after = snapshotHttpMap();
      var found = [];
      for (var url in after) {
        if (!Object.prototype.hasOwnProperty.call(after, url)) continue;
        if (before[url]) continue;
        found.push({ title: after[url], url: url });
      }
      if (!found.length) {
        var dialog = document.querySelector('[role="dialog"], [data-radix-popper-content-wrapper]');
        if (dialog) {
          var links = collectLinks(dialog);
          for (var L = 0; L < links.length; L++) {
            found.push({ title: links[L].text, url: links[L].href });
          }
        }
      }
      if (found.length || tries >= 18) {
        closeOverlays();
        if (trigger.getAttribute('aria-expanded') === 'true') {
          try {
            trigger.click();
          } catch (e2) {}
        }
        return waitMs(80).then(function () {
          return dedupeSources(found);
        });
      }
      return waitMs(70).then(tick);
    }
    return waitMs(60).then(tick);
  }

  function escapeMdText(text) {
    return String(text || '').replace(/\u00a0/g, ' ');
  }

  function codeFence(lang, body) {
    var text = String(body == null ? '' : body).replace(/\n+$/, '');
    var ticks = 3;
    var runs = text.match(/`{3,}/g);
    if (runs) {
      for (var i = 0; i < runs.length; i++) {
        if (runs[i].length >= ticks) ticks = runs[i].length + 1;
      }
    }
    var fence = Array(ticks + 1).join('`');
    var info = String(lang || '').replace(/[`\r\n]+/g, ' ').trim();
    return fence + info + '\n' + text + '\n' + fence;
  }

  function mdLabeledFence(label, body) {
    var name = String(label || '').replace(/[`\r\n]+/g, ' ').trim();
    var text = String(body == null ? '' : body).replace(/^\n+/, '').replace(/\n+$/, '');
    var inner = name ? (text ? name + '\n' + text : name) : text;
    return codeFence('md', inner);
  }

  function roleMarker(label) {
    var name = String(label || 'user').replace(/[`\r\n]+/g, ' ').trim();
    if (name.charAt(name.length - 1) !== ':') name += ':';
    return mdLabeledFence(name, '');
  }

  function modelFenceTag(model, fallback) {
    var fb = String(fallback || 'assistant').replace(/[^a-z0-9+._-]+/gi, '') || 'assistant';
    var raw = String(model || '').trim();
    if (!raw) return fb;
    var afterColon = raw.split(/[:：]/);
    if (afterColon.length > 1) raw = afterColon.slice(1).join(':').trim() || raw;
    var lower = raw.toLowerCase().replace(/\s+/g, ' ').trim();
    var named = {
      'быстрый': fb + '-fast',
      'fast': fb + '-fast',
      'эксперт': fb + '-expert',
      'expert': fb + '-expert',
      'авто': fb + '-auto',
      'auto': fb + '-auto',
      'heavy': fb + '-heavy',
      'grok bot': fb,
      'bot': fb
    };
    if (named[lower]) return named[lower];
    var slug = lower
      .replace(/^(модель|model)\s+/i, '')
      .replace(/[^a-z0-9+._-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug || slug.length > 48) return fb;
    if (slug === fb || slug.indexOf(fb) === 0) return slug;
    return fb + '-' + slug;
  }

  function htmlToMarkdown(root) {
    if (!root) return '';
    if (typeof root === 'string') {
      var doc = new DOMParser().parseFromString(root, 'text/html');
      return htmlToMarkdown(doc.body || doc.documentElement).trim();
    }

    function walk(node, ctx) {
      if (!node) return '';
      if (node.nodeType === 3) {
        var t = node.nodeValue || '';
        if (ctx.pre) return t;
        return t.replace(/\s+/g, ' ');
      }
      if (node.nodeType !== 1) return '';

      var el = node;
      var tag = el.tagName.toLowerCase();

      if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg') {
        return '';
      }

      var className = typeof el.className === 'string' ? el.className : '';
      if (/\bkatex\b/i.test(className) || el.classList && el.classList.contains('katex')) {
        var ann =
          el.querySelector('annotation[encoding="application/x-tex"]') ||
          el.querySelector('annotation[encoding="application/x-latex"]');
        var tex = ann ? String(ann.textContent || '').trim() : '';
        if (tex) {
          var display =
            /\bkatex-display\b/i.test(className) ||
            (el.classList && el.classList.contains('katex-display')) ||
            !!(el.closest && el.closest('.katex-display'));
          return display ? '\n\n$$' + tex + '$$\n\n' : '$' + tex + '$';
        }
        return '';
      }
      if (/\bkatex-html\b/i.test(className) || (el.classList && el.classList.contains('katex-html'))) {
        return '';
      }

      if (tag === 'br') return '\n';
      if (tag === 'hr') return '\n\n---\n\n';

      if (tag === 'a' || el.getAttribute('role') === 'link' || isCitationEl(el)) {
        var href = resolveHref(el);
        var label = citationTitle(el) || inlineChildren(el, ctx).trim();
        if (!href || isSkippableHref(href) || isNoiseUrl(href)) return label;
        if (!label) label = href;
        return '[' + label + '](' + href + ')';
      }

      if (tag === 'img') {
        var src = el.getAttribute('src') || el.src || '';
        var alt = (el.getAttribute('alt') || '').trim();
        var fav = urlFromFaviconSrc(src);
        if (fav) {
          if (el.closest('a, [data-testid*="citation" i]')) return '';
          var title = citationTitle(el.parentElement) || alt || fav;
          return '[' + title + '](' + fav + ')';
        }
        if (/images\.openai\.com\/static-rsc|search-image/i.test(src + ' ' + (el.className || ''))) {
          var card = el.parentElement;
          var hops = 0;
          var cardHref = '';
          while (card && hops < 8 && !cardHref) {
            cardHref = resolveHref(card);
            card = card.parentElement;
            hops += 1;
          }
          if (cardHref) return '[' + (alt || cardHref) + '](' + cardHref + ')';
        }
        if (!src) return '';
        return '![' + (alt || 'image') + '](' + absUrl(src) + ')';
      }

      if (tag === 'code' && el.parentElement && el.parentElement.tagName.toLowerCase() !== 'pre') {
        return '`' + el.textContent.replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`';
      }

      if (tag === 'pre') {
        var codeEl = el.querySelector('code');
        var lang = '';
        if (codeEl && codeEl.className) {
          var m = String(codeEl.className).match(/language-([a-zA-Z0-9_+-]+)/);
          if (m) lang = m[1];
        }
        var codeText = (codeEl || el).textContent || '';
        return '\n\n```' + lang + '\n' + codeText.replace(/\n+$/, '') + '\n```\n\n';
      }

      if (tag === 'strong' || tag === 'b') {
        return '**' + inlineChildren(el, ctx).trim() + '**';
      }
      if (tag === 'em' || tag === 'i') {
        return '*' + inlineChildren(el, ctx).trim() + '*';
      }
      if (tag === 'del' || tag === 's') {
        return '~~' + inlineChildren(el, ctx).trim() + '~~';
      }

      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
        var level = Number(tag.charAt(1));
        return '\n\n' + Array(level + 1).join('#') + ' ' + blockChildren(el, ctx).trim() + '\n\n';
      }

      if (tag === 'p' || tag === 'div' || tag === 'section' || tag === 'article') {
        var body = blockChildren(el, ctx).trim();
        if (!body) return '';
        return '\n\n' + body + '\n\n';
      }

      if (tag === 'blockquote') {
        var q = blockChildren(el, ctx).trim().split('\n').map(function (line) {
          return '> ' + line;
        }).join('\n');
        return '\n\n' + q + '\n\n';
      }

      if (tag === 'ul' || tag === 'ol') {
        var items = [];
        var lis = el.children;
        var idx = 0;
        for (var i = 0; i < lis.length; i++) {
          if (lis[i].tagName && lis[i].tagName.toLowerCase() === 'li') {
            idx += 1;
            var bullet = tag === 'ol' ? idx + '. ' : '- ';
            var liText = blockChildren(lis[i], ctx).trim().replace(/\n/g, '\n  ');
            items.push(bullet + liText);
          }
        }
        return '\n\n' + items.join('\n') + '\n\n';
      }

      if (tag === 'li') {
        return blockChildren(el, ctx);
      }

      if (tag === 'table') {
        return '\n\n' + tableToMd(el) + '\n\n';
      }

      return blockChildren(el, ctx);
    }

    function inlineChildren(el, ctx) {
      var s = '';
      for (var i = 0; i < el.childNodes.length; i++) {
        s += walk(el.childNodes[i], ctx);
      }
      return s;
    }

    function blockChildren(el, ctx) {
      return inlineChildren(el, ctx);
    }

    function tableToMd(table) {
      var rows = [];
      var trs = table.querySelectorAll('tr');
      for (var r = 0; r < trs.length; r++) {
        var cells = trs[r].querySelectorAll('th,td');
        var cols = [];
        for (var c = 0; c < cells.length; c++) {
          cols.push(blockChildren(cells[c], {}).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim());
        }
        if (cols.length) rows.push(cols);
      }
      if (!rows.length) return '';
      var width = rows[0].length;
      var lines = [];
      lines.push('| ' + rows[0].join(' | ') + ' |');
      var sep = [];
      for (var i = 0; i < width; i++) sep.push('---');
      lines.push('| ' + sep.join(' | ') + ' |');
      for (var j = 1; j < rows.length; j++) {
        while (rows[j].length < width) rows[j].push('');
        lines.push('| ' + rows[j].join(' | ') + ' |');
      }
      return lines.join('\n');
    }

    return escapeMdText(walk(root, {})).replace(/\n{3,}/g, '\n\n').trim();
  }

  function yamlEscape(str) {
    var s = String(str == null ? '' : str);
    if (s === '') return "''";
    if (/^[\w.@+-]+$/.test(s) && !/^(true|false|null|yes|no|on|off)$/i.test(s) && !/^\d/.test(s)) {
      return s;
    }
    return "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";
  }

  function yamlBlock(indent, key, value) {
    var s = String(value == null ? '' : value);
    var pad = Array(indent + 1).join(' ');
    if (!/\n/.test(s)) {
      return pad + key + ': ' + yamlEscape(s);
    }
    var out = [pad + key + ': |'];
    var parts = s.replace(/\n$/, '').split('\n');
    for (var i = 0; i < parts.length; i++) {
      out.push(pad + '  ' + parts[i]);
    }
    return out.join('\n');
  }

  function yamlDump(meta, messages) {
    var lines = [];
    var keys = ['platform', 'url', 'title', 'exported_at', 'chat_id', 'model', 'user_name', 'user_handle', 'user_email'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (meta[k] == null || meta[k] === '') continue;
      lines.push(k + ': ' + yamlEscape(meta[k]));
    }
    lines.push('messages:');
    if (!messages || !messages.length) {
      lines.push('  []');
      return lines.join('\n') + '\n';
    }
    for (var m = 0; m < messages.length; m++) {
      var msg = messages[m];
      lines.push('  - role: ' + yamlEscape(msg.role));
      lines.push(yamlBlock(4, 'text', msg.text || ''));
      if (msg.links && msg.links.length) {
        lines.push('    links:');
        for (var L = 0; L < msg.links.length; L++) {
          lines.push('      - text: ' + yamlEscape(msg.links[L].text));
          lines.push('        href: ' + yamlEscape(msg.links[L].href));
        }
      }
      if (msg.sources && msg.sources.length) {
        lines.push('    sources:');
        for (var S = 0; S < msg.sources.length; S++) {
          lines.push('      - title: ' + yamlEscape(msg.sources[S].title));
          lines.push('        url: ' + yamlEscape(msg.sources[S].url));
        }
      }
    }
    return lines.join('\n') + '\n';
  }

  function buildMarkdown(meta, messages) {
    var parts = [];
    var sysLines = [];
    var sysOrder = ['platform', 'url', 'title', 'exported', 'chat_id', 'model', 'user_name', 'user_handle', 'user_email'];
    for (var i = 0; i < sysOrder.length; i++) {
      var key = sysOrder[i];
      if (meta[key] == null || meta[key] === '') continue;
      sysLines.push(key + ': ' + meta[key]);
    }
    parts.push(mdLabeledFence('sys', sysLines.join('\n')));
    parts.push('');

    for (var m = 0; m < messages.length; m++) {
      var msg = messages[m];
      var roleTag = msg.roleTag || msg.role || 'user';
      parts.push(roleMarker(roleTag));
      parts.push('');
      parts.push((msg.text || '').trim());
      parts.push('');

      if (msg.sources && msg.sources.length) {
        var srcLines = [];
        for (var s = 0; s < msg.sources.length; s++) {
          var src = msg.sources[s];
          srcLines.push((s + 1) + '. [' + src.title + '](' + src.url + ')');
        }
        parts.push(mdLabeledFence('sources', srcLines.join('\n')));
        parts.push('');
      }
    }

    return parts.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '') + '\n';
  }

  var FORMAT_IDS = ['md', 'yaml', 'json', 'html', 'pdf'];
  var FORMAT_LABEL = { md: 'MD', yaml: 'YAML', json: 'JSON', html: 'HTML', pdf: 'PDF', zip: 'ZIP' };
  // showSaveFilePicker reject MIME with parameters AND some unregistered types
  // (text/markdown, text/yaml). Blob types may keep charset; picker keys must not.
  var PICKER_MIME = {
    md: 'text/plain',
    yaml: 'text/plain',
    json: 'application/json',
    html: 'text/html',
    pdf: 'application/pdf',
    zip: 'application/zip'
  };
  var BLOB_MIME = {
    md: 'text/markdown;charset=utf-8',
    yaml: 'text/yaml;charset=utf-8',
    json: 'application/json;charset=utf-8',
    html: 'text/html;charset=utf-8',
    pdf: 'application/pdf',
    zip: 'application/zip'
  };
  var FORMAT_STORE = 'chat-export-formats';
  var PACK_STORE = 'chat-export-pack';
  var FALLBACK_DIR = 'Chat Export/';
  var CRC32_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mdInline(s) {
    var out = escapeHtml(s);
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1 ($2)</a>');
    return out;
  }

  function mdToHtml(md) {
    var src = String(md || '').replace(/\r\n/g, '\n').trim();
    if (!src) return '';
    var lines = src.split('\n');
    var html = [];
    var i = 0;
    function flushPara(buf) {
      var t = buf.join(' ').trim();
      if (t) html.push('<p>' + mdInline(t) + '</p>');
    }
    while (i < lines.length) {
      var line = lines[i];
      if (/^```/.test(line)) {
        var lang = escapeHtml(line.slice(3).trim());
        var code = [];
        i += 1;
        while (i < lines.length && !/^```/.test(lines[i])) {
          code.push(lines[i]);
          i += 1;
        }
        html.push('<pre><code' + (lang ? ' class="language-' + lang + '"' : '') + '>' + escapeHtml(code.join('\n')) + '</code></pre>');
        i += 1;
        continue;
      }
      if (/^#{1,6}\s/.test(line)) {
        var lvl = line.match(/^#+/)[0].length;
        html.push('<h' + (lvl + 1) + '>' + mdInline(line.replace(/^#{1,6}\s+/, '')) + '</h' + (lvl + 1) + '>');
        i += 1;
        continue;
      }
      if (/^\s*\|.+\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*[-:| ]+\|\s*$/.test(lines[i + 1])) {
        var rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) {
          if (/^\s*\|?\s*[-:| ]+\|\s*$/.test(lines[i])) {
            i += 1;
            continue;
          }
          var cells = lines[i].replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|');
          rows.push(cells.map(function (c) { return mdInline(c.trim()); }));
          i += 1;
        }
        if (rows.length) {
          var thead = '<tr>' + rows[0].map(function (c) { return '<th>' + c + '</th>'; }).join('') + '</tr>';
          var tbody = rows.slice(1).map(function (r) {
            return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>';
          }).join('');
          html.push('<table><thead>' + thead + '</thead><tbody>' + tbody + '</tbody></table>');
        }
        continue;
      }
      if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
        var ordered = /^\s*\d+\.\s+/.test(line);
        var items = [];
        while (i < lines.length && (ordered ? /^\s*\d+\.\s+/.test(lines[i]) : /^\s*[-*]\s+/.test(lines[i]))) {
          items.push('<li>' + mdInline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, '')) + '</li>');
          i += 1;
        }
        html.push((ordered ? '<ol>' : '<ul>') + items.join('') + (ordered ? '</ol>' : '</ul>'));
        continue;
      }
      if (/^---+$/.test(line.trim())) {
        html.push('<hr>');
        i += 1;
        continue;
      }
      if (!line.trim()) {
        i += 1;
        continue;
      }
      var para = [line];
      i += 1;
      while (i < lines.length && lines[i].trim() && !/^```/.test(lines[i]) && !/^#{1,6}\s/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i])) {
        para.push(lines[i]);
        i += 1;
      }
      flushPara(para);
    }
    return html.join('\n');
  }

  function roleHeading(msg) {
    var tag = msg.roleTag || msg.role || 'user';
    if (tag === 'grok') return 'Grok';
    if (tag === 'chatgpt') return 'ChatGPT';
    if (tag === 'copilot') return 'Copilot';
    if (tag === 'claude') return 'Claude';
    if (tag === 'qwen') return 'Qwen';
    if (tag === 'deepseek') return 'DeepSeek';
    if (tag === 'perplexity') return 'Perplexity';
    if (tag === 'kimi') return 'Kimi';
    if (tag === 'zai') return 'Z.ai';
    if (tag === 'minimax') return 'MiniMax';
    if (tag === 'janitorai') return 'JanitorAI';
    if (tag === 'assistant') return 'Assistant';
    if (tag === 'user') return 'User';
    return tag;
  }

  function compactMeta(meta) {
    var keys = ['platform', 'url', 'title', 'exported_at', 'exported', 'chat_id', 'model', 'user_name', 'user_handle', 'user_email'];
    var out = {};
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (meta[k] == null || meta[k] === '') continue;
      if (k === 'exported') {
        if (!out.exported_at) out.exported_at = meta[k];
        continue;
      }
      out[k] = meta[k];
    }
    return out;
  }

  function buildJson(meta, messages) {
    var info = compactMeta(meta);
    var payload = { schema: 'chat-export/1' };
    var infoKeys = Object.keys(info);
    for (var i = 0; i < infoKeys.length; i++) {
      payload[infoKeys[i]] = info[infoKeys[i]];
    }
    // Optional, additive (chat-export/1 stays backward compatible): provider
    // chat context and per-message metadata, when the platform supplies them.
    if (meta.context && typeof meta.context === 'object' && Object.keys(meta.context).length) {
      payload.context = meta.context;
    }
    payload.messages = (messages || []).map(function (msg) {
      var m = {
        role: msg.role,
        role_tag: msg.roleTag || msg.role,
        text: msg.text || ''
      };
      if (msg.links && msg.links.length) m.links = msg.links;
      if (msg.sources && msg.sources.length) m.sources = msg.sources;
      if (msg.meta && typeof msg.meta === 'object' && Object.keys(msg.meta).length) m.meta = msg.meta;
      return m;
    });
    return JSON.stringify(payload, null, 2) + '\n';
  }

  function buildHtml(meta, messages) {
    var info = compactMeta(meta);
    var dts = Object.keys(info).map(function (k) {
      var val = String(info[k]);
      if (/^https?:\/\//i.test(val)) {
        return '<div><dt>' + escapeHtml(k) + '</dt><dd><a href="' + escapeHtml(val) + '">' + escapeHtml(val) + '</a></dd></div>';
      }
      return '<div><dt>' + escapeHtml(k) + '</dt><dd>' + escapeHtml(val) + '</dd></div>';
    }).join('');
    var body = (messages || []).map(function (msg) {
      var role = roleHeading(msg);
      var inner = mdToHtml(msg.text || '');
      var sources = '';
      if (msg.sources && msg.sources.length) {
        var lis = msg.sources.map(function (src) {
          var title = src.title || src.url;
          return '<li><a href="' + escapeHtml(src.url) + '">' + escapeHtml(title) + ' (' + escapeHtml(src.url) + ')</a></li>';
        }).join('');
        sources = '<h3>Sources</h3><ol>' + lis + '</ol>';
      }
      return '<section data-role="' + escapeHtml(msg.role || '') + '"><h2>' + escapeHtml(role) + '</h2>' + inner + sources + '</section>';
    }).join('\n');
    var title = info.title || 'chat';
    return (
      '<!DOCTYPE html>\n<html lang="">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' +
      escapeHtml(title) +
      '</title>\n<style>\nbody{font:16px/1.5 system-ui,-apple-system,sans-serif;max-width:44rem;margin:2rem auto;padding:0 1.25rem;color:#111}\nheader{margin-bottom:2rem}\ndl{display:grid;grid-template-columns:8rem 1fr;gap:.35rem 1rem}dt{font-weight:600;color:#444}dd{margin:0}\nsection{margin:1.75rem 0;padding-top:1rem;border-top:1px solid #ddd}\nh1{font-size:1.6rem}h2{font-size:1.2rem}h3{font-size:1rem}\npre{overflow:auto;padding:.75rem 1rem;background:#f5f5f5}code{font-family:ui-monospace,monospace;font-size:.9em}\ntable{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:.4rem .55rem;text-align:left}\na{overflow-wrap:anywhere}\n@media print{body{margin:0;max-width:none}}\n</style>\n</head>\n<body>\n<article>\n<header>\n<h1>' +
      escapeHtml(title) +
      '</h1>\n<dl>' + dts + '</dl>\n</header>\n' +
      body +
      '\n</article>\n</body>\n</html>\n'
    );
  }

  function wrapPdfLines(font, text, size, maxWidth) {
    var lines = [];
    var paragraphs = String(text == null ? '' : text).replace(/\r/g, '').replace(/\t/g, ' ').split('\n');
    for (var p = 0; p < paragraphs.length; p++) {
      var para = paragraphs[p];
      if (!para) {
        lines.push('');
        continue;
      }
      var words = para.split(/\s+/);
      var current = '';
      for (var w = 0; w < words.length; w++) {
        var word = words[w];
        var next = current ? current + ' ' + word : word;
        if (font.widthOfTextAtSize(next, size) <= maxWidth) {
          current = next;
        } else {
          if (current) lines.push(current);
          if (font.widthOfTextAtSize(word, size) <= maxWidth) {
            current = word;
          } else {
            var chunk = '';
            for (var ci = 0; ci < word.length; ci++) {
              var trial = chunk + word.charAt(ci);
              if (font.widthOfTextAtSize(trial, size) <= maxWidth) chunk = trial;
              else {
                if (chunk) lines.push(chunk);
                chunk = word.charAt(ci);
              }
            }
            current = chunk;
          }
        }
      }
      if (current) lines.push(current);
    }
    return lines;
  }

  var pdfFontCache = null;

  function loadPdfFontBytes() {
    if (pdfFontCache) return Promise.resolve(pdfFontCache);
    if (!global.chrome || !chrome.runtime || !chrome.runtime.getURL) {
      return Promise.reject(new Error('PDF font: no chrome.runtime'));
    }
    return fetch(chrome.runtime.getURL('vendor/NotoSans-Regular.ttf')).then(function (res) {
      if (!res.ok) throw new Error('PDF font HTTP ' + res.status);
      return res.arrayBuffer();
    }).then(function (ab) {
      pdfFontCache = ab;
      return ab;
    });
  }

  function buildPdf(meta, messages) {
    var PDFLib = global.PDFLib;
    if (!PDFLib || !PDFLib.PDFDocument) {
      return Promise.reject(new Error('PDFLib missing'));
    }
    var info = compactMeta(meta);
    return loadPdfFontBytes().then(function (fontBytes) {
      return PDFLib.PDFDocument.create().then(function (doc) {
        if (global.fontkit) doc.registerFontkit(global.fontkit);
        return doc.embedFont(fontBytes, { subset: true }).then(function (font) {
          var margin = 48;
          var size = { title: 18, head: 13, body: 11, meta: 9 };
          var lineGap = 4;
          var page = doc.addPage();
          var width = page.getSize().width;
          var height = page.getSize().height;
          var maxWidth = width - margin * 2;
          var y = height - margin;
          var rgb = PDFLib.rgb;

          function newPage() {
            page = doc.addPage();
            width = page.getSize().width;
            height = page.getSize().height;
            maxWidth = width - margin * 2;
            y = height - margin;
          }

          function ensure(h) {
            if (y - h < margin) newPage();
          }

          function drawLines(arr, fontSize, color) {
            var lh = fontSize + lineGap;
            for (var i = 0; i < arr.length; i++) {
              ensure(lh);
              if (arr[i]) {
                page.drawText(arr[i], {
                  x: margin,
                  y: y - fontSize,
                  size: fontSize,
                  font: font,
                  color: color || rgb(0.08, 0.08, 0.08)
                });
              }
              y -= lh;
            }
          }

          function block(text, fontSize) {
            drawLines(wrapPdfLines(font, text, fontSize, maxWidth), fontSize);
          }

          block(info.title || 'chat', size.title);
          y -= 6;
          var metaKeys = Object.keys(info);
          for (var mi = 0; mi < metaKeys.length; mi++) {
            if (metaKeys[mi] === 'title') continue;
            block(metaKeys[mi] + ': ' + info[metaKeys[mi]], size.meta);
          }
          y -= 8;

          for (var m = 0; m < (messages || []).length; m++) {
            var msg = messages[m];
            y -= 6;
            ensure(size.head + 8);
            page.drawLine({
              start: { x: margin, y: y },
              end: { x: width - margin, y: y },
              thickness: 0.5,
              color: rgb(0.75, 0.75, 0.75)
            });
            y -= 10;
            block(roleHeading(msg), size.head);
            y -= 2;
            block(msg.text || '', size.body);
            if (msg.sources && msg.sources.length) {
              y -= 4;
              block('Sources', size.head);
              for (var s = 0; s < msg.sources.length; s++) {
                var src = msg.sources[s];
                block((s + 1) + '. ' + (src.title || src.url) + ' ' + src.url, size.body);
              }
            }
          }

          if (info.title) doc.setTitle(String(info.title));
          if (info.platform) doc.setSubject('chat-export ' + info.platform);
          doc.setCreator('Chat Export');
          return doc.save();
        });
      });
    });
  }

  function slugTitle(title) {
    var t = String(title || 'chat')
      .replace(/[\/\\?%*:|"<>]/g, '')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
    if (!t) t = 'chat';
    // Cut by code points so an emoji (surrogate pair) is never split in half.
    var chars = Array.from(t);
    if (chars.length > 80) t = chars.slice(0, 80).join('');
    return t;
  }

  // Optional per-chat discriminator for the file name (KI-007): platforms whose
  // title is the character name (JanitorAI) pass the chat id so two chats with
  // the same character on the same day do not collide.
  function fileKeyPart(key) {
    var k = String(key == null ? '' : key)
      .replace(/[^A-Za-z0-9._-]/g, '')
      .slice(0, 40);
    return k ? '-' + k : '';
  }

  function dateStamp(d) {
    var x = d || new Date();
    var y = x.getFullYear();
    var m = String(x.getMonth() + 1).padStart(2, '0');
    var day = String(x.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function fallbackAnchorDownload(filename, data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = String(filename || 'chat').split('/').pop();
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1500);
  }

  function bytesToBase64(bytes) {
    var chunk = 0x8000;
    var parts = [];
    for (var i = 0; i < bytes.length; i += chunk) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)));
    }
    return btoa(parts.join(''));
  }

  var toastHideTimer = null;
  var toastFadeTimer = null;
  var toastEl = null;
  var toastTranslator = null;
  var toastPaused = false;
  var toastHideMs = 2500;
  var activeExportAbort = null;
  var pendingDownloadIds = [];

  function setToastTranslator(fn) {
    toastTranslator = typeof fn === 'function' ? fn : null;
  }

  function toastText(key, vars) {
    var t = toastTranslator || function (k) {
      return k;
    };
    var s = t(key);
    if (vars) {
      var keys = Object.keys(vars);
      for (var i = 0; i < keys.length; i++) {
        var p = keys[i];
        s = s.split('{' + p + '}').join(String(vars[p]));
      }
    }
    return s;
  }

  function toastSchemeFromBar() {
    var bar = document.querySelector('.chat-export-bar[data-ce-scheme]');
    if (bar) return bar.getAttribute('data-ce-scheme') || 'dark';
    return prefersDarkScheme() ? 'dark' : 'light';
  }

  function clearToastHideTimer() {
    if (toastHideTimer) {
      clearTimeout(toastHideTimer);
      toastHideTimer = null;
    }
  }

  function scheduleToastHide(ms) {
    clearToastHideTimer();
    if (toastPaused) return;
    toastHideTimer = setTimeout(dismissToast, ms == null ? toastHideMs : ms);
  }

  function dismissToast() {
    clearToastHideTimer();
    if (!toastEl) return;
    toastEl.classList.remove('is-visible');
    toastEl.classList.add('is-hiding');
    var el = toastEl;
    if (toastFadeTimer) clearTimeout(toastFadeTimer);
    toastFadeTimer = setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      if (toastEl === el) toastEl = null;
      toastFadeTimer = null;
      toastPaused = false;
    }, 200);
  }

  function copyText(text) {
    var value = String(text || '');
    if (!value) return Promise.resolve(false);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(value).then(
        function () {
          return true;
        },
        function () {
          return false;
        }
      );
    }
    try {
      var ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return Promise.resolve(!!ok);
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function showDownloadInFolder(downloadId) {
    if (!downloadId || !runtimeAlive() || !chrome.runtime.sendMessage) return;
    try {
      chrome.runtime.sendMessage({ type: 'chat-export-show-download', id: downloadId }, function () {
        void chrome.runtime.lastError;
      });
    } catch (e) {
      void e;
    }
  }

  function cancelPendingDownloads() {
    if (!pendingDownloadIds.length) return;
    var ids = pendingDownloadIds.slice();
    pendingDownloadIds = [];
    if (!runtimeAlive() || !chrome.runtime.sendMessage) return;
    ids.forEach(function (id) {
      try {
        chrome.runtime.sendMessage({ type: 'chat-export-cancel-download', id: id }, function () {
          void chrome.runtime.lastError;
        });
      } catch (e) {
        void e;
      }
    });
  }

  function abortActiveExport() {
    if (activeExportAbort) {
      try {
        activeExportAbort.abort();
      } catch (e) {
        void e;
      }
      activeExportAbort = null;
    }
    cancelPendingDownloads();
  }

  // A pending "this export may be incomplete" note: appended to the next
  // outcome toast (saved / downloaded / regrant / failed) of the same export so
  // the save toast does not wipe it out. Expires if no toast follows.
  var exportWarning = null;
  var EXPORT_WARNING_TTL_MS = 20000;

  function exportWarningText(opts) {
    var w = (opts && opts.warnings) || [];
    if (!opts || (!opts.incomplete && !w.length)) return '';
    if (opts.source === 'dom' || w.indexOf('api-unavailable') >= 0) return toastText('toast.incompleteDom');
    var details = [];
    for (var i = 0; i < w.length; i++) {
      var m = /^missing-responses:(\d+)$/.exec(String(w[i]));
      if (m) details.push(toastText('toast.incompleteMissing', { count: m[1] }));
      else if (w[i] === 'node-cap') details.push(toastText('toast.incompleteCap'));
      else if (w[i] === 'page-cap') details.push(toastText('toast.incompleteCap'));
      else if (w[i] === 'page-error') details.push(toastText('toast.incompletePage'));
      else if (w[i] === 'generation-active') details.push(toastText('toast.incompleteGenerating'));
    }
    return toastText('toast.incompleteApi', { detail: details.join('; ') || '?' });
  }

  // Informational notes (not "incomplete"): e.g. JanitorAI user turns whose
  // reply was cancelled and never saved by the provider (KI-009).
  function exportNoteText(opts) {
    var n = (opts && opts.notes) || [];
    var out = [];
    for (var i = 0; i < n.length; i++) {
      var m = /^dangling-turns:(\d+)$/.exec(String(n[i]));
      if (m) out.push(toastText('toast.noteDangling', { count: m[1] }));
    }
    return out.join('; ');
  }

  function setExportWarning(text) {
    exportWarning = text ? { text: text, until: Date.now() + EXPORT_WARNING_TTL_MS } : null;
  }

  function takeExportWarning() {
    var w = exportWarning;
    exportWarning = null;
    if (!w || Date.now() > w.until) return '';
    return w.text;
  }

  function showToast(text, opts) {
    opts = opts || {};
    if ((!text && !opts.sticky) || typeof document === 'undefined') return;
    var warn = takeExportWarning();
    if (warn && text) text = text + ' — ' + warn;
    clearToastHideTimer();
    if (toastFadeTimer) {
      clearTimeout(toastFadeTimer);
      toastFadeTimer = null;
    }
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    toastPaused = false;
    toastEl = document.createElement('div');
    toastEl.className = 'chat-export-toast';
    if (opts.actions && opts.actions.length) toastEl.classList.add('chat-export-toast--actions');
    if (opts.sticky) toastEl.classList.add('chat-export-toast--sticky');
    toastEl.setAttribute('data-ce-scheme', toastSchemeFromBar());
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');

    var body = document.createElement('div');
    body.className = 'chat-export-toast-body';
    body.textContent = text || '';
    toastEl.appendChild(body);

    var actionsRow = document.createElement('div');
    actionsRow.className = 'chat-export-toast-actions';
    var hasActions = Array.isArray(opts.actions) && opts.actions.length;
    if (hasActions) {
      opts.actions.forEach(function (action) {
        if (!action || !action.label) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chat-export-toast-action';
        btn.textContent = action.label;
        btn.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          try {
            if (typeof action.onClick === 'function') action.onClick();
          } catch (e) {
            void e;
          }
        });
        actionsRow.appendChild(btn);
      });
    }

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'chat-export-toast-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.textContent = '\u00d7';
    closeBtn.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (opts.onCancel) {
        try {
          opts.onCancel();
        } catch (e) {
          void e;
        }
      }
      dismissToast();
    });
    actionsRow.appendChild(closeBtn);
    toastEl.appendChild(actionsRow);

    if (!hasActions && !opts.sticky) {
      body.style.cursor = 'pointer';
      body.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        dismissToast();
      });
    }

    toastEl.addEventListener('mouseenter', function () {
      toastPaused = true;
      clearToastHideTimer();
    });
    toastEl.addEventListener('mouseleave', function () {
      toastPaused = false;
      if (!opts.sticky) scheduleToastHide(toastHideMs);
    });

    var swipeX0 = null;
    toastEl.addEventListener('pointerdown', function (ev) {
      if (ev.button != null && ev.button !== 0) return;
      swipeX0 = ev.clientX;
    });
    toastEl.addEventListener('pointerup', function (ev) {
      if (swipeX0 == null) return;
      var dx = ev.clientX - swipeX0;
      swipeX0 = null;
      if (dx <= -80) {
        if (opts.onCancel) {
          try {
            opts.onCancel();
          } catch (e) {
            void e;
          }
        }
        dismissToast();
      }
    });
    toastEl.addEventListener('pointercancel', function () {
      swipeX0 = null;
    });

    var host = document.getElementById('chat-export-toast-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'chat-export-toast-host';
      host.className = 'chat-export-toast-host';
      (document.documentElement || document.body).appendChild(host);
    }
    host.appendChild(toastEl);
    requestAnimationFrame(function () {
      if (toastEl) toastEl.classList.add('is-visible');
    });
    toastHideMs = opts.sticky ? 0 : hasActions || opts.duration ? opts.duration || 6000 : 2500;
    if (!opts.sticky) scheduleToastHide(toastHideMs);
  }

  function exportDisplayName(job, res) {
    if (res && res.name) return String(res.name);
    if (!job || !job.files || !job.files.length) return 'chat';
    return String(job.files[0].name || 'chat').split('/').pop();
  }

  function relativeExportPath(res, job) {
    var folder = res && res.folder ? String(res.folder) : '';
    var name = exportDisplayName(job, res);
    if (folder && name) return folder + '/' + name;
    return name || folder || '';
  }

  function countUnavailableWarnings(opts) {
    var w = (opts && opts.warnings) || [];
    var n = 0;
    for (var i = 0; i < w.length; i++) {
      var s = String(w[i] || '');
      if (s.indexOf('file-bytes-unavailable') === 0 || s.indexOf('attachment-bytes-unavailable') === 0) n++;
    }
    return n;
  }

  function notifyExportOutcome(res, job) {
    if (res && res.pending) return;
    if (!res || !res.ok) {
      showToast(toastText('toast.failed'));
      return;
    }
    var actions = [];
    var pathHint = relativeExportPath(res, job);
    if (res.via === 'downloads' && res.downloadId) {
      actions.push({
        label: toastText('toast.showInFolder'),
        onClick: function () {
          showDownloadInFolder(res.downloadId);
        }
      });
    } else if ((res.via === 'folder' || res.via === 'picker') && pathHint) {
      actions.push({
        label: toastText('toast.copyPath'),
        onClick: function () {
          copyText(pathHint).then(function (ok) {
            if (ok) showToast(toastText('toast.pathCopied', { path: pathHint }), { duration: 2500 });
          });
        }
      });
    }
    var text;
    if ((res.via === 'folder' || res.via === 'picker') && res.folder != null && res.name) {
      text = toastText('toast.saved', { folder: res.folder, name: res.name });
    } else {
      text = toastText('toast.downloaded', { name: exportDisplayName(job, res) });
    }
    if (res.skipped && res.skipped > 0) {
      text = text + ' — ' + toastText('toast.filesUnavailable', { count: String(res.skipped) });
    }
    showToast(text, { actions: actions, duration: actions.length ? 6000 : 2500 });
  }

  function downloadBlob(filename, data, mime, opts) {
    opts = opts || {};
    var toastOnSuccess = !!opts.toast;
    var toastKey = opts.toastKey || 'toast.downloaded';
    function toastDownloaded(downloadId) {
      if (!toastOnSuccess) return;
      var name = String(filename || 'chat').split('/').pop();
      var actions = downloadId
        ? [
            {
              label: toastText('toast.showInFolder'),
              onClick: function () {
                showDownloadInFolder(downloadId);
              }
            }
          ]
        : [];
      showToast(toastText(toastKey, { name: name }), {
        actions: actions,
        duration: actions.length ? 6000 : 2500
      });
    }
    var send = function (u8) {
      if (!u8 || !u8.length) {
        fallbackAnchorDownload(filename, data, mime);
        toastDownloaded(null);
        return Promise.resolve({ ok: true, via: 'downloads' });
      }
      if (!runtimeAlive() || !chrome.runtime.sendMessage) {
        fallbackAnchorDownload(filename, u8, mime);
        toastDownloaded(null);
        return Promise.resolve({ ok: true, via: 'downloads' });
      }
      return new Promise(function (resolve) {
        try {
          chrome.runtime.sendMessage(
            {
              type: 'chat-export-download',
              filename: String(filename || 'chat').replace(/\\/g, '/').replace(/^\/+/, ''),
              mime: mime || 'application/octet-stream',
              b64: bytesToBase64(u8)
            },
            function (res) {
              if (chrome.runtime.lastError || !res || !res.ok) {
                fallbackAnchorDownload(filename, u8, mime);
                toastDownloaded(null);
                resolve({ ok: true, via: 'downloads' });
                return;
              }
              if (res.id) pendingDownloadIds.push(res.id);
              toastDownloaded(res.id || null);
              resolve({ ok: true, via: 'downloads', downloadId: res.id || null });
            }
          );
        } catch (e) {
          fallbackAnchorDownload(filename, u8, mime);
          toastDownloaded(null);
          resolve({ ok: true, via: 'downloads' });
        }
      });
    };
    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      return data.arrayBuffer().then(function (ab) {
        return send(new Uint8Array(ab));
      });
    }
    return send(toUint8(data));
  }

  function toBytesAsync(data) {
    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      return data.arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
    }
    return Promise.resolve(toUint8(data));
  }

  function saveViaExtension(job) {
    // After extension reload, old content scripts lose runtime.id — not FS "unsupported".
    if (!runtimeAlive()) {
      return Promise.resolve({ ok: false, reason: 'no-runtime' });
    }
    var runtime = chrome.runtime;
    if (!runtime || typeof runtime.sendMessage !== 'function') {
      return Promise.resolve({ ok: false, reason: 'no-runtime' });
    }
    return Promise.all(job.files.map(function (f) {
      return toBytesAsync(f.data).then(function (u8) {
        return { name: f.name, mime: f.mime || 'application/octet-stream', b64: bytesToBase64(u8) };
      });
    })).then(function (files) {
      return new Promise(function (resolve) {
        var msg = { type: 'ce-save', pack: job.pack, subdir: job.subdir || null, files: files };
        if (job.rebind) msg.rebind = true;
        try {
          runtime.sendMessage(msg, function (res) {
            var err = chrome.runtime.lastError;
            if (err || !res) resolve({ ok: false, reason: 'error', error: err ? err.message : 'no reply' });
            else resolve(res);
          });
        } catch (e) {
          resolve({ ok: false, reason: 'error', error: String((e && e.message) || e) });
        }
      });
    });
  }

  function toUint8(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (typeof data === 'string') return new TextEncoder().encode(data);
    return new Uint8Array(data || []);
  }

  function crc32Bytes(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function concatUint8(chunks) {
    var len = 0;
    for (var i = 0; i < chunks.length; i++) len += chunks[i].length;
    var out = new Uint8Array(len);
    var o = 0;
    for (var j = 0; j < chunks.length; j++) {
      out.set(chunks[j], o);
      o += chunks[j].length;
    }
    return out;
  }

  function dosDateTime(d) {
    var x = d || new Date();
    return {
      time: (x.getHours() << 11) | (x.getMinutes() << 5) | (x.getSeconds() >> 1),
      date: ((x.getFullYear() - 1980) << 9) | ((x.getMonth() + 1) << 5) | x.getDate()
    };
  }

  function zipStore(files) {
    var enc = new TextEncoder();
    var localParts = [];
    var centralParts = [];
    var offset = 0;
    var now = dosDateTime();
    for (var i = 0; i < files.length; i++) {
      var nameBytes = enc.encode(String(files[i].filename || 'file').replace(/\\/g, '/'));
      var data = toUint8(files[i].data);
      var crc = crc32Bytes(data);
      var local = new Uint8Array(30 + nameBytes.length + data.length);
      var dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, now.time, true);
      dv.setUint16(12, now.date, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      local.set(data, 30 + nameBytes.length);

      var central = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, now.time, true);
      cv.setUint16(14, now.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);

      offset += local.length;
      localParts.push(local);
      centralParts.push(central);
    }
    var centralSize = 0;
    for (var c = 0; c < centralParts.length; c++) centralSize += centralParts[c].length;
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    return concatUint8(localParts.concat(centralParts, [eocd]));
  }

  function pickerAcceptMime(ext) {
    var raw = String(PICKER_MIME[ext] || 'text/plain');
    var semi = raw.indexOf(';');
    var bare = (semi >= 0 ? raw.slice(0, semi) : raw).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(bare)) {
      return 'text/plain';
    }
    return bare;
  }

  function pickerTypes(ext) {
    var mime = pickerAcceptMime(ext);
    var accept = {};
    accept[mime] = ['.' + ext];
    return [{ description: FORMAT_LABEL[ext] || ext.toUpperCase(), accept: accept }];
  }

  function writeFileHandle(handle, data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain;charset=utf-8' });
    return handle.createWritable().then(function (writable) {
      return writable.write(blob).then(function () {
        return writable.close();
      });
    });
  }

  function sanitizePathSegment(name, fallback) {
    var s = String(name || '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/^[\s.]+|[\s.]+$/g, '');
    return s || fallback || 'file';
  }

  function splitRelPath(relPath) {
    var parts = String(relPath || '')
      .replace(/\\/g, '/')
      .split('/')
      .map(function (p) {
        return p.trim();
      })
      .filter(function (p) {
        return p && p !== '.' && p !== '..';
      });
    if (!parts.length) return { dirs: [], file: 'file' };
    var file = sanitizePathSegment(parts[parts.length - 1], 'file');
    var dirs = [];
    for (var i = 0; i < parts.length - 1; i++) {
      dirs.push(sanitizePathSegment(parts[i], 'dir'));
    }
    return { dirs: dirs, file: file };
  }

  function ensureDirPath(rootHandle, dirs) {
    var chain = Promise.resolve(rootHandle);
    for (var i = 0; i < dirs.length; i++) {
      (function (seg) {
        chain = chain.then(function (dir) {
          return dir.getDirectoryHandle(seg, { create: true });
        });
      })(dirs[i]);
    }
    return chain;
  }

  function removeQuietly(dirHandle, name, recursive) {
    if (!dirHandle || !name || typeof dirHandle.removeEntry !== 'function') return Promise.resolve();
    return dirHandle.removeEntry(name, recursive ? { recursive: true } : undefined).catch(function () {});
  }

  function entryExists(dirHandle, name, kind) {
    var get = kind === 'dir' ? dirHandle.getDirectoryHandle(name) : dirHandle.getFileHandle(name);
    return get.then(
      function () { return true; },
      function (err) { return !(err && err.name === 'NotFoundError'); }
    );
  }

  function uniqueEntryName(dirHandle, name, kind) {
    var dot = kind === 'dir' ? -1 : name.lastIndexOf('.');
    var stem = dot > 0 ? name.slice(0, dot) : name;
    var ext = dot > 0 ? name.slice(dot) : '';
    function attempt(n) {
      var candidate = n ? stem + ' (' + n + ')' + ext : name;
      return entryExists(dirHandle, candidate, kind).then(function (taken) {
        if (!taken || n >= 999) return candidate;
        return attempt(n + 1);
      });
    }
    return attempt(0);
  }

  function writeToDirectory(dirHandle, filename, data, mime, signal) {
    if (signal && signal.aborted) return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    var parts = splitRelPath(filename);
    return ensureDirPath(dirHandle, parts.dirs).then(function (parent) {
      return uniqueEntryName(parent, parts.file, 'file').then(function (name) {
        return parent.getFileHandle(name, { create: true }).then(function (handle) {
          return writeFileHandle(handle, data, mime).then(function () {
            return parts.dirs.concat([name]).join('/');
          });
        });
      });
    });
  }

  function writeToSubdirectory(parentDir, folderName, files, signal) {
    var createdName = null;
    return uniqueEntryName(parentDir, sanitizePathSegment(folderName, 'chat'), 'dir')
      .then(function (name) {
        createdName = name;
        return parentDir.getDirectoryHandle(name, { create: true });
      })
      .then(function (sub) {
        var written = [];
        var chain = Promise.resolve();
        files.forEach(function (f) {
          chain = chain.then(function () {
            if (signal && signal.aborted) {
              return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
            }
            return writeToDirectory(sub, f.filename, f.data, f.mime, signal).then(function (rel) {
              written.push(rel);
            });
          });
        });
        return chain.then(function () {
          return { name: createdName, files: written };
        });
      })
      .catch(function (err) {
        if (createdName) {
          return removeQuietly(parentDir, createdName, true).then(function () {
            throw err;
          });
        }
        throw err;
      });
  }

  function resolvePack(formatCount, packMode, attachmentCount) {
    if (packMode === 'file') return 'file';
    if (packMode === 'folder') {
      if (attachmentCount === undefined || attachmentCount === 0) {
        if (formatCount === 1) return 'file';
      }
      return 'folder';
    }
    return 'zip';
  }

  function wantsPathPicker(ev) {
    return !!(ev && ev.shiftKey);
  }

  function loadPack() {
    try {
      var v = localStorage.getItem(PACK_STORE);
      if (v === 'folder' || v === 'zip') return v;
    } catch (e) {}
    return 'zip';
  }

  function savePack(v) {
    try {
      localStorage.setItem(PACK_STORE, v === 'folder' ? 'folder' : 'zip');
    } catch (e) {}
  }

  function normalizeFormats(formats) {
    var src = Array.isArray(formats) ? formats : [formats || 'md'];
    var out = [];
    for (var i = 0; i < FORMAT_IDS.length; i++) {
      if (src.indexOf(FORMAT_IDS[i]) >= 0) out.push(FORMAT_IDS[i]);
    }
    return out.length ? out : ['md'];
  }

  function loadFormats() {
    try {
      var raw = localStorage.getItem(FORMAT_STORE);
      var arr = JSON.parse(raw);
      if (Array.isArray(arr)) return normalizeFormats(arr);
    } catch (e) {}
    return ['md'];
  }

  function saveFormats(arr) {
    try {
      localStorage.setItem(FORMAT_STORE, JSON.stringify(normalizeFormats(arr)));
    } catch (e) {}
  }

  function formatPillLabel(selected) {
    var list = normalizeFormats(selected);
    if (list.length === 1) return FORMAT_LABEL[list[0]] || 'MD';
    return (FORMAT_LABEL[list[0]] || 'MD') + '+';
  }

  function showSavePicker(suggestedName, ext) {
    var pickerOpts = { suggestedName: suggestedName, types: pickerTypes(ext) };
    try {
      return window.showSaveFilePicker(pickerOpts);
    } catch (err) {
      if (!err || String(err.message || '').indexOf('Invalid type') < 0) throw err;
      return window.showSaveFilePicker({ suggestedName: suggestedName });
    }
  }

  function exportAttachmentCount(opts) {
    if (opts && typeof opts.attachmentCount === 'number' && opts.attachmentCount > 0) {
      return opts.attachmentCount;
    }
    if (opts && Array.isArray(opts.exportFiles) && opts.exportFiles.length) return opts.exportFiles.length;
    return 0;
  }

  function mergeExportSidecarFiles(formatFiles, opts) {
    var out = formatFiles.slice();
    var raw = opts && opts.exportFiles;
    var count = 0;
    if (!Array.isArray(raw)) return { files: out, attachmentCount: 0 };
    for (var i = 0; i < raw.length; i++) {
      var f = raw[i];
      if (!f || f.data == null || !f.filename) continue;
      out.push({
        ext: 'attachment',
        filename: String(f.filename).replace(/\\/g, '/'),
        data: f.data,
        mime: f.mime || 'application/octet-stream'
      });
      count++;
    }
    return { files: out, attachmentCount: count };
  }

  var ATTACHMENT_MAX_FILE_BYTES = 25 * 1024 * 1024;
  var ATTACHMENT_MAX_TOTAL_BYTES = 100 * 1024 * 1024;

  function uniqueAttachmentFilename(displayName, seenNames) {
    var base = sanitizePathSegment(displayName, 'attachment');
    var candidate = base;
    var n = 1;
    while (seenNames[candidate]) {
      var dot = base.lastIndexOf('.');
      if (dot > 0) candidate = base.slice(0, dot) + ' (' + n + ')' + base.slice(dot);
      else candidate = base + ' (' + n + ')';
      n++;
    }
    seenNames[candidate] = 1;
    return candidate;
  }

  function byteLengthOf(data) {
    if (data == null) return 0;
    if (typeof Blob !== 'undefined' && data instanceof Blob) return data.size || 0;
    if (data instanceof ArrayBuffer) return data.byteLength;
    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(data)) return data.byteLength;
    if (typeof data === 'string') {
      try {
        return new TextEncoder().encode(data).length;
      } catch (e) {
        return data.length;
      }
    }
    return 0;
  }

  // items: [{ id?, name, mime?, text?, url?, meta? }]
  // fetchBytes(item) -> Promise<{ data, mime }|null>
  function collectAttachmentSidecars(items, fetchBytes, opts) {
    opts = opts || {};
    var signal = opts.signal || null;
    var maxFile = opts.maxFileBytes || ATTACHMENT_MAX_FILE_BYTES;
    var maxTotal = opts.maxTotalBytes || ATTACHMENT_MAX_TOTAL_BYTES;
    var list = Array.isArray(items) ? items : [];
    var seenIds = {};
    var seenNames = {};
    var files = [];
    var warnings = [];
    var meta = [];
    var byDisplayName = {};
    var total = 0;
    var i = 0;

    function next() {
      if (i >= list.length) {
        return Promise.resolve({
          files: files,
          warnings: warnings,
          byDisplayName: byDisplayName,
          attachments: meta
        });
      }
      if (signal && signal.aborted) {
        return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      }
      var item = list[i++] || {};
      var id = String(item.id || item.uuid || '').trim();
      if (id && seenIds[id]) return next();
      if (id) seenIds[id] = 1;
      var displayName = String(item.name || item.file_name || 'attachment').trim() || 'attachment';
      var aname = uniqueAttachmentFilename(displayName, seenNames);
      var arel = 'attachments/' + aname;
      var kind = item.kind || 'document';
      var pushMeta = function (status, size) {
        meta.push({
          id: id || null,
          name: displayName,
          mime: item.mime || null,
          size: size || null,
          kind: kind,
          status: status,
          relPath: status === 'bytes' || status === 'text' ? arel : null
        });
      };

      if (typeof item.text === 'string' && item.text.trim()) {
        var textBytes = byteLengthOf(item.text);
        if (textBytes > maxFile || total + textBytes > maxTotal) {
          warnings.push('attachment-bytes-unavailable:' + aname);
          pushMeta('name-only', null);
          return next();
        }
        total += textBytes;
        files.push({
          filename: arel,
          data: item.text,
          mime: item.mime || 'text/plain;charset=utf-8'
        });
        byDisplayName[displayName] = arel;
        pushMeta('text', textBytes);
        return next();
      }

      var fetchFn = typeof fetchBytes === 'function' ? fetchBytes : null;
      if (!fetchFn) {
        warnings.push('file-bytes-unavailable:' + aname);
        pushMeta('name-only', null);
        return next();
      }
      return Promise.resolve()
        .then(function () {
          return fetchFn(item);
        })
        .then(function (bin) {
          if (!bin || bin.data == null) {
            warnings.push('file-bytes-unavailable:' + aname);
            pushMeta('name-only', null);
            return next();
          }
          var size = byteLengthOf(bin.data);
          if (size > maxFile || total + size > maxTotal) {
            warnings.push('file-bytes-unavailable:' + aname);
            pushMeta('name-only', size);
            return next();
          }
          total += size;
          files.push({
            filename: arel,
            data: bin.data,
            mime: bin.mime || item.mime || 'application/octet-stream'
          });
          byDisplayName[displayName] = arel;
          pushMeta('bytes', size);
          return next();
        })
        .catch(function (err) {
          if (err && err.name === 'AbortError') throw err;
          warnings.push('file-bytes-unavailable:' + aname);
          pushMeta('name-only', null);
          return next();
        });
    }

    return next();
  }

  function openPathPicker(formats, suggestedBase, packMode, attachmentCount) {
    var list = normalizeFormats(formats);
    var hasSave = typeof window.showSaveFilePicker === 'function';
    var hasDir = typeof window.showDirectoryPicker === 'function';
    if (!hasSave && !hasDir) return Promise.resolve(null);

    var attachN = attachmentCount || 0;
    if (packMode === 'folder') {
      if (!hasDir) return Promise.resolve(null);
      return window.showDirectoryPicker({ mode: 'readwrite' }).then(function (dir) {
        return { kind: 'dir', dir: dir };
      });
    }

    var mode = resolvePack(list.length, packMode, attachN);
    if (mode === 'folder') {
      if (!hasDir) return Promise.resolve(null);
      return window.showDirectoryPicker({ mode: 'readwrite' }).then(function (dir) {
        return { kind: 'dir', dir: dir };
      });
    }

    var ext = mode === 'zip' ? 'zip' : list[0];
    if (!hasSave) {
      if (!hasDir) return Promise.resolve(null);
      return window.showDirectoryPicker({ mode: 'readwrite' }).then(function (dir) {
        return { kind: 'dir', dir: dir, asZip: mode === 'zip' };
      });
    }
    return showSavePicker(suggestedBase + '.' + ext, ext).then(function (handle) {
      var handles = {};
      handles[ext] = handle;
      return { kind: 'files', handles: handles };
    });
  }

  function resolveSchemaForFormat(ext, opts) {
    var override = opts && opts.schema ? String(opts.schema) : '';
    var exportSchemas = opts && opts.exportSchemas;
    if (global.ChatExport && typeof global.ChatExport.effectiveSchemaForFormat === 'function') {
      return global.ChatExport.effectiveSchemaForFormat(exportSchemas, ext, override || null);
    }
    return override || 'chat-export/1';
  }

  function renderExportFormat(ext, metaMd, metaYaml, messages, schemaId) {
    var meta = ext === 'md' ? metaMd : metaYaml;
    if (global.ChatExport && typeof global.ChatExport.renderWithSchema === 'function') {
      return Promise.resolve(global.ChatExport.renderWithSchema(schemaId, ext, meta, messages));
    }
    if (ext === 'md') return Promise.resolve(buildMarkdown(metaMd, messages));
    if (ext === 'yaml') return Promise.resolve(yamlDump(metaYaml, messages));
    if (ext === 'json') return Promise.resolve(buildJson(metaYaml, messages));
    if (ext === 'html') return Promise.resolve(buildHtml(metaYaml, messages));
    if (ext === 'pdf') return buildPdf(metaYaml, messages);
    return Promise.resolve(null);
  }

  function buildExportFiles(base, metaMd, metaYaml, messages, formats, opts) {
    var list = normalizeFormats(formats);
    var jobs = list.map(function (ext) {
      var schemaId = resolveSchemaForFormat(ext, opts || {});
      return renderExportFormat(ext, metaMd, metaYaml, messages, schemaId).then(function (data) {
        if (data == null) return null;
        return {
          ext: ext,
          filename: base + '.' + ext,
          data: data,
          mime: BLOB_MIME[ext],
          schema: schemaId
        };
      });
    });
    return Promise.all(jobs).then(function (files) {
      return files.filter(Boolean);
    });
  }

  function buildExportBundle(opts) {
    var platform = opts.platform;
    var title = opts.title || document.title || 'chat';
    var formats = normalizeFormats(opts.formats);
    var messages = opts.messages || [];
    var url = opts.url || location.href;
    var now = new Date();
    var metaMd = {
      platform: platform,
      url: url,
      title: title,
      exported: now.toISOString(),
      chat_id: opts.chatId || '',
      model: opts.model || '',
      user_name: opts.userName || '',
      user_handle: opts.userHandle || '',
      user_email: opts.userEmail || ''
    };
    var metaYaml = {
      platform: platform,
      url: url,
      title: title,
      exported_at: now.toISOString(),
      chat_id: opts.chatId || '',
      model: opts.model || '',
      user_name: opts.userName || '',
      user_handle: opts.userHandle || '',
      user_email: opts.userEmail || '',
      context: opts.context && typeof opts.context === 'object' ? opts.context : null
    };
    var base = platform + '-' + slugTitle(title) + fileKeyPart(opts.fileKey) + '-' + dateStamp(now);
    return buildExportFiles(base, metaMd, metaYaml, messages, formats, opts).then(function (files) {
      var merged = mergeExportSidecarFiles(files, opts);
      return { base: base, files: merged.files, attachmentCount: merged.attachmentCount };
    });
  }

  function exportConversation(opts) {
    var formats = normalizeFormats(opts.formats);
    var skipped = countUnavailableWarnings(opts);
    setExportWarning(
      [exportWarningText(opts), exportNoteText(opts)]
        .filter(Boolean)
        .join('; ')
    );
    var controller =
      opts && opts.signal
        ? null
        : typeof AbortController === 'function'
          ? new AbortController()
          : null;
    var signal = (opts && opts.signal) || (controller && controller.signal) || null;
    if (controller) activeExportAbort = controller;
    var savingTimer = null;
    var showSaving = function () {
      if (!controller) return;
      savingTimer = setTimeout(function () {
        showToast(toastText('toast.saving'), {
          sticky: true,
          onCancel: function () {
            abortActiveExport();
          }
        });
      }, 300);
    };
    showSaving();
    var finish = function (res) {
      if (savingTimer) clearTimeout(savingTimer);
      if (activeExportAbort === controller) activeExportAbort = null;
      if (res && res.ok && skipped > 0) res.skipped = skipped;
      return res;
    };
    return buildExportBundle(opts)
      .then(function (bundle) {
        if (signal && signal.aborted) {
          throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        }
        var attachN = bundle.attachmentCount || exportAttachmentCount(opts);
        var pack = resolvePack(formats.length, opts.pack, attachN);
        var base = bundle.base;
        var files = bundle.files;
        if (!files.length) {
          notifyExportOutcome({ ok: false });
          return { ok: false, reason: 'empty' };
        }
        if (opts.picked) return writePicked(opts.picked, pack, base, files, signal);
        return saveDefault(pack, base, files, !!opts.rebind, signal);
      })
      .then(finish, function (err) {
        if (savingTimer) clearTimeout(savingTimer);
        if (activeExportAbort === controller) activeExportAbort = null;
        if (err && err.name === 'AbortError') {
          showToast(toastText('toast.cancelled'), { duration: 2500 });
          return { ok: false, reason: 'aborted' };
        }
        throw err;
      });
  }

  function writePicked(picked, pack, base, files, signal) {
    var wantZip = pack === 'zip' || picked.asZip || (picked.handles && picked.handles.zip);
    var pickedName = wantZip ? base + '.zip' : files.length === 1 ? files[0].filename : base;
    var folderLabel = picked.dir && picked.dir.name ? String(picked.dir.name) : null;
    var done = function (extra) {
      var res = Object.assign(
        { ok: true, via: 'picker', name: pickedName, folder: folderLabel },
        extra || {}
      );
      notifyExportOutcome(res, { files: files });
      return res;
    };
    var fallbackOnError = function (err) {
      if (err && err.name === 'AbortError') throw err;
      console.warn(
        '[chat-export] picker write failed, falling back to Downloads:',
        (err && err.name) || 'Error',
        (err && err.message) || err
      );
      return saveDefault(pack, base, files, false);
    };
    if (picked.kind === 'dir' && picked.dir) {
      if (wantZip && pack !== 'folder') {
        return writeToDirectory(picked.dir, base + '.zip', zipStore(files), BLOB_MIME.zip, signal)
          .then(function (rel) {
            return done({ name: rel || pickedName, files: [rel || pickedName] });
          })
          .catch(fallbackOnError);
      }
      if (pack === 'folder') {
        return writeToSubdirectory(picked.dir, base, files, signal)
          .then(function (info) {
            return done({
              name: (info && info.name) || base,
              folder: folderLabel,
              files: (info && info.files) || []
            });
          })
          .catch(fallbackOnError);
      }
      var writtenFlat = [];
      var dirChain = Promise.resolve();
      files.forEach(function (f) {
        dirChain = dirChain.then(function () {
          if (signal && signal.aborted) {
            return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          }
          return writeToDirectory(picked.dir, f.filename, f.data, f.mime, signal).then(function (rel) {
            writtenFlat.push(rel);
          });
        });
      });
      return dirChain
        .then(function () {
          return done({ name: writtenFlat[0] || pickedName, files: writtenFlat });
        })
        .catch(fallbackOnError);
    }
    if (picked.kind === 'files' && picked.handles) {
      if (picked.handles.zip) {
        return writeFileHandle(picked.handles.zip, zipStore(files), BLOB_MIME.zip)
          .then(function () {
            return done({ name: pickedName });
          })
          .catch(fallbackOnError);
      }
      var fileChain = Promise.resolve();
      files.forEach(function (f) {
        var handle = picked.handles[f.ext];
        if (!handle) return;
        fileChain = fileChain.then(function () {
          if (signal && signal.aborted) {
            return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          }
          return writeFileHandle(handle, f.data, f.mime);
        });
      });
      return fileChain.then(function () {
        return done({});
      }).catch(fallbackOnError);
    }
    return saveDefault(pack, base, files, false);
  }

  var NOT_FOLDER_REASONS = { 'too-large': true, error: true, permission: true, 'no-folder': true };

  function saveDefault(pack, base, files, rebind, signal) {
    if (signal && signal.aborted) {
      return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    }
    var job;
    if (pack === 'zip') {
      job = { pack: 'zip', subdir: null, files: [{ name: base + '.zip', mime: BLOB_MIME.zip, data: zipStore(files) }] };
    } else if (pack === 'folder') {
      job = { pack: 'folder', subdir: base, files: files.map(function (f) {
        return { name: f.filename, mime: f.mime, data: f.data };
      }) };
    } else {
      job = { pack: 'single', subdir: null, files: [{ name: files[0].filename, mime: files[0].mime, data: files[0].data }] };
    }
    job.rebind = rebind;
    return saveViaExtension(job).then(function (res) {
      if (signal && signal.aborted) {
        throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      }
      if (res && res.pending) return res;
      if (res && res.ok) {
        notifyExportOutcome(res, job);
        return res;
      }
      // Expected fallbacks (no-runtime after reload, FS unsupported, too-large) must not
      // console.warn — Chrome surfaces warns on chrome://extensions/?errors= as Errors.
      var reason = res && res.reason;
      if (reason === 'error') {
        console.warn(
          '[chat-export] folder save fell back to Downloads:',
          reason + (res.error ? ' ' + res.error : '')
        );
      }
      var prefix = FALLBACK_DIR + (job.subdir ? job.subdir + '/' : '');
      // No folder yet and the export is too big to hold until one is chosen.
      var queueFull = reason === 'too-large-to-queue';
      if (queueFull) showToast(toastText('toast.queueFull'));
      // The folder path was available but this export did not go there (too
      // big, write error, lost permission): say so instead of a plain "Downloaded".
      var notFolder = !queueFull && NOT_FOLDER_REASONS[reason] === true;
      var downloads = job.files.map(function (f, i) {
        return new Promise(function (resolve) {
          setTimeout(function () {
            if (signal && signal.aborted) {
              resolve({ ok: false, reason: 'aborted' });
              return;
            }
            downloadBlob(prefix + f.name, f.data, f.mime, {
              toast: !queueFull && i === 0,
              toastKey: notFolder ? 'toast.downloadedNotFolder' : 'toast.downloaded'
            }).then(resolve, function () {
              resolve({ ok: true, via: 'downloads' });
            });
          }, i * 250);
        });
      });
      return Promise.all(downloads).then(function (parts) {
        var first = parts && parts[0];
        return {
          ok: true,
          via: 'downloads',
          reason: res && res.reason,
          downloadId: first && first.downloadId,
          name: job.files[0] && job.files[0].name
        };
      });
    });
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function findOverflowScroller(fromEl) {
    var n = fromEl;
    while (n && n !== document.body) {
      var s = window.getComputedStyle(n);
      var oy = s.overflowY;
      if (
        (oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
        n.clientHeight > 100 &&
        n.scrollHeight > n.clientHeight + 8
      ) {
        return n;
      }
      n = n.parentElement;
    }

    var sel = document.querySelectorAll('.thread-scroll-container, [class*="overflow-y-auto"]');
    var best = null;
    var bestH = 0;
    for (var i = 0; i < sel.length; i++) {
      var el = sel[i];
      if (el.clientHeight <= 100) continue;
      var cs = window.getComputedStyle(el);
      var ov = cs.overflowY;
      if (ov !== 'auto' && ov !== 'scroll' && ov !== 'overlay') continue;
      if (el.scrollHeight >= bestH) {
        bestH = el.scrollHeight;
        best = el;
      }
    }
    return best;
  }

  function yInScroller(scroller, el) {
    if (!scroller || !el || !el.getBoundingClientRect) return 0;
    var er = el.getBoundingClientRect();
    var sr = scroller.getBoundingClientRect();
    return er.top - sr.top + scroller.scrollTop;
  }

  function isShowMoreButton(btn, scroller) {
    if (!btn || !btn.tagName || btn.tagName.toLowerCase() !== 'button') return false;
    if (scroller && !scroller.contains(btn)) return false;
    if (btn.closest('form, [data-composer-footer-responsive], [class*="ComposerLayout"], [data-chat-export-bar], [data-chat-export-menu]')) {
      return false;
    }
    var blob = ((btn.getAttribute('aria-label') || '') + ' ' + (btn.textContent || '')).replace(/\s+/g, ' ').trim();
    if (!/показать ещё|show more|see more|read more|show full/i.test(blob)) return false;
    var cs = window.getComputedStyle(btn);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    var op = parseFloat(cs.opacity);
    if (!isNaN(op) && op < 0.2) return false;
    var r = btn.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    return true;
  }

  function expandShowMore(root) {
    if (!root) return 0;
    var btns = root.querySelectorAll('button');
    var n = 0;
    for (var i = 0; i < btns.length; i++) {
      if (!isShowMoreButton(btns[i], root)) continue;
      try {
        btns[i].click();
        n++;
      } catch (e) {}
    }
    return n;
  }

  function defaultTurnNodes(root) {
    if (!root) return [];
    var list = root.querySelectorAll(
      '[id^="response-"], [data-testid^="conversation-turn-"], [data-message-author-role], [class*="bg-user-message"], [class*="MarkdownRoot"], [data-markdown-text-style]'
    );
    return Array.prototype.slice.call(list);
  }

  function defaultKeyOf(el, i) {
    var id =
      (el.id && String(el.id)) ||
      el.getAttribute('data-message-id') ||
      el.getAttribute('data-testid') ||
      el.getAttribute('data-turn-id') ||
      '';
    if (id) return id;
    var t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 96);
    return t || 'n' + i;
  }

  function looksVirtualized(scroller) {
    if (!scroller) return false;
    return !!scroller.querySelector(
      '[data-virtualized-turn-content], [data-index], [data-item-index], [data-virtuoso-scroller]'
    );
  }

  function hydrateTranscript(opts) {
    opts = opts || {};
    var scroller = opts.scroller || findOverflowScroller(opts.fromEl);
    var empty = { scroller: scroller || null, items: {}, order: [] };
    if (!scroller) return Promise.resolve(empty);

    var maxSteps = opts.maxSteps || 80;
    var delay = opts.delay || 400;
    var downDelay = opts.downDelay || 160;
    var nodesOf = opts.nodes || function () {
      return defaultTurnNodes(scroller);
    };
    var keyOf = opts.keyOf || defaultKeyOf;
    var capture = opts.capture;
    var items = {};
    var savedTop = scroller.scrollTop;

    function ingest() {
      var nodes = nodesOf() || [];
      var added = 0;
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el) continue;
        var k = keyOf(el, i);
        if (!k) continue;
        var y = yInScroller(scroller, el);
        var payload = capture ? capture(el) : { text: (el.innerText || el.textContent || '').trim() };
        var prev = items[k];
        if (!prev) {
          items[k] = { y: y, payload: payload };
          added++;
        } else {
          if (y >= 0 && (prev.y === undefined || y < prev.y)) prev.y = y;
          var nextLen = payload && payload.text ? String(payload.text).length : 0;
          var prevLen = prev.payload && prev.payload.text ? String(prev.payload.text).length : 0;
          var nextSrc = payload && payload.sources ? payload.sources.length : 0;
          var prevSrc = prev.payload && prev.payload.sources ? prev.payload.sources.length : 0;
          if (nextLen > prevLen || nextSrc > prevSrc) prev.payload = payload;
        }
      }
      return added;
    }

    function fireScroll() {
      try {
        scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
      } catch (e) {}
    }

    function itemCount() {
      var n = 0;
      for (var k in items) {
        if (Object.prototype.hasOwnProperty.call(items, k)) n++;
      }
      return n;
    }

    function stepUp(i, stable) {
      if (i >= maxSteps) return Promise.resolve();
      ingest();
      expandShowMore(scroller);
      var hBefore = scroller.scrollHeight;
      var countBefore = itemCount();
      var atTop = scroller.scrollTop <= 2;
      if (!atTop) {
        if (!looksVirtualized(scroller) && scroller.scrollTop > scroller.clientHeight * 2) {
          scroller.scrollTop = 0;
        } else {
          scroller.scrollTop = Math.max(0, scroller.scrollTop - Math.max(48, scroller.clientHeight * 0.9));
        }
        fireScroll();
      } else {
        fireScroll();
      }
      return sleep(delay).then(function () {
        var added = ingest();
        var grew = scroller.scrollHeight > hBefore + 8 || itemCount() > countBefore;
        var stillTop = scroller.scrollTop <= 2;
        if (stillTop && !added && !grew) {
          stable += 1;
          if (stable >= 3) return;
        } else {
          stable = 0;
        }
        return stepUp(i + 1, stable);
      });
    }

    function stepDown(i, stable) {
      if (i >= maxSteps) return Promise.resolve();
      ingest();
      expandShowMore(scroller);
      var hBefore = scroller.scrollHeight;
      var countBefore = itemCount();
      var atBot = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
      if (!atBot) {
        scroller.scrollTop = Math.min(
          scroller.scrollHeight,
          scroller.scrollTop + Math.max(48, scroller.clientHeight * 0.9)
        );
        fireScroll();
      }
      return sleep(downDelay).then(function () {
        var added = ingest();
        var grew = scroller.scrollHeight > hBefore + 8 || itemCount() > countBefore;
        var stillBot = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
        if (stillBot && !added && !grew) {
          stable += 1;
          if (stable >= 2) return;
        } else {
          stable = 0;
        }
        return stepDown(i + 1, stable);
      });
    }

    ingest();
    var needDown = looksVirtualized(scroller);

    return stepUp(0, 0)
      .then(function () {
        expandShowMore(scroller);
        ingest();
        needDown =
          looksVirtualized(scroller) ||
          scroller.scrollHeight > scroller.clientHeight + 80 ||
          (nodesOf() || []).length + 1 < itemCount();
        if (!needDown) return;
        return stepDown(0, 0);
      })
      .then(function () {
        expandShowMore(scroller);
        return sleep(220);
      })
      .then(function () {
        ingest();
        try {
          scroller.scrollTop = savedTop;
          fireScroll();
        } catch (e) {}
        var order = [];
        for (var k in items) {
          if (Object.prototype.hasOwnProperty.call(items, k)) order.push(k);
        }
        order.sort(function (a, b) {
          return (items[a].y || 0) - (items[b].y || 0);
        });
        return { scroller: scroller, items: items, order: order };
      });
  }

  function nativeButtonClass(fromEl) {
    if (!fromEl) return '';
    return String(fromEl.className || '').trim();
  }

  function luminanceFromCssColor(css) {
    if (!css || typeof css !== 'string') return null;
    var m = css.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (!m) {
      m = css.match(/rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)/i);
    }
    if (!m) return null;
    var r = Number(m[1]) / 255;
    var g = Number(m[2]) / 255;
    var b = Number(m[3]) / 255;
    function lin(c) {
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function prefersDarkScheme() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (e) {
      return false;
    }
  }

  function schemeFromWord(v) {
    var s = String(v || '').toLowerCase();
    if (/\bdark\b/.test(s)) return 'dark';
    if (/\blight\b/.test(s)) return 'light';
    return null;
  }

  function hasExactClassToken(el, token) {
    if (!el || !token) return false;
    if (el.classList && el.classList.contains(token)) return true;
    var parts = String(el.className || '').split(/\s+/);
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] === token) return true;
    }
    return false;
  }

  function schemeFromClassTokens(el) {
    if (hasExactClassToken(el, 'dark')) return 'dark';
    if (hasExactClassToken(el, 'light')) return 'light';
    return null;
  }

  function hostMarkerScheme() {
    var nodes = [document.documentElement, document.body];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el) continue;
      var classScheme = schemeFromClassTokens(el);
      if (classScheme) return classScheme;
      var attr = schemeFromWord(el.getAttribute('data-theme')) || schemeFromWord(el.getAttribute('color-scheme'));
      if (attr) return attr;
      if (el.style && el.style.colorScheme) {
        var inline = schemeFromWord(el.style.colorScheme);
        if (inline && !/\blight\s+dark\b|\bdark\s+light\b/i.test(el.style.colorScheme)) return inline;
      }
    }
    return null;
  }

  function detectHostScheme(platform) {
    var html = document.documentElement;
    var body = document.body;
    var cls = String((html && html.className) || '');
    var mode;

    if (platform === 'chatgpt') {
      var dataTheme = (html && html.getAttribute('data-theme')) || '';
      if (dataTheme === 'dark' || /\bdark\b/.test(cls)) return 'dark';
      if (dataTheme === 'light' || /\blight\b/.test(cls)) return 'light';
      try {
        var chatCs = getComputedStyle(html).colorScheme || '';
        if (/\bdark\b/i.test(chatCs)) return 'dark';
        if (/\blight\b/i.test(chatCs)) return 'light';
      } catch (eChat) {
        /* ignore */
      }
      return prefersDarkScheme() ? 'dark' : 'light';
    }

    if (platform === 'grok') {
      var grokClassScheme = schemeFromClassTokens(html);
      if (grokClassScheme) return grokClassScheme;
      try {
        var cs = getComputedStyle(html).colorScheme || '';
        if (/\bdark\b/i.test(cs)) return 'dark';
        if (/\blight\b/i.test(cs)) return 'light';
      } catch (e2) {
        /* ignore */
      }
      return prefersDarkScheme() ? 'dark' : 'light';
    }

    if (platform === 'grok-x') {
      try {
        var bg = (body && (body.style.backgroundColor || getComputedStyle(body).backgroundColor)) || '';
        var lum = luminanceFromCssColor(bg);
        if (lum != null) return lum < 0.45 ? 'dark' : 'light';
      } catch (e3) {
        /* ignore */
      }
      if (html && html.style && /background/i.test(html.getAttribute('style') || '')) {
        var hl = luminanceFromCssColor(getComputedStyle(html).backgroundColor);
        if (hl != null) return hl < 0.45 ? 'dark' : 'light';
      }
      return prefersDarkScheme() ? 'dark' : 'light';
    }

    if (platform === 'copilot') {
      mode = (html && html.getAttribute('data-color-mode')) || '';
      if (mode === 'dark') return 'dark';
      if (mode === 'light') return 'light';
      if (mode === 'auto') {
        return prefersDarkScheme() ? 'dark' : 'light';
      }
      if (/\bdark\b/.test(cls)) return 'dark';
      if (/\blight\b/.test(cls)) return 'light';
      return prefersDarkScheme() ? 'dark' : 'light';
    }

    if (platform === 'claude') {
      mode = (html && html.getAttribute('data-mode')) || '';
      if (mode === 'dark') return 'dark';
      if (mode === 'light') return 'light';
      return prefersDarkScheme() ? 'dark' : 'light';
    }

    return hostMarkerScheme() || (prefersDarkScheme() ? 'dark' : 'light');
  }

  function watchHostScheme(platform, onChange) {
    var last = detectHostScheme(platform);
    if (typeof onChange === 'function') onChange(last);

    function emit() {
      var next = detectHostScheme(platform);
      if (next === last) return;
      last = next;
      if (typeof onChange === 'function') onChange(next);
    }

    var mo = new MutationObserver(emit);
    try {
      mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: [
          'class',
          'style',
          'data-theme',
          'color-scheme',
          'data-color-mode',
          'data-mode',
          'data-light-theme',
          'data-dark-theme'
        ]
      });
      if (document.body) {
        mo.observe(document.body, {
          attributes: true,
          attributeFilter: ['class', 'style', 'data-theme', 'color-scheme']
        });
      }
    } catch (e4) {
      /* ignore */
    }

    var mq = null;
    function onMq() {
      emit();
    }
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', onMq);
      else if (mq.addListener) mq.addListener(onMq);
    } catch (e5) {
      mq = null;
    }

    return function stop() {
      try {
        mo.disconnect();
      } catch (e6) {
        /* ignore */
      }
      if (!mq) return;
      try {
        if (mq.removeEventListener) mq.removeEventListener('change', onMq);
        else if (mq.removeListener) mq.removeListener(onMq);
      } catch (e7) {
        /* ignore */
      }
    };
  }

  function chevronSvg() {
    return (
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" ' +
      'stroke-linecap="round" stroke-linejoin="round" class="chat-export-chevron" width="16" height="16" aria-hidden="true">' +
      '<polyline points="4,6 8,10 12,6"></polyline></svg>'
    );
  }

  function downloadSvg() {
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" width="20" height="20" aria-hidden="true">' +
      '<path d="M12 4v12"></path>' +
      '<polyline points="7,11 12,16 17,11"></polyline>' +
      '<path d="M5 20h14"></path>' +
      '</svg>'
    );
  }


  function firstChildClass(el, tagName) {
    if (!el) return '';
    var kids = el.children;
    for (var i = 0; i < kids.length; i++) {
      if (!tagName || kids[i].tagName === tagName) {
        return String(kids[i].className || '').trim();
      }
    }
    return '';
  }

  function observe(callback) {
    var scheduled = false;
    function run() {
      scheduled = false;
      if (contentTornDown || !runtimeAlive()) {
        teardownContentUi();
        return;
      }
      callback();
    }
    function kick() {
      if (contentTornDown) return;
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(run);
    }
    var mo = new MutationObserver(kick);
    contentObservers.push(mo);
    mo.observe(document.documentElement, { childList: true, subtree: true });
    kick();
    return mo;
  }

  global.ChatExport = {
    EXT_VERSION: EXT_VERSION,
    BOOT_GEN: BOOT_GEN,
    BAR_ATTR: BAR_ATTR,
    teardownContentUi: teardownContentUi,
    FORMAT_IDS: FORMAT_IDS,
    FORMAT_LABEL: FORMAT_LABEL,
    absUrl: absUrl,
    isSkippableHref: isSkippableHref,
    isNoiseUrl: isNoiseUrl,
    collectLinks: collectLinks,
    collectSourcesFromFiber: collectSourcesFromFiber,
    collectFaviconSources: collectFaviconSources,
    scrapeSourcesPill: scrapeSourcesPill,
    findSourcesTrigger: findSourcesTrigger,
    dedupeSources: dedupeSources,
    htmlToMarkdown: htmlToMarkdown,
    buildMarkdown: buildMarkdown,
    modelFenceTag: modelFenceTag,
    buildJson: buildJson,
    buildHtml: buildHtml,
    buildPdf: buildPdf,
    yamlDump: yamlDump,
    buildExportBundle: buildExportBundle,
    exportConversation: exportConversation,
    exportWarningText: exportWarningText,
    downloadBlob: downloadBlob,
    showToast: showToast,
    dismissToast: dismissToast,
    setToastTranslator: setToastTranslator,
    toastText: toastText,
    notifyExportOutcome: notifyExportOutcome,
    abortActiveExport: abortActiveExport,
    splitRelPath: splitRelPath,
    sanitizePathSegment: sanitizePathSegment,
    writeToDirectory: writeToDirectory,
    writeToSubdirectory: writeToSubdirectory,
    collectAttachmentSidecars: collectAttachmentSidecars,
    zipStore: zipStore,
    downloadSvg: downloadSvg,
    chevronSvg: chevronSvg,
    nativeButtonClass: nativeButtonClass,
    detectHostScheme: detectHostScheme,
    watchHostScheme: watchHostScheme,
    runtimeAlive: runtimeAlive,
    firstChildClass: firstChildClass,
    loadFormats: loadFormats,
    saveFormats: saveFormats,
    normalizeFormats: normalizeFormats,
    formatPillLabel: formatPillLabel,
    loadPack: loadPack,
    savePack: savePack,
    saveViaExtension: saveViaExtension,
    openPathPicker: openPathPicker,
    wantsPathPicker: wantsPathPicker,
    resolvePack: resolvePack,
    observe: observe,
    findOverflowScroller: findOverflowScroller,
    hydrateTranscript: hydrateTranscript,
    slugTitle: slugTitle,
    dateStamp: dateStamp,
    injectBar: null,
    definePlatform: null,
    platforms: {},
    dispatchRpc: null,
    RPC_TYPE: 'chat-export-rpc',
    isPlatformEnabled: null,
    onPlatformSettings: null
  };
})(typeof window !== 'undefined' ? window : globalThis);
