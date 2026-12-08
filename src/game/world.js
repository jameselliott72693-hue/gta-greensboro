import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROADS, clearanceToRoad, pointOnRoad, roadYaw } from './roads.js';
import { LAKE_CENTER, reserved, sampleDistrict, SKIP_BUILDING_KINDS } from './districts.js';
import { mulberry32 } from './util.js';
import { places } from './places.js';

const UP = new THREE.Vector3(0, 1, 0);
const COLOR = new THREE.Color();

function paint(geo, hex) {
  COLOR.set(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = COLOR.r;
    arr[i * 3 + 1] = COLOR.g;
    arr[i * 3 + 2] = COLOR.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function stamp(geo, x, y, z, yaw = 0) {
  const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

function merge(scene, geos, material) {
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  for (const geo of geos) geo.dispose();
  const mesh = new THREE.Mesh(merged, material);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  scene.add(mesh);
  return mesh;
}

function aabbOf(x, z, w, d, yaw, pad = 0.15) {
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hw = (w * c + d * s) / 2 + pad;
  const hd = (w * s + d * c) / 2 + pad;
  return { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
}

const labelCache = new Map();

function labelTexture(text, bg, fg) {
  const key = `${text}|${bg}|${fg}`;
  if (labelCache.has(key)) return labelCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg;
  g.lineWidth = 10;
  g.strokeRect(8, 8, 496, 112);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 58;
  g.font = `700 ${size}px Inter, sans-serif`;
  while (g.measureText(text).width > 460 && size > 20) {
    size -= 3;
    g.font = `700 ${size}px Inter, sans-serif`;
  }
  g.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  labelCache.set(key, tex);
  return tex;
}

function addSign(scene, x, z, yaw, text, bg, fg, scale = 1) {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 2.6, 5),
    new THREE.MeshLambertMaterial({ color: 0x8d9094 }),
  );
  pole.position.set(x, 1.3, z);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3 * scale, 0.58 * scale),
    new THREE.MeshBasicMaterial({ map: labelTexture(text, bg, fg), side: THREE.DoubleSide }),
  );
  board.position.set(x, 2.55, z);
  board.rotation.y = yaw;
  scene.add(pole, board);
}

export function buildWorld(scene, colliders) {
  const rng = mulberry32(2026);
  const blockers = [];

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(980, 980),
    new THREE.MeshLambertMaterial({ color: 0x3c7638 }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const vertMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const pads = [];
  const sidewalks = [];
  const asphalt = [];
  const markings = [];
  const walls = [];
  const roofs = [];
  const windowList = [];
  const addWindow = (x, y, z, yaw) => {
    const dummy = new THREE.Object3D();
    dummy.position.set(x, y, z);
    dummy.rotation.y = yaw;
    dummy.updateMatrix();
    windowList.push(dummy.matrix.clone());
  };

  const addPad = (x0, z0, x1, z1, hex, y = 0.02) => {
    const geo = new THREE.BoxGeometry(Math.abs(x1 - x0), 0.04, Math.abs(z1 - z0));
    paint(geo, hex);
    stamp(geo, (x0 + x1) / 2, y, (z0 + z1) / 2);
    pads.push(geo);
  };
  addPad(-160, -210, 160, 90, 0xb7b2a8, 0.018);
  addPad(-280, -130, -130, 20, 0x6d8a4e, 0.018);
  addPad(145, -20, 280, 135, 0x6d8a4e, 0.018);
  addPad(-280, 110, -140, 185, 0x9aa0a6, 0.02);
  addPad(-300, -320, -145, -240, 0x9aa0a6, 0.02);
  addPad(-200, 250, -20, 340, 0x4f8a3e, 0.016);

  const sand = new THREE.Mesh(
    new THREE.CircleGeometry(LAKE_CENTER.r + 18, 40),
    new THREE.MeshLambertMaterial({ color: 0xd7c48a }),
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(LAKE_CENTER.x, 0.02, LAKE_CENTER.z);
  scene.add(sand);
  const waterMat = new THREE.MeshLambertMaterial({
    color: 0x2c86ae,
    transparent: true,
    opacity: 0.88,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE_CENTER.r, 36), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE_CENTER.x, 0.08, LAKE_CENTER.z);
  scene.add(water);

  for (const road of ROADS) {
    const yaw = roadYaw(road);
    const len = Math.hypot(road.bx - road.ax, road.bz - road.az);
    const mx = (road.ax + road.bx) / 2;
    const mz = (road.az + road.bz) / 2;
    const shoulder = road.highway ? road.width + 8 : road.width + 5.2;
    const shoulderGeo = new THREE.BoxGeometry(shoulder, 0.04, len);
    paint(shoulderGeo, road.highway ? 0x8a8175 : 0xc8c1b6);
    stamp(shoulderGeo, mx, 0.035, mz, yaw);
    sidewalks.push(shoulderGeo);
    const roadGeo = new THREE.BoxGeometry(road.width, 0.045, len);
    paint(roadGeo, road.highway ? 0x3a3f46 : 0x3e444c);
    stamp(roadGeo, mx, 0.055, mz, yaw);
    asphalt.push(roadGeo);

    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const edge = road.width / 2 - 0.45;
    for (const side of [-1, 1]) {
      const line = new THREE.BoxGeometry(0.16, 0.02, len * 0.98);
      paint(line, 0xe7e4da);
      stamp(line, mx + rx * edge * side, 0.085, mz + rz * edge * side, yaw);
      markings.push(line);
    }
    const dashes = Math.max(2, Math.floor(len / 9));
    for (let i = 1; i < dashes; i++) {
      const t = i / dashes;
      const x = road.ax + (road.bx - road.ax) * t;
      const z = road.az + (road.bz - road.az) * t;
      const offsets = road.highway ? [-3.4, 3.4] : [0];
      for (const off of offsets) {
        const dash = new THREE.BoxGeometry(road.highway ? 0.14 : 0.16, 0.02, 2.5);
        paint(dash, road.highway ? 0xf2f0e8 : 0xe6c84a);
        stamp(dash, x + rx * off, 0.086, z + rz * off, yaw);
        markings.push(dash);
      }
    }
  }

  const solid = (w, h, d, color, x, z, yaw = 0) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color }),
    );
    mesh.position.set(x, h / 2, z);
    mesh.rotation.y = yaw;
    scene.add(mesh);
    const box = aabbOf(x, z, w, d, yaw);
    colliders.add(box.minX, box.minZ, box.maxX, box.maxZ, 0, h);
    blockers.push(box);
    return mesh;
  };

  const park = (x, z, r = 1.2) => {
    for (const b of blockers) {
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return false;
    }
    if (clearanceToRoad(x, z).clearance < 1.15) return false;
    if (sampleDistrict(x, z).kind === 'water') return false;
    return true;
  };

  // Downtown canyon on South Elm so the opening block always reads as a street.
  const canyon = [
    [-19, 28, 14, 16, 0x6e8ea3],
    [19, 34, 13, 15, 0xc2b39a],
    [-19, 18, 15, 14, 0x8d4034],
    [19, 24, 14, 16, 0x4f6f86],
    [-19, 32, 13, 15, 0x9aa7b2],
    [19, 16, 14, 14, 0x7a4a3a],
    [-19, 22, 14, 15, 0xb7a48c],
    [19, 38, 13, 16, 0x5d7c90],
  ];
  [-34, -50, -88, -104].forEach((z, i) => {
    for (const side of [-1, 1]) {
      const spec = canyon[(i + (side > 0 ? 4 : 0)) % canyon.length];
      solid(12, spec[1], spec[2], spec[4], side * spec[0], z, 0);
    }
  });
  solid(16, 56, 16, 0x7f93a3, 22, 16);
  solid(14, 42, 14, 0x8d4034, -24, -16);
  addSign(scene, 14, 8, 0, 'GATE CITY TOWER', '#16324a', '#f4efe4', 1.15);
  addSign(scene, -16, -8, Math.PI, 'ELM TOWER', '#6e3228', '#f4efe4', 1.05);

  const palette = {
    downtown: [0x6e8ea3, 0x8e979e, 0xc4b7a4, 0x4e6d82, 0x9a6a52, 0xb9c4ce],
    midrise: [0x8d4034, 0xa56b45, 0xc2b39a, 0x7a5344, 0x6e7c86],
    campus: [0x8a3d32, 0xa3543c, 0xc4b59a, 0x6e3228],
    civic: [0xd8d4cc, 0xc5c0b6, 0xb7c3c8],
    houses: [0xf0e2c8, 0xd7c4a4, 0xc46b5a, 0xe7e0d2, 0xb7c4a4, 0xd8d0c4],
  };

  const tryPlace = (x, z, w, d, yaw) => {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]];
    for (const [lx, lz] of pts) {
      const wx = x + lx * c + lz * s;
      const wz = z - lx * s + lz * c;
      if (clearanceToRoad(wx, wz).clearance < 1.15) return false;
      if (reserved(wx, wz)) return false;
      const district = sampleDistrict(wx, wz);
      if (SKIP_BUILDING_KINDS.has(district.kind)) return false;
    }
    for (const b of blockers) {
      const box = aabbOf(x, z, w, d, yaw, 0.8);
      if (box.minX < b.maxX && box.maxX > b.minX && box.minZ < b.maxZ && box.maxZ > b.minZ) return false;
    }
    return true;
  };

  for (const road of ROADS) {
    if (road.highway || road.width < 9) continue;
    const len = Math.hypot(road.bx - road.ax, road.bz - road.az);
    const yaw = roadYaw(road);
    const step = road.width > 13 ? 22 : 18;
    for (let dist = 14; dist < len - 14; dist += step) {
      for (const side of [-1, 1]) {
        const t = dist / len;
        const px = road.ax + (road.bx - road.ax) * t;
        const pz = road.az + (road.bz - road.az) * t;
        const district = sampleDistrict(px, pz);
        if (SKIP_BUILDING_KINDS.has(district.kind)) continue;
        let fw = 11;
        let fd = 10;
        let h = 6;
        if (district.kind === 'downtown') {
          fw = 14; fd = 12; h = 14 + rng() * 24;
        } else if (district.kind === 'midrise') {
          fw = 13; fd = 11; h = 7 + rng() * 10;
        } else if (district.kind === 'campus') {
          fw = 16; fd = 12; h = 6 + rng() * 8;
        } else if (district.kind === 'civic') {
          fw = 14; fd = 12; h = 8 + rng() * 6;
        } else {
          fw = 7 + rng() * 3;
          fd = 8 + rng() * 2;
          h = 3.2 + rng() * 2.4;
        }
        const off = road.width / 2 + 5.2 + fd / 2;
        const rx = Math.cos(yaw);
        const rz = -Math.sin(yaw);
        const x = px + rx * side * off;
        const z = pz + rz * side * off;
        const face = Math.atan2(-rx * side, -rz * side);
        if (!tryPlace(x, z, fw, fd, face)) continue;
        const colors = palette[district.kind] || palette.houses;
        const color = colors[Math.floor(rng() * colors.length)];
        const geo = new THREE.BoxGeometry(fw, h, fd);
        paint(geo, color);
        stamp(geo, x, h / 2, z, face);
        walls.push(geo);
        if (district.kind === 'houses') {
          const roof = new THREE.ConeGeometry(Math.max(fw, fd) * 0.62, h * 0.7, 4);
          roof.rotateY(Math.PI / 4 + face);
          paint(roof, 0x6e3b2e);
          stamp(roof, x, h + h * 0.28, z, 0);
          roofs.push(roof);
        }
        const box = aabbOf(x, z, fw, fd, face);
        colliders.add(box.minX, box.minZ, box.maxX, box.maxZ, 0, h);
        blockers.push(box);
        if (h > 7) {
          const floors = Math.min(6, Math.floor(h / 3.2));
          for (let f = 0; f < floors; f++) {
            addWindow(
              x + Math.sin(face) * (fd / 2 + 0.08),
              1.6 + f * 3,
              z + Math.cos(face) * (fd / 2 + 0.08),
              face,
            );
          }
        }
      }
    }
  }

  buildLandmarks(scene, colliders, blockers, solid);

  const trunks = [];
  const canopies = [];
  const pushTree = (x, z, scale) => {
    if (!park(x, z, 0.8)) return;
    const h = 1.5 + rng() * 1.4;
    trunks.push({ x, z, h, s: 0.7 + rng() * 0.5 });
    canopies.push({ x, y: h + 0.7, z, s: scale * (0.9 + rng() * 0.7), shade: rng() });
  };
  for (let i = 0; i < 90; i++) pushTree(-190 + rng() * 170, 255 + rng() * 80, 1.3);
  for (let i = 0; i < 40; i++) {
    const a = rng() * Math.PI * 2;
    const rad = LAKE_CENTER.r + 8 + rng() * 16;
    pushTree(LAKE_CENTER.x + Math.cos(a) * rad, LAKE_CENTER.z + Math.sin(a) * rad, 1.2);
  }
  for (let i = 0; i < 16; i++) pushTree(-200 + rng() * 60, -75 + rng() * 55, 0.8);
  for (let i = 0; i < 18; i++) pushTree(-110 + rng() * 50, 90 + rng() * 60, 1);
  for (const road of ROADS) {
    if (road.highway) continue;
    const len = Math.hypot(road.bx - road.ax, road.bz - road.az);
    const yaw = roadYaw(road);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    for (let dist = 12; dist < len; dist += 26) {
      if (rng() < 0.35) continue;
      const t = dist / len;
      const side = rng() < 0.5 ? 1 : -1;
      const off = road.width / 2 + 2.6;
      pushTree(
        road.ax + (road.bx - road.ax) * t + rx * side * off,
        road.az + (road.bz - road.az) * t + rz * side * off,
        0.85,
      );
    }
  }

  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.26, 1, 5),
    new THREE.MeshLambertMaterial({ color: 0x6b4a32 }),
    Math.max(1, trunks.length),
  );
  const canopyMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0x2f7a3a }),
    Math.max(1, canopies.length),
  );
  const dummy = new THREE.Object3D();
  trunks.forEach((tree, i) => {
    dummy.position.set(tree.x, tree.h / 2, tree.z);
    dummy.scale.set(tree.s, tree.h, tree.s);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
  });
  canopies.forEach((tree, i) => {
    dummy.position.set(tree.x, tree.y, tree.z);
    dummy.scale.setScalar(tree.s);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    canopyMesh.setMatrixAt(i, dummy.matrix);
    canopyMesh.setColorAt(i, COLOR.set(tree.shade > 0.55 ? 0x3e8f45 : 0x2c6e38));
  });
  trunkMesh.instanceMatrix.needsUpdate = true;
  canopyMesh.instanceMatrix.needsUpdate = true;
  if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
  trunkMesh.count = trunks.length;
  canopyMesh.count = canopies.length;
  scene.add(trunkMesh, canopyMesh);

  const lampGeo = new THREE.BoxGeometry(0.12, 4.2, 0.12);
  const headGeo = new THREE.BoxGeometry(0.55, 0.12, 0.28);
  const lamps = [];
  for (const road of ROADS) {
    if (road.width < 10) continue;
    const len = Math.hypot(road.bx - road.ax, road.bz - road.az);
    const yaw = roadYaw(road);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const spacing = road.highway ? 48 : 34;
    for (let dist = 16; dist < len; dist += spacing) {
      const t = dist / len;
      const side = road.highway ? 1 : (Math.floor(dist / spacing) % 2 === 0 ? 1 : -1);
      const off = road.width / 2 + 1.4;
      lamps.push({
        x: road.ax + (road.bx - road.ax) * t + rx * side * off,
        z: road.az + (road.bz - road.az) * t + rz * side * off,
        spread: road.highway ? 16 : 12,
      });
    }
  }
  const poleMesh = new THREE.InstancedMesh(
    lampGeo,
    new THREE.MeshLambertMaterial({ color: 0x5c6168 }),
    Math.max(1, lamps.length),
  );
  const lampMat = new THREE.MeshLambertMaterial({
    color: 0x2a2418,
    emissive: 0xffd59a,
    emissiveIntensity: 0.05,
  });
  const headMesh = new THREE.InstancedMesh(headGeo, lampMat, Math.max(1, lamps.length));
  lamps.forEach((lamp, i) => {
    dummy.position.set(lamp.x, 2.1, lamp.z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lamp.x, 4.15, lamp.z);
    dummy.updateMatrix();
    headMesh.setMatrixAt(i, dummy.matrix);
  });
  poleMesh.count = lamps.length;
  headMesh.count = lamps.length;
  poleMesh.instanceMatrix.needsUpdate = true;
  headMesh.instanceMatrix.needsUpdate = true;
  scene.add(poleMesh, headMesh);

  const poolGeo = new THREE.CircleGeometry(1, 14);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    color: 0xffc56a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const poolMesh = new THREE.InstancedMesh(poolGeo, poolMat, Math.max(1, lamps.length));
  lamps.forEach((lamp, i) => {
    const spread = lamp.spread || 8;
    dummy.position.set(lamp.x, 0.16, lamp.z);
    dummy.scale.set(spread, 1, spread);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poolMesh.setMatrixAt(i, dummy.matrix);
  });
  poolMesh.count = lamps.length;
  poolMesh.instanceMatrix.needsUpdate = true;
  poolMesh.frustumCulled = false;
  scene.add(poolMesh);

  const bulbMat = new THREE.MeshBasicMaterial({
    color: 0xffe3a8,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const bulbMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.34, 8, 6),
    bulbMat,
    Math.max(1, lamps.length),
  );
  lamps.forEach((lamp, i) => {
    dummy.position.set(lamp.x, 4.22, lamp.z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bulbMesh.setMatrixAt(i, dummy.matrix);
  });
  bulbMesh.count = lamps.length;
  bulbMesh.instanceMatrix.needsUpdate = true;
  bulbMesh.frustumCulled = false;
  scene.add(bulbMesh);

  const windowMat = new THREE.MeshLambertMaterial({
    color: 0x1b2836,
    emissive: 0xffe1b0,
    emissiveIntensity: 0.08,
  });
  let windows = null;
  if (windowList.length) {
    windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.72, 0.95), windowMat, windowList.length);
    windowList.forEach((matrix, i) => windows.setMatrixAt(i, matrix));
    windows.instanceMatrix.needsUpdate = true;
    scene.add(windows);
  }

  merge(scene, pads, vertMat);
  merge(scene, sidewalks, vertMat.clone());
  merge(scene, asphalt, vertMat.clone());
  const markMat = vertMat.clone();
  markMat.polygonOffset = true;
  markMat.polygonOffsetFactor = -2;
  markMat.polygonOffsetUnits = -2;
  merge(scene, markings, markMat);
  merge(scene, walls, vertMat.clone());
  merge(scene, roofs, vertMat.clone());

  colliders.add(-430, -370, -386, 440);
  colliders.add(386, -370, 430, 440);
  colliders.add(-430, -370, 430, -348);
  colliders.add(-430, 400, 430, 440);

  const skyGeo = new THREE.SphereGeometry(720, 20, 14);
  const skyColors = new Float32Array(skyGeo.attributes.position.count * 3);
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(16, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff2c4, fog: false }),
  );
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(10, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xdfe7f2, fog: false }),
  );
  scene.add(sun, moon);
  const clouds = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Mesh(
      new THREE.SphereGeometry(10 + rng() * 8, 7, 6),
      new THREE.MeshLambertMaterial({ color: 0xf7f4ee, transparent: true, opacity: 0.85 }),
    );
    cloud.position.set(-200 + rng() * 400, 70 + rng() * 30, -200 + rng() * 400);
    cloud.scale.y = 0.45;
    clouds.add(cloud);
  }
  scene.add(clouds);

  const colorA = new THREE.Color();
  const colorB = new THREE.Color();
  function updateSky(top, horizon) {
    const pos = skyGeo.attributes.position;
    const col = skyGeo.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 720;
      const u = Math.max(0, Math.min(1, y * 0.6 + 0.35));
      colorA.copy(horizon).lerp(top, u * u);
      col.setXYZ(i, colorA.r, colorA.g, colorA.b);
    }
    col.needsUpdate = true;
    colorB.copy(top);
  }

  return { windowMat, lampMat, poolMat, bulbMat, lamps, waterMat, water, updateSky, sun, moon, clouds };
}

function buildLandmarks(scene, colliders, blockers, solid) {
  const fieldX = 52;
  const fieldZ = -134;
  const grass = new THREE.Mesh(
    new THREE.BoxGeometry(62, 0.12, 30),
    new THREE.MeshLambertMaterial({ color: 0x2f8a45 }),
  );
  grass.position.set(fieldX, 0.1, fieldZ);
  scene.add(grass);
  const dirt = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.14, 14),
    new THREE.MeshLambertMaterial({ color: 0xc4a06a }),
  );
  dirt.position.set(fieldX - 6, 0.16, fieldZ);
  dirt.rotation.y = Math.PI / 4;
  scene.add(dirt);
  solid(8, 5, 28, 0x1f6b3a, fieldX - 34, fieldZ);
  solid(8, 5, 28, 0x1f6b3a, fieldX + 34, fieldZ);
  solid(40, 6, 2.4, 0x163d28, fieldX, fieldZ + 11);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(16, 6, 1),
    new THREE.MeshLambertMaterial({ color: 0x143d28 }),
  );
  board.position.set(fieldX, 8, fieldZ + 12.4);
  scene.add(board);
  addSign(scene, fieldX, fieldZ + 13.2, 0, 'GREENSBORO GRASSHOPPERS', '#143d28', '#f2d15a', 1.4);
  addSign(scene, fieldX, fieldZ - 18, Math.PI, 'FIRST NATIONAL BANK FIELD', '#0e3d28', '#f4efe4', 1.35);
  for (const [x, z] of [[fieldX - 30, fieldZ - 14], [fieldX + 30, fieldZ - 14], [fieldX - 30, fieldZ + 14], [fieldX + 30, fieldZ + 14]]) {
    solid(0.6, 16, 0.6, 0x666a70, x, z);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.3, 2.2),
      new THREE.MeshLambertMaterial({ color: 0xfff1cc, emissive: 0xfff1cc, emissiveIntensity: 0.3 }),
    );
    lamp.position.set(x, 16, z);
    scene.add(lamp);
  }

  solid(28, 11, 14, 0x8d4034, -190, -70);
  solid(24, 9, 12, 0xc4b59a, -150, -70);
  solid(4, 8, 4, 0x0c2340, -142, -30);
  solid(4, 8, 4, 0x0c2340, -142, -54);
  const archFix = new THREE.Mesh(
    new THREE.BoxGeometry(16, 1.1, 1.1),
    new THREE.MeshLambertMaterial({ color: 0xe0b03a }),
  );
  archFix.position.set(-142, 7.2, -42);
  scene.add(archFix);
  addSign(scene, -142, -28, 0, 'UNC GREENSBORO', '#0c2340', '#ffd15c', 1.25);
  const fountain = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.4, 0.6, 12),
    new THREE.MeshLambertMaterial({ color: 0xd0d5dc }),
  );
  fountain.position.set(-172, 0.4, -64);
  scene.add(fountain);

  solid(26, 12, 14, 0x123a63, 178, 36);
  solid(22, 10, 12, 0xe3b23c, 236, 36);
  solid(2.2, 14, 2.2, 0x123a63, 188, 78);
  addSign(scene, 208, 78, 0, 'NC A&T STATE UNIVERSITY', '#123a63', '#ffd15c', 1.3);

  const stores = [
    [-250, 'PIEDMONT COFFEE', 0x6b3a32],
    [-222, 'ELM OUTFITTERS', 0x2f4f6f],
    [-194, 'TRIAD MARKET', 0x3d6b45],
    [-166, 'GATE CITY BOOKS', 0x8a6232],
  ];
  for (const [x, name, color] of stores) {
    solid(22, 7, 12, color, x, 172);
    addSign(scene, x, 164, Math.PI, name, '#1b1b1b', '#f4efe4', 0.95);
  }
  addSign(scene, -210, 128, 0, 'FRIENDLY CENTER', '#12382a', '#f4efe4', 1.4);

  solid(62, 12, 36, 0xd8d2c6, -252, -300);
  solid(18, 8, 14, 0xb7b1a6, -214, -300);
  addSign(scene, -214, -276, 0, 'FOUR SEASONS TOWN CENTRE', '#5c3a2e', '#f4efe4', 1.35);

  solid(34, 14, 18, 0xd9d6cf, -74, -168);
  addSign(scene, -74, -156, 0, 'GREENSBORO COLISEUM', '#22262c', '#f4efe4', 1.2);

  const hospital = places.hospital();
  const hyaw = hospital.yaw;
  const hx = hospital.x + Math.cos(hyaw) * 26;
  const hz = hospital.z - Math.sin(hyaw) * 26;
  solid(18, 14, 14, 0xf4f1ea, hx, hz, hyaw);
  addSign(scene, hx, hz + 10, hyaw, 'CONE HOSPITAL', '#f4f1ea', '#b42318', 1.15);

  const garage = places.garage();
  solid(16, 5, 10, 0xc4553a, garage.x - 16, garage.z);
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.3, 8),
    new THREE.MeshLambertMaterial({ color: 0xf0c531 }),
  );
  canopy.position.set(garage.x - 6, 3.4, garage.z);
  scene.add(canopy);
  addSign(scene, garage.x - 16, garage.z + 8, 0, 'SOUTH ELM GARAGE', '#c4553a', '#fff8e8', 1);

  const police = places.policeCar();
  solid(16, 8, 12, 0x23405f, police.x - 14, police.z);
  addSign(scene, police.x - 14, police.z + 8, 0, 'GREENSBORO POLICE', '#1d3557', '#f4efe4', 1.05);

  addSign(scene, -150, 290, 0.4, 'BUR-MIL PARK', '#5a3a22', '#f4efe4', 1.2);
  addSign(scene, -8, 330, 0.2, 'LAKE BRANDT', '#1d4e6e', '#f4efe4', 1.2);
  const dock = new THREE.Mesh(
    new THREE.BoxGeometry(3, 0.2, 14),
    new THREE.MeshLambertMaterial({ color: 0x8a6244 }),
  );
  dock.position.set(LAKE_CENTER.x - 40, 0.3, LAKE_CENTER.z);
  scene.add(dock);

  // Highway gantries. Posts collide; the span does not.
  gantry(scene, colliders, -180, 'I-40 EAST   Durham / Raleigh', 0);
  gantry(scene, colliders, 160, 'I-40 WEST   Winston-Salem', Math.PI);
  addSign(scene, -330, -214 - 18, Math.PI / 2, 'WELCOME TO GREENSBORO', '#0f5c38', '#f4efe4', 1.5);
  addSign(scene, 300, 40, -Math.PI / 2, 'I-85 NORTH  Durham', '#0f5c38', '#ffffff', 1.2);
  addSign(scene, -320, 40, Math.PI / 2, 'I-73 NORTH', '#0f5c38', '#ffffff', 1.1);

  const signs = [
    ['selm', 0.4, -11, 'SOUTH ELM STREET'],
    ['market', 0.55, 11, 'MARKET STREET'],
    ['friendly', 0.5, 9, 'FRIENDLY AVENUE'],
    ['wendover', 0.5, -12, 'WENDOVER AVENUE'],
    ['gatecity', 0.45, 10, 'GATE CITY BLVD'],
    ['spring', 0.55, -9, 'SPRING GARDEN ST'],
    ['battleground', 0.35, 10, 'BATTLEGROUND AVE'],
    ['fisher', 0.5, 9, 'FISHER AVENUE'],
  ];
  for (const [id, t, side, text] of signs) {
    const p = pointOnRoad(id, t, side);
    if (clearanceToRoad(p.x, p.z).clearance > 0.4) addSign(scene, p.x, p.z, p.yaw, text, '#0f5c38', '#ffffff', 0.9);
  }

  const ads = [
    [-80, 'GATE CITY BISCUITS'],
    [40, 'TRIAD TIRES'],
    [240, 'HOPPER FIELD TONIGHT'],
  ];
  for (const [x, text] of ads) {
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 4),
      new THREE.MeshBasicMaterial({ map: labelTexture(text, '#f4efe4', '#1a1408'), side: THREE.DoubleSide }),
    );
    board.position.set(x, 5, -214 + 20);
    scene.add(board);
    solid(0.4, 5, 0.4, 0x666, x - 4.5, -214 + 20);
    solid(0.4, 5, 0.4, 0x666, x + 4.5, -214 + 20);
  }
}

function gantry(scene, colliders, x, text, yaw) {
  const z = -214;
  for (const side of [-16, 16]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 7, 0.5),
      new THREE.MeshLambertMaterial({ color: 0x8d9094 }),
    );
    post.position.set(x + side, 3.5, z);
    scene.add(post);
    colliders.add(x + side - 0.5, z - 0.5, x + side + 0.5, z + 0.5, 0, 7);
  }
  const span = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.4, 1.2),
    new THREE.MeshLambertMaterial({ color: 0x9aa0a6 }),
  );
  span.position.set(x, 7.1, z);
  scene.add(span);
  addSign(scene, x, z + (yaw === 0 ? 0.8 : -0.8), yaw, text, '#0f5c38', '#ffffff', 1.6);
}
