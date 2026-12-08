import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ChaseCamera } from '../src/game/camera.js';
import { stepVehicle, VEHICLE_TYPES } from '../src/game/vehiclePhysics.js';
import { cameraRelativeVelocity } from '../src/game/util.js';
import { defaultSettings, loadSettings, saveSettings } from '../src/game/settings.js';

const look = (mouseX, mouseY) => ({ mouseX, mouseY, stickX: 0, stickY: 0, wheel: 0 });

function aim(mouseX, mouseY, settings) {
  const camera = new THREE.PerspectiveCamera();
  const chase = new ChaseCamera(camera);
  chase.yaw = 0;
  chase.pitch = 0.4;
  chase.update(1 / 60, { x: 0, y: 0, z: 0, speed: 0 }, 0, true, look(mouseX, mouseY), null, settings);
  return chase;
}

test('mouse right looks right and mouse up looks up', () => {
  const right = aim(24, 0, defaultSettings());
  assert.ok(right.yaw > 0, `yaw ${right.yaw}`);
  const up = aim(0, -24, defaultSettings());
  assert.ok(up.pitch < 0.4, `pitch ${up.pitch}`);
  const down = aim(0, 24, defaultSettings());
  assert.ok(down.pitch > 0.4, `pitch ${down.pitch}`);
});

test('invert toggles flip look and stay off by default', () => {
  const settings = defaultSettings();
  assert.equal(settings.invertX, false);
  assert.equal(settings.invertY, false);
  assert.equal(settings.cameraFollow, true);
  const flipped = aim(24, -24, { ...settings, invertX: true, invertY: true });
  assert.ok(flipped.yaw < 0, `inverted yaw ${flipped.yaw}`);
  assert.ok(flipped.pitch > 0.4, `inverted pitch ${flipped.pitch}`);
});

test('WASD on foot is camera-relative and faces the movement', () => {
  const north = cameraRelativeVelocity(0, 0, 1);
  assert.ok(north.z > 0.9 && Math.abs(north.x) < 0.01, 'W faces away from a north-looking camera');
  const left = cameraRelativeVelocity(0, -1, 0);
  assert.ok(left.x < -0.9, 'A is left, which is west when looking north');
  const right = cameraRelativeVelocity(0, 1, 0);
  assert.ok(right.x > 0.9, 'D is right');
  const facing = Math.atan2(north.x, north.z);
  assert.ok(Math.abs(facing) < 0.01);
});

test('D steers right going forward and the nose swings left in reverse', () => {
  const forward = {
    x: 0, z: 0, yaw: 0, speed: 12, lateral: 0, vx: 0, vz: 12,
    radius: 1.3, type: VEHICLE_TYPES.sports,
  };
  for (let i = 0; i < 30; i++) {
    stepVehicle(forward, { throttle: 1, brake: 0, steer: 1, handbrake: false }, 1 / 60);
  }
  assert.ok(forward.yaw > 0.15, `forward yaw ${forward.yaw}`);

  const reverse = {
    x: 0, z: 0, yaw: 0, speed: -8, lateral: 0, vx: 0, vz: -8,
    radius: 1.3, type: VEHICLE_TYPES.sports,
  };
  for (let i = 0; i < 30; i++) {
    stepVehicle(reverse, { throttle: -1, brake: 0, steer: 1, handbrake: false }, 1 / 60);
  }
  assert.ok(reverse.yaw < -0.05, `reverse yaw ${reverse.yaw}`);
  assert.ok(reverse.speed < 0, 'still reversing');
});

test('settings round-trip through storage', () => {
  const bag = new Map();
  const storage = {
    getItem: (key) => bag.get(key) ?? null,
    setItem: (key, value) => bag.set(key, value),
  };
  saveSettings({
    mouse: 1.4, invertX: true, invertY: false, steer: 0.7, cameraFollow: false, drove: true,
  }, storage);
  const loaded = loadSettings(storage);
  assert.equal(loaded.mouse, 1.4);
  assert.equal(loaded.invertX, true);
  assert.equal(loaded.invertY, false);
  assert.equal(loaded.steer, 0.7);
  assert.equal(loaded.cameraFollow, false);
  assert.equal(loaded.drove, true);
  assert.deepEqual(loadSettings({ getItem: () => '{' }), defaultSettings());
});
