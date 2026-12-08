import { clamp } from './util.js';
import { collideCircle } from './collision.js';

export const VEHICLE_TYPES = {
  sedan: {
    name: 'Sedan', maxSpeed: 34, accel: 16, brake: 30, coast: 5.5, reverse: 10,
    grip: 8, driftGrip: 1.8, steer: 1.95, radius: 1.32, health: 110,
    length: 4.25, width: 1.78, height: 1.32, mass: 1.15,
  },
  taxi: {
    name: 'Gate City Cab', maxSpeed: 36, accel: 17, brake: 30, coast: 5, reverse: 10,
    grip: 7.6, driftGrip: 1.7, steer: 2.0, radius: 1.34, health: 100,
    length: 4.35, width: 1.8, height: 1.4, mass: 1.2,
  },
  pickup: {
    name: 'Pickup', maxSpeed: 32, accel: 14, brake: 26, coast: 4.5, reverse: 9,
    grip: 6.8, driftGrip: 1.55, steer: 1.75, radius: 1.5, health: 150,
    length: 4.9, width: 1.95, height: 1.62, mass: 1.7,
  },
  sports: {
    name: 'Coupe', maxSpeed: 48, accel: 25, brake: 34, coast: 4.2, reverse: 12,
    grip: 9.2, driftGrip: 2.15, steer: 2.2, radius: 1.28, health: 88,
    length: 4.15, width: 1.84, height: 1.16, mass: 1,
  },
  muscle: {
    name: 'Muscle', maxSpeed: 44, accel: 21, brake: 28, coast: 3.6, reverse: 11,
    grip: 5.4, driftGrip: 1.2, steer: 1.9, radius: 1.38, health: 104,
    length: 4.55, width: 1.9, height: 1.22, mass: 1.28,
  },
  van: {
    name: 'Van', maxSpeed: 28, accel: 12, brake: 24, coast: 4, reverse: 8,
    grip: 6.2, driftGrip: 1.45, steer: 1.6, radius: 1.58, health: 165,
    length: 5.15, width: 2.02, height: 2.15, mass: 1.95,
  },
  police: {
    name: 'Cruiser', maxSpeed: 43, accel: 23, brake: 32, coast: 4.8, reverse: 11,
    grip: 8.6, driftGrip: 1.9, steer: 2.05, radius: 1.38, health: 145,
    length: 4.7, width: 1.88, height: 1.48, mass: 1.4,
  },
};

export function vehicleAxes(yaw) {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  return { fx, fz, rx, rz };
}

export function writeCarSpace(car) {
  const a = vehicleAxes(car.yaw);
  car.speed = car.vx * a.fx + car.vz * a.fz;
  car.lateral = car.vx * a.rx + car.vz * a.rz;
}

/**
 * Arcade step. `car` keeps speed/lateral in vehicle space.
 * Positive throttle accelerates forward, negative throttle reverses,
 * brake pulls speed toward zero. Handbrake dumps grip for a drift.
 */
export function stepVehicle(car, input, dt, boxes = null) {
  const type = car.type;
  let { yaw, speed, lateral } = car;
  dt = Math.min(Math.max(dt, 0), 0.05);
  const throttle = input.throttle || 0;
  const brake = input.brake || 0;
  const steer = clamp(input.steer || 0, -1, 1);
  const handbrake = !!input.handbrake;

  if (brake > 0) {
    const decel = type.brake * brake * dt;
    if (Math.abs(speed) <= decel) speed = 0;
    else speed -= Math.sign(speed) * decel;
  } else if (throttle > 0) {
    if (speed < type.maxSpeed) {
      const room = Math.max(0.2, 1 - Math.max(0, speed) / type.maxSpeed);
      speed += type.accel * throttle * room * dt;
    } else {
      speed = type.maxSpeed;
    }
  } else if (throttle < 0) {
    const cap = type.reverse;
    if (speed > -cap) speed += type.accel * 0.55 * throttle * dt;
    else speed = -cap;
  } else {
    const drag = type.coast * dt;
    if (Math.abs(speed) <= drag) speed = 0;
    else speed -= Math.sign(speed) * drag;
  }

  const straight = 1 - Math.min(1, Math.abs(steer));
  const grip = handbrake ? type.driftGrip : type.grip * (1 + 0.4 * straight);
  lateral *= Math.exp(-grip * dt);

  const sp = Math.abs(speed);
  const speedT = clamp(sp / type.maxSpeed, 0, 1);
  // Low speed can still turn; high speed is calmer so a tap doesn't yank the car.
  const steerScale = clamp(0.32 + sp / 9, 0.32, 1) * (1 - 0.5 * speedT);
  // Positive steer is wheel-right. Reversing flips the nose, like a real car.
  const dir = speed < -0.4 ? -1 : 1;
  yaw += steer * type.steer * steerScale * dir * (handbrake ? 1.35 : 1) * dt;

  const a = vehicleAxes(yaw);
  let vx = a.fx * speed + a.rx * lateral;
  let vz = a.fz * speed + a.rz * lateral;
  let x = car.x;
  let z = car.z;
  let impact = 0;
  // Substep so a fast car cannot skip through a wall between frames.
  const travel = Math.hypot(vx, vz) * dt;
  const steps = Math.max(1, Math.min(8, Math.ceil(travel / 0.65)));
  const sdt = dt / steps;
  for (let i = 0; i < steps; i++) {
    x += vx * sdt;
    z += vz * sdt;
    if (boxes && boxes.length) {
      const hit = collideCircle(x, z, vx, vz, car.radius, boxes);
      x = hit.x;
      z = hit.z;
      vx = hit.vx;
      vz = hit.vz;
      if (hit.impact > impact) impact = hit.impact;
      speed = vx * a.fx + vz * a.fz;
      lateral = vx * a.rx + vz * a.rz;
    }
  }

  car.x = x;
  car.z = z;
  car.yaw = yaw;
  car.speed = speed;
  car.lateral = lateral;
  car.vx = vx;
  car.vz = vz;
  return impact;
}

export function separateVehicles(cars) {
  let strongest = 0;
  const hits = [];
  for (let n = 0; n < 2; n++) {
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.exploded) continue;
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (b.exploded) continue;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        const min = a.radius + b.radius;
        if (d >= min) continue;
        if (d < 1e-4) {
          dx = 1;
          dz = 0;
          d = 1;
        }
        const nx = dx / d;
        const nz = dz / d;
        const overlap = min - d;
        const ma = a.mass || a.type?.mass || 1;
        const mb = b.mass || b.type?.mass || 1;
        const invA = 1 / ma;
        const invB = 1 / mb;
        const corr = overlap / (invA + invB);
        a.x -= nx * corr * invA;
        a.z -= nz * corr * invA;
        b.x += nx * corr * invB;
        b.z += nz * corr * invB;
        const avn = a.vx * nx + a.vz * nz;
        const bvn = b.vx * nx + b.vz * nz;
        const rel = avn - bvn;
        if (rel > 0) {
          const jimp = (rel * 1.08) / (invA + invB);
          a.vx -= nx * jimp * invA;
          a.vz -= nz * jimp * invA;
          b.vx += nx * jimp * invB;
          b.vz += nz * jimp * invB;
          writeCarSpace(a);
          writeCarSpace(b);
          if (n === 0 && rel > strongest) strongest = rel;
          if (n === 0 && rel > 4) hits.push({ a, b, rel });
        }
      }
    }
  }
  return hits;
}
