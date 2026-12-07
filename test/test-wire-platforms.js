import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWirePlatform,
  platformsEnabledForWire,
  normalizeSettings
} from '../src/settings.js';

test('janitorai is on MCP wire platform list after admission', () => {
  assert.equal(isWirePlatform('janitorai'), true);
  assert.equal(isWirePlatform('chatgpt'), true);
  const wire = platformsEnabledForWire(
    normalizeSettings({
      platforms: {
        chatgpt: true,
        janitorai: true,
        grok: false
      }
    })
  );
  assert.ok(wire.includes('janitorai'));
  assert.ok(wire.includes('chatgpt'));
  assert.ok(!wire.includes('grok'));
});
