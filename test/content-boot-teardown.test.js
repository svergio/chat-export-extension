import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Window } from 'happy-dom';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coreSrc = readFileSync(join(root, 'src/core.js'), 'utf8');

function tick(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

test('zombie observe stops and only removes own boot bars when runtime dies', async () => {
  const win = new Window({ url: 'https://claude.ai/chat/x' });
  win.chrome = { runtime: { id: 'alive-1' } };
  win.eval(coreSrc);
  const CE = win.ChatExport;
  assert.ok(CE.BOOT_GEN >= 1);
  const boot1 = String(CE.BOOT_GEN);

  const host = win.document.createElement('div');
  host.setAttribute('data-ce-host', 'claude');
  host.setAttribute('data-chat-export-boot', boot1);
  const bar = win.document.createElement('div');
  bar.setAttribute('data-chat-export-bar', 'claude');
  bar.setAttribute('data-chat-export-boot', boot1);
  host.appendChild(bar);
  win.document.body.appendChild(host);

  const foreign = win.document.createElement('div');
  foreign.setAttribute('data-chat-export-bar', 'claude');
  foreign.setAttribute('data-chat-export-boot', '99999');
  win.document.body.appendChild(foreign);

  let mounts = 0;
  CE.observe(function () {
    mounts += 1;
  });
  await tick(40);
  assert.ok(mounts >= 1, 'observe should kick while runtime is alive');

  delete win.chrome.runtime.id;
  assert.equal(CE.runtimeAlive(), false);

  mounts = 0;
  win.document.body.appendChild(win.document.createElement('div'));
  await tick(40);

  assert.equal(win.document.querySelector('[data-chat-export-boot="' + boot1 + '"]'), null);
  assert.ok(win.document.querySelector('[data-chat-export-boot="99999"]'));

  const before = mounts;
  win.document.body.appendChild(win.document.createElement('span'));
  await tick(40);
  assert.equal(mounts, before, 'observe must not remount after teardown');
});
