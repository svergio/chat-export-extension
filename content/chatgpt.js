(function () {
  'use strict';

  var CE = window.ChatExport;
  if (!CE || !CE.definePlatform) return;

  function chatIdFromUrl() {
    var m = location.pathname.match(/\/c\/([0-9a-fA-F-]{8,})/);
    return m ? m[1] : '';
  }

  function findTitle() {
    var el =
      document.querySelector('h1') ||
      document.querySelector('[data-testid="conversation-title"]') ||
      document.querySelector('nav [aria-current="page"]');
    if (el && el.textContent.trim()) return el.textContent.trim();
    var t = document.title || '';
    t = t.replace(/\s*[|\u2013\u2014-]\s*ChatGPT\s*$/i, '').trim();
    return t || 'chat';
  }

  function isThinkingLabel(s) {
    return /размышл|thinking/i.test(String(s || ''));
  }

  function findModelButton() {
    return document.querySelector(
      'button[aria-haspopup="menu"][data-testid*="model" i], button[aria-label*="model" i], [data-testid="model-switcher-dropdown-button"]'
    );
  }

  function findModel() {
    var btn = findModelButton();
    if (btn) {
      var t = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      if (t && !isThinkingLabel(t) && t.length < 48) return t;
      var aria = (btn.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
      var labeled = aria.match(/(?:model|модель)\s*[:：]\s*(.+)$/i);
      if (labeled && labeled[1].trim() && !isThinkingLabel(labeled[1])) return labeled[1].trim();
    }
    return '';
  }

  function findUserMeta() {
    var out = { userName: '', userHandle: '', userEmail: '' };
    var profile =
      document.querySelector('[data-testid="accounts-profile-button"]') ||
      document.querySelector('button[data-testid*="profile" i]') ||
      document.querySelector('nav img[alt]') ||
      document.querySelector('button img[alt]');
    if (profile) {
      var alt = profile.getAttribute('alt') || profile.getAttribute('aria-label') || '';
      alt = alt.replace(/\s+/g, ' ').trim();
      if (alt && !/^chat/i.test(alt)) out.userName = alt;
      var btn = profile.closest('button');
      if (btn) {
        var label = (btn.getAttribute('aria-label') || btn.textContent || '').replace(/\s+/g, ' ').trim();
        if (label && label.length < 100) {
          if (/@/.test(label) && !out.userEmail) out.userEmail = label;
          else if (!out.userName) out.userName = label;
        }
      }
    }
    var emailEl = document.querySelector('[data-testid*="email" i]');
    if (emailEl) {
      var em = (emailEl.textContent || '').trim();
      if (/@/.test(em)) out.userEmail = em;
    }
    return out;
  }

  function classOf(el) {
    return el && el.className ? String(el.className) : '';
  }

  function outermost(nodeList) {
    var arr = Array.prototype.slice.call(nodeList);
    return arr.filter(function (el) {
      var p = el.parentElement;
      while (p) {
        if (arr.indexOf(p) >= 0) return false;
        p = p.parentElement;
      }
      return true;
    });
  }

  function liveThread() {
    var all = document.querySelectorAll('.thread-scroll-container');
    var best = null;
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.clientHeight <= 100) continue;
      if (!best || el.scrollHeight > best.scrollHeight) best = el;
    }
    if (best) return best;
    var sample =
      document.querySelector('[class*="bg-user-message"]') ||
      document.querySelector('[class*="MarkdownRoot"]') ||
      document.querySelector('[data-testid^="conversation-turn-"]');
    return CE.findOverflowScroller(sample);
  }

  var ceTurnSeq = 0;

  function turnKey(el, i) {
    if (!el) return 'n' + i;
    var stable =
      el.id ||
      el.getAttribute('data-message-id') ||
      el.getAttribute('data-testid') ||
      el.getAttribute('data-turn-id') ||
      el.getAttribute('data-ce-turn-id');
    if (!stable) {
      stable = String(++ceTurnSeq);
      try {
        el.setAttribute('data-ce-turn-id', stable);
      } catch (e) {}
    }
    return stable;
  }

  function turnNodes(root) {
    root = root || liveThread() || document;
    var list = root.querySelectorAll(
      'section[data-testid^="conversation-turn-"], article[data-testid^="conversation-turn-"], [data-testid^="conversation-turn-"]'
    );
    if (list.length) return Array.prototype.slice.call(list);

    var byRole = root.querySelectorAll('[data-message-author-role], [data-turn]');
    if (byRole.length) return Array.prototype.slice.call(byRole);

    var users = outermost(root.querySelectorAll('[class*="bg-user-message"]'));
    var asst = outermost(root.querySelectorAll('[data-markdown-text-style], [class*="MarkdownRoot"]'));
    var raw = [];
    var u;
    for (u = 0; u < users.length; u++) {
      raw.push({ el: users[u], role: 'user' });
    }
    for (u = 0; u < asst.length; u++) {
      if (asst[u].closest('[class*="bg-user-message"]')) continue;
      raw.push({ el: asst[u], role: 'assistant' });
    }
    raw.sort(function (a, b) {
      var pos = a.el.compareDocumentPosition(b.el);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });
    var out = [];
    for (u = 0; u < raw.length; u++) {
      raw[u].el.setAttribute('data-ce-role', raw[u].role);
      out.push(raw[u].el);
    }
    return out;
  }

  function roleOf(node) {
    var marked = node.getAttribute('data-ce-role');
    if (marked === 'user' || marked === 'assistant' || marked === 'system') return marked;
    var role =
      node.getAttribute('data-message-author-role') ||
      node.getAttribute('data-turn') ||
      '';
    if (!role) {
      var inner = node.querySelector('[data-message-author-role], [data-turn]');
      if (inner) {
        role = inner.getAttribute('data-message-author-role') || inner.getAttribute('data-turn') || '';
      }
    }
    role = String(role).toLowerCase();
    if (role === 'user' || role === 'human') return 'user';
    if (role === 'assistant' || role === 'chatgpt' || role === 'system') return role === 'system' ? 'system' : 'assistant';

    var cls = classOf(node);
    if (/bg-user-message|group\/user-message/.test(cls)) return 'user';
    if (node.hasAttribute('data-markdown-text-style') || /MarkdownRoot/.test(cls)) return 'assistant';
    if (node.querySelector('.whitespace-pre-wrap') && !node.querySelector('div.markdown.prose, .markdown.prose, [class*="MarkdownRoot"]')) {
      return 'user';
    }
    if (node.querySelector('div.markdown.prose, .markdown.prose, [class*="MarkdownRoot"], [data-markdown-text-style]')) return 'assistant';
    return '';
  }

  function userBody(node) {
    return (
      node.querySelector('[class*="bg-user-message"]') ||
      node.querySelector('.whitespace-pre-wrap') ||
      node.querySelector('[data-message-author-role="user"] .whitespace-pre-wrap') ||
      node
    );
  }

  function assistantBody(node) {
    return (
      node.querySelector('[data-markdown-text-style]') ||
      node.querySelector('[class*="MarkdownRoot"]') ||
      node.querySelector('div.markdown.prose') ||
      node.querySelector('.markdown.prose') ||
      node.querySelector('.markdown') ||
      node
    );
  }

  function dropChatHost(items) {
    return (items || []).filter(function (s) {
      var url = (s && (s.url || s.href)) || '';
      return url && !/chatgpt\.com|openai\.com|chat\.openai\.com/i.test(url);
    });
  }

  function extractSourcesSync(turn, body) {
    var raw = [];
    var fav = CE.collectFaviconSources(turn);
    for (var fi0 = 0; fi0 < fav.length; fi0++) raw.push(fav[fi0]);
    if (body && body !== turn) {
      var favB = CE.collectFaviconSources(body);
      for (var fi1 = 0; fi1 < favB.length; fi1++) raw.push(favB[fi1]);
    }

    turn.dispatchEvent(
      new CustomEvent('chat-export-harvest', { bubbles: true, detail: {} })
    );
    var harvested = turn.getAttribute('data-ce-sources');
    if (harvested) {
      turn.removeAttribute('data-ce-sources');
      try {
        var parsed = JSON.parse(harvested);
        for (var p = 0; p < parsed.length; p++) raw.push(parsed[p]);
      } catch (e) {}
    }

    var groups = turn.querySelectorAll('[class*="citation" i], button[aria-label*="citation" i], button[aria-label*="source" i], [data-testid*="citation" i]');
    for (var g = 0; g < groups.length; g++) {
      var links = CE.collectLinks(groups[g]);
      for (var L = 0; L < links.length; L++) {
        raw.push({ title: links[L].text, url: links[L].href });
      }
      var attrs = groups[g].attributes;
      for (var ai = 0; ai < attrs.length; ai++) {
        var val = attrs[ai].value || '';
        if (/^https?:\/\//i.test(val)) {
          raw.push({ title: val, url: val });
        }
      }
    }

    var asideLinks = CE.collectLinks(turn);
    for (var x = 0; x < asideLinks.length; x++) {
      raw.push({ title: asideLinks[x].text, url: asideLinks[x].href });
    }

    var fiberRoots = [turn, body, CE.findSourcesTrigger(turn)];
    for (var f = 0; f < fiberRoots.length; f++) {
      if (!fiberRoots[f]) continue;
      var fromFiber = CE.collectSourcesFromFiber(fiberRoots[f]);
      for (var fi = 0; fi < fromFiber.length; fi++) raw.push(fromFiber[fi]);
    }

    return CE.dedupeSources(dropChatHost(raw));
  }

  function messageFromTurn(turn, assistantTag) {
    try {
      var role = roleOf(turn);
      if (role === 'system') return null;
      if (role === 'user') {
        var ub = userBody(turn);
        var ut = (ub.innerText || ub.textContent || '').trim();
        if (!ut) return null;
        return {
          role: 'user',
          roleTag: 'user',
          text: ut,
          links: CE.collectLinks(ub)
        };
      }
      if (role !== 'assistant') return null;
      var ab = assistantBody(turn);
      var at = '';
      try {
        at = CE.htmlToMarkdown(ab);
      } catch (mdErr) {}
      if (!at) at = (ab.innerText || ab.textContent || '').trim();
      if (!at) return null;
      var links = dropChatHost(CE.collectLinks(ab));
      var sources = extractSourcesSync(turn, ab);
      return {
        role: 'assistant',
        roleTag: assistantTag,
        text: at,
        links: links,
        sources: CE.dedupeSources(dropChatHost(sources || []))
      };
    } catch (err) {
      console.error('[chat-export]', err);
      return null;
    }
  }

  function btnBlob(btn) {
    return (
      (btn.getAttribute('aria-label') || '') +
      ' ' +
      (btn.getAttribute('title') || '') +
      ' ' +
      (btn.textContent || '')
    ).replace(/\s+/g, ' ').trim();
  }

  function footerVisible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 20;
  }

  function findComposerFooter() {
    var sel =
      '[data-composer-footer-responsive], [class*="ComposerLayoutFooter"], footer[data-ds-composer]';
    var list = document.querySelectorAll(sel);
    var i;
    // ChatGPT keeps a zero-size LegacyExpandableFooter twin; mount only the visible one.
    for (i = 0; i < list.length; i++) {
      if (footerVisible(list[i])) return list[i];
    }
    if (list[0]) return list[0];
    var pm = document.querySelector('.ProseMirror');
    if (!pm) return null;
    var root = pm.closest('[class*="ComposerLayoutRoot"]');
    if (root) {
      var nested = root.querySelectorAll(sel);
      for (i = 0; i < nested.length; i++) {
        if (footerVisible(nested[i])) return nested[i];
      }
      return root.querySelector(sel) || root;
    }
    return pm.closest('form') || pm.parentElement;
  }

  function wrapChildOf(parent, el) {
    if (!parent || !el) return null;
    var n = el;
    while (n && n.parentElement !== parent) n = n.parentElement;
    return n && n.parentElement === parent ? n : null;
  }

  function isThinkChip(blob) {
    // The composer control reads "Think" (it used to read "Thinking"). The model
    // chip stays filtered by isThinkingLabel() inside findModel().
    return /размышл|\bthink(?:ing)?\b/i.test(String(blob || ''));
  }

  function findComposerToolbar() {
    var footer = findComposerFooter();
    if (!footer) return null;

    var barAttr = CE.BAR_ATTR || 'data-chat-export-bar';
    var thinking = null;
    var dictate = null;
    var attach = null;
    var voice = null;
    var send = null;
    var btns = footer.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      // Never treat our own export bar as a composer control.
      if (btn.closest('[' + barAttr + ']')) continue;
      var blob = btnBlob(btn);
      if (!send && (btn.getAttribute('data-testid') === 'send-button' || /\bsend\b/i.test(blob) || /отправ/i.test(blob))) {
        send = btn;
      }
      if (!thinking && isThinkChip(blob) && !/диктов|dictat/i.test(blob)) thinking = btn;
      if (!dictate && /диктов|dictat/i.test(blob)) dictate = btn;
      if (!attach && /файл|file|attach|прикреп|добавить/i.test(blob)) attach = btn;
      if (!voice && /голос|voice|разговор/i.test(blob) && !/диктов|dictat/i.test(blob)) voice = btn;
    }

    // ChatGPT's composer footer is a CSS grid (leading controls | input | actions).
    // A direct footer child lands in an implicit second row and pushes the bar
    // below the composer. Always anchor inside one of the footer's own groups.
    var endBtn = send || dictate || voice || thinking;
    var group = endBtn ? wrapChildOf(footer, endBtn) : null;
    var row = group && endBtn ? wrapChildOf(group, endBtn) || group : null;
    if (!row && attach) {
      group = wrapChildOf(footer, attach);
      row = group;
    }

    var opts = {
      nativeFrom: thinking || attach,
      nativeIconFrom: attach || null
    };

    if (!row) {
      // Last resort: appending to the footer only stays on one row for non-grid
      // layouts. On a grid footer, no bar beats a bar under the composer.
      var display = '';
      try {
        display = getComputedStyle(footer).display || '';
      } catch (e) {}
      if (display.indexOf('grid') >= 0) return null;
      opts.el = footer;
      opts.placement = 'append';
      return opts;
    }

    opts.el = row;
    // Park the bar just before the action cluster: Send lives in that same
    // cluster, so the spot stays stable when Send appears or disappears.
    var before = wrapChildOf(row, endBtn);
    if (before) opts.beforeChild = before;
    else opts.placement = 'append';
    return opts;
  }

  var Ops = CE.Ops || {};
  var SIDEBAR_PAGE_GUARD = 20;
  var PROJECT_ID_RE = /\/g\/(g-p-[A-Za-z0-9]+)/;
  var tokenCache = '';

  function rpcErr(code, message, details) {
    throw new CE.RpcError(code, message, details);
  }

  function hostErr(err) {
    if (err && err.code && CE.RpcError && err instanceof CE.RpcError) throw err;
    rpcErr('HOST_ERROR', (err && err.message) || String(err || 'host error'));
  }

  function labelOf(el) {
    return ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).replace(/\s+/g, ' ').trim();
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function findByLabel(selector, re, root) {
    var list = (root || document).querySelectorAll(selector);
    for (var i = 0; i < list.length; i++) {
      if (!visible(list[i])) continue;
      if (re.test(labelOf(list[i]))) return list[i];
    }
    return null;
  }

  async function accessToken(force) {
    if (tokenCache && !force) return tokenCache;
    var res = await fetch('/api/auth/session', { credentials: 'include' });
    if (!res.ok) rpcErr('UNAUTHORIZED', 'session ' + res.status);
    var data = await res.json();
    if (!data || !data.accessToken) rpcErr('UNAUTHORIZED', 'not signed in');
    tokenCache = data.accessToken;
    return tokenCache;
  }

  async function apiFetch(path, opts) {
    opts = opts || {};
    var refreshed = false;
    for (;;) {
      var token = await accessToken(refreshed);
      var res = await fetch('/backend-api' + path, {
        method: opts.method || 'GET',
        credentials: 'include',
        headers: Object.assign({ Accept: 'application/json', Authorization: 'Bearer ' + token }, opts.headers || {}),
        body: opts.body
      });
      if (res.status === 401 && !refreshed) {
        refreshed = true;
        continue;
      }
      return res;
    }
  }

  async function failFromResponse(res, what) {
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', what + ' ' + res.status);
    if (res.status === 404) rpcErr('NOT_FOUND', what + ' not found');
    if (res.status === 429) rpcErr('RATE_LIMIT', what + ' rate limited', { retryable: true, kind: 'http' });
    var body = '';
    try {
      body = (await res.text()).slice(0, 160);
    } catch (e) {}
    rpcErr('HOST_ERROR', what + ' ' + res.status + ' ' + body);
  }

  function chatUrl(chatId, containerId) {
    return location.origin + (containerId ? '/g/' + containerId : '') + '/c/' + chatId;
  }

  function projectUrl(id) {
    return location.origin + '/g/' + id + '/project';
  }

  function toContainer(g) {
    var id = g && g.id;
    if (!id) return null;
    var display = g.display || {};
    return {
      platform: 'chatgpt',
      containerId: String(id),
      containerType: 'project',
      title: display.name || String(id),
      url: projectUrl(id),
      updatedAt: Ops.toIso(g.updated_at || g.last_interacted_at)
    };
  }

  function toChat(row, container) {
    var cid = (container && container.containerId) || row.gizmo_id || row.conversation_template_id || '';
    var chat = {
      platform: 'chatgpt',
      chatId: String(row.id),
      title: row.title || '',
      url: chatUrl(row.id, cid),
      updatedAt: Ops.toIso(row.update_time),
      createdAt: Ops.toIso(row.create_time)
    };
    if (cid) {
      chat.containerType = 'project';
      chat.containerId = String(cid);
      if (container && container.title) chat.containerTitle = container.title;
    }
    return chat;
  }

  async function apiProjects() {
    var items = [];
    var cursor = null;
    for (var page = 0; page < SIDEBAR_PAGE_GUARD; page++) {
      var path =
        '/gizmos/snorlax/sidebar?conversations_per_gizmo=1&owned_only=true' +
        (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
      var res = await apiFetch(path);
      if (!res.ok) await failFromResponse(res, 'projects');
      var data = await res.json();
      var rows = (data && data.items) || [];
      for (var i = 0; i < rows.length; i++) {
        var g = rows[i] && rows[i].gizmo && rows[i].gizmo.gizmo;
        var c = toContainer(g);
        if (c) items.push(c);
      }
      cursor = data && data.cursor ? String(data.cursor) : null;
      if (!cursor) break;
    }
    return items;
  }

  function domProjects() {
    var byId = {};
    var order = [];
    var anchors = document.querySelectorAll('a[href*="/g/g-p-"]');
    for (var i = 0; i < anchors.length; i++) {
      var href = anchors[i].getAttribute('href') || '';
      var m = href.match(PROJECT_ID_RE);
      if (!m) continue;
      var id = m[1];
      if (!byId[id]) {
        byId[id] = { containerId: id, title: '' };
        order.push(id);
      }
      if (/\/g\/g-p-[A-Za-z0-9]+\/project/.test(href)) {
        byId[id].title = (anchors[i].getAttribute('aria-label') || anchors[i].textContent || '').replace(/\s+/g, ' ').trim();
      }
    }
    return order.map(function (id) {
      var row = byId[id];
      return {
        platform: 'chatgpt',
        containerId: id,
        containerType: 'project',
        title: row.title || id,
        url: projectUrl(id),
        updatedAt: null
      };
    });
  }

  async function listProjects() {
    var items = [];
    try {
      items = await apiProjects();
    } catch (err) {
      if (err && (err.code === 'UNAUTHORIZED' || err.code === 'RATE_LIMIT')) throw err;
    }
    var seen = {};
    items.forEach(function (c) {
      seen[c.containerId] = true;
    });
    domProjects().forEach(function (c) {
      if (!seen[c.containerId]) items.push(c);
    });
    return items;
  }

  async function findProject(containerId) {
    var all = await listProjects();
    for (var i = 0; i < all.length; i++) {
      if (all[i].containerId === containerId) return all[i];
    }
    return null;
  }

  async function gizmoPatchFields(containerId) {
    var res = await apiFetch('/gizmos/' + encodeURIComponent(containerId));
    if (res.status === 404) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
    if (!res.ok) await failFromResponse(res, 'project get');
    var data = await res.json();
    var g = (data && data.gizmo) || data || {};
    var display = g.display || {};
    return {
      instructions: typeof g.instructions === 'string' ? g.instructions : '',
      emoji: display.emoji || '',
      theme: display.theme || ''
    };
  }

  function domProjectChats(container) {
    var out = [];
    var seen = {};
    var anchors = document.querySelectorAll('a[href*="/g/' + container.containerId + '/c/"]');
    for (var i = 0; i < anchors.length; i++) {
      var m = (anchors[i].getAttribute('href') || '').match(/\/c\/([0-9a-fA-F-]{8,})/);
      if (!m || seen[m[1]]) continue;
      seen[m[1]] = true;
      out.push(
        toChat(
          { id: m[1], title: (anchors[i].getAttribute('aria-label') || anchors[i].textContent || '').trim() },
          container
        )
      );
    }
    return out;
  }

  async function projectChats(container, args) {
    var limit = Ops.clampLimit(args && args.limit);
    var cursor = args && args.cursor != null && String(args.cursor) !== '' ? String(args.cursor) : '0';
    var items = [];
    var next = null;
    for (var page = 0; page < SIDEBAR_PAGE_GUARD; page++) {
      var res = await apiFetch(
        '/gizmos/' + encodeURIComponent(container.containerId) + '/conversations?cursor=' + encodeURIComponent(cursor)
      );
      if (!res.ok) await failFromResponse(res, 'project chats');
      var data = await res.json();
      var rows = (data && data.items) || [];
      for (var i = 0; i < rows.length; i++) {
        if (rows[i] && rows[i].id) items.push(toChat(rows[i], container));
      }
      next = data && data.cursor != null && data.cursor !== '' ? String(data.cursor) : null;
      if (!next || items.length >= limit) break;
      cursor = next;
    }
    return { items: items, nextCursor: next };
  }

  function projectIdFromUrl() {
    var m = location.pathname.match(PROJECT_ID_RE);
    return m ? m[1] : '';
  }

  async function createViaDom(name) {
    var before = {};
    (await listProjects()).forEach(function (c) {
      before[c.containerId] = true;
    });
    var addBtn = findByLabel(
      'button, a, [role="button"]',
      /добавить новый проект|новый проект|создать проект|new project|create project|add new project/i
    );
    if (!addBtn) rpcErr('HOST_ERROR', 'new project button not found');
    Ops.clickEl(addBtn);
    var dialog = await Ops.waitFor(
      function () {
        var list = document.querySelectorAll('[role="dialog"]');
        for (var i = 0; i < list.length; i++) {
          if (visible(list[i]) && list[i].querySelector('input:not([type="hidden"]), textarea')) return list[i];
        }
        return null;
      },
      { timeoutMs: 10000, message: 'new project dialog did not open' }
    );
    Ops.setNativeValue(dialog.querySelector('input:not([type="hidden"]), textarea'), name);
    var confirm = await Ops.waitFor(
      function () {
        var btns = dialog.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
          if (btns[i].disabled || btns[i].getAttribute('aria-disabled') === 'true') continue;
          var t = (btns[i].textContent || '').replace(/\s+/g, ' ').trim();
          if (/^(создать( проект)?|create( project)?)$/i.test(t)) return btns[i];
        }
        return null;
      },
      { timeoutMs: 8000, message: 'create project button not enabled' }
    );
    Ops.clickEl(confirm);
    var created = await Ops.waitFor(
      function () {
        var fromUrl = projectIdFromUrl();
        return fromUrl && !before[fromUrl] ? fromUrl : null;
      },
      { timeoutMs: 15000, message: 'project was not created' }
    ).catch(function () {
      return '';
    });
    if (created) return created;
    var after = await listProjects();
    for (var i = 0; i < after.length; i++) {
      if (!before[after[i].containerId] && after[i].title === name) return after[i].containerId;
    }
    rpcErr('HOST_ERROR', 'project created but id not found');
  }

  async function menuAction(trigger, itemRe, message) {
    var menu = await Ops.openMenu(trigger, { message: message });
    var picked = Ops.pickMenuItem(menu, itemRe);
    if (!picked) {
      Ops.closeMenu(document);
      rpcErr('OPTION_NOT_FOUND', message);
    }
    return picked;
  }

  async function confirmDialog(re, message) {
    var btn = await Ops.waitFor(
      function () {
        var list = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
        for (var i = 0; i < list.length; i++) {
          if (!visible(list[i])) continue;
          var btns = list[i].querySelectorAll('button');
          for (var j = 0; j < btns.length; j++) {
            var t = (btns[j].textContent || '').replace(/\s+/g, ' ').trim();
            if (re.test(t) && !btns[j].disabled) return btns[j];
          }
        }
        return null;
      },
      { timeoutMs: 8000, message: message }
    );
    Ops.clickEl(btn);
  }

  async function deleteViaDom(container) {
    var name = container.title;
    var trigger = null;
    var buttons = document.querySelectorAll('button[aria-label]');
    for (var i = 0; i < buttons.length; i++) {
      var aria = buttons[i].getAttribute('aria-label') || '';
      if (/^(действия проекта|project actions|project options)\s/i.test(aria) && aria.slice(-name.length) === name) {
        trigger = buttons[i];
        break;
      }
    }
    if (!trigger) rpcErr('NOT_FOUND', 'project row not found in sidebar: ' + name);
    await menuAction(trigger, /удалить проект|delete project|^удалить$|^delete$/i, 'delete project menu item not found');
    await confirmDialog(/^(удалить|delete)$/i, 'delete confirmation not found');
    await Ops.waitFor(
      function () {
        return !document.querySelector('a[href*="/g/' + container.containerId + '/"]') ? true : null;
      },
      { timeoutMs: 10000, message: 'project row still present after delete' }
    );
  }

  async function moveViaDom(chatId, target) {
    var link = document.querySelector('a[href*="/c/' + chatId + '"]');
    if (!link) rpcErr('NOT_FOUND', 'chat not visible in sidebar: ' + chatId);
    var row = link.closest('[data-testid], li, div[class*="group"]') || link.parentElement;
    var trigger = null;
    for (var depth = 0; row && depth < 5 && !trigger; depth++) {
      trigger =
        row.querySelector('button[data-testid$="options"]') ||
        row.querySelector('button[aria-label*="меню разговора" i], button[aria-label*="Действия" i], button[aria-label*="options" i]');
      row = row.parentElement;
    }
    if (!trigger) rpcErr('HOST_ERROR', 'chat options button not found');
    var item = await menuAction(
      trigger,
      target ? /переместить в проект|move to project/i : /удалить из проекта|remove from project/i,
      'move menu item not found'
    );
    if (!target) return;
    var re = new RegExp('^\\s*' + target.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i');
    var sub = await Ops.waitFor(
      function () {
        var items = Ops.readMenuItems(Ops.locateMenuRoot(document, item.el) || document.body);
        for (var i = 0; i < items.length; i++) {
          if (re.test(items[i].label)) return items[i];
        }
        return null;
      },
      { timeoutMs: 8000, message: 'target project not found in move menu' }
    );
    Ops.clickEl(sub.el);
  }

  function currentChatId() {
    return chatIdFromUrl();
  }

  function isPlaceholderAssistantText(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return true;
    if (/^(thinking|размышл|\.{3,}|…)/i.test(t)) return true;
    return t.length < 2;
  }

  function toListChat(item) {
    var chat = {
      platform: 'chatgpt',
      chatId: String(item.id),
      title: item.title || '',
      url: location.origin + '/c/' + item.id,
      updatedAt: Ops.toIso(item.update_time),
      createdAt: Ops.toIso(item.create_time)
    };
    var gizmo = item.gizmo_id || item.conversation_template_id;
    if (gizmo) {
      chat.containerType = 'project';
      chat.containerId = String(gizmo);
    }
    return chat;
  }

  function sedimentFileId(pointer) {
    var s = String(pointer || '');
    var m = s.match(/sediment:\/\/(file_[A-Za-z0-9]+)/i) || s.match(/(file_[A-Za-z0-9]+)/i);
    return m ? m[1] : '';
  }

  function partsToText(parts, sidecarIndex) {
    var out = [];
    var i;
    for (i = 0; i < (parts || []).length; i++) {
      var p = parts[i];
      if (typeof p === 'string') {
        if (p.trim()) out.push(p);
      } else if (p && typeof p.text === 'string' && p.text.trim()) {
        out.push(p.text);
      } else if (p && (p.content_type === 'image_asset_pointer' || p.asset_pointer)) {
        var fid = sedimentFileId(p.asset_pointer);
        var rel =
          (sidecarIndex && sidecarIndex.byId && fid && sidecarIndex.byId[fid]) ||
          (sidecarIndex && sidecarIndex.byDisplayName && sidecarIndex.byDisplayName[fid]) ||
          '';
        if (rel) out.push('[File: ' + (p.metadata && p.metadata.dalle && p.metadata.dalle.serialization_title
          ? 'image.png'
          : fid || 'image.png') + '](' + rel + ')');
        else out.push('[image]');
      }
    }
    return out.join('\n\n').trim();
  }

  async function fetchChatgptFileBytes(fileId) {
    if (!fileId) return null;
    try {
      var metaRes = await apiFetch('/files/' + encodeURIComponent(fileId) + '/download');
      if (!metaRes.ok) return null;
      var meta = await metaRes.json();
      var url = meta && meta.download_url;
      if (!url) return null;
      var binRes = await fetch(url, { credentials: 'include' });
      if (!binRes.ok) return null;
      return {
        data: await binRes.arrayBuffer(),
        mime: (meta && meta.mime_type) || binRes.headers.get('content-type') || 'application/octet-stream',
        name: (meta && meta.file_name) || fileId + '.bin'
      };
    } catch (e) {
      return null;
    }
  }

  async function collectChatgptGeneratedFiles(conv) {
    var mapping = (conv && conv.mapping) || {};
    var seen = {};
    var items = [];
    var id;
    for (id in mapping) {
      if (!Object.prototype.hasOwnProperty.call(mapping, id)) continue;
      var node = mapping[id];
      var m = node && node.message;
      if (!m || !m.author || m.author.role !== 'assistant') continue;
      var parts = (m.content && m.content.parts) || [];
      var pi;
      for (pi = 0; pi < parts.length; pi++) {
        var p = parts[pi];
        if (!p || !(p.content_type === 'image_asset_pointer' || p.asset_pointer)) continue;
        var fid = sedimentFileId(p.asset_pointer);
        if (!fid || seen[fid]) continue;
        seen[fid] = 1;
        items.push({
          id: fid,
          name:
            (m.metadata && m.metadata.image_gen_title) ||
            (p.metadata && p.metadata.dalle && p.metadata.dalle.serialization_title) ||
            fid + '.png',
          mime: p.mime_type || 'image/png',
          kind: 'image'
        });
      }
    }
    var files = [];
    var warnings = [];
    var byDisplayName = {};
    var byId = {};
    var attachments = [];
    var i;
    for (i = 0; i < items.length; i++) {
      var item = items[i];
      var bin = await fetchChatgptFileBytes(item.id);
      var safeName = String(item.name || item.id || 'image.png').replace(/[\\/]/g, '_');
      if (!/\.[a-z0-9]+$/i.test(safeName)) safeName += '.png';
      var rel = 'attachments/' + safeName;
      if (bin) {
        files.push({ filename: rel, data: bin.data, mime: bin.mime || item.mime });
        byDisplayName[item.name] = rel;
        byDisplayName[item.id] = rel;
        byId[item.id] = rel;
        attachments.push({
          id: item.id,
          name: item.name,
          mime: bin.mime || item.mime,
          kind: 'generated',
          status: 'bytes',
          relPath: rel
        });
      } else {
        warnings.push('file-bytes-unavailable:' + safeName);
        attachments.push({
          id: item.id,
          name: item.name,
          mime: item.mime,
          kind: 'generated',
          status: 'name-only',
          relPath: null
        });
      }
    }
    return { files: files, warnings: warnings, byDisplayName: byDisplayName, byId: byId, attachments: attachments };
  }

  function collectApiSources(meta) {
    var seen = {};
    var out = [];
    function add(title, url) {
      if (!url || !/^https?:\/\//i.test(url)) return;
      if (/chatgpt\.com|openai\.com|oaistatic|gstatic/i.test(url)) return;
      if (seen[url]) return;
      seen[url] = true;
      out.push({
        title: String(title || url).replace(/\s+/g, ' ').trim() || url,
        url: url
      });
    }
    var groups = (meta && meta.search_result_groups) || [];
    var g;
    for (g = 0; g < groups.length; g++) {
      var entries = groups[g].entries || groups[g].results || groups[g].items || [];
      var e;
      for (e = 0; e < entries.length; e++) {
        add(entries[e].title || entries[e].attribution || groups[g].domain, entries[e].url);
      }
    }
    var refs = (meta && meta.content_references) || [];
    var r;
    for (r = 0; r < refs.length; r++) {
      var ref = refs[r];
      if (ref.url) add(ref.title, ref.url);
      var sources = ref.sources || ref.safe_urls || [];
      var s;
      for (s = 0; s < sources.length; s++) {
        if (typeof sources[s] === 'string') add(sources[s], sources[s]);
        else if (sources[s] && sources[s].url) add(sources[s].title || sources[s].url, sources[s].url);
      }
    }
    return out;
  }

  function roleTagFor(role, model) {
    if (role === 'user') return 'user';
    if (CE.modelFenceTag) return CE.modelFenceTag(model, 'chatgpt');
    return 'chatgpt';
  }

  function fence(lang, body) {
    var b = String(body || '').replace(/\s+$/, '');
    var ticks = '```';
    while (b.indexOf(ticks) >= 0) ticks += '`';
    return ticks + (lang || '') + '\n' + b + '\n' + ticks;
  }

  // Code interpreter (python) turns keep their payload in content.text, not
  // parts. Other content_type:'code' rows are internal tool calls (web search,
  // memory "bio", image gen JSON) and stay out of the export.
  function isPythonTurn(m) {
    var to = String((m && m.recipient) || '');
    var name = String((m && m.author && m.author.name) || '');
    return /python/i.test(to) || /python/i.test(name);
  }

  function metadataExtras(meta) {
    var out = [];
    var atts = (meta && meta.attachments) || [];
    var i;
    for (i = 0; i < atts.length; i++) {
      var a = atts[i] || {};
      var name = a.name || a.id || a.file_name || 'attachment';
      if (a.text) out.push('[Attachment: ' + name + ']\n\n' + String(a.text));
      else if (a.mime_type || a.height) out.push('[Attachment: ' + name + ']');
    }
    return out.join('\n\n');
  }

  function contentToText(content, role, m, sidecarIndex) {
    var c = content || {};
    var type = String(c.content_type || '');
    if (type === 'thoughts') {
      var thoughts = c.thoughts || [];
      var tparts = [];
      var ti;
      for (ti = 0; ti < thoughts.length; ti++) {
        var chunk = thoughts[ti] && (thoughts[ti].content || thoughts[ti].summary);
        if (chunk && String(chunk).trim()) tparts.push(String(chunk).trim());
      }
      return tparts.join('\n\n');
    }
    if (type === 'reasoning_recap') {
      return String(c.text || c.recap || '').trim();
    }
    if (type === 'tether_quote') {
      var tq = c.metadata || c;
      var qtext = String(tq.text || tq.quote || c.text || '').trim();
      var qurl = tq.url || tq.href || '';
      if (qtext && qurl) return qtext + '\n\n' + qurl;
      return qtext;
    }
    if (type === 'code') {
      if (!isPythonTurn(m) || typeof c.text !== 'string' || !c.text.trim()) return '';
      var lang = c.language && c.language !== 'unknown' ? String(c.language) : 'python';
      return fence(lang, c.text);
    }
    if (type === 'execution_output') {
      if (!isPythonTurn(m) || typeof c.text !== 'string' || !c.text.trim()) return '';
      return 'Output:\n\n' + fence('', c.text);
    }
    if (role === 'tool') return '';
    return partsToText(c.parts || [], sidecarIndex);
  }

  function nodeToMessage(node, sidecarIndex) {
    var m = node && node.message;
    if (!m || !m.author) return null;
    var role = m.author.role;
    var type = String((m.content && m.content.content_type) || '');
    // Tool rows: only the code-interpreter output is user-visible.
    if (role === 'tool' && type === 'execution_output' && isPythonTurn(m)) role = 'assistant';
    else if (role !== 'user' && role !== 'assistant') return null;
    var text = contentToText(m.content, m.author.role, m, sidecarIndex);
    var meta = m.metadata || {};
    var extra = metadataExtras(meta);
    if (extra) text = text ? text + '\n\n' + extra : extra;
    if (!text) return null;
    var model = meta.model_slug || meta.resolved_model_slug || meta.default_model_slug || '';
    var msg = {
      role: role,
      roleTag: roleTagFor(role, model),
      text: text,
      links: []
    };
    if (role === 'assistant') {
      var sources = collectApiSources(meta);
      if (sources.length) msg.sources = sources;
    }
    return msg;
  }

  // Guard against a cyclic mapping only; real chats stay far below this.
  var MAX_CHAIN_NODES = 100000;

  function mappingToMessages(conv, warnings, sidecarIndex) {
    var mapping = (conv && conv.mapping) || {};
    var cur = conv && conv.current_node;
    var chain = [];
    var seen = {};
    while (cur && mapping[cur] && !seen[cur]) {
      seen[cur] = true;
      chain.push(cur);
      cur = mapping[cur].parent;
      if (chain.length >= MAX_CHAIN_NODES) {
        if (warnings && cur && mapping[cur]) warnings.push('node-cap');
        break;
      }
    }
    chain.reverse();
    var out = [];
    var i;
    for (i = 0; i < chain.length; i++) {
      var msg = nodeToMessage(mapping[chain[i]], sidecarIndex);
      if (msg) out.push(msg);
    }
    return out;
  }

  function childrenInMapping(mapping) {
    var kids = {};
    var id;
    for (id in mapping) {
      if (!Object.prototype.hasOwnProperty.call(mapping, id)) continue;
      var parent = mapping[id].parent || '';
      if (!kids[parent]) kids[parent] = [];
      kids[parent].push(id);
    }
    return kids;
  }

  function mappingToMessagesAll(conv, warnings, sidecarIndex) {
    var mapping = (conv && conv.mapping) || {};
    var kids = childrenInMapping(mapping);
    var out = [];
    var seen = {};
    function walk(nodeId, branchIdx) {
      if (!nodeId || !mapping[nodeId] || seen[nodeId]) return;
      seen[nodeId] = true;
      var msg = nodeToMessage(mapping[nodeId], sidecarIndex);
      if (msg) {
        if (branchIdx > 0) msg.text = '[branch ' + (branchIdx + 1) + ']\n\n' + msg.text;
        out.push(msg);
      }
      var childs = kids[nodeId] || [];
      var c;
      for (c = 0; c < childs.length; c++) walk(childs[c], childs.length > 1 ? c : branchIdx);
    }
    var roots = kids[''] || [];
    if (!roots.length && conv && conv.current_node) return mappingToMessages(conv, warnings, sidecarIndex);
    var i;
    for (i = 0; i < roots.length; i++) walk(roots[i], roots.length > 1 ? i : 0);
    if (!out.length) return mappingToMessages(conv, warnings, sidecarIndex);
    return out;
  }

  async function sessionUser() {
    try {
      var res = await fetch('/api/auth/session', { credentials: 'include' });
      if (!res.ok) return { name: '', email: '' };
      var data = await res.json();
      var u = (data && data.user) || {};
      return {
        name: u.name || '',
        email: u.email || ''
      };
    } catch (e) {
      return { name: '', email: '' };
    }
  }

  async function fetchConversation(chatId) {
    var res = await apiFetch('/conversation/' + encodeURIComponent(chatId));
    if (res.status === 404) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'get ' + res.status);
    if (!res.ok) await failFromResponse(res, 'conversation');
    return res.json();
  }

  async function getChatPayload(chatId, branchMode) {
    var conv = await fetchConversation(chatId);
    var user = await sessionUser();
    var meta = findUserMeta();
    var warnings = [];
    var branch = branchMode === 'all' ? 'all' : 'active';
    var side = await collectChatgptGeneratedFiles(conv);
    if (side.warnings && side.warnings.length) warnings = warnings.concat(side.warnings);
    var sidecarIndex = {
      byDisplayName: side.byDisplayName || {},
      byId: side.byId || {}
    };
    var messages =
      branch === 'all'
        ? mappingToMessagesAll(conv, warnings, sidecarIndex)
        : mappingToMessages(conv, warnings, sidecarIndex);
    if (side.attachments && side.attachments.length) {
      for (var mi = messages.length - 1; mi >= 0; mi--) {
        if (messages[mi] && messages[mi].role === 'assistant') {
          messages[mi].attachments = side.attachments.slice();
          break;
        }
      }
    }
    var out = {
      warnings: warnings,
      title: conv.title || findTitle(),
      chatId: chatId,
      model: conv.default_model_slug || findModel(),
      userName: meta.userName || user.name || '',
      userHandle: meta.userHandle || '',
      userEmail: meta.userEmail || user.email || '',
      branch: branch,
      messages: messages
    };
    if (side.files && side.files.length) {
      out.exportFiles = side.files;
      out.attachmentCount = side.files.length;
    }
    return out;
  }

  async function exportDataFromApi() {
    var chatId = currentChatId();
    if (!chatId) return null;
    try {
      return await getChatPayload(chatId);
    } catch (e) {
      return null;
    }
  }

  function composerInputVisible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.width > 20 && r.height > 10;
  }

  function findComposerInput() {
    // ChatGPT keeps a zero-size LegacyExpandable ProseMirror twin — always prefer the visible one.
    var nodes = document.querySelectorAll(
      '.ProseMirror[contenteditable="true"], [contenteditable="true"][role="textbox"]'
    );
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (composerInputVisible(nodes[i])) return nodes[i];
    }
    var form =
      document.querySelector('form[data-type="unified-composer"]') ||
      document.querySelector('form[data-chatgpt-composer]') ||
      document.querySelector('[data-composer-placement] form');
    if (form) {
      var el =
        form.querySelector('.ProseMirror[contenteditable="true"]') ||
        form.querySelector('[contenteditable="true"][role="textbox"]');
      if (el) return el;
    }
    return nodes[0] || null;
  }

  function pickSendIn(root) {
    if (!root || !root.querySelector) return null;
    var candidates = root.querySelectorAll(
      'button[data-testid="send-button"], button[aria-label*="Send" i], button[aria-label*="Отправ" i]'
    );
    var i;
    var b;
    var r;
    var first = null;
    for (i = 0; i < candidates.length; i++) {
      b = candidates[i];
      if (b.getAttribute('data-composer-voice-start') === 'true') continue;
      if (/голос|voice/i.test(b.getAttribute('aria-label') || '')) continue;
      if (!first) first = b;
      r = b.getBoundingClientRect();
      if (r.width > 8 && r.height > 8) return b;
    }
    return first;
  }

  function findSendButton() {
    // Prefer visible composer footer; global query can hit zero-size LegacyExpandableFooter twin.
    var b = pickSendIn(findComposerFooter());
    if (b) return b;
    var input = findComposerInput();
    var form = input && input.closest ? input.closest('form') : null;
    b = pickSendIn(form);
    if (b) return b;
    return pickSendIn(document);
  }

  function stopButtonVisible() {
    return !!(Ops.findStopControl && Ops.findStopControl(document));
  }

  // Mirror of the zai platform helper: honor operator timeout_s / timeoutMs inside
  // the product ceiling, so tests and MCP callers can bound waits.
  function waitTimeoutMs(args, fallbackMs) {
    var n = args && args.timeoutMs != null ? Number(args.timeoutMs) : NaN;
    if (!Number.isFinite(n) && args && args.timeout_s != null) n = Number(args.timeout_s) * 1000;
    if (!Number.isFinite(n)) return fallbackMs;
    return Math.min(Math.max(Math.trunc(n), 1000), fallbackMs);
  }

  function modelIdsMatch(a, b) {
    var idA = Ops.normalizeId ? Ops.normalizeId(a || '') : String(a || '').toLowerCase();
    var idB = Ops.normalizeId ? Ops.normalizeId(b || '') : String(b || '').toLowerCase();
    if (!idA || !idB) return false;
    if (idA === idB) return true;
    var short = idA.length < idB.length ? idA : idB;
    var long = idA.length < idB.length ? idB : idA;
    return short.length >= 4 && long.indexOf(short) === 0;
  }

  async function applyModelChoice(wanted) {
    var want = String(wanted || '').trim();
    if (!want) return '';
    if (modelIdsMatch(findModel(), want)) return findModel();
    var btn = findModelButton();
    if (!btn) rpcErr('OPTION_NOT_FOUND', 'model: ' + want);
    if (!Ops.openMenu || !Ops.pickMenuItem) rpcErr('OPTION_NOT_FOUND', 'model menu helpers unavailable');
    var menu;
    try {
      menu = await Ops.openMenu(btn, { timeoutMs: 6000, retries: 1, message: 'ChatGPT model menu did not open' });
    } catch (e) {
      rpcErr('OPTION_NOT_FOUND', 'model menu did not open: ' + want);
    }
    var picked = Ops.pickMenuItem(menu, function (it) {
      return modelIdsMatch(it.label, want) || String(it.label || '').toLowerCase().indexOf(want.toLowerCase()) >= 0;
    });
    Ops.closeMenu(document);
    if (!picked) rpcErr('OPTION_NOT_FOUND', 'model: ' + want);
    if (picked.disabled || picked.locked) rpcErr('OPTION_LOCKED', 'model: ' + want);
    try {
      await Ops.waitFor(
        function () {
          return modelIdsMatch(findModel(), want) ? true : null;
        },
        { timeoutMs: 4000, message: 'ChatGPT model apply timeout' }
      );
    } catch (eVerify) {}
    return picked.label || want;
  }

  // Gate-aware error enrichment: on HOST_ERROR/TIMEOUT-class failures, surface a
  // visible captcha (CAPTCHA + widget detail) or a classified busy banner before
  // returning the raw error. Captcha is never auto-solved or dismissed here.
  function gateAwareTimeout(err) {
    try {
      if (err && err.code && err.code !== 'HOST_ERROR' && err.code !== 'TIMEOUT') return err;
      if (Ops.findCaptchaWidgets) {
        var widgets = Ops.findCaptchaWidgets(document);
        if (widgets && widgets.length) {
          var w = widgets[0] && widgets[0].captchaWidget ? widgets[0].captchaWidget : widgets[0];
          rpcErr('CAPTCHA', 'ChatGPT captcha challenge is on screen — resolve it manually; it is never auto-solved or dismissed', { captchaWidget: w });
        }
      }
      if (Ops.detectBusyBanner) {
        var hit = Ops.detectBusyBanner(document);
        if (hit && Ops.throwBusy) Ops.throwBusy(hit);
      }
    } catch (eGate) {
      if (eGate && eGate.code) throw eGate;
    }
    return err;
  }

  async function ensureNewChat() {
    if (!currentChatId() && findComposerInput()) return;
    if (Ops.softNavigate) Ops.softNavigate('/');
    else {
      history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    await Ops.waitFor(
      function () {
        return !currentChatId() && findComposerInput();
      },
      { timeoutMs: 25000, message: 'ChatGPT new chat timeout' }
    );
  }

  async function navigateToChat(chatId) {
    if (currentChatId() === chatId) return;
    var path = '/c/' + chatId;
    if (Ops.softNavigate) Ops.softNavigate(path);
    else {
      history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    await Ops.waitFor(
      function () {
        return currentChatId() === chatId;
      },
      { timeoutMs: 25000, message: 'ChatGPT navigate timeout' }
    );
  }

  async function waitComposerIdle() {
    // Empty ChatGPT composer often has no send button until text is entered — only wait for idle + input.
    try {
      await Ops.waitFor(
        function () {
          if (stopButtonVisible()) return null;
          return findComposerInput() || null;
        },
        { timeoutMs: 120000, message: 'ChatGPT composer busy' }
      );
    } catch (e) {
      if (stopButtonVisible()) rpcErr('PLATFORM_BUSY', 'ChatGPT still generating');
      throw e;
    }
  }

  function findFileInput() {
    var footer = findComposerFooter();
    if (footer) {
      var inp = footer.querySelector('input[type="file"]');
      if (inp) return inp;
    }
    return document.querySelector('input[type="file"]');
  }

  function findAttachButton() {
    var footer = findComposerFooter();
    if (!footer) return null;
    var btns = footer.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var blob = btnBlob(btns[i]);
      if (/файл|file|attach|прикреп|добавить/i.test(blob)) return btns[i];
    }
    return null;
  }

  async function applyWireFiles(files) {
    var list = Array.isArray(files) ? files : [];
    if (!list.length) return;
    var input = findFileInput();
    if (!input) {
      var attach = findAttachButton();
      if (attach) Ops.clickEl(attach);
      input = await Ops.waitFor(findFileInput, { timeoutMs: 10000, message: 'ATTACH_UNSUPPORTED' });
    }
    if (!input) rpcErr('ATTACH_UNSUPPORTED', 'file input not found');
    var n = Ops.setFileInputFiles(input, list);
    var names = list.map(function (f) {
      return f && f.name;
    }).filter(Boolean);
    await Ops.waitAttachChips(findComposerFooter() || document, n, {
      timeoutMs: 120000,
      names: names,
      fileInput: input,
      allowSpinner: true,
      message: 'ATTACH_TIMEOUT'
    });
  }

  async function submitComposerText(text) {
    var body = String(text || '').trim();
    if (!body) rpcErr('BAD_REQUEST', 'text is required');
    await waitComposerIdle();
    var input = await Ops.waitFor(findComposerInput, {
      timeoutMs: 15000,
      message: 'ChatGPT composer timeout'
    });
    var turnsBefore = turnNodes().length;
    var fill = Ops.fillRichComposer || Ops.fillEditable;
    var fillHow = fill(input, body);
    if (fillHow === 'failed') {
      rpcErr('HOST_ERROR', 'ChatGPT composer fill failed (composer did not hold the text)');
    }
    await Ops.sleep(200);
    if (stopButtonVisible() || turnNodes().length > turnsBefore) {
      return turnsBefore;
    }
    var send = await Ops.waitFor(
      function () {
        if (stopButtonVisible() || turnNodes().length > turnsBefore) return true;
        var b = findSendButton();
        if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return null;
        return b;
      },
      { timeoutMs: 60000, message: 'ChatGPT send button not found' }
    );
    if (send === true || stopButtonVisible() || turnNodes().length > turnsBefore) {
      return turnsBefore;
    }
    if (Ops.ensureComposerSubmitted) {
      await Ops.ensureComposerSubmitted({
        send: send,
        input: input,
        message: 'ChatGPT submit failed',
        timeoutMs: 8000,
        isDone: function () {
          return stopButtonVisible() || turnNodes().length > turnsBefore ? true : null;
        }
      });
    } else {
      Ops.clickEl(send);
    }
    return turnsBefore;
  }

  async function waitAssistantTurn(turnsBefore, opts) {
    opts = opts || {};
    var timeoutMs = opts.timeoutMs != null ? opts.timeoutMs : 180000;
    await Ops.waitFor(
      function () {
        if (turnNodes().length > turnsBefore && !stopButtonVisible()) return true;
        if (stopButtonVisible()) return null;
        return turnNodes().length > turnsBefore ? true : null;
      },
      { timeoutMs: timeoutMs, message: 'ChatGPT reply timeout' }
    );
  }

  async function patchTitle(chatId, title) {
    if (!title) return;
    await apiFetch('/conversation/' + encodeURIComponent(chatId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title })
    });
  }

  async function detectChatCapabilities() {
    var model = findModel();
    var models = [];
    if (model) models.push({ id: Ops.normalizeId(model), label: model, kind: 'model' });
    var toggles = [];
    var thinking = findByLabel('button', /размышл|thinking/i);
    if (thinking) toggles.push({ id: 'thinking', label: labelOf(thinking), kind: 'toggle' });
    return {
      platform: 'chatgpt',
      projectsSupported: true,
      models: models,
      modes: [],
      toggles: toggles,
      tools: [],
      attach: { supported: true, multiple: true, accept: [] },
      current: { model: model ? Ops.normalizeId(model) : undefined, toggles: [] },
      detectedAt: new Date().toISOString()
    };
  }

  async function chatSummary(chatId, container) {
    var res = await apiFetch('/conversation/' + encodeURIComponent(chatId));
    if (res.ok) {
      var row = await res.json();
      row.id = chatId;
      return toChat(row, container);
    }
    return toChat({ id: chatId, title: '' }, container);
  }

  CE.definePlatform({
    id: 'chatgpt',
    modifier: 'chatgpt',
    fenceTag: 'chatgpt',
    composer: findComposerToolbar,
    exportData: exportDataFromApi,
    chatId: chatIdFromUrl,
    title: findTitle,
    model: findModel,
    user: findUserMeta,
    scroller: liveThread,
    turns: turnNodes,
    turnKey: turnKey,
    capture: messageFromTurn,
    downloadSvg: function () {
      // Match ChatGPT sprite codex-icon-arrow-down-line-horizontal-light-16
      return (
        '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" class="text-default" fill="currentColor">' +
        '<path d="M13.166 12.808a.526.526 0 0 1 0 1.05H2.833a.526.526 0 0 1 0-1.05zM8 2.141c.29 0 .526.236.526.526V8.73l2.436-2.436a.525.525 0 0 1 .742.743l-2.98 2.98c-.4.4-1.05.4-1.45 0l-2.979-2.98a.525.525 0 0 1 .742-.743l2.438 2.438V2.667c0-.29.235-.526.525-.526"/>' +
        '</svg>'
      );
    },
    ops: {
      list: async function (args) {
        try {
          var limit = Ops.clampLimit(args && args.limit);
          var offset = 0;
          if (args && args.cursor != null && String(args.cursor) !== '') {
            offset = Math.max(0, parseInt(String(args.cursor), 10) || 0);
          }
          var path =
            '/conversations?offset=' + encodeURIComponent(String(offset)) + '&limit=' + encodeURIComponent(String(limit)) + '&order=updated';
          var res = await apiFetch(path);
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'ChatGPT list ' + res.status);
          if (!res.ok) await failFromResponse(res, 'list');
          var data = await res.json();
          var raw = data.items || [];
          var items = [];
          var i;
          for (i = 0; i < raw.length; i++) {
            if (!raw[i] || !raw[i].id) continue;
            var chat = toListChat(raw[i]);
            if (args && args.containerId && String(chat.containerId || '') !== String(args.containerId)) continue;
            if (Ops.matchQuery && !Ops.matchQuery(chat.title, args && args.query)) continue;
            items.push(chat);
          }
          var nextCursor = raw.length >= limit ? String(offset + raw.length) : null;
          return { items: items, nextCursor: nextCursor };
        } catch (err) {
          hostErr(err);
        }
      },
      get: async function (args, ctx) {
        try {
          var branchMode = args && args.branch === 'all' ? 'all' : 'active';
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) {
            var exported = await exportDataFromApi();
            if (exported && exported.messages && exported.messages.length) {
              return Object.assign({ platform: 'chatgpt', url: location.href }, exported);
            }
            if (ctx && typeof ctx.getData === 'function') {
              var live = await ctx.getData();
              return Object.assign({ platform: 'chatgpt', url: location.href }, live || {});
            }
            rpcErr('BAD_REQUEST', 'chatId required');
          }
          try {
            var payload = await getChatPayload(chatId, branchMode);
            return Object.assign(
              {
                platform: 'chatgpt',
                url: chatId === currentChatId() ? location.href : location.origin + '/c/' + chatId
              },
              payload
            );
          } catch (apiErr) {
            if (apiErr && apiErr.code === 'NOT_FOUND') throw apiErr;
            if (apiErr && apiErr.code === 'UNAUTHORIZED') throw apiErr;
            if (chatId === currentChatId() && ctx && typeof ctx.getData === 'function') {
              var onPage = await ctx.getData();
              var u = findUserMeta();
              return Object.assign(
                {
                  platform: 'chatgpt',
                  url: location.href,
                  chatId: chatId,
                  title: findTitle(),
                  model: findModel(),
                  userName: u.userName,
                  userHandle: u.userHandle,
                  userEmail: u.userEmail
                },
                onPage || {}
              );
            }
            throw apiErr;
          }
        } catch (err) {
          hostErr(err);
        }
      },
      capabilities: async function () {
        try {
          return await detectChatCapabilities();
        } catch (err) {
          hostErr(err);
        }
      },
      hostState: function () {
        var input = findComposerInput();
        return {
          generating: stopButtonVisible(),
          composerReady: !!input && (Ops.composerReady ? Ops.composerReady(input) : true)
        };
      },
      send: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          if (!String((args && args.text) || '').trim()) rpcErr('BAD_REQUEST', 'text is required');
          await navigateToChat(chatId);
          await applyModelChoice(args && args.model);
          if (args.files && args.files.length) await applyWireFiles(args.files);
          var turnsBefore = await submitComposerText(args.text);
          await waitAssistantTurn(turnsBefore, { timeoutMs: waitTimeoutMs(args, 180000) });
          return {
            platform: 'chatgpt',
            chatId: chatId,
            title: findTitle(),
            url: location.origin + '/c/' + chatId,
            updatedAt: new Date().toISOString()
          };
        } catch (err) {
          hostErr(gateAwareTimeout(err));
        }
      },
      create: async function (args) {
        try {
          var text = String((args && args.text) || '').trim();
          if (!text) rpcErr('BAD_REQUEST', 'text is required');
          var title = Ops.testTitle ? Ops.testTitle(args && args.title) : '[ce-test] chat';
          await ensureNewChat();
          await applyModelChoice(args && args.model);
          if (args.files && args.files.length) await applyWireFiles(args.files);
          await submitComposerText(text);
          var chatId = await Ops.waitFor(
            function () {
              return currentChatId() || null;
            },
            { timeoutMs: waitTimeoutMs(args, 90000), message: 'ChatGPT chatId timeout' }
          );
          await patchTitle(chatId, title);
          return {
            platform: 'chatgpt',
            chatId: chatId,
            title: title,
            url: location.origin + '/c/' + chatId,
            updatedAt: new Date().toISOString()
          };
        } catch (err) {
          hostErr(gateAwareTimeout(err));
        }
      },
      rename: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          var title = String((args && args.title) || '').trim();
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          if (!title) rpcErr('BAD_REQUEST', 'title is required');
          await patchTitle(chatId, title);
          return {
            platform: 'chatgpt',
            chatId: chatId,
            title: title,
            url: location.origin + '/c/' + chatId,
            updatedAt: new Date().toISOString()
          };
        } catch (err) {
          hostErr(err);
        }
      },
      delete: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          var res = await apiFetch('/conversation/' + encodeURIComponent(chatId), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_visible: false })
          });
          if (res.status === 404) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'delete ' + res.status);
          if (!res.ok) await failFromResponse(res, 'delete');
          return { deleted: true, chatId: chatId };
        } catch (err) {
          hostErr(err);
        }
      },
      askSelection: async function (args, ctx) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          var selection = String((args && args.selection) || '').trim();
          var prompt = String((args && args.prompt) || '').trim();
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          if (!selection) rpcErr('BAD_REQUEST', 'selection required');
          if (!prompt) rpcErr('BAD_REQUEST', 'prompt required');
          var before = await CE.platforms.chatgpt.ops.get({ chatId: chatId, branch: 'active' }, ctx);
          var beforeLen = ((before && before.messages) || []).length;
          var text = Ops.quoteSelectionPrompt
            ? Ops.quoteSelectionPrompt(selection, prompt)
            : '> ' + selection + '\n\n' + prompt;
          await CE.platforms.chatgpt.ops.send({ chatId: chatId, text: text });
          var got = null;
          var deadline = Date.now() + 180000;
          while (Date.now() < deadline) {
            var cur = await CE.platforms.chatgpt.ops.get({ chatId: chatId, branch: 'active' }, ctx);
            var msgs = (cur && cur.messages) || [];
            if (msgs.length > beforeLen) {
              var last = msgs[msgs.length - 1];
              if (last && last.role === 'assistant' && !isPlaceholderAssistantText(last.text)) {
                got = cur;
                break;
              }
            }
            await Ops.sleep(400);
          }
          if (!got) rpcErr('TIMEOUT', 'ChatGPT ask_selection reply timeout');
          var messages = (got && got.messages) || [];
          var reply = null;
          var after = null;
          var i;
          for (i = messages.length - 1; i >= 0; i--) {
            if (messages[i] && messages[i].role === 'assistant' && !isPlaceholderAssistantText(messages[i].text)) {
              reply = messages[i];
              after = i;
              break;
            }
          }
          return {
            status: 'done',
            platform: 'chatgpt',
            chatId: chatId,
            selection: selection,
            reply: reply,
            after: after,
            total: messages.length
          };
        } catch (err) {
          hostErr(err);
        }
      },
      containers: async function (args) {
        try {
          var limit = Ops.clampLimit(args && args.limit);
          var items = (await listProjects()).filter(function (c) {
            return Ops.matchQuery(c.title, args && args.query);
          });
          return { items: items.slice(0, limit), nextCursor: null };
        } catch (err) {
          hostErr(err);
        }
      },
      containerChats: async function (args) {
        try {
          var containerId = args && args.containerId ? String(args.containerId) : '';
          if (!containerId) rpcErr('BAD_REQUEST', 'containerId required');
          var container = (await findProject(containerId)) || {
            platform: 'chatgpt',
            containerId: containerId,
            containerType: 'project',
            title: ''
          };
          try {
            return await projectChats(container, args);
          } catch (err) {
            if (err && (err.code === 'UNAUTHORIZED' || err.code === 'RATE_LIMIT' || err.code === 'NOT_FOUND')) throw err;
            return { items: domProjectChats(container), nextCursor: null };
          }
        } catch (err) {
          hostErr(err);
        }
      },
      containerCreate: async function (args) {
        try {
          var name = String((args && args.name) || '').trim();
          if (!name) rpcErr('BAD_REQUEST', 'name required');
          var id = await createViaDom(name);
          var found = await findProject(id);
          return (
            found || {
              platform: 'chatgpt',
              containerId: id,
              containerType: 'project',
              title: name,
              url: projectUrl(id),
              updatedAt: new Date().toISOString()
            }
          );
        } catch (err) {
          hostErr(err);
        }
      },
      containerUpdate: async function (args) {
        try {
          var containerId = args && args.containerId ? String(args.containerId) : '';
          if (!containerId) rpcErr('BAD_REQUEST', 'containerId required');
          var hasName = args && args.name != null && String(args.name).trim() !== '';
          var hasInstructions = args && args.instructions != null;
          if (!hasName && !hasInstructions) rpcErr('BAD_REQUEST', 'name or instructions required');
          var container = await findProject(containerId);
          if (!container) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          var meta = await gizmoPatchFields(containerId);
          var body = {
            name: hasName ? String(args.name).trim() : container.title,
            instructions: hasInstructions ? String(args.instructions) : meta.instructions,
            emoji: meta.emoji,
            theme: meta.theme
          };
          var res = await apiFetch('/projects/' + encodeURIComponent(containerId), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'update project ' + res.status);
          if (res.status === 404) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          if (res.status === 429) rpcErr('RATE_LIMIT', 'update project rate limited', { retryable: true, kind: 'http' });
          if (!res.ok) await failFromResponse(res, 'update project');
          var updated = await findProject(containerId);
          return (
            updated || {
              platform: 'chatgpt',
              containerId: containerId,
              containerType: 'project',
              title: body.name,
              url: projectUrl(containerId),
              updatedAt: new Date().toISOString()
            }
          );
        } catch (err) {
          hostErr(err);
        }
      },
      containerDelete: async function (args) {
        try {
          var containerId = args && args.containerId ? String(args.containerId) : '';
          if (!containerId) rpcErr('BAD_REQUEST', 'containerId required');
          var container = await findProject(containerId);
          if (!container) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          if (args && args.name && String(args.name).trim() !== container.title) {
            rpcErr('BAD_REQUEST', 'name does not match project title');
          }
          var res = await apiFetch('/gizmos/' + encodeURIComponent(containerId), { method: 'DELETE' });
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'delete project ' + res.status);
          if (res.status === 429) rpcErr('RATE_LIMIT', 'delete project rate limited', { retryable: true, kind: 'http' });
          if (res.ok) return { deleted: true, containerId: containerId };
          await deleteViaDom(container);
          return { deleted: true, containerId: containerId };
        } catch (err) {
          hostErr(err);
        }
      },
      containerMoveChat: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          var containerId = args && args.containerId ? String(args.containerId) : '';
          var target = null;
          if (containerId) {
            target = await findProject(containerId);
            if (!target) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          }
          var res = await apiFetch('/conversation/' + encodeURIComponent(chatId), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gizmo_id: containerId || null })
          });
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'move chat ' + res.status);
          if (res.status === 404) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
          if (res.status === 429) rpcErr('RATE_LIMIT', 'move chat rate limited', { retryable: true, kind: 'http' });
          if (!res.ok) await moveViaDom(chatId, target);
          return await chatSummary(chatId, target);
        } catch (err) {
          hostErr(err);
        }
      }
    }
  });
})();
