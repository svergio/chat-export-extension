import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTranslator, detectBrowserLocale, resolveLocale } from '../src/i18n/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const localeDir = join(root, 'locales');
const packIds = readdirSync(localeDir)
  .filter((name) => /^LN_[\w-]+\.json$/.test(name))
  .sort();
const packs = Object.fromEntries(
  packIds.map((name) => [name, JSON.parse(readFileSync(join(localeDir, name), 'utf8'))])
);

test('all locale packs have the same keys', () => {
  assert.ok(packIds.includes('LN_en.json'));
  const expected = Object.keys(packs['LN_en.json']).sort();
  for (const name of packIds) {
    assert.deepEqual(Object.keys(packs[name]).sort(), expected, name);
  }
});

test('locale values are non-empty strings', () => {
  for (const name of packIds) {
    for (const [k, v] of Object.entries(packs[name])) {
      assert.equal(typeof v, 'string', `${name} ${k}`);
      assert.ok(v.trim().length > 0, `${name} ${k} empty`);
    }
  }
});

test('resolveLocale keeps explicit pack ids and treats auto as detect', () => {
  assert.equal(resolveLocale('en'), 'en');
  assert.equal(resolveLocale('ru'), 'ru');
  assert.equal(resolveLocale('zh_CN'), 'zh_CN');
  assert.equal(resolveLocale('es'), 'es');
  assert.equal(resolveLocale('de'), detectBrowserLocale());
  assert.equal(resolveLocale('auto'), detectBrowserLocale());
  assert.equal(resolveLocale(undefined), detectBrowserLocale());
});

test('detectBrowserLocale maps browser language tags', () => {
  const prevChrome = globalThis.chrome;
  const prevNav = globalThis.navigator;
  function withLang(lang, fn) {
    globalThis.chrome = { i18n: { getUILanguage: () => lang } };
    try {
      return fn();
    } finally {
      if (prevChrome === undefined) delete globalThis.chrome;
      else globalThis.chrome = prevChrome;
    }
  }
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { language: '' } });
    assert.equal(withLang('zh-CN', detectBrowserLocale), 'zh_CN');
    assert.equal(withLang('zh-Hans', detectBrowserLocale), 'zh_CN');
    assert.equal(withLang('zh-Hans-CN', detectBrowserLocale), 'zh_CN');
    assert.equal(withLang('zh', detectBrowserLocale), 'zh_CN');
    assert.equal(withLang('zh_CN', detectBrowserLocale), 'zh_CN');
    assert.equal(withLang('zh-TW', detectBrowserLocale), 'en');
    assert.equal(withLang('zh-Hant', detectBrowserLocale), 'en');
    assert.equal(withLang('zh-Hant-TW', detectBrowserLocale), 'en');
    assert.equal(withLang('zh-HK', detectBrowserLocale), 'en');
    assert.equal(withLang('es', detectBrowserLocale), 'es');
    assert.equal(withLang('es-ES', detectBrowserLocale), 'es');
    assert.equal(withLang('es-MX', detectBrowserLocale), 'es');
    assert.equal(withLang('es-419', detectBrowserLocale), 'es');
    assert.equal(withLang('ru', detectBrowserLocale), 'ru');
    assert.equal(withLang('ru-RU', detectBrowserLocale), 'ru');
    assert.equal(withLang('en-US', detectBrowserLocale), 'en');
    assert.equal(withLang('de-DE', detectBrowserLocale), 'en');
  } finally {
    if (prevNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
});

test('createTranslator reads zh_CN and es packs', () => {
  assert.equal(createTranslator('zh_CN')('lang.zh_CN'), packs['LN_zh_CN.json']['lang.zh_CN']);
  assert.equal(createTranslator('es')('lang.es'), packs['LN_es.json']['lang.es']);
  assert.equal(createTranslator('zh_CN')('app.title'), packs['LN_zh_CN.json']['app.title']);
  assert.equal(createTranslator('es')('toast.saved'), packs['LN_es.json']['toast.saved']);
});
