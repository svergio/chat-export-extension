import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bar = readFileSync(join(root, 'src/ui/ExportBar.jsx'), 'utf8');

test('Shift+rebind opens showDirectoryPicker before any await (user activation)', () => {
  assert.match(bar, /shiftHeldRef/);
  assert.match(bar, /else if \(rebind\)/);
  assert.match(bar, /showDirectoryPicker\(\{ mode: 'readwrite'/);
  const runIdx = bar.indexOf('function runDownload(ev)');
  assert.ok(runIdx > 0);
  const slice = bar.slice(runIdx, runIdx + 4500);
  const pickerIdx = slice.indexOf("showDirectoryPicker({ mode: 'readwrite'");
  const getDataIdx = slice.indexOf('options.getData()');
  assert.ok(pickerIdx > 0, 'rebind path must call showDirectoryPicker');
  assert.ok(getDataIdx > pickerIdx, 'picker must start before getData await');
  assert.match(slice, /deferRebind = false/);
  assert.match(slice, /action: 'folderStore'/);
});
