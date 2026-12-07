(function () {
  'use strict';

  var CE = window.ChatExport;
  if (!CE || !CE.definePlatform) return;

  var Ops = CE.Ops || {};
  var capsCache = { key: '', data: null };
  var API_VERSION = '0.3.40';

  function rpcErr(code, message) {
    throw new CE.RpcError(code, message);
  }

  function hostErr(err) {
    if (err && err.code && CE.RpcError && err instanceof CE.RpcError) throw err;
    rpcErr('HOST_ERROR', (err && err.message) || String(err || 'host error'));
  }

  function currentChatId() {
    var m = location.pathname.match(/\/c\/([0-9a-fA-F-]{8,})/);
    if (!m || m[1] === 'new-chat') return '';
    return m[1];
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
      var raw = localStorage.getItem('qwen_access_token_state');
      if (raw) {
        var st = JSON.parse(raw);
        if (st && st.token) return String(st.token);
      }
    } catch (e) {}
    var t = localStorage.getItem('token');
    return t ? String(t) : '';
  }

  function apiHeaders(extra) {
    var h = {
      Accept: 'application/json, text/plain, */*',
      source: 'web',
      version: API_VERSION
    };
    var tok = accessToken();
    if (tok) h.Authorization = 'Bearer ' + tok;
    return Object.assign(h, extra || {});
  }

  async function apiFetch(path, opts) {
    opts = opts || {};
    var headers = apiHeaders(opts.headers || {});
    if (opts.skipBearer) delete headers.Authorization;
    return fetch(path, {
      method: opts.method || 'GET',
      credentials: 'include',
      headers: headers,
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

  async function parseJson(res) {
    var json = await res.json();
    if (json && json.success === false) {
      var code = (json.data && json.data.code) || 'HOST_ERROR';
      var details = (json.data && json.data.details) || json.message || '';
      var blob = (String(code) + ' ' + String(details)).toLowerCase();
      if (/unauthorized|token has expired/.test(blob)) rpcErr('UNAUTHORIZED', details || code);
      if (/not.?found/i.test(String(code)) || /not.?found/i.test(details)) rpcErr('NOT_FOUND', details || code);
      rpcErr('HOST_ERROR', code + ': ' + details);
    }
    return (json && json.data) != null ? json.data : json;
  }

  async function apiFetchAuth(path, opts) {
    var res = await apiFetch(path, opts);
    if ((res.status === 401 || res.status === 403) && accessToken()) {
      res = await apiFetch(path, Object.assign({}, opts || {}, { skipBearer: true }));
    }
    return res;
  }

  function toChat(row) {
    return {
      platform: 'qwen',
      chatId: String(row.id || row.chatId || ''),
      title: row.title || '',
      url: chatUrl(row.id || row.chatId),
      updatedAt: Ops.toIso ? Ops.toIso(row.updated_at || row.updatedAt) : row.updated_at || null,
      createdAt: Ops.toIso ? Ops.toIso(row.created_at || row.createdAt) : row.created_at || null
    };
  }

  function listFromDom(query) {
    var links = document.querySelectorAll('a.chat-item-drag-link, a[href*="/c/"]');
    var seen = {};
    var items = [];
    var i;
    for (i = 0; i < links.length; i++) {
      var el = links[i];
      var href = el.getAttribute('href') || '';
      var id = '';
      var m = href.match(/\/c\/([0-9a-fA-F-]{8,})/);
      if (m) id = m[1];
      if (!id) continue;
      if (id === 'new-chat' || seen[id]) continue;
      seen[id] = 1;
      var title = (el.textContent || '').replace(/\s+/g, ' ').trim();
      var chat = {
        platform: 'qwen',
        chatId: id,
        title: title,
        url: chatUrl(id),
        updatedAt: null,
        createdAt: null
      };
      if (Ops.matchQuery && !Ops.matchQuery(chat.title, query)) continue;
      items.push(chat);
    }
    return items;
  }

  function roleTagFor(role, model) {
    if (role === 'user') return 'user';
    if (CE.modelFenceTag) return CE.modelFenceTag(model, 'qwen');
    return 'qwen';
  }

  function qwenGeneratedImageUrls(m) {
    var urls = [];
    var seen = {};
    var cl = m && m.content_list;
    if (!Array.isArray(cl)) return urls;
    var i;
    var j;
    for (i = 0; i < cl.length; i++) {
      var row = cl[i];
      if (!row) continue;
      var phase = String(row.phase || '').toLowerCase();
      if (phase !== 'image_gen') continue;
      var infos =
        (row.extra && row.extra.tool_result && row.extra.tool_result.resource_infos) || [];
      for (j = 0; j < infos.length; j++) {
        var img = infos[j] && infos[j].image;
        if (img && !seen[img]) {
          seen[img] = 1;
          urls.push(String(img));
        }
      }
      var contentUrl = String(row.content || '').trim();
      if (/^https?:\/\//i.test(contentUrl) && !seen[contentUrl]) {
        seen[contentUrl] = 1;
        urls.push(contentUrl);
      }
    }
    return urls;
  }

  async function fetchQwenImageBytes(url) {
    if (!url) return null;
    try {
      var res = await fetch(url, { credentials: 'omit' });
      if (!res.ok) res = await fetch(url, { credentials: 'include' });
      if (!res.ok) return null;
      return {
        data: await res.arrayBuffer(),
        mime: res.headers.get('content-type') || 'image/png'
      };
    } catch (e) {
      return null;
    }
  }

  async function collectQwenGeneratedFiles(messages) {
    var files = [];
    var warnings = [];
    var byUrl = {};
    var attachments = [];
    var seen = {};
    var i;
    var u;
    for (i = 0; i < (messages || []).length; i++) {
      var urls = qwenGeneratedImageUrls(messages[i]);
      for (u = 0; u < urls.length; u++) {
        var url = urls[u];
        if (seen[url]) continue;
        seen[url] = 1;
        var name = 'qwen-image-' + (files.length + 1) + '.png';
        try {
          var pathPart = new URL(url).pathname.split('/').pop() || name;
          if (/\.(png|jpe?g|webp|gif)$/i.test(pathPart.split('?')[0])) name = pathPart.split('?')[0];
        } catch (e) {
          void e;
        }
        var rel = 'attachments/' + name;
        var bin = await fetchQwenImageBytes(url);
        if (bin) {
          files.push({ filename: rel, data: bin.data, mime: bin.mime });
          byUrl[url] = rel;
          attachments.push({
            id: url,
            name: name,
            mime: bin.mime,
            kind: 'generated',
            status: 'bytes',
            relPath: rel
          });
        } else {
          warnings.push('file-bytes-unavailable:' + name);
          attachments.push({
            id: url,
            name: name,
            mime: 'image/png',
            kind: 'generated',
            status: 'name-only',
            relPath: null
          });
        }
      }
    }
    return { files: files, warnings: warnings, byUrl: byUrl, attachments: attachments };
  }

  function assistantTextFromMsg(m, sidecarByUrl) {
    var thinking = String(m.reasoning_content || '').trim();
    var parts = [];
    var cl = m.content_list;
    if (Array.isArray(cl)) {
      var i;
      for (i = 0; i < cl.length; i++) {
        var row = cl[i];
        if (!row) continue;
        var phase = String(row.phase || '').toLowerCase();
        var chunk = String(row.content || '').trim();
        if (phase === 'thinking' || phase === 'reasoning') {
          if (chunk) thinking = (thinking + '\n' + chunk).trim();
          continue;
        }
        if (phase === 'image_gen') {
          var urls = qwenGeneratedImageUrls({ content_list: [row] });
          var ui;
          for (ui = 0; ui < urls.length; ui++) {
            var rel = sidecarByUrl && sidecarByUrl[urls[ui]];
            parts.push(rel ? '[File: image](' + rel + ')' : '[File](' + urls[ui] + ')');
          }
          continue;
        }
        if (!chunk) continue;
        parts.push(chunk);
      }
    }
    var text = parts.join('\n\n').trim();
    if (!text) text = serializeContent(m.content);
    if (thinking) {
      text = ('> **Thinking:**\n\n' + thinking + (text ? '\n\n' + text : '')).trim();
    }
    return { text: text, thinkingChars: thinking.length };
  }

  function serializeContent(content) {
    if (typeof content === 'string') return content.trim();
    if (!Array.isArray(content)) return String(content || '').trim();
    var out = [];
    var i;
    for (i = 0; i < content.length; i++) {
      var piece = content[i];
      if (!piece) continue;
      if (typeof piece === 'string') {
        if (piece.trim()) out.push(piece.trim());
        continue;
      }
      var kind = String(piece.type || piece.content_type || '').toLowerCase();
      if (kind === 'text' || piece.text) {
        var t = String(piece.text || '').trim();
        if (t) out.push(t);
        continue;
      }
      if (kind === 'image' || piece.image) {
        out.push('[image]');
        continue;
      }
      var url = piece.url || piece.file_url || (piece.file && piece.file.url) || '';
      var name = piece.name || piece.file_name || 'file';
      if (url) out.push('[' + name + '](' + url + ')');
      else if (name) out.push('[File: ' + name + ']');
    }
    return out.join('\n\n').trim();
  }

  function orderedBranchFromMap(messagesMap, leafId) {
    var byId = messagesMap || {};
    var chain = [];
    var cur = leafId;
    var guard = 0;
    while (cur && byId[cur] && guard++ < 5000) {
      chain.push(byId[cur]);
      cur = byId[cur].parent_id || byId[cur].parentId || '';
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

  function allMessagesFromMap(messagesMap) {
    return orderedBranchFromMap(messagesMap, '');
  }

  function mapApiMessages(messages, fallbackModel, sidecarByUrl) {
    var out = [];
    var i;
    for (i = 0; i < (messages || []).length; i++) {
      var m = messages[i];
      if (!m) continue;
      var role = String(m.role || '').toLowerCase();
      if (role !== 'user' && role !== 'assistant') continue;
      var model = m.modelName || m.model || fallbackModel || '';
      if (role === 'user') {
        var ut = serializeContent(m.content);
        if (!ut) continue;
        out.push({
          role: 'user',
          roleTag: 'user',
          text: ut,
          links: []
        });
        continue;
      }
      var parsed = assistantTextFromMsg(m, sidecarByUrl);
      if (!parsed.text && !parsed.thinkingChars) continue;
      var item = {
        role: 'assistant',
        roleTag: roleTagFor('assistant', model),
        text: parsed.text,
        links: []
      };
      if (parsed.thinkingChars) item.thinkingChars = parsed.thinkingChars;
      out.push(item);
    }
    return out;
  }

  function findTitle() {
    var active = document.querySelector('a.chat-item-drag-active, a.chat-item-drag-link.chat-item-drag-active');
    if (active) {
      var t = (active.textContent || '').replace(/\s+/g, ' ').trim();
      if (t) return t;
    }
    return 'chat';
  }

  function findModel() {
    var btn = findModelButton();
    if (!btn) return '';
    var aria = (btn.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    var labeled = aria.match(/^(?:Model|Модель|Select Model)\s*[:：]?\s*(.+)$/i);
    if (labeled && labeled[1]) return labeled[1].trim();
    var t = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    return t && t.length < 64 ? t : '';
  }

  function findModelButton() {
    return (
      document.querySelector('button[aria-label="Select Model"]') ||
      document.querySelector('button[aria-label*="Model" i]') ||
      document.querySelector('button[aria-label*="Модел" i]')
    );
  }

  function findThinkingSelector() {
    return document.querySelector('.qwen-thinking-selector');
  }

  function findFileInput() {
    var shell = document.querySelector('#message-input-container, .message-input-container');
    if (shell) {
      var inp = shell.querySelector('input[type="file"]');
      if (inp) return inp;
    }
    return document.querySelector('input[type="file"]');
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

  function clearCapCache() {
    capsCache = { key: '', data: null };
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
      menu = await Ops.openMenu(btn, { timeoutMs: 6000, retries: 1, message: 'Qwen model menu did not open' });
    } catch (e) {
      rpcErr('OPTION_NOT_FOUND', 'model menu did not open: ' + want);
    }
    var picked = Ops.pickMenuItem(menu, function (it) {
      return (
        modelIdsMatch(it.label, want) ||
        String(it.label || '')
          .toLowerCase()
          .indexOf(want.toLowerCase()) >= 0
      );
    });
    Ops.closeMenu(document);
    if (!picked) rpcErr('OPTION_NOT_FOUND', 'model: ' + want);
    if (picked.disabled || picked.locked) rpcErr('OPTION_LOCKED', 'model: ' + want);
    clearCapCache();
    return picked.label || want;
  }

  async function applyThinkingChoice(wanted) {
    var want = String(wanted || '').trim();
    if (!want) return;
    var chip = findThinkingSelector();
    if (!chip) rpcErr('OPTION_NOT_FOUND', 'thinking: ' + want);
    var cur = (chip.textContent || '').replace(/\s+/g, ' ').trim();
    var wantId = Ops.normalizeId ? Ops.normalizeId(want) : want.toLowerCase();
    var curId = Ops.normalizeId ? Ops.normalizeId(cur) : cur.toLowerCase();
    if (curId === wantId || (curId && wantId && (curId.indexOf(wantId) >= 0 || wantId.indexOf(curId) >= 0))) return;
    if (!Ops.openMenu) rpcErr('OPTION_NOT_FOUND', 'thinking menu helpers unavailable');
    var menu = await Ops.openMenu(chip, { timeoutMs: 6000, retries: 1, message: 'Qwen thinking menu did not open' }).catch(
      function () {
        return null;
      }
    );
    if (!menu) rpcErr('OPTION_NOT_FOUND', 'thinking menu did not open: ' + want);
    var picked = Ops.pickMenuItem(menu, function (it) {
      var lid = Ops.normalizeId ? Ops.normalizeId(it.label) : String(it.label || '').toLowerCase();
      return lid === wantId || lid.indexOf(wantId) >= 0 || wantId.indexOf(lid) >= 0;
    });
    Ops.closeMenu(document);
    if (!picked) rpcErr('OPTION_NOT_FOUND', 'thinking: ' + want);
    clearCapCache();
  }

  function findModeMenuButton() {
    var nodes = document.querySelectorAll('button, [role="button"]');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      var blob = labelOf(nodes[i]);
      if (/выбрать режим|choose mode|select mode|add files and more/i.test(blob)) return nodes[i];
    }
    return null;
  }

  async function ensureAttachMode() {
    var modeBtn = findModeMenuButton();
    if (!modeBtn || !Ops.openMenu || !Ops.pickMenuItem) return;
    var menu;
    try {
      menu = await Ops.openMenu(modeBtn, { timeoutMs: 5000, retries: 1, message: 'Qwen mode menu' });
    } catch (e) {
      return;
    }
    if (!menu) return;
    var picked = Ops.pickMenuItem(menu, function (it) {
      return /загрузить вложен|upload|attach|файл|file|image|видео|audio/i.test(String(it.label || ''));
    });
    if (Ops.closeMenu) Ops.closeMenu(document);
    if (picked) await Ops.sleep(250);
  }

  async function applyWireFiles(files) {
    var list = Array.isArray(files) ? files : [];
    if (!list.length) return;
    await ensureAttachMode();
    var input = findFileInput() || document.querySelector('input#filesUpload');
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
    if (args.mode != null && String(args.mode).trim()) await applyThinkingChoice(args.mode);
    if (args.toggles && args.toggles.length) {
      var i;
      for (i = 0; i < args.toggles.length; i++) {
        var slug = Ops.normalizeId ? Ops.normalizeId(args.toggles[i]) : String(args.toggles[i]);
        if (slug === 'thinking' || slug === 'thinking_mode' || slug === 'think') await applyThinkingChoice(args.toggles[i]);
        else rpcErr('OPTION_NOT_FOUND', 'toggle: ' + args.toggles[i]);
      }
    }
    if (args.files && args.files.length) await applyWireFiles(args.files);
    return {};
  }

  function sessionUser() {
    var btn = document.querySelector('.user-menu-btn, button[aria-label*="User profile" i]');
    var name = btn ? (btn.textContent || btn.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim() : '';
    return { userName: name, userHandle: '', userEmail: '' };
  }

  function findComposerInput() {
    return document.querySelector('textarea.message-input-textarea') || document.querySelector('textarea');
  }

  function findSendButton() {
    return (
      document.querySelector('button.send-button:not(.disabled)') ||
      document.querySelector('button.send-button') ||
      document.querySelector('button[aria-label="Отправить"]') ||
      document.querySelector('button[aria-label="Send" i]')
    );
  }

  function sendReady(btn) {
    return !!(btn && visible(btn) && !btn.disabled && !(btn.classList && btn.classList.contains('disabled')));
  }

  function findStopButton() {
    return (
      document.querySelector('button[aria-label="Стоп"]') ||
      document.querySelector('button[aria-label="Stop" i]')
    );
  }

  function isGenerating() {
    var stop = findStopButton();
    if (stop && visible(stop) && !stop.disabled) return true;
    var send = findSendButton();
    if (send && send.classList && send.classList.contains('loading')) return true;
    return false;
  }

  async function waitForIdle(opts) {
    opts = opts || {};
    await Ops.waitFor(
      function () {
        return isGenerating() ? null : true;
      },
      { timeoutMs: opts.timeoutMs || 180000, message: 'Qwen idle timeout' }
    );
  }

  function firstTextChild(slot) {
    var kids = slot.children;
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].hasAttribute('data-ce-host')) continue;
      if ((kids[i].textContent || '').trim()) return kids[i];
    }
    return null;
  }

  // Native classes are not copied: the bar sits before these nodes, so a copied
  // .qwen-thinking-selector / .record-btn would win document.querySelector lookups.
  function findComposerToolbar() {
    var slot = document.querySelector('.message-input-right-button') || document.querySelector('#message-input-container');
    if (!slot) return null;
    var thinking = slot.querySelector('.qwen-thinking-selector');
    // The chip renders after first mount; the core keeps an existing bar, so re-seat it.
    var host = slot.querySelector(':scope > [data-ce-host="qwen"]');
    if (host && thinking && thinking.parentElement === slot && host.nextElementSibling !== thinking) {
      slot.insertBefore(host, thinking);
    }
    return {
      el: slot,
      beforeChild: thinking || firstTextChild(slot),
      insertAfter: null,
      nativeFrom: null,
      nativeIconFrom: null
    };
  }

  function liveScroller() {
    var turn = document.querySelector('.qwen-chat-message-user, .qwen-chat-message-assistant');
    if (turn && CE.findOverflowScroller) return CE.findOverflowScroller(turn);
    return document.querySelector('main') || document.body;
  }

  function turnNodes(root) {
    root = root || liveScroller() || document;
    return Array.prototype.slice.call(
      root.querySelectorAll('.qwen-chat-message-user, .qwen-chat-message-assistant')
    );
  }

  var turnKeySeq = 0;

  function turnKey(el, i) {
    if (!el) return 'n' + i;
    var stamped = el.getAttribute('data-ce-turn-id');
    if (stamped) return stamped;
    var cls = el.className || '';
    var id = el.getAttribute('data-message-id') || el.id || '';
    if (!id) {
      id = (cls.indexOf('user') >= 0 ? 'u:' : 'a:') + 'ce-' + i + '-' + String(++turnKeySeq);
      try {
        el.setAttribute('data-ce-turn-id', id);
      } catch (e) {}
    }
    return id;
  }

  function captureTurn(turn, assistantTag) {
    var user = turn.classList && turn.classList.contains('qwen-chat-message-user');
    var body =
      turn.querySelector('.qwen-markdown') ||
      turn.querySelector('[class*="markdown"]') ||
      turn;
    var text = '';
    try {
      text = user ? (body.innerText || body.textContent || '').trim() : CE.htmlToMarkdown(body);
    } catch (e) {
      text = (body.innerText || body.textContent || '').trim();
    }
    if (!text) return null;
    return {
      role: user ? 'user' : 'assistant',
      roleTag: user ? 'user' : assistantTag,
      text: text,
      links: CE.collectLinks(body)
    };
  }

  async function navigateToChat(chatId) {
    if (currentChatId() === chatId) return;
    if (Ops.softNavigate) Ops.softNavigate('/c/' + chatId);
    else location.assign('/c/' + chatId);
    await Ops.waitFor(
      function () {
        return currentChatId() === chatId && visible(findComposerInput());
      },
      { timeoutMs: 25000, message: 'Qwen navigate timeout' }
    );
  }

  async function ensureNewChat() {
    if (!currentChatId() && visible(findComposerInput())) return;
    if (Ops.softNavigate) Ops.softNavigate('/');
    else location.assign('/');
    await Ops.waitFor(
      function () {
        return !currentChatId() && visible(findComposerInput());
      },
      { timeoutMs: 20000, message: 'Qwen new chat timeout' }
    );
  }

  function turnCount() {
    return turnNodes().length;
  }

  async function submitComposer(text) {
    var input = findComposerInput();
    if (!input) rpcErr('HOST_ERROR', 'composer not found');
    await waitForIdle();
    if (Ops.setNativeValue) Ops.setNativeValue(input, text);
    else if (Ops.fillTextarea) await Ops.fillTextarea(input, text);
    else {
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await Ops.sleep(80);
    var send = await Ops.waitFor(
      function () {
        var btn = findSendButton();
        return sendReady(btn) ? btn : null;
      },
      { timeoutMs: 3000, message: 'Qwen send disabled' }
    ).catch(function () {
      return findSendButton();
    });
    if (sendReady(send)) Ops.clickEl(send);
    else if (Ops.dispatchEnter) Ops.dispatchEnter(input);
    else rpcErr('HOST_ERROR', 'send control not found');
  }

  async function waitForReply(beforeTurns, opts) {
    opts = opts || {};
    await Ops.waitFor(
      function () {
        if (turnCount() > beforeTurns && !isGenerating()) return true;
        if (isGenerating()) return null;
        return turnCount() > beforeTurns ? true : null;
      },
      { timeoutMs: opts.timeoutMs || 180000, message: 'Qwen reply timeout' }
    );
  }

  function mergeMessagesById(existing, incoming) {
    var seen = {};
    var out = [];
    var i;
    for (i = 0; i < existing.length; i++) {
      var row = existing[i];
      var key = row.id || row.turn_id || 'e' + i;
      if (seen[key]) continue;
      seen[key] = 1;
      out.push(row);
    }
    for (i = 0; i < incoming.length; i++) {
      var msg = incoming[i];
      var id = (msg && (msg.id || msg.message_id || msg.turn_id)) || 'n' + i;
      if (seen[id]) continue;
      seen[id] = 1;
      out.push(msg);
    }
    out.sort(function (a, b) {
      return (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0);
    });
    return out;
  }

  function orderedBranchMessages(messages, leafId) {
    var byId = {};
    var i;
    for (i = 0; i < (messages || []).length; i++) {
      var m = messages[i];
      if (!m) continue;
      var id = m.id || m.message_id || m.turn_id;
      if (id) byId[id] = m;
    }
    if (leafId && byId[leafId]) {
      var chain = [];
      var cur = leafId;
      var guard = 0;
      while (cur && byId[cur] && guard++ < 5000) {
        chain.push(byId[cur]);
        cur = byId[cur].parentId || byId[cur].parent_id || '';
      }
      chain.reverse();
      return chain;
    }
    var sorted = (messages || []).slice();
    sorted.sort(function (a, b) {
      return (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0);
    });
    return sorted;
  }

  async function persistChatTitle(chatId, title) {
    var name = String(title || '').trim();
    if (!name || !chatId) return;
    var res = await apiFetchAuth('/api/v2/chats/' + encodeURIComponent(chatId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: name })
    });
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'rename ' + res.status);
    if (!res.ok) await failFromResponse(res, 'rename');
  }

  function messagesFromDom() {
    var nodes = turnNodes();
    var tag = roleTagFor('assistant', findModel());
    var out = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      var row = captureTurn(nodes[i], tag);
      if (row) out.push(row);
    }
    return out;
  }

  async function loadChatFromApi(chatId, branchMode) {
    var lim = 80;
    var title = '';
    var model = '';
    var merged = [];
    var lastId = '';
    var page = 0;
    var lastData = null;
    while (page < 50) {
      page += 1;
      var path =
        '/api/v2/chats/' +
        encodeURIComponent(chatId) +
        '?direction=up&limit=' +
        encodeURIComponent(String(lim));
      if (lastId) path += '&last_id=' + encodeURIComponent(lastId);
      var res = await apiFetchAuth(path);
      if (res.status === 404) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
      if (!res.ok) await failFromResponse(res, 'get');
      var data = await parseJson(res);
      lastData = data;
      if (!title && data && data.title) title = data.title;
      var chat = (data && data.chat) || {};
      var batch = chat.messages || (data && data.messages) || [];
      merged = mergeMessagesById(merged, batch);
      if (!model) {
        model =
          (chat.models && chat.models[0]) ||
          (data.models && data.models[0]) ||
          (merged.length && merged[merged.length - 1] && merged[merged.length - 1].model) ||
          '';
      }
      var pag = chat.history && chat.history.pagination;
      if (!pag || !pag.has_more_older) break;
      if (!pag.oldest_id || pag.oldest_id === lastId) break;
      lastId = pag.oldest_id;
    }
    var branch = branchMode === 'all' ? 'all' : 'active';
    var data = lastData || {};
    var chat = (data && data.chat) || {};
    var hist = chat.history || {};
    var map = hist.messages;
    var rows = merged;
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      var currentId = hist.currentId || hist.current_id || hist.current_leaf_id || chat.currentId || '';
      rows = branch === 'all' ? allMessagesFromMap(map) : orderedBranchFromMap(map, currentId);
    } else {
      var leaf =
        hist.current_leaf_id ||
        hist.currentId ||
        (merged.length && merged[merged.length - 1] && (merged[merged.length - 1].id || merged[merged.length - 1].message_id));
      rows = branch === 'all' ? merged : orderedBranchMessages(merged, leaf);
    }
    var user = sessionUser();
    return collectQwenGeneratedFiles(rows).then(function (side) {
      var out = {
        platform: 'qwen',
        url: chatUrl(chatId),
        title: title || '',
        chatId: chatId,
        model: model || findModel(),
        userName: user.userName || '',
        userHandle: user.userHandle || '',
        userEmail: user.userEmail || '',
        branch: branch,
        messages: mapApiMessages(rows, model, side.byUrl || {}),
        source: 'api'
      };
      if (side.files && side.files.length) {
        out.exportFiles = side.files;
        out.attachmentCount = side.files.length;
      }
      if (side.warnings && side.warnings.length) out.warnings = side.warnings;
      if (side.attachments && side.attachments.length) {
        for (var mi = out.messages.length - 1; mi >= 0; mi--) {
          if (out.messages[mi] && out.messages[mi].role === 'assistant') {
            out.messages[mi].attachments = side.attachments.slice();
            break;
          }
        }
      }
      return out;
    });
  }

  function exportDataFromApi() {
    var chatId = currentChatId();
    if (!chatId) return Promise.resolve(null);
    return loadChatFromApi(chatId).catch(function (err) {
      if (err && err.code === 'UNAUTHORIZED') {
        var domMsgs = messagesFromDom();
        if (!domMsgs.length) throw err;
        var user = sessionUser();
        return {
          platform: 'qwen',
          url: location.href,
          title: findTitle(),
          chatId: chatId,
          model: findModel(),
          userName: user.userName || '',
          userHandle: user.userHandle || '',
          userEmail: user.userEmail || '',
          messages: domMsgs,
          source: 'dom',
          warnings: ['incomplete-api-token-expired']
        };
      }
      throw err;
    });
  }

  function attachMeta() {
    var input = findFileInput() || document.querySelector('input#filesUpload');
    var modeBtn = findModeMenuButton();
    return {
      supported: !!(input || modeBtn),
      multiple: !!(input && input.multiple !== false),
      accept: input && input.getAttribute('accept') ? String(input.getAttribute('accept')).split(',') : []
    };
  }

  function detectCapabilitiesFromDom() {
    var model = findModel();
    var models = [];
    if (model) models.push({ id: Ops.normalizeId ? Ops.normalizeId(model) : model, label: model, kind: 'model' });
    var thinking = document.querySelector('.qwen-thinking-selector');
    var toggles = [];
    if (thinking) toggles.push({ id: 'thinking_mode', label: labelOf(thinking) || 'thinking', kind: 'toggle' });
    return {
      platform: 'qwen',
      projectsSupported: false,
      models: models,
      modes: [],
      toggles: toggles,
      tools: [],
      attach: attachMeta(),
      current: {
        model: model ? (Ops.normalizeId ? Ops.normalizeId(model) : model) : models[0] && models[0].id,
        toggles: []
      },
      detectedAt: new Date().toISOString()
    };
  }

  async function fetchModelsFromApi() {
    var res = await apiFetchAuth('/api/v2/models/');
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'models ' + res.status);
    if (!res.ok) await failFromResponse(res, 'models');
    var data = await parseJson(res);
    var raw = (data && data.data) || data || [];
    if (!Array.isArray(raw)) raw = [];
    var models = [];
    var i;
    for (i = 0; i < raw.length; i++) {
      var row = raw[i];
      if (!row) continue;
      var id = row.id || row.name;
      if (!id) continue;
      models.push({ id: Ops.normalizeId ? Ops.normalizeId(id) : id, label: row.name || id, kind: 'model' });
    }
    return models;
  }

  async function detectCapabilities(refresh) {
    var model = findModel();
    var thinking = document.querySelector('.qwen-thinking-selector');
    var toggles = [];
    if (thinking) toggles.push({ id: 'thinking_mode', label: labelOf(thinking) || 'thinking', kind: 'toggle' });
    try {
      var models = await fetchModelsFromApi();
      return {
        platform: 'qwen',
        projectsSupported: false,
        models: models,
        modes: [],
        toggles: toggles,
        tools: [],
        attach: attachMeta(),
        current: {
          model: model ? (Ops.normalizeId ? Ops.normalizeId(model) : model) : models[0] && models[0].id,
          toggles: []
        },
        detectedAt: new Date().toISOString()
      };
    } catch (err) {
      if (err && err.code === 'UNAUTHORIZED') return detectCapabilitiesFromDom();
      throw err;
    }
  }

  function capabilitiesCacheKey() {
    return findModel() + '|' + document.documentElement.className;
  }

  CE.definePlatform({
    id: 'qwen',
    modifier: 'qwen',
    fenceTag: 'qwen',
    exportData: exportDataFromApi,
    exportDomFallback: true,
    active: function () {
      if (/login|sign[_-]?in|sign[_-]?up|auth|register|forgot|password|reset/i.test(location.pathname)) return false;
      return visible(findComposerInput());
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
    downloadSvg: function () {
      return (
        '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" class="chat-export-dl-icon">' +
        '<path d="M10 2.75a.75.75 0 0 1 .75.75v7.19l2.22-2.22a.75.75 0 1 1 1.06 1.06l-3.5 3.5a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 0 1 1.06-1.06l2.22 2.22V3.5A.75.75 0 0 1 10 2.75z"/>' +
        '<path d="M3.75 14.5a.75.75 0 0 1 .75-.75h11a.75.75 0 0 1 0 1.5h-11a.75.75 0 0 1-.75-.75z"/>' +
        '</svg>'
      );
    },
    ops: {
      list: async function (args) {
        try {
          var limit = Ops.clampLimit ? Ops.clampLimit(args && args.limit) : 20;
          var page = 1;
          if (args && args.cursor != null && String(args.cursor) !== '') {
            page = Math.max(1, parseInt(String(args.cursor), 10) || 1);
          }
          var res = await apiFetch(
            '/api/v2/chats/?page=' + encodeURIComponent(String(page)) + '&exclude_project=true'
          );
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'list ' + res.status);
          if (!res.ok) {
            var body = await res.text();
            rpcErr('HOST_ERROR', 'list ' + res.status + ' ' + body.slice(0, 160));
          }
          var raw = await parseJson(res);
          if (!Array.isArray(raw)) raw = [];
          var items = [];
          var i;
          for (i = 0; i < raw.length && items.length < limit; i++) {
            if (!raw[i] || !raw[i].id) continue;
            var chat = toChat(raw[i]);
            if (Ops.matchQuery && !Ops.matchQuery(chat.title, args && args.query)) continue;
            items.push(chat);
          }
          var nextCursor = raw.length > 0 && items.length >= limit ? String(page + 1) : raw.length ? String(page + 1) : null;
          if (raw.length === 0) nextCursor = null;
          return { items: items, nextCursor: nextCursor };
        } catch (err) {
          if (err && err.code && err.code !== 'HOST_ERROR') throw err;
          var domItems = listFromDom(args && args.query).slice(0, Ops.clampLimit(args && args.limit));
          return { items: domItems, nextCursor: null };
        }
      },
      get: async function (args) {
        try {
          var branchMode = args && args.branch === 'all' ? 'all' : 'active';
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) {
            chatId = currentChatId();
            if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
            var current = await loadChatFromApi(chatId, branchMode);
            return Object.assign({ url: location.href }, current);
          }
          return await loadChatFromApi(chatId, branchMode);
        } catch (err) {
          hostErr(err);
        }
      },
      capabilities: async function (args) {
        try {
          var refresh = !!(args && args.refresh);
          var key = capabilitiesCacheKey();
          if (!refresh && capsCache.data && capsCache.key === key) return capsCache.data;
          var data = await detectCapabilities(refresh);
          capsCache = { key: key, data: data };
          return data;
        } catch (err) {
          hostErr(err);
        }
      },
      hostState: function () {
        var input = findComposerInput();
        return {
          generating: isGenerating(),
          composerReady: visible(input) && (Ops.composerReady ? Ops.composerReady(input) : true)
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
          await submitComposer(text);
          await waitForReply(before);
          return {
            platform: 'qwen',
            chatId: chatId,
            title: findTitle(),
            url: chatUrl(chatId),
            updatedAt: new Date().toISOString()
          };
        } catch (err) {
          hostErr(err);
        }
      },
      create: async function (args) {
        try {
          var text = String((args && args.text) || '').trim();
          if (!text) rpcErr('BAD_REQUEST', 'text is required');
          await ensureNewChat();
          await applyOptions(args);
          var before = turnCount();
          await submitComposer(text);
          var chatId = await Ops.waitFor(
            function () {
              var id = currentChatId();
              if (id && id !== 'new-chat') return id;
              if (turnCount() > before && location.pathname.indexOf('/c/') === 0) {
                var m = location.pathname.match(/\/c\/([0-9a-fA-F-]{8,})/);
                if (m && m[1] !== 'new-chat') return m[1];
              }
              return null;
            },
            { timeoutMs: 120000, message: 'Qwen chatId timeout' }
          );
          await waitForReply(before);
          var title = '';
          if (args && args.title != null && String(args.title).trim()) {
            title = Ops.testTitle ? Ops.testTitle(args.title) : String(args.title).trim();
            if (title) await persistChatTitle(chatId, title);
          }
          return {
            platform: 'qwen',
            chatId: chatId,
            title: title || findTitle(),
            url: chatUrl(chatId),
            updatedAt: new Date().toISOString()
          };
        } catch (err) {
          hostErr(err);
        }
      },
      rename: async function (args) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          var title = String((args && args.title) || '').trim();
          if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
          if (!title) rpcErr('BAD_REQUEST', 'title is required');
          await persistChatTitle(chatId, title);
          return {
            platform: 'qwen',
            chatId: chatId,
            title: title,
            url: chatUrl(chatId),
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
          var res = await apiFetch('/api/v2/chats/' + encodeURIComponent(chatId), { method: 'DELETE' });
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'delete ' + res.status);
          var data = null;
          try {
            data = await res.json();
          } catch (e) {}
          if (data && data.success === false) {
            var details = (data.data && data.data.details) || '';
            if (/not.?found/i.test(details)) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
          }
          if (!(res.status >= 200 && res.status < 300)) await failFromResponse(res, 'delete');
          return { deleted: true, chatId: chatId };
        } catch (err) {
          hostErr(err);
        }
      }
    }
  });
})();
