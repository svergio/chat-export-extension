import { h, Fragment, render } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  TOS_VERSION,
  FAQ_VERSION,
  PLATFORMS,
  DEFAULT_SETTINGS,
  EXPORT_FORMAT_IDS,
  EXPORT_SCHEMA_IDS,
  SHIFT_MODES,
  hasTosConsent,
  hasFaqConsent,
  normalizeSettings,
  normalizeExportSchemas,
  persistSaveFailed,
  reconcileSavedSettings,
  resolveUiScheme,
  applyStorageSettingsWhileEditing,
  STORAGE_KEYS
} from '../settings.js';
import { createTranslator, faqKeys, tosKeys, resolveLocale } from '../i18n/index.js';
import {
  SKIN_OPTIONS,
  SCHEME_OPTIONS,
  LOCALE_OPTIONS,
  PLATFORM_ICONS,
  IconChevron
} from './skin-icons.jsx';
import { resolveUiDataSkinForPopup, SKIN_AUTO_FALLBACK } from '../skinResolve.js';
import { loadHandle } from '../folder/store.js';
import { gatewayFieldsDisabled, maskToken, pingOkDetail } from './gateway-ui.js';

const ISSUES_URL = 'https://github.com/svergio/chat-export-extension/issues';
const DONATE_URL = 'https://www.donationalerts.com/r/svwergio_mel';
const LANG_PILL_SHORT = Object.freeze({ en: 'EN', ru: 'RU', zh_CN: '中文', es: 'ES' });

function renderWithIssuesLink(text) {
  const s = String(text || '');
  const idx = s.indexOf(ISSUES_URL);
  if (idx < 0) return s;
  const before = s.slice(0, idx);
  const after = s.slice(idx + ISSUES_URL.length);
  return [
    before,
    <a class="ce-link" href={ISSUES_URL} target="_blank" rel="noreferrer">
      {ISSUES_URL}
    </a>,
    after
  ];
}

function statusState(status) {
  return (status && status.state) || 'offline';
}

function statusTone(status) {
  const state = statusState(status);
  if (state === 'connected') return 'ok';
  if (state === 'connecting') return 'warn';
  if (state === 'auth_failed') return 'danger';
  return 'muted';
}

function sendBridge(action, extra) {
  return new Promise(function (resolve) {
    try {
      if (!chrome.runtime || !chrome.runtime.id || !chrome.runtime.sendMessage) {
        resolve({ ok: false, reason: 'no-runtime' });
        return;
      }
      chrome.runtime.sendMessage(Object.assign({ type: 'ce-bridge', action: action }, extra || {}), function (res) {
        try {
          void chrome.runtime.lastError;
        } catch (eLast) {
          /* invalidated */
        }
        resolve(res || { ok: false });
      });
    } catch (eSend) {
      resolve({ ok: false, reason: 'no-runtime' });
    }
  });
}

function usePrefersDark() {
  const [dark, setDark] = useState(function () {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(function () {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    function onChange(ev) {
      setDark(!!ev.matches);
    }
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    setDark(!!mq.matches);
    return function () {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, []);
  return dark;
}

function applyDocumentTheme(dataSkin, scheme, prefersDark) {
  const resolved = resolveUiScheme(scheme, prefersDark);
  const root = document.documentElement;
  root.dataset.skin = dataSkin || SKIN_AUTO_FALLBACK;
  root.dataset.scheme = resolved;
  root.style.colorScheme = resolved;
}

function Switch({ on, disabled, onClick, label, onLabel, offLabel }) {
  return (
    <button
      type="button"
      class={'ce-switch' + (on ? ' is-on' : '')}
      disabled={disabled}
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
    >
      <span class="ce-switch-track" aria-hidden="true">
        <span class="ce-switch-knob" />
      </span>
      <span class="ce-switch-label">{on ? onLabel : offLabel}</span>
    </button>
  );
}

function SelectMenu({ label, valueLabel, leading, open, setOpen, disabled, children, ariaLabel }) {
  const rootRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    function onDoc(ev) {
      if (rootRef.current && !rootRef.current.contains(ev.target)) setOpen(false);
    }
    function onKey(ev) {
      if (ev.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDoc, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, setOpen]);

  return (
    <div class="ce-row ce-select-row" ref={rootRef}>
      <span>{label}</span>
      <div class={'ce-select' + (open ? ' is-open' : '')}>
        <button
          type="button"
          class="ce-select-btn"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open ? 'true' : 'false'}
          aria-label={ariaLabel || label}
          onClick={() => setOpen(!open)}
        >
          {leading ? <span class="ce-select-leading">{leading}</span> : null}
          <span class="ce-select-value">{valueLabel}</span>
          <IconChevron size={12} />
        </button>
        {open ? (
          <div class="ce-select-menu" role="listbox" aria-label={ariaLabel || label}>
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function StatusDot({ status, label }) {
  const tone = statusTone(status);
  const detail = status && status.detail ? String(status.detail) : '';
  const title = detail ? label + ' — ' + detail : label;
  return (
    <span
      class={'ce-dot ce-dot--' + tone}
      role="status"
      aria-label={label}
      title={title}
    />
  );
}

function ToneLine({ tone, text }) {
  if (!text) return null;
  return <p class={'ce-tone ce-tone--' + (tone || 'muted')}>{text}</p>;
}

function IconFolder({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2 4.5A1.5 1.5 0 0 1 3.5 3H6l1.5 1.5H12.5A1.5 1.5 0 0 1 14 6v6.5A1.5 1.5 0 0 1 12.5 14h-9A1.5 1.5 0 0 1 2 12.5v-8Z"
        stroke="currentColor"
        stroke-width="1.25"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function IconRotate({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M13.5 8A5.5 5.5 0 1 1 11 3.6"
        stroke="currentColor"
        stroke-width="1.35"
        stroke-linecap="round"
      />
      <path
        d="M11 1.75v3h3"
        stroke="currentColor"
        stroke-width="1.35"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function IconCopy({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect
        x="5.5"
        y="5.5"
        width="7"
        height="8"
        rx="1.25"
        stroke="currentColor"
        stroke-width="1.25"
      />
      <path
        d="M10.5 5.5V4.25A1.25 1.25 0 0 0 9.25 3H4.25A1.25 1.25 0 0 0 3 4.25v7A1.25 1.25 0 0 0 4.25 12.5H5.5"
        stroke="currentColor"
        stroke-width="1.25"
        stroke-linecap="round"
      />
    </svg>
  );
}

function IconUpdateConfig({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 9.75V3.25"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
      />
      <path
        d="M5.4 5.5 8 2.9l2.6 2.6"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M3.25 9.25v2.5A1.5 1.5 0 0 0 4.75 13.25h6.5a1.5 1.5 0 0 0 1.5-1.5v-2.5"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
      />
    </svg>
  );
}

function IconPing({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="1.35" fill="currentColor" />
      <path
        d="M4.6 4.6a4.8 4.8 0 0 1 6.8 0"
        stroke="currentColor"
        stroke-width="1.25"
        stroke-linecap="round"
      />
      <path
        d="M2.8 2.8a7.35 7.35 0 0 1 10.4 0"
        stroke="currentColor"
        stroke-width="1.25"
        stroke-linecap="round"
      />
      <path
        d="M4.6 11.4a4.8 4.8 0 0 0 6.8 0"
        stroke="currentColor"
        stroke-width="1.25"
        stroke-linecap="round"
      />
    </svg>
  );
}

function PrimaryTosConsent({ onAccept, busy, t, localeSetting, onSetLocale }) {
  const [checked, setChecked] = useState(false);
  const currentLoc = localeSetting || 'auto';
  return (
    <div class="ce-wrap">
      <section class="ce-card ce-tos-card">
        <header class="ce-head">
          <h1>{t('app.title')}</h1>
          <div class="ce-lang-pills" role="group" aria-label={t('label.language')}>
            {LOCALE_OPTIONS.map(function (opt) {
              const label = opt.id === 'auto' ? t('lang.auto') : LANG_PILL_SHORT[opt.id] || opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  class={'ce-lang-pill' + (currentLoc === opt.id ? ' is-active' : '')}
                  disabled={busy}
                  onClick={() => onSetLocale(opt.id)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </header>
        <h2>{t('tos.title')}</h2>
        <div class="ce-faq-compact ce-tos-body">
          <p class="ce-lead">{t('tos.lead')}</p>
          <ul>
            {tosKeys().map(function (key) {
              return <li key={key}>{renderWithIssuesLink(t(key))}</li>;
            })}
          </ul>
          <label class="ce-check" htmlFor="ce-tos-agree">
            <input
              id="ce-tos-agree"
              name="ce-tos-agree"
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.currentTarget.checked)}
            />
            <span>{t('tos.agree')}</span>
          </label>
          <button
            type="button"
            class="ce-btn ce-btn--primary"
            disabled={!checked || busy}
            onClick={() => onAccept()}
          >
            {t('btn.acceptTos')}
          </button>
        </div>
      </section>
    </div>
  );
}

function AdvancedFaqConsent({ consented, onConsent, busy, t }) {
  const [checked, setChecked] = useState(false);
  if (consented) return null;
  return (
    <div class="ce-faq-compact">
      <p class="ce-lead">{t('faq.lead')}</p>
      <ul>
        {faqKeys().map(function (key) {
          return <li key={key}>{renderWithIssuesLink(t(key))}</li>;
        })}
      </ul>
      <label class="ce-check" htmlFor="ce-faq-agree">
        <input
          id="ce-faq-agree"
          name="ce-faq-agree"
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.currentTarget.checked)}
        />
        <span>{t('faq.agree')}</span>
      </label>
      <button
        type="button"
        class="ce-btn ce-btn--primary"
        disabled={!checked || busy}
        onClick={() => onConsent()}
      >
        {t('btn.continue')}
      </button>
    </div>
  );
}

function App() {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState(normalizeSettings(DEFAULT_SETTINGS));
  const [status, setStatus] = useState({ state: 'offline', detail: '' });
  const [browserId, setBrowserId] = useState('');
  const [tone, setTone] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [skinOpen, setSkinOpen] = useState(false);
  const [schemeOpen, setSchemeOpen] = useState(false);
  const [localeOpen, setLocaleOpen] = useState(false);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [schemaDefaultOpen, setSchemaDefaultOpen] = useState(false);
  const [formatMenuOpen, setFormatMenuOpen] = useState(null);
  const [folderStatus, setFolderStatus] = useState({ state: 'none', name: null });
  const [resolvedDataSkin, setResolvedDataSkin] = useState(SKIN_AUTO_FALLBACK);
  const prefersDark = usePrefersDark();
  const settingsRef = useRef(settings);
  const editingFieldRef = useRef(null);
  settingsRef.current = settings;

  const ui = settings.ui || { skin: 'auto', scheme: 'auto', locale: 'auto' };
  const localeCode = resolveLocale(ui.locale);
  const t = useMemo(() => createTranslator(localeCode), [localeCode]);

  const refresh = useCallback(async () => {
    const res = await sendBridge('getState');
    if (res && res.ok) {
      if (!editingFieldRef.current) {
        setSettings(normalizeSettings(res.settings));
      }
      setStatus(res.status || { state: 'offline' });
      setBrowserId(res.browserId || '');
    }
    setReady(true);
  }, []);

  useEffect(() => {
    refresh();
    const onChanged = (changes, area) => {
      if (area !== 'local') return;
      if (changes['ce.bridgeStatus'] && changes['ce.bridgeStatus'].newValue) {
        setStatus(changes['ce.bridgeStatus'].newValue);
      }
      if (changes['ce.settings'] && changes['ce.settings'].newValue) {
        const editing = editingFieldRef.current;
        setSettings(function (prev) {
          return applyStorageSettingsWhileEditing(prev, changes['ce.settings'].newValue, editing);
        });
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [refresh]);

  function beginEdit(field) {
    editingFieldRef.current = field;
  }

  function commitDraftField(field, rawValue) {
    editingFieldRef.current = null;
    const base = settingsRef.current;
    const patch = {};
    if (field === 'port' || field === 'rpcTimeoutS') {
      patch[field] = Number(rawValue);
    } else {
      patch[field] = rawValue;
    }
    return persist(Object.assign({}, base, patch));
  }

  function endEditOnly() {
    editingFieldRef.current = null;
  }

  useEffect(() => {
    let cancelled = false;
    resolveUiDataSkinForPopup(ui).then(function (dataSkin) {
      if (cancelled) return;
      setResolvedDataSkin(dataSkin);
      applyDocumentTheme(dataSkin, ui.scheme, prefersDark);
    });
    return function () {
      cancelled = true;
    };
  }, [ui.skin, ui.scheme, prefersDark]);

  const refreshFolderStatus = useCallback(async function () {
    const res = await sendBridge('folderStatus');
    if (res && res.ok && res.state) {
      setFolderStatus({ state: res.state, name: res.name || null });
    } else if (res && res.ok) {
      setFolderStatus({ state: 'none', name: null });
    } else {
      setFolderStatus({ state: 'unsupported', name: null });
    }
  }, []);

  useEffect(() => {
    refreshFolderStatus();
    function onMessage(msg) {
      if (msg && msg.type === 'ce-folder-changed') {
        setFolderStatus({
          state: msg.state || 'none',
          name: msg.name != null ? msg.name : null
        });
      }
    }
    chrome.runtime.onMessage.addListener(onMessage);
    return function () {
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, [refreshFolderStatus]);

  async function persist(next) {
    const prev = settings;
    const normalized = normalizeSettings(next);
    if (normalized.serverOn && (!hasTosConsent(normalized) || !hasFaqConsent(normalized))) {
      normalized.serverOn = false;
    }
    setSettings(normalized);
    setBusy(true);
    const res = await sendBridge('saveSettings', { settings: normalized });
    setBusy(false);
    if (persistSaveFailed(res)) {
      setSettings(prev);
      setTone({ kind: 'danger', text: t('test.fail') });
      return null;
    }
    let saved = reconcileSavedSettings(normalized, res.settings);
    if (
      (normalized.tosVersion || 0) !== (saved.tosVersion || 0) ||
      (normalized.faqVersion || 0) !== (saved.faqVersion || 0)
    ) {
      await writeSettingsLocal(saved);
    }
    setSettings(saved);
    const st = await sendBridge('getState');
    if (st && st.status) setStatus(st.status);
    if (st && st.ok && st.settings) {
      saved = reconcileSavedSettings(normalized, st.settings);
      setSettings(saved);
    }
    return saved;
  }

  function writeSettingsLocal(settingsObj) {
    return new Promise(function (resolve) {
      chrome.storage.local.set({ [STORAGE_KEYS.settings]: normalizeSettings(settingsObj) }, function () {
        resolve();
      });
    });
  }

  async function onAcceptTos() {
    setBusy(true);
    const saved = await persist(Object.assign({}, settings, { tosVersion: TOS_VERSION }));
    setBusy(false);
    if (saved && !hasTosConsent(saved)) {
      const forced = reconcileSavedSettings(
        { tosVersion: TOS_VERSION },
        saved
      );
      await writeSettingsLocal(forced);
      setSettings(forced);
    }
  }

  async function onConsent() {
    setBusy(true);
    const ensured = await sendBridge('ensureKey');
    const base = Object.assign({}, settings, {
      tosVersion: TOS_VERSION,
      faqVersion: FAQ_VERSION,
      apiKey: (ensured && ensured.settings && ensured.settings.apiKey) || settings.apiKey
    });
    const saved = await persist(base);
    setBusy(false);
    if (saved && (!hasTosConsent(saved) || !hasFaqConsent(saved))) {
      const forced = reconcileSavedSettings(base, saved);
      await writeSettingsLocal(forced);
      setSettings(forced);
    }
  }

  async function onGenerateKey() {
    setBusy(true);
    setTone({ kind: 'muted', text: '' });
    const res = await sendBridge('rotateKey');
    setBusy(false);
    if (res && res.ok) {
      setSettings(normalizeSettings(res.settings));
      setTone({ kind: 'ok', text: t('key.generated') });
    } else {
      setTone({ kind: 'danger', text: (res && res.detail) || t('key.generateFailed') });
    }
  }

  async function onUpdateConfig() {
    editingFieldRef.current = null;
    const draft = settingsRef.current;
    const label =
      typeof draft.browserLabel === 'string' && draft.browserLabel.trim()
        ? draft.browserLabel.trim()
        : 'Chrome';
    setBusy(true);
    setTone({ kind: 'muted', text: '' });
    const saved = await persist(
      Object.assign({}, draft, {
        browserLabel: label,
        host: typeof draft.host === 'string' ? draft.host.trim() : draft.host,
        port: draft.port
      })
    );
    setBusy(false);
    if (saved) {
      setTone({ kind: 'ok', text: t('browser.configUpdated') });
    } else {
      setTone({ kind: 'danger', text: t('browser.configUpdateFailed') });
    }
  }

  async function onCopyKey() {
    const key = (settings.apiKey || '').trim();
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      setTone({ kind: 'ok', text: t('key.copied') });
    } catch (e) {
      setTone({ kind: 'danger', text: t('key.copyFailed') });
    }
  }

  async function onPing() {
    setTone({ kind: 'muted', text: t('test.pinging') });
    setBusy(true);
    await sendBridge('ensureKey');
    const res = await sendBridge('testConnection');
    setBusy(false);
    if (res && res.ok) {
      if (res.browserId) setBrowserId(res.browserId);
      setTone({ kind: 'ok', text: pingOkDetail(res.browserId, res.detail) });
    } else {
      setTone({ kind: 'danger', text: (res && res.detail) || t('test.fail') });
    }
    await refresh();
  }

  function setUi(patch) {
    const nextUi = Object.assign({}, settings.ui || {}, patch);
    persist(Object.assign({}, settings, { ui: nextUi }));
  }

  function closeMenusExcept(which) {
    setSkinOpen(which === 'skin');
    setSchemeOpen(which === 'scheme');
    setLocaleOpen(which === 'locale');
    setShiftOpen(which === 'shift');
    setSchemaDefaultOpen(which === 'schemaDefault');
    setFormatMenuOpen(which && String(which).indexOf('fmt:') === 0 ? String(which).slice(4) : null);
  }

  async function onFolderPick(mode) {
    if (busy) return;
    setBusy(true);
    try {
      // Restore access in place (permission prompt only — no new browser window).
      if (mode === 'grant') {
        try {
          const handle = await loadHandle();
          if (handle) {
            const perm = await handle.requestPermission({ mode: 'readwrite' });
            if (perm === 'granted') {
              await sendBridge('folderPicked', { allQueued: true });
              await refreshFolderStatus();
              return;
            }
          }
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
      }

      // Durable page (popup.html opened as a tab): native directory picker in place,
      // same as ExportBar / welcome. Action popups die on blur, so they skip this.
      const pageTab = await chrome.tabs.getCurrent().catch(function () {
        return null;
      });
      if (pageTab && typeof showDirectoryPicker === 'function') {
        try {
          const handle = await showDirectoryPicker({
            mode: 'readwrite',
            id: 'chat-export',
            startIn: 'downloads'
          });
          const perm = await handle.requestPermission({ mode: 'readwrite' });
          if (perm !== 'granted') throw new DOMException('permission ' + perm, 'NotAllowedError');
          const res = await sendBridge('folderStore', { handle: handle });
          if (res && res.ok) {
            await refreshFolderStatus();
            return;
          }
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
      }

      // Same-window folder.html tab (never a detached chrome.windows popup).
      await sendBridge('folderPick', { mode: mode });
    } finally {
      setBusy(false);
    }
  }

  async function onFolderForget() {
    const res = await sendBridge('folderForget');
    if (res && res.ok) {
      setFolderStatus({ state: 'none', name: null });
    } else {
      await refreshFolderStatus();
    }
  }

  function folderPathDisplay() {
    const state = folderStatus.state || 'none';
    if (state === 'granted' || state === 'prompt') {
      const name = folderStatus.name ? String(folderStatus.name) : '';
      return name ? '…/' + name : '…/';
    }
    return '';
  }

  function folderPathPlaceholder() {
    const state = folderStatus.state || 'none';
    if (state === 'unsupported') return t('saveFolder.unsupported');
    if (state === 'none') return t('saveFolder.none');
    return '';
  }

  function onFolderPathActivate() {
    if (!folderPickable || busy) return;
    if (folderState === 'none') onFolderPick('pick');
    else onFolderPick(folderState === 'prompt' ? 'grant' : 'rebind');
  }

  if (!ready) {
    return <div class="ce-wrap">{t('app.loading')}</div>;
  }

  if (!hasTosConsent(settings)) {
    return (
      <PrimaryTosConsent
        onAccept={onAcceptTos}
        busy={busy}
        t={t}
        localeSetting={ui.locale || 'auto'}
        onSetLocale={(loc) => setUi({ locale: loc })}
      />
    );
  }

  const consented = hasFaqConsent(settings);
  const gatewayLocked = gatewayFieldsDisabled(settings.serverOn);
  const statusLabel = t('status.' + statusState(status));
  const skinOpt = SKIN_OPTIONS.find((o) => o.id === ui.skin) || SKIN_OPTIONS[0];
  const SkinIcon = skinOpt.Icon;
  const skinValueLabel =
    ui.skin === 'auto' ? (
      <Fragment>
        {t('skin.auto')}
        <span class="ce-skin-auto-resolve"> — {t('skin.' + resolvedDataSkin)}</span>
      </Fragment>
    ) : (
      t('skin.' + skinOpt.id)
    );
  const gatewayOn = !!settings.serverOn;
  const shiftMode = (settings.saveFolder && settings.saveFolder.shiftMode) || 'rebind';
  const schemaDefault = (settings.exportSchemas && settings.exportSchemas.default) || 'chat-export/1';
  const folderState = folderStatus.state || 'none';
  const folderPickable = folderState !== 'unsupported';
  const folderPathValue = folderPathDisplay();
  const folderPathEmpty = !folderPathValue;
  const folderPathTitle = folderPathEmpty ? folderPathPlaceholder() : folderPathValue;

  return (
    <div class="ce-wrap">
      <section class="ce-card">
        <header class="ce-head">
          <h1>{t('app.title')}</h1>
          {gatewayOn ? <StatusDot status={status} label={statusLabel} /> : null}
        </header>

        <h2>{t('label.platforms')}</h2>
        <div class="ce-platforms">
          {PLATFORMS.map(function (id) {
            const on = settings.platforms[id] !== false;
            const label = t('platform.' + id);
            const PlatIcon = PLATFORM_ICONS[id];
            return (
              <label key={id} class="ce-row">
                <span class="ce-platform-label">
                  {PlatIcon ? <PlatIcon size={14} /> : null}
                  {label}
                </span>
                <Switch
                  on={on}
                  disabled={busy}
                  label={label}
                  onLabel={t('label.on')}
                  offLabel={t('label.off')}
                  onClick={() => {
                    const platforms = Object.assign({}, settings.platforms, { [id]: !on });
                    persist(Object.assign({}, settings, { platforms: platforms }));
                  }}
                />
              </label>
            );
          })}
        </div>

        <div class="ce-appearance">
          <SelectMenu
            label={t('label.style')}
            ariaLabel={t('label.style')}
            disabled={busy}
            open={skinOpen}
            setOpen={(v) => (v ? closeMenusExcept('skin') : setSkinOpen(false))}
            leading={<SkinIcon size={15} />}
            valueLabel={skinValueLabel}
          >
            {SKIN_OPTIONS.map(function (opt) {
              const active = ui.skin === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={active ? 'true' : 'false'}
                  class={'ce-select-item' + (active ? ' is-active' : '')}
                  onClick={() => {
                    setUi({ skin: opt.id });
                    setSkinOpen(false);
                  }}
                >
                  <opt.Icon size={15} />
                  <span>{t('skin.' + opt.id)}</span>
                </button>
              );
            })}
          </SelectMenu>

          <SelectMenu
            label={t('label.theme')}
            ariaLabel={t('label.theme')}
            disabled={busy}
            open={schemeOpen}
            setOpen={(v) => (v ? closeMenusExcept('scheme') : setSchemeOpen(false))}
            valueLabel={t('theme.' + (ui.scheme || 'auto'))}
          >
            {SCHEME_OPTIONS.map(function (opt) {
              const active = ui.scheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={active ? 'true' : 'false'}
                  class={'ce-select-item' + (active ? ' is-active' : '')}
                  onClick={() => {
                    setUi({ scheme: opt.id });
                    setSchemeOpen(false);
                  }}
                >
                  <span>{t('theme.' + opt.id)}</span>
                </button>
              );
            })}
          </SelectMenu>

          <SelectMenu
            label={t('label.language')}
            ariaLabel={t('label.language')}
            disabled={busy}
            open={localeOpen}
            setOpen={(v) => (v ? closeMenusExcept('locale') : setLocaleOpen(false))}
            valueLabel={t('lang.' + (ui.locale || 'auto'))}
          >
            {LOCALE_OPTIONS.map(function (opt) {
              const active = (ui.locale || 'auto') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={active ? 'true' : 'false'}
                  class={'ce-select-item' + (active ? ' is-active' : '')}
                  onClick={() => {
                    setUi({ locale: opt.id });
                    setLocaleOpen(false);
                  }}
                >
                  <span>{t('lang.' + opt.id)}</span>
                </button>
              );
            })}
          </SelectMenu>
        </div>

        <button
          type="button"
          class={'ce-advanced-toggle' + (exportOpen ? ' is-open' : '')}
          aria-expanded={exportOpen ? 'true' : 'false'}
          onClick={() => setExportOpen(!exportOpen)}
        >
          <IconChevron size={12} />
          <span>{exportOpen ? t('btn.hideExportSettings') : t('btn.showExportSettings')}</span>
        </button>

        {exportOpen ? (
          <div class="ce-advanced-panel ce-export-panel">
            <div class="ce-field">
              <span>{t('label.saveFolder')}</span>
              <div class="ce-save-folder">
                <div
                  class={
                    'ce-save-folder-path' +
                    (folderState === 'prompt' ? ' is-warn' : '') +
                    (folderPathEmpty ? ' is-empty' : '') +
                    (folderPickable && !busy ? ' is-clickable' : '')
                  }
                  role={folderPickable ? 'button' : undefined}
                  tabIndex={folderPickable && !busy ? 0 : undefined}
                  title={folderPathTitle}
                  onClick={() => onFolderPathActivate()}
                  onKeyDown={(e) => {
                    if (!folderPickable || busy) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onFolderPathActivate();
                    }
                  }}
                >
                  <span class="ce-save-folder-path-icon">
                    <IconFolder size={14} />
                  </span>
                  <input
                    id="ce-save-folder-path"
                    name="ce-save-folder-path"
                    type="text"
                    readOnly
                    tabIndex={-1}
                    value={folderPathValue}
                    placeholder={folderPathPlaceholder()}
                  />
                </div>
                {folderState === 'prompt' ? (
                  <p class="ce-hint ce-save-folder-prompt">{t('saveFolder.prompt')}</p>
                ) : null}
                {folderPickable ? (
                  <div class="ce-save-folder-actions">
                    {folderState === 'none' ? (
                      <button
                        type="button"
                        class="ce-btn ce-btn--solid"
                        disabled={busy}
                        onClick={() => onFolderPick('pick')}
                      >
                        {t('btn.chooseFolder')}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          class="ce-btn ce-btn--solid"
                          disabled={busy}
                          onClick={() => onFolderPick(folderState === 'prompt' ? 'grant' : 'rebind')}
                        >
                          {t('btn.changeFolder')}
                        </button>
                        <button
                          type="button"
                          class="ce-btn"
                          disabled={busy}
                          onClick={() => onFolderForget()}
                        >
                          {t('btn.forgetFolder')}
                        </button>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            <SelectMenu
              label={t('label.shiftMode')}
              ariaLabel={t('label.shiftMode')}
              disabled={busy}
              open={shiftOpen}
              setOpen={(v) => (v ? closeMenusExcept('shift') : setShiftOpen(false))}
              valueLabel={t('shiftMode.' + shiftMode)}
            >
              {SHIFT_MODES.map(function (id) {
                const active = shiftMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={active ? 'true' : 'false'}
                    class={'ce-select-item' + (active ? ' is-active' : '')}
                    onClick={() => {
                      const saveFolder = Object.assign({}, settings.saveFolder || {}, { shiftMode: id });
                      persist(Object.assign({}, settings, { saveFolder: saveFolder }));
                      setShiftOpen(false);
                    }}
                  >
                    <span>{t('shiftMode.' + id)}</span>
                  </button>
                );
              })}
            </SelectMenu>
            <p class="ce-hint ce-hint--tight">{t('hint.shiftMode')}</p>

            <SelectMenu
              label={t('label.schemaDefault')}
              ariaLabel={t('label.schemaDefault')}
              disabled={busy}
              open={schemaDefaultOpen}
              setOpen={(v) => (v ? closeMenusExcept('schemaDefault') : setSchemaDefaultOpen(false))}
              valueLabel={t('schema.' + schemaDefault)}
            >
              {EXPORT_SCHEMA_IDS.map(function (id) {
                const active = schemaDefault === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={active ? 'true' : 'false'}
                    class={'ce-select-item' + (active ? ' is-active' : '')}
                    onClick={() => {
                      const exportSchemas = normalizeExportSchemas(
                        Object.assign({}, settings.exportSchemas, { default: id })
                      );
                      persist(Object.assign({}, settings, { exportSchemas: exportSchemas }));
                      setSchemaDefaultOpen(false);
                    }}
                  >
                    <span>{t('schema.' + id)}</span>
                  </button>
                );
              })}
            </SelectMenu>

            <div class="ce-field">
              <span>{t('label.schemaPerFormat')}</span>
              {EXPORT_FORMAT_IDS.map(function (fmt) {
                const cur =
                  settings.exportSchemas &&
                  settings.exportSchemas.byFormat &&
                  settings.exportSchemas.byFormat[fmt];
                const menuKey = 'fmt:' + fmt;
                const open = formatMenuOpen === fmt;
                return (
                  <SelectMenu
                    key={fmt}
                    label={t('format.' + fmt)}
                    ariaLabel={t('format.' + fmt)}
                    disabled={busy}
                    open={open}
                    setOpen={(v) => (v ? closeMenusExcept(menuKey) : setFormatMenuOpen(null))}
                    valueLabel={cur ? t('schema.' + cur) : t('schema.inherit')}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={!cur ? 'true' : 'false'}
                      class={'ce-select-item' + (!cur ? ' is-active' : '')}
                      onClick={() => {
                        const byFormat = Object.assign(
                          {},
                          (settings.exportSchemas && settings.exportSchemas.byFormat) || {},
                          { [fmt]: null }
                        );
                        const exportSchemas = normalizeExportSchemas(
                          Object.assign({}, settings.exportSchemas, { byFormat: byFormat })
                        );
                        persist(Object.assign({}, settings, { exportSchemas: exportSchemas }));
                        setFormatMenuOpen(null);
                      }}
                    >
                      <span>{t('schema.inherit')}</span>
                    </button>
                    {EXPORT_SCHEMA_IDS.map(function (id) {
                      const active = cur === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="option"
                          aria-selected={active ? 'true' : 'false'}
                          class={'ce-select-item' + (active ? ' is-active' : '')}
                          onClick={() => {
                            const byFormat = Object.assign(
                              {},
                              (settings.exportSchemas && settings.exportSchemas.byFormat) || {},
                              { [fmt]: id }
                            );
                            const exportSchemas = normalizeExportSchemas(
                              Object.assign({}, settings.exportSchemas, { byFormat: byFormat })
                            );
                            persist(Object.assign({}, settings, { exportSchemas: exportSchemas }));
                            setFormatMenuOpen(null);
                          }}
                        >
                          <span>{t('schema.' + id)}</span>
                        </button>
                      );
                    })}
                  </SelectMenu>
                );
              })}
            </div>
          </div>
        ) : null}

        <button
          type="button"
          class={'ce-advanced-toggle' + (advancedOpen ? ' is-open' : '')}
          aria-expanded={advancedOpen ? 'true' : 'false'}
          onClick={() => setAdvancedOpen(!advancedOpen)}
        >
          <IconChevron size={12} />
          <span>{advancedOpen ? t('btn.hideAdvanced') : t('btn.showAdvanced')}</span>
        </button>

        {advancedOpen ? (
          <div class="ce-advanced-panel">
            <AdvancedFaqConsent consented={consented} onConsent={onConsent} busy={busy} t={t} />

            <div class="ce-row ce-gateway-row">
              <span>{t('label.gateway')}</span>
              <div class="ce-gateway-controls">
                <button
                  type="button"
                  class="ce-icon-btn"
                  disabled={gatewayLocked || busy || !consented}
                  onClick={onUpdateConfig}
                  aria-label={t('btn.updateConfig')}
                  title={t('btn.updateConfig')}
                >
                  <IconUpdateConfig size={14} />
                </button>
                <button
                  type="button"
                  class="ce-icon-btn"
                  disabled={gatewayLocked || busy || !consented}
                  onClick={onPing}
                  aria-label={t('test.ping')}
                  title={t('test.ping')}
                >
                  <IconPing size={14} />
                </button>
                <Switch
                  on={settings.serverOn}
                  disabled={busy || !consented}
                  label={t('label.gateway')}
                  onLabel={t('label.on')}
                  offLabel={t('label.off')}
                  onClick={async () => {
                    if (!consented) return;
                    const turningOn = !settings.serverOn;
                    let next = Object.assign({}, settings, { serverOn: turningOn });
                    if (turningOn) {
                      const ensured = await sendBridge('ensureKey');
                      if (ensured && ensured.settings) {
                        next = Object.assign({}, next, ensured.settings, { serverOn: true });
                      }
                    }
                    await persist(next);
                  }}
                />
              </div>
            </div>

            <div class="ce-host-port">
              <label class="ce-field" htmlFor="ce-host">
                <span>{t('label.host')}</span>
                <input
                  id="ce-host"
                  name="ce-host"
                  type="text"
                  spellcheck={false}
                  disabled={gatewayLocked || busy || !consented}
                  value={settings.host}
                  placeholder="127.0.0.1"
                  onFocus={() => beginEdit('host')}
                  onChange={(e) => {
                    const v = e.currentTarget.value;
                    setSettings(function (prev) {
                      return Object.assign({}, prev, { host: v });
                    });
                  }}
                  onBlur={endEditOnly}
                />
              </label>
              <label class="ce-field" htmlFor="ce-port">
                <span>{t('label.port')}</span>
                <input
                  id="ce-port"
                  name="ce-port"
                  type="number"
                  min="1"
                  max="65535"
                  disabled={gatewayLocked || busy || !consented}
                  value={settings.port}
                  placeholder="8765"
                  onFocus={() => beginEdit('port')}
                  onChange={(e) => {
                    const v = Number(e.currentTarget.value);
                    setSettings(function (prev) {
                      return normalizeSettings(Object.assign({}, prev, { port: v }));
                    });
                  }}
                  onBlur={endEditOnly}
                />
              </label>
            </div>

            <label class="ce-field" htmlFor="ce-browser-label">
              <span>{t('label.browserLabel')}</span>
              <input
                id="ce-browser-label"
                name="ce-browser-label"
                type="text"
                disabled={gatewayLocked || busy || !consented}
                value={settings.browserLabel}
                onFocus={() => beginEdit('browserLabel')}
                onChange={(e) => {
                  const v = e.currentTarget.value;
                  setSettings(function (prev) {
                    return Object.assign({}, prev, { browserLabel: v });
                  });
                }}
                onBlur={endEditOnly}
              />
            </label>

            <div class="ce-field">
              <span id="ce-browser-id-label">{t('label.browserId')}</span>
              <div
                id="ce-browser-id"
                class="ce-readonly-value"
                role="text"
                aria-labelledby="ce-browser-id-label"
                aria-readonly="true"
              >
                {browserId || '—'}
              </div>
              <p class="ce-hint">{t('browser.hint')}</p>
            </div>

            <div class="ce-field">
              <span id="ce-gateway-token-label">{t('label.gatewayToken')}</span>
              <div
                class={'ce-token-box' + (gatewayLocked ? ' is-locked' : '')}
                aria-labelledby="ce-gateway-token-label"
              >
                <span
                  id="ce-gateway-token"
                  class="ce-token-mask"
                  aria-label={t('label.gatewayToken')}
                >
                  {settings.apiKey.trim() ? maskToken(settings.apiKey) : t('key.placeholder')}
                </span>
                <div class="ce-token-actions">
                  <button
                    type="button"
                    class="ce-icon-btn"
                    disabled={gatewayLocked || busy || !consented}
                    onClick={onGenerateKey}
                    aria-label={settings.apiKey ? t('btn.rotate') : t('btn.generate')}
                    title={settings.apiKey ? t('btn.rotate') : t('btn.generate')}
                  >
                    <IconRotate size={13} />
                  </button>
                  <button
                    type="button"
                    class="ce-icon-btn"
                    disabled={busy || !settings.apiKey.trim()}
                    onClick={onCopyKey}
                    aria-label={t('btn.copy')}
                    title={t('btn.copy')}
                  >
                    <IconCopy size={13} />
                  </button>
                </div>
              </div>
            </div>
            <ToneLine tone={tone.kind} text={tone.text} />

            <h2>{t('label.permissions')}</h2>

            <label class="ce-row">
              <span>{t('label.allowCreate')}</span>
              <Switch
                on={settings.allowCreate}
                disabled={busy}
                label={t('label.allowCreate')}
                onLabel={t('label.on')}
                offLabel={t('label.off')}
                onClick={() =>
                  persist(Object.assign({}, settings, { allowCreate: !settings.allowCreate }))
                }
              />
            </label>

            <label class="ce-row">
              <span>{t('label.allowProjects')}</span>
              <Switch
                on={settings.allowProjects}
                disabled={busy}
                label={t('label.allowProjects')}
                onLabel={t('label.on')}
                offLabel={t('label.off')}
                onClick={() =>
                  persist(Object.assign({}, settings, { allowProjects: !settings.allowProjects }))
                }
              />
            </label>

            <label class="ce-row">
              <span>{t('label.destructive')}</span>
              <Switch
                on={settings.allowDestructive}
                disabled={busy}
                label={t('label.destructive')}
                onLabel={t('label.on')}
                offLabel={t('label.off')}
                onClick={() =>
                  persist(Object.assign({}, settings, { allowDestructive: !settings.allowDestructive }))
                }
              />
            </label>

            <label class="ce-field" htmlFor="ce-rpc-timeout">
              <span>{t('label.rpcTimeout')}</span>
              <input
                id="ce-rpc-timeout"
                name="ce-rpc-timeout"
                type="number"
                min="5"
                max="600"
                value={settings.rpcTimeoutS}
                onFocus={() => beginEdit('rpcTimeoutS')}
                onChange={(e) => {
                  const v = Number(e.currentTarget.value);
                  setSettings(function (prev) {
                    return normalizeSettings(Object.assign({}, prev, { rpcTimeoutS: v }));
                  });
                }}
                onBlur={(e) => commitDraftField('rpcTimeoutS', e.currentTarget.value)}
              />
            </label>

            <details class="ce-more">
              <summary>{t('label.faq')}</summary>
              <ul>
                {faqKeys().map(function (key) {
                  return <li key={key}>{renderWithIssuesLink(t(key))}</li>;
                })}
              </ul>
            </details>

          </div>
        ) : null}

        <details class="ce-more ce-more--footer">
          <summary>{t('label.tos')}</summary>
          <ul>
            {tosKeys().map(function (key) {
              return <li key={key}>{renderWithIssuesLink(t(key))}</li>;
            })}
          </ul>
        </details>

        <p class="ce-donate">
          <a
            class="ce-link ce-donate-link"
            href={DONATE_URL}
            target="_blank"
            rel="noopener noreferrer nofollow"
            onClick={(e) => {
              e.preventDefault();
              try {
                chrome.tabs.create({ url: DONATE_URL, active: true });
              } catch (_) {}
              window.close();
            }}
          >
            {t('label.donate')}
          </a>
          <span class="ce-donate-hint">{t('donate.hint')}</span>
        </p>
      </section>
    </div>
  );
}

render(<App />, document.getElementById('app'));
