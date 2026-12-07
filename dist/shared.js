(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/core.js
  (function(global) {
    "use strict";
    var BAR_ATTR = "data-chat-export-bar";
    var BOOT_GEN = (Number(global.__chatExportBootGen) || 0) + 1;
    global.__chatExportBootGen = BOOT_GEN;
    var contentObservers = [];
    var contentTornDown = false;
    function runtimeAlive2() {
      try {
        if (!global.chrome || !global.chrome.runtime) return true;
        return !!global.chrome.runtime.id;
      } catch (e3) {
        return false;
      }
    }
    function teardownContentUi() {
      if (contentTornDown) return;
      contentTornDown = true;
      for (var i3 = 0; i3 < contentObservers.length; i3++) {
        try {
          contentObservers[i3].disconnect();
        } catch (eObs) {
        }
      }
      contentObservers = [];
      var boot = String(BOOT_GEN);
      var nodes = document.querySelectorAll("[" + BAR_ATTR + "], [data-ce-host], [data-chat-export-menu]");
      for (var j3 = 0; j3 < nodes.length; j3++) {
        var el = nodes[j3];
        if (el.getAttribute("data-chat-export-boot") !== boot) continue;
        var host = el.parentElement;
        el.remove();
        if (host && host.getAttribute("data-ce-host") && !host.querySelector("[" + BAR_ATTR + "]")) {
          host.remove();
        }
      }
    }
    var EXT_VERSION = (function() {
      try {
        if (runtimeAlive2() && chrome.runtime.getManifest) return chrome.runtime.getManifest().version;
      } catch (e22) {
      }
      return "dev";
    })();
    var HTTP_RE = /^https?:\/\//i;
    var URL_KEYS = /^(url|uri|href|link|sourceUrl|canonicalUrl|webUrl|targetUrl)$/i;
    var TITLE_KEYS = /^(title|name|label|text|snippet|domain|publisher|siteName)$/i;
    var SOURCE_KEYS = /^(citations|sources|webResults|searchResults|webSearchResults|citedWebSearchResults|xposts|references|results|items|links|webPages|cards)$/i;
    function isSkippableHref(href) {
      if (!href) return true;
      var h3 = String(href).trim();
      if (!h3) return true;
      if (/^javascript:/i.test(h3)) return true;
      if (/^data:/i.test(h3)) return true;
      if (h3 === "#") return true;
      if (h3.charAt(0) === "#" && h3.length > 1) return true;
      return false;
    }
    function absUrl(href) {
      try {
        return new URL(href, location.href).href;
      } catch (e3) {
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
      var s3 = String(str || "");
      var m3 = s3.match(/https?:\/\/[^\s<>"']+/i);
      if (!m3) return "";
      return m3[0].replace(/[),.;:]+$/, "");
    }
    function cleanSourceUrl(url) {
      try {
        var u3 = new URL(url);
        if (u3.searchParams.get("utm_source") === "chatgpt.com") u3.searchParams.delete("utm_source");
        return u3.href;
      } catch (e3) {
        return url;
      }
    }
    function urlFromFaviconSrc(src) {
      if (!src) return "";
      try {
        var u3 = new URL(src, location.href);
        var raw = u3.searchParams.get("url") || u3.searchParams.get("domain") || "";
        if (!raw) {
          var m3 = String(src).match(/[?&](?:url|domain)=([^&]+)/i);
          if (m3) raw = decodeURIComponent(m3[1].replace(/\+/g, " "));
        }
        if (!raw) return "";
        if (HTTP_RE.test(raw)) return cleanSourceUrl(raw);
        if (raw.indexOf(".") !== -1 && !/gstatic|google\.com|grok\.com|openai\.com|chatgpt\.com/i.test(raw)) {
          return "https://" + raw.replace(/^\/\//, "");
        }
      } catch (e3) {
      }
      return "";
    }
    function citationTitle(el) {
      if (!el) return "";
      var t3 = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      t3 = t3.replace(/\s*\+\d+\s*$/, "").trim();
      if (t3 && t3.length < 180) return t3;
      var aria = el.getAttribute("aria-label") || "";
      var labeled = aria.split(",")[0].replace(/\s+/g, " ").trim();
      return labeled;
    }
    function isCitationEl(el) {
      if (!el || el.nodeType !== 1) return false;
      var testid = el.getAttribute("data-testid") || "";
      if (/citation/i.test(testid)) return true;
      var role = el.getAttribute("role") || "";
      if (role === "link") return true;
      var cls = String(el.className || "");
      var hasFav = false;
      try {
        hasFav = !!el.querySelector(
          'img[src*="favicon"], img[src*="favicons"], img[src*="Favicon"]'
        );
      } catch (e3) {
      }
      if (hasFav && (role === "button" || /\b(Trigger-|Pill-|Favicon)/.test(cls))) return true;
      return false;
    }
    function resolveHref(el) {
      if (!el || el.nodeType !== 1) return "";
      var named = el.getAttribute("href") || el.getAttribute("data-url") || el.getAttribute("data-href") || "";
      if (named && HTTP_RE.test(named.trim())) return cleanSourceUrl(absUrl(named.trim()));
      var fromAttr = httpFromAttrs(el);
      if (fromAttr) return cleanSourceUrl(absUrl(fromAttr));
      var aria = extractHttpUrl(el.getAttribute("aria-label") || el.getAttribute("title") || "");
      if (aria) return cleanSourceUrl(absUrl(aria));
      var img = null;
      try {
        img = el.querySelector && el.querySelector('img[src*="favicon"], img[src*="favicons"]');
      } catch (e3) {
      }
      if (img) {
        var fav = urlFromFaviconSrc(img.getAttribute("src") || img.src || "");
        if (fav) return fav;
      }
      return "";
    }
    function collectFaviconSources(root) {
      if (!root) return [];
      var raw = [];
      var imgs = root.querySelectorAll('img[src*="favicon"], img[src*="favicons"]');
      for (var i3 = 0; i3 < imgs.length; i3++) {
        var url = urlFromFaviconSrc(imgs[i3].getAttribute("src") || imgs[i3].src || "");
        if (!url) continue;
        raw.push({
          title: citationTitle(imgs[i3].closest('a, [data-testid*="citation" i], [role="button"], [role="link"]') || imgs[i3].parentElement) || url,
          url
        });
      }
      var cites = root.querySelectorAll('[data-testid*="citation" i], a[data-testid*="citation" i]');
      for (var c3 = 0; c3 < cites.length; c3++) {
        var href = resolveHref(cites[c3]);
        if (!href) continue;
        raw.push({
          title: citationTitle(cites[c3]) || href,
          url: href
        });
      }
      return dedupeSources(raw);
    }
    function isCitationish(el) {
      return isCitationEl(el);
    }
    function httpFromAttrs(el) {
      if (!el || !el.attributes) return "";
      var named = el.getAttribute("href") || el.getAttribute("data-url") || el.getAttribute("data-href") || "";
      if (named && HTTP_RE.test(named.trim())) return named.trim();
      for (var i3 = 0; i3 < el.attributes.length; i3++) {
        var val = (el.attributes[i3].value || "").trim();
        if (HTTP_RE.test(val)) return val;
        var embedded = extractHttpUrl(val);
        if (embedded) return embedded;
      }
      return "";
    }
    function collectLinks(root) {
      if (!root) return [];
      var out = [];
      var seen = /* @__PURE__ */ Object.create(null);
      function push(el, href2) {
        if (isSkippableHref(href2) || isNoiseUrl(href2)) return;
        var url = absUrl(href2);
        if (seen[url]) return;
        seen[url] = true;
        out.push({
          text: (el && el.textContent || "").replace(/\s+/g, " ").trim() || url,
          href: url
        });
      }
      var nodes = root.querySelectorAll(
        'a[href], a[data-testid*="citation" i], [role="link"], [data-url], [data-href], [data-testid*="citation" i]'
      );
      for (var i3 = 0; i3 < nodes.length; i3++) {
        var href = resolveHref(nodes[i3]) || httpFromAttrs(nodes[i3]);
        if (href) push(nodes[i3], href);
      }
      var extra = root.querySelectorAll(
        '[data-testid*="citation" i], [aria-label*="citation" i], [aria-label*="source" i], [data-testid*="source" i]'
      );
      for (var e3 = 0; e3 < extra.length; e3++) {
        var h22 = httpFromAttrs(extra[e3]);
        if (h22) push(extra[e3], h22);
      }
      return out;
    }
    function dedupeSources(items) {
      var out = [];
      var seen = /* @__PURE__ */ Object.create(null);
      for (var i3 = 0; i3 < items.length; i3++) {
        var it = items[i3];
        if (!it || !it.url) continue;
        if (isSkippableHref(it.url) || isNoiseUrl(it.url)) continue;
        var url = absUrl(it.url);
        if (seen[url]) continue;
        seen[url] = true;
        out.push({
          title: (it.title || url).replace(/\s+/g, " ").trim() || url,
          url
        });
      }
      return out;
    }
    function reactExpando(el, prefix) {
      if (!el) return null;
      var keys = Object.keys(el);
      for (var i3 = 0; i3 < keys.length; i3++) {
        if (keys[i3].indexOf(prefix) === 0) return el[keys[i3]];
      }
      return null;
    }
    function reactFiber(el) {
      return reactExpando(el, "__reactFiber$") || reactExpando(el, "__reactInternalInstance$");
    }
    function reactProps(el) {
      return reactExpando(el, "__reactProps$");
    }
    function collectSourcesFromValue(val, out, depth, bag) {
      if (val == null || depth > 8) return;
      if (typeof val === "string") {
        if (HTTP_RE.test(val) && !isNoiseUrl(val) && !bag.seen[val]) {
          bag.seen[val] = true;
          out.push({ title: val, url: val });
        }
        return;
      }
      if (typeof val !== "object") return;
      if (val instanceof Node) return;
      if (val.$$typeof) return;
      if (typeof val.tag === "number" && val.stateNode && val.return) return;
      try {
        if (bag.objs.has(val)) return;
        bag.objs.add(val);
      } catch (e3) {
        return;
      }
      if (Array.isArray(val)) {
        for (var i3 = 0; i3 < val.length; i3++) collectSourcesFromValue(val[i3], out, depth + 1, bag);
        return;
      }
      var url = "";
      var title = "";
      var keys = Object.keys(val);
      for (var k3 = 0; k3 < keys.length; k3++) {
        var key = keys[k3];
        var v3 = val[key];
        if (typeof v3 === "string") {
          if (URL_KEYS.test(key) && HTTP_RE.test(v3) && !isNoiseUrl(v3)) url = v3;
          else if (TITLE_KEYS.test(key) && v3.length && v3.length < 240 && !title) title = v3;
        }
      }
      if (url && !bag.seen[url]) {
        bag.seen[url] = true;
        out.push({ title: title || url, url });
      }
      for (var k22 = 0; k22 < keys.length; k22++) {
        var key2 = keys[k22];
        var v22 = val[key2];
        if (!v22 || typeof v22 !== "object") continue;
        if (SOURCE_KEYS.test(key2) || Array.isArray(v22)) {
          collectSourcesFromValue(v22, out, depth + 1, bag);
        } else if (v22.url || v22.href || v22.uri) {
          collectSourcesFromValue(v22, out, depth + 1, bag);
        } else if (objectHasSourceKey(v22)) {
          collectSourcesFromValue(v22, out, depth + 1, bag);
        }
      }
    }
    function objectHasSourceKey(obj) {
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
      try {
        var ks = Object.keys(obj);
        for (var i3 = 0; i3 < ks.length; i3++) {
          if (SOURCE_KEYS.test(ks[i3])) return true;
        }
      } catch (e3) {
        return false;
      }
      return false;
    }
    function collectSourcesFromFiber(el) {
      var out = [];
      var bag = { seen: /* @__PURE__ */ Object.create(null), objs: typeof WeakSet === "function" ? /* @__PURE__ */ new WeakSet() : { has: function() {
        return false;
      }, add: function() {
      } } };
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
      var map = /* @__PURE__ */ Object.create(null);
      var nodes = document.querySelectorAll('a[href], [role="link"], [data-url], [data-href]');
      for (var i3 = 0; i3 < nodes.length; i3++) {
        var href = httpFromAttrs(nodes[i3]);
        if (isSkippableHref(href) || isNoiseUrl(href)) continue;
        var url = absUrl(href);
        map[url] = (nodes[i3].textContent || "").replace(/\s+/g, " ").trim() || url;
      }
      return map;
    }
    function captchaOnScreen() {
      try {
        var Ops = global.ChatExport && global.ChatExport.Ops;
        if (Ops && typeof Ops.findCaptchaWidgets === "function") {
          var hits = Ops.findCaptchaWidgets(global.document);
          return !!(hits && hits.length);
        }
      } catch (e3) {
      }
      return false;
    }
    function closeOverlays() {
      if (captchaOnScreen()) return;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true }));
    }
    function waitMs(ms) {
      return new Promise(function(resolve) {
        setTimeout(resolve, ms);
      });
    }
    function findSourcesTrigger(turn) {
      if (!turn) return null;
      var btn = turn.querySelector('button[aria-label="citation.sources-pill-sources"]') || turn.querySelector('button[aria-label*="sources-pill" i]') || turn.querySelector('button[aria-label*="citation.sources" i]');
      if (btn) return btn;
      var fallback = turn.querySelector('button[aria-label*="source" i], button[aria-label*="citation" i]');
      if (fallback && fallback.tagName === "BUTTON" && !fallback.getAttribute("href")) return fallback;
      return null;
    }
    function scrapeSourcesPill(turn) {
      var trigger = findSourcesTrigger(turn);
      if (!trigger) return Promise.resolve([]);
      var before = snapshotHttpMap();
      try {
        trigger.click();
      } catch (e3) {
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
          found.push({ title: after[url], url });
        }
        if (!found.length) {
          var dialog = document.querySelector('[role="dialog"], [data-radix-popper-content-wrapper]');
          if (dialog) {
            var links = collectLinks(dialog);
            for (var L2 = 0; L2 < links.length; L2++) {
              found.push({ title: links[L2].text, url: links[L2].href });
            }
          }
        }
        if (found.length || tries >= 18) {
          closeOverlays();
          if (trigger.getAttribute("aria-expanded") === "true") {
            try {
              trigger.click();
            } catch (e22) {
            }
          }
          return waitMs(80).then(function() {
            return dedupeSources(found);
          });
        }
        return waitMs(70).then(tick);
      }
      return waitMs(60).then(tick);
    }
    function escapeMdText(text) {
      return String(text || "").replace(/\u00a0/g, " ");
    }
    function codeFence(lang, body) {
      var text = String(body == null ? "" : body).replace(/\n+$/, "");
      var ticks = 3;
      var runs = text.match(/`{3,}/g);
      if (runs) {
        for (var i3 = 0; i3 < runs.length; i3++) {
          if (runs[i3].length >= ticks) ticks = runs[i3].length + 1;
        }
      }
      var fence = Array(ticks + 1).join("`");
      var info = String(lang || "").replace(/[`\r\n]+/g, " ").trim();
      return fence + info + "\n" + text + "\n" + fence;
    }
    function mdLabeledFence(label, body) {
      var name = String(label || "").replace(/[`\r\n]+/g, " ").trim();
      var text = String(body == null ? "" : body).replace(/^\n+/, "").replace(/\n+$/, "");
      var inner = name ? text ? name + "\n" + text : name : text;
      return codeFence("md", inner);
    }
    function roleMarker(label) {
      var name = String(label || "user").replace(/[`\r\n]+/g, " ").trim();
      if (name.charAt(name.length - 1) !== ":") name += ":";
      return mdLabeledFence(name, "");
    }
    function modelFenceTag(model, fallback) {
      var fb = String(fallback || "assistant").replace(/[^a-z0-9+._-]+/gi, "") || "assistant";
      var raw = String(model || "").trim();
      if (!raw) return fb;
      var afterColon = raw.split(/[:：]/);
      if (afterColon.length > 1) raw = afterColon.slice(1).join(":").trim() || raw;
      var lower = raw.toLowerCase().replace(/\s+/g, " ").trim();
      var named = {
        "\u0431\u044B\u0441\u0442\u0440\u044B\u0439": fb + "-fast",
        "fast": fb + "-fast",
        "\u044D\u043A\u0441\u043F\u0435\u0440\u0442": fb + "-expert",
        "expert": fb + "-expert",
        "\u0430\u0432\u0442\u043E": fb + "-auto",
        "auto": fb + "-auto",
        "heavy": fb + "-heavy",
        "grok bot": fb,
        "bot": fb
      };
      if (named[lower]) return named[lower];
      var slug = lower.replace(/^(модель|model)\s+/i, "").replace(/[^a-z0-9+._-]+/g, "-").replace(/^-+|-+$/g, "");
      if (!slug || slug.length > 48) return fb;
      if (slug === fb || slug.indexOf(fb) === 0) return slug;
      return fb + "-" + slug;
    }
    function htmlToMarkdown(root) {
      if (!root) return "";
      if (typeof root === "string") {
        var doc = new DOMParser().parseFromString(root, "text/html");
        return htmlToMarkdown(doc.body || doc.documentElement).trim();
      }
      function walk(node, ctx) {
        if (!node) return "";
        if (node.nodeType === 3) {
          var t3 = node.nodeValue || "";
          if (ctx.pre) return t3;
          return t3.replace(/\s+/g, " ");
        }
        if (node.nodeType !== 1) return "";
        var el = node;
        var tag = el.tagName.toLowerCase();
        if (tag === "script" || tag === "style" || tag === "noscript" || tag === "svg") {
          return "";
        }
        var className = typeof el.className === "string" ? el.className : "";
        if (/\bkatex\b/i.test(className) || el.classList && el.classList.contains("katex")) {
          var ann = el.querySelector('annotation[encoding="application/x-tex"]') || el.querySelector('annotation[encoding="application/x-latex"]');
          var tex = ann ? String(ann.textContent || "").trim() : "";
          if (tex) {
            var display = /\bkatex-display\b/i.test(className) || el.classList && el.classList.contains("katex-display") || !!(el.closest && el.closest(".katex-display"));
            return display ? "\n\n$$" + tex + "$$\n\n" : "$" + tex + "$";
          }
          return "";
        }
        if (/\bkatex-html\b/i.test(className) || el.classList && el.classList.contains("katex-html")) {
          return "";
        }
        if (tag === "br") return "\n";
        if (tag === "hr") return "\n\n---\n\n";
        if (tag === "a" || el.getAttribute("role") === "link" || isCitationEl(el)) {
          var href = resolveHref(el);
          var label = citationTitle(el) || inlineChildren(el, ctx).trim();
          if (!href || isSkippableHref(href) || isNoiseUrl(href)) return label;
          if (!label) label = href;
          return "[" + label + "](" + href + ")";
        }
        if (tag === "img") {
          var src = el.getAttribute("src") || el.src || "";
          var alt = (el.getAttribute("alt") || "").trim();
          var fav = urlFromFaviconSrc(src);
          if (fav) {
            if (el.closest('a, [data-testid*="citation" i]')) return "";
            var title = citationTitle(el.parentElement) || alt || fav;
            return "[" + title + "](" + fav + ")";
          }
          if (/images\.openai\.com\/static-rsc|search-image/i.test(src + " " + (el.className || ""))) {
            var card = el.parentElement;
            var hops = 0;
            var cardHref = "";
            while (card && hops < 8 && !cardHref) {
              cardHref = resolveHref(card);
              card = card.parentElement;
              hops += 1;
            }
            if (cardHref) return "[" + (alt || cardHref) + "](" + cardHref + ")";
          }
          if (!src) return "";
          return "![" + (alt || "image") + "](" + absUrl(src) + ")";
        }
        if (tag === "code" && el.parentElement && el.parentElement.tagName.toLowerCase() !== "pre") {
          return "`" + el.textContent.replace(/\\/g, "\\\\").replace(/`/g, "\\`") + "`";
        }
        if (tag === "pre") {
          var codeEl = el.querySelector("code");
          var lang = "";
          if (codeEl && codeEl.className) {
            var m3 = String(codeEl.className).match(/language-([a-zA-Z0-9_+-]+)/);
            if (m3) lang = m3[1];
          }
          var codeText = (codeEl || el).textContent || "";
          return "\n\n```" + lang + "\n" + codeText.replace(/\n+$/, "") + "\n```\n\n";
        }
        if (tag === "strong" || tag === "b") {
          return "**" + inlineChildren(el, ctx).trim() + "**";
        }
        if (tag === "em" || tag === "i") {
          return "*" + inlineChildren(el, ctx).trim() + "*";
        }
        if (tag === "del" || tag === "s") {
          return "~~" + inlineChildren(el, ctx).trim() + "~~";
        }
        if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4" || tag === "h5" || tag === "h6") {
          var level = Number(tag.charAt(1));
          return "\n\n" + Array(level + 1).join("#") + " " + blockChildren(el, ctx).trim() + "\n\n";
        }
        if (tag === "p" || tag === "div" || tag === "section" || tag === "article") {
          var body = blockChildren(el, ctx).trim();
          if (!body) return "";
          return "\n\n" + body + "\n\n";
        }
        if (tag === "blockquote") {
          var q3 = blockChildren(el, ctx).trim().split("\n").map(function(line) {
            return "> " + line;
          }).join("\n");
          return "\n\n" + q3 + "\n\n";
        }
        if (tag === "ul" || tag === "ol") {
          var items = [];
          var lis = el.children;
          var idx = 0;
          for (var i3 = 0; i3 < lis.length; i3++) {
            if (lis[i3].tagName && lis[i3].tagName.toLowerCase() === "li") {
              idx += 1;
              var bullet = tag === "ol" ? idx + ". " : "- ";
              var liText = blockChildren(lis[i3], ctx).trim().replace(/\n/g, "\n  ");
              items.push(bullet + liText);
            }
          }
          return "\n\n" + items.join("\n") + "\n\n";
        }
        if (tag === "li") {
          return blockChildren(el, ctx);
        }
        if (tag === "table") {
          return "\n\n" + tableToMd(el) + "\n\n";
        }
        return blockChildren(el, ctx);
      }
      function inlineChildren(el, ctx) {
        var s3 = "";
        for (var i3 = 0; i3 < el.childNodes.length; i3++) {
          s3 += walk(el.childNodes[i3], ctx);
        }
        return s3;
      }
      function blockChildren(el, ctx) {
        return inlineChildren(el, ctx);
      }
      function tableToMd(table) {
        var rows = [];
        var trs = table.querySelectorAll("tr");
        for (var r3 = 0; r3 < trs.length; r3++) {
          var cells = trs[r3].querySelectorAll("th,td");
          var cols = [];
          for (var c3 = 0; c3 < cells.length; c3++) {
            cols.push(blockChildren(cells[c3], {}).replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\n+/g, " ").trim());
          }
          if (cols.length) rows.push(cols);
        }
        if (!rows.length) return "";
        var width = rows[0].length;
        var lines = [];
        lines.push("| " + rows[0].join(" | ") + " |");
        var sep = [];
        for (var i3 = 0; i3 < width; i3++) sep.push("---");
        lines.push("| " + sep.join(" | ") + " |");
        for (var j3 = 1; j3 < rows.length; j3++) {
          while (rows[j3].length < width) rows[j3].push("");
          lines.push("| " + rows[j3].join(" | ") + " |");
        }
        return lines.join("\n");
      }
      return escapeMdText(walk(root, {})).replace(/\n{3,}/g, "\n\n").trim();
    }
    function yamlEscape2(str) {
      var s3 = String(str == null ? "" : str);
      if (s3 === "") return "''";
      if (/^[\w.@+-]+$/.test(s3) && !/^(true|false|null|yes|no|on|off)$/i.test(s3) && !/^\d/.test(s3)) {
        return s3;
      }
      return "'" + s3.replace(/\\/g, "\\\\").replace(/'/g, "''") + "'";
    }
    function yamlBlock(indent, key, value) {
      var s3 = String(value == null ? "" : value);
      var pad = Array(indent + 1).join(" ");
      if (!/\n/.test(s3)) {
        return pad + key + ": " + yamlEscape2(s3);
      }
      var out = [pad + key + ": |"];
      var parts = s3.replace(/\n$/, "").split("\n");
      for (var i3 = 0; i3 < parts.length; i3++) {
        out.push(pad + "  " + parts[i3]);
      }
      return out.join("\n");
    }
    function yamlDump(meta, messages) {
      var lines = [];
      var keys = ["platform", "url", "title", "exported_at", "chat_id", "model", "user_name", "user_handle", "user_email"];
      for (var i3 = 0; i3 < keys.length; i3++) {
        var k3 = keys[i3];
        if (meta[k3] == null || meta[k3] === "") continue;
        lines.push(k3 + ": " + yamlEscape2(meta[k3]));
      }
      lines.push("messages:");
      if (!messages || !messages.length) {
        lines.push("  []");
        return lines.join("\n") + "\n";
      }
      for (var m3 = 0; m3 < messages.length; m3++) {
        var msg = messages[m3];
        lines.push("  - role: " + yamlEscape2(msg.role));
        lines.push(yamlBlock(4, "text", msg.text || ""));
        if (msg.links && msg.links.length) {
          lines.push("    links:");
          for (var L2 = 0; L2 < msg.links.length; L2++) {
            lines.push("      - text: " + yamlEscape2(msg.links[L2].text));
            lines.push("        href: " + yamlEscape2(msg.links[L2].href));
          }
        }
        if (msg.sources && msg.sources.length) {
          lines.push("    sources:");
          for (var S2 = 0; S2 < msg.sources.length; S2++) {
            lines.push("      - title: " + yamlEscape2(msg.sources[S2].title));
            lines.push("        url: " + yamlEscape2(msg.sources[S2].url));
          }
        }
      }
      return lines.join("\n") + "\n";
    }
    function buildMarkdown(meta, messages) {
      var parts = [];
      var sysLines = [];
      var sysOrder = ["platform", "url", "title", "exported", "chat_id", "model", "user_name", "user_handle", "user_email"];
      for (var i3 = 0; i3 < sysOrder.length; i3++) {
        var key = sysOrder[i3];
        if (meta[key] == null || meta[key] === "") continue;
        sysLines.push(key + ": " + meta[key]);
      }
      parts.push(mdLabeledFence("sys", sysLines.join("\n")));
      parts.push("");
      for (var m3 = 0; m3 < messages.length; m3++) {
        var msg = messages[m3];
        var roleTag = msg.roleTag || msg.role || "user";
        parts.push(roleMarker(roleTag));
        parts.push("");
        parts.push((msg.text || "").trim());
        parts.push("");
        if (msg.sources && msg.sources.length) {
          var srcLines = [];
          for (var s3 = 0; s3 < msg.sources.length; s3++) {
            var src = msg.sources[s3];
            srcLines.push(s3 + 1 + ". [" + src.title + "](" + src.url + ")");
          }
          parts.push(mdLabeledFence("sources", srcLines.join("\n")));
          parts.push("");
        }
      }
      return parts.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "") + "\n";
    }
    var FORMAT_IDS = ["md", "yaml", "json", "html", "pdf"];
    var FORMAT_LABEL = { md: "MD", yaml: "YAML", json: "JSON", html: "HTML", pdf: "PDF", zip: "ZIP" };
    var PICKER_MIME = {
      md: "text/plain",
      yaml: "text/plain",
      json: "application/json",
      html: "text/html",
      pdf: "application/pdf",
      zip: "application/zip"
    };
    var BLOB_MIME = {
      md: "text/markdown;charset=utf-8",
      yaml: "text/yaml;charset=utf-8",
      json: "application/json;charset=utf-8",
      html: "text/html;charset=utf-8",
      pdf: "application/pdf",
      zip: "application/zip"
    };
    var FORMAT_STORE = "chat-export-formats";
    var PACK_STORE = "chat-export-pack";
    var FALLBACK_DIR = "Chat Export/";
    var CRC32_TABLE = (function() {
      var table = new Uint32Array(256);
      for (var n2 = 0; n2 < 256; n2++) {
        var c3 = n2;
        for (var k3 = 0; k3 < 8; k3++) {
          c3 = c3 & 1 ? 3988292384 ^ c3 >>> 1 : c3 >>> 1;
        }
        table[n2] = c3 >>> 0;
      }
      return table;
    })();
    function escapeHtml(s3) {
      return String(s3 == null ? "" : s3).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    function mdInline(s3) {
      var out = escapeHtml(s3);
      out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
      out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
      out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1 ($2)</a>');
      return out;
    }
    function mdToHtml(md) {
      var src = String(md || "").replace(/\r\n/g, "\n").trim();
      if (!src) return "";
      var lines = src.split("\n");
      var html = [];
      var i3 = 0;
      function flushPara(buf) {
        var t3 = buf.join(" ").trim();
        if (t3) html.push("<p>" + mdInline(t3) + "</p>");
      }
      while (i3 < lines.length) {
        var line = lines[i3];
        if (/^```/.test(line)) {
          var lang = escapeHtml(line.slice(3).trim());
          var code = [];
          i3 += 1;
          while (i3 < lines.length && !/^```/.test(lines[i3])) {
            code.push(lines[i3]);
            i3 += 1;
          }
          html.push("<pre><code" + (lang ? ' class="language-' + lang + '"' : "") + ">" + escapeHtml(code.join("\n")) + "</code></pre>");
          i3 += 1;
          continue;
        }
        if (/^#{1,6}\s/.test(line)) {
          var lvl = line.match(/^#+/)[0].length;
          html.push("<h" + (lvl + 1) + ">" + mdInline(line.replace(/^#{1,6}\s+/, "")) + "</h" + (lvl + 1) + ">");
          i3 += 1;
          continue;
        }
        if (/^\s*\|.+\|\s*$/.test(line) && i3 + 1 < lines.length && /^\s*\|?\s*[-:| ]+\|\s*$/.test(lines[i3 + 1])) {
          var rows = [];
          while (i3 < lines.length && /^\s*\|/.test(lines[i3])) {
            if (/^\s*\|?\s*[-:| ]+\|\s*$/.test(lines[i3])) {
              i3 += 1;
              continue;
            }
            var cells = lines[i3].replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|");
            rows.push(cells.map(function(c3) {
              return mdInline(c3.trim());
            }));
            i3 += 1;
          }
          if (rows.length) {
            var thead = "<tr>" + rows[0].map(function(c3) {
              return "<th>" + c3 + "</th>";
            }).join("") + "</tr>";
            var tbody = rows.slice(1).map(function(r3) {
              return "<tr>" + r3.map(function(c3) {
                return "<td>" + c3 + "</td>";
              }).join("") + "</tr>";
            }).join("");
            html.push("<table><thead>" + thead + "</thead><tbody>" + tbody + "</tbody></table>");
          }
          continue;
        }
        if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
          var ordered = /^\s*\d+\.\s+/.test(line);
          var items = [];
          while (i3 < lines.length && (ordered ? /^\s*\d+\.\s+/.test(lines[i3]) : /^\s*[-*]\s+/.test(lines[i3]))) {
            items.push("<li>" + mdInline(lines[i3].replace(/^\s*([-*]|\d+\.)\s+/, "")) + "</li>");
            i3 += 1;
          }
          html.push((ordered ? "<ol>" : "<ul>") + items.join("") + (ordered ? "</ol>" : "</ul>"));
          continue;
        }
        if (/^---+$/.test(line.trim())) {
          html.push("<hr>");
          i3 += 1;
          continue;
        }
        if (!line.trim()) {
          i3 += 1;
          continue;
        }
        var para = [line];
        i3 += 1;
        while (i3 < lines.length && lines[i3].trim() && !/^```/.test(lines[i3]) && !/^#{1,6}\s/.test(lines[i3]) && !/^\s*[-*]\s+/.test(lines[i3]) && !/^\s*\d+\.\s+/.test(lines[i3])) {
          para.push(lines[i3]);
          i3 += 1;
        }
        flushPara(para);
      }
      return html.join("\n");
    }
    function roleHeading(msg) {
      var tag = msg.roleTag || msg.role || "user";
      if (tag === "grok") return "Grok";
      if (tag === "chatgpt") return "ChatGPT";
      if (tag === "copilot") return "Copilot";
      if (tag === "claude") return "Claude";
      if (tag === "qwen") return "Qwen";
      if (tag === "deepseek") return "DeepSeek";
      if (tag === "perplexity") return "Perplexity";
      if (tag === "kimi") return "Kimi";
      if (tag === "zai") return "Z.ai";
      if (tag === "minimax") return "MiniMax";
      if (tag === "janitorai") return "JanitorAI";
      if (tag === "assistant") return "Assistant";
      if (tag === "user") return "User";
      return tag;
    }
    function compactMeta2(meta) {
      var keys = ["platform", "url", "title", "exported_at", "exported", "chat_id", "model", "user_name", "user_handle", "user_email"];
      var out = {};
      for (var i3 = 0; i3 < keys.length; i3++) {
        var k3 = keys[i3];
        if (meta[k3] == null || meta[k3] === "") continue;
        if (k3 === "exported") {
          if (!out.exported_at) out.exported_at = meta[k3];
          continue;
        }
        out[k3] = meta[k3];
      }
      return out;
    }
    function buildJson(meta, messages) {
      var info = compactMeta2(meta);
      var payload = { schema: "chat-export/1" };
      var infoKeys = Object.keys(info);
      for (var i3 = 0; i3 < infoKeys.length; i3++) {
        payload[infoKeys[i3]] = info[infoKeys[i3]];
      }
      if (meta.context && typeof meta.context === "object" && Object.keys(meta.context).length) {
        payload.context = meta.context;
      }
      payload.messages = (messages || []).map(function(msg) {
        var m3 = {
          role: msg.role,
          role_tag: msg.roleTag || msg.role,
          text: msg.text || ""
        };
        if (msg.links && msg.links.length) m3.links = msg.links;
        if (msg.sources && msg.sources.length) m3.sources = msg.sources;
        if (msg.meta && typeof msg.meta === "object" && Object.keys(msg.meta).length) m3.meta = msg.meta;
        return m3;
      });
      return JSON.stringify(payload, null, 2) + "\n";
    }
    function buildHtml(meta, messages) {
      var info = compactMeta2(meta);
      var dts = Object.keys(info).map(function(k3) {
        var val = String(info[k3]);
        if (/^https?:\/\//i.test(val)) {
          return "<div><dt>" + escapeHtml(k3) + '</dt><dd><a href="' + escapeHtml(val) + '">' + escapeHtml(val) + "</a></dd></div>";
        }
        return "<div><dt>" + escapeHtml(k3) + "</dt><dd>" + escapeHtml(val) + "</dd></div>";
      }).join("");
      var body = (messages || []).map(function(msg) {
        var role = roleHeading(msg);
        var inner = mdToHtml(msg.text || "");
        var sources = "";
        if (msg.sources && msg.sources.length) {
          var lis = msg.sources.map(function(src) {
            var title2 = src.title || src.url;
            return '<li><a href="' + escapeHtml(src.url) + '">' + escapeHtml(title2) + " (" + escapeHtml(src.url) + ")</a></li>";
          }).join("");
          sources = "<h3>Sources</h3><ol>" + lis + "</ol>";
        }
        return '<section data-role="' + escapeHtml(msg.role || "") + '"><h2>' + escapeHtml(role) + "</h2>" + inner + sources + "</section>";
      }).join("\n");
      var title = info.title || "chat";
      return '<!DOCTYPE html>\n<html lang="">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + escapeHtml(title) + "</title>\n<style>\nbody{font:16px/1.5 system-ui,-apple-system,sans-serif;max-width:44rem;margin:2rem auto;padding:0 1.25rem;color:#111}\nheader{margin-bottom:2rem}\ndl{display:grid;grid-template-columns:8rem 1fr;gap:.35rem 1rem}dt{font-weight:600;color:#444}dd{margin:0}\nsection{margin:1.75rem 0;padding-top:1rem;border-top:1px solid #ddd}\nh1{font-size:1.6rem}h2{font-size:1.2rem}h3{font-size:1rem}\npre{overflow:auto;padding:.75rem 1rem;background:#f5f5f5}code{font-family:ui-monospace,monospace;font-size:.9em}\ntable{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:.4rem .55rem;text-align:left}\na{overflow-wrap:anywhere}\n@media print{body{margin:0;max-width:none}}\n</style>\n</head>\n<body>\n<article>\n<header>\n<h1>" + escapeHtml(title) + "</h1>\n<dl>" + dts + "</dl>\n</header>\n" + body + "\n</article>\n</body>\n</html>\n";
    }
    function wrapPdfLines(font, text, size, maxWidth) {
      var lines = [];
      var paragraphs = String(text == null ? "" : text).replace(/\r/g, "").replace(/\t/g, " ").split("\n");
      for (var p3 = 0; p3 < paragraphs.length; p3++) {
        var para = paragraphs[p3];
        if (!para) {
          lines.push("");
          continue;
        }
        var words = para.split(/\s+/);
        var current = "";
        for (var w4 = 0; w4 < words.length; w4++) {
          var word = words[w4];
          var next = current ? current + " " + word : word;
          if (font.widthOfTextAtSize(next, size) <= maxWidth) {
            current = next;
          } else {
            if (current) lines.push(current);
            if (font.widthOfTextAtSize(word, size) <= maxWidth) {
              current = word;
            } else {
              var chunk = "";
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
        return Promise.reject(new Error("PDF font: no chrome.runtime"));
      }
      return fetch(chrome.runtime.getURL("vendor/NotoSans-Regular.ttf")).then(function(res) {
        if (!res.ok) throw new Error("PDF font HTTP " + res.status);
        return res.arrayBuffer();
      }).then(function(ab) {
        pdfFontCache = ab;
        return ab;
      });
    }
    function buildPdf(meta, messages) {
      var PDFLib = global.PDFLib;
      if (!PDFLib || !PDFLib.PDFDocument) {
        return Promise.reject(new Error("PDFLib missing"));
      }
      var info = compactMeta2(meta);
      return loadPdfFontBytes().then(function(fontBytes) {
        return PDFLib.PDFDocument.create().then(function(doc) {
          if (global.fontkit) doc.registerFontkit(global.fontkit);
          return doc.embedFont(fontBytes, { subset: true }).then(function(font) {
            var margin = 48;
            var size = { title: 18, head: 13, body: 11, meta: 9 };
            var lineGap = 4;
            var page = doc.addPage();
            var width = page.getSize().width;
            var height = page.getSize().height;
            var maxWidth = width - margin * 2;
            var y3 = height - margin;
            var rgb = PDFLib.rgb;
            function newPage() {
              page = doc.addPage();
              width = page.getSize().width;
              height = page.getSize().height;
              maxWidth = width - margin * 2;
              y3 = height - margin;
            }
            function ensure(h3) {
              if (y3 - h3 < margin) newPage();
            }
            function drawLines(arr, fontSize, color) {
              var lh = fontSize + lineGap;
              for (var i3 = 0; i3 < arr.length; i3++) {
                ensure(lh);
                if (arr[i3]) {
                  page.drawText(arr[i3], {
                    x: margin,
                    y: y3 - fontSize,
                    size: fontSize,
                    font,
                    color: color || rgb(0.08, 0.08, 0.08)
                  });
                }
                y3 -= lh;
              }
            }
            function block(text, fontSize) {
              drawLines(wrapPdfLines(font, text, fontSize, maxWidth), fontSize);
            }
            block(info.title || "chat", size.title);
            y3 -= 6;
            var metaKeys = Object.keys(info);
            for (var mi = 0; mi < metaKeys.length; mi++) {
              if (metaKeys[mi] === "title") continue;
              block(metaKeys[mi] + ": " + info[metaKeys[mi]], size.meta);
            }
            y3 -= 8;
            for (var m3 = 0; m3 < (messages || []).length; m3++) {
              var msg = messages[m3];
              y3 -= 6;
              ensure(size.head + 8);
              page.drawLine({
                start: { x: margin, y: y3 },
                end: { x: width - margin, y: y3 },
                thickness: 0.5,
                color: rgb(0.75, 0.75, 0.75)
              });
              y3 -= 10;
              block(roleHeading(msg), size.head);
              y3 -= 2;
              block(msg.text || "", size.body);
              if (msg.sources && msg.sources.length) {
                y3 -= 4;
                block("Sources", size.head);
                for (var s3 = 0; s3 < msg.sources.length; s3++) {
                  var src = msg.sources[s3];
                  block(s3 + 1 + ". " + (src.title || src.url) + " " + src.url, size.body);
                }
              }
            }
            if (info.title) doc.setTitle(String(info.title));
            if (info.platform) doc.setSubject("chat-export " + info.platform);
            doc.setCreator("Chat Export");
            return doc.save();
          });
        });
      });
    }
    function slugTitle(title) {
      var t3 = String(title || "chat").replace(/[\/\\?%*:|"<>]/g, "").replace(/\s+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
      if (!t3) t3 = "chat";
      var chars = Array.from(t3);
      if (chars.length > 80) t3 = chars.slice(0, 80).join("");
      return t3;
    }
    function fileKeyPart(key) {
      var k3 = String(key == null ? "" : key).replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40);
      return k3 ? "-" + k3 : "";
    }
    function dateStamp(d3) {
      var x4 = d3 || /* @__PURE__ */ new Date();
      var y3 = x4.getFullYear();
      var m3 = String(x4.getMonth() + 1).padStart(2, "0");
      var day = String(x4.getDate()).padStart(2, "0");
      return y3 + "-" + m3 + "-" + day;
    }
    function fallbackAnchorDownload(filename, data, mime) {
      var blob = data instanceof Blob ? data : new Blob([data], { type: mime || "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a3 = document.createElement("a");
      a3.href = url;
      a3.download = String(filename || "chat").split("/").pop();
      a3.style.display = "none";
      document.body.appendChild(a3);
      a3.click();
      setTimeout(function() {
        URL.revokeObjectURL(url);
        a3.remove();
      }, 1500);
    }
    function bytesToBase64(bytes) {
      var chunk = 32768;
      var parts = [];
      for (var i3 = 0; i3 < bytes.length; i3 += chunk) {
        parts.push(String.fromCharCode.apply(null, bytes.subarray(i3, i3 + chunk)));
      }
      return btoa(parts.join(""));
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
      toastTranslator = typeof fn === "function" ? fn : null;
    }
    function toastText(key, vars) {
      var t3 = toastTranslator || function(k3) {
        return k3;
      };
      var s3 = t3(key);
      if (vars) {
        var keys = Object.keys(vars);
        for (var i3 = 0; i3 < keys.length; i3++) {
          var p3 = keys[i3];
          s3 = s3.split("{" + p3 + "}").join(String(vars[p3]));
        }
      }
      return s3;
    }
    function toastSchemeFromBar() {
      var bar = document.querySelector(".chat-export-bar[data-ce-scheme]");
      if (bar) return bar.getAttribute("data-ce-scheme") || "dark";
      return prefersDarkScheme() ? "dark" : "light";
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
      toastEl.classList.remove("is-visible");
      toastEl.classList.add("is-hiding");
      var el = toastEl;
      if (toastFadeTimer) clearTimeout(toastFadeTimer);
      toastFadeTimer = setTimeout(function() {
        if (el.parentNode) el.parentNode.removeChild(el);
        if (toastEl === el) toastEl = null;
        toastFadeTimer = null;
        toastPaused = false;
      }, 200);
    }
    function copyText(text) {
      var value = String(text || "");
      if (!value) return Promise.resolve(false);
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        return navigator.clipboard.writeText(value).then(
          function() {
            return true;
          },
          function() {
            return false;
          }
        );
      }
      try {
        var ta = document.createElement("textarea");
        ta.value = value;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        var ok2 = document.execCommand("copy");
        ta.remove();
        return Promise.resolve(!!ok2);
      } catch (e3) {
        return Promise.resolve(false);
      }
    }
    function showDownloadInFolder(downloadId) {
      if (!downloadId || !runtimeAlive2() || !chrome.runtime.sendMessage) return;
      try {
        chrome.runtime.sendMessage({ type: "chat-export-show-download", id: downloadId }, function() {
          void chrome.runtime.lastError;
        });
      } catch (e3) {
        void e3;
      }
    }
    function cancelPendingDownloads() {
      if (!pendingDownloadIds.length) return;
      var ids = pendingDownloadIds.slice();
      pendingDownloadIds = [];
      if (!runtimeAlive2() || !chrome.runtime.sendMessage) return;
      ids.forEach(function(id) {
        try {
          chrome.runtime.sendMessage({ type: "chat-export-cancel-download", id }, function() {
            void chrome.runtime.lastError;
          });
        } catch (e3) {
          void e3;
        }
      });
    }
    function abortActiveExport() {
      if (activeExportAbort) {
        try {
          activeExportAbort.abort();
        } catch (e3) {
          void e3;
        }
        activeExportAbort = null;
      }
      cancelPendingDownloads();
    }
    var exportWarning = null;
    var EXPORT_WARNING_TTL_MS = 2e4;
    function exportWarningText(opts) {
      var w4 = opts && opts.warnings || [];
      if (!opts || !opts.incomplete && !w4.length) return "";
      if (opts.source === "dom" || w4.indexOf("api-unavailable") >= 0) return toastText("toast.incompleteDom");
      var details = [];
      for (var i3 = 0; i3 < w4.length; i3++) {
        var m3 = /^missing-responses:(\d+)$/.exec(String(w4[i3]));
        if (m3) details.push(toastText("toast.incompleteMissing", { count: m3[1] }));
        else if (w4[i3] === "node-cap") details.push(toastText("toast.incompleteCap"));
        else if (w4[i3] === "page-cap") details.push(toastText("toast.incompleteCap"));
        else if (w4[i3] === "page-error") details.push(toastText("toast.incompletePage"));
        else if (w4[i3] === "generation-active") details.push(toastText("toast.incompleteGenerating"));
      }
      return toastText("toast.incompleteApi", { detail: details.join("; ") || "?" });
    }
    function exportNoteText(opts) {
      var n2 = opts && opts.notes || [];
      var out = [];
      for (var i3 = 0; i3 < n2.length; i3++) {
        var m3 = /^dangling-turns:(\d+)$/.exec(String(n2[i3]));
        if (m3) out.push(toastText("toast.noteDangling", { count: m3[1] }));
      }
      return out.join("; ");
    }
    function setExportWarning(text) {
      exportWarning = text ? { text, until: Date.now() + EXPORT_WARNING_TTL_MS } : null;
    }
    function takeExportWarning() {
      var w4 = exportWarning;
      exportWarning = null;
      if (!w4 || Date.now() > w4.until) return "";
      return w4.text;
    }
    function showToast(text, opts) {
      opts = opts || {};
      if (!text && !opts.sticky || typeof document === "undefined") return;
      var warn = takeExportWarning();
      if (warn && text) text = text + " \u2014 " + warn;
      clearToastHideTimer();
      if (toastFadeTimer) {
        clearTimeout(toastFadeTimer);
        toastFadeTimer = null;
      }
      if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
      toastPaused = false;
      toastEl = document.createElement("div");
      toastEl.className = "chat-export-toast";
      if (opts.actions && opts.actions.length) toastEl.classList.add("chat-export-toast--actions");
      if (opts.sticky) toastEl.classList.add("chat-export-toast--sticky");
      toastEl.setAttribute("data-ce-scheme", toastSchemeFromBar());
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      var body = document.createElement("div");
      body.className = "chat-export-toast-body";
      body.textContent = text || "";
      toastEl.appendChild(body);
      var actionsRow = document.createElement("div");
      actionsRow.className = "chat-export-toast-actions";
      var hasActions = Array.isArray(opts.actions) && opts.actions.length;
      if (hasActions) {
        opts.actions.forEach(function(action) {
          if (!action || !action.label) return;
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "chat-export-toast-action";
          btn.textContent = action.label;
          btn.addEventListener("click", function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            try {
              if (typeof action.onClick === "function") action.onClick();
            } catch (e3) {
              void e3;
            }
          });
          actionsRow.appendChild(btn);
        });
      }
      var closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "chat-export-toast-close";
      closeBtn.setAttribute("aria-label", "Close");
      closeBtn.textContent = "\xD7";
      closeBtn.addEventListener("click", function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (opts.onCancel) {
          try {
            opts.onCancel();
          } catch (e3) {
            void e3;
          }
        }
        dismissToast();
      });
      actionsRow.appendChild(closeBtn);
      toastEl.appendChild(actionsRow);
      if (!hasActions && !opts.sticky) {
        body.style.cursor = "pointer";
        body.addEventListener("click", function(ev) {
          ev.preventDefault();
          ev.stopPropagation();
          dismissToast();
        });
      }
      toastEl.addEventListener("mouseenter", function() {
        toastPaused = true;
        clearToastHideTimer();
      });
      toastEl.addEventListener("mouseleave", function() {
        toastPaused = false;
        if (!opts.sticky) scheduleToastHide(toastHideMs);
      });
      var swipeX0 = null;
      toastEl.addEventListener("pointerdown", function(ev) {
        if (ev.button != null && ev.button !== 0) return;
        swipeX0 = ev.clientX;
      });
      toastEl.addEventListener("pointerup", function(ev) {
        if (swipeX0 == null) return;
        var dx = ev.clientX - swipeX0;
        swipeX0 = null;
        if (dx <= -80) {
          if (opts.onCancel) {
            try {
              opts.onCancel();
            } catch (e3) {
              void e3;
            }
          }
          dismissToast();
        }
      });
      toastEl.addEventListener("pointercancel", function() {
        swipeX0 = null;
      });
      var host = document.getElementById("chat-export-toast-host");
      if (!host) {
        host = document.createElement("div");
        host.id = "chat-export-toast-host";
        host.className = "chat-export-toast-host";
        (document.documentElement || document.body).appendChild(host);
      }
      host.appendChild(toastEl);
      requestAnimationFrame(function() {
        if (toastEl) toastEl.classList.add("is-visible");
      });
      toastHideMs = opts.sticky ? 0 : hasActions || opts.duration ? opts.duration || 6e3 : 2500;
      if (!opts.sticky) scheduleToastHide(toastHideMs);
    }
    function exportDisplayName(job, res) {
      if (res && res.name) return String(res.name);
      if (!job || !job.files || !job.files.length) return "chat";
      return String(job.files[0].name || "chat").split("/").pop();
    }
    function relativeExportPath(res, job) {
      var folder = res && res.folder ? String(res.folder) : "";
      var name = exportDisplayName(job, res);
      if (folder && name) return folder + "/" + name;
      return name || folder || "";
    }
    function countUnavailableWarnings(opts) {
      var w4 = opts && opts.warnings || [];
      var n2 = 0;
      for (var i3 = 0; i3 < w4.length; i3++) {
        var s3 = String(w4[i3] || "");
        if (s3.indexOf("file-bytes-unavailable") === 0 || s3.indexOf("attachment-bytes-unavailable") === 0) n2++;
      }
      return n2;
    }
    function notifyExportOutcome(res, job) {
      if (res && res.pending) return;
      if (!res || !res.ok) {
        showToast(toastText("toast.failed"));
        return;
      }
      var actions = [];
      var pathHint = relativeExportPath(res, job);
      if (res.via === "downloads" && res.downloadId) {
        actions.push({
          label: toastText("toast.showInFolder"),
          onClick: function() {
            showDownloadInFolder(res.downloadId);
          }
        });
      } else if ((res.via === "folder" || res.via === "picker") && pathHint) {
        actions.push({
          label: toastText("toast.copyPath"),
          onClick: function() {
            copyText(pathHint).then(function(ok2) {
              if (ok2) showToast(toastText("toast.pathCopied", { path: pathHint }), { duration: 2500 });
            });
          }
        });
      }
      var text;
      if ((res.via === "folder" || res.via === "picker") && res.folder != null && res.name) {
        text = toastText("toast.saved", { folder: res.folder, name: res.name });
      } else {
        text = toastText("toast.downloaded", { name: exportDisplayName(job, res) });
      }
      if (res.skipped && res.skipped > 0) {
        text = text + " \u2014 " + toastText("toast.filesUnavailable", { count: String(res.skipped) });
      }
      showToast(text, { actions, duration: actions.length ? 6e3 : 2500 });
    }
    function downloadBlob(filename, data, mime, opts) {
      opts = opts || {};
      var toastOnSuccess = !!opts.toast;
      var toastKey = opts.toastKey || "toast.downloaded";
      function toastDownloaded(downloadId) {
        if (!toastOnSuccess) return;
        var name = String(filename || "chat").split("/").pop();
        var actions = downloadId ? [
          {
            label: toastText("toast.showInFolder"),
            onClick: function() {
              showDownloadInFolder(downloadId);
            }
          }
        ] : [];
        showToast(toastText(toastKey, { name }), {
          actions,
          duration: actions.length ? 6e3 : 2500
        });
      }
      var send = function(u8) {
        if (!u8 || !u8.length) {
          fallbackAnchorDownload(filename, data, mime);
          toastDownloaded(null);
          return Promise.resolve({ ok: true, via: "downloads" });
        }
        if (!runtimeAlive2() || !chrome.runtime.sendMessage) {
          fallbackAnchorDownload(filename, u8, mime);
          toastDownloaded(null);
          return Promise.resolve({ ok: true, via: "downloads" });
        }
        return new Promise(function(resolve) {
          try {
            chrome.runtime.sendMessage(
              {
                type: "chat-export-download",
                filename: String(filename || "chat").replace(/\\/g, "/").replace(/^\/+/, ""),
                mime: mime || "application/octet-stream",
                b64: bytesToBase64(u8)
              },
              function(res) {
                if (chrome.runtime.lastError || !res || !res.ok) {
                  fallbackAnchorDownload(filename, u8, mime);
                  toastDownloaded(null);
                  resolve({ ok: true, via: "downloads" });
                  return;
                }
                if (res.id) pendingDownloadIds.push(res.id);
                toastDownloaded(res.id || null);
                resolve({ ok: true, via: "downloads", downloadId: res.id || null });
              }
            );
          } catch (e3) {
            fallbackAnchorDownload(filename, u8, mime);
            toastDownloaded(null);
            resolve({ ok: true, via: "downloads" });
          }
        });
      };
      if (typeof Blob !== "undefined" && data instanceof Blob) {
        return data.arrayBuffer().then(function(ab) {
          return send(new Uint8Array(ab));
        });
      }
      return send(toUint8(data));
    }
    function toBytesAsync(data) {
      if (typeof Blob !== "undefined" && data instanceof Blob) {
        return data.arrayBuffer().then(function(ab) {
          return new Uint8Array(ab);
        });
      }
      return Promise.resolve(toUint8(data));
    }
    function saveViaExtension(job) {
      if (!runtimeAlive2()) {
        return Promise.resolve({ ok: false, reason: "no-runtime" });
      }
      var runtime = chrome.runtime;
      if (!runtime || typeof runtime.sendMessage !== "function") {
        return Promise.resolve({ ok: false, reason: "no-runtime" });
      }
      return Promise.all(job.files.map(function(f3) {
        return toBytesAsync(f3.data).then(function(u8) {
          return { name: f3.name, mime: f3.mime || "application/octet-stream", b64: bytesToBase64(u8) };
        });
      })).then(function(files) {
        return new Promise(function(resolve) {
          var msg = { type: "ce-save", pack: job.pack, subdir: job.subdir || null, files };
          if (job.rebind) msg.rebind = true;
          try {
            runtime.sendMessage(msg, function(res) {
              var err = chrome.runtime.lastError;
              if (err || !res) resolve({ ok: false, reason: "error", error: err ? err.message : "no reply" });
              else resolve(res);
            });
          } catch (e3) {
            resolve({ ok: false, reason: "error", error: String(e3 && e3.message || e3) });
          }
        });
      });
    }
    function toUint8(data) {
      if (data instanceof Uint8Array) return data;
      if (data instanceof ArrayBuffer) return new Uint8Array(data);
      if (typeof data === "string") return new TextEncoder().encode(data);
      return new Uint8Array(data || []);
    }
    function crc32Bytes(bytes) {
      var c3 = 4294967295;
      for (var i3 = 0; i3 < bytes.length; i3++) {
        c3 = CRC32_TABLE[(c3 ^ bytes[i3]) & 255] ^ c3 >>> 8;
      }
      return (c3 ^ 4294967295) >>> 0;
    }
    function concatUint8(chunks) {
      var len = 0;
      for (var i3 = 0; i3 < chunks.length; i3++) len += chunks[i3].length;
      var out = new Uint8Array(len);
      var o3 = 0;
      for (var j3 = 0; j3 < chunks.length; j3++) {
        out.set(chunks[j3], o3);
        o3 += chunks[j3].length;
      }
      return out;
    }
    function dosDateTime(d3) {
      var x4 = d3 || /* @__PURE__ */ new Date();
      return {
        time: x4.getHours() << 11 | x4.getMinutes() << 5 | x4.getSeconds() >> 1,
        date: x4.getFullYear() - 1980 << 9 | x4.getMonth() + 1 << 5 | x4.getDate()
      };
    }
    function zipStore(files) {
      var enc = new TextEncoder();
      var localParts = [];
      var centralParts = [];
      var offset = 0;
      var now = dosDateTime();
      for (var i3 = 0; i3 < files.length; i3++) {
        var nameBytes = enc.encode(String(files[i3].filename || "file").replace(/\\/g, "/"));
        var data = toUint8(files[i3].data);
        var crc = crc32Bytes(data);
        var local = new Uint8Array(30 + nameBytes.length + data.length);
        var dv = new DataView(local.buffer);
        dv.setUint32(0, 67324752, true);
        dv.setUint16(4, 20, true);
        dv.setUint16(6, 2048, true);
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
        cv.setUint32(0, 33639248, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 2048, true);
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
      for (var c3 = 0; c3 < centralParts.length; c3++) centralSize += centralParts[c3].length;
      var eocd = new Uint8Array(22);
      var ev = new DataView(eocd.buffer);
      ev.setUint32(0, 101010256, true);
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
      var raw = String(PICKER_MIME[ext] || "text/plain");
      var semi = raw.indexOf(";");
      var bare = (semi >= 0 ? raw.slice(0, semi) : raw).trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(bare)) {
        return "text/plain";
      }
      return bare;
    }
    function pickerTypes(ext) {
      var mime = pickerAcceptMime(ext);
      var accept = {};
      accept[mime] = ["." + ext];
      return [{ description: FORMAT_LABEL[ext] || ext.toUpperCase(), accept }];
    }
    function writeFileHandle(handle, data, mime) {
      var blob = data instanceof Blob ? data : new Blob([data], { type: mime || "text/plain;charset=utf-8" });
      return handle.createWritable().then(function(writable) {
        return writable.write(blob).then(function() {
          return writable.close();
        });
      });
    }
    function sanitizePathSegment(name, fallback) {
      var s3 = String(name || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^[\s.]+|[\s.]+$/g, "");
      return s3 || fallback || "file";
    }
    function splitRelPath(relPath) {
      var parts = String(relPath || "").replace(/\\/g, "/").split("/").map(function(p3) {
        return p3.trim();
      }).filter(function(p3) {
        return p3 && p3 !== "." && p3 !== "..";
      });
      if (!parts.length) return { dirs: [], file: "file" };
      var file = sanitizePathSegment(parts[parts.length - 1], "file");
      var dirs = [];
      for (var i3 = 0; i3 < parts.length - 1; i3++) {
        dirs.push(sanitizePathSegment(parts[i3], "dir"));
      }
      return { dirs, file };
    }
    function ensureDirPath(rootHandle, dirs) {
      var chain = Promise.resolve(rootHandle);
      for (var i3 = 0; i3 < dirs.length; i3++) {
        (function(seg) {
          chain = chain.then(function(dir) {
            return dir.getDirectoryHandle(seg, { create: true });
          });
        })(dirs[i3]);
      }
      return chain;
    }
    function removeQuietly(dirHandle, name, recursive) {
      if (!dirHandle || !name || typeof dirHandle.removeEntry !== "function") return Promise.resolve();
      return dirHandle.removeEntry(name, recursive ? { recursive: true } : void 0).catch(function() {
      });
    }
    function entryExists(dirHandle, name, kind) {
      var get = kind === "dir" ? dirHandle.getDirectoryHandle(name) : dirHandle.getFileHandle(name);
      return get.then(
        function() {
          return true;
        },
        function(err) {
          return !(err && err.name === "NotFoundError");
        }
      );
    }
    function uniqueEntryName(dirHandle, name, kind) {
      var dot = kind === "dir" ? -1 : name.lastIndexOf(".");
      var stem = dot > 0 ? name.slice(0, dot) : name;
      var ext = dot > 0 ? name.slice(dot) : "";
      function attempt(n2) {
        var candidate = n2 ? stem + " (" + n2 + ")" + ext : name;
        return entryExists(dirHandle, candidate, kind).then(function(taken) {
          if (!taken || n2 >= 999) return candidate;
          return attempt(n2 + 1);
        });
      }
      return attempt(0);
    }
    function writeToDirectory(dirHandle, filename, data, mime, signal) {
      if (signal && signal.aborted) return Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      var parts = splitRelPath(filename);
      return ensureDirPath(dirHandle, parts.dirs).then(function(parent) {
        return uniqueEntryName(parent, parts.file, "file").then(function(name) {
          return parent.getFileHandle(name, { create: true }).then(function(handle) {
            return writeFileHandle(handle, data, mime).then(function() {
              return parts.dirs.concat([name]).join("/");
            });
          });
        });
      });
    }
    function writeToSubdirectory(parentDir, folderName, files, signal) {
      var createdName = null;
      return uniqueEntryName(parentDir, sanitizePathSegment(folderName, "chat"), "dir").then(function(name) {
        createdName = name;
        return parentDir.getDirectoryHandle(name, { create: true });
      }).then(function(sub) {
        var written = [];
        var chain = Promise.resolve();
        files.forEach(function(f3) {
          chain = chain.then(function() {
            if (signal && signal.aborted) {
              return Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            }
            return writeToDirectory(sub, f3.filename, f3.data, f3.mime, signal).then(function(rel) {
              written.push(rel);
            });
          });
        });
        return chain.then(function() {
          return { name: createdName, files: written };
        });
      }).catch(function(err) {
        if (createdName) {
          return removeQuietly(parentDir, createdName, true).then(function() {
            throw err;
          });
        }
        throw err;
      });
    }
    function resolvePack(formatCount, packMode, attachmentCount) {
      if (packMode === "file") return "file";
      if (packMode === "folder") {
        if (attachmentCount === void 0 || attachmentCount === 0) {
          if (formatCount === 1) return "file";
        }
        return "folder";
      }
      return "zip";
    }
    function wantsPathPicker(ev) {
      return !!(ev && ev.shiftKey);
    }
    function loadPack() {
      try {
        var v3 = localStorage.getItem(PACK_STORE);
        if (v3 === "folder" || v3 === "zip") return v3;
      } catch (e3) {
      }
      return "zip";
    }
    function savePack(v3) {
      try {
        localStorage.setItem(PACK_STORE, v3 === "folder" ? "folder" : "zip");
      } catch (e3) {
      }
    }
    function normalizeFormats(formats) {
      var src = Array.isArray(formats) ? formats : [formats || "md"];
      var out = [];
      for (var i3 = 0; i3 < FORMAT_IDS.length; i3++) {
        if (src.indexOf(FORMAT_IDS[i3]) >= 0) out.push(FORMAT_IDS[i3]);
      }
      return out.length ? out : ["md"];
    }
    function loadFormats() {
      try {
        var raw = localStorage.getItem(FORMAT_STORE);
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) return normalizeFormats(arr);
      } catch (e3) {
      }
      return ["md"];
    }
    function saveFormats(arr) {
      try {
        localStorage.setItem(FORMAT_STORE, JSON.stringify(normalizeFormats(arr)));
      } catch (e3) {
      }
    }
    function formatPillLabel(selected) {
      var list = normalizeFormats(selected);
      if (list.length === 1) return FORMAT_LABEL[list[0]] || "MD";
      return (FORMAT_LABEL[list[0]] || "MD") + "+";
    }
    function showSavePicker(suggestedName, ext) {
      var pickerOpts = { suggestedName, types: pickerTypes(ext) };
      try {
        return window.showSaveFilePicker(pickerOpts);
      } catch (err) {
        if (!err || String(err.message || "").indexOf("Invalid type") < 0) throw err;
        return window.showSaveFilePicker({ suggestedName });
      }
    }
    function exportAttachmentCount(opts) {
      if (opts && typeof opts.attachmentCount === "number" && opts.attachmentCount > 0) {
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
      for (var i3 = 0; i3 < raw.length; i3++) {
        var f3 = raw[i3];
        if (!f3 || f3.data == null || !f3.filename) continue;
        out.push({
          ext: "attachment",
          filename: String(f3.filename).replace(/\\/g, "/"),
          data: f3.data,
          mime: f3.mime || "application/octet-stream"
        });
        count++;
      }
      return { files: out, attachmentCount: count };
    }
    var ATTACHMENT_MAX_FILE_BYTES = 25 * 1024 * 1024;
    var ATTACHMENT_MAX_TOTAL_BYTES = 100 * 1024 * 1024;
    function uniqueAttachmentFilename(displayName, seenNames) {
      var base = sanitizePathSegment(displayName, "attachment");
      var candidate = base;
      var n2 = 1;
      while (seenNames[candidate]) {
        var dot = base.lastIndexOf(".");
        if (dot > 0) candidate = base.slice(0, dot) + " (" + n2 + ")" + base.slice(dot);
        else candidate = base + " (" + n2 + ")";
        n2++;
      }
      seenNames[candidate] = 1;
      return candidate;
    }
    function byteLengthOf(data) {
      if (data == null) return 0;
      if (typeof Blob !== "undefined" && data instanceof Blob) return data.size || 0;
      if (data instanceof ArrayBuffer) return data.byteLength;
      if (typeof ArrayBuffer !== "undefined" && ArrayBuffer.isView && ArrayBuffer.isView(data)) return data.byteLength;
      if (typeof data === "string") {
        try {
          return new TextEncoder().encode(data).length;
        } catch (e3) {
          return data.length;
        }
      }
      return 0;
    }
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
      var i3 = 0;
      function next() {
        if (i3 >= list.length) {
          return Promise.resolve({
            files,
            warnings,
            byDisplayName,
            attachments: meta
          });
        }
        if (signal && signal.aborted) {
          return Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        }
        var item = list[i3++] || {};
        var id = String(item.id || item.uuid || "").trim();
        if (id && seenIds[id]) return next();
        if (id) seenIds[id] = 1;
        var displayName = String(item.name || item.file_name || "attachment").trim() || "attachment";
        var aname = uniqueAttachmentFilename(displayName, seenNames);
        var arel = "attachments/" + aname;
        var kind = item.kind || "document";
        var pushMeta = function(status, size) {
          meta.push({
            id: id || null,
            name: displayName,
            mime: item.mime || null,
            size: size || null,
            kind,
            status,
            relPath: status === "bytes" || status === "text" ? arel : null
          });
        };
        if (typeof item.text === "string" && item.text.trim()) {
          var textBytes = byteLengthOf(item.text);
          if (textBytes > maxFile || total + textBytes > maxTotal) {
            warnings.push("attachment-bytes-unavailable:" + aname);
            pushMeta("name-only", null);
            return next();
          }
          total += textBytes;
          files.push({
            filename: arel,
            data: item.text,
            mime: item.mime || "text/plain;charset=utf-8"
          });
          byDisplayName[displayName] = arel;
          pushMeta("text", textBytes);
          return next();
        }
        var fetchFn = typeof fetchBytes === "function" ? fetchBytes : null;
        if (!fetchFn) {
          warnings.push("file-bytes-unavailable:" + aname);
          pushMeta("name-only", null);
          return next();
        }
        return Promise.resolve().then(function() {
          return fetchFn(item);
        }).then(function(bin) {
          if (!bin || bin.data == null) {
            warnings.push("file-bytes-unavailable:" + aname);
            pushMeta("name-only", null);
            return next();
          }
          var size = byteLengthOf(bin.data);
          if (size > maxFile || total + size > maxTotal) {
            warnings.push("file-bytes-unavailable:" + aname);
            pushMeta("name-only", size);
            return next();
          }
          total += size;
          files.push({
            filename: arel,
            data: bin.data,
            mime: bin.mime || item.mime || "application/octet-stream"
          });
          byDisplayName[displayName] = arel;
          pushMeta("bytes", size);
          return next();
        }).catch(function(err) {
          if (err && err.name === "AbortError") throw err;
          warnings.push("file-bytes-unavailable:" + aname);
          pushMeta("name-only", null);
          return next();
        });
      }
      return next();
    }
    function openPathPicker(formats, suggestedBase, packMode, attachmentCount) {
      var list = normalizeFormats(formats);
      var hasSave = typeof window.showSaveFilePicker === "function";
      var hasDir = typeof window.showDirectoryPicker === "function";
      if (!hasSave && !hasDir) return Promise.resolve(null);
      var attachN = attachmentCount || 0;
      if (packMode === "folder") {
        if (!hasDir) return Promise.resolve(null);
        return window.showDirectoryPicker({ mode: "readwrite" }).then(function(dir) {
          return { kind: "dir", dir };
        });
      }
      var mode = resolvePack(list.length, packMode, attachN);
      if (mode === "folder") {
        if (!hasDir) return Promise.resolve(null);
        return window.showDirectoryPicker({ mode: "readwrite" }).then(function(dir) {
          return { kind: "dir", dir };
        });
      }
      var ext = mode === "zip" ? "zip" : list[0];
      if (!hasSave) {
        if (!hasDir) return Promise.resolve(null);
        return window.showDirectoryPicker({ mode: "readwrite" }).then(function(dir) {
          return { kind: "dir", dir, asZip: mode === "zip" };
        });
      }
      return showSavePicker(suggestedBase + "." + ext, ext).then(function(handle) {
        var handles = {};
        handles[ext] = handle;
        return { kind: "files", handles };
      });
    }
    function resolveSchemaForFormat(ext, opts) {
      var override = opts && opts.schema ? String(opts.schema) : "";
      var exportSchemas = opts && opts.exportSchemas;
      if (global.ChatExport && typeof global.ChatExport.effectiveSchemaForFormat === "function") {
        return global.ChatExport.effectiveSchemaForFormat(exportSchemas, ext, override || null);
      }
      return override || "chat-export/1";
    }
    function renderExportFormat(ext, metaMd, metaYaml, messages, schemaId) {
      var meta = ext === "md" ? metaMd : metaYaml;
      if (global.ChatExport && typeof global.ChatExport.renderWithSchema === "function") {
        return Promise.resolve(global.ChatExport.renderWithSchema(schemaId, ext, meta, messages));
      }
      if (ext === "md") return Promise.resolve(buildMarkdown(metaMd, messages));
      if (ext === "yaml") return Promise.resolve(yamlDump(metaYaml, messages));
      if (ext === "json") return Promise.resolve(buildJson(metaYaml, messages));
      if (ext === "html") return Promise.resolve(buildHtml(metaYaml, messages));
      if (ext === "pdf") return buildPdf(metaYaml, messages);
      return Promise.resolve(null);
    }
    function buildExportFiles(base, metaMd, metaYaml, messages, formats, opts) {
      var list = normalizeFormats(formats);
      var jobs = list.map(function(ext) {
        var schemaId = resolveSchemaForFormat(ext, opts || {});
        return renderExportFormat(ext, metaMd, metaYaml, messages, schemaId).then(function(data) {
          if (data == null) return null;
          return {
            ext,
            filename: base + "." + ext,
            data,
            mime: BLOB_MIME[ext],
            schema: schemaId
          };
        });
      });
      return Promise.all(jobs).then(function(files) {
        return files.filter(Boolean);
      });
    }
    function buildExportBundle(opts) {
      var platform = opts.platform;
      var title = opts.title || document.title || "chat";
      var formats = normalizeFormats(opts.formats);
      var messages = opts.messages || [];
      var url = opts.url || location.href;
      var now = /* @__PURE__ */ new Date();
      var metaMd = {
        platform,
        url,
        title,
        exported: now.toISOString(),
        chat_id: opts.chatId || "",
        model: opts.model || "",
        user_name: opts.userName || "",
        user_handle: opts.userHandle || "",
        user_email: opts.userEmail || ""
      };
      var metaYaml = {
        platform,
        url,
        title,
        exported_at: now.toISOString(),
        chat_id: opts.chatId || "",
        model: opts.model || "",
        user_name: opts.userName || "",
        user_handle: opts.userHandle || "",
        user_email: opts.userEmail || "",
        context: opts.context && typeof opts.context === "object" ? opts.context : null
      };
      var base = platform + "-" + slugTitle(title) + fileKeyPart(opts.fileKey) + "-" + dateStamp(now);
      return buildExportFiles(base, metaMd, metaYaml, messages, formats, opts).then(function(files) {
        var merged = mergeExportSidecarFiles(files, opts);
        return { base, files: merged.files, attachmentCount: merged.attachmentCount };
      });
    }
    function exportConversation(opts) {
      var formats = normalizeFormats(opts.formats);
      var skipped = countUnavailableWarnings(opts);
      setExportWarning(
        [exportWarningText(opts), exportNoteText(opts)].filter(Boolean).join("; ")
      );
      var controller = opts && opts.signal ? null : typeof AbortController === "function" ? new AbortController() : null;
      var signal = opts && opts.signal || controller && controller.signal || null;
      if (controller) activeExportAbort = controller;
      var savingTimer = null;
      var showSaving = function() {
        if (!controller) return;
        savingTimer = setTimeout(function() {
          showToast(toastText("toast.saving"), {
            sticky: true,
            onCancel: function() {
              abortActiveExport();
            }
          });
        }, 300);
      };
      showSaving();
      var finish = function(res) {
        if (savingTimer) clearTimeout(savingTimer);
        if (activeExportAbort === controller) activeExportAbort = null;
        if (res && res.ok && skipped > 0) res.skipped = skipped;
        return res;
      };
      return buildExportBundle(opts).then(function(bundle) {
        if (signal && signal.aborted) {
          throw Object.assign(new Error("aborted"), { name: "AbortError" });
        }
        var attachN = bundle.attachmentCount || exportAttachmentCount(opts);
        var pack = resolvePack(formats.length, opts.pack, attachN);
        var base = bundle.base;
        var files = bundle.files;
        if (!files.length) {
          notifyExportOutcome({ ok: false });
          return { ok: false, reason: "empty" };
        }
        if (opts.picked) return writePicked(opts.picked, pack, base, files, signal);
        return saveDefault(pack, base, files, !!opts.rebind, signal);
      }).then(finish, function(err) {
        if (savingTimer) clearTimeout(savingTimer);
        if (activeExportAbort === controller) activeExportAbort = null;
        if (err && err.name === "AbortError") {
          showToast(toastText("toast.cancelled"), { duration: 2500 });
          return { ok: false, reason: "aborted" };
        }
        throw err;
      });
    }
    function writePicked(picked, pack, base, files, signal) {
      var wantZip = pack === "zip" || picked.asZip || picked.handles && picked.handles.zip;
      var pickedName = wantZip ? base + ".zip" : files.length === 1 ? files[0].filename : base;
      var folderLabel = picked.dir && picked.dir.name ? String(picked.dir.name) : null;
      var done = function(extra) {
        var res = Object.assign(
          { ok: true, via: "picker", name: pickedName, folder: folderLabel },
          extra || {}
        );
        notifyExportOutcome(res, { files });
        return res;
      };
      var fallbackOnError = function(err) {
        if (err && err.name === "AbortError") throw err;
        console.warn(
          "[chat-export] picker write failed, falling back to Downloads:",
          err && err.name || "Error",
          err && err.message || err
        );
        return saveDefault(pack, base, files, false);
      };
      if (picked.kind === "dir" && picked.dir) {
        if (wantZip && pack !== "folder") {
          return writeToDirectory(picked.dir, base + ".zip", zipStore(files), BLOB_MIME.zip, signal).then(function(rel) {
            return done({ name: rel || pickedName, files: [rel || pickedName] });
          }).catch(fallbackOnError);
        }
        if (pack === "folder") {
          return writeToSubdirectory(picked.dir, base, files, signal).then(function(info) {
            return done({
              name: info && info.name || base,
              folder: folderLabel,
              files: info && info.files || []
            });
          }).catch(fallbackOnError);
        }
        var writtenFlat = [];
        var dirChain = Promise.resolve();
        files.forEach(function(f3) {
          dirChain = dirChain.then(function() {
            if (signal && signal.aborted) {
              return Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            }
            return writeToDirectory(picked.dir, f3.filename, f3.data, f3.mime, signal).then(function(rel) {
              writtenFlat.push(rel);
            });
          });
        });
        return dirChain.then(function() {
          return done({ name: writtenFlat[0] || pickedName, files: writtenFlat });
        }).catch(fallbackOnError);
      }
      if (picked.kind === "files" && picked.handles) {
        if (picked.handles.zip) {
          return writeFileHandle(picked.handles.zip, zipStore(files), BLOB_MIME.zip).then(function() {
            return done({ name: pickedName });
          }).catch(fallbackOnError);
        }
        var fileChain = Promise.resolve();
        files.forEach(function(f3) {
          var handle = picked.handles[f3.ext];
          if (!handle) return;
          fileChain = fileChain.then(function() {
            if (signal && signal.aborted) {
              return Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            }
            return writeFileHandle(handle, f3.data, f3.mime);
          });
        });
        return fileChain.then(function() {
          return done({});
        }).catch(fallbackOnError);
      }
      return saveDefault(pack, base, files, false);
    }
    var NOT_FOLDER_REASONS = { "too-large": true, error: true, permission: true, "no-folder": true };
    function saveDefault(pack, base, files, rebind, signal) {
      if (signal && signal.aborted) {
        return Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      }
      var job;
      if (pack === "zip") {
        job = { pack: "zip", subdir: null, files: [{ name: base + ".zip", mime: BLOB_MIME.zip, data: zipStore(files) }] };
      } else if (pack === "folder") {
        job = { pack: "folder", subdir: base, files: files.map(function(f3) {
          return { name: f3.filename, mime: f3.mime, data: f3.data };
        }) };
      } else {
        job = { pack: "single", subdir: null, files: [{ name: files[0].filename, mime: files[0].mime, data: files[0].data }] };
      }
      job.rebind = rebind;
      return saveViaExtension(job).then(function(res) {
        if (signal && signal.aborted) {
          throw Object.assign(new Error("aborted"), { name: "AbortError" });
        }
        if (res && res.pending) return res;
        if (res && res.ok) {
          notifyExportOutcome(res, job);
          return res;
        }
        var reason = res && res.reason;
        if (reason === "error") {
          console.warn(
            "[chat-export] folder save fell back to Downloads:",
            reason + (res.error ? " " + res.error : "")
          );
        }
        var prefix = FALLBACK_DIR + (job.subdir ? job.subdir + "/" : "");
        var queueFull = reason === "too-large-to-queue";
        if (queueFull) showToast(toastText("toast.queueFull"));
        var notFolder = !queueFull && NOT_FOLDER_REASONS[reason] === true;
        var downloads = job.files.map(function(f3, i3) {
          return new Promise(function(resolve) {
            setTimeout(function() {
              if (signal && signal.aborted) {
                resolve({ ok: false, reason: "aborted" });
                return;
              }
              downloadBlob(prefix + f3.name, f3.data, f3.mime, {
                toast: !queueFull && i3 === 0,
                toastKey: notFolder ? "toast.downloadedNotFolder" : "toast.downloaded"
              }).then(resolve, function() {
                resolve({ ok: true, via: "downloads" });
              });
            }, i3 * 250);
          });
        });
        return Promise.all(downloads).then(function(parts) {
          var first = parts && parts[0];
          return {
            ok: true,
            via: "downloads",
            reason: res && res.reason,
            downloadId: first && first.downloadId,
            name: job.files[0] && job.files[0].name
          };
        });
      });
    }
    function sleep2(ms) {
      return new Promise(function(resolve) {
        setTimeout(resolve, ms);
      });
    }
    function findOverflowScroller(fromEl) {
      var n2 = fromEl;
      while (n2 && n2 !== document.body) {
        var s3 = window.getComputedStyle(n2);
        var oy = s3.overflowY;
        if ((oy === "auto" || oy === "scroll" || oy === "overlay") && n2.clientHeight > 100 && n2.scrollHeight > n2.clientHeight + 8) {
          return n2;
        }
        n2 = n2.parentElement;
      }
      var sel = document.querySelectorAll('.thread-scroll-container, [class*="overflow-y-auto"]');
      var best = null;
      var bestH = 0;
      for (var i3 = 0; i3 < sel.length; i3++) {
        var el = sel[i3];
        if (el.clientHeight <= 100) continue;
        var cs = window.getComputedStyle(el);
        var ov = cs.overflowY;
        if (ov !== "auto" && ov !== "scroll" && ov !== "overlay") continue;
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
      if (!btn || !btn.tagName || btn.tagName.toLowerCase() !== "button") return false;
      if (scroller && !scroller.contains(btn)) return false;
      if (btn.closest('form, [data-composer-footer-responsive], [class*="ComposerLayout"], [data-chat-export-bar], [data-chat-export-menu]')) {
        return false;
      }
      var blob = ((btn.getAttribute("aria-label") || "") + " " + (btn.textContent || "")).replace(/\s+/g, " ").trim();
      if (!/показать ещё|show more|see more|read more|show full/i.test(blob)) return false;
      var cs = window.getComputedStyle(btn);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      var op = parseFloat(cs.opacity);
      if (!isNaN(op) && op < 0.2) return false;
      var r3 = btn.getBoundingClientRect();
      if (r3.width < 4 || r3.height < 4) return false;
      return true;
    }
    function expandShowMore(root) {
      if (!root) return 0;
      var btns = root.querySelectorAll("button");
      var n2 = 0;
      for (var i3 = 0; i3 < btns.length; i3++) {
        if (!isShowMoreButton(btns[i3], root)) continue;
        try {
          btns[i3].click();
          n2++;
        } catch (e3) {
        }
      }
      return n2;
    }
    function defaultTurnNodes(root) {
      if (!root) return [];
      var list = root.querySelectorAll(
        '[id^="response-"], [data-testid^="conversation-turn-"], [data-message-author-role], [class*="bg-user-message"], [class*="MarkdownRoot"], [data-markdown-text-style]'
      );
      return Array.prototype.slice.call(list);
    }
    function defaultKeyOf(el, i3) {
      var id = el.id && String(el.id) || el.getAttribute("data-message-id") || el.getAttribute("data-testid") || el.getAttribute("data-turn-id") || "";
      if (id) return id;
      var t3 = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 96);
      return t3 || "n" + i3;
    }
    function looksVirtualized(scroller) {
      if (!scroller) return false;
      return !!scroller.querySelector(
        "[data-virtualized-turn-content], [data-index], [data-item-index], [data-virtuoso-scroller]"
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
      var nodesOf = opts.nodes || function() {
        return defaultTurnNodes(scroller);
      };
      var keyOf = opts.keyOf || defaultKeyOf;
      var capture = opts.capture;
      var items = {};
      var savedTop = scroller.scrollTop;
      function ingest() {
        var nodes = nodesOf() || [];
        var added = 0;
        for (var i3 = 0; i3 < nodes.length; i3++) {
          var el = nodes[i3];
          if (!el) continue;
          var k3 = keyOf(el, i3);
          if (!k3) continue;
          var y3 = yInScroller(scroller, el);
          var payload = capture ? capture(el) : { text: (el.innerText || el.textContent || "").trim() };
          var prev = items[k3];
          if (!prev) {
            items[k3] = { y: y3, payload };
            added++;
          } else {
            if (y3 >= 0 && (prev.y === void 0 || y3 < prev.y)) prev.y = y3;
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
          scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
        } catch (e3) {
        }
      }
      function itemCount() {
        var n2 = 0;
        for (var k3 in items) {
          if (Object.prototype.hasOwnProperty.call(items, k3)) n2++;
        }
        return n2;
      }
      function stepUp(i3, stable) {
        if (i3 >= maxSteps) return Promise.resolve();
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
        return sleep2(delay).then(function() {
          var added = ingest();
          var grew = scroller.scrollHeight > hBefore + 8 || itemCount() > countBefore;
          var stillTop = scroller.scrollTop <= 2;
          if (stillTop && !added && !grew) {
            stable += 1;
            if (stable >= 3) return;
          } else {
            stable = 0;
          }
          return stepUp(i3 + 1, stable);
        });
      }
      function stepDown(i3, stable) {
        if (i3 >= maxSteps) return Promise.resolve();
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
        return sleep2(downDelay).then(function() {
          var added = ingest();
          var grew = scroller.scrollHeight > hBefore + 8 || itemCount() > countBefore;
          var stillBot = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
          if (stillBot && !added && !grew) {
            stable += 1;
            if (stable >= 2) return;
          } else {
            stable = 0;
          }
          return stepDown(i3 + 1, stable);
        });
      }
      ingest();
      var needDown = looksVirtualized(scroller);
      return stepUp(0, 0).then(function() {
        expandShowMore(scroller);
        ingest();
        needDown = looksVirtualized(scroller) || scroller.scrollHeight > scroller.clientHeight + 80 || (nodesOf() || []).length + 1 < itemCount();
        if (!needDown) return;
        return stepDown(0, 0);
      }).then(function() {
        expandShowMore(scroller);
        return sleep2(220);
      }).then(function() {
        ingest();
        try {
          scroller.scrollTop = savedTop;
          fireScroll();
        } catch (e3) {
        }
        var order = [];
        for (var k3 in items) {
          if (Object.prototype.hasOwnProperty.call(items, k3)) order.push(k3);
        }
        order.sort(function(a3, b3) {
          return (items[a3].y || 0) - (items[b3].y || 0);
        });
        return { scroller, items, order };
      });
    }
    function nativeButtonClass(fromEl) {
      if (!fromEl) return "";
      return String(fromEl.className || "").trim();
    }
    function luminanceFromCssColor(css) {
      if (!css || typeof css !== "string") return null;
      var m3 = css.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
      if (!m3) {
        m3 = css.match(/rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)/i);
      }
      if (!m3) return null;
      var r3 = Number(m3[1]) / 255;
      var g3 = Number(m3[2]) / 255;
      var b3 = Number(m3[3]) / 255;
      function lin(c3) {
        return c3 <= 0.03928 ? c3 / 12.92 : Math.pow((c3 + 0.055) / 1.055, 2.4);
      }
      return 0.2126 * lin(r3) + 0.7152 * lin(g3) + 0.0722 * lin(b3);
    }
    function prefersDarkScheme() {
      try {
        return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      } catch (e3) {
        return false;
      }
    }
    function schemeFromWord(v3) {
      var s3 = String(v3 || "").toLowerCase();
      if (/\bdark\b/.test(s3)) return "dark";
      if (/\blight\b/.test(s3)) return "light";
      return null;
    }
    function hasExactClassToken(el, token) {
      if (!el || !token) return false;
      if (el.classList && el.classList.contains(token)) return true;
      var parts = String(el.className || "").split(/\s+/);
      for (var i3 = 0; i3 < parts.length; i3++) {
        if (parts[i3] === token) return true;
      }
      return false;
    }
    function schemeFromClassTokens(el) {
      if (hasExactClassToken(el, "dark")) return "dark";
      if (hasExactClassToken(el, "light")) return "light";
      return null;
    }
    function hostMarkerScheme() {
      var nodes = [document.documentElement, document.body];
      for (var i3 = 0; i3 < nodes.length; i3++) {
        var el = nodes[i3];
        if (!el) continue;
        var classScheme = schemeFromClassTokens(el);
        if (classScheme) return classScheme;
        var attr = schemeFromWord(el.getAttribute("data-theme")) || schemeFromWord(el.getAttribute("color-scheme"));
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
      var cls = String(html && html.className || "");
      var mode;
      if (platform === "chatgpt") {
        var dataTheme = html && html.getAttribute("data-theme") || "";
        if (dataTheme === "dark" || /\bdark\b/.test(cls)) return "dark";
        if (dataTheme === "light" || /\blight\b/.test(cls)) return "light";
        try {
          var chatCs = getComputedStyle(html).colorScheme || "";
          if (/\bdark\b/i.test(chatCs)) return "dark";
          if (/\blight\b/i.test(chatCs)) return "light";
        } catch (eChat) {
        }
        return prefersDarkScheme() ? "dark" : "light";
      }
      if (platform === "grok") {
        var grokClassScheme = schemeFromClassTokens(html);
        if (grokClassScheme) return grokClassScheme;
        try {
          var cs = getComputedStyle(html).colorScheme || "";
          if (/\bdark\b/i.test(cs)) return "dark";
          if (/\blight\b/i.test(cs)) return "light";
        } catch (e22) {
        }
        return prefersDarkScheme() ? "dark" : "light";
      }
      if (platform === "grok-x") {
        try {
          var bg = body && (body.style.backgroundColor || getComputedStyle(body).backgroundColor) || "";
          var lum = luminanceFromCssColor(bg);
          if (lum != null) return lum < 0.45 ? "dark" : "light";
        } catch (e3) {
        }
        if (html && html.style && /background/i.test(html.getAttribute("style") || "")) {
          var hl = luminanceFromCssColor(getComputedStyle(html).backgroundColor);
          if (hl != null) return hl < 0.45 ? "dark" : "light";
        }
        return prefersDarkScheme() ? "dark" : "light";
      }
      if (platform === "copilot") {
        mode = html && html.getAttribute("data-color-mode") || "";
        if (mode === "dark") return "dark";
        if (mode === "light") return "light";
        if (mode === "auto") {
          return prefersDarkScheme() ? "dark" : "light";
        }
        if (/\bdark\b/.test(cls)) return "dark";
        if (/\blight\b/.test(cls)) return "light";
        return prefersDarkScheme() ? "dark" : "light";
      }
      if (platform === "claude") {
        mode = html && html.getAttribute("data-mode") || "";
        if (mode === "dark") return "dark";
        if (mode === "light") return "light";
        return prefersDarkScheme() ? "dark" : "light";
      }
      return hostMarkerScheme() || (prefersDarkScheme() ? "dark" : "light");
    }
    function watchHostScheme(platform, onChange) {
      var last = detectHostScheme(platform);
      if (typeof onChange === "function") onChange(last);
      function emit2() {
        var next = detectHostScheme(platform);
        if (next === last) return;
        last = next;
        if (typeof onChange === "function") onChange(next);
      }
      var mo = new MutationObserver(emit2);
      try {
        mo.observe(document.documentElement, {
          attributes: true,
          attributeFilter: [
            "class",
            "style",
            "data-theme",
            "color-scheme",
            "data-color-mode",
            "data-mode",
            "data-light-theme",
            "data-dark-theme"
          ]
        });
        if (document.body) {
          mo.observe(document.body, {
            attributes: true,
            attributeFilter: ["class", "style", "data-theme", "color-scheme"]
          });
        }
      } catch (e4) {
      }
      var mq = null;
      function onMq() {
        emit2();
      }
      try {
        mq = window.matchMedia("(prefers-color-scheme: dark)");
        if (mq.addEventListener) mq.addEventListener("change", onMq);
        else if (mq.addListener) mq.addListener(onMq);
      } catch (e5) {
        mq = null;
      }
      return function stop() {
        try {
          mo.disconnect();
        } catch (e6) {
        }
        if (!mq) return;
        try {
          if (mq.removeEventListener) mq.removeEventListener("change", onMq);
          else if (mq.removeListener) mq.removeListener(onMq);
        } catch (e7) {
        }
      };
    }
    function chevronSvg() {
      return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="chat-export-chevron" width="16" height="16" aria-hidden="true"><polyline points="4,6 8,10 12,6"></polyline></svg>';
    }
    function downloadSvg() {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20" aria-hidden="true"><path d="M12 4v12"></path><polyline points="7,11 12,16 17,11"></polyline><path d="M5 20h14"></path></svg>';
    }
    function firstChildClass(el, tagName) {
      if (!el) return "";
      var kids = el.children;
      for (var i3 = 0; i3 < kids.length; i3++) {
        if (!tagName || kids[i3].tagName === tagName) {
          return String(kids[i3].className || "").trim();
        }
      }
      return "";
    }
    function observe(callback) {
      var scheduled = false;
      function run() {
        scheduled = false;
        if (contentTornDown || !runtimeAlive2()) {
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
      EXT_VERSION,
      BOOT_GEN,
      BAR_ATTR,
      teardownContentUi,
      FORMAT_IDS,
      FORMAT_LABEL,
      absUrl,
      isSkippableHref,
      isNoiseUrl,
      collectLinks,
      collectSourcesFromFiber,
      collectFaviconSources,
      scrapeSourcesPill,
      findSourcesTrigger,
      dedupeSources,
      htmlToMarkdown,
      buildMarkdown,
      modelFenceTag,
      buildJson,
      buildHtml,
      buildPdf,
      yamlDump,
      buildExportBundle,
      exportConversation,
      exportWarningText,
      downloadBlob,
      showToast,
      dismissToast,
      setToastTranslator,
      toastText,
      notifyExportOutcome,
      abortActiveExport,
      splitRelPath,
      sanitizePathSegment,
      writeToDirectory,
      writeToSubdirectory,
      collectAttachmentSidecars,
      zipStore,
      downloadSvg,
      chevronSvg,
      nativeButtonClass,
      detectHostScheme,
      watchHostScheme,
      runtimeAlive: runtimeAlive2,
      firstChildClass,
      loadFormats,
      saveFormats,
      normalizeFormats,
      formatPillLabel,
      loadPack,
      savePack,
      saveViaExtension,
      openPathPicker,
      wantsPathPicker,
      resolvePack,
      observe,
      findOverflowScroller,
      hydrateTranscript,
      slugTitle,
      dateStamp,
      injectBar: null,
      definePlatform: null,
      platforms: {},
      dispatchRpc: null,
      RPC_TYPE: "chat-export-rpc",
      isPlatformEnabled: null,
      onPlatformSettings: null
    };
  })(typeof window !== "undefined" ? window : globalThis);

  // node_modules/preact/dist/preact.mjs
  var n;
  var t;
  var r;
  var u;
  var i;
  var f;
  var o;
  var e;
  var l;
  var c;
  var a;
  var s;
  var h = /* @__PURE__ */ Symbol.for("pv");
  var p = {};
  var y = [];
  var v = /^m(i|n|o|s|text|space)$/;
  var w = Array.isArray;
  var d = y.slice;
  var _ = Object.assign;
  function g(n2) {
    n2 && n2.parentNode && n2.remove();
  }
  function k(n2, t3, r3) {
    var u3, i3, f3, o3 = {}, e3 = arguments.length;
    for (f3 in t3) "key" == f3 ? u3 = t3[f3] : "ref" == f3 && "function" != typeof n2 ? i3 = t3[f3] : o3[f3] = t3[f3];
    return e3 > 2 && (o3.children = e3 > 3 ? d.call(arguments, 2) : r3), m(n2, o3, u3, i3, null);
  }
  function m(r3, u3, i3, f3, o3) {
    var e3 = { type: r3, props: u3, key: i3, ref: f3, __k: null, __: null, __b: 0, __e: null, __c: null, constructor: h, __v: o3 || ++t, __i: -1, __u: 0 };
    return !o3 && n.vnode && n.vnode(e3), e3;
  }
  function $(n2) {
    return n2.children;
  }
  function x(n2, t3) {
    this.props = n2, this.context = t3, this.__g = 0;
  }
  function S(n2, t3) {
    if (null == t3) return n2.__ && S(n2.__, n2.__i + 1);
    for (var r3; t3 < n2.__k.length; t3++) if ((r3 = n2.__k[t3]) && r3.__e) return r3.__e;
    return "function" != typeof n2.type || n2.props.__P ? null : S(n2);
  }
  function C(t3) {
    var r3, u3 = t3.__v, i3 = u3.__e, f3 = [], o3 = [], e3 = t3.__P;
    e3 && ((r3 = _({ constructor: h }, u3)).__v = u3.__v + 1, n.vnode && n.vnode(r3), z(e3, r3, u3, t3.__n, e3.namespaceURI, 32 & u3.__u ? [i3] : null, f3, i3 || S(u3), 32 & u3.__u, o3), r3.__v = u3.__v, r3.__.__k[r3.__i] = r3, E(f3, r3, o3), u3.__ = u3.__e = null, r3.__e != i3 && j(r3));
  }
  function j(n2) {
    if ((n2 = n2.__) && n2.__c && !n2.props.__P) return n2.__e = null, n2.__k.some(function(t3) {
      return t3 && (n2.__e = t3.__e);
    }), j(n2);
  }
  function L(t3) {
    (8 & t3.__g || (t3.__g |= 8, u.push(t3), f++)) && i == n.debounceRendering || ((i = n.debounceRendering) || queueMicrotask)(H);
  }
  function H() {
    try {
      for (var n2, t3 = 1; u.length; ) u.length > t3 && u.sort(o), n2 = u.shift(), t3 = u.length, 8 & n2.__g && C(n2);
    } finally {
      (f = u.length) && (i || queueMicrotask)(H);
    }
  }
  function I(n2, t3, r3, u3, i3, f3, o3, e3, l3, c3, a3) {
    var s3, h3, v3, w4, d3, _3, g3 = u3.__k || y, k3 = t3.length;
    for (l3 = q(r3, t3, g3, l3, k3), s3 = 0; s3 < k3; s3++) null != (v3 = r3.__k[s3]) && (h3 = ~v3.__i && g3[v3.__i] || p, v3.__i = s3, _3 = z(n2, v3, h3, i3, f3, o3, e3, l3, c3, a3), w4 = v3.__e, (h3.ref != v3.ref || 8 & h3.__u) && (h3.ref && G(h3.ref, null, v3, h3), v3.ref && a3.push(v3.ref, v3.__c || w4, v3)), d3 = d3 || w4, 4 & v3.__u ? (l3 = A(v3, l3, n2, !h3.__v), h3.__e && (h3.__e = null)) : "function" == typeof v3.type && void 0 !== _3 ? l3 = _3 : w4 && (l3 = w4.nextSibling), v3.__u &= -21);
    return r3.__e = d3, l3;
  }
  function q(n2, t3, r3, u3, i3) {
    var f3, o3, e3, l3, c3, a3, s3, p3, y3, v3 = r3.length, d3 = v3, _3 = 0, g3 = 0, k3 = n2.__k = Array(i3);
    for (f3 = 0; f3 < i3; f3++) null != (o3 = t3[f3]) && "boolean" != typeof o3 && "function" != typeof o3 ? ("object" != typeof o3 || o3.constructor === String ? o3 = k3[f3] = m(null, o3) : w(o3) ? o3 = k3[f3] = m($, { children: o3 }) : o3.constructor === h && o3.__b ? o3 = k3[f3] = m(o3.type, o3.props, o3.key, o3.ref, o3.__v) : k3[f3] = o3, l3 = f3 + _3, o3.__ = n2, o3.__b = n2.__b + 1, e3 = null, ~(c3 = o3.__i = P(o3, r3, l3, d3)) && (d3--, (e3 = r3[c3]) && (e3.__u |= 2)), e3 && e3.__v ? (o3.__u |= 16, c3 == l3 - 1 ? _3-- : c3 == l3 + 1 ? _3++ : c3 != l3 && (c3 > l3 ? _3-- : _3++, g3 = 1)) : (~c3 || (i3 > v3 ? _3-- : i3 < v3 && _3++), "function" != typeof o3.type && (o3.__u |= 4))) : k3[f3] = null;
    if (g3) {
      for (a3 = [], s3 = [], f3 = 0; f3 < i3; f3++) if ((o3 = k3[f3]) && 16 & o3.__u) {
        for (_3 = 0, p3 = a3.length; _3 < p3; ) a3[y3 = _3 + p3 >> 1] < o3.__i ? _3 = y3 + 1 : p3 = y3;
        a3[_3] = o3.__i, s3[f3] = _3 + 1;
      }
      for (_3 = a3.length; f3--; ) s3[f3] && (s3[f3] == _3 ? _3-- : k3[f3].__u |= 4);
    }
    if (d3) for (f3 = 0; f3 < v3; f3++) !(e3 = r3[f3]) || 2 & e3.__u || (e3.__e == u3 && (u3 = S(e3)), J(e3, e3));
    return u3;
  }
  function A(n2, t3, r3, u3) {
    var i3, f3, o3, e3;
    if ("function" == typeof n2.type) {
      if (n2.props.__P) return t3;
      if (i3 = n2.__k) for (f3 = 0; f3 < i3.length; f3++) i3[f3] && (i3[f3].__ = n2, t3 = A(i3[f3], t3, r3, false));
      return t3;
    }
    for (t3 && !t3.parentNode && (t3 = S(n2)) && !t3.parentNode && (t3 = null), o3 = n2.__e, e3 = t3; e3 && 8 == e3.nodeType; ) e3 = e3.nextSibling;
    for (o3 != e3 && (!u3 && r3.moveBefore && o3.parentNode ? r3.moveBefore(o3, t3) : r3.insertBefore(o3, t3 || null)), t3 = o3; (t3 = t3 && t3.nextSibling) && 8 == t3.nodeType && !t3.data.startsWith("$s"); ) ;
    return t3;
  }
  function O(n2, t3) {
    return t3 = t3 || [], null != n2 && "boolean" != typeof n2 && (w(n2) ? n2.some(function(n3) {
      O(n3, t3);
    }) : t3.push(n2)), t3;
  }
  function P(n2, t3, r3, u3) {
    var i3, f3 = n2.key, o3 = n2.type, e3 = t3[r3], l3 = e3 && !(2 & e3.__u);
    if (null === e3 && null == f3 || l3 && f3 == e3.key && o3 == e3.type) return r3;
    if (u3 > (l3 ? 1 : 0)) {
      for (i3 = r3 - 1; i3 >= 0; i3--) if ((e3 = t3[i3]) && !(2 & e3.__u) && f3 == e3.key && o3 == e3.type) return i3;
      for (i3 = r3 + 1; i3 < t3.length; i3++) if ((e3 = t3[i3]) && !(2 & e3.__u) && f3 == e3.key && o3 == e3.type) return i3;
    }
    return -1;
  }
  function T(n2, t3, r3) {
    null == r3 && (r3 = ""), "-" == t3[0] ? n2.setProperty(t3, r3) : n2[t3] = r3;
  }
  function N(n2, t3, r3, u3, i3) {
    var f3, o3;
    if ("style" == t3) if ("string" == typeof r3) n2.style.cssText = r3;
    else {
      if ("string" == typeof u3 && (n2.style.cssText = u3 = ""), u3) for (t3 in u3) r3 && t3 in r3 || T(n2.style, t3);
      if (r3) for (t3 in r3) u3 && r3[t3] == u3[t3] || T(n2.style, t3, r3[t3]);
    }
    else if ("o" == t3[0] && "n" == t3[1]) "function" != typeof r3 && (r3 = null), "function" != typeof u3 && (u3 = null), (n2.__e || (n2.__e = {}))[t3] = r3, r3 && u3 || (o3 = a[t3] || (a[t3] = V(t3)), (n2.__a || (n2.__a = {}))[t3] = c, f3 = t3 != (t3 = t3.replace(l, "$1")), (t3 = t3.slice(2))[0] < "a" && (t3 = t3.toLowerCase()), r3 ? n2.addEventListener(t3, o3, f3) : n2.removeEventListener(t3, o3, f3));
    else {
      if ("http://www.w3.org/2000/svg" == i3) t3 = t3.replace(/xlink(H|:h)/, "h").replace(/sName$/, "s");
      else if ("width" != t3 && "height" != t3 && "href" != t3 && "list" != t3 && "form" != t3 && "tabIndex" != t3 && "download" != t3 && "rowSpan" != t3 && "colSpan" != t3 && "role" != t3 && "popover" != t3 && t3 in n2) try {
        return void (n2[t3] = null == r3 ? "" : r3);
      } catch (n3) {
      }
      if ("function" == typeof r3) return;
      null == r3 || false === r3 && "-" != t3[4] ? n2.removeAttribute(t3) : n2.setAttribute(t3, "popover" == t3 && 1 == r3 ? "" : r3);
    }
  }
  function V(t3) {
    return function(r3) {
      var u3 = this.__e;
      if (u3) {
        if (u3 = u3[t3], null == r3[e]) r3[e] = c++;
        else if (r3[e] < this.__a[t3]) return;
        return u3(n.event ? n.event(r3) : r3);
      }
    };
  }
  function z(t3, r3, u3, i3, f3, o3, e3, l3, c3, a3) {
    var s3, p3, v3, d3, k3, b3, m3, M2, C3, j3, L2, H3, q3, A3, O2, P4, T3, N2, V2 = r3.type;
    if (r3.constructor !== h) return null;
    128 & u3.__u && (c3 = 32 & u3.__u, s3 = u3.__c.__z) && (r3.__u |= c3, p3 = o3 = [], 8 == s3.nodeType ? l3 = B(s3, o3) : o3.push(s3), l3 = o3[0] || l3), (s3 = n.__b) && s3(r3);
    n: if ("function" == typeof V2) {
      v3 = e3.length;
      try {
        if (M2 = r3.props, C3 = (s3 = V2.prototype) && s3.render, j3 = (s3 = V2.contextType) && i3[s3.__c], L2 = s3 ? j3 ? j3.props.value : s3.__ : i3, (d3 = u3.__c) ? (r3.__c = d3, 2 & d3.__g && (d3.__g |= 1)) : (C3 ? r3.__c = d3 = new V2(M2, L2) : (r3.__c = d3 = new x(M2, L2), d3.constructor = V2, d3.render = K), j3 && j3.sub(d3), d3.state || (d3.state = {}), d3.__n = i3, d3.__g |= 8, d3.__h = [], d3.__k = []), C3 && (d3.__s || (d3.__s = d3.state), V2.getDerivedStateFromProps && (d3.__s == d3.state && (d3.__s = _({}, d3.__s)), _(d3.__s, V2.getDerivedStateFromProps(M2, d3.__s)))), k3 = d3.props, b3 = d3.state, d3.__v = r3, u3.__c) {
          if (M2 !== k3 && C3 && !V2.getDerivedStateFromProps && d3.componentWillReceiveProps && d3.componentWillReceiveProps(M2, L2), r3.__v == u3.__v && !(8 & d3.__g) || !(4 & d3.__g) && d3.shouldComponentUpdate && false === d3.shouldComponentUpdate(M2, d3.__s, L2)) {
            r3.__v != u3.__v && (d3.props = M2, d3.state = d3.__s, d3.__g &= -9), r3.__e = u3.__e, r3.__k = u3.__k, r3.__k.some(function(n2) {
              n2 && (n2.__ = r3);
            }), y.push.apply(d3.__h, d3.__k), d3.__k = [], d3.__h.length && e3.push(d3), l3 = S(u3);
            break n;
          }
          d3.componentWillUpdate && d3.componentWillUpdate(M2, d3.__s, L2), C3 && d3.componentDidUpdate && d3.__h.push(function() {
            d3.componentDidUpdate(k3, b3, m3);
          });
        } else C3 && !V2.getDerivedStateFromProps && d3.componentWillMount && d3.componentWillMount(), C3 && d3.componentDidMount && d3.__h.push(d3.componentDidMount);
        d3.context = L2, d3.props = M2, d3.__P = t3, d3.__g &= -5, H3 = n.__r, q3 = C3 ? 25 : 0;
        do {
          d3.__g &= -9, H3 && H3(r3), s3 = d3.render(d3.props, d3.state = d3.__s, d3.context);
        } while (8 & d3.__g && ++q3 < 25);
        C3 && (y.push.apply(d3.__h, d3.__k), d3.__k = []), d3.state = d3.__s, d3.getChildContext && (i3 = _({}, i3, d3.getChildContext())), C3 && u3.__c && d3.getSnapshotBeforeUpdate && (m3 = d3.getSnapshotBeforeUpdate(k3, b3)), A3 = s3 && s3.type === $ && null == s3.key ? s3.props.children : s3, M2.__P && (s3 = l3, f3 = (t3 = M2.__P).namespaceURI, c3 = o3 = null, u3.props && u3.props.__P != t3 && (u3.__k.some(function(n2) {
          n2 && J(n2, n2);
        }), u3.__k = null), l3 = u3.__k ? S(u3, 0) : null), l3 = I(t3, w(A3) ? A3 : [A3], r3, u3, i3, f3, o3, e3, l3, c3, a3), M2.__P && (r3.__e = null, l3 = s3), r3.__u &= -161, p3 && p3.some(g), d3.__h.length && e3.push(d3), 1 & d3.__g && (d3.__g &= -4);
      } catch (t4) {
        if (e3.length = v3, r3.__v = null, c3 || o3) if (t4 && t4.then) {
          if (r3.__u |= 128 | c3, o3) {
            for (~(T3 = o3.indexOf(l3 || void 0)) || (T3 = o3.length); (N2 = o3[T3 - 1]) && 8 == N2.nodeType; ) T3--;
            for (; T3 < o3.length; T3++) if (N2 = o3[T3]) if (o3[T3] = null, O2) {
              if (N2 == P4) break;
            } else {
              if (8 != N2.nodeType) break;
              N2.data.startsWith("$s") && (P4 = B(O2 = N2));
            }
          }
          if (!O2) {
            for (; l3 && 8 == l3.nodeType && l3.nextSibling; ) l3 = l3.nextSibling;
            O2 = l3;
          }
          (s3 = B(O2 = r3.__c.__z || (r3.__c.__z = O2))) ? (r3.__e = O2, l3 = s3) : r3.__e = l3, l3 = l3 && l3.nextSibling;
        } else o3 && o3.some(g);
        else r3.__e = u3.__e;
        r3.__k || (r3.__k = u3.__k || []), t4 && t4.then || D(r3), n.__e(t4, r3, u3);
      }
    } else l3 = r3.__e = F(u3.__e, r3, u3, i3, f3, o3, e3, c3, a3, t3);
    return (s3 = n.diffed) && s3(r3), l3;
  }
  function B(n2, t3) {
    if (n2 && 8 == n2.nodeType && n2.data.startsWith("$s")) for (var r3 = 1; n2 = n2.nextSibling; ) {
      if (8 == n2.nodeType) {
        if (n2.data.startsWith("$s")) r3++;
        else if (n2.data.startsWith("/$s") && !--r3) return n2;
      }
      t3 && t3.push(n2);
    }
  }
  function D(n2) {
    n2 && (n2.__c && (n2.__c.__g |= 4), n2.__k && n2.__k.some(D));
  }
  function E(t3, r3, u3) {
    for (var i3 = 0; i3 < u3.length; ) G(u3[i3++], u3[i3++], u3[i3++]);
    n.__c && n.__c(r3, t3), t3.some(function(r4) {
      try {
        t3 = r4.__h, r4.__h = [], t3.some(function(n2) {
          n2.call(r4);
        });
      } catch (t4) {
        n.__e(t4, r4.__v);
      }
    });
  }
  function F(t3, r3, u3, i3, f3, o3, e3, l3, c3, a3) {
    var s3, h3, y3, _3, k3, b3, m3, M2, $3 = u3.props || p, x4 = r3.props, C3 = r3.type;
    if ("svg" == C3 ? f3 = "http://www.w3.org/2000/svg" : "math" == C3 ? f3 = "http://www.w3.org/1998/Math/MathML" : f3 || (f3 = "http://www.w3.org/1999/xhtml"), o3) {
      for (s3 = 0; s3 < o3.length; s3++) if ((k3 = o3[s3]) && (C3 ? k3.localName == C3 : 3 == k3.nodeType)) {
        t3 = k3, o3[s3] = null;
        break;
      }
    }
    if (!t3) {
      if (M2 = a3.ownerDocument || document, !C3) return M2.createTextNode(x4);
      t3 = M2.createElementNS(f3, C3, x4.is ? x4 : a3), l3 && (n.__m && n.__m(r3, o3), l3 = false), o3 = null;
    }
    if (C3) {
      if (a3 = "template" == C3 && t3.content || t3, o3 = "textarea" == C3 && null != x4.defaultValue ? null : o3 && d.call(a3.childNodes), !l3 && o3) for ($3 = {}, s3 = 0; s3 < t3.attributes.length; s3++) $3[(k3 = t3.attributes[s3]).name] = k3.value;
      for (s3 in $3) k3 = $3[s3], "dangerouslySetInnerHTML" == s3 ? y3 = k3 : "children" == s3 || s3 in x4 || "value" == s3 && "defaultValue" in x4 || "checked" == s3 && "defaultChecked" in x4 || N(t3, s3, null, k3, f3);
      for (s3 in x4) k3 = x4[s3], "children" == s3 ? _3 = k3 : "dangerouslySetInnerHTML" == s3 ? h3 = k3 : "value" == s3 ? b3 = k3 : "checked" == s3 ? m3 = k3 : l3 && "function" != typeof k3 || $3[s3] === k3 || N(t3, s3, k3, $3[s3], f3);
      h3 ? (l3 || y3 && (h3.__html == y3.__html || h3.__html == t3.innerHTML) || (t3.innerHTML = h3.__html), r3.__k = []) : (y3 && (t3.textContent = ""), ("foreignObject" == C3 || "http://www.w3.org/1998/Math/MathML" == f3 && v.test(C3)) && (f3 = "http://www.w3.org/1999/xhtml"), I(a3, w(_3) ? _3 : [_3], r3, u3, i3, f3, o3, e3, o3 ? o3[0] : u3.__k && S(u3, 0), l3, c3), o3 && o3.some(g)), l3 && "textarea" != C3 || (s3 = "value", "progress" == C3 && null == b3 ? t3.removeAttribute(s3) : null == b3 || b3 === t3[s3] && ("progress" != C3 || b3) || N(t3, s3, b3, $3[s3], f3), s3 = "checked", null != m3 && m3 != t3[s3] && N(t3, s3, m3, $3[s3], f3));
    } else $3 === x4 || l3 && t3.data == x4 || (t3.data = x4);
    return t3;
  }
  function G(t3, r3, u3, i3) {
    try {
      "function" == typeof t3 ? r3 ? r3.__x = t3(r3) || 1 : i3 && (i3 = i3.__c || i3.__e) && (r3 = i3.__x) && (i3.__x = null, "function" == typeof r3 ? r3() : t3(null)) : t3.current = r3;
    } catch (t4) {
      n.__e(t4, u3);
    }
  }
  function J(t3, r3, u3) {
    var i3, f3, o3, e3;
    if (n.unmount && n.unmount(t3), !(i3 = t3.ref) || i3.current && i3.current != t3.__e || G(i3, null, r3, t3), i3 = t3.__c) {
      if (i3.componentWillUnmount) try {
        i3.componentWillUnmount();
      } catch (t4) {
        n.__e(t4, r3);
      }
      i3.__P = i3.__n = null;
    }
    if (i3 = t3.__k) for (e3 = 0; e3 < i3.length; e3++) i3[e3] && J(i3[e3], r3, "function" != typeof t3.type || u3 && !t3.props.__P);
    !u3 && (i3 = t3.__c) && (i3 = i3.__z) && (f3 = B(i3, o3 = [])) && (i3 == t3.__e && o3.some(g), g(f3), g(i3)), u3 || g(t3.__e), t3.__e = t3.__c = t3.__ = null;
  }
  function K(n2, t3, r3) {
    return this.constructor(n2, r3);
  }
  function Q(t3, r3) {
    var u3, i3, f3, o3;
    n.__ && n.__(t3, r3), 9 == r3.nodeType && (r3 = r3.documentElement), i3 = (u3 = t3 && 32 & t3.__u) ? null : r3.__k, r3.__k = m($, { children: [t3] }), f3 = [], o3 = [], z(r3, r3.__k, i3 || p, p, r3.namespaceURI, i3 ? null : r3.firstChild ? d.call(r3.childNodes) : null, f3, i3 ? i3.__e : r3.firstChild, u3, o3), E(f3, r3.__k, o3), r3.__k.props.children = null;
  }
  function W(n2) {
    return n2.children;
  }
  function X(n2, t3) {
    return m(W, { __P: t3, children: n2 });
  }
  n = { __e: function(n2, t3, r3, u3) {
    for (var i3, o3, e3; t3 = t3.__; ) if ((i3 = t3.__c) && !(1 & i3.__g)) {
      i3.__g |= 4;
      try {
        if ((e3 = (o3 = i3.constructor) && o3.getDerivedStateFromError) && i3.setState(o3.getDerivedStateFromError(n2)), i3.componentDidCatch && (i3.componentDidCatch(n2, u3 || {}), e3 = 1), e3 && 8 & i3.__g) return void (i3.__g |= 2);
      } catch (t4) {
        n2 = t4;
      }
    }
    throw f = 0, n2;
  } }, t = 0, r = function(n2) {
    return null != n2 && n2.constructor === h;
  }, x.prototype.setState = function(n2, t3) {
    var r3 = this.__s;
    r3 && r3 != this.state || (r3 = this.__s = _({}, this.state)), "function" == typeof n2 && (n2 = n2(_({}, r3), this.props)), n2 && (_(r3, n2), this.__v && (t3 && this.__k.push(t3), L(this)));
  }, x.prototype.forceUpdate = function(n2) {
    this.__v && (this.__g |= 4, n2 && this.__h.push(n2), L(this));
  }, x.prototype.render = $, u = [], f = 0, o = function(n2, t3) {
    return n2.__v.__b - t3.__v.__b;
  }, e = /* @__PURE__ */ Symbol(), l = /(PointerCapture)$|Capture$/i, c = 0, a = {}, s = 0;

  // node_modules/preact/hooks/dist/hooks.mjs
  var t2;
  var r2;
  var u2;
  var i2;
  var o2 = Object.is;
  var f2 = 0;
  var c2 = [];
  var e2 = [];
  var a2 = n;
  var v2 = a2.__b;
  var l2 = a2.__r;
  var m2 = a2.diffed;
  var h2 = a2.__c;
  var s2 = a2.unmount;
  var p2 = a2.__;
  function y2(n2, t3) {
    a2.__h && a2.__h(r2, n2, f2 || t3), f2 = 0;
    var u3 = r2.__H || (r2.__H = { __: [], __h: [] });
    return n2 >= u3.__.length && u3.__.push({}), u3.__[n2];
  }
  function d2(n2) {
    return f2 = 1, _2(G2, n2);
  }
  function _2(n2, u3, i3) {
    var f3 = y2(t2++, 2);
    if (f3.t = n2, !f3.__c && (f3.__ = [i3 ? i3(u3) : G2(void 0, u3), function(n3) {
      var t3 = (f3.__N || f3.__)[0], r3 = f3.t(t3, n3);
      o2(t3, r3) || (f3.__N = [r3, f3.__[1]], f3.__c.setState({}));
    }], f3.__c = r2, !r2.__f)) {
      r2.__f = true;
      var c3 = r2.shouldComponentUpdate;
      r2.shouldComponentUpdate = function(n3, t3, r3) {
        var u4 = this.__H;
        if (!u4) return true;
        var i4 = false, f4 = this.props != n3;
        if (u4.__.some(function(n4) {
          n4.__N && (i4 = true, o2(n4.__[0], n4.__N[0]) || (f4 = true));
        }), c3) {
          var e3 = c3.call(this, n3, t3, r3);
          return i4 ? e3 || f4 : e3;
        }
        return !i4 || f4;
      };
    }
    return f3.__;
  }
  function A2(n2, u3) {
    var i3 = y2(t2++, 3);
    !a2.__s && E2(i3.__H, u3) && (i3.__P = true, i3.__ = n2, i3.u = u3, r2.__H.__h.push(i3));
  }
  function T2(n2) {
    return f2 = 5, w2(function() {
      return { current: n2 };
    }, []);
  }
  function w2(n2, r3) {
    var u3 = y2(t2++, 7);
    return E2(u3.__H, r3) && (u3.__ = n2(), u3.__H = r3), u3.__;
  }
  function g2() {
    var n2;
    do {
      for (; n2 = e2.shift(); ) try {
        C2(n2);
      } catch (t4) {
        a2.__e(t4, { __: (n2 = n2.__P) && n2.__v });
      }
      for (; n2 = c2.shift(); ) {
        var t3 = n2.__H;
        if (n2.__P && t3) try {
          t3.__h.some(C2), t3.__h.some(D2), t3.__h = [];
        } catch (r3) {
          t3.__h = [], a2.__e(r3, n2.__v);
        }
      }
    } while (e2.length);
  }
  a2.__b = function(n2) {
    r2 = null, v2 && v2(n2);
  }, a2.__ = function(n2, t3) {
    n2 && t3.__k && t3.__k.__m && (n2.__m = t3.__k.__m), p2 && p2(n2, t3);
  }, a2.__r = function(n2) {
    l2 && l2(n2), t2 = 0;
    var i3 = (r2 = n2.__c).__H;
    i3 && (u2 == r2 ? r2.__h = [] : (i3.__h.some(C2), i3.__h.some(D2), t2 = 0), i3.__h = [], i3.__.some(function(n3) {
      n3.__N && (n3.__ = n3.__N), n3.u = n3.__N = void 0;
    })), u2 = r2;
  }, a2.diffed = function(n2) {
    m2 && m2(n2);
    var t3 = n2.__c;
    t3 && t3.__H && (t3.__H.__h.length && B2(c2.push(t3)), t3.__H.__.some(function(n3) {
      n3.u && (n3.__H = n3.u);
    })), u2 = r2 = null;
  }, a2.__c = function(n2, t3) {
    t3.some(function(n3) {
      try {
        n3.__h.some(C2), n3.__h = n3.__h.filter(function(n4) {
          return !n4.__ || D2(n4);
        });
      } catch (t4) {
        n3.__h = [function() {
          throw t4;
        }];
      }
    }), h2 && h2(n2, t3);
  }, a2.unmount = function(n2) {
    s2 && s2(n2);
    var t3, r3, u3 = n2.__c;
    u3 && u3.__H && (u3.__H.__.some(function(u4) {
      try {
        if (u4.__P && u4.__c) {
          if (void 0 === r3) {
            for (r3 = n2.__; r3 && (!r3.__c || !r3.__c.__P); ) r3 = r3.__;
            r3 = r3 && r3.__c;
          }
          u4.__P = r3, B2(e2.push(u4));
        } else C2(u4);
      } catch (n3) {
        t3 = n3;
      }
    }), u3.__H = void 0, t3 && a2.__e(t3, u3.__v));
  };
  var k2 = "function" == typeof requestAnimationFrame;
  function z2(n2) {
    var t3, r3 = function() {
      clearTimeout(u3), k2 && cancelAnimationFrame(t3), setTimeout(n2);
    }, u3 = setTimeout(r3, 35);
    k2 && (t3 = requestAnimationFrame(r3));
  }
  function B2(n2) {
    1 != n2 && i2 == a2.requestAnimationFrame || ((i2 = a2.requestAnimationFrame) || z2)(g2);
  }
  function C2(n2) {
    var t3 = r2, u3 = n2.__c;
    "function" == typeof u3 && (n2.__c = void 0, u3()), r2 = t3;
  }
  function D2(n2) {
    var t3 = r2;
    n2.__c = n2.__(), r2 = t3;
  }
  function E2(n2, t3) {
    return !n2 || n2.length != t3.length || t3.some(function(t4, r3) {
      return !o2(t4, n2[r3]);
    });
  }
  function G2(n2, t3) {
    return "function" == typeof t3 ? t3(n2) : t3;
  }

  // node_modules/preact/compat/dist/compat.mjs
  var w3 = Object.assign;
  var x3 = /^(-|f[lo].*[^se]$|g.{5,}[^ps]$|z|o[pr]|(W.{5})?[lL]i.*(t|mp)$|an|(bo|s).{4}Im|sca|m.{6}[ds]|ta|c.*[st]$|wido|ini|asp|fill|st)/;
  function U2(n2, t3) {
    var e3 = X(n2, t3);
    return e3.containerInfo = t3, e3;
  }
  var P3 = /* @__PURE__ */ Symbol.for("react.element");
  var $2 = /^(?:accent|alignment|arabic|baseline|cap|clip(?!PathU)|color|dominant|fill|flood|font|glyph(?!R)|horiz|image(?!S)|letter|lighting|marker(?!H|W|U)|overline|paint|pointer|shape|stop|strikethrough|stroke|text(?!L)|transform|underline|unicode|units|v|vector|vert|word|writing|x(?!C))[A-Z]/;
  var z3 = /[A-Z0-9]/g;
  var H2 = typeof document < "u";
  var Y = function(n2) {
    return /fil|che|rad/.test(n2);
  };
  x.prototype.isReactComponent = true, ["componentWillMount", "componentWillReceiveProps", "componentWillUpdate"].forEach(function(n2) {
    Object.defineProperty(x.prototype, n2, { configurable: true, get: function() {
      return this["UNSAFE_" + n2];
    }, set: function(t3) {
      Object.defineProperty(this, n2, { configurable: true, writable: true, value: t3 });
    } });
  });
  var J2 = n.event;
  n.event = function(n2) {
    return J2 && (n2 = J2(n2)), n2.persist = function() {
    }, n2.isPropagationStopped = function() {
      return this.cancelBubble;
    }, n2.isDefaultPrevented = function() {
      return this.defaultPrevented;
    }, n2.nativeEvent = n2;
  };
  var K2 = { configurable: true, get: function() {
    return this.class;
  } };
  var Q2 = n.vnode;
  n.vnode = function(t3) {
    if ("string" == typeof t3.type) !(function(t4) {
      var e4 = t4.props, r4 = t4.type, u3 = {}, i3 = -1 == r4.indexOf("-");
      for (var o3 in e4) {
        var f3 = e4[o3];
        if (!("value" == o3 && "defaultValue" in e4 && null == f3 || H2 && "children" == o3 && "noscript" == r4 || "class" == o3 || "className" == o3)) {
          if ("style" == o3 && f3 && f3.constructor == Object) {
            var l3 = void 0;
            for (var a3 in f3) "number" != typeof f3[a3] || x3.test(a3) || (l3 || (l3 = f3 = w3({}, f3)), f3[a3] += "px");
          } else if ("defaultValue" == o3 && "value" in e4 && null == e4.value) o3 = "value";
          else if ("download" == o3 && true === f3) f3 = "";
          else if ("translate" == o3 && "no" === f3) f3 = false;
          else if ("o" == o3[0] && "n" == o3[1]) {
            var c3 = o3.toLowerCase();
            "ondoubleclick" == c3 ? o3 = "ondblclick" : "onchange" != c3 || "input" != r4 && "textarea" != r4 || Y(e4.type) ? "onfocus" == c3 ? o3 = "onfocusin" : "onblur" == c3 && (o3 = "onfocusout") : c3 = o3 = "oninput", "oninput" == c3 && u3[o3 = c3] && (o3 = "oninputCapture");
          } else i3 && $2.test(o3) ? o3 = o3.replace(z3, "-$&").toLowerCase() : null === f3 && (f3 = void 0);
          u3[o3] = f3;
        }
      }
      if ("select" == r4) {
        var s3 = null != u3.defaultValue ? u3.defaultValue : u3.multiple && Array.isArray(u3.value) ? u3.value : null;
        null != s3 && (u3.value = O(e4.children).forEach(function(n2) {
          n2.props.selected = u3.multiple ? -1 != s3.indexOf(n2.props.value) : s3 == n2.props.value;
        }));
      }
      e4.class && !e4.className ? (u3.class = e4.class, Object.defineProperty(u3, "className", K2)) : e4.className && (u3.class = u3.className = e4.className), t4.props = u3;
    })(t3);
    else if ("function" == typeof t3.type && ("ref" in t3.props && "prototype" in t3.type && t3.type.prototype.render && (t3.ref = t3.props.ref, delete t3.props.ref), t3.type.defaultProps)) {
      var e3 = w3({}, t3.props);
      for (var r3 in t3.type.defaultProps) void 0 === e3[r3] && (e3[r3] = t3.type.defaultProps[r3]);
      t3.props = e3;
    }
    t3.ref && !("ref" in t3.props) && Object.defineProperty(t3.props, "ref", { value: t3.ref, configurable: true, writable: true }), t3.$$typeof = P3, Q2 && Q2(t3);
  };

  // locales/LN_en.json
  var LN_en_default = {
    "app.title": "Chat Export",
    "app.titleServer": "Chat Export Server",
    "app.loading": "Loading\u2026",
    "status.connected": "Connected",
    "status.offline": "Offline",
    "status.connecting": "Connecting\u2026",
    "status.auth_failed": "Auth failed",
    "label.style": "Style",
    "label.theme": "Theme",
    "label.language": "Language",
    "label.server": "Server",
    "label.gateway": "Gateway for server (MCP)",
    "label.host": "IP / Host",
    "label.port": "Port",
    "label.apiKey": "API key (this browser)",
    "label.gatewayToken": "Browser gateway token (ceb_\u2026)",
    "label.permissions": "Automation permissions",
    "label.allowCreate": "Allow creating and sending chats",
    "label.allowProjects": "Allow project management",
    "label.rpcTimeout": "Operation timeout (sec)",
    "label.browserLabel": "Browser label",
    "label.browserId": "Browser id (per Chrome profile)",
    "label.platforms": "Platforms",
    "label.destructive": "Allow deleting chats and projects",
    "label.exportSchemas": "Export schemas",
    "label.schemaDefault": "Default schema",
    "label.schemaByFormat": "Schema per format",
    "label.schemaInherit": "Use default",
    "label.saveFolder": "Default folder",
    "label.shiftMode": "Shift + click",
    "label.schemaPerFormat": "Per format",
    "schema.inherit": "As default",
    "saveFolder.none": "Not chosen \u2014 will ask on first download",
    "saveFolder.prompt": "Access expired \u2014 restore",
    "saveFolder.unsupported": "Not supported \u2014 Chrome Downloads is used",
    "shiftMode.rebind": "Choose new default folder",
    "shiftMode.saveAs": "Ask where to save (one time)",
    "hint.shiftMode": "Normal click saves silently into the default folder.",
    "schema.chat-export/1": "chat-export \u2014 1",
    "schema.sharegpt/1": "sharegpt \u2014 1",
    "schema.hint": "Formats on the page bar stay the same. Schema controls how MD/JSON/YAML/HTML/PDF text is shaped. Default is chat-export \u2014 1.",
    "format.md": "Markdown",
    "format.yaml": "YAML",
    "format.json": "JSON",
    "format.html": "HTML",
    "format.pdf": "PDF",
    "label.tos": "Legal / Terms of Use",
    "label.faq": "Advanced Mode Terms & FAQ",
    "label.donate": "Support the project",
    "donate.hint": "Optional tip via DonationAlerts",
    "label.on": "On",
    "label.off": "Off",
    "skin.auto": "Auto (match site)",
    "skin.chatgpt": "ChatGPT",
    "skin.grok": "Grok",
    "skin.grok-x": "X Grok",
    "skin.copilot": "Copilot",
    "skin.claude": "Claude",
    "skin.qwen": "Qwen",
    "skin.deepseek": "DeepSeek",
    "skin.perplexity": "Perplexity",
    "skin.kimi": "Kimi",
    "skin.zai": "Z.ai",
    "skin.minimax": "MiniMax",
    "skin.janitorai": "JanitorAI",
    "theme.auto": "System",
    "theme.light": "Light",
    "theme.dark": "Dark",
    "lang.auto": "Auto",
    "lang.en": "English",
    "lang.ru": "\u0420\u0443\u0441\u0441\u043A\u0438\u0439",
    "lang.zh_CN": "\u7B80\u4F53\u4E2D\u6587",
    "lang.es": "Espa\xF1ol",
    "platform.chatgpt": "ChatGPT",
    "platform.grok": "Grok",
    "platform.grok-x": "X Grok",
    "platform.copilot": "Copilot",
    "platform.claude": "Claude",
    "platform.qwen": "Qwen",
    "platform.deepseek": "DeepSeek",
    "platform.perplexity": "Perplexity",
    "platform.kimi": "Kimi",
    "platform.zai": "Z.ai",
    "platform.minimax": "MiniMax",
    "platform.janitorai": "JanitorAI",
    "section.exportSettings": "Export settings",
    "bar.pack": "Pack",
    "bar.pack.folder": "Folder",
    "bar.pack.zip": "Zip",
    "bar.format": "Export format",
    "bar.download": "Download chat",
    "bar.dl.single": "Download {fmt}. Shift: {shiftHint}",
    "bar.dl.multi": "Download {fmt}. Shift: {shiftHint}",
    "toast.saved": "Saved to \xAB{folder}\xBB: {name}",
    "toast.downloaded": "Downloaded: {name}",
    "toast.failed": "Export failed",
    "toast.regrant": "Folder access needed \u2014 click the folder button on the bar",
    "toast.queueFull": "No folder chosen yet and this export is too big to hold \u2014 saved to Downloads instead",
    "toast.incompleteDom": "export may be incomplete: the chat API was unavailable, only what is loaded on the page was saved",
    "toast.incompleteApi": "export may be incomplete: {detail}",
    "toast.incompleteMissing": "{count} messages could not be loaded",
    "toast.incompleteCap": "the chat is longer than the export limit",
    "toast.incompletePage": "part of the chat could not be loaded",
    "toast.incompleteGenerating": "the reply that is still being generated is not saved yet",
    "toast.noteDangling": "{count} message(s) without a reply (generation was cancelled; JanitorAI does not save a partial reply)",
    "toast.downloadedNotFolder": "Saved to Downloads, NOT to your folder: {name}",
    "toast.apiOnlyFailed": "Export failed: the chat API is unavailable (sign in again or reload the page)",
    "bar.folder": "Save folder",
    "bar.folder.regrant": "Restore folder access",
    "bar.folder.set": "Set folder",
    "toast.empty": "Nothing to export yet",
    "toast.saving": "Saving\u2026",
    "toast.cancelled": "Export cancelled",
    "toast.copyPath": "Copy path",
    "toast.pathCopied": "Path copied: {path}",
    "toast.showInFolder": "Show in Finder",
    "toast.filesUnavailable": "{count} attachment(s) unavailable",
    "bar.shift.rebind": "new default folder",
    "bar.shift.saveAs": "ask where to save",
    "btn.generate": "Generate",
    "btn.rotate": "Rotate",
    "btn.copy": "Copy",
    "btn.updateLabel": "Update",
    "btn.updateConfig": "Update configuration",
    "btn.continue": "Continue",
    "btn.acceptTos": "Accept & Continue",
    "btn.showExportSettings": "Export settings",
    "btn.hideExportSettings": "Hide export settings",
    "btn.chooseFolder": "Choose folder",
    "btn.changeFolder": "Change folder",
    "btn.forgetFolder": "Forget",
    "btn.showAdvanced": "Advanced",
    "btn.hideAdvanced": "Hide advanced",
    "test.connection": "Test connection",
    "test.ping": "Ping",
    "test.ok": "OK \xB7 passed",
    "test.fail": "Failed",
    "test.testing": "Testing\u2026",
    "test.pinging": "Pinging\u2026",
    "key.generated": "Key generated",
    "key.generateFailed": "Key generate failed",
    "key.copied": "Key copied",
    "key.copyFailed": "Copy failed",
    "key.placeholder": "Generate ceb_ token\u2026",
    "key.hint": "See README: ceb_ per browser; rotate invalidates old keys.",
    "key.hintId": "Id:",
    "browser.hint": "Per Chrome profile \u2014 see dashboard Browsers.",
    "browser.labelUpdated": "Label saved and sent to the server",
    "browser.labelUpdateFailed": "Could not update label",
    "browser.configUpdated": "Configuration saved and sent to the server",
    "browser.configUpdateFailed": "Could not update configuration",
    "tos.title": "Terms of Use & Risk Disclaimer",
    "tos.lead": "Please read and accept before using Chat Export:",
    "tos.1": 'Open-source software provided "AS IS" under the MIT License, without warranty of any kind.',
    "tos.2": "Account & ToS Risk: Chat Export interacts with third-party web UIs and internal page APIs inside your logged-in browser session. We cannot guarantee that DOM harvesting, internal API requests, or high-frequency exports will not violate provider Terms of Service or result in rate-limiting, temporary suspension, or permanent account ban. Use at your own risk.",
    "tos.3": "Local-Only Privacy: All exports are generated locally in your browser. No chat content, credentials, or analytics are transmitted to external servers.",
    "tos.4": "Provider UI updates can break parsing at any time. If something stops working, please report an issue at https://github.com/svergio/chat-export-extension/issues",
    "tos.agree": "I understand the risks and agree to the Terms of Use",
    "faq.lead": "Advanced Mode Terms (Local MCP Gateway & Agent Automation):",
    "faq.agree": "I understand the automation risks and agree to Advanced Mode Terms",
    "faq.1": "Enabling the Local MCP Gateway allows external AI agents (Cursor, Claude Desktop, LangChain-based local LLM agents, and other MCP clients) connected to 127.0.0.1 to list, read, create, send, and (if enabled) delete chats in your logged-in browser tabs.",
    "faq.2": "Higher Account Restriction Risk: Automated prompt sending (chat_ask / chats_create) and batch operations act directly on your live accounts and carry elevated risk of rate limits, CAPTCHAs, or account suspension by providers.",
    "faq.3": "Local Loopback Only: The extension and server communicate strictly over 127.0.0.1 using per-browser ceb_ tokens. Site passwords and cookies are never extracted or sent to the agent.",
    "faq.4": "Permission Gates: Creating/sending chats can be toggled off, and destructive actions (deleting chats or projects) are disabled by default and require explicit confirmation.",
    "faq.5": 'You are solely responsible for all actions performed by connected agents and for complying with provider Terms of Service. Provided "AS IS" without liability.',
    "faq.6": "If an adapter or RPC command breaks after a provider update, open an issue at https://github.com/svergio/chat-export-extension/issues",
    "folderPage.title": "Chat Export \u2014 save folder",
    "folderPage.pick": "Choose folder",
    "folderPage.grant": "Restore access to \xAB{name}\xBB",
    "folderPage.saved": "Saved to \xAB{name}\xBB",
    "folderPage.cancelled": "Cancelled. Nothing saved.",
    "folderPage.hint": "Choose or create a subfolder, for example Downloads/Chat Export. Chrome does not allow the Downloads, Desktop or Documents folder itself.",
    "folderPage.pending": "The export will be saved as soon as you choose a folder.",
    "folderPage.notPicked": "No folder chosen yet. Pick a subfolder and try again.",
    "folderPage.cancel": "Cancel export",
    "folderPage.pendingMany": "{count} exports will be saved as soon as you choose a folder.",
    "folderPage.savedMany": "Saved {count} exports to \xAB{name}\xBB",
    "onboarding.docTitle": "Chat Export \u2014 welcome",
    "onboarding.title": "Thank you for installing Chat Export!",
    "onboarding.lead": "Chats are saved as files straight into a folder on your computer \u2014 nothing is uploaded anywhere.",
    "onboarding.stepFolder": "1. Choose a folder for exports",
    "onboarding.folderNote": "You can change the folder any time in the extension settings. After a browser restart Chrome may ask you to confirm folder access again \u2014 that's expected.",
    "onboarding.picked": "Folder \xAB{name}\xBB selected.",
    "onboarding.stepRate": "2. Rate the extension",
    "onboarding.rateNote": "If Chat Export is useful to you, please rate it on the Chrome Web Store \u2014 it really helps the project.",
    "onboarding.rateCta": "Rate on Chrome Web Store",
    "onboarding.stepHelp": "3. Questions or something broke?",
    "onboarding.helpNote": "Write in Discord and attach a screenshot \u2014 we will help.",
    "onboarding.helpCta": "Discord chat",
    "onboarding.linksTitle": "Project",
    "onboarding.github": "GitHub",
    "onboarding.issues": "Bug reports (issues)",
    "onboarding.donate": "Donate",
    "onboarding.note": "Format, pack mode and the save folder can be changed any time from the extension popup \u2014 pin the Chat Export icon to the toolbar.",
    "onboarding.done": "Done",
    "onboarding.queueNote": "An export started before you chose a folder waits until you pick one or close the browser.",
    "onboarding.saveFailed": "Exports still waiting: {count}. {reason}",
    "onboarding.err.permission": "Chrome did not grant access to the folder \u2014 try again and allow it.",
    "onboarding.err.noFolder": "The folder is no longer available \u2014 choose it again.",
    "onboarding.err.write": "Could not write the file \u2014 try again."
  };

  // locales/LN_ru.json
  var LN_ru_default = {
    "app.title": "Chat Export",
    "app.titleServer": "Chat Export Server",
    "app.loading": "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026",
    "status.connected": "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043E",
    "status.offline": "\u041E\u0444\u043B\u0430\u0439\u043D",
    "status.connecting": "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435\u2026",
    "status.auth_failed": "\u041E\u0448\u0438\u0431\u043A\u0430 \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438",
    "label.style": "\u0421\u0442\u0438\u043B\u044C",
    "label.theme": "\u0422\u0435\u043C\u0430",
    "label.language": "\u042F\u0437\u044B\u043A",
    "label.server": "\u0421\u0435\u0440\u0432\u0435\u0440",
    "label.gateway": "\u0428\u043B\u044E\u0437 \u0434\u043B\u044F \u0441\u0435\u0440\u0432\u0435\u0440\u0430 (MCP)",
    "label.host": "IP / Host",
    "label.port": "\u041F\u043E\u0440\u0442",
    "label.apiKey": "API-\u043A\u043B\u044E\u0447 (\u044D\u0442\u043E\u0442 \u0431\u0440\u0430\u0443\u0437\u0435\u0440)",
    "label.gatewayToken": "\u0422\u043E\u043A\u0435\u043D \u0448\u043B\u044E\u0437\u0430 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430 (ceb_\u2026)",
    "label.permissions": "\u0420\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0437\u0430\u0446\u0438\u0438",
    "label.allowCreate": "\u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C \u0441\u043E\u0437\u0434\u0430\u043D\u0438\u0435 \u0438 \u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0443 \u0447\u0430\u0442\u043E\u0432",
    "label.allowProjects": "\u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C \u0443\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u0430\u043C\u0438",
    "label.rpcTimeout": "\u0422\u0430\u0439\u043C\u0430\u0443\u0442 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0439 (\u0441\u0435\u043A)",
    "label.browserLabel": "\u041C\u0435\u0442\u043A\u0430 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430",
    "label.browserId": "Id \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430 (\u043D\u0430 \u043F\u0440\u043E\u0444\u0438\u043B\u044C Chrome)",
    "label.platforms": "\u041F\u043B\u0430\u0442\u0444\u043E\u0440\u043C\u044B",
    "label.destructive": "\u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C \u0443\u0434\u0430\u043B\u0435\u043D\u0438\u0435 \u0447\u0430\u0442\u043E\u0432 \u0438 \u043F\u0440\u043E\u0435\u043A\u0442\u043E\u0432",
    "label.exportSchemas": "\u0421\u0445\u0435\u043C\u044B \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430",
    "label.schemaDefault": "\u0421\u0445\u0435\u043C\u0430 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    "label.schemaByFormat": "\u0421\u0445\u0435\u043C\u0430 \u043D\u0430 \u0444\u043E\u0440\u043C\u0430\u0442",
    "label.schemaInherit": "\u041A\u0430\u043A \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    "label.saveFolder": "\u041F\u0430\u043F\u043A\u0430 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    "label.shiftMode": "Shift + \u043A\u043B\u0438\u043A",
    "label.schemaPerFormat": "\u041F\u043E \u0444\u043E\u0440\u043C\u0430\u0442\u0430\u043C",
    "schema.inherit": "\u041A\u0430\u043A \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    "saveFolder.none": "\u041D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u0430 \u2014 \u0441\u043F\u0440\u043E\u0441\u0438\u043C \u043F\u0440\u0438 \u043F\u0435\u0440\u0432\u043E\u043C \u0441\u043A\u0430\u0447\u0438\u0432\u0430\u043D\u0438\u0438",
    "saveFolder.prompt": "\u0414\u043E\u0441\u0442\u0443\u043F \u0438\u0441\u0442\u0451\u043A \u2014 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C",
    "saveFolder.unsupported": "\u041D\u0435 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u0442\u0441\u044F \u2014 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442\u0441\u044F \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438 Chrome",
    "shiftMode.rebind": "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u043D\u043E\u0432\u0443\u044E \u043F\u0430\u043F\u043A\u0443 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    "shiftMode.saveAs": "\u0421\u043F\u0440\u043E\u0441\u0438\u0442\u044C, \u043A\u0443\u0434\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C (\u0440\u0430\u0437\u043E\u0432\u043E)",
    "hint.shiftMode": "\u041E\u0431\u044B\u0447\u043D\u044B\u0439 \u043A\u043B\u0438\u043A \u0442\u0438\u0445\u043E \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442 \u0432 \u043F\u0430\u043F\u043A\u0443 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E.",
    "schema.chat-export/1": "chat-export \u2014 1",
    "schema.sharegpt/1": "sharegpt \u2014 1",
    "schema.hint": "\u041A\u043D\u043E\u043F\u043A\u0438 \u0444\u043E\u0440\u043C\u0430\u0442\u043E\u0432 \u043D\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435 \u043D\u0435 \u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F. \u0421\u0445\u0435\u043C\u0430 \u0437\u0430\u0434\u0430\u0451\u0442, \u043A\u0430\u043A \u0432\u044B\u0433\u043B\u044F\u0434\u0438\u0442 \u0442\u0435\u043A\u0441\u0442 MD/JSON/YAML/HTML/PDF. \u0414\u0435\u0444\u043E\u043B\u0442 \u2014 chat-export \u2014 1.",
    "format.md": "Markdown",
    "format.yaml": "YAML",
    "format.json": "JSON",
    "format.html": "HTML",
    "format.pdf": "PDF",
    "label.tos": "\u0423\u0441\u043B\u043E\u0432\u0438\u044F \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u0438\u044F / \u0420\u0438\u0441\u043A\u0438",
    "label.faq": "\u0423\u0441\u043B\u043E\u0432\u0438\u044F \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u043D\u043E\u0433\u043E \u0440\u0435\u0436\u0438\u043C\u0430 \u0438 FAQ",
    "label.donate": "\u041F\u043E\u0434\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043F\u0440\u043E\u0435\u043A\u0442",
    "donate.hint": "\u0414\u043E\u043D\u0430\u0442 \u0447\u0435\u0440\u0435\u0437 DonationAlerts (\u043F\u043E \u0436\u0435\u043B\u0430\u043D\u0438\u044E)",
    "label.on": "\u0412\u043A\u043B",
    "label.off": "\u0412\u044B\u043A\u043B",
    "skin.auto": "\u0410\u0432\u0442\u043E (\u043F\u043E \u0441\u0430\u0439\u0442\u0443)",
    "skin.chatgpt": "ChatGPT",
    "skin.grok": "Grok",
    "skin.grok-x": "X Grok",
    "skin.copilot": "Copilot",
    "skin.claude": "Claude",
    "skin.qwen": "Qwen",
    "skin.deepseek": "DeepSeek",
    "skin.perplexity": "Perplexity",
    "skin.kimi": "Kimi",
    "skin.zai": "Z.ai",
    "skin.minimax": "MiniMax",
    "skin.janitorai": "JanitorAI",
    "theme.auto": "\u0421\u0438\u0441\u0442\u0435\u043C\u043D\u044B\u0439",
    "theme.light": "\u0421\u0432\u0435\u0442\u043B\u0430\u044F",
    "theme.dark": "\u0422\u0451\u043C\u043D\u0430\u044F",
    "lang.auto": "\u0410\u0432\u0442\u043E",
    "lang.en": "English",
    "lang.ru": "\u0420\u0443\u0441\u0441\u043A\u0438\u0439",
    "lang.zh_CN": "\u7B80\u4F53\u4E2D\u6587",
    "lang.es": "Espa\xF1ol",
    "platform.chatgpt": "ChatGPT",
    "platform.grok": "Grok",
    "platform.grok-x": "X Grok",
    "platform.copilot": "Copilot",
    "platform.claude": "Claude",
    "platform.qwen": "Qwen",
    "platform.deepseek": "DeepSeek",
    "platform.perplexity": "Perplexity",
    "platform.kimi": "Kimi",
    "platform.zai": "Z.ai",
    "platform.minimax": "MiniMax",
    "platform.janitorai": "JanitorAI",
    "section.exportSettings": "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430",
    "bar.pack": "\u0423\u043F\u0430\u043A\u043E\u0432\u043A\u0430",
    "bar.pack.folder": "\u041F\u0430\u043F\u043A\u0430",
    "bar.pack.zip": "\u0410\u0440\u0445\u0438\u0432",
    "bar.format": "\u0424\u043E\u0440\u043C\u0430\u0442 \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430",
    "bar.download": "\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0447\u0430\u0442",
    "bar.dl.single": "\u0421\u043A\u0430\u0447\u0430\u0442\u044C {fmt}. Shift: {shiftHint}",
    "bar.dl.multi": "\u0421\u043A\u0430\u0447\u0430\u0442\u044C {fmt}. Shift: {shiftHint}",
    "toast.saved": "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \u0432 \xAB{folder}\xBB: {name}",
    "toast.downloaded": "\u0421\u043A\u0430\u0447\u0430\u043D\u043E: {name}",
    "toast.failed": "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u043D\u0435 \u0443\u0434\u0430\u043B\u0441\u044F",
    "toast.regrant": "\u041D\u0443\u0436\u0435\u043D \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u043F\u0430\u043F\u043A\u0435 \u2014 \u043D\u0430\u0436\u043C\u0438 \u043A\u043D\u043E\u043F\u043A\u0443 \u043F\u0430\u043F\u043A\u0438 \u043D\u0430 \u043F\u0430\u043D\u0435\u043B\u0438",
    "toast.queueFull": "\u041F\u0430\u043F\u043A\u0430 \u0435\u0449\u0451 \u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u0430, \u0430 \u044D\u043A\u0441\u043F\u043E\u0440\u0442 \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043E\u043B\u044C\u0448\u043E\u0439, \u0447\u0442\u043E\u0431\u044B \u0434\u0435\u0440\u0436\u0430\u0442\u044C \u0435\u0433\u043E \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u0438, \u2014 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u043B\u0438 \u0432 \xAB\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438\xBB",
    "toast.incompleteDom": "\u044D\u043A\u0441\u043F\u043E\u0440\u0442 \u043C\u043E\u0436\u0435\u0442 \u0431\u044B\u0442\u044C \u043D\u0435\u043F\u043E\u043B\u043D\u044B\u043C: API \u0447\u0430\u0442\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E, \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \u0442\u043E\u043B\u044C\u043A\u043E \u0442\u043E, \u0447\u0442\u043E \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u043E \u043D\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435",
    "toast.incompleteApi": "\u044D\u043A\u0441\u043F\u043E\u0440\u0442 \u043C\u043E\u0436\u0435\u0442 \u0431\u044B\u0442\u044C \u043D\u0435\u043F\u043E\u043B\u043D\u044B\u043C: {detail}",
    "toast.incompleteMissing": "\u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0439: {count}",
    "toast.incompleteCap": "\u0447\u0430\u0442 \u0434\u043B\u0438\u043D\u043D\u0435\u0435 \u043B\u0438\u043C\u0438\u0442\u0430 \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430",
    "toast.incompletePage": "\u0447\u0430\u0441\u0442\u044C \u0447\u0430\u0442\u0430 \u043D\u0435 \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u043B\u0430\u0441\u044C",
    "toast.incompleteGenerating": "\u043E\u0442\u0432\u0435\u0442 \u0435\u0449\u0451 \u0433\u0435\u043D\u0435\u0440\u0438\u0440\u0443\u0435\u0442\u0441\u044F \u0438 \u043F\u043E\u043A\u0430 \u043D\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D",
    "toast.noteDangling": "\u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0439 \u0431\u0435\u0437 \u043E\u0442\u0432\u0435\u0442\u0430: {count} (\u0433\u0435\u043D\u0435\u0440\u0430\u0446\u0438\u044E \u043E\u0442\u043C\u0435\u043D\u0438\u043B\u0438, JanitorAI \u043D\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442 \u0447\u0430\u0441\u0442\u0438\u0447\u043D\u044B\u0439 \u043E\u0442\u0432\u0435\u0442)",
    "toast.downloadedNotFolder": "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \u0432 \xAB\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438\xBB, \u0430 \u041D\u0415 \u0432 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u0443\u044E \u043F\u0430\u043F\u043A\u0443: {name}",
    "toast.apiOnlyFailed": "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u043D\u0435 \u0443\u0434\u0430\u043B\u0441\u044F: API \u0447\u0430\u0442\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E (\u0432\u043E\u0439\u0434\u0438 \u0437\u0430\u043D\u043E\u0432\u043E \u0438\u043B\u0438 \u043F\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u0438 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443)",
    "bar.folder": "\u041F\u0430\u043F\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F",
    "bar.folder.regrant": "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u043F\u0430\u043F\u043A\u0435",
    "bar.folder.set": "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u043F\u0430\u043F\u043A\u0443",
    "toast.empty": "\u041F\u043E\u043A\u0430 \u043D\u0435\u0447\u0435\u0433\u043E \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
    "toast.saving": "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435\u2026",
    "toast.cancelled": "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u043E\u0442\u043C\u0435\u043D\u0451\u043D",
    "toast.copyPath": "\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043F\u0443\u0442\u044C",
    "toast.pathCopied": "\u041F\u0443\u0442\u044C \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D: {path}",
    "toast.showInFolder": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0432 Finder",
    "toast.filesUnavailable": "\u0432\u043B\u043E\u0436\u0435\u043D\u0438\u0439 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E: {count}",
    "bar.shift.rebind": "\u043D\u043E\u0432\u0430\u044F \u043F\u0430\u043F\u043A\u0430 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    "bar.shift.saveAs": "\u0441\u043F\u0440\u043E\u0441\u0438\u0442\u044C, \u043A\u0443\u0434\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C",
    "btn.generate": "\u0421\u043E\u0437\u0434\u0430\u0442\u044C",
    "btn.rotate": "\u0421\u043C\u0435\u043D\u0438\u0442\u044C",
    "btn.copy": "\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
    "btn.updateLabel": "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C",
    "btn.updateConfig": "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u043A\u043E\u043D\u0444\u0438\u0433\u0443\u0440\u0430\u0446\u0438\u044E",
    "btn.continue": "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C",
    "btn.acceptTos": "\u041F\u0440\u0438\u043D\u044F\u0442\u044C \u0438 \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C",
    "btn.showExportSettings": "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430",
    "btn.hideExportSettings": "\u0421\u043A\u0440\u044B\u0442\u044C \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430",
    "btn.chooseFolder": "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u043F\u0430\u043F\u043A\u0443",
    "btn.changeFolder": "\u0421\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u0430\u043F\u043A\u0443",
    "btn.forgetFolder": "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C",
    "btn.showAdvanced": "\u0420\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u043D\u044B\u0435",
    "btn.hideAdvanced": "\u0421\u043A\u0440\u044B\u0442\u044C \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u043D\u044B\u0435",
    "test.connection": "\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435",
    "test.ping": "Ping",
    "test.ok": "OK \xB7 \u043F\u0440\u043E\u0439\u0434\u0435\u043D\u043E",
    "test.fail": "\u041E\u0448\u0438\u0431\u043A\u0430",
    "test.testing": "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430\u2026",
    "test.pinging": "Ping\u2026",
    "key.generated": "\u041A\u043B\u044E\u0447 \u0441\u043E\u0437\u0434\u0430\u043D",
    "key.generateFailed": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0437\u0434\u0430\u0442\u044C \u043A\u043B\u044E\u0447",
    "key.copied": "\u041A\u043B\u044E\u0447 \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D",
    "key.copyFailed": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
    "key.placeholder": "\u0421\u0433\u0435\u043D\u0435\u0440\u0438\u0440\u0443\u0439\u0442\u0435 \u0442\u043E\u043A\u0435\u043D ceb_\u2026",
    "key.hint": "\u0421\u043C. README: ceb_ \u043D\u0430 \u0431\u0440\u0430\u0443\u0437\u0435\u0440; \u0440\u043E\u0442\u0430\u0446\u0438\u044F \u0441\u0431\u0440\u0430\u0441\u044B\u0432\u0430\u0435\u0442 \u0441\u0442\u0430\u0440\u044B\u0435 \u043A\u043B\u044E\u0447\u0438.",
    "key.hintId": "Id:",
    "browser.hint": "\u041D\u0430 \u043F\u0440\u043E\u0444\u0438\u043B\u044C Chrome \u2014 \u0441\u043C. \u0434\u0430\u0448\u0431\u043E\u0440\u0434 Browsers.",
    "browser.labelUpdated": "\u041C\u0435\u0442\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430 \u0438 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0430 \u043D\u0430 \u0441\u0435\u0440\u0432\u0435\u0440",
    "browser.labelUpdateFailed": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u043C\u0435\u0442\u043A\u0443",
    "browser.configUpdated": "\u041A\u043E\u043D\u0444\u0438\u0433\u0443\u0440\u0430\u0446\u0438\u044F \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430 \u0438 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0430 \u043D\u0430 \u0441\u0435\u0440\u0432\u0435\u0440",
    "browser.configUpdateFailed": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u043A\u043E\u043D\u0444\u0438\u0433\u0443\u0440\u0430\u0446\u0438\u044E",
    "tos.title": "\u0423\u0441\u043B\u043E\u0432\u0438\u044F \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u0438\u044F \u0438 \u043F\u0440\u0435\u0434\u0443\u043F\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u0435 \u043E \u0440\u0438\u0441\u043A\u0430\u0445",
    "tos.lead": "\u041F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430, \u043E\u0437\u043D\u0430\u043A\u043E\u043C\u044C\u0442\u0435\u0441\u044C \u0438 \u043F\u0440\u0438\u043C\u0438\u0442\u0435 \u0443\u0441\u043B\u043E\u0432\u0438\u044F \u043F\u0435\u0440\u0435\u0434 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u0438\u0435\u043C Chat Export:",
    "tos.1": "\u041F\u0440\u043E\u0433\u0440\u0430\u043C\u043C\u043D\u043E\u0435 \u043E\u0431\u0435\u0441\u043F\u0435\u0447\u0435\u043D\u0438\u0435 \u0441 \u043E\u0442\u043A\u0440\u044B\u0442\u044B\u043C \u0438\u0441\u0445\u043E\u0434\u043D\u044B\u043C \u043A\u043E\u0434\u043E\u043C \u043F\u0440\u0435\u0434\u043E\u0441\u0442\u0430\u0432\u043B\u044F\u0435\u0442\u0441\u044F \xAB\u041A\u0410\u041A \u0415\u0421\u0422\u042C\xBB (AS IS) \u043F\u043E \u043B\u0438\u0446\u0435\u043D\u0437\u0438\u0438 MIT \u0431\u0435\u0437 \u043A\u0430\u043A\u0438\u0445-\u043B\u0438\u0431\u043E \u0433\u0430\u0440\u0430\u043D\u0442\u0438\u0439.",
    "tos.2": "\u0420\u0438\u0441\u043A \u0431\u043B\u043E\u043A\u0438\u0440\u043E\u0432\u043A\u0438 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 \u0438 \u043F\u0440\u0430\u0432\u0438\u043B \u0441\u0435\u0440\u0432\u0438\u0441\u043E\u0432 (ToS): Chat Export \u0432\u0437\u0430\u0438\u043C\u043E\u0434\u0435\u0439\u0441\u0442\u0432\u0443\u0435\u0442 \u0441 \u0432\u0435\u0431-\u0438\u043D\u0442\u0435\u0440\u0444\u0435\u0439\u0441\u0430\u043C\u0438 \u0438 \u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u043C\u0438 API \u0441\u0442\u0440\u0430\u043D\u0438\u0446 \u0432 \u0432\u0430\u0448\u0435\u0439 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0439 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u043D\u043E\u0439 \u0441\u0435\u0441\u0441\u0438\u0438. \u041C\u044B \u043D\u0435 \u0433\u0430\u0440\u0430\u043D\u0442\u0438\u0440\u0443\u0435\u043C, \u0447\u0442\u043E \u0440\u0430\u0437\u0431\u043E\u0440 DOM, \u0437\u0430\u043F\u0440\u043E\u0441\u044B \u043A \u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u043C API \u0438\u043B\u0438 \u0447\u0430\u0441\u0442\u044B\u0439 \u044D\u043A\u0441\u043F\u043E\u0440\u0442 \u043D\u0435 \u0431\u0443\u0434\u0443\u0442 \u0440\u0430\u0441\u0446\u0435\u043D\u0435\u043D\u044B \u043F\u0440\u043E\u0432\u0430\u0439\u0434\u0435\u0440\u0430\u043C\u0438 \u043A\u0430\u043A \u043D\u0430\u0440\u0443\u0448\u0435\u043D\u0438\u0435 \u0438\u0445 \u043F\u0440\u0430\u0432\u0438\u043B (Terms of Service) \u0438 \u043D\u0435 \u043F\u0440\u0438\u0432\u0435\u0434\u0443\u0442 \u043A \u043B\u0438\u043C\u0438\u0442\u0430\u043C (rate-limit), \u0432\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u043C \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u044F\u043C \u0438\u043B\u0438 \u0431\u043B\u043E\u043A\u0438\u0440\u043E\u0432\u043A\u0435 (\u0431\u0430\u043D\u0443) \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430. \u0412\u044B \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0435 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435 \u043D\u0430 \u0441\u0432\u043E\u0439 \u0441\u0442\u0440\u0430\u0445 \u0438 \u0440\u0438\u0441\u043A.",
    "tos.3": "\u041B\u043E\u043A\u0430\u043B\u044C\u043D\u043E\u0441\u0442\u044C \u0438 \u043F\u0440\u0438\u0432\u0430\u0442\u043D\u043E\u0441\u0442\u044C: \u0412\u0441\u0435 \u0444\u0430\u0439\u043B\u044B \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430 \u0444\u043E\u0440\u043C\u0438\u0440\u0443\u044E\u0442\u0441\u044F \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E \u0432 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435. \u0421\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435 \u0447\u0430\u0442\u043E\u0432, \u043F\u0430\u0440\u043E\u043B\u0438 \u0438 \u0442\u0435\u043B\u0435\u043C\u0435\u0442\u0440\u0438\u044F \u043D\u0438\u043A\u0443\u0434\u0430 \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0442\u0441\u044F.",
    "tos.4": "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0432\u0435\u0440\u0441\u0442\u043A\u0438 \u0441\u0430\u0439\u0442\u043E\u0432 \u043C\u043E\u0433\u0443\u0442 \u0432 \u043B\u044E\u0431\u043E\u0439 \u043C\u043E\u043C\u0435\u043D\u0442 \u043D\u0430\u0440\u0443\u0448\u0438\u0442\u044C \u0440\u0430\u0431\u043E\u0442\u0443 \u043F\u0430\u0440\u0441\u0435\u0440\u0430. \u0415\u0441\u043B\u0438 \u0447\u0442\u043E-\u0442\u043E \u043F\u0435\u0440\u0435\u0441\u0442\u0430\u043B\u043E \u0440\u0430\u0431\u043E\u0442\u0430\u0442\u044C, \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u0438\u0448\u044C\u044E: https://github.com/svergio/chat-export-extension/issues",
    "tos.agree": "\u042F \u043F\u043E\u043D\u0438\u043C\u0430\u044E \u0440\u0438\u0441\u043A\u0438 \u0438 \u043F\u0440\u0438\u043D\u0438\u043C\u0430\u044E \u0443\u0441\u043B\u043E\u0432\u0438\u044F \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u0438\u044F",
    "faq.lead": "\u0423\u0441\u043B\u043E\u0432\u0438\u044F \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u043D\u043E\u0433\u043E \u0440\u0435\u0436\u0438\u043C\u0430 (\u043B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0439 MCP-\u0448\u043B\u044E\u0437 \u0438 \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0437\u0430\u0446\u0438\u044F \u0430\u0433\u0435\u043D\u0442\u0430\u043C\u0438):",
    "faq.agree": "\u042F \u043F\u043E\u043D\u0438\u043C\u0430\u044E \u0440\u0438\u0441\u043A\u0438 \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0437\u0430\u0446\u0438\u0438 \u0438 \u043F\u0440\u0438\u043D\u0438\u043C\u0430\u044E \u0443\u0441\u043B\u043E\u0432\u0438\u044F \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u043D\u043E\u0433\u043E \u0440\u0435\u0436\u0438\u043C\u0430",
    "faq.1": "\u0412\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E\u0433\u043E MCP-\u0448\u043B\u044E\u0437\u0430 \u043F\u043E\u0437\u0432\u043E\u043B\u044F\u0435\u0442 \u0432\u043D\u0435\u0448\u043D\u0438\u043C \u0418\u0418-\u0430\u0433\u0435\u043D\u0442\u0430\u043C (Cursor, Claude Desktop, \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u043C \u0430\u0433\u0435\u043D\u0442\u0430\u043C \u0447\u0435\u0440\u0435\u0437 LangChain \u0438 \u0434\u0440\u0443\u0433\u0438\u043C MCP-\u043A\u043B\u0438\u0435\u043D\u0442\u0430\u043C), \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D\u043D\u044B\u043C \u043A 127.0.0.1, \u043F\u043E\u043B\u0443\u0447\u0430\u0442\u044C \u0441\u043F\u0438\u0441\u043A\u0438 \u0447\u0430\u0442\u043E\u0432, \u0447\u0438\u0442\u0430\u0442\u044C, \u0441\u043E\u0437\u0434\u0430\u0432\u0430\u0442\u044C, \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0442\u044C \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u044F \u0438 (\u0435\u0441\u043B\u0438 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u043E) \u0443\u0434\u0430\u043B\u044F\u0442\u044C \u0447\u0430\u0442\u044B \u0432 \u0432\u0430\u0448\u0438\u0445 \u043E\u0442\u043A\u0440\u044B\u0442\u044B\u0445 \u0432\u043A\u043B\u0430\u0434\u043A\u0430\u0445.",
    "faq.2": "\u041F\u043E\u0432\u044B\u0448\u0435\u043D\u043D\u044B\u0439 \u0440\u0438\u0441\u043A \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u0439 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430: \u0410\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0430 \u043F\u0440\u043E\u043C\u043F\u0442\u043E\u0432 (chat_ask / chats_create) \u0438 \u043F\u0430\u043A\u0435\u0442\u043D\u044B\u0435 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0438 \u0432\u044B\u043F\u043E\u043B\u043D\u044F\u044E\u0442\u0441\u044F \u043E\u0442 \u043B\u0438\u0446\u0430 \u0432\u0430\u0448\u0435\u0439 \u0443\u0447\u0435\u0442\u043D\u043E\u0439 \u0437\u0430\u043F\u0438\u0441\u0438 \u0438 \u043D\u0435\u0441\u0443\u0442 \u043F\u043E\u0432\u044B\u0448\u0435\u043D\u043D\u044B\u0439 \u0440\u0438\u0441\u043A \u0441\u0440\u0430\u0431\u0430\u0442\u044B\u0432\u0430\u043D\u0438\u044F \u0430\u043D\u0442\u0438\u0444\u0440\u043E\u0434-\u0441\u0438\u0441\u0442\u0435\u043C, \u043A\u0430\u043F\u0447\u0438 \u0438\u043B\u0438 \u0431\u0430\u043D\u0430 \u0441\u043E \u0441\u0442\u043E\u0440\u043E\u043D\u044B \u043F\u0440\u043E\u0432\u0430\u0439\u0434\u0435\u0440\u043E\u0432.",
    "faq.3": "\u0422\u043E\u043B\u044C\u043A\u043E \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0439 \u043A\u043E\u043D\u0442\u0443\u0440: \u041E\u0431\u043C\u0435\u043D \u043C\u0435\u0436\u0434\u0443 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435\u043C \u0438 \u0441\u0435\u0440\u0432\u0435\u0440\u043E\u043C \u0438\u0434\u0435\u0442 \u0441\u0442\u0440\u043E\u0433\u043E \u0447\u0435\u0440\u0435\u0437 127.0.0.1 \u043F\u043E \u0438\u043D\u0434\u0438\u0432\u0438\u0434\u0443\u0430\u043B\u044C\u043D\u044B\u043C \u0442\u043E\u043A\u0435\u043D\u0430\u043C ceb_. \u041F\u0430\u0440\u043E\u043B\u0438 \u0438 cookies \u0441\u0430\u0439\u0442\u043E\u0432 \u043D\u0435 \u0438\u0437\u0432\u043B\u0435\u043A\u0430\u044E\u0442\u0441\u044F \u0438 \u043D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u044E\u0442\u0441\u044F \u0430\u0433\u0435\u043D\u0442\u0443.",
    "faq.4": "\u041A\u043E\u043D\u0442\u0440\u043E\u043B\u044C \u043F\u0440\u0430\u0432: \u0421\u043E\u0437\u0434\u0430\u043D\u0438\u0435 \u0438 \u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0443 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0439 \u043C\u043E\u0436\u043D\u043E \u043E\u0442\u043A\u043B\u044E\u0447\u0438\u0442\u044C, \u0430 \u0443\u0434\u0430\u043B\u0435\u043D\u0438\u0435 \u0447\u0430\u0442\u043E\u0432 \u0438 \u043F\u0440\u043E\u0435\u043A\u0442\u043E\u0432 \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u043E \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E \u0438 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u044F\u0432\u043D\u043E\u0433\u043E \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F.",
    "faq.5": "\u0412\u044B \u043D\u0435\u0441\u0435\u0442\u0435 \u043F\u043E\u043B\u043D\u0443\u044E \u043E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043D\u043D\u043E\u0441\u0442\u044C \u0437\u0430 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043D\u044B\u0445 \u0430\u0433\u0435\u043D\u0442\u043E\u0432 \u0438 \u0441\u043E\u0431\u043B\u044E\u0434\u0435\u043D\u0438\u0435 \u043F\u0440\u0430\u0432\u0438\u043B \u0441\u0435\u0440\u0432\u0438\u0441\u043E\u0432 (ToS). \u041F\u041E \u043F\u0440\u0435\u0434\u043E\u0441\u0442\u0430\u0432\u043B\u044F\u0435\u0442\u0441\u044F \xAB\u041A\u0410\u041A \u0415\u0421\u0422\u042C\xBB \u0431\u0435\u0437 \u043E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043D\u043D\u043E\u0441\u0442\u0438 \u0440\u0430\u0437\u0440\u0430\u0431\u043E\u0442\u0447\u0438\u043A\u043E\u0432.",
    "faq.6": "\u0415\u0441\u043B\u0438 \u0430\u0434\u0430\u043F\u0442\u0435\u0440 \u0438\u043B\u0438 RPC-\u043A\u043E\u043C\u0430\u043D\u0434\u0430 \u0441\u043B\u043E\u043C\u0430\u043B\u0438\u0441\u044C \u043F\u043E\u0441\u043B\u0435 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0441\u0430\u0439\u0442\u0430, \u0441\u043E\u043E\u0431\u0449\u0438\u0442\u0435 \u0432 \u0438\u0448\u044C\u044E: https://github.com/svergio/chat-export-extension/issues",
    "folderPage.title": "Chat Export \u2014 \u043F\u0430\u043F\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F",
    "folderPage.pick": "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u043F\u0430\u043F\u043A\u0443",
    "folderPage.grant": "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u0434\u043E\u0441\u0442\u0443\u043F \u043A \xAB{name}\xBB",
    "folderPage.saved": "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \u0432 \xAB{name}\xBB",
    "folderPage.cancelled": "\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E. \u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E.",
    "folderPage.hint": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u043B\u0438 \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043F\u043E\u0434\u043F\u0430\u043F\u043A\u0443, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438/Chat Export. Chrome \u043D\u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0430\u0435\u0442 \u0432\u044B\u0431\u0440\u0430\u0442\u044C \u0441\u0430\u043C\u0438 \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438, \u0420\u0430\u0431\u043E\u0447\u0438\u0439 \u0441\u0442\u043E\u043B \u0438\u043B\u0438 \u0414\u043E\u043A\u0443\u043C\u0435\u043D\u0442\u044B.",
    "folderPage.pending": "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0441\u044F \u0441\u0440\u0430\u0437\u0443 \u043F\u043E\u0441\u043B\u0435 \u0432\u044B\u0431\u043E\u0440\u0430 \u043F\u0430\u043F\u043A\u0438.",
    "folderPage.notPicked": "\u041F\u0430\u043F\u043A\u0430 \u043F\u043E\u043A\u0430 \u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u0430. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u043E\u0434\u043F\u0430\u043F\u043A\u0443 \u0438 \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0441\u043D\u043E\u0432\u0430.",
    "folderPage.cancel": "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u044D\u043A\u0441\u043F\u043E\u0440\u0442",
    "folderPage.pendingMany": "\u042D\u043A\u0441\u043F\u043E\u0440\u0442\u043E\u0432 \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u0438: {count}. \u0421\u043E\u0445\u0440\u0430\u043D\u0438\u043C \u0441\u0440\u0430\u0437\u0443 \u043F\u043E\u0441\u043B\u0435 \u0432\u044B\u0431\u043E\u0440\u0430 \u043F\u0430\u043F\u043A\u0438.",
    "folderPage.savedMany": "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u043E\u0432: {count} \u0432 \xAB{name}\xBB",
    "onboarding.docTitle": "Chat Export \u2014 \u0434\u043E\u0431\u0440\u043E \u043F\u043E\u0436\u0430\u043B\u043E\u0432\u0430\u0442\u044C",
    "onboarding.title": "\u0421\u043F\u0430\u0441\u0438\u0431\u043E \u0437\u0430 \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0443 Chat Export!",
    "onboarding.lead": "\u0427\u0430\u0442\u044B \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u044E\u0442\u0441\u044F \u0444\u0430\u0439\u043B\u0430\u043C\u0438 \u043F\u0440\u044F\u043C\u043E \u0432 \u043F\u0430\u043F\u043A\u0443 \u043D\u0430 \u0432\u0430\u0448\u0435\u043C \u043A\u043E\u043C\u043F\u044C\u044E\u0442\u0435\u0440\u0435 \u2014 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0438\u043A\u0443\u0434\u0430 \u043D\u0435 \u0437\u0430\u0433\u0440\u0443\u0436\u0430\u0435\u0442\u0441\u044F.",
    "onboarding.stepFolder": "1. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u0430\u043F\u043A\u0443 \u0434\u043B\u044F \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430",
    "onboarding.folderNote": "\u041F\u0430\u043F\u043A\u0443 \u043C\u043E\u0436\u043D\u043E \u043F\u043E\u043C\u0435\u043D\u044F\u0442\u044C \u0432 \u043B\u044E\u0431\u043E\u0439 \u043C\u043E\u043C\u0435\u043D\u0442 \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u0445 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u044F. \u041F\u043E\u0441\u043B\u0435 \u043F\u0435\u0440\u0435\u0437\u0430\u043F\u0443\u0441\u043A\u0430 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430 Chrome \u043C\u043E\u0436\u0435\u0442 \u0441\u043D\u043E\u0432\u0430 \u043F\u043E\u043F\u0440\u043E\u0441\u0438\u0442\u044C \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u043F\u0430\u043F\u043A\u0435 \u2014 \u044D\u0442\u043E \u043D\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u043E.",
    "onboarding.picked": "\u041F\u0430\u043F\u043A\u0430 \xAB{name}\xBB \u0432\u044B\u0431\u0440\u0430\u043D\u0430.",
    "onboarding.stepRate": "2. \u041E\u0446\u0435\u043D\u0438\u0442\u0435 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435",
    "onboarding.rateNote": "\u0415\u0441\u043B\u0438 Chat Export \u0432\u0430\u043C \u043F\u043E\u043B\u0435\u0437\u0435\u043D, \u043F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430, \u043E\u0446\u0435\u043D\u0438\u0442\u0435 \u0435\u0433\u043E \u0432 Chrome Web Store \u2014 \u044D\u0442\u043E \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0442\u0435\u043B\u044C\u043D\u043E \u043F\u043E\u043C\u043E\u0433\u0430\u0435\u0442 \u043F\u0440\u043E\u0435\u043A\u0442\u0443.",
    "onboarding.rateCta": "\u041E\u0446\u0435\u043D\u0438\u0442\u044C \u0432 Chrome Web Store",
    "onboarding.stepHelp": "3. \u0412\u043E\u043F\u0440\u043E\u0441\u044B \u0438\u043B\u0438 \u0447\u0442\u043E-\u0442\u043E \u043D\u0435 \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442?",
    "onboarding.helpNote": "\u041D\u0430\u043F\u0438\u0448\u0438\u0442\u0435 \u0432 Discord \u0438 \u043F\u0440\u0438\u043B\u043E\u0436\u0438\u0442\u0435 \u0441\u043A\u0440\u0438\u043D\u0448\u043E\u0442 \u2014 \u043F\u043E\u043C\u043E\u0436\u0435\u043C.",
    "onboarding.helpCta": "\u0427\u0430\u0442 \u0432 Discord",
    "onboarding.linksTitle": "\u041F\u0440\u043E\u0435\u043A\u0442",
    "onboarding.github": "GitHub",
    "onboarding.issues": "\u0421\u043E\u043E\u0431\u0449\u0438\u0442\u044C \u043E \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u0435 (issues)",
    "onboarding.donate": "\u0414\u043E\u043D\u0430\u0442",
    "onboarding.note": "\u0424\u043E\u0440\u043C\u0430\u0442, \u0440\u0435\u0436\u0438\u043C \u043F\u0430\u043A\u0435\u0442\u0430 \u0438 \u043F\u0430\u043F\u043A\u0443 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u043C\u043E\u0436\u043D\u043E \u043F\u043E\u043C\u0435\u043D\u044F\u0442\u044C \u0432 \u043B\u044E\u0431\u043E\u0439 \u043C\u043E\u043C\u0435\u043D\u0442 \u0432 \u043F\u043E\u043F\u0430\u043F\u0435 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u044F \u2014 \u0437\u0430\u043A\u0440\u0435\u043F\u0438\u0442\u0435 \u0438\u043A\u043E\u043D\u043A\u0443 Chat Export \u043D\u0430 \u043F\u0430\u043D\u0435\u043B\u0438.",
    "onboarding.done": "\u0413\u043E\u0442\u043E\u0432\u043E",
    "onboarding.queueNote": "\u042D\u043A\u0441\u043F\u043E\u0440\u0442, \u043D\u0430\u0447\u0430\u0442\u044B\u0439 \u0434\u043E \u0432\u044B\u0431\u043E\u0440\u0430 \u043F\u0430\u043F\u043A\u0438, \u043F\u043E\u0434\u043E\u0436\u0434\u0451\u0442, \u043F\u043E\u043A\u0430 \u0432\u044B \u0435\u0451 \u043D\u0435 \u0432\u044B\u0431\u0435\u0440\u0435\u0442\u0435 \u0438\u043B\u0438 \u043D\u0435 \u0437\u0430\u043A\u0440\u043E\u0435\u0442\u0435 \u0431\u0440\u0430\u0443\u0437\u0435\u0440.",
    "onboarding.saveFailed": "\u042D\u043A\u0441\u043F\u043E\u0440\u0442\u043E\u0432 \u0435\u0449\u0451 \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u0438: {count}. {reason}",
    "onboarding.err.permission": "Chrome \u043D\u0435 \u0434\u0430\u043B \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u043F\u0430\u043F\u043A\u0435 \u2014 \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0435\u0449\u0451 \u0440\u0430\u0437 \u0438 \u0440\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u0435.",
    "onboarding.err.noFolder": "\u041F\u0430\u043F\u043A\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u2014 \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0435\u0451 \u0437\u0430\u043D\u043E\u0432\u043E.",
    "onboarding.err.write": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u0444\u0430\u0439\u043B \u2014 \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0435\u0449\u0451 \u0440\u0430\u0437."
  };

  // locales/LN_zh_CN.json
  var LN_zh_CN_default = {
    "app.title": "Chat Export",
    "app.titleServer": "Chat Export Server",
    "app.loading": "\u52A0\u8F7D\u4E2D\u2026",
    "status.connected": "\u5DF2\u8FDE\u63A5",
    "status.offline": "\u79BB\u7EBF",
    "status.connecting": "\u6B63\u5728\u8FDE\u63A5\u2026",
    "status.auth_failed": "\u8BA4\u8BC1\u5931\u8D25",
    "label.style": "\u6837\u5F0F",
    "label.theme": "\u4E3B\u9898",
    "label.language": "\u8BED\u8A00",
    "label.server": "\u670D\u52A1\u5668",
    "label.gateway": "\u670D\u52A1\u5668\u7F51\u5173\uFF08MCP\uFF09",
    "label.host": "IP / \u4E3B\u673A",
    "label.port": "\u7AEF\u53E3",
    "label.apiKey": "API \u5BC6\u94A5\uFF08\u6B64\u6D4F\u89C8\u5668\uFF09",
    "label.gatewayToken": "\u6D4F\u89C8\u5668\u7F51\u5173\u4EE4\u724C\uFF08ceb_\u2026\uFF09",
    "label.permissions": "\u81EA\u52A8\u5316\u6743\u9650",
    "label.allowCreate": "\u5141\u8BB8\u521B\u5EFA\u548C\u53D1\u9001\u804A\u5929",
    "label.allowProjects": "\u5141\u8BB8\u7BA1\u7406\u9879\u76EE",
    "label.rpcTimeout": "\u64CD\u4F5C\u8D85\u65F6\uFF08\u79D2\uFF09",
    "label.browserLabel": "\u6D4F\u89C8\u5668\u540D\u79F0",
    "label.browserId": "\u6D4F\u89C8\u5668 ID\uFF08\u6BCF\u4E2A Chrome \u914D\u7F6E\u6587\u4EF6\uFF09",
    "label.platforms": "\u5E73\u53F0",
    "label.destructive": "\u5141\u8BB8\u5220\u9664\u804A\u5929\u548C\u9879\u76EE",
    "label.exportSchemas": "\u5BFC\u51FA\u67B6\u6784",
    "label.schemaDefault": "\u9ED8\u8BA4\u67B6\u6784",
    "label.schemaByFormat": "\u6309\u683C\u5F0F\u8BBE\u7F6E\u67B6\u6784",
    "label.schemaInherit": "\u4F7F\u7528\u9ED8\u8BA4\u503C",
    "label.saveFolder": "\u9ED8\u8BA4\u6587\u4EF6\u5939",
    "label.shiftMode": "Shift + \u5355\u51FB",
    "label.schemaPerFormat": "\u6309\u683C\u5F0F",
    "schema.inherit": "\u8DDF\u968F\u9ED8\u8BA4",
    "saveFolder.none": "\u672A\u9009\u62E9\uFF0C\u9996\u6B21\u4E0B\u8F7D\u65F6\u8BE2\u95EE",
    "saveFolder.prompt": "\u8BBF\u95EE\u6743\u9650\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u6062\u590D",
    "saveFolder.unsupported": "\u4E0D\u652F\u6301\uFF0C\u5C06\u6539\u7528 Chrome \u4E0B\u8F7D",
    "shiftMode.rebind": "\u9009\u62E9\u65B0\u7684\u9ED8\u8BA4\u6587\u4EF6\u5939",
    "shiftMode.saveAs": "\u8BE2\u95EE\u4FDD\u5B58\u4F4D\u7F6E\uFF08\u4EC5\u672C\u6B21\uFF09",
    "hint.shiftMode": "\u666E\u901A\u5355\u51FB\u4F1A\u76F4\u63A5\u4FDD\u5B58\u5230\u9ED8\u8BA4\u6587\u4EF6\u5939\uFF0C\u4E0D\u518D\u8BE2\u95EE\u3002",
    "schema.chat-export/1": "chat-export \u2014 1",
    "schema.sharegpt/1": "sharegpt \u2014 1",
    "schema.hint": "\u9875\u9762\u680F\u4E0A\u7684\u683C\u5F0F\u6309\u94AE\u4FDD\u6301\u4E0D\u53D8\u3002\u67B6\u6784\u51B3\u5B9A MD/JSON/YAML/HTML/PDF \u6587\u672C\u7684\u7ED3\u6784\u3002\u9ED8\u8BA4\u4E3A chat-export \u2014 1\u3002",
    "format.md": "Markdown",
    "format.yaml": "YAML",
    "format.json": "JSON",
    "format.html": "HTML",
    "format.pdf": "PDF",
    "label.tos": "\u6CD5\u5F8B\u58F0\u660E / \u4F7F\u7528\u6761\u6B3E",
    "label.faq": "\u9AD8\u7EA7\u6A21\u5F0F\u6761\u6B3E\u4E0E\u5E38\u89C1\u95EE\u9898",
    "label.donate": "\u652F\u6301\u672C\u9879\u76EE",
    "donate.hint": "\u53EF\u901A\u8FC7 DonationAlerts \u81EA\u613F\u6253\u8D4F",
    "label.on": "\u5F00",
    "label.off": "\u5173",
    "skin.auto": "\u81EA\u52A8\uFF08\u8DDF\u968F\u7F51\u7AD9\uFF09",
    "skin.chatgpt": "ChatGPT",
    "skin.grok": "Grok",
    "skin.grok-x": "X Grok",
    "skin.copilot": "Copilot",
    "skin.claude": "Claude",
    "skin.qwen": "Qwen",
    "skin.deepseek": "DeepSeek",
    "skin.perplexity": "Perplexity",
    "skin.kimi": "Kimi",
    "skin.zai": "Z.ai",
    "skin.minimax": "MiniMax",
    "skin.janitorai": "JanitorAI",
    "theme.auto": "\u8DDF\u968F\u7CFB\u7EDF",
    "theme.light": "\u6D45\u8272",
    "theme.dark": "\u6DF1\u8272",
    "lang.auto": "\u81EA\u52A8",
    "lang.en": "English",
    "lang.ru": "\u0420\u0443\u0441\u0441\u043A\u0438\u0439",
    "lang.zh_CN": "\u7B80\u4F53\u4E2D\u6587",
    "lang.es": "Espa\xF1ol",
    "platform.chatgpt": "ChatGPT",
    "platform.grok": "Grok",
    "platform.grok-x": "X Grok",
    "platform.copilot": "Copilot",
    "platform.claude": "Claude",
    "platform.qwen": "Qwen",
    "platform.deepseek": "DeepSeek",
    "platform.perplexity": "Perplexity",
    "platform.kimi": "Kimi",
    "platform.zai": "Z.ai",
    "platform.minimax": "MiniMax",
    "platform.janitorai": "JanitorAI",
    "section.exportSettings": "\u5BFC\u51FA\u8BBE\u7F6E",
    "bar.pack": "\u6253\u5305\u65B9\u5F0F",
    "bar.pack.folder": "\u6587\u4EF6\u5939",
    "bar.pack.zip": "ZIP",
    "bar.format": "\u5BFC\u51FA\u683C\u5F0F",
    "bar.download": "\u4E0B\u8F7D\u804A\u5929",
    "bar.dl.single": "\u4E0B\u8F7D {fmt}\u3002Shift\uFF1A{shiftHint}",
    "bar.dl.multi": "\u4E0B\u8F7D {fmt}\u3002Shift\uFF1A{shiftHint}",
    "toast.saved": "\u5DF2\u4FDD\u5B58\u5230\u201C{folder}\u201D\uFF1A{name}",
    "toast.downloaded": "\u5DF2\u4E0B\u8F7D\uFF1A{name}",
    "toast.failed": "\u5BFC\u51FA\u5931\u8D25",
    "toast.regrant": "\u9700\u8981\u6587\u4EF6\u5939\u8BBF\u95EE\u6743\u9650\uFF0C\u8BF7\u70B9\u51FB\u5BFC\u51FA\u680F\u4E0A\u7684\u6587\u4EF6\u5939\u6309\u94AE",
    "toast.queueFull": "\u5C1A\u672A\u9009\u62E9\u6587\u4EF6\u5939\uFF0C\u4E14\u6B64\u5BFC\u51FA\u8FC7\u5927\uFF0C\u65E0\u6CD5\u6392\u961F\u7B49\u5F85\uFF0C\u5DF2\u6539\u4E3A\u4FDD\u5B58\u5230\u201C\u4E0B\u8F7D\u201D",
    "toast.incompleteDom": "\u5BFC\u51FA\u53EF\u80FD\u4E0D\u5B8C\u6574\uFF1A\u804A\u5929 API \u4E0D\u53EF\u7528\uFF0C\u4EC5\u4FDD\u5B58\u4E86\u9875\u9762\u4E0A\u5DF2\u52A0\u8F7D\u7684\u5185\u5BB9",
    "toast.incompleteApi": "\u5BFC\u51FA\u53EF\u80FD\u4E0D\u5B8C\u6574\uFF1A{detail}",
    "toast.incompleteMissing": "\u6709 {count} \u6761\u6D88\u606F\u65E0\u6CD5\u52A0\u8F7D",
    "toast.incompleteCap": "\u804A\u5929\u957F\u5EA6\u8D85\u51FA\u5BFC\u51FA\u4E0A\u9650",
    "toast.incompletePage": "\u90E8\u5206\u804A\u5929\u5185\u5BB9\u65E0\u6CD5\u52A0\u8F7D",
    "toast.incompleteGenerating": "\u4ECD\u5728\u751F\u6210\u4E2D\u7684\u56DE\u590D\u5C1A\u672A\u4FDD\u5B58",
    "toast.noteDangling": "{count} \u6761\u6D88\u606F\u6CA1\u6709\u56DE\u590D\uFF08\u751F\u6210\u5DF2\u53D6\u6D88\uFF1BJanitorAI \u4E0D\u4F1A\u4FDD\u5B58\u672A\u5B8C\u6210\u7684\u56DE\u590D\uFF09",
    "toast.downloadedNotFolder": "\u5DF2\u4FDD\u5B58\u5230\u201C\u4E0B\u8F7D\u201D\uFF0C\u800C\u4E0D\u662F\u60A8\u9009\u62E9\u7684\u6587\u4EF6\u5939\uFF1A{name}",
    "toast.apiOnlyFailed": "\u5BFC\u51FA\u5931\u8D25\uFF1A\u804A\u5929 API \u4E0D\u53EF\u7528\uFF08\u8BF7\u91CD\u65B0\u767B\u5F55\u6216\u5237\u65B0\u9875\u9762\uFF09",
    "bar.folder": "\u4FDD\u5B58\u6587\u4EF6\u5939",
    "bar.folder.regrant": "\u6062\u590D\u6587\u4EF6\u5939\u8BBF\u95EE\u6743\u9650",
    "bar.folder.set": "\u8BBE\u7F6E\u6587\u4EF6\u5939",
    "toast.empty": "\u6682\u65E0\u53EF\u5BFC\u51FA\u7684\u5185\u5BB9",
    "toast.saving": "\u6B63\u5728\u4FDD\u5B58\u2026",
    "toast.cancelled": "\u5DF2\u53D6\u6D88\u5BFC\u51FA",
    "toast.copyPath": "\u590D\u5236\u8DEF\u5F84",
    "toast.pathCopied": "\u5DF2\u590D\u5236\u8DEF\u5F84\uFF1A{path}",
    "toast.showInFolder": "\u5728\u8BBF\u8FBE\u4E2D\u663E\u793A",
    "toast.filesUnavailable": "{count} \u4E2A\u9644\u4EF6\u4E0D\u53EF\u7528",
    "bar.shift.rebind": "\u65B0\u7684\u9ED8\u8BA4\u6587\u4EF6\u5939",
    "bar.shift.saveAs": "\u8BE2\u95EE\u4FDD\u5B58\u4F4D\u7F6E",
    "btn.generate": "\u751F\u6210",
    "btn.rotate": "\u8F6E\u6362",
    "btn.copy": "\u590D\u5236",
    "btn.updateLabel": "\u66F4\u65B0",
    "btn.updateConfig": "\u66F4\u65B0\u914D\u7F6E",
    "btn.continue": "\u7EE7\u7EED",
    "btn.acceptTos": "\u63A5\u53D7\u5E76\u7EE7\u7EED",
    "btn.showExportSettings": "\u5BFC\u51FA\u8BBE\u7F6E",
    "btn.hideExportSettings": "\u9690\u85CF\u5BFC\u51FA\u8BBE\u7F6E",
    "btn.chooseFolder": "\u9009\u62E9\u6587\u4EF6\u5939",
    "btn.changeFolder": "\u66F4\u6539\u6587\u4EF6\u5939",
    "btn.forgetFolder": "\u6E05\u9664",
    "btn.showAdvanced": "\u9AD8\u7EA7",
    "btn.hideAdvanced": "\u9690\u85CF\u9AD8\u7EA7\u8BBE\u7F6E",
    "test.connection": "\u6D4B\u8BD5\u8FDE\u63A5",
    "test.ping": "Ping",
    "test.ok": "OK \xB7 \u901A\u8FC7",
    "test.fail": "\u5931\u8D25",
    "test.testing": "\u6B63\u5728\u6D4B\u8BD5\u2026",
    "test.pinging": "\u6B63\u5728 Ping\u2026",
    "key.generated": "\u5BC6\u94A5\u5DF2\u751F\u6210",
    "key.generateFailed": "\u5BC6\u94A5\u751F\u6210\u5931\u8D25",
    "key.copied": "\u5BC6\u94A5\u5DF2\u590D\u5236",
    "key.copyFailed": "\u590D\u5236\u5931\u8D25",
    "key.placeholder": "\u751F\u6210 ceb_ \u4EE4\u724C\u2026",
    "key.hint": "\u53C2\u89C1 README\uFF1A\u6BCF\u4E2A\u6D4F\u89C8\u5668\u4E00\u4E2A ceb_\uFF1B\u8F6E\u6362\u540E\u65E7\u5BC6\u94A5\u5C06\u5931\u6548\u3002",
    "key.hintId": "ID\uFF1A",
    "browser.hint": "\u6BCF\u4E2A Chrome \u914D\u7F6E\u6587\u4EF6\u4E00\u4E2A\uFF0C\u89C1\u63A7\u5236\u53F0\u4E2D\u7684 Browsers\u3002",
    "browser.labelUpdated": "\u540D\u79F0\u5DF2\u4FDD\u5B58\u5E76\u53D1\u9001\u5230\u670D\u52A1\u5668",
    "browser.labelUpdateFailed": "\u65E0\u6CD5\u66F4\u65B0\u540D\u79F0",
    "browser.configUpdated": "\u914D\u7F6E\u5DF2\u4FDD\u5B58\u5E76\u53D1\u9001\u5230\u670D\u52A1\u5668",
    "browser.configUpdateFailed": "\u65E0\u6CD5\u66F4\u65B0\u914D\u7F6E",
    "tos.title": "\u4F7F\u7528\u6761\u6B3E\u4E0E\u98CE\u9669\u58F0\u660E",
    "tos.lead": "\u4F7F\u7528 Chat Export \u524D\uFF0C\u8BF7\u9605\u8BFB\u5E76\u63A5\u53D7\u4EE5\u4E0B\u6761\u6B3E\uFF1A",
    "tos.1": "\u672C\u8F6F\u4EF6\u4E3A\u5F00\u6E90\u8F6F\u4EF6\uFF0C\u4F9D\u636E MIT License \u6309\u201C\u539F\u6837\u201D\uFF08AS IS\uFF09\u63D0\u4F9B\uFF0C\u4E0D\u9644\u5E26\u4EFB\u4F55\u5F62\u5F0F\u7684\u62C5\u4FDD\u3002",
    "tos.2": "\u8D26\u53F7\u4E0E\u670D\u52A1\u6761\u6B3E\u98CE\u9669\uFF1AChat Export \u4F1A\u5728\u60A8\u5DF2\u767B\u5F55\u7684\u6D4F\u89C8\u5668\u4F1A\u8BDD\u4E2D\u4E0E\u7B2C\u4E09\u65B9\u7F51\u9875\u754C\u9762\u53CA\u9875\u9762\u5185\u90E8 API \u4EA4\u4E92\u3002\u6211\u4EEC\u65E0\u6CD5\u4FDD\u8BC1 DOM \u6293\u53D6\u3001\u5185\u90E8 API \u8BF7\u6C42\u6216\u9AD8\u9891\u5BFC\u51FA\u4E0D\u4F1A\u8FDD\u53CD\u670D\u52A1\u63D0\u4F9B\u65B9\u7684\u670D\u52A1\u6761\u6B3E\uFF0C\u4E5F\u65E0\u6CD5\u4FDD\u8BC1\u4E0D\u4F1A\u5BFC\u81F4\u9650\u6D41\u3001\u4E34\u65F6\u5C01\u7981\u6216\u6C38\u4E45\u5C01\u53F7\u3002\u4F7F\u7528\u98CE\u9669\u7531\u60A8\u81EA\u884C\u627F\u62C5\u3002",
    "tos.3": "\u4EC5\u672C\u5730\u5904\u7406\uFF0C\u4FDD\u62A4\u9690\u79C1\uFF1A\u6240\u6709\u5BFC\u51FA\u5747\u5728\u60A8\u7684\u6D4F\u89C8\u5668\u672C\u5730\u751F\u6210\u3002\u4E0D\u4F1A\u5411\u4EFB\u4F55\u5916\u90E8\u670D\u52A1\u5668\u4F20\u8F93\u804A\u5929\u5185\u5BB9\u3001\u51ED\u636E\u6216\u5206\u6790\u6570\u636E\u3002",
    "tos.4": "\u670D\u52A1\u63D0\u4F9B\u65B9\u7684\u754C\u9762\u66F4\u65B0\u968F\u65F6\u53EF\u80FD\u5BFC\u81F4\u89E3\u6790\u5931\u6548\u3002\u5982\u679C\u67D0\u9879\u529F\u80FD\u505C\u6B62\u5DE5\u4F5C\uFF0C\u8BF7\u5728 https://github.com/svergio/chat-export-extension/issues \u63D0\u4EA4\u95EE\u9898\u3002",
    "tos.agree": "\u6211\u4E86\u89E3\u76F8\u5173\u98CE\u9669\u5E76\u540C\u610F\u4F7F\u7528\u6761\u6B3E",
    "faq.lead": "\u9AD8\u7EA7\u6A21\u5F0F\u6761\u6B3E\uFF08\u672C\u5730 MCP \u7F51\u5173\u4E0E\u667A\u80FD\u4F53\u81EA\u52A8\u5316\uFF09\uFF1A",
    "faq.agree": "\u6211\u4E86\u89E3\u81EA\u52A8\u5316\u98CE\u9669\u5E76\u540C\u610F\u9AD8\u7EA7\u6A21\u5F0F\u6761\u6B3E",
    "faq.1": "\u542F\u7528\u672C\u5730 MCP \u7F51\u5173\u540E\uFF0C\u8FDE\u63A5\u5230 127.0.0.1 \u7684\u5916\u90E8 AI \u667A\u80FD\u4F53\uFF08Cursor\u3001Claude Desktop\u3001\u57FA\u4E8E LangChain \u7684\u672C\u5730 LLM \u667A\u80FD\u4F53\u53CA\u5176\u4ED6 MCP \u5BA2\u6237\u7AEF\uFF09\u5C06\u80FD\u591F\u5728\u60A8\u5DF2\u767B\u5F55\u7684\u6D4F\u89C8\u5668\u6807\u7B7E\u9875\u4E2D\u5217\u51FA\u3001\u8BFB\u53D6\u3001\u521B\u5EFA\u3001\u53D1\u9001\u4EE5\u53CA\uFF08\u5982\u5DF2\u542F\u7528\uFF09\u5220\u9664\u804A\u5929\u3002",
    "faq.2": "\u8D26\u53F7\u53D7\u9650\u98CE\u9669\u66F4\u9AD8\uFF1A\u81EA\u52A8\u53D1\u9001\u63D0\u793A\u8BCD\uFF08chat_ask / chats_create\uFF09\u548C\u6279\u91CF\u64CD\u4F5C\u4F1A\u76F4\u63A5\u4F5C\u7528\u4E8E\u60A8\u6B63\u5728\u4F7F\u7528\u7684\u8D26\u53F7\uFF0C\u66F4\u5BB9\u6613\u89E6\u53D1\u670D\u52A1\u63D0\u4F9B\u65B9\u7684\u9650\u6D41\u3001\u9A8C\u8BC1\u7801\uFF08CAPTCHA\uFF09\u6216\u8D26\u53F7\u5C01\u7981\u3002",
    "faq.3": "\u4EC5\u9650\u672C\u5730\u56DE\u73AF\uFF1A\u6269\u5C55\u4E0E\u670D\u52A1\u5668\u4E4B\u95F4\u4E25\u683C\u901A\u8FC7 127.0.0.1 \u901A\u4FE1\uFF0C\u5E76\u4F7F\u7528\u6BCF\u4E2A\u6D4F\u89C8\u5668\u72EC\u7ACB\u7684 ceb_ \u4EE4\u724C\u3002\u7F51\u7AD9\u5BC6\u7801\u548C Cookie \u7EDD\u4E0D\u4F1A\u88AB\u63D0\u53D6\u6216\u53D1\u9001\u7ED9\u667A\u80FD\u4F53\u3002",
    "faq.4": "\u6743\u9650\u63A7\u5236\uFF1A\u521B\u5EFA/\u53D1\u9001\u804A\u5929\u53EF\u4EE5\u5173\u95ED\uFF1B\u7834\u574F\u6027\u64CD\u4F5C\uFF08\u5220\u9664\u804A\u5929\u6216\u9879\u76EE\uFF09\u9ED8\u8BA4\u7981\u7528\uFF0C\u4E14\u9700\u8981\u660E\u786E\u786E\u8BA4\u3002",
    "faq.5": "\u60A8\u987B\u5BF9\u5DF2\u8FDE\u63A5\u667A\u80FD\u4F53\u6267\u884C\u7684\u6240\u6709\u64CD\u4F5C\u4EE5\u53CA\u9075\u5B88\u670D\u52A1\u63D0\u4F9B\u65B9\u7684\u670D\u52A1\u6761\u6B3E\u72EC\u81EA\u627F\u62C5\u5168\u90E8\u8D23\u4EFB\u3002\u672C\u8F6F\u4EF6\u6309\u201C\u539F\u6837\u201D\uFF08AS IS\uFF09\u63D0\u4F9B\uFF0C\u4E0D\u627F\u62C5\u4EFB\u4F55\u8D23\u4EFB\u3002",
    "faq.6": "\u5982\u679C\u670D\u52A1\u63D0\u4F9B\u65B9\u66F4\u65B0\u540E\u67D0\u4E2A\u9002\u914D\u5668\u6216 RPC \u547D\u4EE4\u5931\u6548\uFF0C\u8BF7\u5728 https://github.com/svergio/chat-export-extension/issues \u63D0\u4EA4\u95EE\u9898\u3002",
    "folderPage.title": "Chat Export \u2014 \u4FDD\u5B58\u6587\u4EF6\u5939",
    "folderPage.pick": "\u9009\u62E9\u6587\u4EF6\u5939",
    "folderPage.grant": "\u6062\u590D\u5BF9\u201C{name}\u201D\u7684\u8BBF\u95EE\u6743\u9650",
    "folderPage.saved": "\u5DF2\u4FDD\u5B58\u5230\u201C{name}\u201D",
    "folderPage.cancelled": "\u5DF2\u53D6\u6D88\uFF0C\u672A\u4FDD\u5B58\u4EFB\u4F55\u5185\u5BB9\u3002",
    "folderPage.hint": "\u8BF7\u9009\u62E9\u6216\u65B0\u5EFA\u4E00\u4E2A\u5B50\u6587\u4EF6\u5939\uFF0C\u4F8B\u5982 \u4E0B\u8F7D/Chat Export\u3002Chrome \u4E0D\u5141\u8BB8\u76F4\u63A5\u9009\u62E9\u201C\u4E0B\u8F7D\u201D\u201C\u684C\u9762\u201D\u6216\u201C\u6587\u6863\u201D\u6587\u4EF6\u5939\u672C\u8EAB\u3002",
    "folderPage.pending": "\u9009\u62E9\u6587\u4EF6\u5939\u540E\uFF0C\u5BFC\u51FA\u5185\u5BB9\u5C06\u7ACB\u5373\u4FDD\u5B58\u3002",
    "folderPage.notPicked": "\u5C1A\u672A\u9009\u62E9\u6587\u4EF6\u5939\u3002\u8BF7\u9009\u62E9\u4E00\u4E2A\u5B50\u6587\u4EF6\u5939\u540E\u91CD\u8BD5\u3002",
    "folderPage.cancel": "\u53D6\u6D88\u5BFC\u51FA",
    "folderPage.pendingMany": "\u9009\u62E9\u6587\u4EF6\u5939\u540E\uFF0C{count} \u4E2A\u5BFC\u51FA\u5C06\u7ACB\u5373\u4FDD\u5B58\u3002",
    "folderPage.savedMany": "\u5DF2\u5C06 {count} \u4E2A\u5BFC\u51FA\u4FDD\u5B58\u5230\u201C{name}\u201D",
    "onboarding.docTitle": "Chat Export \u2014 \u6B22\u8FCE",
    "onboarding.title": "\u611F\u8C22\u60A8\u5B89\u88C5 Chat Export\uFF01",
    "onboarding.lead": "\u804A\u5929\u4F1A\u4EE5\u6587\u4EF6\u5F62\u5F0F\u76F4\u63A5\u4FDD\u5B58\u5230\u60A8\u7535\u8111\u4E0A\u7684\u6587\u4EF6\u5939\u4E2D\uFF0C\u4E0D\u4F1A\u4E0A\u4F20\u5230\u4EFB\u4F55\u5730\u65B9\u3002",
    "onboarding.stepFolder": "1. \u9009\u62E9\u5BFC\u51FA\u6587\u4EF6\u5939",
    "onboarding.folderNote": "\u60A8\u53EF\u4EE5\u968F\u65F6\u5728\u6269\u5C55\u8BBE\u7F6E\u4E2D\u66F4\u6539\u6587\u4EF6\u5939\u3002\u6D4F\u89C8\u5668\u91CD\u542F\u540E\uFF0CChrome \u53EF\u80FD\u4F1A\u518D\u6B21\u8981\u6C42\u60A8\u786E\u8BA4\u6587\u4EF6\u5939\u8BBF\u95EE\u6743\u9650\uFF0C\u8FD9\u5C5E\u4E8E\u6B63\u5E38\u73B0\u8C61\u3002",
    "onboarding.picked": "\u5DF2\u9009\u62E9\u6587\u4EF6\u5939\u201C{name}\u201D\u3002",
    "onboarding.stepRate": "2. \u4E3A\u6269\u5C55\u8BC4\u5206",
    "onboarding.rateNote": "\u5982\u679C Chat Export \u5BF9\u60A8\u6709\u5E2E\u52A9\uFF0C\u8BF7\u5728 Chrome Web Store \u4E0A\u4E3A\u5B83\u8BC4\u5206\uFF0C\u8FD9\u5BF9\u9879\u76EE\u5E2E\u52A9\u5F88\u5927\u3002",
    "onboarding.rateCta": "\u5728 Chrome Web Store \u8BC4\u5206",
    "onboarding.stepHelp": "3. \u6709\u7591\u95EE\u6216\u9047\u5230\u6545\u969C\uFF1F",
    "onboarding.helpNote": "\u8BF7\u5728 Discord \u7559\u8A00\u5E76\u9644\u4E0A\u622A\u56FE\uFF0C\u6211\u4EEC\u4F1A\u5E2E\u60A8\u89E3\u51B3\u3002",
    "onboarding.helpCta": "Discord \u804A\u5929",
    "onboarding.linksTitle": "\u9879\u76EE",
    "onboarding.github": "GitHub",
    "onboarding.issues": "\u95EE\u9898\u53CD\u9988\uFF08Issues\uFF09",
    "onboarding.donate": "\u6350\u52A9",
    "onboarding.note": "\u683C\u5F0F\u3001\u6253\u5305\u65B9\u5F0F\u548C\u4FDD\u5B58\u6587\u4EF6\u5939\u53EF\u968F\u65F6\u5728\u6269\u5C55\u5F39\u51FA\u7A97\u53E3\u4E2D\u66F4\u6539\uFF0C\u5EFA\u8BAE\u5C06 Chat Export \u56FE\u6807\u56FA\u5B9A\u5230\u5DE5\u5177\u680F\u3002",
    "onboarding.done": "\u5B8C\u6210",
    "onboarding.queueNote": "\u5728\u9009\u62E9\u6587\u4EF6\u5939\u4E4B\u524D\u5F00\u59CB\u7684\u5BFC\u51FA\u4F1A\u4E00\u76F4\u7B49\u5F85\uFF0C\u76F4\u5230\u60A8\u9009\u62E9\u6587\u4EF6\u5939\u6216\u5173\u95ED\u6D4F\u89C8\u5668\u3002",
    "onboarding.saveFailed": "\u4ECD\u5728\u7B49\u5F85\u7684\u5BFC\u51FA\uFF1A{count}\u3002{reason}",
    "onboarding.err.permission": "Chrome \u672A\u6388\u4E88\u6587\u4EF6\u5939\u8BBF\u95EE\u6743\u9650\uFF0C\u8BF7\u91CD\u8BD5\u5E76\u5141\u8BB8\u8BBF\u95EE\u3002",
    "onboarding.err.noFolder": "\u8BE5\u6587\u4EF6\u5939\u5DF2\u4E0D\u53EF\u7528\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002",
    "onboarding.err.write": "\u65E0\u6CD5\u5199\u5165\u6587\u4EF6\uFF0C\u8BF7\u91CD\u8BD5\u3002"
  };

  // locales/LN_es.json
  var LN_es_default = {
    "app.title": "Chat Export",
    "app.titleServer": "Chat Export Server",
    "app.loading": "Cargando\u2026",
    "status.connected": "Conectado",
    "status.offline": "Sin conexi\xF3n",
    "status.connecting": "Conectando\u2026",
    "status.auth_failed": "Error de autenticaci\xF3n",
    "label.style": "Estilo",
    "label.theme": "Tema",
    "label.language": "Idioma",
    "label.server": "Servidor",
    "label.gateway": "Gateway del servidor (MCP)",
    "label.host": "IP / Host",
    "label.port": "Puerto",
    "label.apiKey": "Clave API (este navegador)",
    "label.gatewayToken": "Token del navegador (ceb_\u2026)",
    "label.permissions": "Permisos de automatizaci\xF3n",
    "label.allowCreate": "Permitir crear y enviar chats",
    "label.allowProjects": "Permitir gestionar proyectos",
    "label.rpcTimeout": "Tiempo de espera (s)",
    "label.browserLabel": "Nombre del navegador",
    "label.browserId": "ID del navegador (perfil de Chrome)",
    "label.platforms": "Plataformas",
    "label.destructive": "Permitir eliminar chats y proyectos",
    "label.exportSchemas": "Esquemas de exportaci\xF3n",
    "label.schemaDefault": "Esquema por defecto",
    "label.schemaByFormat": "Esquema por formato",
    "label.schemaInherit": "Usar por defecto",
    "label.saveFolder": "Carpeta por defecto",
    "label.shiftMode": "Shift + clic",
    "label.schemaPerFormat": "Por formato",
    "schema.inherit": "Por defecto",
    "saveFolder.none": "Sin elegir: se preguntar\xE1 al descargar",
    "saveFolder.prompt": "Acceso caducado: restaurar",
    "saveFolder.unsupported": "No compatible: se usa Descargas de Chrome",
    "shiftMode.rebind": "Cambiar carpeta por defecto",
    "shiftMode.saveAs": "Preguntar d\xF3nde guardar (una vez)",
    "hint.shiftMode": "Un clic normal guarda sin preguntar en la carpeta por defecto.",
    "schema.chat-export/1": "chat-export \u2014 1",
    "schema.sharegpt/1": "sharegpt \u2014 1",
    "schema.hint": "Los formatos de la barra no cambian. El esquema define la estructura del texto MD/JSON/YAML/HTML/PDF. Por defecto: chat-export \u2014 1.",
    "format.md": "Markdown",
    "format.yaml": "YAML",
    "format.json": "JSON",
    "format.html": "HTML",
    "format.pdf": "PDF",
    "label.tos": "Legal / T\xE9rminos de uso",
    "label.faq": "Modo avanzado: t\xE9rminos y FAQ",
    "label.donate": "Apoyar el proyecto",
    "donate.hint": "Propina opcional v\xEDa DonationAlerts",
    "label.on": "S\xED",
    "label.off": "No",
    "skin.auto": "Auto (seg\xFAn el sitio)",
    "skin.chatgpt": "ChatGPT",
    "skin.grok": "Grok",
    "skin.grok-x": "X Grok",
    "skin.copilot": "Copilot",
    "skin.claude": "Claude",
    "skin.qwen": "Qwen",
    "skin.deepseek": "DeepSeek",
    "skin.perplexity": "Perplexity",
    "skin.kimi": "Kimi",
    "skin.zai": "Z.ai",
    "skin.minimax": "MiniMax",
    "skin.janitorai": "JanitorAI",
    "theme.auto": "Sistema",
    "theme.light": "Claro",
    "theme.dark": "Oscuro",
    "lang.auto": "Auto",
    "lang.en": "English",
    "lang.ru": "\u0420\u0443\u0441\u0441\u043A\u0438\u0439",
    "lang.zh_CN": "\u7B80\u4F53\u4E2D\u6587",
    "lang.es": "Espa\xF1ol",
    "platform.chatgpt": "ChatGPT",
    "platform.grok": "Grok",
    "platform.grok-x": "X Grok",
    "platform.copilot": "Copilot",
    "platform.claude": "Claude",
    "platform.qwen": "Qwen",
    "platform.deepseek": "DeepSeek",
    "platform.perplexity": "Perplexity",
    "platform.kimi": "Kimi",
    "platform.zai": "Z.ai",
    "platform.minimax": "MiniMax",
    "platform.janitorai": "JanitorAI",
    "section.exportSettings": "Ajustes de exportaci\xF3n",
    "bar.pack": "Empaquetado",
    "bar.pack.folder": "Carpeta",
    "bar.pack.zip": "ZIP",
    "bar.format": "Formato de salida",
    "bar.download": "Descargar chat",
    "bar.dl.single": "Descargar {fmt}. Shift: {shiftHint}",
    "bar.dl.multi": "Descargar {fmt}. Shift: {shiftHint}",
    "toast.saved": "Guardado en \xAB{folder}\xBB: {name}",
    "toast.downloaded": "Descargado: {name}",
    "toast.failed": "Error al exportar",
    "toast.regrant": "Falta acceso a la carpeta: haz clic en el bot\xF3n de carpeta de la barra",
    "toast.queueFull": "A\xFAn no hay carpeta y esta exportaci\xF3n es demasiado grande para esperar: se guard\xF3 en Descargas",
    "toast.incompleteDom": "exportaci\xF3n quiz\xE1 incompleta: la API del chat no estaba disponible y solo se guard\xF3 lo cargado en la p\xE1gina",
    "toast.incompleteApi": "exportaci\xF3n quiz\xE1 incompleta: {detail}",
    "toast.incompleteMissing": "no se pudieron cargar {count} mensajes",
    "toast.incompleteCap": "el chat supera el l\xEDmite de exportaci\xF3n",
    "toast.incompletePage": "no se pudo cargar parte del chat",
    "toast.incompleteGenerating": "la respuesta que a\xFAn se est\xE1 generando no se ha guardado",
    "toast.noteDangling": "{count} mensaje(s) sin respuesta (se cancel\xF3 la generaci\xF3n; JanitorAI no guarda respuestas parciales)",
    "toast.downloadedNotFolder": "Guardado en Descargas, NO en tu carpeta: {name}",
    "toast.apiOnlyFailed": "Error al exportar: la API del chat no est\xE1 disponible (vuelve a iniciar sesi\xF3n o recarga la p\xE1gina)",
    "bar.folder": "Carpeta destino",
    "bar.folder.regrant": "Restaurar acceso",
    "bar.folder.set": "Elegir carpeta",
    "toast.empty": "Nada que exportar a\xFAn",
    "toast.saving": "Guardando\u2026",
    "toast.cancelled": "Exportaci\xF3n cancelada",
    "toast.copyPath": "Copiar ruta",
    "toast.pathCopied": "Ruta copiada: {path}",
    "toast.showInFolder": "Mostrar en Finder",
    "toast.filesUnavailable": "{count} adjunto(s) no disponible(s)",
    "bar.shift.rebind": "nueva carpeta por defecto",
    "bar.shift.saveAs": "preguntar d\xF3nde guardar",
    "btn.generate": "Generar",
    "btn.rotate": "Rotar",
    "btn.copy": "Copiar",
    "btn.updateLabel": "Actualizar",
    "btn.updateConfig": "Actualizar configuraci\xF3n",
    "btn.continue": "Continuar",
    "btn.acceptTos": "Aceptar y continuar",
    "btn.showExportSettings": "Ajustes de exportaci\xF3n",
    "btn.hideExportSettings": "Ocultar ajustes",
    "btn.chooseFolder": "Elegir carpeta",
    "btn.changeFolder": "Cambiar carpeta",
    "btn.forgetFolder": "Olvidar",
    "btn.showAdvanced": "Avanzado",
    "btn.hideAdvanced": "Ocultar avanzado",
    "test.connection": "Probar conexi\xF3n",
    "test.ping": "Ping",
    "test.ok": "OK \xB7 correcto",
    "test.fail": "Error",
    "test.testing": "Probando\u2026",
    "test.pinging": "Ping\u2026",
    "key.generated": "Clave generada",
    "key.generateFailed": "Error al generar clave",
    "key.copied": "Clave copiada",
    "key.copyFailed": "Error al copiar",
    "key.placeholder": "Genera un token ceb_\u2026",
    "key.hint": "Ver README: un ceb_ por navegador; rotar invalida las claves anteriores.",
    "key.hintId": "ID:",
    "browser.hint": "Uno por perfil de Chrome; ver Browsers en el panel.",
    "browser.labelUpdated": "Nombre guardado y enviado al servidor",
    "browser.labelUpdateFailed": "No se pudo actualizar el nombre",
    "browser.configUpdated": "Configuraci\xF3n guardada y enviada al servidor",
    "browser.configUpdateFailed": "No se pudo actualizar la configuraci\xF3n",
    "tos.title": "T\xE9rminos de uso y aviso de riesgos",
    "tos.lead": "Lee y acepta antes de usar Chat Export:",
    "tos.1": 'Software de c\xF3digo abierto proporcionado "TAL CUAL" (AS IS) bajo la MIT License, sin garant\xEDa de ning\xFAn tipo.',
    "tos.2": "Riesgo para la cuenta y los T\xE9rminos de servicio: Chat Export interact\xFAa con interfaces web de terceros y API internas de las p\xE1ginas dentro de tu sesi\xF3n iniciada en el navegador. No podemos garantizar que la extracci\xF3n del DOM, las solicitudes a API internas o las exportaciones frecuentes no infrinjan los T\xE9rminos de servicio del proveedor ni provoquen limitaci\xF3n de solicitudes, suspensi\xF3n temporal o bloqueo permanente de la cuenta. \xDAsalo bajo tu propia responsabilidad.",
    "tos.3": "Privacidad, solo en local: todas las exportaciones se generan localmente en tu navegador. No se env\xEDa ning\xFAn contenido de chats, credenciales ni datos anal\xEDticos a servidores externos.",
    "tos.4": "Las actualizaciones de la interfaz del proveedor pueden romper el an\xE1lisis en cualquier momento. Si algo deja de funcionar, informa del problema en https://github.com/svergio/chat-export-extension/issues",
    "tos.agree": "Entiendo los riesgos y acepto los T\xE9rminos de uso",
    "faq.lead": "T\xE9rminos del modo avanzado (gateway MCP local y automatizaci\xF3n con agentes):",
    "faq.agree": "Entiendo los riesgos de la automatizaci\xF3n y acepto los t\xE9rminos del modo avanzado",
    "faq.1": "Al activar el gateway MCP local, los agentes de IA externos (Cursor, Claude Desktop, agentes LLM locales basados en LangChain y otros clientes MCP) conectados a 127.0.0.1 pueden listar, leer, crear, enviar y (si est\xE1 activado) eliminar chats en las pesta\xF1as del navegador donde tienes la sesi\xF3n iniciada.",
    "faq.2": "Mayor riesgo de restricci\xF3n de la cuenta: el env\xEDo autom\xE1tico de prompts (chat_ask / chats_create) y las operaciones por lotes act\xFAan directamente sobre tus cuentas reales y conllevan un riesgo elevado de l\xEDmites de solicitudes, CAPTCHA o suspensi\xF3n de la cuenta por parte de los proveedores.",
    "faq.3": "Solo bucle local (loopback): la extensi\xF3n y el servidor se comunican exclusivamente a trav\xE9s de 127.0.0.1 con tokens ceb_ propios de cada navegador. Las contrase\xF1as y cookies de los sitios nunca se extraen ni se env\xEDan al agente.",
    "faq.4": "Controles de permisos: crear y enviar chats se puede desactivar, y las acciones destructivas (eliminar chats o proyectos) est\xE1n desactivadas por defecto y requieren confirmaci\xF3n expl\xEDcita.",
    "faq.5": 'Eres el \xFAnico responsable de todas las acciones realizadas por los agentes conectados y de cumplir los T\xE9rminos de servicio de los proveedores. Se proporciona "TAL CUAL" (AS IS), sin ninguna responsabilidad.',
    "faq.6": "Si un adaptador o comando RPC deja de funcionar tras una actualizaci\xF3n del proveedor, abre una incidencia en https://github.com/svergio/chat-export-extension/issues",
    "folderPage.title": "Chat Export \u2014 carpeta de guardado",
    "folderPage.pick": "Elegir carpeta",
    "folderPage.grant": "Restaurar acceso a \xAB{name}\xBB",
    "folderPage.saved": "Guardado en \xAB{name}\xBB",
    "folderPage.cancelled": "Cancelado. No se guard\xF3 nada.",
    "folderPage.hint": "Elige o crea una subcarpeta, por ejemplo Descargas/Chat Export. Chrome no permite elegir directamente la carpeta Descargas, Escritorio o Documentos.",
    "folderPage.pending": "La exportaci\xF3n se guardar\xE1 en cuanto elijas una carpeta.",
    "folderPage.notPicked": "Ninguna carpeta elegida. Elige una subcarpeta y reint\xE9ntalo.",
    "folderPage.cancel": "Cancelar exportaci\xF3n",
    "folderPage.pendingMany": "{count} exportaciones se guardar\xE1n en cuanto elijas una carpeta.",
    "folderPage.savedMany": "{count} exportaciones guardadas en \xAB{name}\xBB",
    "onboarding.docTitle": "Chat Export \u2014 bienvenida",
    "onboarding.title": "\xA1Gracias por instalar Chat Export!",
    "onboarding.lead": "Los chats se guardan como archivos directamente en una carpeta de tu equipo; no se sube nada a ning\xFAn sitio.",
    "onboarding.stepFolder": "1. Elige una carpeta de exportaci\xF3n",
    "onboarding.folderNote": "Puedes cambiar la carpeta cuando quieras en los ajustes de la extensi\xF3n. Tras reiniciar el navegador, Chrome puede pedirte que vuelvas a confirmar el acceso a la carpeta; es normal.",
    "onboarding.picked": "Carpeta \xAB{name}\xBB seleccionada.",
    "onboarding.stepRate": "2. Valora la extensi\xF3n",
    "onboarding.rateNote": "Si Chat Export te resulta \xFAtil, val\xF3ralo en Chrome Web Store: ayuda mucho al proyecto.",
    "onboarding.rateCta": "Valorar en Chrome Web Store",
    "onboarding.stepHelp": "3. \xBFDudas o algo no funciona?",
    "onboarding.helpNote": "Escr\xEDbenos en Discord y adjunta una captura de pantalla: te ayudaremos.",
    "onboarding.helpCta": "Chat de Discord",
    "onboarding.linksTitle": "Proyecto",
    "onboarding.github": "GitHub",
    "onboarding.issues": "Informar de errores",
    "onboarding.donate": "Donar",
    "onboarding.note": "Puedes cambiar el formato, el empaquetado y la carpeta cuando quieras desde la ventana de la extensi\xF3n: fija el icono de Chat Export en la barra.",
    "onboarding.done": "Listo",
    "onboarding.queueNote": "Una exportaci\xF3n iniciada antes de elegir carpeta espera hasta que elijas una o cierres el navegador.",
    "onboarding.saveFailed": "Exportaciones pendientes: {count}. {reason}",
    "onboarding.err.permission": "Chrome no concedi\xF3 acceso a la carpeta: vuelve a intentarlo y perm\xEDtelo.",
    "onboarding.err.noFolder": "La carpeta ya no est\xE1 disponible: vuelve a elegirla.",
    "onboarding.err.write": "No se pudo escribir el archivo: reint\xE9ntalo."
  };

  // src/i18n/index.js
  var LOCALES = Object.freeze(["auto", "en", "ru", "zh_CN", "es"]);
  var PACKS = Object.freeze({
    en: LN_en_default,
    ru: LN_ru_default,
    zh_CN: LN_zh_CN_default,
    es: LN_es_default
  });
  function detectBrowserLocale() {
    let raw = "";
    try {
      if (typeof chrome !== "undefined" && chrome.i18n && typeof chrome.i18n.getUILanguage === "function") {
        raw = String(chrome.i18n.getUILanguage() || "");
      }
    } catch (e3) {
      raw = "";
    }
    if (!raw && typeof navigator !== "undefined") {
      raw = String(navigator.language || navigator.userLanguage || "");
    }
    const low = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
    const parts = low.split("-").filter(Boolean);
    const primary = parts[0] || "";
    if (primary === "zh") {
      if (parts.some((p3) => p3 === "hant" || p3 === "tw" || p3 === "hk" || p3 === "mo")) return "en";
      return "zh_CN";
    }
    if (primary === "es") return "es";
    if (primary === "ru") return "ru";
    return "en";
  }
  function resolveLocale(localeSetting) {
    if (localeSetting && localeSetting !== "auto" && LOCALES.indexOf(localeSetting) >= 0) return localeSetting;
    return detectBrowserLocale();
  }
  function createTranslator(localeCode) {
    const pack = PACKS[localeCode] || PACKS.en;
    const fallback = PACKS.en;
    return function t3(key) {
      const k3 = String(key || "");
      if (Object.prototype.hasOwnProperty.call(pack, k3) && pack[k3] != null) return String(pack[k3]);
      if (Object.prototype.hasOwnProperty.call(fallback, k3) && fallback[k3] != null) return String(fallback[k3]);
      return k3;
    };
  }

  // src/settings.js
  var DEFAULT_HOST = "127.0.0.1";
  var DEFAULT_PORT = 8765;
  var PLATFORMS = Object.freeze([
    "chatgpt",
    "grok",
    "grok-x",
    "copilot",
    "claude",
    "qwen",
    "deepseek",
    "perplexity",
    "kimi",
    "zai",
    "minimax",
    "janitorai"
  ]);
  var EXTENSION_ONLY_PLATFORMS = Object.freeze([]);
  var UI_SKINS = Object.freeze([
    "chatgpt",
    "grok",
    "grok-x",
    "copilot",
    "claude",
    "qwen",
    "deepseek",
    "perplexity",
    "kimi",
    "zai",
    "minimax",
    "janitorai"
  ]);
  var UI_SCHEMES = Object.freeze(["auto", "light", "dark"]);
  var UI_LOCALES = Object.freeze(["auto", "en", "ru", "zh_CN", "es"]);
  var EXPORT_FORMAT_IDS = Object.freeze(["md", "yaml", "json", "html", "pdf"]);
  var EXPORT_SCHEMA_IDS = Object.freeze(["chat-export/1", "sharegpt/1"]);
  var DEFAULT_EXPORT_SCHEMA_ID = "chat-export/1";
  var SHIFT_MODES = Object.freeze(["rebind", "saveAs"]);
  var STORAGE_KEYS = Object.freeze({
    browserId: "ce.browserId",
    settings: "ce.settings",
    status: "ce.bridgeStatus"
  });
  var DEFAULT_SETTINGS = Object.freeze({
    serverOn: false,
    host: DEFAULT_HOST,
    port: DEFAULT_PORT,
    apiKey: "",
    browserLabel: "Chrome",
    platforms: Object.freeze({
      chatgpt: true,
      grok: true,
      "grok-x": true,
      copilot: true,
      claude: true,
      qwen: true,
      deepseek: true,
      perplexity: true,
      kimi: true,
      zai: true,
      minimax: true,
      janitorai: true
    }),
    allowCreate: true,
    allowDestructive: false,
    allowProjects: true,
    rpcTimeoutS: 60,
    tosVersion: 0,
    faqVersion: 0,
    exportSchemas: Object.freeze({
      default: DEFAULT_EXPORT_SCHEMA_ID,
      byFormat: Object.freeze({
        md: null,
        yaml: null,
        json: null,
        html: null,
        pdf: null
      })
    }),
    saveFolder: Object.freeze({ shiftMode: "rebind" }),
    ui: Object.freeze({
      skin: "auto",
      scheme: "auto",
      locale: "auto"
    })
  });
  function normalizeUi(raw) {
    const u3 = raw && typeof raw === "object" ? raw : {};
    const skin = u3.skin === "auto" || UI_SKINS.indexOf(u3.skin) >= 0 ? u3.skin : "auto";
    const scheme = UI_SCHEMES.indexOf(u3.scheme) >= 0 ? u3.scheme : "auto";
    const locale = UI_LOCALES.indexOf(u3.locale) >= 0 ? u3.locale : "auto";
    return { skin, scheme, locale };
  }
  function normalizeSchemaId(id) {
    const s3 = String(id || "").trim();
    if (EXPORT_SCHEMA_IDS.indexOf(s3) >= 0) return s3;
    return DEFAULT_EXPORT_SCHEMA_ID;
  }
  function normalizeExportSchemas(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const def = normalizeSchemaId(src.default);
    const byFormat = {};
    const bf = src.byFormat && typeof src.byFormat === "object" ? src.byFormat : {};
    for (let i3 = 0; i3 < EXPORT_FORMAT_IDS.length; i3++) {
      const f3 = EXPORT_FORMAT_IDS[i3];
      const v3 = bf[f3];
      if (v3 == null || v3 === "" || v3 === "default") byFormat[f3] = null;
      else byFormat[f3] = normalizeSchemaId(v3);
    }
    return { default: def, byFormat };
  }
  function normalizeSettings(raw) {
    const s3 = raw && typeof raw === "object" ? raw : {};
    const platforms = {};
    for (let i3 = 0; i3 < PLATFORMS.length; i3++) {
      const id = PLATFORMS[i3];
      const v3 = s3.platforms && typeof s3.platforms === "object" ? s3.platforms[id] : void 0;
      platforms[id] = v3 === false ? false : true;
    }
    const port = Number(s3.port);
    const rpcRaw = Number(s3.rpcTimeoutS);
    const host = typeof s3.host === "string" && s3.host.trim() ? s3.host.trim() : DEFAULT_HOST;
    return {
      serverOn: !!s3.serverOn,
      host,
      port: Number.isFinite(port) && port > 0 && port < 65536 ? Math.floor(port) : DEFAULT_PORT,
      apiKey: typeof s3.apiKey === "string" ? s3.apiKey : "",
      browserLabel: typeof s3.browserLabel === "string" && s3.browserLabel.trim() ? s3.browserLabel.trim() : "Chrome",
      platforms,
      allowCreate: s3.allowCreate === false ? false : true,
      allowDestructive: !!s3.allowDestructive,
      allowProjects: s3.allowProjects === false ? false : true,
      rpcTimeoutS: Number.isFinite(rpcRaw) && rpcRaw >= 5 && rpcRaw <= 600 ? Math.floor(rpcRaw) : 60,
      tosVersion: Number.isFinite(Number(s3.tosVersion)) ? Number(s3.tosVersion) : 0,
      faqVersion: Number.isFinite(Number(s3.faqVersion)) ? Number(s3.faqVersion) : 0,
      exportSchemas: normalizeExportSchemas(s3.exportSchemas),
      saveFolder: {
        shiftMode: SHIFT_MODES.indexOf(s3.saveFolder && s3.saveFolder.shiftMode) >= 0 ? s3.saveFolder.shiftMode : "rebind"
      },
      ui: normalizeUi(s3.ui)
    };
  }
  function isPlatformEnabledIn(settings, platformId) {
    const s3 = normalizeSettings(settings);
    return s3.platforms[platformId] !== false;
  }

  // src/platformGate.js
  var cache = normalizeSettings(DEFAULT_SETTINGS);
  var listeners = [];
  function isPlatformEnabled(id) {
    return isPlatformEnabledIn(cache, id);
  }
  function getPlatformSettings() {
    return cache;
  }
  function onPlatformSettings(fn) {
    if (typeof fn === "function") listeners.push(fn);
    return function() {
      listeners = listeners.filter(function(x4) {
        return x4 !== fn;
      });
    };
  }
  function emit() {
    for (let i3 = 0; i3 < listeners.length; i3++) listeners[i3](cache);
  }
  function applyRaw(raw) {
    cache = normalizeSettings(raw || DEFAULT_SETTINGS);
    emit();
  }
  function storageAlive() {
    try {
      return !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local);
    } catch (e3) {
      return false;
    }
  }
  function installPlatformGate() {
    if (!storageAlive()) {
      applyRaw(DEFAULT_SETTINGS);
      return;
    }
    try {
      chrome.storage.local.get([STORAGE_KEYS.settings], function(got) {
        if (!storageAlive()) return;
        applyRaw(got && got[STORAGE_KEYS.settings]);
      });
      chrome.storage.onChanged.addListener(function(changes, area) {
        if (!storageAlive()) return;
        if (area !== "local") return;
        if (!changes[STORAGE_KEYS.settings]) return;
        applyRaw(changes[STORAGE_KEYS.settings].newValue);
      });
    } catch (e3) {
      applyRaw(DEFAULT_SETTINGS);
    }
  }

  // src/ui/ExportBar.jsx
  function Chevron({ className }) {
    return /* @__PURE__ */ k(
      "svg",
      {
        viewBox: "0 0 16 16",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2.25",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        class: className || "chat-export-chevron",
        width: "16",
        height: "16",
        "aria-hidden": "true"
      },
      /* @__PURE__ */ k("polyline", { points: "4,6 8,10 12,6" })
    );
  }
  function FolderIcon({ off }) {
    if (off) {
      return /* @__PURE__ */ k(
        "svg",
        {
          xmlns: "http://www.w3.org/2000/svg",
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "2",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          class: "chat-export-folder-icon",
          width: "16",
          height: "16",
          "aria-hidden": "true"
        },
        /* @__PURE__ */ k("path", { d: "M3 3l18 18" }),
        /* @__PURE__ */ k("path", { d: "M19 19h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 1.172 -1.821m3.828 -.179h1l3 3h7a2 2 0 0 1 2 2v7" }),
        /* @__PURE__ */ k("path", { d: "M21 15.5v-2.5a2 2 0 0 0 -2 -2h-2" }),
        /* @__PURE__ */ k("path", { d: "M3 19v-9" })
      );
    }
    return /* @__PURE__ */ k(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        class: "chat-export-folder-icon",
        width: "16",
        height: "16",
        "aria-hidden": "true"
      },
      /* @__PURE__ */ k("path", { d: "M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2" })
    );
  }
  function shiftModeOf(settings) {
    return settings && settings.saveFolder && settings.saveFolder.shiftMode === "saveAs" ? "saveAs" : "rebind";
  }
  function cdsButtonParts(btn) {
    if (!btn || !btn.querySelector) return null;
    const paint = btn.querySelector('[data-cds-part="paint"]');
    if (!paint) return null;
    const paintWrap = paint.parentElement && paint.parentElement.tagName === "SPAN" ? paint.parentElement : null;
    const content = Array.from(btn.children).find(
      (c3) => c3.tagName === "SPAN" && c3 !== paintWrap && !c3.querySelector('[data-cds-part="paint"]')
    );
    return {
      paintWrapClass: paintWrap ? String(paintWrap.className || "").trim() : "",
      paintClass: String(paint.className || "").trim(),
      contentClass: content ? String(content.className || "").trim() : "inline-flex min-w-0 items-center gap-1"
    };
  }
  function CdsPaint({ parts }) {
    if (!parts || !parts.paintWrapClass) return null;
    return /* @__PURE__ */ k("span", { "aria-hidden": "true", class: parts.paintWrapClass }, /* @__PURE__ */ k("span", { "data-cds-part": "paint", class: parts.paintClass || void 0 }));
  }
  function readMenuMotionMs(el) {
    if (!el) return 150;
    const raw = getComputedStyle(el).getPropertyValue("--ce-menu-motion-ms").trim();
    if (!raw) return 150;
    const n2 = parseFloat(raw);
    if (Number.isNaN(n2)) return 150;
    if (/ms$/i.test(raw)) return Math.max(0, Math.round(n2));
    if (/s$/i.test(raw)) return Math.max(0, Math.round(n2 * 1e3));
    return Math.max(0, Math.round(n2));
  }
  function FormatMenu({
    platform,
    scheme,
    open,
    formats,
    packMode,
    formatBtnRef,
    onToggleFormat,
    onPack,
    onClose,
    t: t3
  }) {
    const menuRef = T2(null);
    const CE2 = window.ChatExport;
    const [phase, setPhase] = d2(null);
    A2(() => {
      if (open) {
        setPhase((prev) => prev === "open" || prev === "entering" ? prev : "entering");
        return void 0;
      }
      setPhase((prev) => prev === "entering" || prev === "open" ? "exiting" : prev);
      return void 0;
    }, [open]);
    A2(() => {
      if (phase !== "entering") return void 0;
      const menu = menuRef.current;
      const ms = readMenuMotionMs(menu);
      const t4 = setTimeout(() => setPhase("open"), ms);
      return () => clearTimeout(t4);
    }, [phase]);
    A2(() => {
      if (phase !== "exiting") return void 0;
      const menu = menuRef.current;
      const ms = readMenuMotionMs(menu);
      const t4 = setTimeout(() => setPhase(null), ms);
      return () => clearTimeout(t4);
    }, [phase]);
    A2(() => {
      if (phase !== "entering" && phase !== "open") return void 0;
      const menu = menuRef.current;
      if (!menu) return void 0;
      function place() {
        const btn = formatBtnRef.current;
        if (!btn || !menu) return;
        const r3 = btn.getBoundingClientRect();
        const h3 = menu.offsetHeight || 160;
        const w4 = menu.offsetWidth || 220;
        const gap = 8;
        let left = r3.left;
        if (left + w4 > window.innerWidth - 8) left = Math.max(8, window.innerWidth - w4 - 8);
        if (left < 8) left = 8;
        const spaceBelow = window.innerHeight - r3.bottom;
        const spaceAbove = r3.top;
        const preferBelow = platform === "claude" || spaceBelow >= h3 + gap || spaceBelow >= spaceAbove;
        let top;
        let below = true;
        if (preferBelow && spaceBelow >= h3 + gap) {
          top = r3.bottom + gap;
          below = true;
        } else if (spaceAbove >= h3 + gap) {
          top = r3.top - h3 - gap;
          below = false;
        } else if (spaceBelow >= spaceAbove) {
          top = Math.min(r3.bottom + gap, window.innerHeight - h3 - 8);
          below = true;
        } else {
          top = Math.max(8, r3.top - h3 - gap);
          below = false;
        }
        menu.style.position = "fixed";
        menu.style.left = left + "px";
        menu.style.top = Math.max(8, top) + "px";
        menu.style.bottom = "auto";
        menu.style.zIndex = "2147483646";
        menu.style.setProperty("--ce-menu-origin-y", below ? "top" : "bottom");
      }
      place();
      requestAnimationFrame(place);
      function onDoc(ev) {
        const btn = formatBtnRef.current;
        if (menu.contains(ev.target) || btn && btn.contains(ev.target)) return;
        onClose();
      }
      function onScroll() {
        place();
      }
      function onKeydown(ev) {
        if (ev.key !== "Escape") return;
        ev.stopPropagation();
        onClose();
        const btn = formatBtnRef.current;
        if (btn && typeof btn.focus === "function") btn.focus();
      }
      document.addEventListener("click", onDoc, true);
      document.addEventListener("keydown", onKeydown, true);
      window.addEventListener("resize", onScroll);
      window.addEventListener("scroll", onScroll, true);
      return () => {
        document.removeEventListener("click", onDoc, true);
        document.removeEventListener("keydown", onKeydown, true);
        window.removeEventListener("resize", onScroll);
        window.removeEventListener("scroll", onScroll, true);
      };
    }, [phase, formats, packMode, formatBtnRef, onClose, platform]);
    if (!phase) return null;
    const ids = CE2.FORMAT_IDS;
    const labels = CE2.FORMAT_LABEL;
    const phaseClass = phase === "entering" ? " is-entering" : phase === "exiting" ? " is-exiting" : " is-open";
    return U2(
      /* @__PURE__ */ k(
        "div",
        {
          ref: menuRef,
          class: "chat-export-menu" + phaseClass,
          "data-chat-export-menu": platform,
          "data-ce-scheme": scheme || "dark",
          role: "menu"
        },
        ids.map((value) => {
          const on = formats.indexOf(value) >= 0;
          return /* @__PURE__ */ k(
            "button",
            {
              type: "button",
              role: "menuitemcheckbox",
              "aria-checked": on ? "true" : "false",
              class: "chat-export-menu-item" + (on ? " is-active" : ""),
              "data-format": value,
              onClick: (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                onToggleFormat(value);
              }
            },
            /* @__PURE__ */ k("span", null, labels[value]),
            on ? /* @__PURE__ */ k(
              "svg",
              {
                class: "chat-export-check",
                width: "14",
                height: "14",
                viewBox: "0 0 16 16",
                "aria-hidden": "true"
              },
              /* @__PURE__ */ k(
                "path",
                {
                  fill: "currentColor",
                  d: "M6.4 11.6 3.2 8.4l1.1-1.1 2.1 2.1 5.1-5.1 1.1 1.1z"
                }
              )
            ) : null
          );
        }),
        /* @__PURE__ */ k("div", null, /* @__PURE__ */ k("div", { class: "chat-export-menu-sep" }), /* @__PURE__ */ k("div", { class: "chat-export-pack", role: "radiogroup", "aria-label": t3("bar.pack") }, [
          { id: "folder", label: t3("bar.pack.folder") },
          { id: "zip", label: t3("bar.pack.zip") }
        ].map((spec) => /* @__PURE__ */ k(
          "button",
          {
            type: "button",
            role: "radio",
            "aria-checked": packMode === spec.id ? "true" : "false",
            class: "chat-export-pack-btn" + (packMode === spec.id ? " is-active" : ""),
            "data-pack": spec.id,
            onClick: (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              onPack(spec.id);
            }
          },
          spec.label
        ))))
      ),
      document.body
    );
  }
  function ExportBarInner({ options }) {
    const CE2 = window.ChatExport;
    const platform = options.platform || "chat";
    const formatBtnRef = T2(null);
    const dlBtnRef = T2(null);
    const [formats, setFormats] = d2(() => CE2.loadFormats());
    const [packMode, setPackMode] = d2(() => CE2.loadPack());
    const [menuOpen, setMenuOpen] = d2(false);
    const [busy, setBusy] = d2(false);
    const [superLook, setSuperLook] = d2(false);
    const [scheme, setScheme] = d2(
      () => typeof CE2.detectHostScheme === "function" ? CE2.detectHostScheme(platform) : "dark"
    );
    const [localeCode, setLocaleCode] = d2(() => resolveLocale(getPlatformSettings().ui.locale));
    const [shiftMode, setShiftMode] = d2(() => shiftModeOf(getPlatformSettings()));
    const [folderState, setFolderState] = d2({ state: "none", name: null });
    const [pendingJobId, setPendingJobId] = d2(null);
    const folderBtnRef = T2(null);
    const lastIntentRef = T2(0);
    const shiftHeldRef = T2(false);
    const t3 = w2(() => createTranslator(localeCode), [localeCode]);
    function runtimeOk() {
      return typeof CE2.runtimeAlive === "function" ? CE2.runtimeAlive() : !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
    }
    function sendBridgeMsg(payload, cb) {
      if (!runtimeOk()) {
        if (typeof CE2.teardownContentUi === "function") CE2.teardownContentUi();
        if (cb) cb(null);
        return;
      }
      if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.sendMessage) {
        if (cb) cb(null);
        return;
      }
      chrome.runtime.sendMessage(payload, function(resp) {
        if (chrome.runtime.lastError || !resp) {
          if (cb) cb(null);
          return;
        }
        if (cb) cb(resp);
      });
    }
    function refreshFolderStatus() {
      if (!runtimeOk()) return;
      sendBridgeMsg({ type: "ce-bridge", action: "folderStatus" }, function(resp) {
        if (!resp) return;
        setFolderState({ state: resp.state || "none", name: resp.name || null });
      });
    }
    A2(() => {
      return onPlatformSettings((settings) => {
        setLocaleCode(resolveLocale(settings.ui.locale));
        setShiftMode(shiftModeOf(settings));
      });
    }, []);
    A2(() => {
      if (typeof CE2.watchHostScheme !== "function") return void 0;
      return CE2.watchHostScheme(platform, setScheme);
    }, [platform]);
    A2(() => {
      if (!runtimeOk()) {
        if (typeof CE2.teardownContentUi === "function") CE2.teardownContentUi();
        return void 0;
      }
      refreshFolderStatus();
      const runtime = typeof chrome !== "undefined" ? chrome.runtime : null;
      if (!runtime || !runtime.onMessage) return void 0;
      function onMsg(msg) {
        if (!runtimeOk()) {
          if (typeof CE2.teardownContentUi === "function") CE2.teardownContentUi();
          return;
        }
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "ce-folder-changed") {
          setFolderState({ state: msg.state || "none", name: msg.name || null });
          if (msg.state === "granted") setPendingJobId(null);
          return;
        }
        if (msg.type === "ce-saved") {
          setPendingJobId((prev) => !msg.jobId || prev === msg.jobId ? null : prev);
          refreshFolderStatus();
          return;
        }
        if (msg.type === "ce-folder-queue" && msg.count === 0) {
          setPendingJobId(null);
          refreshFolderStatus();
          return;
        }
        if (msg.type === "ce-regrant-folder") {
          setPendingJobId(msg.jobId || null);
          setFolderState((prev) => ({
            state: msg.mode === "pick" ? "none" : "prompt",
            name: prev.name
          }));
          CE2.showToast(CE2.toastText("toast.regrant"));
          const btn = folderBtnRef.current;
          if (btn) {
            btn.classList.add("chat-export-folder--pulse");
            setTimeout(function() {
              btn.classList.remove("chat-export-folder--pulse");
            }, 2400);
          }
        }
      }
      runtime.onMessage.addListener(onMsg);
      return () => runtime.onMessage.removeListener(onMsg);
    }, []);
    const nativeClass = options.nativeClass || CE2.nativeButtonClass(options.nativeFrom);
    const nativeIconClass = options.nativeIconClass || CE2.nativeButtonClass(options.nativeIconFrom) || nativeClass;
    const cdsFmt = cdsButtonParts(options.nativeFrom);
    const cdsIcon = cdsButtonParts(options.nativeIconFrom) || cdsFmt;
    let formatLabelClass = "";
    let formatChevronClass = "";
    let iconWrapClass = "";
    if (!cdsFmt && options.nativeFrom) {
      formatLabelClass = CE2.firstChildClass(options.nativeFrom, "SPAN") || "";
      const nativeSpans = options.nativeFrom.querySelectorAll(":scope > span");
      if (nativeSpans.length > 1) formatChevronClass = String(nativeSpans[1].className || "").trim();
    }
    if (!cdsIcon) {
      iconWrapClass = CE2.firstChildClass(options.nativeIconFrom, "SPAN") || "";
    }
    function resolveDownloadSvg() {
      if (typeof options.downloadSvg === "function") return options.downloadSvg();
      if (typeof options.downloadSvg === "string" && options.downloadSvg) return options.downloadSvg;
      return CE2.downloadSvg();
    }
    function dlTitle() {
      const labels = formats.map((id) => CE2.FORMAT_LABEL[id] || id).join(", ");
      const multi = formats.length > 1;
      const pack = CE2.resolvePack(formats.length, packMode, 0);
      const fmt = pack === "file" ? labels : labels + " (" + t3(pack === "folder" ? "bar.pack.folder" : "bar.pack.zip") + ")";
      return t3(multi ? "bar.dl.multi" : "bar.dl.single").replace("{fmt}", fmt).replace("{shiftHint}", t3(shiftMode === "saveAs" ? "bar.shift.saveAs" : "bar.shift.rebind"));
    }
    A2(() => {
      const btn = dlBtnRef.current;
      if (!btn) return void 0;
      function onKey(ev) {
        if (!btn.matches(":hover")) return;
        setSuperLook(CE2.wantsPathPicker(ev));
      }
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
      return () => {
        window.removeEventListener("keydown", onKey, true);
        window.removeEventListener("keyup", onKey, true);
      };
    }, []);
    function toggleFormat(id) {
      let next = formats.slice();
      const idx = next.indexOf(id);
      if (idx >= 0) {
        if (next.length === 1) return;
        next.splice(idx, 1);
      } else {
        next.push(id);
        next = CE2.normalizeFormats(next);
      }
      CE2.saveFormats(next);
      setFormats(next);
    }
    function setPack(id) {
      const v3 = id === "folder" ? "folder" : "zip";
      CE2.savePack(v3);
      setPackMode(v3);
    }
    function pickFolder(ev) {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (busy) return;
      if (typeof window.showDirectoryPicker !== "function") {
        sendBridgeMsg({ type: "ce-bridge", action: "folderPick", mode: "pick" });
        return;
      }
      setBusy(true);
      window.showDirectoryPicker({ mode: "readwrite", id: "chat-export", startIn: "downloads" }).then(function(handle) {
        return new Promise(function(resolve) {
          sendBridgeMsg(
            {
              type: "ce-bridge",
              action: "folderStore",
              handle,
              jobId: pendingJobId || null,
              originTabId: null
            },
            function(res) {
              resolve(res || { ok: false });
            }
          );
        });
      }).then(function(res) {
        if (res && res.ok) {
          setPendingJobId(null);
          refreshFolderStatus();
          if (res.name) {
            CE2.showToast(
              CE2.toastText("toast.saved", {
                folder: res.name,
                name: res.written && res.written[0] || res.name
              })
            );
          }
          return;
        }
        if (res && res.reason === "permission") {
          CE2.showToast(CE2.toastText("toast.regrant"));
          return;
        }
        if (!(res && res.reason === "AbortError")) CE2.showToast(CE2.toastText("toast.failed"));
      }).catch(function(err) {
        if (err && err.name === "AbortError") return;
        CE2.showToast(CE2.toastText("toast.failed"));
      }).finally(function() {
        setBusy(false);
      });
    }
    function runDownload(ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (busy) return;
      const now = Date.now();
      if (now - lastIntentRef.current < 400) return;
      lastIntentRef.current = now;
      const selected = formats.slice();
      const shift = CE2.wantsPathPicker(ev) || shiftHeldRef.current;
      shiftHeldRef.current = false;
      const mode = shiftModeOf(getPlatformSettings());
      const saveAs = shift && mode === "saveAs";
      const rebind = shift && mode !== "saveAs";
      let pickedPromise = Promise.resolve(null);
      let deferRebind = rebind;
      if (saveAs) {
        const suggestedBase = (options.platform || "chat") + "-" + CE2.slugTitle(document.title || "chat") + "-" + CE2.dateStamp();
        try {
          pickedPromise = CE2.openPathPicker(selected, suggestedBase, packMode, 0);
        } catch (err) {
          pickedPromise = Promise.reject(err);
        }
      } else if (rebind) {
        if (typeof window.showDirectoryPicker === "function") {
          try {
            pickedPromise = window.showDirectoryPicker({ mode: "readwrite", id: "chat-export", startIn: "downloads" }).then(function(handle) {
              return new Promise(function(resolve) {
                sendBridgeMsg(
                  {
                    type: "ce-bridge",
                    action: "folderStore",
                    handle,
                    jobId: pendingJobId || null,
                    originTabId: null
                  },
                  function(res) {
                    resolve({
                      kind: "dir",
                      dir: handle,
                      asZip: packMode === "zip",
                      stored: !!(res && res.ok)
                    });
                  }
                );
              });
            });
            deferRebind = false;
          } catch (err) {
            pickedPromise = Promise.reject(err);
          }
        } else {
          sendBridgeMsg({ type: "ce-bridge", action: "folderPick", mode: "rebind" });
        }
      }
      setMenuOpen(false);
      setBusy(true);
      Promise.all([pickedPromise, Promise.resolve().then(() => options.getData())]).then((pair) => {
        const picked = pair[0];
        const payload = pair[1];
        if (!payload || !payload.messages || !payload.messages.length) {
          CE2.showToast(CE2.toastText("toast.empty"));
          return;
        }
        if (picked && picked.stored) {
          setPendingJobId(null);
          refreshFolderStatus();
        }
        const settings = getPlatformSettings();
        return CE2.exportConversation({
          platform: options.platform,
          title: payload.title,
          chatId: payload.chatId,
          model: payload.model,
          userName: payload.userName,
          userHandle: payload.userHandle,
          userEmail: payload.userEmail,
          messages: payload.messages,
          context: payload.context,
          fileKey: payload.fileKey,
          formats: selected,
          pack: packMode,
          exportFiles: payload.exportFiles,
          attachmentCount: payload.attachmentCount,
          picked: picked && picked.kind ? picked : null,
          rebind: deferRebind,
          exportSchemas: settings && settings.exportSchemas,
          source: payload.source,
          incomplete: payload.incomplete,
          warnings: payload.warnings,
          notes: payload.notes
        });
      }).then((res) => {
        if (res && res.pending) {
          if (res.reason === "needs_regrant" || res.reason === "permission" || res.reason === "no-folder") {
            setPendingJobId(res.jobId || null);
            setFolderState((prev) => ({
              state: res.reason === "no-folder" ? "none" : "prompt",
              name: prev.name
            }));
            CE2.showToast(CE2.toastText("toast.regrant"));
          }
          return;
        }
        if (res && res.ok && (res.via === "folder" || res.via === "picker")) refreshFolderStatus();
        if (res && !res.ok) {
          console.warn("[chat-export] save failed", res);
          CE2.showToast(CE2.toastText("toast.failed"));
        }
      }).catch((err) => {
        if (err && err.name === "AbortError") return;
        if (err && err.details && err.details.apiOnly) {
          CE2.showToast(CE2.toastText("toast.apiOnlyFailed"));
          return;
        }
        console.warn(
          "[chat-export] export failed",
          err && err.name || "Error",
          err && err.message || err
        );
        CE2.showToast(CE2.toastText("toast.failed"));
      }).then(() => {
        setBusy(false);
      });
    }
    const mod = options.modifier || "";
    const barClass = "chat-export-bar" + (mod ? " chat-export-bar--" + mod.replace(/\s+/g, " chat-export-bar--") : "");
    const pillLabel = CE2.formatPillLabel(formats);
    const iconHtml = resolveDownloadSvg();
    const formatBtnClass = (nativeClass || "") + (menuOpen ? " is-open" : "");
    const dlClass = (nativeIconClass || "") + " chat-export-dl" + (superLook ? " is-super" : "");
    const folderNeeds = folderState.state === "none" || folderState.state === "prompt" || !!pendingJobId;
    const folderLabel = folderNeeds ? folderState.state === "none" ? t3("bar.folder.set") : t3("bar.folder.regrant") : folderState.name ? folderState.name : t3("bar.folder");
    const folderClass = "chat-export-folder" + (folderNeeds ? " chat-export-folder--warn" : "");
    return /* @__PURE__ */ k(
      "div",
      {
        class: barClass,
        "data-chat-export-bar": platform,
        "data-chat-export-v": CE2.EXT_VERSION,
        "data-chat-export-boot": CE2.BOOT_GEN,
        "data-ce-scheme": scheme || "dark"
      },
      /* @__PURE__ */ k(
        "button",
        {
          ref: formatBtnRef,
          type: "button",
          class: ("chat-export-fmt " + formatBtnClass).trim(),
          "aria-label": t3("bar.format"),
          "aria-haspopup": "menu",
          "aria-expanded": menuOpen ? "true" : "false",
          onClick: (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            setMenuOpen(!menuOpen);
          }
        },
        /* @__PURE__ */ k(CdsPaint, { parts: cdsFmt }),
        cdsFmt ? /* @__PURE__ */ k("span", { class: cdsFmt.contentClass || "inline-flex min-w-0 items-center gap-1" }, /* @__PURE__ */ k("span", { class: "chat-export-format-text" }, pillLabel), /* @__PURE__ */ k(Chevron, null)) : /* @__PURE__ */ k($, null, /* @__PURE__ */ k("span", { class: "chat-export-format-text" + (formatLabelClass ? " " + formatLabelClass : "") }, pillLabel), formatChevronClass ? /* @__PURE__ */ k("span", { class: formatChevronClass, "aria-hidden": "true" }, /* @__PURE__ */ k(Chevron, null)) : /* @__PURE__ */ k(Chevron, null))
      ),
      /* @__PURE__ */ k(
        "button",
        {
          ref: folderBtnRef,
          type: "button",
          class: folderClass,
          "aria-label": folderLabel,
          title: folderLabel,
          disabled: busy,
          onClick: pickFolder
        },
        /* @__PURE__ */ k(FolderIcon, { off: folderNeeds })
      ),
      /* @__PURE__ */ k(
        "button",
        {
          ref: dlBtnRef,
          type: "button",
          class: dlClass.trim(),
          "aria-label": t3("bar.download"),
          "aria-busy": busy ? "true" : void 0,
          disabled: busy,
          title: dlTitle(),
          onPointerEnter: (ev) => setSuperLook(CE2.wantsPathPicker(ev)),
          onPointerMove: (ev) => setSuperLook(CE2.wantsPathPicker(ev)),
          onPointerDown: (ev) => {
            shiftHeldRef.current = !!ev.shiftKey;
            setSuperLook(CE2.wantsPathPicker(ev));
          },
          onPointerLeave: () => {
            shiftHeldRef.current = false;
            setSuperLook(false);
          },
          onClick: runDownload
        },
        /* @__PURE__ */ k(CdsPaint, { parts: cdsIcon }),
        cdsIcon ? /* @__PURE__ */ k(
          "span",
          {
            class: cdsIcon.contentClass || "inline-flex min-w-0 items-center gap-1",
            "aria-hidden": "true",
            dangerouslySetInnerHTML: { __html: iconHtml }
          }
        ) : iconWrapClass ? /* @__PURE__ */ k(
          "span",
          {
            class: iconWrapClass,
            "aria-hidden": "true",
            dangerouslySetInnerHTML: { __html: iconHtml }
          }
        ) : /* @__PURE__ */ k("span", { dangerouslySetInnerHTML: { __html: iconHtml } })
      ),
      /* @__PURE__ */ k(
        FormatMenu,
        {
          platform,
          scheme,
          open: menuOpen,
          formats,
          packMode,
          formatBtnRef,
          onToggleFormat: toggleFormat,
          onPack: setPack,
          onClose: () => setMenuOpen(false),
          t: t3
        }
      )
    );
  }
  function injectBar(anchor, options) {
    if (!anchor) return null;
    const CE2 = window.ChatExport;
    if (typeof CE2.runtimeAlive === "function" && !CE2.runtimeAlive()) {
      if (typeof CE2.teardownContentUi === "function") CE2.teardownContentUi();
      return null;
    }
    const opts = options || {};
    const platform = opts.platform || "chat";
    const boot = String(CE2.BOOT_GEN || "");
    const existing = document.querySelector("[" + CE2.BAR_ATTR + '="' + platform + '"]');
    if (existing) {
      const sameBoot = existing.getAttribute("data-chat-export-boot") === boot;
      if (existing.isConnected && anchor.contains(existing) && sameBoot) return existing;
      const host2 = existing.parentElement;
      existing.remove();
      if (host2 && host2.getAttribute("data-ce-host") === platform) host2.remove();
    }
    const staleMenu = document.querySelector('[data-chat-export-menu="' + platform + '"]');
    if (staleMenu) staleMenu.remove();
    const host = document.createElement("div");
    host.setAttribute("data-ce-host", platform);
    host.setAttribute("data-chat-export-boot", boot);
    host.style.display = "contents";
    if (opts.beforeChild && opts.beforeChild.parentNode && anchor.contains(opts.beforeChild)) {
      opts.beforeChild.parentNode.insertBefore(host, opts.beforeChild);
    } else if (opts.insertAfter && opts.insertAfter.parentNode) {
      opts.insertAfter.parentNode.insertBefore(host, opts.insertAfter.nextSibling);
    } else if (opts.placement === "prepend") {
      anchor.insertBefore(host, anchor.firstChild);
    } else if (opts.placement === "before" && anchor.parentNode) {
      anchor.parentNode.insertBefore(host, anchor);
    } else {
      anchor.appendChild(host);
    }
    Q(k(ExportBarInner, { options: opts }), host);
    return host.querySelector("[" + CE2.BAR_ATTR + '="' + platform + '"]') || host;
  }

  // src/definePlatform.js
  var OP_HOOKS = [
    "list",
    "get",
    "create",
    "rename",
    "delete",
    "capabilities",
    "send",
    "containers",
    "containerChats",
    "containerCreate",
    "containerUpdate",
    "containerDelete",
    "containerMoveChat",
    "askSelection",
    "sideAsk",
    "hostState"
  ];
  var SUBMIT_HOOKS = ["create", "send", "askSelection", "sideAsk"];
  function removeBar(CE2, id) {
    const existing = document.querySelector("[" + CE2.BAR_ATTR + '="' + id + '"]');
    if (!existing) return;
    const host = existing.parentElement;
    existing.remove();
    if (host && host.getAttribute("data-ce-host") === id) host.remove();
  }
  function isRendered(el) {
    if (!el) return false;
    if (el.getBoundingClientRect().width > 0) return true;
    if (getComputedStyle(el).display !== "contents") return false;
    for (const c3 of el.children) if (c3.getBoundingClientRect().width > 0) return true;
    return false;
  }
  function definePlatform(spec) {
    const CE2 = window.ChatExport;
    if (!CE2 || !spec || !spec.id) return;
    const id = spec.id;
    const modifier = spec.modifier || id;
    const fenceFallback = spec.fenceTag || id;
    function messagesFromHydrate(res, modelName, scroller) {
      const assistantTag = CE2.modelFenceTag(modelName, fenceFallback);
      const root = res && res.scroller || scroller || document;
      const turns = typeof spec.turns === "function" ? spec.turns(root) : [];
      const live = [];
      for (let i3 = 0; i3 < turns.length; i3++) {
        const msg = spec.capture(turns[i3], assistantTag);
        if (msg) live.push(msg);
      }
      if (!res || !res.items) return live;
      const captured = [];
      const order = res.order || [];
      for (let i3 = 0; i3 < order.length; i3++) {
        const row = res.items[order[i3]];
        if (row && row.payload && row.payload.role) captured.push(row.payload);
      }
      return captured.length > live.length ? captured : live;
    }
    function currentChatId() {
      return typeof spec.chatId === "function" && spec.chatId() || "";
    }
    function getDataFromDom() {
      const user = typeof spec.user === "function" && spec.user() || {};
      const model = typeof spec.model === "function" && spec.model() || "";
      const scroller = typeof spec.scroller === "function" && spec.scroller() || null;
      const assistantTag = CE2.modelFenceTag(model, fenceFallback);
      const keyOf = typeof spec.turnKey === "function" ? spec.turnKey : function(el, i3) {
        return el && (el.id || el.getAttribute("data-message-id") || el.getAttribute("data-testid") || (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 96)) || "n" + i3;
      };
      var hydrateOpts = {
        scroller,
        fromEl: scroller,
        nodes: function() {
          return typeof spec.turns === "function" ? spec.turns(scroller) : [];
        },
        keyOf,
        capture: function(el) {
          return spec.capture(el, assistantTag);
        }
      };
      if (spec.maxSteps) hydrateOpts.maxSteps = spec.maxSteps;
      return CE2.hydrateTranscript(hydrateOpts).then(function(res) {
        return {
          title: typeof spec.title === "function" && spec.title() || "chat",
          chatId: currentChatId(),
          model,
          userName: user.userName || "",
          userHandle: user.userHandle || "",
          userEmail: user.userEmail || "",
          messages: messagesFromHydrate(res, model, res && res.scroller || scroller),
          source: "dom"
        };
      });
    }
    function domFallback(reason) {
      return getDataFromDom().then(function(data) {
        if (data && typeof spec.exportData === "function") {
          data.incomplete = true;
          data.fallbackReason = reason || "api-unavailable";
          data.warnings = ["api-unavailable"];
        }
        return data;
      });
    }
    function apiOnlyError(message) {
      var details = { apiOnly: true };
      try {
        if (typeof CE2.RpcError === "function") return new CE2.RpcError("HOST_ERROR", message, details);
      } catch (e3) {
      }
      var err = new Error(message);
      err.code = "HOST_ERROR";
      err.details = details;
      return err;
    }
    function getData() {
      if (typeof spec.exportData === "function") {
        return Promise.resolve().then(function() {
          return spec.exportData();
        }).then(function(fromApi) {
          const apiOnly = spec.exportDomFallback === false;
          if (fromApi && Array.isArray(fromApi.messages) && (fromApi.messages.length || apiOnly)) {
            const user = typeof spec.user === "function" && spec.user() || {};
            const out = Object.assign(
              {
                title: typeof spec.title === "function" && spec.title() || "chat",
                chatId: currentChatId(),
                model: typeof spec.model === "function" && spec.model() || "",
                userName: user.userName || "",
                userHandle: user.userHandle || "",
                userEmail: user.userEmail || ""
              },
              fromApi
            );
            out.source = "api";
            if (Array.isArray(out.warnings) && out.warnings.length) out.incomplete = true;
            return out;
          }
          if (apiOnly) {
            throw apiOnlyError(id + " export API unavailable");
          }
          return domFallback(fromApi ? "api-empty" : "api-unavailable");
        }).catch(function(err) {
          if (spec.exportDomFallback === false) throw err;
          return domFallback("api-error");
        });
      }
      return getDataFromDom();
    }
    const ops = {};
    const specOps = spec.ops || {};
    for (const name of OP_HOOKS) {
      if (typeof specOps[name] === "function") ops[name] = specOps[name];
    }
    function lastAssistantTurn() {
      if (typeof spec.turns !== "function" || typeof spec.capture !== "function") return null;
      try {
        const turns = spec.turns(document) || [];
        for (let i3 = turns.length - 1; i3 >= 0; i3--) {
          const msg = spec.capture(turns[i3], fenceFallback);
          if (!msg) continue;
          return msg.role === "assistant" ? turns[i3] : null;
        }
      } catch (e3) {
      }
      return null;
    }
    const Ops = CE2.Ops || {};
    if (typeof Ops.guardBusy === "function") {
      for (const name of SUBMIT_HOOKS) {
        const run = ops[name];
        if (!run) continue;
        ops[name] = function(args, ctx) {
          return Ops.guardBusy(function() {
            return run(args, ctx);
          }, lastAssistantTurn);
        };
      }
    }
    const SOFT_PAYWALL_PLATFORMS = {
      zai: true,
      minimax: true,
      perplexity: true,
      claude: true,
      copilot: true
    };
    if (SOFT_PAYWALL_PLATFORMS[id] && typeof Ops.isSoftPaywallOnly === "function") {
      for (const name of SUBMIT_HOOKS) {
        const wrapped = ops[name];
        if (!wrapped) continue;
        ops[name] = function(args, ctx) {
          return Promise.resolve(wrapped(args, ctx)).catch(function(err) {
            if (err && err.code === "RATE_LIMIT" && Ops.isSoftPaywallOnly(err.details && err.details.banner)) {
              throw new CE2.RpcError(
                "HOST_ERROR",
                id + " upgrade banner is not exhausted quota (send may still work)",
                Object.assign({}, err.details || {}, {
                  banner: err.details && err.details.banner || "",
                  softPaywall: true,
                  note: "Free/Upgrade marketing banner downgraded: Free badge is not RATE_LIMIT."
                })
              );
            }
            throw err;
          });
        };
      }
    }
    if (ops.hostState && typeof Ops.buildHostState === "function") {
      const probe = ops.hostState;
      ops.hostState = async function(args, ctx) {
        const state = await probe(args, ctx) || {};
        const wanted = args && args.chatId ? String(args.chatId) : "";
        if (wanted && wanted !== currentChatId()) state.generating = false;
        return Ops.buildHostState(id, state, lastAssistantTurn());
      };
    }
    CE2.platforms[id] = { id, getData, chatId: currentChatId, ops };
    function mount() {
      if (typeof CE2.runtimeAlive === "function" && !CE2.runtimeAlive()) {
        if (typeof CE2.teardownContentUi === "function") CE2.teardownContentUi();
        return;
      }
      if (typeof CE2.isPlatformEnabled === "function" && !CE2.isPlatformEnabled(id)) {
        removeBar(CE2, id);
        return;
      }
      if (typeof spec.active === "function" && !spec.active()) return;
      const found = typeof spec.composer === "function" ? spec.composer() : null;
      if (!found || !found.el) return;
      const existing = document.querySelector("[" + CE2.BAR_ATTR + '="' + id + '"]');
      const boot = String(CE2.BOOT_GEN || "");
      const sameBoot = existing && existing.getAttribute("data-chat-export-boot") === boot;
      const existingOk = existing && existing.isConnected && sameBoot && found.el.contains(existing) && isRendered(existing);
      if (existingOk) return;
      if (existing && existing.isConnected && sameBoot && document.querySelector('[data-chat-export-menu="' + id + '"]')) return;
      if (existing) removeBar(CE2, id);
      const nativeFrom = found.nativeFrom || null;
      const nativeIconFrom = found.nativeIconFrom || null;
      CE2.injectBar(found.el, {
        platform: id,
        modifier,
        insertAfter: found.insertAfter || null,
        beforeChild: found.beforeChild || null,
        placement: found.placement,
        nativeFrom,
        nativeClass: found.nativeClass || (nativeFrom ? String(nativeFrom.className || "").trim() : ""),
        nativeIconFrom,
        nativeIconClass: found.nativeIconClass || (nativeIconFrom ? String(nativeIconFrom.className || "").trim() : ""),
        downloadSvg: found.downloadSvg || spec.downloadSvg,
        getData
      });
    }
    CE2.observe(mount);
    if (typeof CE2.onPlatformSettings === "function") {
      CE2.onPlatformSettings(function() {
        mount();
      });
    }
    return mount;
  }

  // src/rpc.js
  var RPC_TYPE = "chat-export-rpc";
  var PING_TYPE = "chat-export-ping";
  var ERROR_CODES = [
    "PLATFORM_DISABLED",
    "NOT_BOUND",
    "CONFIRM_REQUIRED",
    "DESTRUCTIVE_DISABLED",
    "CREATE_DISABLED",
    "PROJECTS_DISABLED",
    "UNAUTHORIZED",
    "TIMEOUT",
    "HOST_ERROR",
    "NOT_FOUND",
    "BAD_REQUEST",
    "OPTION_NOT_FOUND",
    "OPTION_LOCKED",
    "ATTACH_UNSUPPORTED",
    "FILE_NOT_ALLOWED",
    "FILE_TOO_LARGE",
    "ATTACH_TIMEOUT",
    "INVALID_ARGS",
    "PLATFORM_BUSY",
    "RATE_LIMIT",
    "CAPTCHA"
  ];
  var RETRYABLE_CODES = ["PLATFORM_BUSY", "RATE_LIMIT"];
  var OP_HOOK = {
    "chats.list": "list",
    "chats.get": "get",
    "chats.export": null,
    "chats.create": "create",
    "chats.rename": "rename",
    "chats.delete": "delete",
    "chats.send": "send",
    "platform.capabilities": "capabilities",
    "containers.list": "containers",
    "containers.chats": "containerChats",
    "containers.create": "containerCreate",
    "containers.update": "containerUpdate",
    "containers.delete": "containerDelete",
    "containers.move_chat": "containerMoveChat",
    "chats.ask_selection": "askSelection",
    "chats.side_ask": "sideAsk",
    "platform.host_state": "hostState"
  };
  var RpcError = class extends Error {
    constructor(code, message, details) {
      super(message);
      this.code = code;
      if (details) this.details = details;
    }
  };
  function ok(id, data) {
    return { id, ok: true, data };
  }
  function fail(id, code, message, details) {
    const error = { code, message: String(message || code) };
    if (RETRYABLE_CODES.indexOf(code) >= 0) details = Object.assign({}, details, { retryable: true });
    if (details && typeof details === "object") error.details = details;
    return { id, ok: false, error };
  }
  function bytesToB64(bytes) {
    let bin = "";
    const step = 32768;
    for (let i3 = 0; i3 < bytes.length; i3 += step) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i3, i3 + step));
    }
    return btoa(bin);
  }
  function toProtocolFile(f3) {
    const file = { name: f3.filename, mime: f3.mime };
    if (typeof f3.data === "string") file.text = f3.data;
    else file.b64 = bytesToB64(f3.data instanceof Uint8Array ? f3.data : new Uint8Array(f3.data));
    return file;
  }
  function normalizePayload(platform, raw) {
    const p3 = raw || {};
    const out = {
      platform,
      url: p3.url || location.href,
      title: p3.title || "chat",
      chatId: p3.chatId || "",
      model: p3.model || "",
      userName: p3.userName || "",
      userHandle: p3.userHandle || "",
      userEmail: p3.userEmail || "",
      messages: Array.isArray(p3.messages) ? p3.messages : []
    };
    if (p3.branch === "all" || p3.branch === "active") out.branch = p3.branch;
    if (p3.context != null) out.context = p3.context;
    if (p3.warnings != null) out.warnings = p3.warnings;
    if (p3.incomplete != null) out.incomplete = p3.incomplete;
    if (p3.notes != null) out.notes = p3.notes;
    if (p3.fileKey != null && p3.fileKey !== "") out.fileKey = p3.fileKey;
    if (p3.source != null && p3.source !== "") out.source = p3.source;
    if (Array.isArray(p3.exportFiles) && p3.exportFiles.length) out.exportFiles = p3.exportFiles;
    if (typeof p3.attachmentCount === "number") out.attachmentCount = p3.attachmentCount;
    if (Array.isArray(out.messages)) {
      out.messages = out.messages.map(function(m3) {
        if (!m3 || typeof m3 !== "object") return m3;
        if (!Array.isArray(m3.attachments) || !m3.attachments.length) return m3;
        return Object.assign({}, m3, {
          attachments: m3.attachments.map(function(a3) {
            if (!a3 || typeof a3 !== "object") return a3;
            return {
              id: a3.id == null ? null : String(a3.id),
              name: String(a3.name || "file"),
              mime: a3.mime == null ? null : String(a3.mime),
              size: typeof a3.size === "number" ? a3.size : null,
              kind: a3.kind || "generated",
              status: a3.status || "name-only",
              relPath: a3.relPath == null ? null : String(a3.relPath)
            };
          })
        });
      });
    }
    return out;
  }
  function loadPayload(entry, args, ctx) {
    const chatId = args && args.chatId || "";
    const branch = args && args.branch ? String(args.branch) : "active";
    if (entry.ops.get) return Promise.resolve(entry.ops.get({ chatId, branch }, ctx));
    if (!chatId || chatId === entry.chatId()) return entry.getData();
    throw new RpcError("HOST_ERROR", "not implemented");
  }
  function exportChat(CE2, entry, args, ctx) {
    const formats = Array.isArray(args.formats) ? args.formats : [];
    if (!formats.length) throw new RpcError("BAD_REQUEST", "formats must be a non-empty array");
    return Promise.resolve(loadPayload(entry, args, ctx)).then(function(raw) {
      const payload = normalizePayload(entry.id, raw);
      const settings = typeof CE2.getPlatformSettings === "function" ? CE2.getPlatformSettings() : null;
      const exportSchemas = args && args.exportSchemas || settings && settings.exportSchemas || null;
      const schema = args && args.schema ? String(args.schema) : "";
      return CE2.buildExportBundle(
        Object.assign({}, payload, {
          formats,
          exportSchemas,
          schema: schema || void 0,
          exportFiles: payload.exportFiles,
          attachmentCount: payload.attachmentCount
        })
      ).then(function(bundle) {
        return { files: bundle.files.map(toProtocolFile), payload };
      });
    });
  }
  function runOp(CE2, entry, op, args) {
    const ctx = { platform: entry.id, getData: entry.getData, chatId: entry.chatId, CE: CE2 };
    if (op === "chats.export") return exportChat(CE2, entry, args, ctx);
    if (op === "chats.get") {
      return Promise.resolve(loadPayload(entry, args, ctx)).then(function(raw) {
        return normalizePayload(entry.id, raw);
      });
    }
    const hook = entry.ops[OP_HOOK[op]];
    if (!hook) {
      if (op === "containers.list" || op === "containers.chats") {
        return { items: [], nextCursor: null };
      }
      if (op === "containers.create" || op === "containers.update" || op === "containers.delete" || op === "containers.move_chat") {
        throw new RpcError("HOST_ERROR", "not implemented");
      }
      if (op === "chats.side_ask") {
        throw new RpcError("HOST_ERROR", "side chat is only supported on grok");
      }
      throw new RpcError("HOST_ERROR", "not implemented");
    }
    return hook(args, ctx);
  }
  function dispatchRpc(msg) {
    const CE2 = window.ChatExport;
    const id = String(msg && msg.id || "");
    const op = msg && msg.op;
    const platform = msg && msg.platform;
    const args = msg && msg.args || {};
    if (!Object.prototype.hasOwnProperty.call(OP_HOOK, op)) {
      return Promise.resolve(fail(id, "BAD_REQUEST", "unknown op: " + op));
    }
    if (CE2 && typeof CE2.isPlatformEnabled === "function" && !CE2.isPlatformEnabled(platform)) {
      return Promise.resolve(fail(id, "PLATFORM_DISABLED", "platform " + platform + " is disabled"));
    }
    const entry = CE2 && CE2.platforms[platform];
    if (!entry) {
      return Promise.resolve(fail(id, "NOT_FOUND", "platform " + platform + " is not loaded in this tab"));
    }
    return Promise.resolve().then(function() {
      return runOp(CE2, entry, op, args);
    }).then(
      function(data) {
        return ok(id, data);
      },
      function(err) {
        const code = err && ERROR_CODES.indexOf(err.code) >= 0 ? err.code : "HOST_ERROR";
        return fail(id, code, err && err.message || err, err && err.details);
      }
    );
  }
  function runtimeAlive() {
    try {
      return !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
    } catch (e3) {
      return false;
    }
  }
  function installRpcListener() {
    if (!runtimeAlive() || !chrome.runtime.onMessage) return;
    const gen = (Number(window.__chatExportRpcGen) || 0) + 1;
    window.__chatExportRpcGen = gen;
    try {
      chrome.runtime.onMessage.addListener(function(msg, _sender, sendResponse) {
        if (!msg || window.__chatExportRpcGen !== gen) return false;
        if (!runtimeAlive()) return false;
        if (msg.type === PING_TYPE) {
          const CE2 = window.ChatExport;
          sendResponse({ ok: true, platforms: CE2 && CE2.platforms ? Object.keys(CE2.platforms) : [] });
          return false;
        }
        if (msg.type !== RPC_TYPE) return false;
        dispatchRpc(msg).then(sendResponse);
        return true;
      });
    } catch (e3) {
    }
  }

  // src/ops/helpers.js
  var helpers_exports = {};
  __export(helpers_exports, {
    OPS_CONST: () => OPS_CONST,
    buildHostState: () => buildHostState,
    clampLimit: () => clampLimit,
    classifyBusyText: () => classifyBusyText,
    classifyGateKind: () => classifyGateKind,
    clickEl: () => clickEl,
    closeMenu: () => closeMenu,
    composerReady: () => composerReady,
    detectBusyBanner: () => detectBusyBanner,
    dispatchEnter: () => dispatchEnter,
    ensureComposerSubmitted: () => ensureComposerSubmitted,
    fillEditable: () => fillEditable,
    fillRichComposer: () => fillRichComposer,
    fillTextarea: () => fillTextarea,
    findBusyBanners: () => findBusyBanners,
    findCaptchaWidgets: () => findCaptchaWidgets,
    findStopControl: () => findStopControl,
    guardBusy: () => guardBusy,
    hostErr: () => hostErr,
    isSoftPaywallOnly: () => isSoftPaywallOnly,
    locateMenuRoot: () => locateMenuRoot,
    matchOption: () => matchOption,
    matchQuery: () => matchQuery,
    normalizeId: () => normalizeId,
    openMenu: () => openMenu,
    parseUsageFromText: () => parseUsageFromText,
    pickMenuItem: () => pickMenuItem,
    preferGateHit: () => preferGateHit,
    quoteSelectionPrompt: () => quoteSelectionPrompt,
    readMenuItems: () => readMenuItems,
    setFileInputFiles: () => setFileInputFiles,
    setNativeValue: () => setNativeValue,
    sleep: () => sleep,
    softNavigate: () => softNavigate,
    testTitle: () => testTitle,
    throwBusy: () => throwBusy,
    toIso: () => toIso,
    waitAttachChips: () => waitAttachChips,
    waitFor: () => waitFor
  });

  // src/ops/menu.js
  var ITEM_ROLES = ["menuitem", "menuitemcheckbox", "menuitemradio", "option"];
  function pageView(doc) {
    return doc && doc.defaultView || (typeof window !== "undefined" ? window : null);
  }
  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    var r3 = el.getBoundingClientRect();
    if (r3.width <= 0 || r3.height <= 0) return false;
    var st = pageView(el.ownerDocument);
    if (st && st.getComputedStyle) {
      var cs = st.getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    }
    return true;
  }
  function itemLabel(el) {
    var bits = [];
    var aria = el.getAttribute("aria-label");
    if (aria) bits.push(aria.trim());
    var labelled = el.getAttribute("aria-labelledby");
    if (labelled && el.ownerDocument) {
      var parts = labelled.split(/\s+/);
      for (var i3 = 0; i3 < parts.length; i3++) {
        var ref = el.ownerDocument.getElementById(parts[i3]);
        if (ref) bits.push((ref.textContent || "").replace(/\s+/g, " ").trim());
      }
    }
    bits.push((el.textContent || "").replace(/\s+/g, " ").trim());
    return bits.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  }
  function isLockedItem(el, label) {
    if (!el) return false;
    if (el.getAttribute("data-locked") === "true" || el.getAttribute("aria-disabled") === "true") {
      var t3 = (label || "").toLowerCase();
      if (/pro\+|max|upgrade|premium|премиум|перейти на/i.test(t3)) return true;
    }
    var t22 = (label || "").toLowerCase();
    if (/\b(pro\+|pro plus|max only|agent upgrade|upgrade)\b/i.test(t22)) return true;
    if (/перейти на grok\.com/i.test(t22)) return true;
    var cls = String(el.className || "");
    if (/\blocked\b|\bdisabled\b/i.test(cls) && el.getAttribute("aria-disabled") === "true") {
      if (/pro|max|upgrade|premium/i.test(t22)) return true;
    }
    return el.getAttribute("data-ce-locked") === "true";
  }
  function menuItemNodes(root) {
    var out = [];
    var seen = /* @__PURE__ */ new Set();
    function add(el) {
      if (!el || seen.has(el)) return;
      seen.add(el);
      out.push(el);
    }
    var i3;
    var role;
    var nodes = root.querySelectorAll("[role]");
    for (i3 = 0; i3 < nodes.length; i3++) {
      role = (nodes[i3].getAttribute("role") || "").toLowerCase();
      if (ITEM_ROLES.indexOf(role) >= 0) add(nodes[i3]);
    }
    var lis = root.querySelectorAll('li[class*="ActionList-ActionListItem" i], li.prc-ActionList-ActionListItem');
    for (i3 = 0; i3 < lis.length; i3++) add(lis[i3]);
    if (root.getAttribute && ITEM_ROLES.indexOf((root.getAttribute("role") || "").toLowerCase()) >= 0) {
      add(root);
    }
    return out;
  }
  function locateMenuRoot(doc, trigger) {
    if (!doc) return null;
    if (trigger) {
      var controls = trigger.getAttribute("aria-controls");
      if (controls) {
        var ids = String(controls).split(/\s+/);
        for (var c3 = 0; c3 < ids.length; c3++) {
          var linked = doc.getElementById(ids[c3]);
          if (linked && linked.isConnected) return linked;
        }
      }
      var expanded = trigger.getAttribute("aria-expanded");
      if (expanded === "true") {
        var next = trigger.nextElementSibling;
        if (next && (next.querySelector("li") || next.getAttribute("role") === "menu")) return next;
      }
    }
    var menus = doc.querySelectorAll('[role="menu"], [role="listbox"]');
    var i3;
    for (i3 = menus.length - 1; i3 >= 0; i3--) {
      if (isVisible(menus[i3])) return menus[i3];
    }
    var portals = doc.querySelectorAll(
      '#__primerPortalRoot__, [id*="primer-portal" i], [data-portal], [data-radix-popper-content-wrapper]'
    );
    for (i3 = portals.length - 1; i3 >= 0; i3--) {
      if (!portals[i3].querySelector) continue;
      var portalMenu = portals[i3].querySelector(
        '[role="menu"], [role="listbox"], [data-testid="action-list"], ul[class*="ActionList" i]'
      );
      if (portalMenu && (isVisible(portalMenu) || portalMenu.querySelector("li"))) return portalMenu;
      if (portals[i3].querySelector("li") && isVisible(portals[i3])) return portals[i3];
    }
    var overlays = doc.querySelectorAll(
      '[data-testid="action-list"], [class*="ActionList" i], ul.prc-ActionList-ActionList'
    );
    for (i3 = overlays.length - 1; i3 >= 0; i3--) {
      if (!isVisible(overlays[i3]) && !overlays[i3].querySelector("li")) continue;
      var inner = overlays[i3].querySelector('[role="menu"], [role="listbox"], ul');
      if (inner && (isVisible(inner) || inner.querySelector("li"))) return inner;
      if (overlays[i3].querySelector("li")) return overlays[i3];
    }
    return null;
  }
  async function openMenu(trigger, opts) {
    opts = opts || {};
    if (!trigger) throw new Error("menu trigger missing");
    var doc = trigger.ownerDocument;
    var timeoutMs = opts.timeoutMs != null ? opts.timeoutMs : 1e4;
    var attempts = opts.retries != null ? opts.retries : 2;
    var a3;
    var lastErr = null;
    for (a3 = 0; a3 <= attempts; a3++) {
      if (a3 > 0) closeMenu(doc);
      clickEl(trigger);
      try {
        return await waitFor(
          function() {
            return locateMenuRoot(doc, trigger);
          },
          Object.assign({}, opts, {
            timeoutMs: Math.floor(timeoutMs / (attempts + 1)) + (a3 === attempts ? 2e3 : 0),
            message: opts.message || "menu did not open"
          })
        );
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("menu did not open");
  }
  function readMenuItems(root) {
    if (!root) return [];
    var nodes = menuItemNodes(root);
    var items = [];
    var i3;
    var el;
    var role;
    var label;
    var checked;
    for (i3 = 0; i3 < nodes.length; i3++) {
      el = nodes[i3];
      role = (el.getAttribute("role") || "").toLowerCase();
      if (!role && el.tagName === "LI") role = "menuitem";
      label = itemLabel(el);
      checked = null;
      if (role === "menuitemcheckbox" || role === "menuitemradio" || role === "option") {
        var ac = el.getAttribute("aria-checked");
        if (ac === "true" || ac === "false") checked = ac === "true";
        else if (el.getAttribute("aria-selected") === "true") checked = true;
      }
      var disabled = el.getAttribute("aria-disabled") === "true" || el.hasAttribute("disabled") || el.getAttribute("data-disabled") === "true";
      items.push({
        el,
        role,
        label,
        checked,
        disabled,
        locked: isLockedItem(el, label)
      });
    }
    return items;
  }
  function matchMenuItem(item, matcher) {
    if (typeof matcher === "function") return !!matcher(item);
    if (matcher instanceof RegExp) return matcher.test(item.label || "");
    var m3 = String(matcher || "").trim().toLowerCase();
    if (!m3) return false;
    var label = String(item.label || "").toLowerCase();
    return label === m3 || label.indexOf(m3) >= 0;
  }
  function pickMenuItem(root, matcher, opts) {
    opts = opts || {};
    var maxScroll = opts.maxScroll != null ? opts.maxScroll : 40;
    var s3;
    for (s3 = 0; s3 <= maxScroll; s3++) {
      var items = readMenuItems(root);
      var i3;
      for (i3 = 0; i3 < items.length; i3++) {
        if (items[i3].disabled) continue;
        if (matchMenuItem(items[i3], matcher)) {
          try {
            if (items[i3].el.scrollIntoView) items[i3].el.scrollIntoView({ block: "nearest" });
          } catch (e3) {
          }
          clickEl(items[i3].el);
          return items[i3];
        }
      }
      var scroller = root.scrollHeight > root.clientHeight + 4 && root || root.querySelector('[style*="overflow"], [class*="Scroll" i], ul') || root;
      if (scroller && scroller.scrollTop != null) {
        var before = scroller.scrollTop;
        scroller.scrollTop = before + Math.max(48, Math.floor((scroller.clientHeight || 120) * 0.8));
        if (scroller.scrollTop === before) break;
      } else {
        break;
      }
    }
    return null;
  }
  function closeMenu(doc) {
    doc = doc || (typeof document !== "undefined" ? document : null);
    if (!doc) return;
    try {
      var hits = findCaptchaWidgets(doc);
      if (hits && hits.length) return;
    } catch (eGuard) {
    }
    var view = pageView(doc);
    var keyInit = { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true };
    var target = doc.body || doc.documentElement;
    try {
      target.dispatchEvent(new view.KeyboardEvent("keydown", keyInit));
      target.dispatchEvent(new view.KeyboardEvent("keyup", keyInit));
    } catch (e3) {
      target.dispatchEvent(new KeyboardEvent("keydown", keyInit));
      target.dispatchEvent(new KeyboardEvent("keyup", keyInit));
    }
  }

  // src/ops/files.js
  function b64ToBytes(b64) {
    var bin = atob(String(b64 || ""));
    var out = new Uint8Array(bin.length);
    var i3;
    for (i3 = 0; i3 < bin.length; i3++) out[i3] = bin.charCodeAt(i3);
    return out;
  }
  function assignInputFiles(input, fileList) {
    try {
      input.files = fileList;
      if (input.files && input.files.length) return;
    } catch (e3) {
    }
    try {
      Object.defineProperty(input, "files", { configurable: true, writable: true, value: fileList });
    } catch (e22) {
      hostErr("ATTACH_UNSUPPORTED", e22 && e22.message || "cannot set file input");
    }
  }
  function setFileInputFiles(input, wireFiles) {
    if (!input || String(input.type || "").toLowerCase() !== "file") {
      hostErr("ATTACH_UNSUPPORTED", "file input not found");
    }
    var list = Array.isArray(wireFiles) ? wireFiles : [];
    if (!list.length) return 0;
    var doc = input.ownerDocument;
    var view = doc.defaultView || window;
    if (!view || !view.File || !view.DataTransfer) {
      hostErr("ATTACH_UNSUPPORTED", "File/DataTransfer unavailable");
    }
    var dt = new view.DataTransfer();
    var i3;
    var wf;
    var bytes;
    var file;
    for (i3 = 0; i3 < list.length; i3++) {
      wf = list[i3] || {};
      bytes = b64ToBytes(wf.b64);
      if (wf.size != null && Number(wf.size) >= 0 && bytes.length > Number(wf.size)) {
        hostErr("FILE_TOO_LARGE", wf.name || "file");
      }
      file = new view.File([bytes], wf.name || "upload.bin", { type: wf.mime || "application/octet-stream" });
      dt.items.add(file);
    }
    assignInputFiles(input, dt.files);
    try {
      input.dispatchEvent(new view.Event("input", { bubbles: true }));
      input.dispatchEvent(new view.Event("change", { bubbles: true }));
    } catch (e3) {
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return dt.files.length;
  }
  function countAttachChips(root) {
    if (!root || !root.querySelectorAll) return 0;
    var sel = [
      '[data-testid*="attach" i]:not(button):not(input)',
      '[data-testid*="file-chip" i]',
      '[data-testid*="composer-attachment" i]',
      '[class*="AttachmentChip" i]',
      '[class*="attachment-chip" i]',
      '[class*="file-chip" i]',
      '[aria-label*="attached file" i]',
      '[aria-label*="\u043F\u0440\u0438\u043A\u0440\u0435\u043F\u043B" i]'
    ].join(",");
    var nodes = root.querySelectorAll(sel);
    var n2 = 0;
    var i3;
    for (i3 = 0; i3 < nodes.length; i3++) {
      if (nodes[i3].tagName === "INPUT") continue;
      if (nodes[i3].getAttribute && nodes[i3].getAttribute("role") === "progressbar") continue;
      n2++;
    }
    return n2;
  }
  function inputHasFiles(input, n2, names) {
    if (!input || !input.files) return false;
    if (input.files.length < n2) return false;
    if (!names || !names.length) return true;
    var have = {};
    var i3;
    for (i3 = 0; i3 < input.files.length; i3++) have[String(input.files[i3].name || "").toLowerCase()] = true;
    for (i3 = 0; i3 < names.length; i3++) {
      if (!have[String(names[i3] || "").toLowerCase()]) return false;
    }
    return true;
  }
  function rootHasFileNames(root, names) {
    if (!root || !names || !names.length) return false;
    var text = String(root.textContent || "").toLowerCase();
    var i3;
    for (i3 = 0; i3 < names.length; i3++) {
      if (text.indexOf(String(names[i3] || "").toLowerCase()) < 0) return false;
    }
    return true;
  }
  function waitAttachChips(composer, expectedCount, opts) {
    opts = opts || {};
    var n2 = Math.max(0, Number(expectedCount) || 0);
    if (n2 === 0) return Promise.resolve(0);
    var root = composer && composer.querySelectorAll ? composer : document;
    var names = Array.isArray(opts.names) ? opts.names : null;
    var fileInput = opts.fileInput || null;
    var baseMs = opts.timeoutMs != null ? opts.timeoutMs : Math.min(12e4, 45e3 + n2 * 2e4);
    return waitFor(
      function() {
        if (fileInput && inputHasFiles(fileInput, n2, names)) {
          var chipsReady = countAttachChips(root) >= n2 || rootHasFileNames(root, names);
          var spinners = root.querySelectorAll(
            '[role="progressbar"], [data-testid*="spinner" i], [class*="spinner" i]'
          );
          if (chipsReady && (spinners.length === 0 || opts.allowSpinner)) return n2;
          if (inputHasFiles(fileInput, n2, names) && (spinners.length === 0 || opts.allowSpinner)) return n2;
        }
        var chips = countAttachChips(root);
        if (names && rootHasFileNames(root, names) && chips >= 1) chips = Math.max(chips, names.length);
        var busy = root.querySelectorAll('[role="progressbar"], [data-testid*="spinner" i], [class*="spinner" i]');
        if (chips >= n2 && busy.length === 0) return chips;
        if (chips >= n2 && opts.allowSpinner) return chips;
        return null;
      },
      {
        timeoutMs: baseMs,
        intervalMs: opts.intervalMs != null ? opts.intervalMs : 250,
        message: opts.message || "ATTACH_TIMEOUT"
      }
    );
  }

  // src/ops/options.js
  var WELL_KNOWN = [
    [/(размышлен|thinking)/i, "thinking"],
    [/(быстр|fast)/i, "fast"],
    [/(глубок[\s\S]*?исслед|deep[\s-]*research)/i, "deep-research"],
    [/(^ask\b|спроси)/i, "ask"],
    [/(agent)/i, "agent"],
    [/(авто|auto)/i, "auto"],
    [/(эксперт|expert)/i, "expert"],
    [/(тяжёл|heavy)/i, "heavy"],
    [/(build)/i, "build"],
    [/(^think\b|мысл)/i, "think"],
    [/(^efficiency\b|efficiency)/i, "efficiency"],
    [/(^balance\b|balance)/i, "balance"],
    [/(^intelligence\b|intelligence)/i, "intelligence"],
    [/(сфокусир|focused)/i, "focused"]
  ];
  function stripDiacritics(s3) {
    try {
      return String(s3).normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    } catch (e3) {
      return String(s3);
    }
  }
  function normalizeId(label) {
    var raw = String(label == null ? "" : label).trim();
    if (!raw) return "";
    var i3;
    for (i3 = 0; i3 < WELL_KNOWN.length; i3++) {
      if (WELL_KNOWN[i3][0].test(raw)) return WELL_KNOWN[i3][1];
    }
    return stripDiacritics(raw).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function normToken(s3) {
    return stripDiacritics(String(s3 || "")).trim().toLowerCase();
  }
  function matchOption(options, wanted) {
    if (!wanted && wanted !== 0) return null;
    if (!Array.isArray(options) || !options.length) return null;
    var w4 = normToken(wanted);
    var slug = normalizeId(wanted);
    var i3;
    var opt;
    for (i3 = 0; i3 < options.length; i3++) {
      opt = options[i3];
      if (!opt) continue;
      if (normToken(opt.id) === w4 || normToken(opt.label) === w4) return opt;
      if (slug && (normToken(opt.id) === slug || normalizeId(opt.label) === slug)) return opt;
    }
    for (i3 = 0; i3 < options.length; i3++) {
      opt = options[i3];
      if (!opt) continue;
      if (w4 && normToken(opt.label).indexOf(w4) >= 0) return opt;
      if (slug && normalizeId(opt.label).indexOf(slug) >= 0) return opt;
    }
    return null;
  }

  // src/ops/helpers.js
  var LIST_LIMIT_MAX = 100;
  var LIST_LIMIT_DEFAULT = 20;
  var TEST_PREFIX = "[ce-test]";
  function sleep(ms) {
    return new Promise(function(resolve) {
      setTimeout(resolve, Math.max(0, Number(ms) || 0));
    });
  }
  function clampLimit(n2) {
    var v3 = Number(n2);
    if (!Number.isFinite(v3) || v3 < 1) return LIST_LIMIT_DEFAULT;
    return Math.min(LIST_LIMIT_MAX, Math.floor(v3));
  }
  function matchQuery(title, query) {
    var q3 = String(query || "").trim().toLowerCase();
    if (!q3) return true;
    return String(title || "").toLowerCase().indexOf(q3) >= 0;
  }
  function toIso(value) {
    if (value == null || value === "") return null;
    if (typeof value === "number" && Number.isFinite(value)) {
      var ms = value < 1e12 ? value * 1e3 : value;
      var d3 = new Date(ms);
      return Number.isNaN(d3.getTime()) ? null : d3.toISOString();
    }
    var s3 = String(value).trim();
    if (!s3) return null;
    if (/^\d+(\.\d+)?$/.test(s3)) return toIso(Number(s3));
    var d22 = new Date(s3);
    return Number.isNaN(d22.getTime()) ? null : d22.toISOString();
  }
  function testTitle(title) {
    var t3 = String(title || "").trim();
    if (!t3) return TEST_PREFIX + " chat";
    if (t3.indexOf(TEST_PREFIX) === 0) return t3;
    return TEST_PREFIX + " " + t3;
  }
  function quoteSelectionPrompt(selection, prompt) {
    var sel = String(selection || "").trim();
    var q3 = String(prompt || "").trim();
    if (!sel) return q3;
    var quoted = sel.split(/\r?\n/).map(function(line) {
      return "> " + line;
    }).join("\n");
    if (!q3) return quoted;
    return quoted + "\n\n" + q3;
  }
  function waitFor(check, opts) {
    opts = opts || {};
    var timeoutMs = opts.timeoutMs != null ? opts.timeoutMs : 3e4;
    var intervalMs = opts.intervalMs != null ? opts.intervalMs : 200;
    var started = Date.now();
    return new Promise(function(resolve, reject) {
      function tick() {
        var v3;
        try {
          v3 = check();
        } catch (err) {
          reject(err);
          return;
        }
        if (v3) {
          resolve(v3);
          return;
        }
        if (Date.now() - started >= timeoutMs) {
          reject(new Error(opts.message || "timeout"));
          return;
        }
        setTimeout(tick, intervalMs);
      }
      tick();
    });
  }
  function setNativeValue(el, value) {
    if (!el) return;
    var view = el.ownerDocument.defaultView || window;
    var proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, "value");
    try {
      if (desc && desc.set) desc.set.call(el, value);
      else el.value = value;
    } catch (e3) {
      try {
        el.value = value;
      } catch (e22) {
      }
    }
    try {
      el.dispatchEvent(new view.Event("input", { bubbles: true }));
      el.dispatchEvent(new view.Event("change", { bubbles: true }));
    } catch (e3) {
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  function fillTextarea(el, value) {
    if (!el) throw new Error("composer not found");
    try {
      el.focus();
    } catch (e3) {
    }
    setNativeValue(el, value == null ? "" : String(value));
    return Promise.resolve();
  }
  function fillEditable(el, text) {
    if (!el) throw new Error("composer not found");
    var value = String(text == null ? "" : text);
    var view = el.ownerDocument.defaultView || window;
    try {
      el.focus();
    } catch (e3) {
    }
    if (el.isContentEditable || el.getAttribute("contenteditable") === "true") {
      el.textContent = value;
      try {
        el.dispatchEvent(
          new view.InputEvent("input", {
            bubbles: true,
            cancelable: true,
            data: value,
            inputType: "insertText"
          })
        );
      } catch (e22) {
        el.dispatchEvent(new view.Event("input", { bubbles: true }));
      }
      return;
    }
    setNativeValue(el, value);
  }
  function selectEditableContents(el) {
    try {
      var view = el.ownerDocument.defaultView || window;
      var sel = view.getSelection();
      var range = el.ownerDocument.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      return true;
    } catch (e3) {
      return false;
    }
  }
  function editableHasText(el, value) {
    var cur = String(el && (el.innerText || el.textContent) || "").replace(/\u00a0/g, " ").trim();
    var want = String(value || "").replace(/\u00a0/g, " ").trim();
    if (!want) return !!cur;
    return cur === want;
  }
  function fillRichComposer(el, text) {
    if (!el) throw new Error("composer not found");
    var value = String(text == null ? "" : text);
    var view = el.ownerDocument.defaultView || window;
    try {
      el.focus();
    } catch (e3) {
    }
    selectEditableContents(el);
    try {
      var dt = new view.DataTransfer();
      dt.setData("text/plain", value);
      var pasteEv;
      try {
        pasteEv = new view.ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: dt
        });
      } catch (ePaste) {
        pasteEv = new view.Event("paste", { bubbles: true, cancelable: true });
        try {
          Object.defineProperty(pasteEv, "clipboardData", { value: dt });
        } catch (eProp) {
        }
      }
      el.dispatchEvent(pasteEv);
    } catch (e22) {
    }
    if (editableHasText(el, value)) return "paste";
    try {
      selectEditableContents(el);
      if (el.ownerDocument.execCommand("insertText", false, value) && editableHasText(el, value)) {
        return "execCommand";
      }
    } catch (e4) {
    }
    fillEditable(el, value);
    return editableHasText(el, value) ? "textContent" : "failed";
  }
  function clickEl(el) {
    if (!el) throw new Error("click target missing");
    var view = el.ownerDocument.defaultView || window;
    var ME = view.MouseEvent || MouseEvent;
    var PE = view.PointerEvent || null;
    if (typeof el.scrollIntoView === "function") {
      try {
        el.scrollIntoView({ block: "nearest", inline: "nearest" });
      } catch (e3) {
      }
    }
    var rect = el.getBoundingClientRect();
    var x4 = rect.left + Math.max(1, Math.min(rect.width / 2, 12));
    var y3 = rect.top + Math.max(1, Math.min(rect.height / 2, 12));
    var down = {
      bubbles: true,
      cancelable: true,
      view,
      clientX: x4,
      clientY: y3,
      screenX: x4,
      screenY: y3,
      button: 0,
      buttons: 1,
      detail: 1,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true
    };
    var up = Object.assign({}, down, { buttons: 0 });
    if (PE) el.dispatchEvent(new PE("pointerdown", down));
    el.dispatchEvent(new ME("mousedown", down));
    if (PE) el.dispatchEvent(new PE("pointerup", up));
    el.dispatchEvent(new ME("mouseup", up));
    el.dispatchEvent(new ME("click", up));
  }
  function dispatchEnter(el) {
    if (!el) return;
    var view = el.ownerDocument.defaultView || window;
    try {
      el.focus();
    } catch (e3) {
    }
    var init = {
      key: "Enter",
      code: "Enter",
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
      view
    };
    try {
      el.dispatchEvent(new view.KeyboardEvent("keydown", init));
      el.dispatchEvent(new view.KeyboardEvent("keypress", init));
      el.dispatchEvent(new view.KeyboardEvent("keyup", init));
    } catch (e22) {
      el.dispatchEvent(new KeyboardEvent("keydown", init));
      el.dispatchEvent(new KeyboardEvent("keyup", init));
    }
  }
  function composerHasDraft(input) {
    if (!input) return false;
    var tag = String(input.tagName || "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "INPUT") {
      return !!String(input.value || "").trim();
    }
    return !!String(input.innerText || input.textContent || "").trim();
  }
  async function ensureComposerSubmitted(opts) {
    opts = opts || {};
    var send = opts.send;
    var input = opts.input;
    var isDone = opts.isDone;
    if (typeof isDone !== "function") throw new Error("isDone required");
    var timeoutMs = opts.timeoutMs != null ? opts.timeoutMs : 5e3;
    if (send) clickEl(send);
    try {
      await waitFor(isDone, { timeoutMs: 2e3, intervalMs: 100, message: "click submit pending" });
      return "click";
    } catch (e1) {
    }
    try {
      if (isDone()) return "click-late";
    } catch (eLate) {
    }
    if (send && (send.disabled || send.getAttribute("aria-disabled") === "true")) {
      await waitFor(isDone, {
        timeoutMs,
        intervalMs: 150,
        message: opts.message || "composer submit failed"
      });
      return "click-disabled";
    }
    var emptied = false;
    try {
      emptied = !!(input && !composerHasDraft(input));
    } catch (eEmpty) {
    }
    if (emptied) {
      await waitFor(isDone, {
        timeoutMs,
        intervalMs: 150,
        message: opts.message || "composer submit failed"
      });
      return "cleared";
    }
    if (input) dispatchEnter(input);
    if (send && !(send.disabled || send.getAttribute("aria-disabled") === "true")) {
      clickEl(send);
    }
    await waitFor(isDone, {
      timeoutMs,
      intervalMs: 150,
      message: opts.message || "composer submit failed"
    });
    return "retry";
  }
  function softNavigate(path) {
    var url = path;
    if (path.indexOf("http") !== 0) {
      url = location.origin + (path.charAt(0) === "/" ? path : "/" + path);
    }
    if (location.href === url) return;
    history.pushState({}, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
  var OPS_CONST = Object.freeze({
    LIST_LIMIT_MAX,
    LIST_LIMIT_DEFAULT,
    TEST_PREFIX
  });
  function hostErr(code, message, details) {
    var CE2 = typeof window !== "undefined" && window.ChatExport;
    if (CE2 && typeof CE2.RpcError === "function") {
      throw new CE2.RpcError(code, message, details);
    }
    var err = new Error(message);
    err.code = code;
    if (details) err.details = details;
    throw err;
  }
  var RATE_LIMIT_RE = /rate.?limit|too many (requests|messages)|usage limit|message limit|daily limit|limit reached|reached (your|the) (\w+ )?(limit|cap)|quota exceeded|you('ve| have) reached (your |the )?(quota|message limit|limit)|free (plan|preview|tier)|upgrade to (pro|plus|max)|try a more powerful model|more powerful model|перейти на (pro|плюс|макс)|бесплатн\S* (предпросмотр|план|тариф)|слишком много (запросов|сообщений)|лимит (запросов|сообщений)|достигнут\S* (\S+ )?лимит|превышен\S* (\S+ )?лимит|请求过于频繁|请求频率/i;
  var PAYWALL_RE = /free (plan|preview|tier)|upgrade to (pro|plus|max)|try a more powerful model|more powerful model|перейти на (pro|плюс|макс)|бесплатн\S* (предпросмотр|план|тариф)/i;
  var HARD_RATE_LIMIT_RE = /rate.?limit|too many (requests|messages)|usage limit|message limit|daily limit|limit reached|reached (your|the) (\w+ )?(limit|cap)|quota exceeded|you('ve| have) reached (your |the )?(quota|message limit|limit)|слишком много (запросов|сообщений)|лимит (запросов|сообщений)|достигнут\S* (\S+ )?лимит|превышен\S* (\S+ )?лимит|请求过于频繁|请求频率/i;
  function isSoftPaywallOnly(text) {
    var t3 = String(text || "");
    return PAYWALL_RE.test(t3) && !HARD_RATE_LIMIT_RE.test(t3);
  }
  var AUTH_WALL_RE = /sign up and (repeat|continue|sign in)|sign in to continue|log in to continue|please (sign|log) in|зарегистрируйтесь|войдите,? чтобы|войти,? чтобы продолж/i;
  var PLATFORM_BUSY_RE = /heavy (load|usage|traffic)|high demand|(at|over) capacity|overloaded|temporarily unavailable|service unavailable|something went wrong|try again (later|in|shortly|soon)|перегруж|высок\S* нагрузк|временно недоступ|попробуйте (\S+ )?(позже|снова|ещ[её] раз)|что-то пошло не так/i;
  var CAPTCHA_RE = /\b(h?captcha|recaptcha|turnstile|arkose|funcaptcha)\b|verify you are (a )?human|are you a robot|prove you are human|i'?m not a robot|я не робот|пройдите проверку|cloudflare.*(checking|challenge)|checking your browser|please complete the captcha|complete the (security )?challenge|请完成验证|完成验证|安全验证|验证码|进行人机验证|滑块验证/i;
  var ASSISTANT_BODY_RE = /^(thinking|thought process|reasoning|рассуждение|思考中|推理中|思考过程)/i;
  var CAPTCHA_IFRAME_SELECTOR = [
    'iframe[src*="recaptcha" i]',
    'iframe[src*="hcaptcha" i]',
    'iframe[src*="challenges.cloudflare.com" i]',
    'iframe[src*="cf-turnstile" i]',
    'iframe[src*="turnstile" i]',
    'iframe[src*="arkoselabs" i]',
    'iframe[src*="funcaptcha" i]',
    'iframe[title*="captcha" i]',
    "[data-sitekey]",
    ".g-recaptcha",
    ".h-captcha",
    ".cf-turnstile"
  ].join(",");
  var BANNER_SELECTOR = [
    '[role="alert"]',
    '[role="alertdialog"]',
    '[role="status"]',
    '[aria-live="assertive"]',
    '[aria-live="polite"]',
    "[data-sonner-toast]",
    '[data-testid*="toast" i]',
    '[data-testid*="error" i]',
    '[data-testid*="banner" i]',
    '[data-testid*="upsell" i]',
    '[data-testid*="upgrade" i]',
    '[class*="toast" i]',
    '[class*="banner" i]',
    '[class*="error" i]'
  ].join(",");
  var UPSELL_SCAN_SELECTOR = 'main button, main [role="button"], main [role="status"], main [role="alert"], main a[href*="upgrade" i], main a[href*="pricing" i]';
  var BANNER_TEXT_MAX = 400;
  var OWN_UI_SELECTOR = "[data-chat-export-bar], [data-ce-host]";
  var BUSY_OVERRIDABLE = [void 0, null, "", "HOST_ERROR", "TIMEOUT", "NOT_FOUND", "ATTACH_TIMEOUT"];
  function bannerText(el) {
    return String(el && (el.innerText || el.textContent) || "").replace(/\s+/g, " ").trim();
  }
  function bannerVisible(el) {
    if (el.hidden || el.getAttribute("aria-hidden") === "true") return false;
    if (typeof el.checkVisibility === "function") {
      try {
        return el.checkVisibility();
      } catch (e3) {
      }
    }
    return true;
  }
  function insideHit(hits, el) {
    for (var i3 = 0; i3 < hits.length; i3++) {
      if (hits[i3].el === el || hits[i3].el.contains(el)) return true;
    }
    return false;
  }
  function classifyGateKind(code, text) {
    if (code === "UNAUTHORIZED") return "auth_wall";
    if (code === "CAPTCHA") return "captcha";
    if (code === "PLATFORM_BUSY") return "busy";
    if (PAYWALL_RE.test(String(text || ""))) return "paywall";
    return "quota";
  }
  function classifyBusyText(text, opts) {
    opts = opts || {};
    var t3 = String(text || "");
    if (!t3 || t3.length > BANNER_TEXT_MAX) return null;
    if (opts.fromAssistantBody) return null;
    if (opts.generating === true) return null;
    if (ASSISTANT_BODY_RE.test(t3.trim())) return null;
    if (AUTH_WALL_RE.test(t3)) return "UNAUTHORIZED";
    if (CAPTCHA_RE.test(t3)) return "CAPTCHA";
    if (RATE_LIMIT_RE.test(t3)) return "RATE_LIMIT";
    if (PLATFORM_BUSY_RE.test(t3)) return "PLATFORM_BUSY";
    return null;
  }
  function pushGateHit(out, el, text, opts) {
    var code = classifyBusyText(text, opts);
    if (!code) return;
    var hit = {
      el,
      code,
      text,
      kind: classifyGateKind(code, text),
      bannerSource: opts && opts.bannerSource || "alert"
    };
    out.push(hit);
  }
  function normalizeUsageUnit(u3) {
    if (!u3) return null;
    var s3 = String(u3).toLowerCase();
    if (/^messages?$/.test(s3)) return "messages";
    if (/^credits?$/.test(s3)) return "credits";
    if (/^uses?$/.test(s3)) return "uses";
    if (/^requests?$/.test(s3)) return "requests";
    if (/^tokens?$/.test(s3)) return "tokens";
    return s3;
  }
  function parseUsageFromText(text) {
    var raw = String(text || "").replace(/\s+/g, " ").trim();
    if (!raw || raw.length > BANNER_TEXT_MAX) return null;
    var m3 = raw.match(/(\d+)\s*\/\s*(\d+)\s*(messages?|credits?|uses?|requests?|tokens?)?/i);
    var left = raw.match(/(\d+)\s*(messages?|credits?|uses?|requests?|tokens?)?\s*(remaining|left|осталось)/i);
    var zh = raw.match(/剩余\s*(\d+)\s*次/);
    var zhQuota = raw.match(/额度[：:]\s*(\d+)\s*\/\s*(\d+)/);
    var remaining = null;
    var limit = null;
    var unit = null;
    var confidence = "medium";
    if (m3) {
      remaining = Number(m3[1]);
      limit = Number(m3[2]);
      unit = normalizeUsageUnit(m3[3]);
      confidence = "high";
    } else if (zhQuota) {
      remaining = Number(zhQuota[1]);
      limit = Number(zhQuota[2]);
      unit = "uses";
      confidence = "high";
    } else if (left) {
      remaining = Number(left[1]);
      unit = normalizeUsageUnit(left[2]) || "uses";
    } else if (zh) {
      remaining = Number(zh[1]);
      unit = "uses";
    } else return null;
    var plan = null;
    var pm = raw.match(/\b(free|plus|pro|max|team|enterprise)\b/i);
    if (pm) plan = String(pm[1]).toLowerCase();
    return {
      remaining,
      limit,
      unit,
      plan,
      resetAt: null,
      window: null,
      source: "banner",
      raw: raw.slice(0, 200),
      confidence
    };
  }
  function captchaVendorFromEl(el) {
    var src = (el.getAttribute && el.getAttribute("src") || "") + "";
    var cls = String(el.className || "");
    var blob = (src + " " + cls).toLowerCase();
    if (/recaptcha/.test(blob)) return "recaptcha";
    if (/hcaptcha/.test(blob)) return "hcaptcha";
    if (/turnstile|cloudflare/.test(blob)) return "turnstile";
    if (/arkose|funcaptcha/.test(blob)) return "arkose";
    if (/geetest/.test(blob)) return "geetest";
    return "unknown";
  }
  function captchaWidgetLabel(el) {
    if (!el) return "captcha challenge";
    var src = el.getAttribute && (el.getAttribute("src") || "");
    var title = el.getAttribute && (el.getAttribute("title") || el.getAttribute("aria-label") || "");
    var label = String(title || src || el.className || "captcha challenge").replace(/\s+/g, " ").trim();
    if (label.length > BANNER_TEXT_MAX) label = label.slice(0, BANNER_TEXT_MAX);
    return label || "captcha challenge";
  }
  function findCaptchaWidgets(root) {
    root = root || document;
    var out = [];
    var nodes;
    try {
      nodes = Array.prototype.slice.call(root.querySelectorAll(CAPTCHA_IFRAME_SELECTOR));
    } catch (e3) {
      return out;
    }
    for (var i3 = 0; i3 < nodes.length; i3++) {
      var el = nodes[i3];
      if (!el || insideHit(out, el)) continue;
      if (el.closest && el.closest(OWN_UI_SELECTOR)) continue;
      if (!bannerVisible(el)) continue;
      var text = captchaWidgetLabel(el);
      var challenge = {
        tag: el.tagName ? String(el.tagName).toLowerCase() : null,
        src: el.getAttribute ? el.getAttribute("src") || null : null,
        title: el.getAttribute ? el.getAttribute("title") || null : null,
        sitekey: el.getAttribute ? el.getAttribute("data-sitekey") || null : null,
        vendor: captchaVendorFromEl(el)
      };
      out.push({
        el,
        code: "CAPTCHA",
        text,
        kind: "captcha",
        bannerSource: "challenge_overlay",
        challenge,
        captchaWidget: challenge
      });
    }
    return out;
  }
  function findBusyBanners(root, extra) {
    root = root || document;
    var nodes = Array.prototype.slice.call(root.querySelectorAll(BANNER_SELECTOR));
    try {
      nodes = nodes.concat(Array.prototype.slice.call(root.querySelectorAll(UPSELL_SCAN_SELECTOR)));
    } catch (e3) {
    }
    var out = [];
    for (var i3 = 0; i3 < nodes.length; i3++) {
      var el = nodes[i3];
      if (!el || insideHit(out, el)) continue;
      if (el.closest && el.closest(OWN_UI_SELECTOR)) continue;
      if (!bannerVisible(el)) continue;
      var text = bannerText(el);
      if (!text || text.length > BANNER_TEXT_MAX) continue;
      pushGateHit(out, el, text, { bannerSource: "alert" });
    }
    var extras = extra ? Array.isArray(extra) ? extra : [extra] : [];
    for (var j3 = 0; j3 < extras.length; j3++) {
      var x4 = extras[j3];
      if (!x4 || insideHit(out, x4)) continue;
      if (x4.closest && x4.closest(OWN_UI_SELECTOR)) continue;
      if (!bannerVisible(x4)) continue;
      var xt = bannerText(x4);
      if (!xt || xt.length > BANNER_TEXT_MAX) continue;
      pushGateHit(out, x4, xt, { fromAssistantBody: true, bannerSource: "assistant_body" });
    }
    var widgets = findCaptchaWidgets(root);
    for (var w4 = 0; w4 < widgets.length; w4++) {
      if (!insideHit(out, widgets[w4].el)) out.push(widgets[w4]);
    }
    return out;
  }
  function preferGateHit(hits) {
    if (!hits || !hits.length) return null;
    for (var i3 = 0; i3 < hits.length; i3++) if (hits[i3].code === "UNAUTHORIZED") return hits[i3];
    for (var c3 = 0; c3 < hits.length; c3++) if (hits[c3].code === "CAPTCHA") return hits[c3];
    for (var j3 = 0; j3 < hits.length; j3++) if (hits[j3].code === "RATE_LIMIT") return hits[j3];
    return hits[0] || null;
  }
  function detectBusyBanner(root, extra) {
    return preferGateHit(findBusyBanners(root, extra));
  }
  function throwBusy(hit) {
    var kind = hit.kind || classifyGateKind(hit.code, hit.text);
    var retryable = hit.code === "PLATFORM_BUSY" || hit.code === "RATE_LIMIT" && kind !== "paywall";
    var details = { retryable, banner: hit.text, kind };
    if (hit.bannerSource) details.bannerSource = hit.bannerSource;
    if (hit.challenge) details.challenge = hit.challenge;
    if (hit.captchaWidget) details.captchaWidget = hit.captchaWidget;
    hostErr(hit.code, hit.text, details);
  }
  async function guardBusy(run, candidates) {
    var collect = typeof candidates === "function" ? candidates : function() {
      return null;
    };
    var before = findBusyBanners(document, collect()).map(function(h3) {
      return h3.el;
    });
    function fresh() {
      var hits = findBusyBanners(document, collect()).filter(function(h3) {
        return before.indexOf(h3.el) < 0;
      });
      return preferGateHit(hits);
    }
    var result;
    try {
      result = await run();
    } catch (err) {
      var hit = BUSY_OVERRIDABLE.indexOf(err && err.code) >= 0 ? fresh() : null;
      if (hit) {
        if (!(hit.code === "RATE_LIMIT" && isSoftPaywallOnly(hit.text))) throwBusy(hit);
      }
      throw err;
    }
    var after = fresh();
    if (after && !(after.code === "RATE_LIMIT" && isSoftPaywallOnly(after.text))) throwBusy(after);
    return result;
  }
  var STOP_LABEL_RE = /^(stop|cancel response|останов\S*|прерв\S*|стоп)(\s|$)/i;
  function findStopControl(root) {
    root = root || document;
    var btns = root.querySelectorAll('button, [role="button"]');
    for (var i3 = 0; i3 < btns.length; i3++) {
      var b3 = btns[i3];
      if (b3.closest && b3.closest(OWN_UI_SELECTOR)) continue;
      var testId = b3.getAttribute("data-testid") || "";
      var label = (b3.getAttribute("aria-label") || b3.getAttribute("title") || "").trim();
      if (!/stop/i.test(testId) && !STOP_LABEL_RE.test(label)) continue;
      if (b3.disabled || b3.getAttribute("aria-disabled") === "true" || !bannerVisible(b3)) continue;
      return b3;
    }
    return null;
  }
  function composerReady(el) {
    if (!el || !el.isConnected) return false;
    if (el.disabled || el.readOnly) return false;
    if (el.getAttribute("aria-disabled") === "true") return false;
    if (el.getAttribute("contenteditable") === "false") return false;
    return true;
  }
  function buildHostState(platform, state, candidates) {
    var hit = detectBusyBanner(document, candidates || null);
    var generating = !!(state && state.generating);
    var thinking = !!(state && state.thinking);
    var streaming = !!(state && state.streaming);
    var composerReady2 = !!(state && state.composerReady);
    if (hit && hit.code === "RATE_LIMIT" && isSoftPaywallOnly(hit.text)) {
      hit = null;
    }
    var usage = state && state.usage && typeof state.usage === "object" ? state.usage : hit && hit.code === "RATE_LIMIT" ? parseUsageFromText(hit.text) : null;
    var captchaWidget = hit && (hit.captchaWidget || hit.challenge) || state && (state.captchaWidget || state.challenge) || null;
    if (generating && hit && hit.code !== "UNAUTHORIZED") {
      hit = null;
      captchaWidget = null;
    }
    if (usage && usage.remaining === 0 && !captchaWidget && !generating) {
      hit = hit || {
        code: "RATE_LIMIT",
        text: usage.raw || "usage exhausted",
        kind: "quota",
        bannerSource: usage.source || "banner"
      };
      if (hit.code !== "UNAUTHORIZED" && hit.code !== "CAPTCHA") {
        hit.code = "RATE_LIMIT";
        hit.kind = "quota";
      }
    }
    var code = hit ? hit.code : null;
    var kind = hit ? hit.kind || classifyGateKind(hit.code, hit.text) : null;
    var retryable = !hit ? true : hit.code === "PLATFORM_BUSY" || hit.code === "RATE_LIMIT" && kind !== "paywall";
    var gateState = "ok";
    if (hit) {
      if (code === "UNAUTHORIZED") gateState = "auth_wall";
      else if (code === "CAPTCHA") gateState = "captcha";
      else if (code === "RATE_LIMIT") gateState = "rate_limit";
      else gateState = "busy";
    } else if (generating) gateState = "generating";
    else if (!composerReady2) gateState = "composer_blocked";
    var out = {
      platform,
      generating,
      thinking: thinking || null,
      streaming: streaming || null,
      busy: !!hit,
      banner: hit ? hit.text : null,
      bannerSource: hit ? hit.bannerSource || null : null,
      composerReady: composerReady2,
      code,
      kind,
      retryable,
      state: gateState,
      usage: usage || null,
      captchaWidget: captchaWidget || null,
      httpEvidence: state && state.httpEvidence || null
    };
    if (hit && hit.challenge) out.challenge = hit.challenge;
    else if (captchaWidget) out.challenge = captchaWidget;
    return out;
  }

  // schemas/chat-export-1/manifest.json
  var manifest_default = {
    id: "chat-export/1",
    name: "chat-export",
    version: 1,
    title: { en: "chat-export \u2014 1", ru: "chat-export \u2014 1" },
    formats: ["md", "yaml", "json", "html", "pdf"],
    wikiSlug: "Export-Schema-chat-export-1",
    description: {
      en: "Default parse-friendly fences (sys / role:) and JSON schema chat-export/1.",
      ru: "\u0414\u0435\u0444\u043E\u043B\u0442: MD-\u0444\u0435\u043D\u0441\u044B sys/role: \u0438 JSON schema chat-export/1."
    }
  };

  // schemas/sharegpt-1/manifest.json
  var manifest_default2 = {
    id: "sharegpt/1",
    name: "sharegpt",
    version: 1,
    title: { en: "sharegpt \u2014 1", ru: "sharegpt \u2014 1" },
    formats: ["md", "yaml", "json", "html", "pdf"],
    wikiSlug: "Export-Schema-sharegpt-1",
    description: {
      en: "ShareGPT-style conversations[{ from, value }] for distill / fine-tune pipelines.",
      ru: "ShareGPT-\u0441\u0442\u0438\u043B\u044C conversations[{ from, value }] \u0434\u043B\u044F distill / fine-tune."
    }
  };

  // src/schemas/sharegpt-1/render.js
  function roleToFrom(role, roleTag) {
    const r3 = String(roleTag || role || "").toLowerCase();
    if (r3 === "user" || r3 === "human") return "human";
    return "gpt";
  }
  function conversations(messages) {
    return (messages || []).map(function(msg) {
      return {
        from: roleToFrom(msg.role, msg.roleTag),
        value: String(msg.text || "")
      };
    });
  }
  function compactMeta(meta) {
    const keys = ["platform", "url", "title", "exported_at", "exported", "chat_id", "model"];
    const out = { schema: "sharegpt/1" };
    for (let i3 = 0; i3 < keys.length; i3++) {
      const k3 = keys[i3];
      if (meta[k3] == null || meta[k3] === "") continue;
      if (k3 === "exported") {
        if (!out.exported_at) out.exported_at = meta[k3];
        continue;
      }
      out[k3] = meta[k3];
    }
    return out;
  }
  function yamlEscape(v3) {
    const s3 = String(v3 == null ? "" : v3);
    if (/[:#\n"'{}[\],&*?|<>=!%@`]/.test(s3) || s3 !== s3.trim()) {
      return JSON.stringify(s3);
    }
    return s3;
  }
  function renderSharegpt(format, meta, messages, ce) {
    const conv = conversations(messages);
    const info = compactMeta(meta || {});
    if (format === "json") {
      const payload = Object.assign({}, info, { conversations: conv });
      return JSON.stringify(payload, null, 2) + "\n";
    }
    if (format === "yaml") {
      const lines = [];
      Object.keys(info).forEach(function(k3) {
        lines.push(k3 + ": " + yamlEscape(info[k3]));
      });
      lines.push("conversations:");
      if (!conv.length) {
        lines.push("  []");
      } else {
        for (let i3 = 0; i3 < conv.length; i3++) {
          lines.push("  - from: " + yamlEscape(conv[i3].from));
          lines.push("    value: |");
          String(conv[i3].value).split("\n").forEach(function(line) {
            lines.push("      " + line);
          });
        }
      }
      return lines.join("\n") + "\n";
    }
    if (format === "md") {
      const parts = ["<!-- schema: sharegpt/1 -->", ""];
      Object.keys(info).forEach(function(k3) {
        if (k3 === "schema") return;
        parts.push(k3 + ": " + info[k3]);
      });
      parts.push("");
      for (let i3 = 0; i3 < conv.length; i3++) {
        parts.push("### " + conv[i3].from);
        parts.push("");
        parts.push(conv[i3].value.trim());
        parts.push("");
      }
      return parts.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "") + "\n";
    }
    if (format === "html") {
      if (ce && typeof ce.buildHtml === "function") {
        return ce.buildHtml(meta, messages);
      }
      return "<!DOCTYPE html><html><body><pre>" + JSON.stringify(conv, null, 2) + "</pre></body></html>\n";
    }
    if (format === "pdf") {
      if (ce && typeof ce.buildPdf === "function") {
        return ce.buildPdf(meta, messages);
      }
      return Promise.reject(new Error("pdf builder missing"));
    }
    throw new Error("unsupported format: " + format);
  }

  // src/schemas/index.js
  var DEFAULT_SCHEMA_ID = "chat-export/1";
  var SCHEMA_IDS = Object.freeze(["chat-export/1", "sharegpt/1"]);
  var SCHEMA_MANIFESTS = Object.freeze({
    "chat-export/1": manifest_default,
    "sharegpt/1": manifest_default2
  });
  var FORMAT_KEYS = ["md", "yaml", "json", "html", "pdf"];
  function normalizeSchemaId2(id) {
    const s3 = String(id || "").trim();
    if (SCHEMA_IDS.indexOf(s3) >= 0) return s3;
    return DEFAULT_SCHEMA_ID;
  }
  function normalizeExportSchemas2(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const def = normalizeSchemaId2(src.default);
    const byFormat = {};
    const bf = src.byFormat && typeof src.byFormat === "object" ? src.byFormat : {};
    for (let i3 = 0; i3 < FORMAT_KEYS.length; i3++) {
      const f3 = FORMAT_KEYS[i3];
      const v3 = bf[f3];
      if (v3 == null || v3 === "" || v3 === "default") {
        byFormat[f3] = null;
      } else {
        byFormat[f3] = normalizeSchemaId2(v3);
      }
    }
    return { default: def, byFormat };
  }
  function effectiveSchemaForFormat(exportSchemas, format, overrideSchema) {
    if (overrideSchema) return normalizeSchemaId2(overrideSchema);
    const es = normalizeExportSchemas2(exportSchemas);
    const f3 = String(format || "");
    if (es.byFormat[f3]) return es.byFormat[f3];
    return es.default;
  }
  function listSchemaOptions(locale) {
    const loc = locale === "ru" ? "ru" : "en";
    return SCHEMA_IDS.map(function(id) {
      const m3 = SCHEMA_MANIFESTS[id];
      const title = m3 && m3.title && (m3.title[loc] || m3.title.en) || id.replace("/", " \u2014 ");
      return { id, title, manifest: m3 };
    });
  }
  function renderChatExport(format, meta, messages, ce) {
    if (format === "md") return ce.buildMarkdown(meta, messages);
    if (format === "yaml") return ce.yamlDump(meta, messages);
    if (format === "json") return ce.buildJson(meta, messages);
    if (format === "html") return ce.buildHtml(meta, messages);
    if (format === "pdf") return ce.buildPdf(meta, messages);
    throw new Error("unsupported format: " + format);
  }
  function renderWithSchema(schemaId, format, meta, messages, ce) {
    const id = normalizeSchemaId2(schemaId);
    if (id === "sharegpt/1") return renderSharegpt(format, meta, messages, ce);
    return renderChatExport(format, meta, messages, ce);
  }
  function installSchemas(CE2) {
    if (!CE2) return;
    CE2.DEFAULT_SCHEMA_ID = DEFAULT_SCHEMA_ID;
    CE2.SCHEMA_IDS = SCHEMA_IDS;
    CE2.SCHEMA_MANIFESTS = SCHEMA_MANIFESTS;
    CE2.normalizeSchemaId = normalizeSchemaId2;
    CE2.normalizeExportSchemas = normalizeExportSchemas2;
    CE2.effectiveSchemaForFormat = effectiveSchemaForFormat;
    CE2.listSchemaOptions = listSchemaOptions;
    CE2.renderWithSchema = function(schemaId, format, meta, messages) {
      return renderWithSchema(schemaId, format, meta, messages, CE2);
    };
  }

  // src/boot.js
  var CE = window.ChatExport;
  if (CE) {
    let syncToastLocale = function() {
      var settings = typeof CE.getPlatformSettings === "function" ? CE.getPlatformSettings() : {};
      CE.setToastTranslator(createTranslator(resolveLocale(settings && settings.locale)));
    };
    installSchemas(CE);
    CE.injectBar = injectBar;
    CE.definePlatform = definePlatform;
    CE.dispatchRpc = dispatchRpc;
    CE.RpcError = RpcError;
    CE.Ops = helpers_exports;
    CE.isPlatformEnabled = isPlatformEnabled;
    CE.onPlatformSettings = onPlatformSettings;
    CE.getPlatformSettings = getPlatformSettings;
    installPlatformGate();
    installRpcListener();
    syncToastLocale();
    if (typeof CE.onPlatformSettings === "function") {
      CE.onPlatformSettings(syncToastLocale);
    }
    try {
      if (typeof CE.runtimeAlive === "function" ? CE.runtimeAlive() : typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id) {
        chrome.runtime.onMessage.addListener(function(msg) {
          if (!msg || msg.type !== "ce-saved") return;
          if (typeof CE.runtimeAlive === "function" && !CE.runtimeAlive()) return;
          var name = msg.name != null ? String(msg.name) : "";
          if (!name) return;
          var folder = msg.folder != null ? String(msg.folder) : "";
          CE.showToast(CE.toastText("toast.saved", { folder, name }));
        });
      }
    } catch (eBoot) {
    }
  }
})();
