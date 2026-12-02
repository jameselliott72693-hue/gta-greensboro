export function circleAabb(cx, cz, r, b) {
  const closestX = Math.max(b.minX, Math.min(cx, b.maxX));
  const closestZ = Math.max(b.minZ, Math.min(cz, b.maxZ));
  let dx = cx - closestX;
  let dz = cz - closestZ;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 < 1e-10) {
    const left = cx - b.minX;
    const right = b.maxX - cx;
    const down = cz - b.minZ;
    const up = b.maxZ - cz;
    const m = Math.min(left, right, down, up);
    if (m === left) return { nx: -1, nz: 0, pen: r + left };
    if (m === right) return { nx: 1, nz: 0, pen: r + right };
    if (m === down) return { nx: 0, nz: -1, pen: r + down };
    return { nx: 0, nz: 1, pen: r + up };
  }
  const d = Math.sqrt(d2);
  return { nx: dx / d, nz: dz / d, pen: r - d };
}

export function collideCircle(x, z, vx, vz, radius, boxes) {
  let impact = 0;
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < boxes.length; i++) {
      const hit = circleAabb(x, z, radius, boxes[i]);
      if (!hit) continue;
      x += hit.nx * hit.pen;
      z += hit.nz * hit.pen;
      const vn = vx * hit.nx + vz * hit.nz;
      if (vn < 0) {
        vx -= hit.nx * vn;
        vz -= hit.nz * vn;
        if (-vn > impact) impact = -vn;
      }
    }
  }
  return { x, z, vx, vz, impact };
}

export class ColliderWorld {
  constructor(cell = 48) {
    this.cell = cell;
    this.boxes = [];
    this.grid = new Map();
  }

  add(minX, minZ, maxX, maxZ, minY = 0, maxY = 20) {
    const box = { minX, minZ, maxX, maxZ, minY, maxY };
    const index = this.boxes.length;
    this.boxes.push(box);
    const x0 = Math.floor(minX / this.cell);
    const x1 = Math.floor(maxX / this.cell);
    const z0 = Math.floor(minZ / this.cell);
    const z1 = Math.floor(maxZ / this.cell);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = `${gx},${gz}`;
        let bucket = this.grid.get(key);
        if (!bucket) {
          bucket = [];
          this.grid.set(key, bucket);
        }
        bucket.push(index);
      }
    }
    return box;
  }

  query(x, z, radius) {
    const x0 = Math.floor((x - radius) / this.cell);
    const x1 = Math.floor((x + radius) / this.cell);
    const z0 = Math.floor((z - radius) / this.cell);
    const z1 = Math.floor((z + radius) / this.cell);
    const seen = new Set();
    const out = [];
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const bucket = this.grid.get(`${gx},${gz}`);
        if (!bucket) continue;
        for (const index of bucket) {
          if (seen.has(index)) continue;
          seen.add(index);
          out.push(this.boxes[index]);
        }
      }
    }
    return out;
  }

  pointInSolid(x, z, pad = 0) {
    const boxes = this.query(x, z, pad + 1);
    for (const b of boxes) {
      if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) return true;
    }
    return false;
  }
}
