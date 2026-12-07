export const TOS_VERSION = 1;

export const FAQ_VERSION = 2;

export const DEFAULT_HOST = '127.0.0.1';

export const DEFAULT_PORT = 8765;

export const WS_PATH = '/ws';

export const PLATFORMS = Object.freeze([
  'chatgpt',
  'grok',
  'grok-x',
  'copilot',
  'claude',
  'qwen',
  'deepseek',
  'perplexity',
  'kimi',
  'zai',
  'minimax',
  'janitorai'
]);

/** Extension bar-only ids — not in protocol / MCP wire hello. (empty: JanitorAI is MCP-admitted) */
export const EXTENSION_ONLY_PLATFORMS = Object.freeze([]);

export const UI_SKINS = Object.freeze([
  'chatgpt',
  'grok',
  'grok-x',
  'copilot',
  'claude',
  'qwen',
  'deepseek',
  'perplexity',
  'kimi',
  'zai',
  'minimax',
  'janitorai'
]);

export const UI_SCHEMES = Object.freeze(['auto', 'light', 'dark']);

export const UI_LOCALES = Object.freeze(['auto', 'en', 'ru', 'zh_CN', 'es']);

export const EXPORT_FORMAT_IDS = Object.freeze(['md', 'yaml', 'json', 'html', 'pdf']);

export const EXPORT_SCHEMA_IDS = Object.freeze(['chat-export/1', 'sharegpt/1']);

export const DEFAULT_EXPORT_SCHEMA_ID = 'chat-export/1';

export const SHIFT_MODES = Object.freeze(['rebind', 'saveAs']);

export const STORAGE_KEYS = Object.freeze({
  browserId: 'ce.browserId',
  settings: 'ce.settings',
  status: 'ce.bridgeStatus'
});

export const DEFAULT_SETTINGS = Object.freeze({
  serverOn: false,
  host: DEFAULT_HOST,
  port: DEFAULT_PORT,
  apiKey: '',
  browserLabel: 'Chrome',
  platforms: Object.freeze({
    chatgpt: true,
    grok: true,
    'grok-x': true,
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
  saveFolder: Object.freeze({ shiftMode: 'rebind' }),
  ui: Object.freeze({
    skin: 'auto',
    scheme: 'auto',
    locale: 'auto'
  })
});

function normalizeUi(raw) {
  const u = raw && typeof raw === 'object' ? raw : {};
  const skin =
    u.skin === 'auto' || UI_SKINS.indexOf(u.skin) >= 0 ? u.skin : 'auto';
  const scheme = UI_SCHEMES.indexOf(u.scheme) >= 0 ? u.scheme : 'auto';
  const locale = UI_LOCALES.indexOf(u.locale) >= 0 ? u.locale : 'auto';
  return { skin: skin, scheme: scheme, locale: locale };
}

function normalizeSchemaId(id) {
  const s = String(id || '').trim();
  if (EXPORT_SCHEMA_IDS.indexOf(s) >= 0) return s;
  return DEFAULT_EXPORT_SCHEMA_ID;
}

export function normalizeExportSchemas(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const def = normalizeSchemaId(src.default);
  const byFormat = {};
  const bf = src.byFormat && typeof src.byFormat === 'object' ? src.byFormat : {};
  for (let i = 0; i < EXPORT_FORMAT_IDS.length; i++) {
    const f = EXPORT_FORMAT_IDS[i];
    const v = bf[f];
    if (v == null || v === '' || v === 'default') byFormat[f] = null;
    else byFormat[f] = normalizeSchemaId(v);
  }
  return { default: def, byFormat: byFormat };
}

export function effectiveSchemaForFormat(exportSchemas, format, overrideSchema) {
  if (overrideSchema) return normalizeSchemaId(overrideSchema);
  const es = normalizeExportSchemas(exportSchemas);
  const f = String(format || '');
  if (es.byFormat[f]) return es.byFormat[f];
  return es.default;
}

export function normalizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const platforms = {};
  for (let i = 0; i < PLATFORMS.length; i++) {
    const id = PLATFORMS[i];
    const v = s.platforms && typeof s.platforms === 'object' ? s.platforms[id] : undefined;
    platforms[id] = v === false ? false : true;
  }
  const port = Number(s.port);
  const rpcRaw = Number(s.rpcTimeoutS);
  const host =
    typeof s.host === 'string' && s.host.trim() ? s.host.trim() : DEFAULT_HOST;
  return {
    serverOn: !!s.serverOn,
    host: host,
    port: Number.isFinite(port) && port > 0 && port < 65536 ? Math.floor(port) : DEFAULT_PORT,
    apiKey: typeof s.apiKey === 'string' ? s.apiKey : '',
    browserLabel: typeof s.browserLabel === 'string' && s.browserLabel.trim() ? s.browserLabel.trim() : 'Chrome',
    platforms: platforms,
    allowCreate: s.allowCreate === false ? false : true,
    allowDestructive: !!s.allowDestructive,
    allowProjects: s.allowProjects === false ? false : true,
    rpcTimeoutS:
      Number.isFinite(rpcRaw) && rpcRaw >= 5 && rpcRaw <= 600 ? Math.floor(rpcRaw) : 60,
    tosVersion: Number.isFinite(Number(s.tosVersion)) ? Number(s.tosVersion) : 0,
    faqVersion: Number.isFinite(Number(s.faqVersion)) ? Number(s.faqVersion) : 0,
    exportSchemas: normalizeExportSchemas(s.exportSchemas),
    saveFolder: {
      shiftMode:
        SHIFT_MODES.indexOf(s.saveFolder && s.saveFolder.shiftMode) >= 0
          ? s.saveFolder.shiftMode
          : 'rebind'
    },
    ui: normalizeUi(s.ui)
  };
}

export function resolveUiScheme(scheme, prefersDark) {
  if (scheme === 'light') return 'light';
  if (scheme === 'dark') return 'dark';
  return prefersDark ? 'dark' : 'light';
}

export function hasTosConsent(settings) {
  const s = normalizeSettings(settings);
  return s.tosVersion === TOS_VERSION;
}

export function hasFaqConsent(settings) {
  const s = normalizeSettings(settings);
  return s.faqVersion === FAQ_VERSION;
}

export function canEnableBridge(settings) {
  const s = normalizeSettings(settings);
  return hasTosConsent(s) && hasFaqConsent(s) && !!s.apiKey.trim();
}

export function platformsEnabledList(settings) {
  const s = normalizeSettings(settings);
  const out = [];
  for (let i = 0; i < PLATFORMS.length; i++) {
    const id = PLATFORMS[i];
    if (s.platforms[id] !== false) out.push(id);
  }
  return out;
}

export function isWirePlatform(platformId) {
  return EXTENSION_ONLY_PLATFORMS.indexOf(platformId) === -1;
}

export function platformsEnabledForWire(settings) {
  return platformsEnabledList(settings).filter(isWirePlatform);
}

export function isPlatformEnabledIn(settings, platformId) {
  const s = normalizeSettings(settings);
  return s.platforms[platformId] !== false;
}

export function wsUrl(host, port) {
  if (port === undefined) {
    port = host;
    host = DEFAULT_HOST;
  }
  const h = typeof host === 'string' && host.trim() ? host.trim() : DEFAULT_HOST;
  const p = Number(port);
  const safe = Number.isFinite(p) && p > 0 ? Math.floor(p) : DEFAULT_PORT;
  return 'ws://' + h + ':' + safe + WS_PATH;
}

export function newBrowserId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return 'b-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  }
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 4; i++) bytes[i] = (Math.random() * 256) | 0;
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return 'b-' + hex;
}

/** Extension-owned key (not minted by the server). */
export function generateApiKey() {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = (Math.random() * 256) | 0;
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return 'ceb_' + hex;
}

export function enrollUrl(host, port) {
  if (port === undefined) {
    port = host;
    host = DEFAULT_HOST;
  }
  const h = typeof host === 'string' && host.trim() ? host.trim() : DEFAULT_HOST;
  const p = Number(port);
  const safe = Number.isFinite(p) && p > 0 ? Math.floor(p) : DEFAULT_PORT;
  return 'http://' + h + ':' + safe + '/enroll';
}

export function mergeSettingsPatch(existing, patch) {
  const base = existing && typeof existing === 'object' ? existing : {};
  const p = patch && typeof patch === 'object' ? patch : {};
  const merged = Object.assign({}, base, p);
  if (base.ui || p.ui) {
    merged.ui = Object.assign({}, base.ui || {}, p.ui || {});
  }
  if (base.platforms || p.platforms) {
    merged.platforms = Object.assign({}, base.platforms || {}, p.platforms || {});
  }
  if (base.exportSchemas || p.exportSchemas) {
    const be = base.exportSchemas && typeof base.exportSchemas === 'object' ? base.exportSchemas : {};
    const pe = p.exportSchemas && typeof p.exportSchemas === 'object' ? p.exportSchemas : {};
    merged.exportSchemas = Object.assign({}, be, pe);
    if (be.byFormat || pe.byFormat) {
      merged.exportSchemas.byFormat = Object.assign({}, be.byFormat || {}, pe.byFormat || {});
    }
  }
  if (base.saveFolder || p.saveFolder) {
    merged.saveFolder = Object.assign({}, base.saveFolder || {}, p.saveFolder || {});
  }
  const prevTos = Number(base.tosVersion);
  const nextTos = Number(merged.tosVersion);
  if (Number.isFinite(prevTos) && prevTos > 0 && (!Number.isFinite(nextTos) || nextTos < prevTos)) {
    merged.tosVersion = prevTos;
  }
  const prevFaq = Number(base.faqVersion);
  const nextFaq = Number(merged.faqVersion);
  if (Number.isFinite(prevFaq) && prevFaq > 0 && (!Number.isFinite(nextFaq) || nextFaq < prevFaq)) {
    merged.faqVersion = prevFaq;
  }
  return merged;
}

export function settingsJson(settings) {
  return JSON.stringify(normalizeSettings(settings));
}

export function settingsNeedRewrite(raw) {
  if (raw == null || typeof raw !== 'object') return true;
  return JSON.stringify(raw) !== settingsJson(raw);
}

export function reconcileSavedSettings(sent, saved) {
  const want = normalizeSettings(sent);
  const got = normalizeSettings(saved);
  if (want.tosVersion > 0 && got.tosVersion < want.tosVersion) {
    got.tosVersion = want.tosVersion;
  }
  if (want.faqVersion > 0 && got.faqVersion < want.faqVersion) {
    got.faqVersion = want.faqVersion;
  }
  return got;
}

/**
 * When the popup is mid-edit on a draft field, ignore storage echoes that would
 * overwrite the typed value (bridge/status writes to ce.settings while typing).
 * @param {object} local current React/Preact settings state
 * @param {object} incoming raw settings from chrome.storage.onChanged
 * @param {string|null|undefined} editingField e.g. 'browserLabel' | 'host' | 'port'
 */
export function applyStorageSettingsWhileEditing(local, incoming, editingField) {
  const next = normalizeSettings(incoming);
  if (!editingField || !local || typeof local !== 'object') return next;
  if (!Object.prototype.hasOwnProperty.call(local, editingField)) return next;
  next[editingField] = local[editingField];
  return next;
}

export function persistSaveFailed(res) {
  return !res || res.ok !== true || !res.settings;
}

/**
 * @returns {Promise<{ browserId: string, settings: ReturnType<typeof normalizeSettings> }>}
 */
export function loadStored() {
  return new Promise(function (resolve) {
    chrome.storage.local.get([STORAGE_KEYS.browserId, STORAGE_KEYS.settings], function (got) {
      let browserId = got && got[STORAGE_KEYS.browserId];
      if (typeof browserId !== 'string' || !browserId) {
        browserId = newBrowserId();
        chrome.storage.local.set({ [STORAGE_KEYS.browserId]: browserId });
      }
      const raw = got && got[STORAGE_KEYS.settings];
      const settings = normalizeSettings(raw);
      if (settingsNeedRewrite(raw)) {
        chrome.storage.local.set({ [STORAGE_KEYS.settings]: settings });
      }
      resolve({
        browserId: browserId,
        settings: settings
      });
    });
  });
}

export function saveSettings(settings) {
  return new Promise(function (resolve) {
    chrome.storage.local.get([STORAGE_KEYS.settings], function (got) {
      const existing = got && got[STORAGE_KEYS.settings];
      const merged = mergeSettingsPatch(existing, settings);
      const next = normalizeSettings(merged);
      chrome.storage.local.set({ [STORAGE_KEYS.settings]: next }, function () {
        resolve(next);
      });
    });
  });
}

export function setBridgeStatus(status) {
  return new Promise(function (resolve) {
    chrome.storage.local.set({ [STORAGE_KEYS.status]: status }, function () {
      resolve(status);
    });
  });
}

export function getBridgeStatus() {
  return new Promise(function (resolve) {
    chrome.storage.local.get([STORAGE_KEYS.status], function (got) {
      resolve((got && got[STORAGE_KEYS.status]) || { state: 'offline', detail: '' });
    });
  });
}
