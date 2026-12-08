import assert from 'node:assert/strict';
import test from 'node:test';
import { clearanceToRoad, pointOnRoad } from '../src/game/roads.js';
import { places } from '../src/game/places.js';
import { buildMissions } from '../src/game/missions.js';
import { closestNodeId, followRoute, graphInfo, planRoute, pointAlong } from '../src/game/nav.js';

function bend(points) {
  const a = points[0];
  const b = points[points.length - 1];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz || 1;
  let max = 0;
  for (const p of points) {
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    max = Math.max(max, Math.hypot(p.x - x, p.z - z));
  }
  return max;
}

function samplesOnRoads(points) {
  let off = 0;
  const span = [];
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    span.push(walked);
    walked += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  span.push(walked);
  for (let dist = 0; dist <= walked; dist += 8) {
    const at = pointAlong(points, dist);
    if (!at) continue;
    if (dist < 22 || walked - dist < 22) continue;
    const clearance = clearanceToRoad(at.x, at.z);
    if (clearance.dist > 11) off += 1;
  }
  return off;
}

test('the road graph connects crossings instead of treating every street as an island', () => {
  const info = graphInfo();
  assert.ok(info.nodes > 40, `nodes ${info.nodes}`);
  assert.ok(info.edges > info.nodes, `edges ${info.edges} nodes ${info.nodes}`);
  assert.equal(info.components, 1, `components ${info.components} bridges ${JSON.stringify(info.bridges)}`);
  for (const bridge of info.bridges) {
    assert.ok(bridge.span <= 36, `${bridge.from} to ${bridge.to} spans ${bridge.span}`);
  }
});

test('every mission stage routes along streets from the previous point, on foot and from a lane', () => {
  const spawn = places.player();
  const hero = places.hero();
  for (const mission of buildMissions()) {
    const stops = [mission.start, ...mission.stages];
    const fromFoot = planRoute(spawn.x, spawn.z, stops[0].x, stops[0].z);
    const fromCar = planRoute(hero.x, hero.z, stops[0].x, stops[0].z);
    for (const route of [fromFoot, fromCar]) {
      assert.ok(route.length > 1, mission.id);
      assert.ok(samplesOnRoads(route.points) === 0, `${mission.id} leaves the roads`);
    }
    let cursor = stops[0];
    for (let i = 1; i < stops.length; i++) {
      const next = stops[i];
      const route = planRoute(cursor.x, cursor.z, next.x, next.z);
      const straight = Math.hypot(next.x - cursor.x, next.z - cursor.z);
      assert.ok(route.length + 1 >= straight, `${mission.id} stage ${i} shorter than straight`);
      assert.equal(samplesOnRoads(route.points), 0, `${mission.id} stage ${i} leaves the roads`);
      cursor = next;
    }
  }
});

test('Hopper Run bends onto Stadium Drive instead of cutting the block', () => {
  const start = pointOnRoad('selm', 0.26, -10);
  const goal = pointOnRoad('stadium', 0.62, 0);
  const route = planRoute(start.x, start.z, goal.x, goal.z);
  assert.ok(bend(route.points) > 20, `bend ${bend(route.points)}`);
  const corner = route.points.some((p) => Math.hypot(p.x - 0, p.z + 158) < 8);
  assert.ok(corner, 'route should pass the South Elm / Stadium Drive corner');
  const followed = followRoute(route.points, start.x, start.z);
  assert.match(followed.hint, /Stadium Drive|Turn/);
  assert.ok(followed.remain > Math.hypot(goal.x - start.x, goal.z - start.z) * 0.95);
});

test('the rally checkpoints follow the loop instead of a straight chord', () => {
  const a = pointOnRoad('i40', 0.62, 0);
  const b = pointOnRoad('i85', 0.5, 0);
  const route = planRoute(a.x, a.z, b.x, b.z);
  const straight = Math.hypot(b.x - a.x, b.z - a.z);
  assert.ok(bend(route.points) > 25, `bend ${bend(route.points).toFixed(1)}`);
  assert.ok(route.length > straight * 1.05, `route ${route.length.toFixed(0)} straight ${straight.toFixed(0)}`);
  assert.equal(samplesOnRoads(route.points), 0);
});

test('leaving the polyline is detectable and a fresh route still reaches the target', () => {
  const start = places.player();
  const goal = pointOnRoad('spring', 0.39, 0);
  const route = planRoute(start.x, start.z, goal.x, goal.z);
  const on = followRoute(route.points, start.x, start.z);
  assert.ok(on.dist < 12, `expected to be on the route, dist ${on.dist}`);
  const off = followRoute(route.points, start.x + 40, start.z + 40);
  assert.ok(off.dist > 18, `expected to be off the route, dist ${off.dist}`);
  const again = planRoute(start.x + 40, start.z + 40, goal.x, goal.z);
  assert.equal(samplesOnRoads(again.points), 0);
  assert.notEqual(closestNodeId(start.x, start.z), closestNodeId(goal.x, goal.z));
});

test('planning a few hundred routes stays cheap', () => {
  const missions = buildMissions();
  const points = [places.player(), places.hero()];
  for (const mission of missions) points.push(mission.start, ...mission.stages);
  const started = Date.now();
  let n = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = 0; j < points.length; j++) {
      if (i === j) continue;
      const route = planRoute(points[i].x, points[i].z, points[j].x, points[j].z);
      assert.ok(route.points.length >= 2);
      n += 1;
    }
  }
  const elapsed = Date.now() - started;
  assert.ok(n > 50);
  assert.ok(elapsed < 250, `${n} routes took ${elapsed}ms`);
});
