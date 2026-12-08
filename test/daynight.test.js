import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceTime, nightAmount, sampleCycle, toggleDayNight } from '../src/game/daynight.js';
import { formatClock } from '../src/game/util.js';

test('normal time is two real seconds per in-game minute', () => {
  const later = advanceTime(0.2, 2, 'normal');
  const minutes = (later - 0.2) * 24 * 60;
  assert.ok(Math.abs(minutes - 1) < 1e-9, `minutes ${minutes}`);
  assert.equal(formatClock(0.4).includes('PM') || formatClock(0.4).includes('AM'), true);
});

test('slow, fast, and paused time speeds', () => {
  const slow = (advanceTime(0, 4, 'slow')) * 1440;
  const fast = (advanceTime(0, 0.5, 'fast')) * 1440;
  assert.ok(Math.abs(slow - 1) < 1e-9, `slow ${slow}`);
  assert.ok(Math.abs(fast - 1) < 1e-9, `fast ${fast}`);
  assert.equal(advanceTime(0.33, 30, 'paused'), 0.33);
});

test('T jumps between a bright afternoon and full night', () => {
  const night = toggleDayNight(0.4);
  assert.ok(nightAmount(0.4) < 0.05, `day nightAmount ${nightAmount(0.4)}`);
  assert.ok(nightAmount(night) > 0.9, `toggled nightAmount ${nightAmount(night)}`);
  const back = toggleDayNight(night);
  assert.ok(nightAmount(back) < 0.05);
  const deep = sampleCycle(0.9);
  assert.ok(deep.night > 0.9);
  assert.ok(deep.hemi >= 0.6, `hemi ${deep.hemi}`);
  assert.ok(deep.ambI >= 0.5, `ambient ${deep.ambI}`);
  assert.ok(deep.sunI >= 0.2, `moon ${deep.sunI}`);
});
