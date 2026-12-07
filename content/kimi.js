(function () {
  'use strict';

  var CE = window.ChatExport;
  if (!CE || !CE.definePlatform) return;

  var Ops = CE.Ops || {};
  var capsCache = { key: '', data: null };
  function rpcErr(code, message, details) {
    throw new CE.RpcError(code, message, details);
  }

  function hostErr(err) {
    if (err && err.code && CE.RpcError && err instanceof CE.RpcError) throw err;
    rpcErr('HOST_ERROR', (err && err.message) || String(err || 'host error'));
  }

  function currentChatId() {
    var m = location.pathname.match(/\/chat\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function chatUrl(id) {
    return location.origin + '/chat/' + encodeURIComponent(id);
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    return r.width > 8 && r.height > 8;
  }

  function labelOf(el) {
    return ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).replace(/\s+/g, ' ').trim();
  }

  function findComposerInput() {
    var nodes = document.querySelectorAll(
      '.chat-input-editor[contenteditable="true"], .chat-input-editor[contenteditable], .chat-input-editor, [contenteditable="true"][role="textbox"]'
    );
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (visible(nodes[i])) return nodes[i];
    }
    return nodes[0] || null;
  }

  function composerShell(input) {
    if (!input) return null;
    return (
      input.closest('.chat-input') ||
      input.closest('[class*="chat-input"]') ||
      input.closest('form') ||
      input.parentElement
    );
  }

  function actionButtons(scope) {
    return (scope || document).querySelectorAll('button, [role="button"]');
  }

  function findSendButton() {
    var action = document.querySelector('.chat-editor-action');
    var sendBox =
      (action && action.querySelector('.send-button-container')) ||
      document.querySelector('.chat-editor-action .send-button-container, .send-button-container');
    if (sendBox && visible(sendBox)) return sendBox;
    var input = findComposerInput();
    var shell = composerShell(input);
    var scope = (action && action.parentElement) || shell || document;
    var btns = actionButtons(scope);
    var i;
    var best = null;
    for (i = 0; i < btns.length; i++) {
      if (!visible(btns[i])) continue;
      if (btns[i].closest('[data-chat-export], .chat-export-fmt, .chat-export-dl, .chat-export-menu')) continue;
      var blob = labelOf(btns[i]);
      var cls = String(btns[i].className || '');
      if (/stop|останов|прерв|cancel/i.test(blob)) continue;
      if (/отправ|send|submit/i.test(blob)) return btns[i];
      if (/\bsend\b/i.test(cls) || /send-button|submit-button/i.test(cls)) return btns[i];
      if (!best && /primary|solid/i.test(cls) && btns[i].querySelector('svg')) best = btns[i];
      if (!best && btns[i].querySelector('svg') && shell && shell.contains(btns[i])) best = btns[i];
    }
    return best;
  }

  function sendControlEnabled(send) {
    if (!send) return false;
    if (send.disabled) return false;
    return !send.classList.contains('disabled') && send.getAttribute('aria-disabled') !== 'true';
  }

  function findModelChip(scope) {
    var root = scope || document;
    var chip = root.querySelector('.current-model');
    if (chip && visible(chip)) return chip;
    return null;
  }

  function findToolkitButton(scope) {
    var root = scope || document;
    var btn = root.querySelector('.icon-button.toolkit-trigger-btn, .icon-button');
    if (btn && visible(btn)) return btn;
    return null;
  }

  function findStopButton() {
    var input = findComposerInput();
    var shell = composerShell(input);
    var scope = shell || document;
    var btns = actionButtons(scope);
    var i;
    for (i = 0; i < btns.length; i++) {
      if (!visible(btns[i])) continue;
      if (btns[i].closest('[data-chat-export], .chat-export-fmt, .chat-export-dl, .chat-export-menu')) continue;
      var blob = labelOf(btns[i]);
      if (/stop|останов|прерв|cancel/i.test(blob)) return btns[i];
      var cls = String(btns[i].className || '');
      if (/\bstop\b/i.test(cls)) return btns[i];
    }
    if (Ops.findStopControl) return Ops.findStopControl(document);
    return null;
  }

  function findComposerToolbar() {
    var input = findComposerInput();
    if (!input || !visible(input)) return null;
    var action = document.querySelector('.chat-editor-action');
    var right = action && action.querySelector('.right-area');
    var left = action && action.querySelector('.left-area');
    var model = findModelChip(right || action) || findModelChip(document);
    var send = findSendButton();
    var voice =
      right &&
      (right.querySelector('.voice-input-controls') || right.querySelector('.mic-button'));
    var toolkit = findToolkitButton(left || action) || findToolkitButton(document);
    var before = null;
    if (right) {
      if (voice && right.contains(voice)) before = voice;
      else if (send && right.contains(send)) before = send;
    }
    if (right && (model || send || voice)) {
      return {
        el: right,
        beforeChild: before,
        insertAfter: before ? null : model || right.lastElementChild,
        nativeFrom: model || toolkit || send || null,
        nativeClass: model ? 'current-model' : '',
        nativeIconFrom: toolkit || send || model || null
      };
    }
    if (action) {
      return {
        el: action,
        beforeChild: right || send || null,
        insertAfter: null,
        nativeFrom: model || toolkit || send || null,
        nativeClass: model ? 'current-model' : '',
        nativeIconFrom: toolkit || send || model || null
      };
    }
    var shell = composerShell(input);
    var row =
      (send && send.parentElement) ||
      (shell && shell.querySelector('[class*="toolbar"], [class*="action"], [class*="footer"]')) ||
      shell ||
      input.parentElement;
    if (!row) return null;
    return {
      el: row,
      beforeChild: send || null,
      insertAfter: send ? null : row.lastElementChild,
      nativeFrom: model || send || null,
      nativeClass: model ? 'current-model' : '',
      nativeIconFrom: toolkit || send || null
    };
  }

  function active() {
    if (/login|sign[_-]?in|auth/i.test(location.pathname)) return false;
    return !!findComposerInput() || !!currentChatId();
  }

  function findTitle() {
    var id = currentChatId();
    if (id) {
      var links = document.querySelectorAll('a[href*="/chat/"]');
      var i;
      for (i = 0; i < links.length; i++) {
        var href = links[i].getAttribute('href') || '';
        if (href.indexOf('/chat/' + id) >= 0 || href.indexOf(id) >= 0) {
          var t = (links[i].textContent || '').replace(/\s+/g, ' ').trim();
          if (t && t.length < 200) return t;
        }
      }
    }
    var title = (document.title || '').replace(/\s*[|\u2013\u2014-]\s*Kimi.*$/i, '').trim();
    if (title && !/^kimi$/i.test(title)) return title;
    return 'chat';
  }

  function findModel() {
    var chip = findModelChip(document);
    if (chip) {
      var name = (chip.textContent || '').replace(/\s+/g, ' ').trim();
      if (name) return name.slice(0, 64);
    }
    var btns = document.querySelectorAll('button, [role="button"]');
    var i;
    for (i = 0; i < btns.length; i++) {
      if (!visible(btns[i])) continue;
      var blob = labelOf(btns[i]);
      if (/kimi|moonshot|model|модель|k3/i.test(blob) && blob.length < 64) {
        if (/send|отправ|stop|останов|attach|файл/i.test(blob)) continue;
        return blob.slice(0, 64);
      }
    }
    return '';
  }

  function sessionUser() {
    var btn =
      document.querySelector('[class*="user-avatar"], [class*="avatar"] button, button[aria-label*="account" i], button[aria-label*="profile" i]') ||
      document.querySelector('img[alt*="avatar" i], img[class*="avatar"]');
    var name = '';
    if (btn) name = labelOf(btn).slice(0, 80);
    return { userName: name, userHandle: '', userEmail: '' };
  }

  function liveScroller() {
    var turn = document.querySelector(
      '[class*="chat-content"], [class*="message-list"], [class*="segment"], main'
    );
    if (turn && CE.findOverflowScroller) {
      var sc = CE.findOverflowScroller(turn);
      if (sc) return sc;
    }
    return document.querySelector('main') || document.body;
  }

  function turnNodes(root) {
    root = root || liveScroller() || document;
    var marked = root.querySelectorAll(
      '[data-role="user"], [data-role="assistant"], [class*="chat-content-item"], [class*="segment-container"], [class*="message-item"], [class*="chat-item"]'
    );
    if (marked.length) return Array.prototype.slice.call(marked);
    var md = root.querySelectorAll('.markdown-body, [class*="markdown"]');
    if (md.length) {
      var out = [];
      var i;
      for (i = 0; i < md.length; i++) {
        var wrap =
          md[i].closest('[class*="segment"], [class*="message"], [class*="chat-content"]') || md[i].parentElement;
        if (wrap && out.indexOf(wrap) < 0) out.push(wrap);
      }
      if (out.length) return out;
    }
    return [];
  }

  var turnKeySeq = 0;

  function turnKey(el, i) {
    if (!el) return 'n' + i;
    var stamped = el.getAttribute('data-ce-turn-id');
    if (stamped) return stamped;
    var role = roleOfTurn(el);
    var id = el.getAttribute('data-message-id') || el.id || '';
    if (!id) {
      id = (role === 'user' ? 'u:' : 'a:') + 'ce-' + i + '-' + String(++turnKeySeq);
      try {
        el.setAttribute('data-ce-turn-id', id);
      } catch (e) {}
    }
    return id;
  }

  function roleOfTurn(turn) {
    if (!turn) return 'assistant';
    var role = (turn.getAttribute('data-role') || '').toLowerCase();
    if (role === 'user' || role === 'human') return 'user';
    if (role === 'assistant' || role === 'bot') return 'assistant';
    var cls = String(turn.className || '').toLowerCase();
    if (/user|human|self|question|prompt/.test(cls) && !/assistant|bot|answer|response/.test(cls)) {
      return 'user';
    }
    if (/assistant|bot|answer|response|kimi/.test(cls)) return 'assistant';
    if (turn.querySelector('.markdown-body, [class*="markdown"], [class*="assistant"]')) return 'assistant';
    return 'user';
  }

  function captureTurn(turn, assistantTag) {
    try {
      var role = roleOfTurn(turn);
      var text = '';
      var linkRoot = turn;
      if (role === 'user') {
        var ub = turn.querySelector('.user-content') || turn;
        text = (ub.innerText || ub.textContent || '').trim();
        linkRoot = ub;
      } else {
        var parts = [];
        var tools = turn.querySelectorAll('.toolcall-flow');
        var ti;
        for (ti = 0; ti < tools.length; ti++) {
          if (tools[ti].closest('.speech-button')) continue;
          var tt = (tools[ti].innerText || tools[ti].textContent || '').replace(/\s+/g, ' ').trim();
          if (tt) parts.push(tt);
        }
        var mdNodes = turn.querySelectorAll(
          '.segment-content-box > .markdown-container > .markdown, .segment-content-box .markdown, div.markdown'
        );
        var mi;
        for (mi = 0; mi < mdNodes.length; mi++) {
          if (mdNodes[mi].closest('.speech-button')) continue;
          var chunk = '';
          try {
            chunk = CE.htmlToMarkdown(mdNodes[mi]);
          } catch (e) {
            chunk = (mdNodes[mi].innerText || mdNodes[mi].textContent || '').trim();
          }
          if (chunk) parts.push(chunk);
        }
        if (!parts.length) {
          var body =
            turn.querySelector('.markdown-body, [class*="segment-content"], [class*="message-content"]') || turn;
          try {
            text = CE.htmlToMarkdown(body);
          } catch (e2) {
            text = (body.innerText || body.textContent || '').trim();
          }
        } else {
          text = parts.join('\n\n').trim();
          linkRoot = turn;
        }
      }
      if (!text) return null;
      return {
        role: role,
        roleTag: role === 'user' ? 'user' : assistantTag || 'kimi',
        text: text,
        links: CE.collectLinks ? CE.collectLinks(linkRoot) : []
      };
    } catch (err) {
      console.error('[chat-export]', err);
      return null;
    }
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
      { timeoutMs: opts.timeoutMs || 180000, message: 'Kimi idle timeout' }
    );
  }

  function turnCount() {
    return turnNodes().length;
  }

  async function waitForReply(beforeTurns, opts) {
    opts = opts || {};
    await Ops.waitFor(
      function () {
        if (turnCount() > beforeTurns && !isGenerating()) return true;
        if (isGenerating()) return null;
        return turnCount() > beforeTurns ? true : null;
      },
      { timeoutMs: opts.timeoutMs || 180000, message: 'Kimi reply timeout' }
    );
    await waitForIdle(opts);
  }

  async function submitComposer(text) {
    var input = findComposerInput();
    if (!input) rpcErr('HOST_ERROR', 'composer not found');
    await waitForIdle();
    if (Ops.fillRichComposer) await Ops.fillRichComposer(input, text);
    else if (Ops.fillEditable) Ops.fillEditable(input, text);
    else {
      input.focus();
      input.textContent = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await Ops.sleep(80);
    var send = findSendButton();
    if (send && sendControlEnabled(send)) {
      if (Ops.clickEl) Ops.clickEl(send);
      else send.click();
      return;
    }
    if (Ops.dispatchEnter) Ops.dispatchEnter(input);
    else {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })
      );
    }
  }

  async function navigateToChat(chatId) {
    if (currentChatId() === chatId && visible(findComposerInput())) return;
    var path = '/chat/' + encodeURIComponent(chatId);
    if (Ops.softNavigate) Ops.softNavigate(path);
    else {
      history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    var softOk = false;
    try {
      await Ops.waitFor(
        function () {
          return currentChatId() === chatId && visible(findComposerInput()) ? true : null;
        },
        { timeoutMs: 5000, message: 'Kimi soft navigate timeout' }
      );
      softOk = true;
    } catch (e) {}
    if (!softOk) {
      location.assign(chatUrl(chatId));
      await Ops.waitFor(
        function () {
          return currentChatId() === chatId && visible(findComposerInput()) ? true : null;
        },
        { timeoutMs: 30000, message: 'Kimi navigate timeout' }
      );
    }
  }

  async function ensureNewChat() {
    if (!currentChatId() && visible(findComposerInput())) return;
    var neu = null;
    var nodes = document.querySelectorAll('a, button, [role="button"]');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      var blob = labelOf(nodes[i]);
      if (/^(новый чат|new chat|new conversation)$/i.test(blob) || /\/$/.test(nodes[i].getAttribute('href') || '')) {
        if (/new|нов/i.test(blob)) {
          neu = nodes[i];
          break;
        }
      }
    }
    if (neu) {
      if (Ops.clickEl) Ops.clickEl(neu);
      else neu.click();
    } else if (Ops.softNavigate) {
      Ops.softNavigate('/');
    } else {
      history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    try {
      await Ops.waitFor(
        function () {
          return !currentChatId() && visible(findComposerInput()) ? true : null;
        },
        { timeoutMs: 8000, message: 'Kimi new chat soft timeout' }
      );
      return;
    } catch (e) {}
    location.assign(location.origin + '/');
    await Ops.waitFor(
      function () {
        return !currentChatId() && visible(findComposerInput()) ? true : null;
      },
      { timeoutMs: 30000, message: 'Kimi new chat timeout' }
    );
  }

  function listFromDom(query) {
    var links = document.querySelectorAll('a[href*="/chat/"]');
    var seen = {};
    var items = [];
    var i;
    for (i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      var m = href.match(/\/chat\/([^/?#]+)/);
      if (!m || seen[m[1]]) continue;
      seen[m[1]] = 1;
      var title = (links[i].textContent || '').replace(/\s+/g, ' ').trim();
      var chat = {
        platform: 'kimi',
        chatId: decodeURIComponent(m[1]),
        title: title,
        url: chatUrl(decodeURIComponent(m[1])),
        updatedAt: null,
        createdAt: null
      };
      if (Ops.matchQuery && !Ops.matchQuery(chat.title, query)) continue;
      items.push(chat);
    }
    return items;
  }

  function sidebarRowFor(chatId) {
    var links = document.querySelectorAll('a[href*="/chat/"]');
    var i;
    for (i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      var m = href.match(/\/chat\/([^/?#]+)/);
      if (!m) continue;
      if (decodeURIComponent(m[1]) === chatId) {
        return links[i].closest('li, [role="listitem"], [class*="chat"], [class*="history"], div') || links[i].parentElement;
      }
    }
    return null;
  }

  var CHAT_SVC = '/apiv2/kimi.gateway.chat.v1.ChatService';

  function bearerToken() {
    try {
      var raw = localStorage.getItem('access_token');
      if (!raw) return '';
      raw = String(raw).trim();
      if (raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') {
        try {
          return String(JSON.parse(raw) || '').trim();
        } catch (e) {
          return raw.slice(1, -1).trim();
        }
      }
      try {
        var parsed = JSON.parse(raw);
        if (typeof parsed === 'string') return parsed.trim();
        if (parsed && (parsed.token || parsed.accessToken || parsed.value)) {
          return String(parsed.token || parsed.accessToken || parsed.value).trim();
        }
      } catch (e2) {}
      return raw;
    } catch (e3) {
      return '';
    }
  }

  async function apiFetch(path, opts) {
    opts = opts || {};
    var headers = Object.assign(
      { Accept: 'application/json', 'Content-Type': 'application/json' },
      opts.headers || {}
    );
    var token = bearerToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(path, {
      method: opts.method || 'POST',
      credentials: 'include',
      headers: headers,
      body: opts.body != null ? opts.body : '{}'
    });
  }

  function parseGatewayRows(json) {
    if (!json) return [];
    if (Array.isArray(json)) return json;
    if (Array.isArray(json.items)) return json.items;
    if (Array.isArray(json.chats)) return json.chats;
    if (Array.isArray(json.list)) return json.list;
    if (json.data) return parseGatewayRows(json.data);
    if (json.result) return parseGatewayRows(json.result);
    return [];
  }

  function toChat(row) {
    var id = String(row.id || row.chat_id || row.chatId || row.uuid || '');
    return {
      platform: 'kimi',
      chatId: id,
      title: row.name || row.title || '',
      url: id ? chatUrl(id) : location.origin + '/',
      updatedAt: Ops.toIso
        ? Ops.toIso(row.updateTime || row.updated_at || row.updatedAt || row.mtime || row.last_modified)
        : row.updateTime || row.updated_at || null,
      createdAt: Ops.toIso
        ? Ops.toIso(row.createTime || row.created_at || row.createdAt)
        : row.createTime || row.created_at || null
    };
  }

  function kimiRole(role) {
    var r = String(role || '').toLowerCase();
    if (r.indexOf('user') >= 0) return 'user';
    if (r.indexOf('assistant') >= 0 || r.indexOf('bot') >= 0) return 'assistant';
    return '';
  }

  function kimiBlockText(block) {
    if (!block) return '';
    if (block.text && block.text.content) return String(block.text.content).trim();
    if (block.think) {
      var think = String(block.think.content || '').trim();
      var summary = String(block.think.summary || '').trim();
      if (summary && think) return summary + '\n\n' + think;
      return summary || think;
    }
    if (block.tool && block.tool.contents) {
      var lines = [];
      var contents = block.tool.contents || [];
      var ci;
      for (ci = 0; ci < contents.length; ci++) {
        var cell = contents[ci] || {};
        var sr = cell.searchResult || cell.webOpenUrl || cell;
        var base = sr.base || sr;
        var url = base.url || cell.url || '';
        var title = base.title || base.siteName || url;
        if (url) lines.push('- [' + title + '](' + url + ')');
      }
      return lines.join('\n');
    }
    return '';
  }

  function mapKimiApiMessage(msg, model) {
    var role = kimiRole(msg.role);
    if (!role) return null;
    var blocks = msg.blocks || [];
    var parts = [];
    var thinkParts = [];
    var sources = [];
    var bi;
    for (bi = 0; bi < blocks.length; bi++) {
      if (blocks[bi] && blocks[bi].think) {
        var th = kimiBlockText(blocks[bi]);
        if (th) thinkParts.push(th);
        continue;
      }
      var chunk = kimiBlockText(blocks[bi]);
      if (chunk) parts.push(chunk);
    }
    var refs = (msg.refs && msg.refs.searchChunks) || [];
    for (bi = 0; bi < refs.length; bi++) {
      var base = (refs[bi].base || refs[bi]) || {};
      if (base.url) sources.push({ title: base.title || base.url, url: base.url });
    }
    if (role === 'user') {
      var ut = parts.join('\n\n').trim();
      if (!ut) return null;
      return { role: 'user', roleTag: 'user', text: ut, links: [] };
    }
    var text = parts.join('\n\n').trim();
    if (thinkParts.length) {
      text = (
        text
          ? '### Thinking\n\n' + thinkParts.join('\n\n') + '\n\n' + text
          : '### Thinking\n\n' + thinkParts.join('\n\n')
      ).trim();
    }
    if (!text) return null;
    var row = {
      role: 'assistant',
      roleTag: CE.modelFenceTag ? CE.modelFenceTag(model, 'kimi') : 'kimi',
      text: text,
      links: []
    };
    if (thinkParts.length) row.thinkingChars = thinkParts.join('\n\n').length;
    if (sources.length && CE.dedupeSources) row.sources = CE.dedupeSources(sources);
    return row;
  }

  function orderedKimiMessages(messages) {
    var list = (messages || []).slice();
    if (!list.length) return [];
    var byId = {};
    var hasChild = {};
    var i;
    for (i = 0; i < list.length; i++) {
      if (list[i] && list[i].id) byId[list[i].id] = list[i];
    }
    for (i = 0; i < list.length; i++) {
      var pid = list[i].parentId || list[i].parent_id || '';
      if (pid) hasChild[pid] = true;
    }
    var leaf = null;
    for (i = list.length - 1; i >= 0; i--) {
      if (!hasChild[list[i].id]) {
        leaf = list[i];
        break;
      }
    }
    if (!leaf) return list;
    var chain = [];
    var cur = leaf.id;
    var guard = 0;
    while (cur && byId[cur] && guard++ < 5000) {
      chain.push(byId[cur]);
      cur = byId[cur].parentId || byId[cur].parent_id || '';
    }
    chain.reverse();
    return chain.length ? chain : list;
  }

  async function loadChatFromApi(chatId) {
    var res = await apiFetch(CHAT_SVC + '/ListMessages', {
      body: JSON.stringify({ chat_id: chatId, page_size: Math.max(80, 20) })
    });
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'get ' + res.status);
    if (res.status === 404) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
    if (!res.ok) return null;
    var json = await res.json();
    var title = '';
    var model = findModel();
    try {
      var metaRes = await apiFetch(CHAT_SVC + '/GetChat', { body: JSON.stringify({ chat_id: chatId }) });
      if (metaRes.ok) {
        var meta = await metaRes.json();
        var chat = meta.chat || meta;
        title = chat.name || chat.title || '';
        model =
          (chat.lastRequest && chat.lastRequest.options && chat.lastRequest.options.model) || chat.model || model;
      }
    } catch (eMeta) {}
    var ordered = orderedKimiMessages(json.messages || []);
    var out = [];
    var i;
    for (i = 0; i < ordered.length; i++) {
      var row = mapKimiApiMessage(ordered[i], model);
      if (row) out.push(row);
    }
    if (!out.length) return null;
    return exportPayload(chatId, out, { title: title, model: model, source: 'api' });
  }

  async function listFromApi(args) {
    var limit = Ops.clampLimit ? Ops.clampLimit(args && args.limit) : 20;
    var pageSize = Math.max(limit, 20);
    var pageToken = args && args.cursor ? String(args.cursor) : '';
    var items = [];
    var nextCursor = null;
    var pages = 0;
    while (items.length < limit && pages < 25) {
      pages += 1;
      var body = { page_size: pageSize };
      if (pageToken) body.page_token = pageToken;
      var res = await apiFetch(CHAT_SVC + '/ListChats', { body: JSON.stringify(body) });
      if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'list ' + res.status);
      if (!res.ok) return items.length ? { items: items, nextCursor: nextCursor } : null;
      var json = await res.json();
      var raw = json.chats || parseGatewayRows(json);
      var i;
      for (i = 0; i < raw.length && items.length < limit; i++) {
        if (!raw[i]) continue;
        var chat = toChat(raw[i]);
        if (!chat.chatId) continue;
        if (Ops.matchQuery && !Ops.matchQuery(chat.title, args && args.query)) continue;
        items.push(chat);
      }
      pageToken = json.nextPageToken || json.next_page_token || '';
      if (!pageToken || !raw.length) break;
      nextCursor = pageToken;
    }
    return { items: items.slice(0, limit), nextCursor: items.length >= limit ? nextCursor : null };
  }

  function messagesFromDom() {
    var nodes = turnNodes();
    var model = findModel();
    var tag = CE.modelFenceTag ? CE.modelFenceTag(model, 'kimi') : 'kimi';
    var out = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      var row = captureTurn(nodes[i], tag);
      if (row) out.push(row);
    }
    return out;
  }

  function exportPayload(chatId, messages, extra) {
    extra = extra || {};
    var user = sessionUser();
    return {
      platform: 'kimi',
      url: chatId === currentChatId() ? location.href : chatUrl(chatId),
      title: extra.title || findTitle(),
      chatId: chatId,
      model: extra.model || findModel(),
      userName: user.userName || '',
      userHandle: user.userHandle || '',
      userEmail: user.userEmail || '',
      messages: messages || [],
      source: extra.source || 'dom'
    };
  }

  async function exportDataFromDom() {
    var chatId = currentChatId();
    if (!chatId) return null;
    var messages = messagesFromDom();
    if (!messages.length) return null;
    return exportPayload(chatId, messages, { source: 'dom' });
  }

  async function exportDataFromApi() {
    var chatId = currentChatId();
    if (!chatId) return null;
    try {
      var fromApi = await loadChatFromApi(chatId);
      if (fromApi && fromApi.messages && fromApi.messages.length) return fromApi;
    } catch (e) {
      if (e && e.code === 'UNAUTHORIZED') throw e;
    }
    return exportDataFromDom();
  }

  async function getFromDom(chatId) {
    if (chatId && chatId !== currentChatId()) {
      await navigateToChat(chatId);
      await Ops.sleep(400);
    }
    var id = currentChatId() || chatId;
    if (!id) rpcErr('BAD_REQUEST', 'chatId required');
    var messages = messagesFromDom();
    return exportPayload(id, messages);
  }

  async function renameViaApi(chatId, title) {
    var name = String(title || '').trim();
    if (!name) return false;
    var bodies = [
      { chat_id: chatId, name: name },
      { chat_id: chatId, title: name },
      { chatId: chatId, name: name },
      { chat: { id: chatId, name: name } }
    ];
    var paths = [CHAT_SVC + '/UpdateChat', CHAT_SVC + '/RenameChat', CHAT_SVC + '/UpdateChatName'];
    var p;
    var b;
    for (p = 0; p < paths.length; p++) {
      for (b = 0; b < bodies.length; b++) {
        var res = await apiFetch(paths[p], { body: JSON.stringify(bodies[b]) });
        if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'rename ' + res.status);
        if (res.status === 404) continue;
        if (res.ok) return true;
      }
    }
    return false;
  }

  async function renameViaUi(chatId, title) {
    var name = String(title || '').trim();
    if (!name) return false;
    var row = sidebarRowFor(chatId);
    if (!row) {
      await navigateToChat(chatId).catch(function () {});
      row = sidebarRowFor(chatId);
    }
    if (!row) return false;
    var trigger = null;
    var depth = 0;
    var node = row;
    for (depth = 0; node && depth < 5 && !trigger; depth++) {
      trigger =
        node.querySelector(
          'button[aria-label*="more" i], button[aria-label*="menu" i], button[aria-haspopup], [class*="more"] button'
        ) || null;
      node = node.parentElement;
    }
    if (!trigger || !Ops.openMenu) return false;
    var menu = await Ops.openMenu(trigger, { message: 'kimi rename menu' }).catch(function () {
      return null;
    });
    if (!menu) return false;
    var picked = Ops.pickMenuItem
      ? Ops.pickMenuItem(menu, /переимен|rename|edit title|изменить назван/i)
      : null;
    if (!picked) {
      if (Ops.closeMenu) Ops.closeMenu(document);
      return false;
    }
    try {
      var input = await Ops.waitFor(
        function () {
          return (
            document.querySelector(
              '[role="dialog"] input, [role="dialog"] textarea, input[type="text"]:focus, textarea:focus'
            ) || null
          );
        },
        { timeoutMs: 4000, message: 'kimi rename input' }
      );
      if (Ops.setNativeValue) Ops.setNativeValue(input, name);
      else {
        input.focus();
        input.value = name;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })
      );
      await Ops.sleep(400);
      return true;
    } catch (e) {
      if (Ops.closeMenu) Ops.closeMenu(document);
      return false;
    }
  }

  async function deleteViaApi(chatId) {
    var bodies = [{ chat_id: chatId }, { chatId: chatId }, { id: chatId }];
    var i;
    for (i = 0; i < bodies.length; i++) {
      var res = await apiFetch(CHAT_SVC + '/DeleteChat', {
        body: JSON.stringify(bodies[i])
      });
      if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'delete ' + res.status);
      if (res.ok) return true;
    }
    return false;
  }

  async function deleteViaUi(chatId) {
    var row = sidebarRowFor(chatId);
    if (!row) return false;
    var trigger = null;
    var depth = 0;
    var node = row;
    for (depth = 0; node && depth < 5 && !trigger; depth++) {
      trigger =
        node.querySelector(
          'button[aria-label*="more" i], button[aria-label*="menu" i], button[aria-label*="опц" i], button[aria-label*="действ" i], button[aria-haspopup], [class*="more"] button, [class*="action"] button'
        ) || null;
      if (!trigger) {
        var btns = node.querySelectorAll('button, [role="button"]');
        var b;
        for (b = 0; b < btns.length; b++) {
          if (!visible(btns[b])) continue;
          if (btns[b].querySelector('svg') && labelOf(btns[b]).length < 24) {
            trigger = btns[b];
            break;
          }
        }
      }
      node = node.parentElement;
    }
    if (!trigger || !Ops.openMenu) return false;
    var menu = await Ops.openMenu(trigger, { message: 'kimi chat menu did not open' }).catch(function () {
      return null;
    });
    if (!menu) return false;
    var picked = Ops.pickMenuItem ? Ops.pickMenuItem(menu, /удалить|delete|remove/i) : null;
    if (!picked) {
      if (Ops.closeMenu) Ops.closeMenu(document);
      return false;
    }
    try {
      var confirm = await Ops.waitFor(
        function () {
          var dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
          var d;
          for (d = 0; d < dialogs.length; d++) {
            var btns = dialogs[d].querySelectorAll('button, [role="button"]');
            var b;
            for (b = 0; b < btns.length; b++) {
              var t = (btns[b].textContent || '').replace(/\s+/g, ' ').trim();
              if (/^(удалить|delete|confirm|подтверд)/i.test(t) && !btns[b].disabled) return btns[b];
            }
          }
          return null;
        },
        { timeoutMs: 4000, message: 'delete confirmation not found' }
      );
      if (Ops.clickEl) Ops.clickEl(confirm);
      else confirm.click();
    } catch (e) {}
    await Ops.waitFor(
      function () {
        return sidebarRowFor(chatId) ? null : true;
      },
      { timeoutMs: 10000, message: 'chat still present after delete' }
    ).catch(function () {
      rpcErr('HOST_ERROR', 'conversation still present after delete: ' + chatId);
    });
    return true;
  }

  function capabilitiesCacheKey() {
    return (findModel() || '') + '|' + location.pathname;
  }

  function clearCapCache() {
    capsCache = { key: '', data: null };
  }

  function findFileInput() {
    return document.querySelector('input[type="file"].hidden-input, input[type="file"]');
  }

  function attachMeta() {
    var input = findFileInput();
    return {
      supported: !!input,
      multiple: !!(input && input.multiple),
      accept: input && input.getAttribute('accept') ? String(input.getAttribute('accept')).split(',') : []
    };
  }

  async function fetchModelsFromApi() {
    try {
      var res = await apiFetch('/apiv2/kimi.gateway.config.v1.ConfigService/GetAvailableModels', {
        body: JSON.stringify({})
      });
      if (!res.ok) return [];
      var data = await res.json();
      var raw =
        (data && data.models) ||
        (data && data.available_models) ||
        (data && data.data && data.data.models) ||
        [];
      if (!Array.isArray(raw)) return [];
      var models = [];
      var i;
      for (i = 0; i < raw.length; i++) {
        var row = raw[i];
        if (!row) continue;
        var id = row.id || row.model_id || row.name;
        if (!id) continue;
        models.push({
          id: Ops.normalizeId ? Ops.normalizeId(id) : id,
          label: row.display_name || row.name || id,
          kind: 'model'
        });
      }
      return models;
    } catch (e) {
      return [];
    }
  }

  async function openChipMenu(chip) {
    if (!chip) return null;
    if (Ops.openMenu) {
      return Ops.openMenu(chip, { timeoutMs: 6000, retries: 1, message: 'Kimi menu did not open' }).catch(function () {
        return null;
      });
    }
    Ops.clickEl(chip);
    await Ops.sleep(400);
    return document.querySelector('[role="menu"], [role="listbox"], .dropdown-menu');
  }

  async function applyEffortOrModelFromChip(wanted) {
    var want = String(wanted || '').trim();
    if (!want) return;
    var chip = findModelChip(document);
    if (!chip) rpcErr('OPTION_NOT_FOUND', 'model: ' + want);
    var cur = (chip.textContent || '').replace(/\s+/g, ' ').trim();
    if (Ops.matchOption && Ops.matchOption([{ id: Ops.normalizeId(cur), label: cur }], want)) return;
    var menu = await openChipMenu(chip);
    if (!menu) rpcErr('OPTION_NOT_FOUND', 'model menu did not open: ' + want);
    var picked = Ops.pickMenuItem
      ? Ops.pickMenuItem(menu, function (it) {
          return Ops.matchOption
            ? !!Ops.matchOption([{ id: Ops.normalizeId(it.label), label: it.label }], want)
            : String(it.label || '')
                .toLowerCase()
                .indexOf(want.toLowerCase()) >= 0;
        })
      : null;
    if (Ops.closeMenu) Ops.closeMenu(document);
    if (!picked) rpcErr('OPTION_NOT_FOUND', 'model: ' + want);
    if (picked.disabled || picked.locked) rpcErr('OPTION_LOCKED', 'model: ' + want);
    clearCapCache();
  }

  async function applyToolkitModelChoice(wanted) {
    var want = String(wanted || '').trim();
    if (!want) return;
    var toolkit = findToolkitButton(document);
    if (!toolkit) {
      await applyEffortOrModelFromChip(want);
      return;
    }
    var menu = await openChipMenu(toolkit);
    if (!menu) {
      await applyEffortOrModelFromChip(want);
      return;
    }
    var picked = Ops.pickMenuItem
      ? Ops.pickMenuItem(menu, function (it) {
          return (
            Ops.matchOption &&
            !!Ops.matchOption([{ id: Ops.normalizeId(it.label), label: it.label }], want)
          );
        })
      : null;
    if (Ops.closeMenu) Ops.closeMenu(document);
    if (!picked) {
      await applyEffortOrModelFromChip(want);
      return;
    }
    if (picked.disabled || picked.locked) rpcErr('OPTION_LOCKED', 'model: ' + want);
    clearCapCache();
  }

  async function applyWireFiles(files) {
    var list = Array.isArray(files) ? files : [];
    if (!list.length) return;
    var input = findFileInput();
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
    if (args.model != null && String(args.model).trim()) await applyToolkitModelChoice(args.model);
    if (args.mode != null && String(args.mode).trim()) await applyEffortOrModelFromChip(args.mode);
    if (args.toggles && args.toggles.length) {
      var i;
      for (i = 0; i < args.toggles.length; i++) {
        var slug = Ops.normalizeId ? Ops.normalizeId(args.toggles[i]) : String(args.toggles[i]);
        if (slug === 'thinking' || slug === 'think') await applyEffortOrModelFromChip('high');
        else rpcErr('OPTION_NOT_FOUND', 'toggle: ' + args.toggles[i]);
      }
    }
    if (args.files && args.files.length) await applyWireFiles(args.files);
    return {};
  }

  async function detectCapabilities() {
    var models = await fetchModelsFromApi();
    var chipLabel = findModel();
    if (!models.length && chipLabel) {
      models.push({ id: Ops.normalizeId ? Ops.normalizeId(chipLabel) : chipLabel, label: chipLabel, kind: 'model' });
    }
    if (!models.length) models.push({ id: 'default', label: 'Default', kind: 'model' });
    var modes = [];
    if (chipLabel) {
      modes.push({
        id: Ops.normalizeId ? Ops.normalizeId(chipLabel) : chipLabel,
        label: chipLabel,
        kind: 'mode'
      });
    }
    if (!modes.length) modes.push({ id: 'chat', label: 'Chat', kind: 'mode' });
    var toggles = [];
    if (/быстр|fast/i.test(chipLabel)) toggles.push({ id: 'fast', label: chipLabel, kind: 'toggle' });
    if (/высок|high/i.test(chipLabel)) toggles.push({ id: 'high', label: chipLabel, kind: 'toggle' });
    return {
      platform: 'kimi',
      projectsSupported: false,
      models: models,
      modes: modes,
      toggles: toggles,
      tools: [],
      attach: attachMeta(),
      current: {
        model: models[0] && models[0].id,
        mode: modes[0] && modes[0].id,
        toggles: toggles.map(function (t) {
          return t.id;
        })
      },
      detectedAt: new Date().toISOString()
    };
  }

  CE.definePlatform({
    id: 'kimi',
    modifier: 'kimi',
    fenceTag: 'kimi',
    exportData: exportDataFromApi,
    active: active,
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
          try {
            var apiList = await listFromApi(args);
            if (apiList && apiList.items && apiList.items.length) return apiList;
          } catch (apiErr) {
            if (apiErr && apiErr.code === 'UNAUTHORIZED') {
              var domGuest = listFromDom(args && args.query);
              if (domGuest.length) {
                return {
                  items: domGuest.slice(0, Ops.clampLimit ? Ops.clampLimit(args && args.limit) : 20),
                  nextCursor: null
                };
              }
              throw apiErr;
            }
            if (apiErr && apiErr.code && apiErr.code !== 'HOST_ERROR') throw apiErr;
          }
          var domItems = listFromDom(args && args.query).slice(
            0,
            Ops.clampLimit ? Ops.clampLimit(args && args.limit) : 20
          );
          return { items: domItems, nextCursor: null };
        } catch (err) {
          hostErr(err);
        }
      },
      get: async function (args, ctx) {
        try {
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) {
            chatId = currentChatId();
            if (!chatId) rpcErr('BAD_REQUEST', 'chatId required');
            var live = await exportDataFromApi();
            if (live && live.messages && live.messages.length) {
              return Object.assign({ url: location.href }, live);
            }
            if (ctx && typeof ctx.getData === 'function') {
              var page = await ctx.getData();
              return Object.assign({ platform: 'kimi', url: location.href, chatId: chatId }, page || {});
            }
            return exportPayload(chatId, messagesFromDom());
          }
          try {
            var remote = await loadChatFromApi(chatId);
            if (remote && remote.messages && remote.messages.length) return remote;
          } catch (apiErr) {
            if (apiErr && apiErr.code === 'UNAUTHORIZED') throw apiErr;
            if (apiErr && apiErr.code === 'NOT_FOUND') throw apiErr;
          }
          return await getFromDom(chatId);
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
        var captchaWidget = null;
        var usage = null;
        if (!generating && Ops.findCaptchaWidgets) {
          var widgets = Ops.findCaptchaWidgets(document);
          if (widgets && widgets[0]) captchaWidget = widgets[0].captchaWidget || widgets[0].challenge || null;
        }
        if (Ops.parseUsageFromText) {
          var nodes = document.querySelectorAll('[role="alert"], [role="status"], [role="menuitem"]');
          for (var i = 0; i < nodes.length; i++) {
            var t = String(nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
            if (!/剩余|额度|次|请求过于频繁|rate|limit|quota/i.test(t)) continue;
            usage = Ops.parseUsageFromText(t);
            if (usage) {
              usage.source = 'banner';
              break;
            }
          }
        }
        return {
          generating: generating,
          composerReady: visible(input) && (Ops.composerReady ? Ops.composerReady(input) : true),
          captchaWidget: captchaWidget,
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
          await submitComposer(text);
          await waitForReply(before);
          return {
            platform: 'kimi',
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
          var title = '';
          if (args && args.title != null && String(args.title).trim()) {
            title = Ops.testTitle ? Ops.testTitle(args.title) : String(args.title).trim();
          }
          await ensureNewChat();
          await applyOptions(args);
          await waitForIdle();
          var before = turnCount();
          await submitComposer(text);
          var chatId = await Ops.waitFor(
            function () {
              var id = currentChatId();
              return id || null;
            },
            { timeoutMs: 120000, message: 'Kimi chatId timeout' }
          );
          await waitForReply(before);
          if (title) {
            var renamed = await renameViaApi(chatId, title);
            if (!renamed) await renameViaUi(chatId, title);
          }
          return {
            platform: 'kimi',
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
          var apiOk = await renameViaApi(chatId, title);
          if (!apiOk) {
            var uiOk = await renameViaUi(chatId, title);
            if (!uiOk) rpcErr('HOST_ERROR', 'Kimi rename unavailable for: ' + chatId);
          }
          return {
            platform: 'kimi',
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
          try {
            var apiOk = await deleteViaApi(chatId);
            if (apiOk) return { deleted: true, chatId: chatId };
          } catch (apiErr) {
            if (apiErr && apiErr.code === 'UNAUTHORIZED') throw apiErr;
            if (apiErr && apiErr.code && apiErr.code !== 'HOST_ERROR') throw apiErr;
          }
          var uiOk = await deleteViaUi(chatId);
          if (uiOk) return { deleted: true, chatId: chatId };
          rpcErr(
            'HOST_ERROR',
            'Kimi delete unavailable — ChatService/UI delete not found for: ' + chatId
          );
        } catch (err) {
          hostErr(err);
        }
      }
    }
  });
})();
