(function () {
  'use strict';

  var CE = window.ChatExport;
  if (!CE || !CE.definePlatform) return;

  var Ops = CE.Ops || {};
  var capsCache = { key: '', data: null };

  function rpcErr(code, message, extra) {
    throw new CE.RpcError(code, message, extra);
  }

  function hostErr(err) {
    if (err && err.code && CE.RpcError && err instanceof CE.RpcError) throw err;
    rpcErr('HOST_ERROR', (err && err.message) || String(err || 'host error'));
  }

  function currentChatId() {
    var m = location.pathname.match(/\/c\/([^/?#]+)/);
    return m ? m[1] : '';
  }

  function chatUrl(id) {
    return location.origin + '/c/' + id;
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    return r.width > 12 && r.height > 12;
  }

  function labelOf(el) {
    return ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).replace(/\s+/g, ' ').trim();
  }

  function accessToken() {
    try {
      var t = localStorage.getItem('token');
      return t ? String(t) : '';
    } catch (e) {
      return '';
    }
  }

  function requireToken() {
    var tok = accessToken();
    if (!tok) rpcErr('UNAUTHORIZED', 'sign in required');
    return tok;
  }

  function apiHeaders(extra) {
    var h = { Accept: 'application/json' };
    var tok = accessToken();
    if (tok) h.Authorization = 'Bearer ' + tok;
    return Object.assign(h, extra || {});
  }

  async function apiFetch(path, opts) {
    opts = opts || {};
    return fetch(path, {
      method: opts.method || 'GET',
      credentials: 'include',
      headers: apiHeaders(opts.headers || {}),
      body: opts.body
    });
  }

  async function failFromResponse(res, what) {
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', what + ' ' + res.status);
    if (res.status === 404) rpcErr('NOT_FOUND', what + ' not found');
    if (res.status === 429) rpcErr('RATE_LIMIT', what + ' rate limited', { retryable: true, kind: 'http' });
    var body = '';
    try {
      body = (await res.text()).slice(0, 200);
    } catch (e) {}
    rpcErr('HOST_ERROR', what + ' ' + res.status + ' ' + body);
  }

  function findComposerInput() {
    return document.querySelector('#chat-input') || document.querySelector('textarea#chat-input');
  }

  function findSendButton() {
    return (
      document.querySelector('#send-message-button') ||
      document.querySelector('button[aria-label="Send Message"]') ||
      document.querySelector('button[aria-label*="Send Message" i]') ||
      document.querySelector('button[type="submit"][aria-label*="Send" i]') ||
      document.querySelector('button[aria-label*="Send" i][type="submit"]')
    );
  }

  function findStopButton() {
    var nodes = document.querySelectorAll('button, [role="button"]');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      if (nodes[i].closest('[data-chat-export], .chat-export-bar, .chat-export-menu')) continue;
      var blob = labelOf(nodes[i]) + ' ' + (nodes[i].id || '');
      if (/stop|останов|прерв|cancel generating/i.test(blob)) return nodes[i];
    }
    var send = findSendButton();
    if (send && /stop/i.test(labelOf(send))) return send;
    return null;
  }

  function detectCaptcha() {
    if (Ops.findCaptchaWidgets) {
      var widgets = Ops.findCaptchaWidgets(document);
      if (widgets && widgets.length && widgets[0].captchaWidget) return widgets[0].captchaWidget;
      if (widgets && widgets.length && widgets[0].challenge) return widgets[0].challenge;
    }
    return null;
  }

  function detectUsage() {
    var sel =
      '[aria-label*="usage" i], [aria-label*="credit" i], [class*="usage" i], [class*="credit" i], [role="menuitem"], [role="menu"] *';
    var nodes;
    try {
      nodes = document.querySelectorAll(sel);
    } catch (e) {
      nodes = [];
    }
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      var t = ((nodes[i].getAttribute && nodes[i].getAttribute('aria-label')) || '') + ' ' + (nodes[i].textContent || '');
      t = t.replace(/\s+/g, ' ').trim();
      if (!t || t.length > 400) continue;
      if (!/usage|credit|uses|remaining|额度|剩余|次/i.test(t)) continue;
      var parsed = Ops.parseUsageFromText ? Ops.parseUsageFromText(t) : null;
      if (parsed) {
        parsed.source = 'user_menu';
        parsed.confidence = 'high';
        return parsed;
      }
    }
    return null;
  }

  function findModelButton() {
    return (
      document.querySelector('button.modelSelectorButton') ||
      document.querySelector('button[aria-label="Select a model"]') ||
      document.querySelector('button[aria-label*="model" i]')
    );
  }

  function findMoreButton() {
    return document.querySelector('#upload-file-button') || document.querySelector('button[aria-label="More"]');
  }

  function modelChip(model) {
    if (!model) return null;
    return (
      model.querySelector('[class*="rounded-full"]') ||
      model.querySelector('.flex.items-center') ||
      model.firstElementChild ||
      model
    );
  }

  function directChildContaining(parent, descendant) {
    if (!parent || !descendant) return null;
    var cur = descendant;
    while (cur && cur.parentElement !== parent) cur = cur.parentElement;
    return cur && cur.parentElement === parent ? cur : null;
  }

  function findComposerToolbar() {
    var model = findModelButton();
    var send = findSendButton();
    var more = findMoreButton();
    var input = findComposerInput();
    var chip = modelChip(model);
    if (model && model.parentElement) {
      var row = model.parentElement;
      var before = directChildContaining(row, send) || null;
      return {
        el: row,
        insertAfter: model,
        beforeChild: before,
        nativeFrom: chip || model,
        nativeClass: chip ? String(chip.className || '').trim() : String(model.className || '').trim(),
        nativeIconFrom: more || send || model,
        nativeIconClass: more
          ? String(more.className || '').trim()
          : send
            ? String(send.className || '').trim()
            : ''
      };
    }
    var footer =
      (input && input.closest('form') && input.closest('form').querySelector('.flex.justify-between')) ||
      (send && send.closest('.flex.justify-between'));
    if (footer) {
      return {
        el: footer,
        insertAfter: null,
        beforeChild: directChildContaining(footer, send) || send || null,
        nativeFrom: chip || send || model,
        nativeClass: chip ? String(chip.className || '').trim() : '',
        nativeIconFrom: more || send || null,
        nativeIconClass: more ? String(more.className || '').trim() : ''
      };
    }
    // No stable anchor outside the composer: pill fallback would mount inside
    // the input wrapper (same bug pattern as the Grok login page). Return null,
    // let mount() bail.
    return null;
  }

  function findTitle() {
    var id = currentChatId();
    if (id) {
      var links = document.querySelectorAll('a[href*="/c/"]');
      var i;
      for (i = 0; i < links.length; i++) {
        var href = links[i].getAttribute('href') || '';
        if (href.indexOf(id) >= 0) {
          var t = (links[i].textContent || '').replace(/\s+/g, ' ').trim();
          if (t && t.length < 200) return t;
        }
      }
    }
    var doc = (document.title || '').replace(/\s*[-|].*Z\.ai.*$/i, '').trim();
    return doc || 'chat';
  }

  function findModel() {
    var btn = findModelButton();
    if (!btn) return '';
    var t = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    return t && t.length < 80 ? t : '';
  }

  function modelIdsMatch(a, b) {
    var idA = Ops.normalizeId ? Ops.normalizeId(a) : String(a || '').toLowerCase();
    var idB = Ops.normalizeId ? Ops.normalizeId(b) : String(b || '').toLowerCase();
    if (!idA || !idB) return false;
    if (idA === idB) return true;
    // Prefix overlap ("glm-5-3-flash" vs "glm-5-3-flash-2026…") — only for long-enough ids.
    var short = idA.length < idB.length ? idA : idB;
    var long = idA.length < idB.length ? idB : idA;
    return short.length >= 4 && long.indexOf(short) === 0;
  }

  // Apply the requested model through the native selector before submit (chats_create model arg).
  async function applyModelChoice(wanted) {
    var want = String(wanted || '').trim();
    if (!want) return '';
    if (modelIdsMatch(findModel(), want)) return findModel();
    var btn = findModelButton();
    if (!btn) rpcErr('OPTION_NOT_FOUND', 'model: ' + want);
    if (!Ops.openMenu || !Ops.pickMenuItem) rpcErr('OPTION_NOT_FOUND', 'model menu helpers unavailable');
    var menu;
    try {
      menu = await Ops.openMenu(btn, { timeoutMs: 6000, retries: 1, message: 'Z.ai model menu did not open' });
    } catch (e) {
      rpcErr('OPTION_NOT_FOUND', 'model menu did not open: ' + want);
    }
    var picked = Ops.pickMenuItem(menu, function (it) {
      return modelIdsMatch(it.label, want);
    });
    Ops.closeMenu(document);
    if (!picked) rpcErr('OPTION_NOT_FOUND', 'model: ' + want);
    if (picked.disabled || picked.locked) rpcErr('OPTION_LOCKED', 'model: ' + want);
    capsCache = { key: '', data: null };
    try {
      await Ops.waitFor(
        function () {
          return modelIdsMatch(findModel(), want) ? true : null;
        },
        { timeoutMs: 4000, message: 'Z.ai model apply timeout' }
      );
    } catch (eVerify) {}
    return picked.label || want;
  }

  function clearCapCache() {
    capsCache = { key: '', data: null };
  }

  function findFileInput() {
    return document.querySelector('input[type="file"]');
  }

  function attachMeta() {
    var input = findFileInput();
    return {
      supported: !!(input || findMoreButton()),
      multiple: !!(input && input.multiple),
      accept: input && input.getAttribute('accept') ? String(input.getAttribute('accept')).split(',') : []
    };
  }

  async function openModelMenu() {
    var btn = findModelButton();
    if (!btn) return null;
    if (!Ops.openMenu) rpcErr('OPTION_NOT_FOUND', 'model menu helpers unavailable');
    try {
      return await Ops.openMenu(btn, { timeoutMs: 6000, retries: 1, message: 'Z.ai model menu did not open' });
    } catch (e) {
      return null;
    }
  }

  async function applyEffortChoice(wanted) {
    var want = String(wanted || '').trim();
    if (!want) return;
    var menu = await openModelMenu();
    if (!menu) rpcErr('OPTION_NOT_FOUND', 'effort: ' + want);
    var wantId = Ops.normalizeId ? Ops.normalizeId(want) : want.toLowerCase();
    var slider = menu.querySelector('input[type="range"], [role="slider"]');
    if (slider && (wantId === 'max' || wantId === 'high' || wantId === 'effort')) {
      try {
        slider.value = slider.max || '1';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        slider.dispatchEvent(new Event('change', { bubbles: true }));
      } catch (eSlider) {}
      Ops.closeMenu(document);
      clearCapCache();
      return;
    }
    var picked = Ops.pickMenuItem
      ? Ops.pickMenuItem(menu, function (it) {
          var lid = Ops.normalizeId ? Ops.normalizeId(it.label) : String(it.label || '').toLowerCase();
          return lid === wantId || /effort|усили|low|medium|high|max/i.test(lid);
        })
      : null;
    Ops.closeMenu(document);
    if (!picked) rpcErr('OPTION_NOT_FOUND', 'effort: ' + want);
    clearCapCache();
  }

  async function applyModeChoice(wanted) {
    var want = String(wanted || '').trim();
    if (!want) return;
    var wantId = Ops.normalizeId ? Ops.normalizeId(want) : want.toLowerCase();
    var nodes = document.querySelectorAll('button, [role="tab"], a');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      var blob = labelOf(nodes[i]);
      if (!Ops.matchOption && !/^(chat|agent)$/i.test(blob)) continue;
      var matched = Ops.matchOption
        ? Ops.matchOption(
            [
              { id: 'chat', label: 'Chat' },
              { id: 'agent', label: 'Agent' }
            ],
            want
          )
        : null;
      if (matched && new RegExp('^' + matched.label + '$', 'i').test(blob)) {
        Ops.clickEl(nodes[i]);
        clearCapCache();
        return;
      }
      if (/^chat$/i.test(blob) && wantId === 'chat') {
        Ops.clickEl(nodes[i]);
        clearCapCache();
        return;
      }
      if (/^agent$/i.test(blob) && wantId === 'agent') {
        Ops.clickEl(nodes[i]);
        clearCapCache();
        return;
      }
    }
    rpcErr('OPTION_NOT_FOUND', 'mode: ' + want);
  }

  async function applyWireFiles(files) {
    var list = Array.isArray(files) ? files : [];
    if (!list.length) return;
    var input = findFileInput();
    if (!input) {
      var more = findMoreButton();
      if (!more) rpcErr('ATTACH_UNSUPPORTED', 'attach control missing');
      Ops.clickEl(more);
      await Ops.sleep(350);
      var picked = null;
      if (Ops.pickMenuItem) {
        var menu = document.querySelector('[role="menu"]');
        if (menu) {
          picked = Ops.pickMenuItem(menu, /local files|локальн|cloud|облак|file/i);
          if (picked) await Ops.sleep(250);
        }
        Ops.closeMenu(document);
      }
      input = findFileInput();
    }
    if (!input) rpcErr('ATTACH_UNSUPPORTED', 'file input not found');
    var n = Ops.setFileInputFiles(input, list);
    var names = list
      .map(function (f) {
        return f && f.name;
      })
      .filter(Boolean);
    if (Ops.waitAttachChips) {
      await Ops.waitAttachChips(document, n, {
        timeoutMs: 120000,
        names: names,
        fileInput: input,
        allowSpinner: true,
        message: 'ATTACH_TIMEOUT'
      });
    } else {
      await Ops.sleep(800);
    }
    clearCapCache();
  }

  async function applyOptions(args) {
    args = args || {};
    if (args.model != null && String(args.model).trim()) await applyModelChoice(args.model);
    if (args.mode != null && String(args.mode).trim()) {
      var modeId = Ops.normalizeId ? Ops.normalizeId(args.mode) : String(args.mode).toLowerCase();
      if (modeId === 'chat' || modeId === 'agent') await applyModeChoice(args.mode);
      else await applyEffortChoice(args.mode);
    }
    if (args.toggles && args.toggles.length) {
      var t;
      for (t = 0; t < args.toggles.length; t++) {
        var slug = Ops.normalizeId ? Ops.normalizeId(args.toggles[t]) : String(args.toggles[t]);
        if (slug === 'effort' || slug === 'reasoning' || slug === 'thinking') await applyEffortChoice(args.toggles[t]);
        else rpcErr('OPTION_NOT_FOUND', 'toggle: ' + args.toggles[t]);
      }
    }
    if (args.files && args.files.length) await applyWireFiles(args.files);
    return {};
  }

  function sessionUser() {
    return { userName: '', userHandle: '', userEmail: '' };
  }

  function isGenerating() {
    var stop = findStopButton();
    if (stop && visible(stop) && !stop.disabled) return true;
    return false;
  }

  async function waitForIdle(opts) {
    opts = opts || {};
    await Ops.waitFor(
      function () {
        return isGenerating() ? null : true;
      },
      { timeoutMs: opts.timeoutMs || 180000, message: 'Z.ai idle timeout' }
    );
  }

  function liveScroller() {
    var turn = document.querySelector('.user-message, .chat-assistant');
    if (turn && CE.findOverflowScroller) return CE.findOverflowScroller(turn);
    return document.querySelector('main') || document.body;
  }

  function turnNodes(root) {
    root = root || liveScroller() || document;
    var nodes = root.querySelectorAll('.user-message, [class*="message-"]');
    var out = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest('.messageInputContainer') || el.id === 'chat-input') continue;
      if (el.classList && el.classList.contains('user-message')) {
        out.push(el);
        continue;
      }
      if (/message-[0-9a-f-]{8,}/i.test(String(el.className || '')) && el.querySelector('.chat-assistant')) {
        out.push(el);
      }
    }
    return out;
  }

  var turnKeySeq = 0;

  function turnKey(el, i) {
    if (!el) return 'n' + i;
    var stamped = el.getAttribute('data-ce-turn-id');
    if (stamped) return stamped;
    var cls = String(el.className || '');
    var m = cls.match(/message-([0-9a-f-]{8,})/i);
    if (m) return m[1];
    var id = el.getAttribute('data-message-id') || el.id || '';
    if (!id) {
      id =
        (el.classList && el.classList.contains('user-message') ? 'u:' : 'a:') +
        'ce-' +
        i +
        '-' +
        String(++turnKeySeq);
      try {
        el.setAttribute('data-ce-turn-id', id);
      } catch (e) {}
    }
    return id;
  }

  function captureTurn(turn, assistantTag) {
    try {
      var user = turn.classList && turn.classList.contains('user-message');
      if (user) {
        var ubody = turn.querySelector('.chat-user, .markdown-prose') || turn;
        var ut = (ubody.innerText || ubody.textContent || '').trim();
        if (!ut) return null;
        return { role: 'user', roleTag: 'user', text: ut, links: CE.collectLinks(ubody) };
      }
      var body = turn.querySelector('.chat-assistant, .markdown-prose') || turn;
      var thinkEl =
        turn.querySelector('[class*="think"], [class*="reasoning"], [class*="Thought"]') || null;
      var thinking = '';
      if (thinkEl && thinkEl !== body) {
        thinking = (thinkEl.innerText || thinkEl.textContent || '').replace(/\s+/g, ' ').trim();
      }
      var md = '';
      try {
        md = CE.htmlToMarkdown(body);
      } catch (e) {
        md = (body.innerText || body.textContent || '').trim();
      }
      md = String(md || '').trim();
      if (/^Thought Process\b/i.test(md)) {
        var split = md.replace(/^Thought Process\s*/i, '');
        if (!thinking) thinking = 'Thought Process';
        md = split.trim();
      }
      if (!md && !thinking) return null;
      var row = {
        role: 'assistant',
        roleTag: assistantTag || (CE.modelFenceTag ? CE.modelFenceTag(findModel(), 'zai') : 'zai'),
        text: md,
        links: CE.collectLinks(body)
      };
      if (thinking) row.thinkingChars = thinking.length;
      return row;
    } catch (err) {
      console.error('[chat-export]', err);
      return null;
    }
  }

  function toChat(row) {
    return {
      platform: 'zai',
      chatId: String(row.id || row.chatId || ''),
      title: row.title || '',
      url: chatUrl(row.id || row.chatId),
      updatedAt: Ops.toIso ? Ops.toIso(row.updated_at || row.updatedAt) : null,
      createdAt: Ops.toIso ? Ops.toIso(row.created_at || row.createdAt) : null
    };
  }

  function projectUrl(id) {
    return location.origin + '/project/' + encodeURIComponent(String(id));
  }

  function toProject(row) {
    if (!row || !row.id) return null;
    return {
      platform: 'zai',
      containerId: String(row.id),
      containerType: 'project',
      title: row.name || String(row.id),
      url: projectUrl(row.id),
      updatedAt: Ops.toIso ? Ops.toIso(row.updated_at || row.updatedAt) : null,
      chatCount: typeof row.chat_count === 'number' ? row.chat_count : undefined
    };
  }

  function toProjectChat(row, container) {
    var chat = toChat(row);
    chat.containerType = 'project';
    chat.containerId = container.containerId;
    if (container.title) chat.containerTitle = container.title;
    return chat;
  }

  async function apiProjects() {
    requireToken();
    var res = await apiFetch('/api/v1/projects');
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'projects ' + res.status);
    if (!res.ok) await failFromResponse(res, 'projects');
    var raw = await res.json();
    if (!Array.isArray(raw)) raw = (raw && (raw.data || raw.items)) || [];
    var items = [];
    var i;
    for (i = 0; i < raw.length; i++) {
      var p = toProject(raw[i]);
      if (p) items.push(p);
    }
    return items;
  }

  async function findProject(containerId) {
    var all = await apiProjects();
    var i;
    for (i = 0; i < all.length; i++) {
      if (all[i].containerId === containerId) return all[i];
    }
    var res = await apiFetch('/api/v1/projects/' + encodeURIComponent(containerId));
    if (res.status === 404) return null;
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'project ' + res.status);
    if (!res.ok) await failFromResponse(res, 'project');
    return toProject(await res.json());
  }

  async function fetchProjectRecord(containerId) {
    requireToken();
    var res = await apiFetch('/api/v1/projects/' + encodeURIComponent(containerId));
    if (res.status === 404) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'project ' + res.status);
    if (!res.ok) await failFromResponse(res, 'project');
    return await res.json();
  }

  function listFromDom(query) {
    var links = document.querySelectorAll('a[href*="/c/"]');
    var seen = {};
    var items = [];
    var i;
    for (i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      var m = href.match(/\/c\/([^/?#]+)/);
      if (!m || seen[m[1]]) continue;
      seen[m[1]] = 1;
      var title = (links[i].textContent || '').replace(/\s+/g, ' ').trim();
      var chat = {
        platform: 'zai',
        chatId: m[1],
        title: title,
        url: chatUrl(m[1]),
        updatedAt: null,
        createdAt: null
      };
      if (Ops.matchQuery && !Ops.matchQuery(chat.title, query)) continue;
      items.push(chat);
    }
    return items;
  }

  function orderedBranch(messagesMap, currentId) {
    var byId = messagesMap || {};
    var chain = [];
    var cur = currentId;
    var guard = 0;
    while (cur && byId[cur] && guard++ < 5000) {
      chain.push(byId[cur]);
      cur = byId[cur].parentId || byId[cur].parent_id || '';
    }
    chain.reverse();
    if (chain.length) return chain;
    var keys = Object.keys(byId);
    keys.sort(function (a, b) {
      return (Number(byId[a].timestamp) || 0) - (Number(byId[b].timestamp) || 0);
    });
    var out = [];
    var i;
    for (i = 0; i < keys.length; i++) out.push(byId[keys[i]]);
    return out;
  }

  function roleTagFor(model) {
    if (CE.modelFenceTag) return CE.modelFenceTag(model, 'zai');
    return 'zai';
  }

  function domAssistantText(messageId) {
    if (!messageId) return '';
    var root =
      document.querySelector('.message-' + messageId) ||
      document.querySelector('[class*="message-' + messageId + '"]');
    if (!root) return '';
    var body = root.querySelector('.chat-assistant, .markdown-prose') || root;
    var md = '';
    try {
      md = CE.htmlToMarkdown(body);
    } catch (e) {
      md = (body.innerText || body.textContent || '').trim();
    }
    return String(md || '').trim();
  }

  function domUserTextsInOrder() {
    var nodes = turnNodes();
    var out = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!(el.classList && el.classList.contains('user-message'))) continue;
      var body = el.querySelector('.chat-user, .markdown-prose') || el;
      var ut = (body.innerText || body.textContent || '').trim();
      if (ut) out.push(ut);
    }
    return out;
  }

  function countBranchRole(branch, role) {
    var n = 0;
    var i;
    for (i = 0; i < (branch || []).length; i++) {
      if (String((branch[i] && branch[i].role) || '').toLowerCase() === role) n++;
    }
    return n;
  }

  function countMappedRole(mapped, role) {
    var n = 0;
    var i;
    for (i = 0; i < (mapped || []).length; i++) {
      if ((mapped[i] && mapped[i].role) === role) n++;
    }
    return n;
  }

  function messageTextFromApi(m) {
    if (!m) return '';
    var reasoning = String(m.reasoning_content || '').trim();
    var parts = [];
    var blocks = m.content_blocks || m.contentBlocks;
    if (Array.isArray(blocks)) {
      var bi;
      for (bi = 0; bi < blocks.length; bi++) {
        var b = blocks[bi] || {};
        var typ = String(b.type || '').toLowerCase();
        var chunk = String(b.text || b.content || '').trim();
        if (!chunk) continue;
        if (typ === 'thinking' || typ === 'reasoning') {
          reasoning = (reasoning + '\n' + chunk).trim();
          continue;
        }
        parts.push(chunk);
      }
    }
    if (Array.isArray(m.content)) {
      var ci;
      for (ci = 0; ci < m.content.length; ci++) {
        var piece = m.content[ci];
        if (typeof piece === 'string' && piece.trim()) parts.push(piece.trim());
        else if (piece && piece.text) parts.push(String(piece.text).trim());
      }
    }
    var text = parts.join('\n\n').trim();
    if (!text) text = String(m.content || '').trim();
    if (reasoning) {
      text = (
        text ? '> **Thinking:**\n\n' + reasoning + '\n\n' + text : '> **Thinking:**\n\n' + reasoning
      ).trim();
    }
    return text;
  }

  function mapApiMessages(branch, fallbackModel) {
    var out = [];
    var userDom = null;
    var userDomIdx = 0;
    var i;
    for (i = 0; i < (branch || []).length; i++) {
      var m = branch[i];
      if (!m) continue;
      var role = String(m.role || '').toLowerCase();
      if (role !== 'user' && role !== 'assistant') continue;
      var model =
        (Array.isArray(m.models) && m.models[0]) ||
        m.model ||
        fallbackModel ||
        '';
      if (role === 'user') {
        var ut = messageTextFromApi(m);
        if (!ut) {
          if (!userDom) userDom = domUserTextsInOrder();
          if (userDomIdx < userDom.length) {
            ut = userDom[userDomIdx++];
          }
        }
        if (!ut) continue;
        out.push({ role: 'user', roleTag: 'user', text: ut, links: [] });
        continue;
      }
      var text = messageTextFromApi(m);
      if (!text) text = domAssistantText(m.id);
      if (!text) continue;
      var thinkingChars = 0;
      if (/^Thought Process\b/i.test(text)) {
        thinkingChars = 'Thought Process'.length;
        text = text.replace(/^Thought Process\s*/i, '').trim();
      }
      var item = {
        role: 'assistant',
        roleTag: roleTagFor(model),
        text: text,
        links: []
      };
      if (thinkingChars) item.thinkingChars = thinkingChars;
      out.push(item);
    }
    return out;
  }

  function messagesFromDom() {
    var nodes = turnNodes();
    var tag = roleTagFor(findModel());
    var out = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      var row = captureTurn(nodes[i], tag);
      if (row) out.push(row);
    }
    return out;
  }

  async function navigateToChat(chatId) {
    if (currentChatId() === chatId && visible(findComposerInput())) return;
    var path = '/c/' + chatId;
    if (Ops.softNavigate) Ops.softNavigate(path);
    else {
      try {
        history.pushState({}, '', path);
        window.dispatchEvent(new PopStateEvent('popstate'));
      } catch (e) {
        location.assign(chatUrl(chatId));
      }
    }
    var softOk = false;
    try {
      await Ops.waitFor(
        function () {
          return currentChatId() === chatId && visible(findComposerInput()) ? true : null;
        },
        { timeoutMs: 5000, message: 'Z.ai soft navigate timeout' }
      );
      softOk = true;
    } catch (e2) {}
    if (!softOk) {
      location.assign(chatUrl(chatId));
      await Ops.waitFor(
        function () {
          return currentChatId() === chatId && visible(findComposerInput()) ? true : null;
        },
        { timeoutMs: 30000, message: 'Z.ai navigate timeout' }
      );
    }
  }

  // Z.ai remembers last_mode (chat|agent|zcode); the ZCode/Agent workspace hides #chat-input.
  // Landing back on the Chat composer before fill keeps create() on the /c/{id} path.
  function findChatModeButton() {
    var nodes = document.querySelectorAll('button, [role="tab"], a');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      if (nodes[i].closest('[data-chat-export], .chat-export-bar, .chat-export-menu')) continue;
      if (/^(chat|chat mode|聊天)$/i.test(labelOf(nodes[i]))) return nodes[i];
    }
    return null;
  }

  async function newestChatIdFromList(prevId) {
    try {
      var res = await apiFetch('/api/v1/chats/?page=1');
      if (!res.ok) return '';
      var json = await res.json();
      var rows = (json && json.data) || json || [];
      if (!Array.isArray(rows)) rows = [];
      var i;
      for (i = 0; i < rows.length; i++) {
        var id = rows[i] && (rows[i].id || rows[i].chatId);
        if (id && String(id) !== String(prevId || '')) return String(id);
      }
    } catch (e) {}
    return '';
  }

  async function persistChatTitle(chatId, title, opts) {
    var name = String(title || '').trim();
    if (!name || !chatId) return;
    opts = opts || {};
    // Create-time title is best-effort when the harness has no token yet.
    if (!accessToken()) {
      if (opts.required) requireToken();
      return;
    }
    var res = await apiFetch('/api/v1/chats/' + encodeURIComponent(chatId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat: { title: name } })
    });
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'rename ' + res.status);
    if (!res.ok) await failFromResponse(res, 'rename');
  }

  async function ensureNewChat() {
    if (!currentChatId() && visible(findComposerInput())) return;
    var neu =
      document.querySelector('#new-chat-button') ||
      document.querySelector('button[aria-label="New Chat"]') ||
      document.querySelector('a[aria-label="New Chat"]') ||
      document.querySelector('button[aria-label*="New chat" i]');
    if (neu) {
      if (Ops.clickEl) Ops.clickEl(neu);
      else neu.click();
    } else if (Ops.softNavigate) {
      Ops.softNavigate('/');
    } else {
      try {
        history.pushState({}, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      } catch (e) {
        location.assign(location.origin + '/');
      }
    }
    try {
      await Ops.waitFor(
        function () {
          return !currentChatId() && visible(findComposerInput()) ? true : null;
        },
        { timeoutMs: 8000, message: 'Z.ai new chat soft timeout' }
      );
      return;
    } catch (e2) {}
    // last_mode=agent / ZCode workspace: switch to the Chat composer before giving up on soft nav.
    var chatMode = findChatModeButton();
    if (chatMode) {
      if (Ops.clickEl) Ops.clickEl(chatMode);
      else chatMode.click();
      try {
        await Ops.waitFor(
          function () {
            return !currentChatId() && visible(findComposerInput()) ? true : null;
          },
          { timeoutMs: 5000, message: 'Z.ai chat mode timeout' }
        );
        return;
      } catch (e3) {}
    }
    location.assign(location.origin + '/');
    await Ops.waitFor(
      function () {
        return !currentChatId() && visible(findComposerInput()) ? true : null;
      },
      { timeoutMs: 30000, message: 'Z.ai new chat timeout' }
    );
  }

  function turnCount() {
    return turnNodes().length;
  }

  function composerHoldsText(input, text) {
    if (!input) return false;
    var cur =
      input.value != null && input.value !== ''
        ? String(input.value)
        : String((input.innerText || input.textContent) || '');
    var want = String(text || '').replace(/\u00a0/g, ' ').trim();
    return cur.replace(/\u00a0/g, ' ').trim() === want;
  }

  function sendEnabled(send) {
    return !!(send && !send.disabled && send.getAttribute('aria-disabled') !== 'true');
  }

  async function submitComposer(text) {
    var input = findComposerInput();
    if (!input) rpcErr('HOST_ERROR', 'composer not found');
    await waitForIdle();
    if (Ops.fillEditable) Ops.fillEditable(input, text);
    else {
      input.focus();
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (Ops.sleep) await Ops.sleep(80);
    // A naive value set leaves the React composer unregistered and Send disabled forever;
    // verify the fill landed before any submit attempt instead of dying in the chatId wait.
    if (!composerHoldsText(input, text)) {
      rpcErr('HOST_ERROR', 'Z.ai composer fill failed (composer did not hold the text)');
    }
    var send = findSendButton();
    if (send) {
      if (!sendEnabled(send)) {
        try {
          await Ops.waitFor(
            function () {
              return sendEnabled(findSendButton()) ? true : null;
            },
            { timeoutMs: 5000, intervalMs: 100, message: 'Z.ai send disabled' }
          );
        } catch (e) {
          rpcErr('HOST_ERROR', 'Z.ai send disabled after fill (composer fill failed)');
        }
      }
      if (Ops.clickEl) Ops.clickEl(findSendButton() || send);
      else (findSendButton() || send).click();
      return;
    }
    if (Ops.dispatchEnter) Ops.dispatchEnter(input);
    else {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })
      );
    }
  }

  async function waitForReply(beforeTurns, opts) {
    opts = opts || {};
    await Ops.waitFor(
      function () {
        if (turnCount() > beforeTurns && !isGenerating()) return true;
        if (isGenerating()) return null;
        return turnCount() > beforeTurns ? true : null;
      },
      { timeoutMs: opts.timeoutMs || 180000, message: 'Z.ai reply timeout' }
    );
  }

  // Honor the operator wait bound (timeout_s / timeoutMs mirror server rpcTimeoutForArgs);
  // the product default stays the 120s ceiling.
  function waitTimeoutMs(args, fallback) {
    var raw = args && args.timeoutMs != null ? args.timeoutMs : args && args.timeout_s;
    var n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    if (n <= 1000) n = n * 1000;
    return Math.min(Math.max(n, 1000), fallback);
  }

  // Z.ai pushes /c/{id} asynchronously after POST /api/v1/chats/new resolves; tapping the
  // response gives create() a second chatId source so URL lag never decays into a 120s timeout.
  function tapNewChatFetch() {
    var state = { id: '' };
    if (typeof window.fetch !== 'function' || typeof window.Response !== 'function') {
      return { state: state, restore: function () {} };
    }
    var orig = window.fetch;
    window.fetch = function (input, init) {
      var p = orig.apply(this, arguments);
      try {
        var url = typeof input === 'string' ? input : (input && input.url) || '';
        var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (url.indexOf('/api/v1/chats/new') >= 0 && method === 'POST') {
          p.then(function (res) {
            try {
              var body = res.clone ? res.clone() : null;
              if (!body) return;
              body.json().then(function (j) {
                var got = j && (j.id || (j.chat && j.chat.id) || j.chatId);
                if (got && !state.id) state.id = String(got);
              }).catch(function () {});
            } catch (eTap) {}
          }).catch(function () {});
        }
      } catch (eWrap) {}
      return p;
    };
    return {
      state: state,
      restore: function () {
        try {
          window.fetch = orig;
        } catch (eRestore) {}
      }
    };
  }

  // On a chatId wait failure, surface the real gate (captcha widget / busy banner) instead of
  // an opaque HOST_ERROR. Captcha is never auto-solved — the error only classifies the wall.
  function throwGateAwareTimeout(err) {
    if (err && err.code && err.code !== 'HOST_ERROR') return err;
    var captcha = detectCaptcha();
    if (captcha) {
      rpcErr('CAPTCHA', 'Z.ai captcha challenge blocks chat creation', {
        captchaWidget: captcha,
        hint: 'Solve the captcha in the browser tab or hand off to a human. Captcha is never auto-solved.'
      });
    }
    if (Ops.detectBusyBanner) {
      var hit = Ops.detectBusyBanner(document);
      if (hit && Ops.throwBusy) {
        // Policy: a soft upgrade/free banner is not exhausted quota — never report it
        // as RATE_LIMIT while send may still work. Hard-limit text stays RATE_LIMIT.
        if (hit.code === 'RATE_LIMIT' && Ops.isSoftPaywallOnly && Ops.isSoftPaywallOnly(hit.text)) {
          rpcErr('HOST_ERROR', 'Z.ai upgrade banner is not exhausted quota (send may still work)', {
            banner: hit.text,
            softPaywall: true,
            note: 'Free/Upgrade marketing banner downgraded: Free badge is not RATE_LIMIT.'
          });
        }
        Ops.throwBusy(hit);
      }
    }
    return err;
  }

  async function loadChatPayload(chatId, opts) {
    opts = opts || {};
    var i;
    requireToken();
    var res = await apiFetch('/api/v1/chats/' + encodeURIComponent(chatId));
    if (res.status === 404) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
    if (!res.ok) await failFromResponse(res, 'get');
    var json = await res.json();
    var chat = (json && json.chat) || {};
    var history = chat.history || {};
    var messagesMap = history.messages || {};
    var currentId = history.currentId || history.current_id || '';
    var branch = orderedBranch(messagesMap, currentId);
    if (!branch.length && messagesMap && typeof messagesMap === 'object') {
      branch = orderedBranch(messagesMap, currentId || Object.keys(messagesMap).pop());
    }
    var model = (chat.models && chat.models[0]) || findModel() || '';
    var missingIds = [];
    for (i = 0; i < branch.length; i++) {
      if (!messageTextFromApi(branch[i]) && branch[i] && branch[i].id) missingIds.push(branch[i].id);
    }
    if (missingIds.length) {
      try {
        var batchRes = await apiFetch('/api/v1/chats/' + encodeURIComponent(chatId) + '/messages/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: missingIds })
        });
        if (batchRes.ok) {
          var batchJson = await batchRes.json();
          var hydrated = batchJson.messages || batchJson.data || [];
          if (!Array.isArray(hydrated) && hydrated && typeof hydrated === 'object') {
            hydrated = Object.keys(hydrated).map(function (k) {
              return hydrated[k];
            });
          }
          var byId = {};
          var hi;
          for (hi = 0; hi < hydrated.length; hi++) {
            if (hydrated[hi] && hydrated[hi].id) {
              byId[hydrated[hi].id] = hydrated[hi];
              if (messagesMap && !Array.isArray(messagesMap)) messagesMap[hydrated[hi].id] = hydrated[hi];
            }
          }
          for (i = 0; i < branch.length; i++) {
            if (branch[i].id && byId[branch[i].id]) branch[i] = Object.assign({}, branch[i], byId[branch[i].id]);
          }
        }
      } catch (eBatch) {}
    }
    var mapped = mapApiMessages(branch, model);
    var missingAssistant = false;
    var i;
    for (i = 0; i < branch.length; i++) {
      if (String(branch[i].role || '').toLowerCase() === 'assistant' && !String(branch[i].content || '').trim()) {
        if (!domAssistantText(branch[i].id)) missingAssistant = true;
      }
    }
    var branchUserN = countBranchRole(branch, 'user');
    var mappedUserN = countMappedRole(mapped, 'user');
    var mappedAssistantN = countMappedRole(mapped, 'assistant');
    var missingUser = branchUserN > mappedUserN || (mappedUserN === 0 && mappedAssistantN > 0);
    if ((missingAssistant || missingUser || !mapped.length) && opts.allowNavigate !== false) {
      if (currentChatId() !== chatId) await navigateToChat(chatId);
      await Ops.waitFor(
        function () {
          return turnNodes().length || document.querySelector('.chat-assistant, .user-message') ? true : null;
        },
        { timeoutMs: 15000, message: 'Z.ai messages timeout' }
      ).catch(function () {});
      mapped = mapApiMessages(branch, model);
      mappedUserN = countMappedRole(mapped, 'user');
      mappedAssistantN = countMappedRole(mapped, 'assistant');
      missingUser = branchUserN > mappedUserN || (mappedUserN === 0 && mappedAssistantN > 0);
      if (!mapped.length || missingUser) mapped = messagesFromDom();
    } else if (missingUser && currentChatId() === chatId) {
      var fromDom = messagesFromDom();
      if (fromDom.length > mapped.length) mapped = fromDom;
    }
    var user = sessionUser();
    return {
      platform: 'zai',
      url: chatId === currentChatId() ? location.href : chatUrl(chatId),
      title: (json && json.title) || findTitle(),
      chatId: chatId,
      model: model || findModel(),
      userName: user.userName || '',
      userHandle: user.userHandle || '',
      userEmail: user.userEmail || '',
      messages: mapped,
      meta: {
        flags: (json && json.meta && json.meta.flags) || [],
        type: json && json.type,
        enableThinking: !!chat.enable_thinking
      }
    };
  }

  function exportDataFromApi() {
    var chatId = currentChatId();
    if (!chatId) return Promise.resolve(null);
    return loadChatPayload(chatId, { allowNavigate: false }).catch(function () {
      var msgs = messagesFromDom();
      if (!msgs.length) return null;
      var user = sessionUser();
      return {
        platform: 'zai',
        url: location.href,
        title: findTitle(),
        chatId: chatId,
        model: findModel(),
        userName: user.userName || '',
        userHandle: user.userHandle || '',
        userEmail: user.userEmail || '',
        messages: msgs
      };
    });
  }

  function detectModeLabel() {
    var nodes = document.querySelectorAll('button, [role="tab"], a');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      var blob = labelOf(nodes[i]);
      if (/^agent$/i.test(blob)) return 'agent';
      if (/^chat$/i.test(blob)) return 'chat';
    }
    return '';
  }

  async function detectCapabilities() {
    var model = findModel();
    var modes = [
      { id: 'chat', label: 'Chat', kind: 'mode' },
      { id: 'agent', label: 'Agent', kind: 'mode' }
    ];
    var currentMode = detectModeLabel();
    var models = [];
    if (model) {
      models.push({
        id: Ops.normalizeId ? Ops.normalizeId(model) : model,
        label: model,
        kind: 'model'
      });
    }
    var toggles = [];
    if (findModelButton()) {
      toggles.push({ id: 'effort', label: 'Effort', kind: 'toggle' });
    }
    return {
      platform: 'zai',
      projectsSupported: true,
      models: models,
      modes: modes,
      toggles: toggles,
      tools: [],
      attach: attachMeta(),
      current: {
        model: model ? (Ops.normalizeId ? Ops.normalizeId(model) : model) : undefined,
        mode: currentMode || undefined,
        toggles: []
      },
      detectedAt: new Date().toISOString()
    };
  }

  function capabilitiesCacheKey() {
    return findModel() + '|' + detectModeLabel() + '|' + location.pathname;
  }

  CE.definePlatform({
    id: 'zai',
    modifier: 'zai',
    fenceTag: 'zai',
    exportData: exportDataFromApi,
    exportDomFallback: true,
    active: function () {
      if (/login|sign[_-]?in|sign[_-]?up|auth|register|forgot|password|reset/i.test(location.pathname)) return false;
      return visible(findComposerInput()) || !!currentChatId();
    },
    composer: findComposerToolbar,
    chatId: currentChatId,
    title: findTitle,
    model: findModel,
    user: sessionUser,
    scroller: liveScroller,
    turns: turnNodes,
    turnKey: turnKey,
    capture: captureTurn,
    ops: {
      list: async function (args) {
        try {
          requireToken();
          var limit = Ops.clampLimit ? Ops.clampLimit(args && args.limit) : 20;
          var page = 1;
          if (args && args.cursor != null && String(args.cursor) !== '') {
            page = Math.max(1, parseInt(String(args.cursor), 10) || 1);
          }
          var res = await apiFetch(
            '/api/v1/chats/?page=' +
              encodeURIComponent(String(page)) +
              '&type=all&channel=zai-web&project_id=none'
          );
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'list ' + res.status);
          if (!res.ok) await failFromResponse(res, 'list');
          var raw = await res.json();
          if (!Array.isArray(raw)) {
            raw = (raw && (raw.data || raw.chats || raw.items)) || [];
          }
          if (!Array.isArray(raw)) raw = [];
          var items = [];
          var i;
          for (i = 0; i < raw.length && items.length < limit; i++) {
            if (!raw[i] || !(raw[i].id || raw[i].chatId)) continue;
            var chat = toChat(raw[i]);
            if (Ops.matchQuery && !Ops.matchQuery(chat.title, args && args.query)) continue;
            items.push(chat);
          }
          var nextCursor = null;
          if (raw.length > 0 && (raw.length >= limit || items.length >= limit)) {
            nextCursor = String(page + 1);
          }
          return { items: items, nextCursor: nextCursor };
        } catch (err) {
          if (err && err.code && err.code !== 'HOST_ERROR') throw err;
          var domItems = listFromDom(args && args.query).slice(
            0,
            Ops.clampLimit ? Ops.clampLimit(args && args.limit) : 20
          );
          return { items: domItems, nextCursor: null };
        }
      },
      get: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) {
            chatId = currentChatId();
            if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          }
          return await loadChatPayload(chatId);
        } catch (err) {
          hostErr(err);
        }
      },
      capabilities: async function (args) {
        try {
          var refresh = !!(args && args.refresh);
          var key = capabilitiesCacheKey();
          if (!refresh && capsCache.data && capsCache.key === key) return capsCache.data;
          var data = await detectCapabilities();
          capsCache = { key: key, data: data };
          return data;
        } catch (err) {
          hostErr(err);
        }
      },
      hostState: function () {
        var input = findComposerInput();
        var generating = isGenerating();
        var captcha = detectCaptcha();
        var usage = detectUsage();
        return {
          generating: generating,
          thinking: generating,
          composerReady: visible(input) && (Ops.composerReady ? Ops.composerReady(input) : true),
          captchaWidget: captcha,
          usage: usage
        };
      },
      send: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          var text = String((args && args.text) || '').trim();
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          if (!text) rpcErr('BAD_REQUEST', 'text is required');
          await navigateToChat(chatId);
          await applyOptions(args);
          await waitForIdle();
          var before = turnCount();
          var input = findComposerInput();
          var beforeVal = input ? String(input.value || '') : '';
          await submitComposer(text);
          try {
            await Ops.waitFor(
              function () {
                if (isGenerating()) return true;
                if (turnCount() > before) return true;
                var el = findComposerInput();
                if (el && beforeVal && String(el.value || '') !== beforeVal && !String(el.value || '').trim()) {
                  return true;
                }
                return null;
              },
              { timeoutMs: waitTimeoutMs(args, 20000), message: 'Z.ai send accept timeout' }
            );
          } catch (acceptErr) {
            if (currentChatId() !== chatId) throw acceptErr;
            // Accept timeout with chatId intact: success only when no gate is on screen —
            // a visible captcha must surface (CAPTCHA), never be eaten as a silent success.
            throwGateAwareTimeout(acceptErr);
          }
          return {
            platform: 'zai',
            chatId: chatId,
            title: findTitle(),
            url: chatUrl(chatId),
            updatedAt: new Date().toISOString()
          };
        } catch (err) {
          hostErr(throwGateAwareTimeout(err));
        }
      },
      create: async function (args) {
        try {
          var text = String((args && args.text) || '').trim();
          if (!text) rpcErr('BAD_REQUEST', 'text is required');
          await ensureNewChat();
          await applyOptions(args);
          await waitForIdle();
          var tap = tapNewChatFetch();
          try {
            await submitComposer(text);
            var prevId = currentChatId();
            var chatId = await Ops.waitFor(
              function () {
                var id = currentChatId() || tap.state.id;
                return id || null;
              },
              { timeoutMs: waitTimeoutMs(args, 120000), message: 'Z.ai chatId timeout' }
            );
            if (!currentChatId()) {
              var fromList = await newestChatIdFromList(prevId);
              if (fromList) chatId = fromList;
            }
            var title = '';
            if (args && args.title != null && String(args.title).trim()) {
              title = Ops.testTitle ? Ops.testTitle(args.title) : String(args.title).trim();
              if (title) await persistChatTitle(chatId, title);
            }
            return {
              platform: 'zai',
              chatId: chatId,
              title: title || findTitle(),
              url: chatUrl(chatId),
              updatedAt: new Date().toISOString()
            };
          } finally {
            tap.restore();
          }
        } catch (err) {
          hostErr(throwGateAwareTimeout(err));
        }
      },
      rename: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          var title = String((args && args.title) || '').trim();
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          if (!title) rpcErr('BAD_REQUEST', 'title is required');
          await persistChatTitle(chatId, title, { required: true });
          return {
            platform: 'zai',
            chatId: chatId,
            title: title,
            url: chatUrl(chatId),
            updatedAt: new Date().toISOString()
          };
        } catch (err) {
          hostErr(err);
        }
      },
      containers: async function (args) {
        try {
          var limit = Ops.clampLimit ? Ops.clampLimit(args && args.limit) : 20;
          var items = (await apiProjects()).filter(function (c) {
            return Ops.matchQuery ? Ops.matchQuery(c.title, args && args.query) : true;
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
          var container = await findProject(containerId);
          if (!container) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          var limit = Ops.clampLimit ? Ops.clampLimit(args && args.limit) : 20;
          var page = 1;
          if (args && args.cursor != null && String(args.cursor) !== '') {
            page = Math.max(1, parseInt(String(args.cursor), 10) || 1);
          }
          var res = await apiFetch(
            '/api/v1/projects/' +
              encodeURIComponent(containerId) +
              '/chats?page=' +
              encodeURIComponent(String(page)) +
              '&type=all'
          );
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'project chats ' + res.status);
          if (res.status === 404) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          if (!res.ok) await failFromResponse(res, 'project chats');
          var raw = await res.json();
          if (!Array.isArray(raw)) raw = (raw && (raw.data || raw.chats || raw.items)) || [];
          var items = [];
          var i;
          for (i = 0; i < raw.length && items.length < limit; i++) {
            if (!raw[i]) continue;
            var chat = toProjectChat(raw[i], container);
            if (Ops.matchQuery && !Ops.matchQuery(chat.title, args && args.query)) continue;
            items.push(chat);
          }
          var nextCursor = raw.length >= limit ? String(page + 1) : null;
          return { items: items, nextCursor: nextCursor };
        } catch (err) {
          hostErr(err);
        }
      },
      containerCreate: async function (args) {
        try {
          requireToken();
          var name = String((args && args.name) || '').trim();
          if (!name) rpcErr('BAD_REQUEST', 'name required');
          var instructions = String((args && args.instructions) || '').trim();
          var res = await apiFetch('/api/v1/projects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, instructions: instructions })
          });
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'project create ' + res.status);
          if (!res.ok) await failFromResponse(res, 'project create');
          var data = await res.json();
          var created = toProject(data);
          if (!created) rpcErr('HOST_ERROR', 'project id missing after create');
          return created;
        } catch (err) {
          hostErr(err);
        }
      },
      containerUpdate: async function (args) {
        try {
          requireToken();
          var containerId = args && args.containerId ? String(args.containerId) : '';
          if (!containerId) rpcErr('BAD_REQUEST', 'containerId required');
          var hasName = args && args.name != null && String(args.name).trim() !== '';
          var hasInstructions = args && args.instructions != null;
          if (!hasName && !hasInstructions) rpcErr('BAD_REQUEST', 'name or instructions required');
          var cur = await fetchProjectRecord(containerId);
          var body = {
            name: hasName ? String(args.name).trim() : cur.name || containerId,
            description: cur.description != null ? cur.description : '',
            instructions: hasInstructions ? String(args.instructions) : cur.instructions || ''
          };
          var res = await apiFetch('/api/v1/projects/' + encodeURIComponent(containerId), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          if (res.status === 404) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'project update ' + res.status);
          if (!res.ok) await failFromResponse(res, 'project update');
          var data = await res.json();
          return toProject(data) || {
            platform: 'zai',
            containerId: containerId,
            containerType: 'project',
            title: body.name,
            url: projectUrl(containerId),
            updatedAt: new Date().toISOString()
          };
        } catch (err) {
          hostErr(err);
        }
      },
      containerDelete: async function (args) {
        try {
          requireToken();
          var containerId = args && args.containerId ? String(args.containerId) : '';
          if (!containerId) rpcErr('BAD_REQUEST', 'containerId required');
          var container = await findProject(containerId);
          if (!container) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          if (args && args.name && String(args.name).trim() !== container.title) {
            rpcErr('BAD_REQUEST', 'name does not match project title');
          }
          var res = await apiFetch('/api/v1/projects/' + encodeURIComponent(containerId), { method: 'DELETE' });
          if (res.status === 404) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'project delete ' + res.status);
          if (!(res.status >= 200 && res.status < 300)) await failFromResponse(res, 'project delete');
          return { deleted: true, containerId: containerId };
        } catch (err) {
          hostErr(err);
        }
      },
      containerMoveChat: async function (args) {
        try {
          requireToken();
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          var containerId =
            args && args.containerId != null && String(args.containerId) !== ''
              ? String(args.containerId)
              : null;
          if (containerId) {
            var container = await findProject(containerId);
            if (!container) rpcErr('NOT_FOUND', 'project not found: ' + containerId);
          }
          var res = await apiFetch('/api/v1/chats/' + encodeURIComponent(chatId) + '/project', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project_id: containerId })
          });
          if (res.status === 404) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'move chat ' + res.status);
          if (!res.ok) await failFromResponse(res, 'move chat');
          var chat = toChat((await res.json()) || { id: chatId });
          if (containerId) {
            chat.containerType = 'project';
            chat.containerId = containerId;
          }
          return chat;
        } catch (err) {
          hostErr(err);
        }
      },
      delete: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          requireToken();
          var res = await apiFetch('/api/v1/chats/' + encodeURIComponent(chatId), { method: 'DELETE' });
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'delete ' + res.status);
          if (res.status === 404) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
          if (!(res.status >= 200 && res.status < 300)) await failFromResponse(res, 'delete');
          return { deleted: true, chatId: chatId };
        } catch (err) {
          hostErr(err);
        }
      }
    }
  });
})();
