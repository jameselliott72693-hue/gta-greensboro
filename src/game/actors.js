import * as THREE from 'three';
import { angDiff, clamp } from './util.js';
import { vehicleAxes } from './vehiclePhysics.js';
import { sidewalkLoop, shuttle, LOOP_CCW, LOOP_CW } from './roads.js';

const SHIRTS = [0xc4473a, 0x2f6fad, 0xe6b23c, 0x3d8b62, 0x6b4c9a, 0xd07a3a, 0xf2f2f2, 0x243044];
const PANTS = [0x243044, 0x3a332c, 0x1d3557, 0x4a3b32];
const SKIN = [0xd2a07a, 0xc68642, 0x8d5524, 0xf1c7a0, 0x6b3e26];

const limb = new THREE.BoxGeometry(0.16, 0.52, 0.16);
limb.translate(0, -0.26, 0);
const torsoGeo = new THREE.BoxGeometry(0.42, 0.48, 0.22);
const headGeo = new THREE.SphereGeometry(0.16, 8, 6);
const armGeo = new THREE.BoxGeometry(0.12, 0.42, 0.12);
armGeo.translate(0, -0.18, 0);

export function buildPerson(colors, scale = 1) {
  const group = new THREE.Group();
  const skin = new THREE.MeshLambertMaterial({ color: colors.skin });
  const shirt = new THREE.MeshLambertMaterial({ color: colors.shirt });
  const pants = new THREE.MeshLambertMaterial({ color: colors.pants });
  const legL = new THREE.Mesh(limb, pants);
  const legR = new THREE.Mesh(limb, pants);
  legL.position.set(-0.11, 0.64, 0);
  legR.position.set(0.11, 0.64, 0);
  const torso = new THREE.Mesh(torsoGeo, shirt);
  torso.position.y = 0.92;
  const head = new THREE.Mesh(headGeo, skin);
  head.position.y = 1.32;
  const armL = new THREE.Mesh(armGeo, shirt);
  const armR = new THREE.Mesh(armGeo, shirt);
  armL.position.set(-0.3, 1.12, 0);
  armR.position.set(0.3, 1.12, 0);
  group.add(legL, legR, torso, head, armL, armR);
  group.scale.setScalar(scale);
  group.userData.legs = [legL, legR];
  return group;
}

export function createPed(scene, route, offset = 0) {
  const mesh = buildPerson({
    skin: SKIN[Math.floor(Math.random() * SKIN.length)],
    shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
    pants: PANTS[Math.floor(Math.random() * PANTS.length)],
  }, 1.18);
  scene.add(mesh);
  const start = route.length ? route[offset % route.length] : { x: 0, z: 0, yaw: 0 };
  return {
    mesh,
    route,
    ri: offset % route.length,
    rd: 1,
    x: start.x,
    z: start.z,
    y: 0,
    yaw: start.yaw || 0,
    vy: 0,
    down: 0,
    scare: 0,
    scareX: 0,
    scareZ: 0,
    phase: Math.random() * 6,
    walk: 0,
    hitLock: 0,
    knocked: false,
  };
}

export function createPopulationRoutes() {
  const loops = [
    sidewalkLoop('selm', 1),
    sidewalkLoop('selm', -1),
    sidewalkLoop('market', 1),
    sidewalkLoop('market', -1),
    sidewalkLoop('spring', 1),
    sidewalkLoop('fcdrive', 1),
    sidewalkLoop('benbow', -1),
    sidewalkLoop('fisher', 1),
    sidewalkLoop('nelm', -1),
    sidewalkLoop('friendly', 1),
  ].filter((r) => r.length > 2);
  return loops;
}

export function trafficRoutes() {
  const ping = (id, lane, cruise) => ({ pts: shuttle(id, lane), loop: false, cruise });
  return [
    { pts: LOOP_CW, loop: true, cruise: 28 },
    { pts: LOOP_CW, loop: true, cruise: 24 },
    { pts: LOOP_CW, loop: true, cruise: 30 },
    { pts: LOOP_CCW, loop: true, cruise: 26 },
    { pts: LOOP_CCW, loop: true, cruise: 22 },
    ping('selm', -1, 12),
    ping('selm', 1, 12),
    ping('market', 1, 13),
    ping('wendover', -1, 16),
    ping('spring', 1, 11),
    ping('battleground', 1, 14),
    ping('gatecity', -1, 14),
  ];
}

export function steerTo(car, tx, tz, speedLimit, vehicles) {
  const dx = tx - car.x;
  const dz = tz - car.z;
  const desired = Math.atan2(dx, dz);
  const diff = angDiff(car.yaw, desired);
  const ax = vehicleAxes(car.yaw);
  let steer = clamp(diff * (car.role === 'cop' ? 2.3 : 1.7), -1, 1);
  const aheadX = car.x + ax.fx * 7;
  const aheadZ = car.z + ax.fz * 7;
  let throttle = Math.abs(diff) > 1 ? 0.25 : 1;
  let brake = 0;
  if (car.speed > speedLimit) {
    throttle = 0;
    brake = 0.5;
  }
  let block = 99;
  for (const other of vehicles) {
    if (other === car || other.exploded) continue;
    const ox = other.x - car.x;
    const oz = other.z - car.z;
    const forward = ox * ax.fx + oz * ax.fz;
    const lat = Math.abs(ox * ax.rx + oz * ax.rz);
    if (forward > 0.5 && forward < 12 && lat < 2.15 && forward < block) block = forward;
  }
  if (block < 11) {
    throttle = 0;
    brake = block < 6.5 ? 1 : 0.4;
  }
  return { throttle, brake, steer, handbrake: false, clearAhead: aheadX, clearZ: aheadZ };
}

export function updatePed(ped, dt, scareFrom) {
  ped.hitLock = Math.max(0, ped.hitLock - dt);
  if (ped.down > 0) {
    ped.down -= dt;
    ped.vy -= 20 * dt;
    ped.y += ped.vy * dt;
    if (ped.y <= 0) {
      ped.y = 0;
      ped.vy = 0;
    }
    ped.x += ped.kx * dt;
    ped.z += ped.kz * dt;
    ped.kx *= 0.92;
    ped.kz *= 0.92;
    ped.mesh.position.set(ped.x, ped.y, ped.z);
    ped.mesh.rotation.x = ped.down > 0.4 ? 1.15 : 0.4;
    ped.mesh.rotation.y = ped.yaw;
    return;
  }
  ped.mesh.rotation.x = 0;
  if (scareFrom) {
    ped.scare = 2.4;
    ped.scareX = scareFrom.x;
    ped.scareZ = scareFrom.z;
  }
  let speed = 1.45;
  if (ped.scare > 0) {
    ped.scare -= dt;
    ped.yaw = Math.atan2(ped.x - ped.scareX, ped.z - ped.scareZ);
    speed = 4.3;
  } else if (ped.route && ped.route.length) {
    const target = ped.route[ped.ri];
    const dx = target.x - ped.x;
    const dz = target.z - ped.z;
    if (Math.hypot(dx, dz) < 1.4) {
      ped.ri += ped.rd;
      if (ped.ri >= ped.route.length) {
        ped.ri = ped.route.length - 2;
        ped.rd = -1;
      }
      if (ped.ri < 0) {
        ped.ri = 1;
        ped.rd = 1;
      }
    } else {
      ped.yaw = Math.atan2(dx, dz);
    }
  }
  ped.x += Math.sin(ped.yaw) * speed * dt;
  ped.z += Math.cos(ped.yaw) * speed * dt;
  ped.phase += dt * speed * 2.2;
  ped.walk = speed;
  const swing = Math.sin(ped.phase) * (speed > 2 ? 0.9 : 0.55);
  const [legL, legR] = ped.mesh.userData.legs;
  legL.rotation.x = swing;
  legR.rotation.x = -swing;
  ped.mesh.position.set(ped.x, Math.abs(Math.sin(ped.phase)) * 0.04, ped.z);
  ped.mesh.rotation.y = ped.yaw;
}

export function knockPed(ped, vx, vz) {
  if (ped.down > 0) return false;
  ped.down = 2.3;
  ped.vy = 4.2;
  ped.kx = vx * 0.35;
  ped.kz = vz * 0.35;
  ped.scare = 3;
  return true;
}
