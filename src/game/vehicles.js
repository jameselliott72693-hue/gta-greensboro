import * as THREE from 'three';
import { VEHICLE_TYPES } from './vehiclePhysics.js';

const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 8);
wheelGeo.rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
const glassMat = new THREE.MeshLambertMaterial({
  color: 0x9ec9d6,
  transparent: true,
  opacity: 0.5,
});
const cabinMat = new THREE.MeshLambertMaterial({ color: 0x1b232b });
const blobMat = new THREE.MeshBasicMaterial({
  color: 0x000000,
  transparent: true,
  opacity: 0.2,
  depthWrite: false,
});

let nextId = 1;

function lamp(color, emissive, intensity) {
  return new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: intensity });
}

export function buildVehicleMesh(typeId, color, type) {
  const group = new THREE.Group();
  const L = type.length;
  const W = type.width;
  const H = type.height;
  const bodyMat = new THREE.MeshLambertMaterial({ color });
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.48, L * 0.92), bodyMat);
  body.position.y = 0.48 + H * 0.12;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, H * 0.4, L * 0.42), cabinMat);
  cabin.position.set(0, body.position.y + H * 0.38, -L * 0.04);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, H * 0.26, L * 0.38), glassMat);
  glass.position.copy(cabin.position);
  group.add(body, cabin, glass);

  if (typeId === 'pickup') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, H * 0.28, L * 0.28), bodyMat);
    bed.position.set(0, body.position.y, -L * 0.3);
    group.add(bed);
  }
  if (typeId === 'van') {
    cabin.scale.set(1, 1.35, 1.45);
    cabin.position.z = -L * 0.02;
    glass.scale.set(1, 1.2, 1.3);
  }

  const wheels = [];
  const fronts = [];
  const wx = W * 0.46;
  const wz = L * 0.32;
  for (const [x, z, front] of [[-wx, wz, true], [wx, wz, true], [-wx, -wz, false], [wx, -wz, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.34, z);
    const mesh = new THREE.Mesh(wheelGeo, wheelMat);
    pivot.add(mesh);
    group.add(pivot);
    wheels.push(mesh);
    if (front) fronts.push(pivot);
  }

  const headMat = lamp(0xfff4d2, 0xfff4d2, 0.15);
  const tailMat = lamp(0x8a1818, 0xff2a2a, 0.3);
  const lampGeo = new THREE.BoxGeometry(0.2, 0.12, 0.08);
  for (const x of [-W * 0.32, W * 0.32]) {
    const head = new THREE.Mesh(lampGeo, headMat);
    head.position.set(x, body.position.y, L * 0.47);
    const tail = new THREE.Mesh(lampGeo, tailMat);
    tail.position.set(x, body.position.y, -L * 0.47);
    group.add(head, tail);
  }

  let police = null;
  if (typeId === 'police') {
    bodyMat.color.set(0xf4f4f2);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.04, H * 0.16, L * 0.7),
      new THREE.MeshLambertMaterial({ color: 0x151515 }),
    );
    stripe.position.y = body.position.y;
    const redMat = lamp(0xff3030, 0xff3030, 1);
    const blueMat = lamp(0x3060ff, 0x3060ff, 0.15);
    const bar = new THREE.BoxGeometry(0.22, 0.1, 0.32);
    const red = new THREE.Mesh(bar, redMat);
    const blue = new THREE.Mesh(bar, blueMat);
    red.position.set(-0.24, cabin.position.y + H * 0.28, 0);
    blue.position.set(0.24, cabin.position.y + H * 0.28, 0);
    group.add(stripe, red, blue);
    police = { redMat, blueMat };
  }

  if (typeId === 'taxi') {
    bodyMat.color.set(0xf0c531);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.12, 0.22),
      lamp(0x222222, 0xf0c531, 0.5),
    );
    sign.position.y = cabin.position.y + H * 0.32;
    group.add(sign);
  }

  const blob = new THREE.Mesh(new THREE.CircleGeometry(Math.max(W, 1.4) * 0.85, 10), blobMat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  group.add(blob);

  const beamGeo = new THREE.PlaneGeometry(2.4, 9);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 5.2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 0.1;
  beam.renderOrder = 2;
  group.add(beam);

  return {
    group,
    body,
    wheels,
    fronts,
    bodyMat,
    headMat,
    tailMat,
    beamMat,
    police,
    baseColor: bodyMat.color.clone(),
  };
}

export function createVehicle(scene, typeId, opts = {}) {
  const type = VEHICLE_TYPES[typeId];
  const visual = buildVehicleMesh(typeId, opts.color ?? 0x3d6ea8, type);
  scene.add(visual.group);
  const vehicle = {
    id: nextId++,
    typeId,
    type,
    mass: opts.mass || type.mass,
    x: opts.x || 0,
    z: opts.z || 0,
    yaw: opts.yaw || 0,
    speed: 0,
    lateral: 0,
    vx: 0,
    vz: 0,
    health: type.health,
    maxHealth: type.health,
    radius: type.radius,
    driver: opts.driver ?? null,
    role: opts.role || 'ambient',
    route: opts.route || null,
    loop: !!opts.loop,
    ri: opts.ri || 0,
    rd: 1,
    cruise: opts.cruise || 12,
    stuck: 0,
    blame: 0,
    exploded: false,
    steerVisual: 0,
    visual,
    group: visual.group,
  };
  syncVehicle(vehicle, 0);
  return vehicle;
}

const soot = new THREE.Color(0x161616);

export function syncVehicle(vehicle, dt) {
  const v = vehicle;
  if (v.exploded) {
    v.group.visible = false;
    return;
  }
  v.group.visible = true;
  v.group.position.set(v.x, 0, v.z);
  v.group.rotation.y = v.yaw;
  v.visual.body.rotation.z = THREE.MathUtils.lerp(v.visual.body.rotation.z, -v.steerVisual * 0.08, 0.2);
  const spin = v.speed * dt * 2.4;
  for (const wheel of v.visual.wheels) wheel.rotation.x += spin;
  const steerAngle = v.steerVisual * 0.45;
  for (const pivot of v.visual.fronts) pivot.rotation.y = steerAngle;
  const damage = 1 - v.health / v.maxHealth;
  v.visual.bodyMat.color.copy(v.visual.baseColor).lerp(soot, damage * 0.8);
  v.visual.headMat.emissiveIntensity = 0.15;
  v.visual.tailMat.emissiveIntensity = 0.25;
  if (v.visual.police) {
    const blink = Math.floor(performance.now() / 160) % 2 === 0;
    v.visual.police.redMat.emissiveIntensity = blink ? 2.2 : 0.05;
    v.visual.police.blueMat.emissiveIntensity = blink ? 0.05 : 2.2;
  }
}

export function setBrakeLights(vehicle, braking) {
  vehicle.visual.tailMat.emissiveIntensity = braking ? 1.6 : 0.25;
}

export function setHeadlights(vehicle, night) {
  const lit = Math.max(0, night);
  vehicle.visual.headMat.emissiveIntensity = 0.15 + lit * 2.6;
  vehicle.visual.tailMat.emissiveIntensity = Math.max(vehicle.visual.tailMat.emissiveIntensity, 0.25 + lit * 1.1);
  if (vehicle.visual.beamMat) vehicle.visual.beamMat.opacity = Math.min(0.72, lit * 0.5);
}
