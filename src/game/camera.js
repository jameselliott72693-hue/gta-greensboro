import * as THREE from 'three';
import { angDiff, clamp, lerp } from './util.js';

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.yaw = Math.PI;
    this.pitch = 0.42;
    this.dist = 8;
    this.bias = 0;
    this.hold = 0;
    this.shake = 0;
    this.fov = 68;
    this.look = new THREE.Vector3();
    this.desired = new THREE.Vector3();
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  kick(amount) {
    this.shake = Math.max(this.shake, amount);
  }

  update(dt, target, facing, inCar, look, solids, settings = {}) {
    const sens = typeof settings.mouse === 'number' ? settings.mouse : 1;
    const ix = settings.invertX ? -1 : 1;
    const iy = settings.invertY ? -1 : 1;
    const followOn = settings.cameraFollow !== false;
    // Mouse right is +X and should yaw toward +X (look right). Mouse up is -Y
    // and should lower the pitch (look up). Both used to be flipped.
    const mx = (look.mouseX || 0) * ix;
    const my = (look.mouseY || 0) * iy;
    const blend = 1 - Math.exp(-16 * Math.max(dt, 0.001));
    this.smx = (this.smx || 0) + (mx - (this.smx || 0)) * blend;
    this.smy = (this.smy || 0) + (my - (this.smy || 0)) * blend;
    this.yaw += this.smx * 0.00215 * sens;
    this.yaw += (look.stickX || 0) * dt * 2.1 * sens * ix;
    this.pitch = clamp(
      this.pitch + this.smy * 0.00155 * sens + (look.stickY || 0) * dt * 1.35 * sens * iy,
      -0.45,
      1.15,
    );
    const looking = Math.abs(look.mouseX || 0) + Math.abs(look.mouseY || 0) > 0.5
      || Math.abs(look.stickX || 0) + Math.abs(look.stickY || 0) > 0.2;
    if (looking) this.hold = 0.8;
    this.hold = Math.max(0, this.hold - dt);
    this.bias = clamp(this.bias + (look.wheel || 0) * 0.7, -2.5, 6);
    if (followOn && inCar && this.hold <= 0) {
      this.yaw += angDiff(this.yaw, facing) * (1 - Math.exp(-2.5 * dt));
    }

    const base = inCar ? 9.4 : 6.3;
    const speedFov = inCar ? clamp(Math.abs(target.speed || 0) * 0.28, 0, 10) : 0;
    this.fov = lerp(this.fov, 66 + speedFov, 1 - Math.exp(-4 * dt));
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.dist = lerp(this.dist, base + this.bias, 1 - Math.exp(-3 * dt));

    const cos = Math.cos(this.pitch);
    let dist = this.dist;
    const originY = target.y + 1.35;
    if (solids) {
      for (let i = 1; i <= 6; i++) {
        const t = (i / 6) * dist;
        const sx = target.x - Math.sin(this.yaw) * t * cos;
        const sz = target.z - Math.cos(this.yaw) * t * cos;
        if (solids.pointInSolid(sx, sz, 0.3)) {
          dist = Math.max(2.2, t - 0.6);
          break;
        }
      }
    }

    this.desired.set(
      target.x - Math.sin(this.yaw) * dist * cos,
      Math.max(0.45, originY + Math.sin(this.pitch) * dist * 0.82),
      target.z - Math.cos(this.yaw) * dist * cos,
    );
    if (this.shake > 0) {
      this.desired.x += (Math.random() - 0.5) * this.shake;
      this.desired.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    this.camera.position.lerp(this.desired, 1 - Math.exp(-10 * dt));
    this.look.set(target.x, target.y + 1.2, target.z);
    this.camera.lookAt(this.look);
  }

  attract(dt, time) {
    const ang = time * 0.18;
    const x = Math.sin(ang) * 22;
    const z = -48 + Math.cos(ang) * 14;
    this.camera.position.lerp(new THREE.Vector3(x, 9, z), 1 - Math.exp(-1.5 * dt));
    this.camera.lookAt(0, 3, -70);
  }
}
