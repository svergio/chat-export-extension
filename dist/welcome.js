(() => {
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
    const u = raw && typeof raw === "object" ? raw : {};
    const skin = u.skin === "auto" || UI_SKINS.indexOf(u.skin) >= 0 ? u.skin : "auto";
    const scheme = UI_SCHEMES.indexOf(u.scheme) >= 0 ? u.scheme : "auto";
    const locale = UI_LOCALES.indexOf(u.locale) >= 0 ? u.locale : "auto";
    return { skin, scheme, locale };
  }
  function normalizeSchemaId(id) {
    const s = String(id || "").trim();
    if (EXPORT_SCHEMA_IDS.indexOf(s) >= 0) return s;
    return DEFAULT_EXPORT_SCHEMA_ID;
  }
  function normalizeExportSchemas(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const def = normalizeSchemaId(src.default);
    const byFormat = {};
    const bf = src.byFormat && typeof src.byFormat === "object" ? src.byFormat : {};
    for (let i = 0; i < EXPORT_FORMAT_IDS.length; i++) {
      const f = EXPORT_FORMAT_IDS[i];
      const v = bf[f];
      if (v == null || v === "" || v === "default") byFormat[f] = null;
      else byFormat[f] = normalizeSchemaId(v);
    }
    return { default: def, byFormat };
  }
  function normalizeSettings(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const platforms = {};
    for (let i = 0; i < PLATFORMS.length; i++) {
      const id = PLATFORMS[i];
      const v = s.platforms && typeof s.platforms === "object" ? s.platforms[id] : void 0;
      platforms[id] = v === false ? false : true;
    }
    const port = Number(s.port);
    const rpcRaw = Number(s.rpcTimeoutS);
    const host = typeof s.host === "string" && s.host.trim() ? s.host.trim() : DEFAULT_HOST;
    return {
      serverOn: !!s.serverOn,
      host,
      port: Number.isFinite(port) && port > 0 && port < 65536 ? Math.floor(port) : DEFAULT_PORT,
      apiKey: typeof s.apiKey === "string" ? s.apiKey : "",
      browserLabel: typeof s.browserLabel === "string" && s.browserLabel.trim() ? s.browserLabel.trim() : "Chrome",
      platforms,
      allowCreate: s.allowCreate === false ? false : true,
      allowDestructive: !!s.allowDestructive,
      allowProjects: s.allowProjects === false ? false : true,
      rpcTimeoutS: Number.isFinite(rpcRaw) && rpcRaw >= 5 && rpcRaw <= 600 ? Math.floor(rpcRaw) : 60,
      tosVersion: Number.isFinite(Number(s.tosVersion)) ? Number(s.tosVersion) : 0,
      faqVersion: Number.isFinite(Number(s.faqVersion)) ? Number(s.faqVersion) : 0,
      exportSchemas: normalizeExportSchemas(s.exportSchemas),
      saveFolder: {
        shiftMode: SHIFT_MODES.indexOf(s.saveFolder && s.saveFolder.shiftMode) >= 0 ? s.saveFolder.shiftMode : "rebind"
      },
      ui: normalizeUi(s.ui)
    };
  }
  function resolveUiScheme(scheme, prefersDark) {
    if (scheme === "light") return "light";
    if (scheme === "dark") return "dark";
    return prefersDark ? "dark" : "light";
  }
  function newBrowserId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return "b-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
    }
    const bytes = new Uint8Array(4);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < 4; i++) bytes[i] = Math.random() * 256 | 0;
    let hex = "";
    for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
    return "b-" + hex;
  }
  function settingsJson(settings) {
    return JSON.stringify(normalizeSettings(settings));
  }
  function settingsNeedRewrite(raw) {
    if (raw == null || typeof raw !== "object") return true;
    return JSON.stringify(raw) !== settingsJson(raw);
  }
  function loadStored() {
    return new Promise(function(resolve) {
      chrome.storage.local.get([STORAGE_KEYS.browserId, STORAGE_KEYS.settings], function(got) {
        let browserId = got && got[STORAGE_KEYS.browserId];
        if (typeof browserId !== "string" || !browserId) {
          browserId = newBrowserId();
          chrome.storage.local.set({ [STORAGE_KEYS.browserId]: browserId });
        }
        const raw = got && got[STORAGE_KEYS.settings];
        const settings = normalizeSettings(raw);
        if (settingsNeedRewrite(raw)) {
          chrome.storage.local.set({ [STORAGE_KEYS.settings]: settings });
        }
        resolve({
          browserId,
          settings
        });
      });
    });
  }

  // src/hostSkin.js
  function toolbarKindFromUrl(url) {
    if (!url) return "idle";
    try {
      const u = new URL(url);
      const host = (u.hostname || "").toLowerCase();
      const path = u.pathname || "";
      if (host === "grok.com" || host.endsWith(".grok.com")) return "grok";
      if (host === "chatgpt.com" || host === "chat.openai.com" || host.endsWith(".chatgpt.com")) {
        return "chatgpt";
      }
      if (host === "github.com" || host.endsWith(".github.com")) {
        if (path === "/" || /^\/copilot(?:\/|$)/i.test(path)) return "copilot";
        return "idle";
      }
      if (host === "x.com" || host === "twitter.com" || host.endsWith(".x.com") || host.endsWith(".twitter.com")) {
        if (/^\/i\/grok(?:\/|$)/i.test(path)) return "x";
        return "idle";
      }
      if (host === "claude.ai" || host.endsWith(".claude.ai")) return "claude";
      if (host === "chat.qwen.ai" || host.endsWith(".qwen.ai")) return "qwen";
      if (host === "chat.deepseek.com" || host.endsWith(".deepseek.com")) return "deepseek";
      if (host === "perplexity.ai" || host === "www.perplexity.ai" || host.endsWith(".perplexity.ai")) {
        return "perplexity";
      }
      if (host === "kimi.ai" || host === "www.kimi.ai" || host.endsWith(".kimi.ai") || host === "kimi.com" || host === "www.kimi.com" || host.endsWith(".kimi.com")) {
        return "kimi";
      }
      if (host === "chat.z.ai" || host.endsWith(".z.ai")) return "zai";
      if (host === "agent.minimax.io") return "minimax";
      if (host === "janitorai.com" || host === "www.janitorai.com" || host.endsWith(".janitorai.com")) {
        return "janitorai";
      }
    } catch (e) {
    }
    return "idle";
  }
  function toolbarKindToSkinId(kind) {
    if (!kind || kind === "idle") return null;
    if (kind === "x") return "grok-x";
    return kind;
  }

  // src/skinResolve.js
  var SKIN_AUTO_FALLBACK = "chatgpt";
  function resolvedSkinFromUrl(url) {
    const kind = toolbarKindFromUrl(url);
    const mapped = toolbarKindToSkinId(kind);
    const skin = mapped || SKIN_AUTO_FALLBACK;
    if (UI_SKINS.indexOf(skin) >= 0) return skin;
    return SKIN_AUTO_FALLBACK;
  }
  function dataSkinFromSettingAndUrl(uiSkin, url) {
    if (uiSkin === "auto") return resolvedSkinFromUrl(url);
    if (UI_SKINS.indexOf(uiSkin) >= 0) return uiSkin;
    return SKIN_AUTO_FALLBACK;
  }
  function tabUrl(tab) {
    return tab && typeof tab.url === "string" ? tab.url : "";
  }
  function queryActiveTabUrlFromNormalWindow() {
    return new Promise(function(resolve) {
      chrome.windows.getLastFocused({ windowTypes: ["normal"] }, function(win) {
        void chrome.runtime.lastError;
        const query = win && win.id != null ? { active: true, windowId: win.id } : { active: true, lastFocusedWindow: true };
        chrome.tabs.query(query, function(tabs) {
          void chrome.runtime.lastError;
          resolve(tabUrl(tabs && tabs[0]));
        });
      });
    });
  }
  function queryActiveTabUrlForFolder() {
    return queryActiveTabUrlFromNormalWindow();
  }
  async function resolveUiDataSkinForFolder(ui) {
    const setting = ui && ui.skin || "auto";
    if (setting !== "auto") return dataSkinFromSettingAndUrl(setting, "");
    const url = await queryActiveTabUrlForFolder();
    return resolvedSkinFromUrl(url);
  }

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
    } catch (e) {
      raw = "";
    }
    if (!raw && typeof navigator !== "undefined") {
      raw = String(navigator.language || navigator.userLanguage || "");
    }
    const low = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
    const parts = low.split("-").filter(Boolean);
    const primary = parts[0] || "";
    if (primary === "zh") {
      if (parts.some((p) => p === "hant" || p === "tw" || p === "hk" || p === "mo")) return "en";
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
    return function t2(key) {
      const k = String(key || "");
      if (Object.prototype.hasOwnProperty.call(pack, k) && pack[k] != null) return String(pack[k]);
      if (Object.prototype.hasOwnProperty.call(fallback, k) && fallback[k] != null) return String(fallback[k]);
      return k;
    };
  }

  // src/folder/store.js
  var DB_NAME = "chat-export-fs-ext";
  var STORE = "handles";
  var KEY = "default";
  function openDb() {
    return new Promise(function(resolve, reject) {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function() {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = function() {
        resolve(req.result);
      };
      req.onerror = function() {
        reject(req.error);
      };
    });
  }
  function tx(mode, fn) {
    return openDb().then(function(db) {
      return new Promise(function(resolve, reject) {
        const t2 = db.transaction(STORE, mode);
        const req = fn(t2.objectStore(STORE));
        t2.oncomplete = function() {
          db.close();
          resolve(req && req.result);
        };
        t2.onerror = t2.onabort = function() {
          db.close();
          reject(t2.error);
        };
      });
    });
  }
  function loadHandle() {
    return tx("readonly", function(s) {
      return s.get(KEY);
    }).then(function(h) {
      return h || null;
    });
  }
  function saveHandle(handle) {
    return tx("readwrite", function(s) {
      return s.put(handle, KEY);
    });
  }
  function canPickFolder() {
    const g = typeof globalThis !== "undefined" ? globalThis : self;
    return typeof g.showDirectoryPicker === "function";
  }
  function fsSupported() {
    return canPickFolder();
  }

  // src/welcome/main.js
  var titleEl = document.getElementById("title");
  var leadEl = document.getElementById("lead");
  var folderTitleEl = document.getElementById("folderTitle");
  var folderHintEl = document.getElementById("folderHint");
  var folderNoteEl = document.getElementById("folderNote");
  var queueNoteEl = document.getElementById("queueNote");
  var pickEl = document.getElementById("pick");
  var msgEl = document.getElementById("msg");
  var rateTitleEl = document.getElementById("rateTitle");
  var rateNoteEl = document.getElementById("rateNote");
  var rateLinkEl = document.getElementById("rateLink");
  var helpTitleEl = document.getElementById("helpTitle");
  var helpNoteEl = document.getElementById("helpNote");
  var discordLinkEl = document.getElementById("discordLink");
  var linksTitleEl = document.getElementById("linksTitle");
  var githubLinkEl = document.getElementById("githubLink");
  var issuesLinkEl = document.getElementById("issuesLink");
  var donateLinkEl = document.getElementById("donateLink");
  var noteEl = document.getElementById("note");
  var doneEl = document.getElementById("done");
  var t = createTranslator(resolveLocale("auto"));
  var busy = false;
  function fill(key, vars) {
    let s = t(key);
    for (const k in vars) s = s.replace("{" + k + "}", vars[k] == null ? "" : String(vars[k]));
    return s;
  }
  function say(text, tone) {
    msgEl.textContent = text || "";
    if (tone) msgEl.dataset.tone = tone;
    else delete msgEl.dataset.tone;
  }
  function sendBridge(action, extra) {
    return chrome.runtime.sendMessage(Object.assign({ type: "ce-bridge", action }, extra || {}));
  }
  function applyTheme(ui, dataSkin) {
    const root = document.documentElement;
    const scheme = resolveUiScheme(ui.scheme, matchMedia("(prefers-color-scheme: dark)").matches);
    root.lang = resolveLocale(ui.locale);
    root.dataset.skin = dataSkin || SKIN_AUTO_FALLBACK;
    root.dataset.scheme = scheme;
    root.style.colorScheme = scheme;
  }
  var REASON_KEYS = {
    permission: "onboarding.err.permission",
    "no-folder": "onboarding.err.noFolder",
    unsupported: "saveFolder.unsupported"
  };
  function reasonText(reason) {
    return t(REASON_KEYS[reason] || "onboarding.err.write");
  }
  function errorReason(e) {
    const n = e && e.name;
    if (n === "NotAllowedError" || n === "SecurityError") return "permission";
    if (n === "NotFoundError") return "no-folder";
    return "error";
  }
  function pickedText(name, res) {
    let s = fill("onboarding.picked", { name });
    const n = res && res.saved || 0;
    if (n === 1) s += " " + fill("folderPage.saved", { name });
    else if (n > 1) s += " " + fill("folderPage.savedMany", { count: n, name });
    return s;
  }
  async function onPick() {
    if (busy) return;
    busy = true;
    pickEl.disabled = true;
    say("");
    try {
      const handle = await showDirectoryPicker({ mode: "readwrite", id: "chat-export", startIn: "downloads" });
      const perm = await handle.requestPermission({ mode: "readwrite" });
      if (perm !== "granted") throw new DOMException("permission " + perm, "NotAllowedError");
      await saveHandle(handle);
      const res = await sendBridge("folderPicked", { allQueued: true }).catch(function() {
        return { ok: false, reason: "error" };
      });
      if (res && res.ok) {
        say(pickedText(handle.name, res), "ok");
      } else {
        const left = res && res.pending || 0;
        let s = pickedText(handle.name, res);
        if (left) s += " " + fill("onboarding.saveFailed", { count: left, reason: reasonText(res && res.reason) });
        else s += " " + reasonText(res && res.reason);
        say(s, "warn");
      }
    } catch (e) {
      if (e && e.name === "AbortError") say(t("folderPage.notPicked"), "warn");
      else say(reasonText(errorReason(e)), "danger");
    } finally {
      busy = false;
      pickEl.disabled = false;
    }
  }
  function onClose() {
    chrome.tabs.getCurrent().then(function(tab) {
      if (tab) chrome.tabs.remove(tab.id);
      else window.close();
    }).catch(function() {
      window.close();
    });
  }
  async function init() {
    const stored = await loadStored().catch(function() {
      return null;
    });
    const ui = stored && stored.settings && stored.settings.ui || {};
    t = createTranslator(resolveLocale(ui.locale));
    const dataSkin = await resolveUiDataSkinForFolder(ui).catch(function() {
      return null;
    });
    applyTheme(ui, dataSkin);
    document.title = t("onboarding.docTitle");
    titleEl.textContent = t("onboarding.title");
    leadEl.textContent = t("onboarding.lead");
    folderTitleEl.textContent = t("onboarding.stepFolder");
    folderHintEl.textContent = t("folderPage.hint");
    folderNoteEl.textContent = t("onboarding.folderNote");
    queueNoteEl.textContent = t("onboarding.queueNote");
    pickEl.textContent = t("folderPage.pick");
    rateTitleEl.textContent = t("onboarding.stepRate");
    rateNoteEl.textContent = t("onboarding.rateNote");
    rateLinkEl.textContent = t("onboarding.rateCta");
    helpTitleEl.textContent = t("onboarding.stepHelp");
    helpNoteEl.textContent = t("onboarding.helpNote");
    discordLinkEl.textContent = t("onboarding.helpCta");
    linksTitleEl.textContent = t("onboarding.linksTitle");
    githubLinkEl.textContent = t("onboarding.github");
    issuesLinkEl.textContent = t("onboarding.issues");
    donateLinkEl.textContent = t("onboarding.donate");
    noteEl.textContent = t("onboarding.note");
    doneEl.textContent = t("onboarding.done");
    doneEl.onclick = onClose;
    pickEl.onclick = onPick;
    if (!fsSupported()) {
      pickEl.disabled = true;
      say(t("saveFolder.unsupported"), "warn");
      return;
    }
    const existing = await loadHandle().catch(function() {
      return null;
    });
    if (existing) {
      say(t("label.saveFolder") + ": " + existing.name, "ok");
      return;
    }
    const q = await sendBridge("folderQueue").catch(function() {
      return null;
    });
    const n = q && q.ok && q.count || 0;
    if (n === 1) say(t("folderPage.pending"), "warn");
    else if (n > 1) say(fill("folderPage.pendingMany", { count: n }), "warn");
  }
  init().catch(function() {
  }).finally(function() {
    document.body.classList.add("is-ready");
  });
})();
