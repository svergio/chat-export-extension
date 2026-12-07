import test from 'node:test';
import assert from 'node:assert/strict';
import { loadChatExport } from './core-harness.js';

function named(name) {
  const e = new Error(name);
  e.name = name;
  return e;
}

function fakeDir(name, failOn) {
  const entries = new Map();
  const dir = {
    name,
    kind: 'directory',
    entries,
    async getFileHandle(n, opts) {
      if (String(n).includes('/')) throw new TypeError('Name contains slash');
      let e = entries.get(n);
      if (!e) {
        if (!(opts && opts.create)) throw named('NotFoundError');
        e = { kind: 'file', data: '' };
        entries.set(n, e);
      }
      if (e.kind !== 'file') throw named('TypeMismatchError');
      return {
        async createWritable() {
          let buf = '';
          return {
            async write(blob) {
              if (failOn && failOn(n)) throw new Error('disk');
              buf = typeof blob.text === 'function' ? await blob.text() : String(blob);
            },
            async close() {
              e.data = buf;
            },
            async abort() {}
          };
        }
      };
    },
    async getDirectoryHandle(n, opts) {
      if (String(n).includes('/')) throw new TypeError('Name contains slash');
      let e = entries.get(n);
      if (!e) {
        if (!(opts && opts.create)) throw named('NotFoundError');
        e = { kind: 'dir', dir: fakeDir(n, failOn) };
        entries.set(n, e);
      }
      if (e.kind !== 'dir') throw named('TypeMismatchError');
      return e.dir;
    },
    async removeEntry(n) {
      if (!entries.has(n)) throw named('NotFoundError');
      entries.delete(n);
    }
  };
  return dir;
}

test('splitRelPath drops traversal and sanitizes segments', () => {
  const { CE } = loadChatExport('https://claude.ai/');
  assert.deepEqual(CE.splitRelPath('attachments/../evil/x.txt'), {
    dirs: ['evil'],
    file: 'x.txt'
  });
  assert.deepEqual(CE.splitRelPath('attachments/a:b.png'), {
    dirs: ['attachments'],
    file: 'a_b.png'
  });
});

test('writeToDirectory creates nested attachments/ path', async () => {
  const { CE } = loadChatExport('https://claude.ai/');
  const root = fakeDir('Exports');
  const rel = await CE.writeToDirectory(root, 'attachments/note.txt', 'hello', 'text/plain');
  assert.equal(rel, 'attachments/note.txt');
  const att = root.entries.get('attachments');
  assert.ok(att && att.kind === 'dir');
  assert.equal(att.dir.entries.get('note.txt').data, 'hello');
});

test('writeToSubdirectory cleans up when nested write fails', async () => {
  const { CE } = loadChatExport('https://claude.ai/');
  const root = fakeDir('Exports', (n) => n === 'bad.bin');
  await assert.rejects(
    () =>
      CE.writeToSubdirectory(root, 'chat-folder', [
        { filename: 'chat.md', data: 'md', mime: 'text/markdown' },
        { filename: 'attachments/bad.bin', data: 'x', mime: 'application/octet-stream' }
      ]),
    /disk/
  );
  assert.equal(root.entries.has('chat-folder'), false);
});

test('zipStore keeps nested attachment paths', () => {
  const { CE } = loadChatExport('https://claude.ai/');
  const zip = CE.zipStore([
    { filename: 'chat.md', data: 'md' },
    { filename: 'attachments/a.txt', data: 'a' }
  ]);
  assert.ok(zip instanceof Uint8Array);
  const asText = Buffer.from(zip).toString('binary');
  assert.ok(asText.includes('attachments/a.txt'));
});

test('collectAttachmentSidecars writes text and reports unavailable bytes', async () => {
  const { CE } = loadChatExport('https://claude.ai/');
  const out = await CE.collectAttachmentSidecars(
    [
      { id: '1', name: 'paste.txt', text: 'hello world', kind: 'text' },
      { id: '2', name: 'pic.png', kind: 'image' }
    ],
    async () => null
  );
  assert.equal(out.files.length, 1);
  assert.equal(out.files[0].filename, 'attachments/paste.txt');
  assert.equal(out.attachments[0].status, 'text');
  assert.equal(out.attachments[1].status, 'name-only');
  assert.ok(out.warnings.some((w) => w.indexOf('file-bytes-unavailable:pic.png') === 0));
});
