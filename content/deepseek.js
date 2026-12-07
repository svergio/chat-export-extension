(function () {
  'use strict';

  var CE = window.ChatExport;
  if (!CE || !CE.definePlatform) return;

  var Ops = CE.Ops || {};
  var capsCache = { key: '', data: null };

  function rpcErr(code, message) {
    throw new CE.RpcError(code, message);
  }

  function hostErr(err) {
    if (err && err.code && CE.RpcError && err instanceof CE.RpcError) throw err;
    rpcErr('HOST_ERROR', (err && err.message) || String(err || 'host error'));
  }

  function currentChatId() {
    var m = location.pathname.match(/\/a\/chat\/s\/([^/]+)/);
    return m ? m[1] : '';
  }

  function chatUrl(id) {
    return location.origin + '/a/chat/s/' + id;
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    return r.width > 12 && r.height > 12;
  }

  function labelOf(el) {
    return ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).replace(/\s+/g, ' ').trim();
  }

  function findComposerInput() {
    var nodes = document.querySelectorAll(
      'textarea.ds-scroll-area, textarea.ds-textarea__textarea, textarea[placeholder*="DeepSeek" i], textarea'
    );
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (visible(nodes[i])) return nodes[i];
    }
    return null;
  }

  function composerActionNodes(scope) {
    return scope.querySelectorAll('button, [role="button"], .ds-button, div[role="button"].ds-atom-button');
  }

  function isActionDisabled(btn) {
    if (!btn) return true;
    if (btn.disabled) return true;
    if (btn.getAttribute('aria-disabled') === 'true') return true;
    var cls = String(btn.className || '');
    if (/\bds-button--disabled\b/.test(cls)) return true;
    return false;
  }

  function findSendButton() {
    var input = findComposerInput();
    if (!input) return null;
    var shell = input.closest('._77cefa5, ._9996a53, [class*="ds-textarea"]') || input.parentElement;
    var scope = shell && shell.parentElement ? shell.parentElement : document;
    var btns = composerActionNodes(scope);
    var i;
    var best = null;
    for (i = 0; i < btns.length; i++) {
      if (!visible(btns[i])) continue;
      if (btns[i].closest('[data-chat-export], .chat-export-fmt, .chat-export-dl, .chat-export-menu')) continue;
      var cls = String(btns[i].className || '');
      var blob = labelOf(btns[i]);
      if (/отправ|send|submit/i.test(blob) && !isActionDisabled(btns[i])) return btns[i];
      if (/\bds-button--primary\b/.test(cls) && /\bds-button--circle\b/.test(cls) && !isActionDisabled(btns[i])) {
        return btns[i];
      }
      if (!best && /\bds-button--primary\b/.test(cls)) best = btns[i];
      if (!best && btns[i].querySelector('svg')) best = btns[i];
    }
    return best;
  }

  function findStopButton() {
    var scope = document;
    var input = findComposerInput();
    if (input) {
      var shell = input.closest('._77cefa5, ._9996a53, [class*="ds-textarea"]');
      if (shell && shell.parentElement) scope = shell.parentElement;
    }
    var btns = composerActionNodes(scope);
    var i;
    for (i = 0; i < btns.length; i++) {
      if (!visible(btns[i])) continue;
      if (btns[i].closest('[data-chat-export], .chat-export-fmt, .chat-export-dl, .chat-export-menu')) continue;
      var blob = labelOf(btns[i]);
      if (/stop|останов|прерв/i.test(blob)) return btns[i];
    }
    return null;
  }

  function findModeToggleRow() {
    var toggles = document.querySelectorAll('.ds-toggle-button');
    if (!toggles.length) return null;
    var last = null;
    var i;
    for (i = 0; i < toggles.length; i++) {
      if (visible(toggles[i])) last = toggles[i];
    }
    if (!last) return null;
    return last.closest('.ec4f5d61') || last.parentElement;
  }

  function findModePillButtons() {
    var row = findModeToggleRow();
    if (!row) return [];
    var nodes = row.querySelectorAll('.ds-toggle-button, button, [role="button"]');
    var out = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      if (nodes[i].closest('[data-chat-export-bar], [data-chat-export-menu]')) continue;
      out.push(nodes[i]);
    }
    return out;
  }

  var STATE_CLASS_RE = /(--(selected|disabled|active|loading|pressed|checked|open))$|^(active|selected|disabled|is-active|is-selected|is-open)$/;

  function statelessClass(el) {
    if (!el) return '';
    return String(el.className || '')
      .split(/\s+/)
      .filter(function (c) {
        return c && !STATE_CLASS_RE.test(c);
      })
      .join(' ');
  }

  function findComposerToolbar() {
    var input = findComposerInput();
    if (!input) return null;
    var modeRow = findModeToggleRow();
    var send = findSendButton();
    if (modeRow) {
      var toggles = modeRow.querySelectorAll('.ds-toggle-button');
      var anchor = toggles.length ? toggles[toggles.length - 1] : modeRow.lastElementChild;
      var cls = statelessClass(anchor);
      return {
        el: modeRow,
        insertAfter: anchor,
        nativeFrom: anchor,
        nativeClass: cls,
        nativeIconFrom: anchor,
        nativeIconClass: cls
      };
    }
    var shell = input.parentElement;
    var barRow = shell && shell.parentElement;
    if (barRow) {
      return {
        el: barRow,
        insertAfter: shell,
        beforeChild: send,
        nativeFrom: send || shell,
        nativeClass: statelessClass(send || shell),
        nativeIconFrom: null
      };
    }
    return null;
  }

  function active() {
    if (/sign_in|sign_up|forgot_password/i.test(location.pathname)) return false;
    return !!findComposerInput() || !!currentChatId();
  }

  function findTitle() {
    var id = currentChatId();
    if (id) {
      var links = document.querySelectorAll('a[href*="/a/chat/s/"]');
      var i;
      for (i = 0; i < links.length; i++) {
        var href = links[i].getAttribute('href') || '';
        if (href.indexOf(id) >= 0) {
          var t = (links[i].textContent || '').replace(/\s+/g, ' ').trim();
          if (t && t.length < 200) return t;
        }
      }
    }
    var t = document.title || '';
    t = t.replace(/\s*-\s*DeepSeek.*$/i, '').trim();
    return t || 'chat';
  }

  function findModel() {
    var pills = findModePillButtons();
    var i;
    for (i = 0; i < pills.length; i++) {
      var blob = labelOf(pills[i]);
      if (/deepseek|v3|r1|model/i.test(blob) && !/deepthink|search|мышлен|поиск/i.test(blob)) {
        return blob.slice(0, 80);
      }
    }
    return '';
  }

  function findUserMeta() {
    return { userName: '', userHandle: '', userEmail: '' };
  }

  function liveScroller() {
    var nodes = document.querySelectorAll('.ds-scroll-area');
    var i;
    for (i = nodes.length - 1; i >= 0; i--) {
      if (visible(nodes[i]) && nodes[i].scrollHeight > nodes[i].clientHeight + 40) return nodes[i];
    }
    var first = document.querySelector('.ds-message');
    if (first && CE.findOverflowScroller) return CE.findOverflowScroller(first);
    return nodes[0] || null;
  }

  function turnNodes() {
    var marked = document.querySelectorAll('.ds-message');
    if (marked.length) return marked;
    return document.querySelectorAll('[class*="ds-assistant-message"], [data-message-id]');
  }

  var turnKeySeq = 0;

  function turnKey(turn, i) {
    if (!turn) return '';
    var stamped = turn.getAttribute('data-ce-turn-id') || turn.getAttribute('data-ce-turn');
    if (stamped) return String(stamped);
    var id = turn.getAttribute('data-message-id') || turn.id || '';
    if (!id) {
      id = 'ce-' + (i != null ? i : turnNodes().length) + '-' + String(++turnKeySeq);
      try {
        turn.setAttribute('data-ce-turn-id', id);
      } catch (e) {}
    }
    return id;
  }

  function thinkTextFromDom(turn) {
    var nodes = turn.querySelectorAll('.ds-think-content');
    var parts = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      var t = (nodes[i].innerText || nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
      if (t) parts.push(t);
    }
    return parts.join('\n\n');
  }

  function roleOfTurn(turn) {
    if (turn.querySelector('.ds-assistant-message-main-content, .ds-markdown, .ds-think-content')) {
      return 'assistant';
    }
    return 'user';
  }

  function messageFromTurn(turn) {
    try {
      var role = roleOfTurn(turn);
      if (role === 'user') {
        var clone = turn.cloneNode(true);
        var rm = clone.querySelectorAll('.ds-assistant-message-main-content, .ds-think-content, .ds-markdown');
        var ri;
        for (ri = 0; ri < rm.length; ri++) rm[ri].remove();
        var ut = (clone.innerText || clone.textContent || '').trim();
        if (!ut) return null;
        return { role: 'user', roleTag: 'user', text: ut, links: CE.collectLinks(clone) };
      }
      var think = thinkTextFromDom(turn);
      var body = turn.querySelector('.ds-markdown') || turn.querySelector('.ds-assistant-message-main-content') || turn;
      var md = '';
      try {
        md = CE.htmlToMarkdown(body);
      } catch (e) {}
      if (!md) md = (body.innerText || body.textContent || '').trim();
      if (!md && !think) return null;
      if (think) {
        md = (md ? '### DeepThink\n\n' + think + '\n\n' + md : '### DeepThink\n\n' + think).trim();
      }
      return {
        role: 'assistant',
        roleTag: CE.modelFenceTag ? CE.modelFenceTag(findModel(), 'deepseek') : 'deepseek',
        text: md,
        links: CE.collectLinks(body),
        thinkingChars: think ? think.length : 0
      };
    } catch (err) {
      console.error('[chat-export]', err);
      return null;
    }
  }

  function isGenerating() {
    if (findStopButton()) return true;
    return !!Ops.findStopControl && !!Ops.findStopControl(document);
  }

  async function waitForIdle() {
    await Ops.waitFor(
      function () {
        return isGenerating() ? null : true;
      },
      { timeoutMs: 180000, message: 'DeepSeek idle timeout' }
    );
  }

  function bearerToken() {
    try {
      var raw = localStorage.getItem('userToken');
      if (!raw) return '';
      try {
        var p = JSON.parse(raw);
        return String((p && (p.token || p.value || p.accessToken)) || '').trim();
      } catch (e) {
        return String(raw).trim();
      }
    } catch (e2) {
      return '';
    }
  }

  async function apiFetch(path, opts) {
    opts = opts || {};
    var url = path.indexOf('/api/') === 0 ? path : '/api/v0' + path;
    var token = bearerToken();
    var headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(url, {
      method: opts.method || 'GET',
      credentials: 'include',
      headers: headers,
      body: opts.body
    });
  }

  async function readBiz(res, what) {
    if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', what + ' ' + res.status);
    var json;
    try {
      json = await res.json();
    } catch (e) {
      rpcErr('HOST_ERROR', what + ' invalid json ' + res.status);
    }
    if (json && json.code && json.data == null) {
      if (String(json.msg || '').toUpperCase().indexOf('TOKEN') >= 0) {
        rpcErr('UNAUTHORIZED', what + ' ' + (json.msg || 'token'));
      }
      rpcErr('HOST_ERROR', what + ' ' + (json.msg || json.code));
    }
    var envelope = json && json.data;
    if (!envelope) {
      if (!res.ok) await failFromResponse(res, what);
      return json;
    }
    if (envelope.biz_code !== 0) {
      var msg = envelope.biz_msg || 'biz ' + envelope.biz_code;
      if (res.status === 401 || res.status === 403 || envelope.biz_code === 401) {
        rpcErr('UNAUTHORIZED', msg);
      }
      rpcErr('HOST_ERROR', what + ' ' + msg);
    }
    return envelope.biz_data;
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

  function parseListCursor(raw) {
    if (!raw) return null;
    try {
      return JSON.parse(String(raw));
    } catch (e) {
      return null;
    }
  }

  function encodeListCursor(obj) {
    return JSON.stringify(obj);
  }

  function toListChat(row) {
    return {
      platform: 'deepseek',
      chatId: String(row.id),
      title: row.title || '',
      url: chatUrl(row.id),
      updatedAt: row.updated_at != null ? Ops.toIso(row.updated_at * 1000) : null,
      createdAt: null
    };
  }

  function listFromDom(query) {
    var links = document.querySelectorAll('a[href*="/a/chat/s/"]');
    var seen = {};
    var items = [];
    var i;
    for (i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      var m = href.match(/\/a\/chat\/s\/([^/?#]+)/);
      if (!m || seen[m[1]]) continue;
      seen[m[1]] = 1;
      var title = (links[i].textContent || '').replace(/\s+/g, ' ').trim();
      var chat = {
        platform: 'deepseek',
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

  function fragmentContent(frag) {
    if (!frag) return '';
    var c = frag.content;
    if (c == null) return '';
    if (typeof c === 'string') return c.trim();
    if (typeof c === 'object') {
      if (typeof c.text === 'string') return c.text.trim();
      if (typeof c.content === 'string') return c.content.trim();
    }
    return '';
  }

  function fragmentsByType(frags, type) {
    var out = [];
    var i;
    for (i = 0; i < (frags || []).length; i++) {
      if (frags[i] && String(frags[i].type || '').toUpperCase() === type) out.push(frags[i]);
    }
    return out;
  }

  function mapApiMessage(msg, modelName) {
    var role = String(msg.message_role || msg.role || '').toUpperCase();
    var frags = msg.fragments || [];
    if (role === 'USER' || role === 'HUMAN') {
      var req = fragmentsByType(frags, 'REQUEST');
      var text = req.length ? fragmentContent(req[0]) : '';
      if (!text) text = fragmentContent(frags[0]);
      if (!text) return null;
      return { role: 'user', roleTag: 'user', text: text, links: [] };
    }
    if (role !== 'ASSISTANT') return null;
    var thinkParts = [];
    var thinks = fragmentsByType(frags, 'THINK');
    var ti;
    for (ti = 0; ti < thinks.length; ti++) {
      var th = fragmentContent(thinks[ti]);
      if (th) thinkParts.push(th);
    }
    var bodyParts = [];
    var types = ['RESPONSE', 'TEMPLATE_RESPONSE'];
    var t;
    for (t = 0; t < types.length; t++) {
      var rows = fragmentsByType(frags, types[t]);
      var ri;
      for (ri = 0; ri < rows.length; ri++) {
        var bt = fragmentContent(rows[ri]);
        if (bt) bodyParts.push(bt);
      }
    }
    var sources = [];
    var files = [];
    var searchTypes = ['TOOL_SEARCH', 'SEARCH'];
    var st;
    for (st = 0; st < searchTypes.length; st++) {
      var searches = fragmentsByType(frags, searchTypes[st]);
      var si;
      for (si = 0; si < searches.length; si++) {
        var sc = searches[si].content || searches[si];
        var results = (sc && sc.results) || [];
        var rq;
        for (rq = 0; rq < results.length; rq++) {
          var sr = results[rq];
          var surl = (sr && (sr.url || sr.link)) || '';
          if (surl) sources.push({ title: (sr.title || surl).trim(), url: surl });
        }
      }
    }
    var opens = fragmentsByType(frags, 'TOOL_OPEN');
    var oi;
    for (oi = 0; oi < opens.length; oi++) {
      var oc = opens[oi].content || opens[oi];
      var ou = (oc.result && oc.result.url) || oc.url || '';
      var ot = (oc.result && oc.result.title) || oc.title || ou;
      if (ou) sources.push({ title: String(ot || ou).trim(), url: ou });
    }
    var fileFrags = fragmentsByType(frags, 'FILE');
    var fi;
    for (fi = 0; fi < fileFrags.length; fi++) {
      var fc = fileFrags[fi].content || fileFrags[fi];
      var flist = (fc && fc.files) || [];
      var fj;
      for (fj = 0; fj < flist.length; fj++) {
        if (flist[fj] && flist[fj].file_name) files.push(String(flist[fj].file_name));
      }
    }
    var answer = bodyParts.join('\n\n').trim();
    if (!answer && !thinkParts.length) return null;
    if (thinkParts.length) {
      answer = (answer ? '### DeepThink\n\n' + thinkParts.join('\n\n') + '\n\n' + answer : '### DeepThink\n\n' + thinkParts.join('\n\n')).trim();
    }
    if (files.length) {
      var fileLines = files.map(function (n) {
        return '[File: ' + n + ']';
      }).join('\n');
      answer = answer ? answer + '\n\n' + fileLines : fileLines;
    }
    var row = {
      role: 'assistant',
      roleTag: CE.modelFenceTag ? CE.modelFenceTag(modelName, 'deepseek') : 'deepseek',
      text: answer,
      links: []
    };
    if (thinkParts.length) row.thinkingChars = thinkParts.join('\n\n').length;
    if (sources.length && CE.dedupeSources) row.sources = CE.dedupeSources(sources);
    return row;
  }

  function orderedBranch(messages, leafId) {
    var byId = {};
    var i;
    for (i = 0; i < (messages || []).length; i++) {
      var m = messages[i];
      if (m && m.message_id) byId[m.message_id] = m;
    }
    var chain = [];
    var cur = leafId;
    var guard = 0;
    while (cur && byId[cur] && guard++ < 5000) {
      chain.push(byId[cur]);
      cur = byId[cur].parent_id || byId[cur].parent_message_id || '';
    }
    chain.reverse();
    return chain;
  }

  function mapHistoryMessagesAll(data) {
    var session = (data && data.chat_session) || {};
    var messages = (data && data.chat_messages) || [];
    var modelName = session.model_type || '';
    var kids = {};
    var i;
    for (i = 0; i < messages.length; i++) {
      var m = messages[i];
      if (!m || !m.message_id) continue;
      var parent = m.parent_id || m.parent_message_id || '';
      if (!kids[parent]) kids[parent] = [];
      kids[parent].push(m);
    }
    var out = [];
    var seen = {};
    function walk(id, branchIdx) {
      var list = kids[id] || [];
      var j;
      for (j = 0; j < list.length; j++) {
        var mid = list[j].message_id;
        if (!mid || seen[mid]) continue;
        seen[mid] = true;
        var row = mapApiMessage(list[j], modelName);
        if (row) {
          if (branchIdx > 0) row.text = '[branch ' + (branchIdx + 1) + ']\n\n' + row.text;
          out.push(row);
        }
        walk(mid, list.length > 1 ? j : branchIdx);
      }
    }
    walk('', 0);
    if (!out.length) return mapHistoryMessages(data, 'active');
    return {
      title: session.title || findTitle(),
      chatId: session.id || '',
      model: modelName,
      branch: 'all',
      messages: out
    };
  }

  function mapHistoryMessages(data, branchMode) {
    var session = (data && data.chat_session) || {};
    var messages = (data && data.chat_messages) || [];
    if (branchMode === 'all') return mapHistoryMessagesAll(data);
    var leaf =
      session.current_message_id ||
      (messages.length ? messages[messages.length - 1].message_id : '');
    var branch = orderedBranch(messages, leaf);
    var modelName = session.model_type || '';
    var out = [];
    for (var i = 0; i < branch.length; i++) {
      var row = mapApiMessage(branch[i], modelName);
      if (row) out.push(row);
    }
    return {
      title: session.title || findTitle(),
      chatId: session.id || '',
      model: modelName,
      branch: 'active',
      messages: out
    };
  }

  async function fetchHistory(chatId, branchMode) {
    var qs = new URLSearchParams({ chat_session_id: chatId });
    var res = await apiFetch('/chat/history_messages?' + qs.toString());
    var data = await readBiz(res, 'get');
    if (!data || !data.chat_messages) rpcErr('NOT_FOUND', 'conversation not found: ' + chatId);
    return mapHistoryMessages(data, branchMode);
  }

  async function sessionUser() {
    try {
      var res = await apiFetch('/users');
      if (!res.ok) return findUserMeta();
      var data = await readBiz(res, 'users');
      var u = (data && data.user) || data || {};
      return {
        userName: u.nickname || u.user_name || u.name || '',
        userHandle: u.user_id != null ? String(u.user_id) : '',
        userEmail: u.email || ''
      };
    } catch (e) {
      return findUserMeta();
    }
  }

  function capabilitiesCacheKey() {
    return (findModel() || '') + '|' + location.pathname;
  }

  function clearCapCache() {
    capsCache = { key: '', data: null };
  }

  function findFileInput() {
    var input = document.querySelector('input[type="file"]');
    return input || null;
  }

  function attachMeta() {
    var input = findFileInput();
    return {
      supported: !!input,
      multiple: !!(input && input.multiple),
      accept: input && input.getAttribute('accept') ? String(input.getAttribute('accept')).split(',') : []
    };
  }

  function isToggleSelected(btn) {
    return !!(btn && /\bds-toggle-button--selected\b/.test(String(btn.className || '')));
  }

  function findComposerToggle(matcher) {
    var pills = findModePillButtons();
    var i;
    for (i = 0; i < pills.length; i++) {
      if (matcher(labelOf(pills[i]))) return pills[i];
    }
    return null;
  }

  function deepThinkToggle() {
    return findComposerToggle(function (blob) {
      return /deepthink|глубок.*мышл|мышлен/i.test(blob);
    });
  }

  function searchToggle() {
    return findComposerToggle(function (blob) {
      return /search|умн.*поиск|поиск/i.test(blob) && !/deepthink|мышлен/i.test(blob);
    });
  }

  async function applyComposerToggle(btn, enable) {
    if (!btn) rpcErr('OPTION_NOT_FOUND', 'composer toggle missing');
    var on = isToggleSelected(btn);
    if (!!enable !== on) Ops.clickEl(btn);
    clearCapCache();
  }

  async function applyModelChoice(wanted) {
    var want = String(wanted || '').trim();
    if (!want) return;
    var wantId = Ops.normalizeId ? Ops.normalizeId(want) : want.toLowerCase();
    var pills = findModePillButtons();
    var i;
    for (i = 0; i < pills.length; i++) {
      var blob = labelOf(pills[i]);
      if (/deepthink|search|мышлен|поиск/i.test(blob)) continue;
      var id = Ops.normalizeId ? Ops.normalizeId(blob) : blob.toLowerCase();
      if (id === wantId || blob.toLowerCase().indexOf(want.toLowerCase()) >= 0) {
        if (!isToggleSelected(pills[i])) Ops.clickEl(pills[i]);
        clearCapCache();
        return;
      }
    }
    var cur = findModel();
    var curId = cur ? (Ops.normalizeId ? Ops.normalizeId(cur) : cur.toLowerCase()) : '';
    if (curId && (curId === wantId || curId.indexOf(wantId) >= 0 || wantId.indexOf(curId) >= 0)) return;
    if (wantId === 'default' || wantId === 'fast' || wantId === 'быстрый' || wantId === 'deepseek') return;
    if (wantId === 'expert' || wantId === 'vision' || wantId === 'эксперт' || wantId === 'распознавание') {
      rpcErr('OPTION_LOCKED', 'model: ' + want);
    }
    rpcErr('OPTION_NOT_FOUND', 'model: ' + want);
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
    if (args.model != null && String(args.model).trim()) await applyModelChoice(args.model);
    if (args.mode != null && String(args.mode).trim()) {
      var modeId = Ops.normalizeId ? Ops.normalizeId(args.mode) : String(args.mode).toLowerCase();
      if (modeId === 'deepthink' || modeId === 'think') await applyComposerToggle(deepThinkToggle(), true);
      else if (modeId === 'search') await applyComposerToggle(searchToggle(), true);
      else rpcErr('OPTION_NOT_FOUND', 'mode: ' + args.mode);
    }
    if (args.toggles && args.toggles.length) {
      var t;
      for (t = 0; t < args.toggles.length; t++) {
        var slug = Ops.normalizeId ? Ops.normalizeId(args.toggles[t]) : String(args.toggles[t]);
        if (slug === 'deepthink' || slug === 'think') await applyComposerToggle(deepThinkToggle(), true);
        else if (slug === 'search') await applyComposerToggle(searchToggle(), true);
        else rpcErr('OPTION_NOT_FOUND', 'toggle: ' + args.toggles[t]);
      }
    }
    if (args.files && args.files.length) await applyWireFiles(args.files);
    return {};
  }

  async function detectCapabilities() {
    var models = [];
    try {
      var res = await apiFetch('/client/settings');
      if (res.ok) {
        var data = await readBiz(res, 'settings');
        var features = (data && data.features) || (data && data.client_features) || [];
        var i;
        for (i = 0; i < features.length; i++) {
          if (features[i] && features[i].name === 'model_configs' && Array.isArray(features[i].value)) {
            var cfgs = features[i].value;
            var j;
            for (j = 0; j < cfgs.length; j++) {
              if (cfgs[j] && cfgs[j].enabled !== false && cfgs[j].model_type) {
                var locked = cfgs[j].enabled === false;
                models.push({
                  id: String(cfgs[j].model_type),
                  label: String(cfgs[j].model_type),
                  kind: 'model',
                  locked: locked
                });
              }
            }
          }
        }
      }
    } catch (e) {}
    var toggles = [];
    if (deepThinkToggle()) toggles.push({ id: 'deepthink', label: 'DeepThink', kind: 'toggle' });
    if (searchToggle()) toggles.push({ id: 'search', label: 'Search', kind: 'toggle' });
    var currentToggles = [];
    if (isToggleSelected(deepThinkToggle())) currentToggles.push('deepthink');
    if (isToggleSelected(searchToggle())) currentToggles.push('search');
    return {
      platform: 'deepseek',
      projectsSupported: false,
      models: models,
      modes: [],
      toggles: toggles,
      tools: [],
      attach: attachMeta(),
      current: {
        model: findModel() ? Ops.normalizeId(findModel()) : models[0] && models[0].id,
        toggles: currentToggles
      },
      detectedAt: new Date().toISOString()
    };
  }

  async function navigateToChat(chatId) {
    if (currentChatId() === chatId && visible(findComposerInput())) return;
    var path = '/a/chat/s/' + chatId;
    var target = location.origin + path;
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
        { timeoutMs: 4000, message: 'DeepSeek soft navigate timeout' }
      );
      softOk = location.pathname.indexOf('/a/chat/s/' + chatId) === 0;
    } catch (e) {}
    if (!softOk) {
      location.assign(target);
      await Ops.waitFor(
        function () {
          return currentChatId() === chatId && visible(findComposerInput()) ? true : null;
        },
        { timeoutMs: 30000, message: 'DeepSeek navigate timeout' }
      );
    }
  }

  async function submitComposer(text) {
    var ta = findComposerInput();
    if (!ta) rpcErr('HOST_ERROR', 'composer not found');
    if (Ops.fillEditable) Ops.fillEditable(ta, text);
    else {
      ta.focus();
      ta.value = text;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await Ops.sleep(80);
    var send = await Ops.waitFor(
      function () {
        var btn = findSendButton();
        return btn && !isActionDisabled(btn) ? btn : null;
      },
      { timeoutMs: 3000, message: 'DeepSeek send disabled' }
    ).catch(function () {
      return findSendButton();
    });
    if (send && !isActionDisabled(send)) {
      send.click();
      return;
    }
    if (Ops.dispatchEnter) Ops.dispatchEnter(ta);
    else {
      ta.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })
      );
    }
  }

  async function updateSessionTitle(chatId, title, opts) {
    var name = String(title || '').trim();
    if (!name || !chatId) return false;
    opts = opts || {};
    var softEmpty = opts.softEmpty !== false;
    var attempts = Math.max(1, opts.attempts || 1);
    var i;
    for (i = 0; i < attempts; i++) {
      var res = await apiFetch('/chat_session/update_title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_session_id: chatId, title: name })
      });
      try {
        await readBiz(res, 'rename');
        return true;
      } catch (err) {
        var msg = String((err && err.message) || err || '');
        var empty = /empty chat session|rename empty/i.test(msg);
        if (empty && softEmpty) {
          if (i + 1 < attempts) {
            await Ops.sleep(900 + i * 400);
            continue;
          }
          return false;
        }
        throw err;
      }
    }
    return false;
  }

  function findNewChatControl() {
    var nodes = document.querySelectorAll('button, [role="button"], a, [tabindex]');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!visible(nodes[i])) continue;
      var blob = labelOf(nodes[i]);
      if (/^новый чат$|^new chat$/i.test(blob)) return nodes[i];
    }
    return null;
  }

  async function ensureHomeComposer() {
    if (location.pathname === '/' && visible(findComposerInput()) && !currentChatId()) return;
    var neu = findNewChatControl();
    if (neu) neu.click();
    else if (Ops.softNavigate) Ops.softNavigate('/');
    else {
      history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    try {
      await Ops.waitFor(
        function () {
          return location.pathname === '/' && visible(findComposerInput()) && !currentChatId() ? true : null;
        },
        { timeoutMs: 8000, message: 'DeepSeek home soft timeout' }
      );
      return;
    } catch (e) {}
    // Hard nav is last resort: it drops the extension message port mid-RPC.
    location.assign(location.origin + '/');
    await Ops.waitFor(
      function () {
        return location.pathname === '/' && visible(findComposerInput()) ? true : null;
      },
      { timeoutMs: 30000, message: 'DeepSeek home timeout' }
    );
  }

  function turnCount() {
    return turnNodes().length;
  }

  async function waitForReply(beforeTurns) {
    await Ops.waitFor(
      function () {
        if (isGenerating()) return null;
        if (turnCount() > beforeTurns) return true;
        return null;
      },
      { timeoutMs: 180000, message: 'DeepSeek reply timeout' }
    );
    await waitForIdle();
  }

  async function exportDataFromApi() {
    var chatId = currentChatId();
    if (!chatId) return null;
    try {
      var hist = await fetchHistory(chatId);
      if (!hist.messages || !hist.messages.length) return null;
      var u = await sessionUser();
      return {
        title: hist.title || findTitle(),
        chatId: chatId,
        model: hist.model || findModel(),
        userName: u.userName,
        userHandle: u.userHandle,
        userEmail: u.userEmail,
        messages: hist.messages
      };
    } catch (e) {
      return null;
    }
  }

  async function getChatPayload(chatId, branchMode) {
    var hist = await fetchHistory(chatId, branchMode);
    var u = await sessionUser();
    return {
      platform: 'deepseek',
      url: chatId === currentChatId() ? location.href : chatUrl(chatId),
      chatId: chatId,
      title: hist.title || '',
      model: hist.model || '',
      userName: u.userName,
      userHandle: u.userHandle,
      userEmail: u.userEmail,
      branch: hist.branch || (branchMode === 'all' ? 'all' : 'active'),
      messages: hist.messages
    };
  }

  async function createSession() {
    var res = await apiFetch('/chat_session/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    var data = await readBiz(res, 'create');
    var session = (data && data.chat_session) || (data && data.session) || data;
    if (!session || !session.id) rpcErr('HOST_ERROR', 'create session id missing');
    return String(session.id);
  }

  CE.definePlatform({
    id: 'deepseek',
    modifier: 'deepseek',
    fenceTag: 'deepseek',
    composer: findComposerToolbar,
    active: active,
    exportData: exportDataFromApi,
    chatId: currentChatId,
    title: findTitle,
    model: findModel,
    user: findUserMeta,
    scroller: liveScroller,
    turns: turnNodes,
    turnKey: turnKey,
    capture: messageFromTurn,
    ops: {
      list: async function (args) {
        try {
          var limit = Ops.clampLimit(args && args.limit);
          var cursor = parseListCursor(args && args.cursor);
          var query = {
            count: String(Math.max(limit, 20))
          };
          if (cursor && cursor.mode === 'lte') {
            query['lte_cursor.pinned'] = cursor.pinned ? 'true' : 'false';
            query['lte_cursor.updated_at'] = String(cursor.updated_at != null ? cursor.updated_at : 0);
          } else {
            query['gte_cursor.pinned'] = cursor && cursor.pinned ? 'true' : 'false';
            query['gte_cursor.updated_at'] = String(
              cursor && cursor.updated_at != null ? cursor.updated_at : 0
            );
          }
          var qs = new URLSearchParams(query);
          var res = await apiFetch('/chat_session/fetch_page?' + qs.toString());
          if (res.status === 401 || res.status === 403) rpcErr('UNAUTHORIZED', 'list ' + res.status);
          var data = await readBiz(res, 'list');
          var raw = (data && data.chat_sessions) || [];
          var items = [];
          var i;
          for (i = 0; i < raw.length && items.length < limit; i++) {
            if (!raw[i] || !raw[i].id) continue;
            var chat = toListChat(raw[i]);
            if (Ops.matchQuery && !Ops.matchQuery(chat.title, args && args.query)) continue;
            items.push(chat);
          }
          var nextCursor = null;
          if (data && data.has_more && raw.length) {
            var last = raw[raw.length - 1];
            nextCursor = encodeListCursor({
              pinned: !!last.pinned,
              updated_at: last.updated_at,
              mode: 'lte'
            });
          }
          return { items: items, nextCursor: nextCursor };
        } catch (err) {
          if (err && err.code && err.code !== 'HOST_ERROR') throw err;
          var domItems = listFromDom(args && args.query).slice(0, Ops.clampLimit(args && args.limit));
          return { items: domItems, nextCursor: null };
        }
      },
      get: async function (args, ctx) {
        try {
          var branchMode = args && args.branch === 'all' ? 'all' : 'active';
          var chatId = args && args.chatId ? String(args.chatId) : '';
          if (!chatId) {
            var exported = await exportDataFromApi();
            if (exported && exported.messages && exported.messages.length) {
              return Object.assign({ platform: 'deepseek', url: location.href }, exported);
            }
            if (ctx && typeof ctx.getData === 'function') {
              var live = await ctx.getData();
              return Object.assign({ platform: 'deepseek', url: location.href }, live || {});
            }
            rpcErr('BAD_REQUEST', 'chatId required');
          }
          try {
            return await getChatPayload(chatId, branchMode);
          } catch (apiErr) {
            if (apiErr && apiErr.code === 'NOT_FOUND') throw apiErr;
            if (apiErr && apiErr.code === 'UNAUTHORIZED') throw apiErr;
            if (chatId === currentChatId() && ctx && typeof ctx.getData === 'function') {
              var onPage = await ctx.getData();
              return Object.assign({ platform: 'deepseek', url: location.href, chatId: chatId }, onPage || {});
            }
            throw apiErr;
          }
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
            platform: 'deepseek',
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
          // Prefer API session id first — home-composer create often races rename on empty WIP.
          var chatId = '';
          try {
            chatId = await createSession();
            if (Ops.softNavigate) Ops.softNavigate(chatUrl(chatId));
            else {
              history.pushState({}, '', chatUrl(chatId));
              window.dispatchEvent(new PopStateEvent('popstate'));
            }
            await Ops.waitFor(
              function () {
                return currentChatId() === chatId && visible(findComposerInput()) ? true : null;
              },
              { timeoutMs: 20000, message: 'DeepSeek navigate after create timeout' }
            );
          } catch (createApiErr) {
            await ensureHomeComposer();
          }
          await applyOptions(args);
          await waitForIdle();
          var before = turnCount();
          await submitComposer(text);
          await waitForReply(before);
          await Ops.waitFor(
            function () {
              return currentChatId() || chatId || null;
            },
            { timeoutMs: 30000, message: 'DeepSeek chat id timeout' }
          );
          chatId = currentChatId() || chatId;
          if (!chatId) rpcErr('HOST_ERROR', 'DeepSeek chat id missing after create');
          // Host rejects rename on empty/WIP sessions — retry after first reply, never fail create.
          if (title) await updateSessionTitle(chatId, title, { softEmpty: true, attempts: 5 });
          return {
            platform: 'deepseek',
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
          var ok = await updateSessionTitle(chatId, title, { softEmpty: true, attempts: 4 });
          if (!ok) rpcErr('HOST_ERROR', 'rename empty chat session');
          return {
            platform: 'deepseek',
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
          var res = await apiFetch('/chat_session/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_session_ids: [chatId] })
          });
          await readBiz(res, 'delete');
          return { deleted: true, chatId: chatId };
        } catch (err) {
          hostErr(err);
        }
      }
    }
  });
})();
