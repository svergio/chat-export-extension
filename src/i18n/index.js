import LN_en from '../../locales/LN_en.json' with { type: 'json' };
import LN_ru from '../../locales/LN_ru.json' with { type: 'json' };
import LN_zh_CN from '../../locales/LN_zh_CN.json' with { type: 'json' };
import LN_es from '../../locales/LN_es.json' with { type: 'json' };

export const LOCALES = Object.freeze(['auto', 'en', 'ru', 'zh_CN', 'es']);

const PACKS = Object.freeze({
  en: LN_en,
  ru: LN_ru,
  zh_CN: LN_zh_CN,
  es: LN_es
});

export function detectBrowserLocale() {
  let raw = '';
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
      raw = String(chrome.i18n.getUILanguage() || '');
    }
  } catch (e) {
    raw = '';
  }
  if (!raw && typeof navigator !== 'undefined') {
    raw = String(navigator.language || navigator.userLanguage || '');
  }
  const low = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  const parts = low.split('-').filter(Boolean);
  const primary = parts[0] || '';
  if (primary === 'zh') {
    if (parts.some((p) => p === 'hant' || p === 'tw' || p === 'hk' || p === 'mo')) return 'en';
    return 'zh_CN';
  }
  if (primary === 'es') return 'es';
  if (primary === 'ru') return 'ru';
  return 'en';
}

export function resolveLocale(localeSetting) {
  if (localeSetting && localeSetting !== 'auto' && LOCALES.indexOf(localeSetting) >= 0) return localeSetting;
  return detectBrowserLocale();
}

export function createTranslator(localeCode) {
  const pack = PACKS[localeCode] || PACKS.en;
  const fallback = PACKS.en;
  return function t(key) {
    const k = String(key || '');
    if (Object.prototype.hasOwnProperty.call(pack, k) && pack[k] != null) return String(pack[k]);
    if (Object.prototype.hasOwnProperty.call(fallback, k) && fallback[k] != null) return String(fallback[k]);
    return k;
  };
}

export function tosKeys() {
  return ['tos.1', 'tos.2', 'tos.3', 'tos.4'];
}

export function faqKeys() {
  return ['faq.1', 'faq.2', 'faq.3', 'faq.4', 'faq.5', 'faq.6'];
}
