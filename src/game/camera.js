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

  update(dt, target, facing, inCar, look, solids) {
    this.yaw -= look.mouseX * 0.0022;
    this.yaw -= look.stickX * dt * 2.4;
    this.pitch = clamp(this.pitch - look.mouseY * 0.0018 - look.stickY * dt * 1.5, 0.18, 1.2);
    if (Math.abs(look.mouseX) + Math.abs(look.mouseY) > 1) this.hold = 0.7;
    this.hold = Math.max(0, this.hold - dt);
    this.bias = clamp(this.bias + look.wheel * 0.7, -2.5, 6);
    const follow = this.hold > 0 ? 0.35 : (inCar ? 4.4 : 2.2);
    this.yaw += angDiff(this.yaw, facing) * (1 - Math.exp(-follow * dt));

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
      originY + Math.sin(this.pitch) * dist * 0.82,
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
