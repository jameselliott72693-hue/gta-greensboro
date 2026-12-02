import assert from 'node:assert/strict';
import test from 'node:test';
import { clearanceToRoad, LOOP_CCW, LOOP_CW, parkingSpots, shuttle, streetAt } from '../src/game/roads.js';
import { places } from '../src/game/places.js';
import { sampleDistrict } from '../src/game/districts.js';
import { collideCircle } from '../src/game/collision.js';
import { separateVehicles, stepVehicle, VEHICLE_TYPES } from '../src/game/vehiclePhysics.js';
import { buildMissions, MissionDirector } from '../src/game/missions.js';

test('downtown and landmarks resolve to the right neighborhoods', () => {
  assert.equal(sampleDistrict(0, 0).name, 'Downtown Greensboro');
  assert.equal(sampleDistrict(50, -160).name, 'Hopper Field');
  assert.equal(sampleDistrict(-170, -42).name, 'UNCG');
  assert.equal(sampleDistrict(200, 50).name, 'NC A&T');
  assert.equal(sampleDistrict(-190, 150).name, 'Friendly Center');
  assert.equal(sampleDistrict(-210, -270).name, 'Four Seasons');
  assert.equal(sampleDistrict(28, 342).name, 'Lake Brandt');
  assert.equal(sampleDistrict(28, 342).kind, 'water');
  assert.equal(sampleDistrict(-110, 290).name, 'Bur-Mil Park');
  assert.equal(sampleDistrict(-30, -175).name, 'Greensboro Coliseum');
  assert.equal(sampleDistrict(130, 110).name, 'Cone Hospital');
  assert.equal(sampleDistrict(0, -214).name, 'I-40');
  assert.equal(sampleDistrict(304, 20).name, 'I-85');
  assert.equal(sampleDistrict(20, 228).name, 'I-840');
  assert.equal(sampleDistrict(-304, 10).name, 'I-73');
  assert.equal(sampleDistrict(-40, 130).name, 'Fisher Park');
  assert.equal(sampleDistrict(60, 190).name, 'Irving Park');
  assert.equal(sampleDistrict(-80, -50).name, 'Lindley Park');
});

test('player spawn is on the South Elm sidewalk and the hero car is in the lane', () => {
  const spawn = places.player();
  const hero = places.hero();
  assert.equal(streetAt(spawn.x, spawn.z), 'South Elm Street');
  assert.ok(clearanceToRoad(spawn.x, spawn.z).clearance > 0, 'spawn should be off the asphalt');
  assert.ok(clearanceToRoad(hero.x, hero.z).clearance < 0, 'hero car should be on asphalt');
  assert.equal(sampleDistrict(spawn.x, spawn.z).name, 'Downtown Greensboro');
});

test('beltway and shuttle waypoints stay on asphalt', () => {
  for (const [name, loop] of [['cw', LOOP_CW], ['ccw', LOOP_CCW]]) {
    for (const p of loop) {
      const c = clearanceToRoad(p.x, p.z).clearance;
      assert.ok(c < 0.4, `${name} point ${p.x},${p.z} clearance ${c}`);
    }
  }
  for (const id of ['selm', 'market', 'wendover', 'spring', 'friendly', 'battleground', 'i40']) {
    for (const p of shuttle(id, 1)) {
      assert.ok(clearanceToRoad(p.x, p.z).clearance < 0, `${id} shuttle off road`);
    }
  }
});

test('parking spots sit in a lane and clear of intersections', () => {
  const hero = places.hero();
  const spots = parkingSpots([{ x: hero.x, z: hero.z, r: 12 }], 14);
  assert.ok(spots.length >= 8, `expected several spots, got ${spots.length}`);
  for (const s of spots) {
    assert.ok(clearanceToRoad(s.x, s.z).clearance < 0, 'spot off asphalt');
    assert.ok(Math.hypot(s.x - hero.x, s.z - hero.z) > 10);
  }
});

test('mission markers are reachable from the road network', () => {
  const missions = buildMissions();
  const ids = new Set();
  assert.equal(missions.length, 5);
  for (const mission of missions) {
    assert.ok(!ids.has(mission.id));
    ids.add(mission.id);
    const points = [mission.start, ...mission.stages];
    for (const p of points) {
      const c = clearanceToRoad(p.x, p.z).clearance;
      assert.ok(c < 8, `${mission.id} clearance ${c.toFixed(2)} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
    }
  }
});

test('mission director starts, advances, pays, and times out', () => {
  const director = new MissionDirector();
  const hopper = director.list.find((m) => m.id === 'hopper');
  assert.equal(director.tryStart(0, 0), null);
  const started = director.tryStart(hopper.start.x, hopper.start.z);
  assert.equal(started.title, 'Hopper Run');
  const stage = started.stages[0];
  let events = director.update(0.1, stage.x, stage.z);
  assert.equal(events[0].type, 'advance');
  const drop = director.objective();
  events = director.update(0.1, drop.x, drop.z);
  assert.equal(events[0].type, 'complete');
  assert.equal(events[0].mission.reward, 600);
  assert.equal(director.active, null);

  const again = director.list.find((m) => m.id === 'rally');
  director.tryStart(again.start.x, again.start.z);
  events = director.update(200, again.start.x, again.start.z);
  assert.equal(events[0].type, 'fail');
  assert.match(events[0].reason, /Time/);
});

test('circle collision stops a body at a wall and slides', () => {
  const boxes = [{ minX: 2, maxX: 8, minZ: -3, maxZ: 3 }];
  const hit = collideCircle(2.4, 0, 10, 2, 1, boxes);
  assert.ok(hit.x <= 1.05, `x ${hit.x}`);
  assert.ok(hit.vx < 1, `vx ${hit.vx}`);
  assert.ok(hit.impact > 5);
  assert.ok(hit.vz > 0);
});

test('coupe accelerates, steers, and brakes', () => {
  const car = {
    x: 0, z: 0, yaw: 0, speed: 0, lateral: 0, vx: 0, vz: 0,
    radius: 1.3, type: VEHICLE_TYPES.sports,
  };
  for (let i = 0; i < 150; i++) {
    stepVehicle(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, 1 / 60);
  }
  assert.ok(car.speed > 20, `speed ${car.speed}`);
  assert.ok(car.z > 8, `z ${car.z}`);
  const peak = car.speed;
  for (let i = 0; i < 40; i++) {
    stepVehicle(car, { throttle: 0, brake: 0, steer: 1, handbrake: false }, 1 / 60);
  }
  assert.ok(car.yaw > 0.25, `yaw ${car.yaw}`);
  for (let i = 0; i < 100; i++) {
    stepVehicle(car, { throttle: 0, brake: 1, steer: 0, handbrake: false }, 1 / 60);
  }
  assert.ok(car.speed < peak * 0.25, `braked ${car.speed}`);
});

test('a wall scrubs speed instead of letting the car tunnel', () => {
  const car = {
    x: 0, z: 0, yaw: Math.PI / 2, speed: 24, lateral: 0, vx: 24, vz: 0,
    radius: 1.3, type: VEHICLE_TYPES.sedan,
  };
  const boxes = [{ minX: 4, maxX: 10, minZ: -4, maxZ: 4 }];
  for (let i = 0; i < 40; i++) {
    stepVehicle(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, 1 / 60, boxes);
  }
  assert.ok(car.x < 4, `tunneled to ${car.x}`);
});

test('two cars separate when they overlap', () => {
  const make = (x, vx) => ({
    x, z: 0, yaw: Math.PI / 2, speed: vx, lateral: 0, vx, vz: 0,
    radius: 1.4, mass: 1, exploded: false, type: VEHICLE_TYPES.sedan,
  });
  const a = make(0, 12);
  const b = make(2, 0);
  const hits = separateVehicles([a, b]);
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 2.75);
  assert.ok(hits.length >= 1);
  assert.ok(hits[0].rel > 4);
});
