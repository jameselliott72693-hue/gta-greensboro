/** Stylized Greensboro road network. 1 unit = 1 meter. +x east, +z north. */

export const I40_Z = -214;

export const ROADS = [
  { id: 'i40', name: 'I-40', ax: -370, az: I40_Z, bx: 370, bz: I40_Z, width: 26, highway: true },
  { id: 'i85', name: 'I-85', ax: 304, az: -236, bx: 304, bz: 248, width: 24, highway: true },
  { id: 'i840', name: 'I-840', ax: -250, az: 228, bx: 330, bz: 228, width: 22, highway: true },
  { id: 'i73', name: 'I-73', ax: -304, az: -236, bx: -304, bz: 196, width: 22, highway: true },
  { id: 'loopnw', name: 'Urban Loop', ax: -304, az: 196, bx: -250, bz: 228, width: 20, highway: true },

  { id: 'selm', name: 'South Elm Street', ax: 0, az: 0, bx: 0, bz: -200, width: 16 },
  { id: 'nelm', name: 'North Elm Street', ax: 0, az: 0, bx: 0, bz: 210, width: 16 },
  { id: 'market', name: 'Market Street', ax: -160, az: 0, bx: 170, bz: 0, width: 16 },
  { id: 'wmarket', name: 'West Market Street', ax: -290, az: 0, bx: -160, bz: 0, width: 13 },
  { id: 'emarket', name: 'East Market Street', ax: 170, az: 0, bx: 255, bz: 26, width: 13 },

  { id: 'washington', name: 'Washington Street', ax: -140, az: -64, bx: 140, bz: -64, width: 11 },
  { id: 'smith', name: 'Smith Street', ax: -130, az: 64, bx: 130, bz: 64, width: 11 },
  { id: 'fisher', name: 'Fisher Avenue', ax: -120, az: 118, bx: 140, bz: 118, width: 12 },
  { id: 'bellemeade', name: 'Bellemeade Street', ax: -110, az: -112, bx: 110, bz: -112, width: 12 },
  { id: 'greene', name: 'Greene Street', ax: -64, az: -150, bx: -64, bz: 140, width: 11 },
  { id: 'davie', name: 'Davie Street', ax: 64, az: -150, bx: 64, bz: 120, width: 11 },
  { id: 'eugene', name: 'Eugene Street', ax: -120, az: -150, bx: -120, bz: 90, width: 11 },
  { id: 'lindsay', name: 'Lindsay Street', ax: 120, az: -90, bx: 120, bz: 160, width: 11 },

  { id: 'friendly', name: 'Friendly Avenue', ax: -290, az: 58, bx: -16, bz: 58, width: 12 },
  { id: 'wendover', name: 'Wendover Avenue', ax: -300, az: -96, bx: 300, bz: -96, width: 16 },
  { id: 'gatecity', name: 'Gate City Boulevard', ax: -240, az: -186, bx: 180, bz: -186, width: 14 },
  { id: 'spring', name: 'Spring Garden Street', ax: -280, az: -42, bx: -8, bz: -42, width: 12 },
  { id: 'tate', name: 'Tate Street', ax: -172, az: -120, bx: -172, bz: 28, width: 11 },
  { id: 'aycock', name: 'Aycock Street', ax: -136, az: -88, bx: -136, bz: 40, width: 10 },

  { id: 'battleground', name: 'Battleground Avenue', ax: 20, az: 96, bx: -186, bz: 328, width: 14 },
  { id: 'lawndale', name: 'Lawndale Drive', ax: 104, az: 40, bx: 104, bz: 255, width: 12 },
  { id: 'lakeshore', name: 'Lake Brandt Road', ax: 104, az: 255, bx: -36, bz: 368, width: 10 },
  { id: 'newgarden', name: 'New Garden Road', ax: -200, az: 198, bx: 140, bz: 250, width: 12 },
  { id: 'pisgah', name: 'Pisgah Church Road', ax: -80, az: 172, bx: 180, bz: 172, width: 11 },

  { id: 'holden', name: 'Holden Road', ax: -252, az: -130, bx: -252, bz: 165, width: 12 },
  { id: 'fcdrive', name: 'Friendly Center Drive', ax: -280, az: 152, bx: -140, bz: 152, width: 14 },
  { id: 'pembroke', name: 'Pembroke Road', ax: -204, az: 58, bx: -204, bz: 175, width: 11 },

  { id: 'highpoint', name: 'High Point Road', ax: -160, az: -186, bx: -250, bz: -248, width: 12 },
  { id: 'fsblvd', name: 'Four Seasons Boulevard', ax: -300, az: -268, bx: -145, bz: -268, width: 14 },
  { id: 'koury', name: 'Koury Boulevard', ax: -214, az: -248, bx: -214, bz: -300, width: 12 },

  { id: 'bessemer', name: 'Bessemer Avenue', ax: 155, az: -28, bx: 260, bz: 96, width: 11 },
  { id: 'benbow', name: 'Benbow Road', ax: 208, az: -12, bx: 208, bz: 125, width: 11 },
  { id: 'summit', name: 'Summit Avenue', ax: 78, az: 24, bx: 156, bz: 168, width: 12 },

  { id: 'stadium', name: 'Stadium Drive', ax: 0, az: -158, bx: 96, bz: -158, width: 12 },
  { id: 'colblvd', name: 'Coliseum Boulevard', ax: -36, az: -186, bx: -36, bz: -230, width: 12 },
  { id: 'lee', name: 'Lee Street', ax: -120, az: -150, bx: 60, bz: -150, width: 11 },
  { id: 'bryan', name: 'Bryan Boulevard', ax: -230, az: -128, bx: 36, bz: -128, width: 13 },
];

export function roadById(id) {
  const road = ROADS.find((r) => r.id === id);
  if (!road) throw new Error(`Unknown road ${id}`);
  return road;
}

export function roadYaw(road) {
  return Math.atan2(road.bx - road.ax, road.bz - road.az);
}

export function pointSegDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  const x = ax + dx * t;
  const z = az + dz * t;
  return Math.hypot(px - x, pz - z);
}

/** Signed sidewalk/lane offset: positive is to the right of a→b travel. */
export function pointOnRoad(id, t, side = 0) {
  const road = roadById(id);
  const yaw = roadYaw(road);
  const x = road.ax + (road.bx - road.ax) * t + Math.cos(yaw) * side;
  const z = road.az + (road.bz - road.az) * t - Math.sin(yaw) * side;
  return { x, z, yaw, road };
}

export function clearanceToRoad(x, z) {
  let clearance = Infinity;
  let road = null;
  let dist = Infinity;
  for (const r of ROADS) {
    const d = pointSegDist(x, z, r.ax, r.az, r.bx, r.bz);
    const c = d - r.width / 2;
    if (c < clearance) {
      clearance = c;
      dist = d;
      road = r;
    }
  }
  return { clearance, dist, road };
}

export function streetAt(x, z) {
  const { clearance, road } = clearanceToRoad(x, z);
  if (!road || clearance > 16) return '';
  return road.name;
}

export function shuttle(id, lane = 1) {
  const road = roadById(id);
  const yaw = roadYaw(road);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const off = lane * Math.min(2.45, road.width * 0.16);
  const len = Math.hypot(road.bx - road.ax, road.bz - road.az);
  const inset = Math.min(16, len * 0.1);
  const pts = [];
  for (const dist of [inset, len - inset]) {
    const t = dist / len;
    pts.push({
      x: road.ax + (road.bx - road.ax) * t + rx * off,
      z: road.az + (road.bz - road.az) * t + rz * off,
    });
  }
  return pts;
}

/** Clockwise beltway: I-40 east, I-85 north, I-840 west, Urban Loop, I-73 south. */
export const LOOP_CW = [
  { x: -330, z: I40_Z - 5 },
  { x: 270, z: I40_Z - 5 },
  { x: 309, z: -190 },
  { x: 309, z: 190 },
  { x: 250, z: 234 },
  { x: -180, z: 234 },
  { x: -278, z: 212 },
  { x: -309, z: 150 },
  { x: -309, z: -190 },
  { x: -309, z: I40_Z - 5 },
  { x: -240, z: I40_Z - 5 },
];

export const LOOP_CCW = [
  { x: -240, z: I40_Z + 5 },
  { x: -309, z: I40_Z + 5 },
  { x: -299, z: -170 },
  { x: -299, z: 160 },
  { x: -276, z: 210 },
  { x: -160, z: 222 },
  { x: 260, z: 222 },
  { x: 299, z: 170 },
  { x: 299, z: -180 },
  { x: 250, z: I40_Z + 5 },
];

const PARK_ROADS = ['selm', 'nelm', 'market', 'friendly', 'spring', 'wendover', 'gatecity', 'fcdrive', 'benbow', 'davie', 'greene'];

export function parkingSpots(exclude = [], limit = 14) {
  const spots = [];
  for (const id of PARK_ROADS) {
    const road = roadById(id);
    const len = Math.hypot(road.bx - road.ax, road.bz - road.az);
    const step = 46;
    for (let dist = 28; dist < len - 22; dist += step) {
      for (const lane of [1, -1]) {
        const t = dist / len;
        const curb = lane * (road.width / 2 - 1.85);
        const p = pointOnRoad(id, t, curb);
        if (p.x < -340 || p.x > 340 || p.z < -320 || p.z > 360) continue;
        if (overlapsOtherRoad(p.x, p.z, id)) continue;
        if (exclude.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < (e.r || 10))) continue;
        if (spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 12)) continue;
        spots.push({ x: p.x, z: p.z, yaw: p.yaw + (lane > 0 ? 0 : Math.PI), roadId: id });
        if (spots.length >= limit) return spots;
      }
    }
  }
  return spots;
}

function overlapsOtherRoad(x, z, selfId) {
  for (const r of ROADS) {
    if (r.id === selfId) continue;
    const d = pointSegDist(x, z, r.ax, r.az, r.bx, r.bz) - r.width / 2;
    if (d < 2.2) return true;
  }
  return false;
}

export function sidewalkLoop(id, side) {
  const road = roadById(id);
  const len = Math.hypot(road.bx - road.ax, road.bz - road.az);
  const off = side * (road.width / 2 + 2.4);
  const pts = [];
  const steps = Math.max(2, Math.floor(len / 18));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    pts.push(pointOnRoad(id, t, off));
  }
  return pts;
}
