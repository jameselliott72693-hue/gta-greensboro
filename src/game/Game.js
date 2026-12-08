import * as THREE from 'three';
import { buildWorld } from './world.js';
import { ColliderWorld, collideCircle } from './collision.js';
import { Input } from './input.js';
import { AudioBus } from './audio.js';
import { Hud } from './hud.js';
import { ChaseCamera } from './camera.js';
import { advanceTime, nightAmount, sampleCycle, toggleDayNight } from './daynight.js';
import { createVehicle, setBrakeLights, setHeadlights, syncVehicle } from './vehicles.js';
import { buildPerson, createPed, createPopulationRoutes, knockPed, steerTo, trafficRoutes, updatePed } from './actors.js';
import { places } from './places.js';
import { parkingSpots, pointOnRoad, streetAt } from './roads.js';
import { sampleDistrict } from './districts.js';
import { separateVehicles, stepVehicle, vehicleAxes } from './vehiclePhysics.js';
import { MissionDirector } from './missions.js';
import { closestNodeId, followRoute, planRoute, pointAlong } from './nav.js';
import { cameraRelativeVelocity, clamp, formatClock, formatMoney } from './util.js';
import { loadSettings, saveSettings } from './settings.js';

const PARKED_TYPES = ['sedan', 'taxi', 'pickup', 'van', 'muscle', 'sedan', 'taxi', 'pickup', 'van', 'muscle'];
const COLORS = [0x2f6db3, 0xc0392b, 0x27ae60, 0x8e44ad, 0xe67e22, 0xecf0f1, 0x34495e, 0x16a085];

export class Game {
  constructor(renderer, ui) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xb7d4ee);
    this.scene.fog = new THREE.Fog(0xb7d4ee, 90, 470);
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.15, 900);
    this.hemi = new THREE.HemisphereLight(0xd5e6f6, 0x3e6a34, 0.55);
    this.sun = new THREE.DirectionalLight(0xfff4dd, 1.15);
    this.sun.position.set(80, 120, 30);
    this.scene.add(this.hemi, this.sun);
    this.head = new THREE.SpotLight(0xfff1d0, 0, 70, 0.78, 0.5, 1.05);
    this.headTarget = new THREE.Object3D();
    this.head.target = this.headTarget;
    this.scene.add(this.head, this.headTarget);
    this.boomLight = new THREE.PointLight(0xff7722, 0, 18, 2);
    this.scene.add(this.boomLight);
    this.lift = new THREE.Vector3();
    this.project = new THREE.Vector3();

    this.colliders = new ColliderWorld();
    this.world = buildWorld(this.scene, this.colliders);
    this.input = new Input(renderer.domElement);
    this.audio = new AudioBus();
    this.settings = loadSettings();
    this.steerSmooth = 0;
    this.hud = new Hud(ui, this.settings);
    this.hud.onSettings = (next) => {
      Object.assign(this.settings, next);
      saveSettings(this.settings);
    };
    this.chase = new ChaseCamera(this.camera);
    this.missions = new MissionDirector();
    this.vehicles = [];
    this.peds = [];
    this.particles = this.#particles();
    this.mode = 'title';
    this.cash = 200;
    this.timeOfDay = 0.34;
    this.clock = new THREE.Clock();
    this.wanted = { stars: 0, cool: 0, escaping: false };
    this.player = this.#makePlayer();
    this.cops = [];
    this.copTimer = 0;
    this.healCd = 0;
    this.copHitCd = 0;
    this.downT = 0;
    this.entered = false;
    this.attract = 0;
    this.hurt = 0;
    this.fps = 60;
    this.frames = 0;
    this.seen = false;
    this.boomT = 0;
    this.debug = new URLSearchParams(location.search).has('debug');
    this.ignoreUnlock = false;
    this.hadPointerLock = false;
    this.pointerTarget = renderer.domElement;
    this.cycle = sampleCycle(this.timeOfDay);
    this.streetLights = Array.from({ length: 10 }, () => {
      const light = new THREE.PointLight(0xffcc88, 0, 38, 1.4);
      this.scene.add(light);
      return light;
    });
    this.nightGround = new THREE.Color(0x24344e);
    this.dayGround = new THREE.Color(0x3e6a34);

    this.#spawnCars();
    this.#spawnPeds();
    this.#beacons();
    this.arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.4, 0.85, 4),
      new THREE.MeshBasicMaterial({ color: 0xffd15c }),
    );
    this.arrow.rotation.x = Math.PI;
    this.scene.add(this.arrow);
    this.chevrons = this.#chevrons();
    this.routeFull = null;
    this.routeDraw = null;
    this.routeRemain = 0;
    this.routeHint = '';
    this.routeKey = '';
    this.routeAt = 0;
    this.routeNode = -1;

    this.hud.onPlay = () => this.begin();
    this.hud.onResume = () => this.resume();
    this.hud.onMute = () => this.#mute();
    this.hud.onRestart = () => location.reload();
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.pointerTarget;
      if (locked) {
        this.hadPointerLock = true;
        return;
      }
      if (this.ignoreUnlock) {
        this.ignoreUnlock = false;
        return;
      }
      // Esc releases the mouse. Only then pause. A rejected lock request
      // must not hide the city behind the pause card.
      if (this.hadPointerLock && this.mode === 'play') {
        this.hadPointerLock = false;
        this.mode = 'pause';
      }
    });
    document.addEventListener('pointerlockerror', () => {
      this.hadPointerLock = false;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'play') this.pause();
    });
    this.resize();
    this.#applyCycle();
  }

  start() {
    this.renderer.setAnimationLoop(() => {
      try {
        this.update();
        this.framesRendered = (this.framesRendered || 0) + 1;
      } catch (error) {
        this.renderer.setAnimationLoop(null);
        window.reportGameError?.(error);
      }
    });
  }

  resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.chase.resize(window.innerWidth, window.innerHeight);
    this.hud.resizeMap();
  }

  setPointerTarget(element) {
    this.pointerTarget = element;
    element.addEventListener('click', () => {
      if (this.mode !== 'play') return;
      if (document.pointerLockElement === element) return;
      const request = element.requestPointerLock?.();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    });
  }

  begin() {
    this.mode = 'play';
    try {
      this.audio.unlock();
    } catch (error) {
      window.reportGameError?.(error, { fatal: false });
    }
    this.renderer.domElement.focus();
    this.clock.getDelta();
    this.chase.yaw = this.player.yaw;
    document.querySelector('#boot')?.classList.add('hidden');
    this.hud.toast('The red coupe on South Elm is waiting. Click the street to look around. E to take it.');
  }

  pause() {
    if (this.mode !== 'play') return;
    this.#exitLock();
    this.mode = 'pause';
  }

  resume() {
    if (this.mode !== 'pause') return;
    this.mode = 'play';
    this.clock.getDelta();
    this.renderer.domElement.focus();
    this.#lockPointer();
  }

  #lockPointer() {
    const element = this.pointerTarget;
    if (!element?.requestPointerLock) return;
    if (document.pointerLockElement === element) return;
    const request = element.requestPointerLock();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  update() {
    const raw = Math.min(this.clock.getDelta(), 0.05);
    const input = this.input.frame();
    if (this.mode === 'map' && (input.map || input.pause)) {
      this.mode = 'play';
      this.clock.getDelta();
    } else if (this.mode === 'play' && input.pause) {
      this.pause();
    } else if (this.mode === 'pause' && input.pause) {
      this.resume();
    } else if (this.mode === 'play' && input.map) {
      this.#exitLock();
      this.mode = 'map';
    }
    if (input.mute) this.#mute();
    if ((this.mode === 'play' || this.mode === 'title') && input.time) {
      this.timeOfDay = toggleDayNight(this.timeOfDay);
      const label = nightAmount(this.timeOfDay) > 0.5 ? 'Night' : 'Day';
      this.hud.toast(`${label} · ${formatClock(this.timeOfDay)}`);
    }
    if (input.diag) window.toggleDiagnostics?.();
    if (this.mode === 'play' && input.radio) this.hud.toast(this.audio.cycleStation().name);

    const simulate = this.mode === 'play' || this.mode === 'title';
    const dt = simulate ? raw : 0;
    if (simulate) this.timeOfDay = advanceTime(this.timeOfDay, dt, this.settings.timeSpeed);
    this.#applyCycle();

    if (this.mode === 'down') {
      this.downT -= raw;
      if (this.downT <= 0) this.#respawn();
    } else if (dt > 0) {
      this.#simulate(dt, input, this.mode === 'play');
    }

    if (this.mode === 'title') {
      this.attract += raw;
      this.chase.attract(raw, this.attract);
    } else if (this.mode !== 'map') {
      const car = this.player.car;
      this.chase.update(raw || 0.016, {
        x: car ? car.x : this.player.x,
        y: car ? 0.3 : this.player.y,
        z: car ? car.z : this.player.z,
        speed: car ? Math.abs(car.speed) : 0,
      }, car ? car.yaw : this.player.yaw, !!car, {
        mouseX: this.mode === 'play' ? input.mouseX : 0,
        mouseY: this.mode === 'play' ? input.mouseY : 0,
        stickX: this.mode === 'play' ? input.lookStickX : 0,
        stickY: this.mode === 'play' ? input.lookStickY : 0,
        wheel: this.mode === 'play' ? input.wheel : 0,
      }, this.colliders, this.settings);
    }

    this.#syncVisuals(raw);
    this.#present(raw, input);
    this.audio.update(raw);
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
    this.frames += 1;
    this.fps = this.fps * 0.9 + (1 / Math.max(raw, 0.001)) * 0.1;
    if (this.frames === 240 && this.fps < 32 && this.renderer.getPixelRatio() > 1) {
      this.renderer.setPixelRatio(1);
      this.resize();
    }
    window.refreshDiagnostics?.(this);
  }

  #simulate(dt, input, playing) {
    const player = this.player;
    for (const car of this.vehicles) {
      if (car.exploded) continue;
      car.blame = Math.max(0, car.blame - dt);
      car.hitCd = Math.max(0, (car.hitCd || 0) - dt);
      if (car.driver === 'player' || car.role === 'cop') continue;
      if (car.role === 'traffic' && car.route) {
        const pts = car.route;
        const wp = pts[car.ri];
        if (Math.hypot(wp.x - car.x, wp.z - car.z) < 5.2) {
          if (car.loop) car.ri = (car.ri + 1) % pts.length;
          else {
            car.ri += car.rd;
            if (car.ri >= pts.length) {
              car.ri = Math.max(0, pts.length - 2);
              car.rd = -1;
            }
            if (car.ri < 0) {
              car.ri = Math.min(1, pts.length - 1);
              car.rd = 1;
            }
          }
        }
        const next = pts[car.ri];
        car.desired = steerTo(car, next.x, next.z, car.cruise, this.vehicles);
        if (Math.abs(car.speed) < 0.7 && car.desired.throttle > 0.5) car.stuck += dt;
        else car.stuck = 0;
        if (car.stuck > 3.2) {
          car.ri = (car.ri + 1) % pts.length;
          if (Math.hypot(car.x - player.x, car.z - player.z) > 60) {
            car.x = pts[car.ri].x;
            car.z = pts[car.ri].z;
          }
          car.speed = 7;
          car.stuck = 0;
        }
      } else {
        car.desired = {
          throttle: 0,
          brake: Math.abs(car.speed) > 0.35 ? 0.85 : 1,
          steer: 0,
          handbrake: true,
        };
      }
    }

    if (playing) {
      this.#police(dt);
      this.#controlPlayer(dt, input);
    }

    for (const car of this.vehicles) {
      if (car.exploded) continue;
      const command = car.desired || { throttle: 0, brake: 1, steer: 0, handbrake: true };
      const reach = 8 + Math.abs(car.speed) * dt;
      const impact = stepVehicle(car, command, dt, this.colliders.query(car.x, car.z, reach));
      car.steerVisual = command.steer || 0;
      if (impact > 14) this.#impact(car, impact);
      if (sampleDistrict(car.x, car.z).kind === 'water') {
        car.speed *= 0.88;
        car.health -= 10 * dt;
      }
      if (car.health <= 0) this.#explode(car);
    }

    const crashes = separateVehicles(this.vehicles);
    for (const crash of crashes) {
      if (crash.rel < 11) continue;
      if ((crash.a.hitCd || 0) > 0 || (crash.b.hitCd || 0) > 0) continue;
      crash.a.hitCd = 0.45;
      crash.b.hitCd = 0.45;
      const dmg = (crash.rel - 9) * 0.85;
      crash.a.health -= dmg;
      crash.b.health -= dmg;
      if (crash.a.driver === 'player') crash.b.blame = 4;
      if (crash.b.driver === 'player') crash.a.blame = 4;
      this.audio.crash(crash.rel);
      if (crash.a.driver === 'player' || crash.b.driver === 'player') {
        this.chase.kick(Math.min(0.35, crash.rel * 0.006));
        player.health -= crash.rel * 0.07;
        this.hurt = Math.min(0.55, crash.rel * 0.012);
        const police = crash.a.typeId === 'police' || crash.b.typeId === 'police';
        if (police && this.copHitCd <= 0) {
          this.copHitCd = 3.5;
          this.#crime(1, 'You hit a cruiser');
        }
      }
      if (crash.a.health <= 0) this.#explode(crash.a);
      if (crash.b.health <= 0) this.#explode(crash.b);
    }

    for (const car of this.vehicles) {
      if (car.role === 'traffic' && car.driver === 'npc' && car.health < car.maxHealth * 0.62) this.#bail(car);
    }

    const horn = playing && input.horn && player.car;
    for (const ped of this.peds) {
      let scare = null;
      for (const car of this.vehicles) {
        if (car.exploded) continue;
        const dist = Math.hypot(ped.x - car.x, ped.z - car.z);
        if (dist < car.radius + 0.6 && Math.abs(car.speed) > 5.5) {
          if (knockPed(ped, car.vx || 0, car.vz || 0) && car.driver === 'player' && ped.hitLock <= 0) {
            ped.hitLock = 6;
            this.#crime(1, 'Pedestrian struck');
            this.burst(ped.x, 1, ped.z, 0xffe08a, 6, 5);
          }
        } else if (Math.abs(car.speed) > 10 && dist < 12) scare = car;
      }
      if (horn && Math.hypot(ped.x - player.car.x, ped.z - player.car.z) < 15) scare = player.car;
      updatePed(ped, dt, scare);
      const dx = ped.x - player.x;
      const dz = ped.z - player.z;
      ped.mesh.visible = dx * dx + dz * dz < 240 * 240;
    }

    if (playing && !player.car && player.invuln <= 0) {
      for (const car of this.vehicles) {
        if (car.exploded) continue;
        const dist = Math.hypot(player.x - car.x, player.z - car.z);
        if (dist < car.radius + 0.45 && Math.abs(car.speed) > 6) {
          player.health -= Math.abs(car.speed) * 1.8;
          player.invuln = 0.85;
          player.vy = 5;
          this.hurt = 0.6;
          this.audio.crash(12);
        }
      }
    }

    if (playing) {
      player.invuln = Math.max(0, player.invuln - dt);
      this.copHitCd = Math.max(0, this.copHitCd - dt);
      this.#missions(dt);
      this.#services(dt);
      this.#coolWanted(dt);
      player.health = clamp(player.health, 0, 100);
      if (player.health <= 0) this.#down('wasted');
    }
  }

  #controlPlayer(dt, input) {
    const player = this.player;
    if (input.enter) this.#interact();
    if (player.car) {
      const car = player.car;
      let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (Math.abs(input.gpSteer) > Math.abs(steer)) steer = input.gpSteer;
      steer *= this.settings.steer;
      const blend = 1 - Math.exp(-9 * dt);
      this.steerSmooth += (steer - this.steerSmooth) * blend;
      steer = this.steerSmooth;
      let throttle = 0;
      let brake = 0;
      if (input.forward) throttle = 1;
      else if (input.gpThrottle > 0.15) throttle = input.gpThrottle;
      if (input.back) {
        if (car.speed > 1.1) brake = 1;
        else throttle = -1;
      }
      if (input.brake) brake = 1;
      if (brake > 0 && throttle > 0) throttle = 0;
      car.desired = { throttle, brake, steer, handbrake: !!input.handbrake };
      player.x = car.x;
      player.z = car.z;
      player.yaw = car.yaw;
      player.mesh.visible = false;
      return;
    }

    player.mesh.visible = true;
    this.steerSmooth = 0;
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.gpMoveX;
    let my = (input.forward ? 1 : 0) - (input.back ? 1 : 0) + input.gpMoveY;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    const moving = mag > 0.12;
    const speed = moving ? (input.sprint ? 8.7 : 4.4) : 0;
    const step = cameraRelativeVelocity(this.chase.yaw, mx, my);
    const vx = step.x * speed;
    const vz = step.z * speed;
    const moved = collideCircle(
      player.x + vx * dt,
      player.z + vz * dt,
      vx,
      vz,
      0.42,
      this.colliders.query(player.x, player.z, 3),
    );
    player.x = moved.x;
    player.z = moved.z;
    for (const car of this.vehicles) {
      if (car.exploded) continue;
      const dx = player.x - car.x;
      const dz = player.z - car.z;
      const dist = Math.hypot(dx, dz) || 0.0001;
      const min = car.radius + 0.5;
      if (dist < min) {
        player.x = car.x + (dx / dist) * min;
        player.z = car.z + (dz / dist) * min;
      }
    }
    if (moving) {
      player.yaw = Math.atan2(vx, vz);
      player.phase += dt * speed * 2.2;
    }
    if (input.jump && player.y <= 0.05) player.vy = 8.3;
    player.vy -= 26 * dt;
    player.y = Math.max(0, player.y + player.vy * dt);
    if (player.y === 0) player.vy = Math.min(0, player.vy);
    const legs = player.mesh.userData.legs;
    const swing = moving ? Math.sin(player.phase) * (input.sprint ? 0.9 : 0.55) : 0;
    if (legs) {
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
    }
    player.mesh.position.set(player.x, player.y, player.z);
    player.mesh.rotation.set(0, player.yaw, 0);
  }

  #interact() {
    const player = this.player;
    if (player.car) {
      const car = player.car;
      const garage = places.garage();
      if (Math.hypot(car.x - garage.x, car.z - garage.z) < 9 && Math.abs(car.speed) < 7 && car.health < car.maxHealth - 1) {
        if (this.cash >= 120) {
          this.cash -= 120;
          car.health = car.maxHealth;
          this.hud.toast('South Elm Garage fixed it up');
          this.audio.blip(520, 0.1, 'square', 0.04);
        } else this.hud.toast('Repairs cost $120');
        return;
      }
      if (this.missions.nearbyStart(car.x, car.z)) {
        this.#startMission(car.x, car.z);
        return;
      }
      this.#exitCar();
      return;
    }
    const mission = this.missions.nearbyStart(player.x, player.z);
    const car = this.#nearestCar(player.x, player.z, 4);
    if (mission && (!car || Math.hypot(player.x - mission.start.x, player.z - mission.start.z) <= Math.hypot(player.x - car.x, player.z - car.z))) {
      this.#startMission(player.x, player.z);
      return;
    }
    if (car && Math.abs(car.speed) < 12) this.#enter(car);
  }

  #enter(car) {
    const occupied = car.driver === 'npc' || car.driver === 'cop';
    if (occupied) this.#bail(car);
    if (!car.owned) {
      car.owned = true;
      const police = car.typeId === 'police';
      this.#crime(police ? 2 : 1, police ? 'Police vehicle stolen' : 'Vehicle stolen');
    }
    car.driver = 'player';
    car.role = 'ambient';
    car.mass = car.type.mass;
    this.player.car = car;
    this.entered = true;
    this.steerSmooth = 0;
    if (!this.settings.drove) {
      this.settings.drove = true;
      saveSettings(this.settings);
      this.hud.toast('W gas · S brakes, then reverse · A left · D right');
    }
    this.cops = this.cops.filter((cop) => cop !== car);
    this.audio.blip(680, 0.07, 'square', 0.035);
  }

  #exitCar() {
    const car = this.player.car;
    if (!car) return;
    const ax = vehicleAxes(car.yaw);
    let x = car.x - ax.rx * 2.2;
    let z = car.z - ax.rz * 2.2;
    if (this.colliders.pointInSolid(x, z, 0.35)) {
      x = car.x + ax.rx * 2.2;
      z = car.z + ax.rz * 2.2;
    }
    this.player.x = x;
    this.player.z = z;
    this.player.y = 0;
    this.player.yaw = car.yaw;
    this.player.mesh.position.set(x, 0, z);
    this.player.mesh.visible = true;
    car.driver = null;
    car.role = 'ambient';
    car.mass = 5;
    this.player.car = null;
  }

  #bail(car) {
    if (car.driver === 'player' || car.driver == null) {
      car.driver = null;
      car.role = 'ambient';
      return;
    }
    const ax = vehicleAxes(car.yaw);
    const ped = createPed(this.scene, [], 0);
    ped.x = car.x + ax.rx * 1.8;
    ped.z = car.z + ax.rz * 1.8;
    ped.yaw = Math.atan2(ax.rx, ax.rz);
    ped.scare = 3.2;
    ped.scareX = car.x;
    ped.scareZ = car.z;
    ped.route = null;
    this.peds.push(ped);
    car.driver = null;
    car.role = 'ambient';
  }

  #startMission(x, z) {
    const mission = this.missions.tryStart(x, z);
    if (!mission) return;
    this.hud.banner(mission.title, 'good');
    this.hud.toast(mission.blurb);
    this.audio.mission(true);
    if (mission.heat) {
      this.wanted.stars = Math.max(this.wanted.stars, mission.heat);
      this.wanted.cool = 0;
      this.copTimer = 0;
    }
  }

  #police(dt) {
    const stars = this.wanted.stars;
    this.cops = this.cops.filter((cop) => !cop.exploded && cop.driver === 'cop');
    while (this.cops.length > stars) {
      const extra = this.cops.pop();
      extra.exploded = true;
      extra.group.visible = false;
    }
    this.copTimer -= dt;
    if (this.cops.length < stars && this.copTimer <= 0) {
      const spot = this.#copSpawn();
      if (spot) {
        const cop = createVehicle(this.scene, 'police', {
          x: spot.x, z: spot.z, yaw: spot.yaw, role: 'cop', driver: 'cop',
        });
        this.vehicles.push(cop);
        this.cops.push(cop);
        this.copTimer = 2.2;
      } else this.copTimer = 0.8;
    }
    const px = this.player.car ? this.player.car.x : this.player.x;
    const pz = this.player.car ? this.player.car.z : this.player.z;
    const speed = this.player.car ? Math.abs(this.player.car.speed) : 0;
    let seen = false;
    let close = false;
    for (const cop of this.cops) {
      const visible = this.#sees(cop.x, cop.z, px, pz);
      if (visible) {
        seen = true;
        cop.memory = { x: px, z: pz };
      }
      const goal = visible || !cop.memory ? { x: px, z: pz } : cop.memory;
      cop.desired = steerTo(cop, goal.x, goal.z, Math.min(46, 30 + stars * 3), this.vehicles);
      if (Math.hypot(cop.x - px, cop.z - pz) < 4.5 && speed < 2.5) close = true;
    }
    this.seen = seen && stars > 0;
    if (close && stars > 0) this.player.bust += dt;
    else this.player.bust = Math.max(0, this.player.bust - dt * 0.6);
    if (this.player.bust > 1.45) this.#down('busted');
  }

  #copSpawn() {
    const px = this.player.car ? this.player.car.x : this.player.x;
    const pz = this.player.car ? this.player.car.z : this.player.z;
    const ids = ['i40', 'wendover', 'market', 'gatecity', 'battleground', 'spring', 'friendly', 'i85', 'selm', 'nelm', 'lawndale'];
    for (let i = 0; i < 28; i++) {
      const id = ids[Math.floor(Math.random() * ids.length)];
      const spot = pointOnRoad(id, 0.14 + Math.random() * 0.72, Math.random() < 0.5 ? 2.4 : -2.4);
      const dist = Math.hypot(spot.x - px, spot.z - pz);
      if (dist < 75 || dist > 155) continue;
      if (this.colliders.pointInSolid(spot.x, spot.z, 1.4)) continue;
      return spot;
    }
    return null;
  }

  #sees(x, z, px, pz) {
    const dx = px - x;
    const dz = pz - z;
    const dist = Math.hypot(dx, dz);
    if (dist > 46 + this.wanted.stars * 18) return false;
    if (dist < 16) return true;
    const steps = Math.floor(dist / 6);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.colliders.pointInSolid(x + dx * t, z + dz * t, 0.2)) return false;
    }
    return true;
  }

  #missions(dt) {
    const pos = this.player.car || this.player;
    for (const event of this.missions.update(dt, pos.x, pos.z)) {
      if (event.type === 'advance') {
        this.hud.toast(event.stage.label);
        this.audio.blip(760, 0.09, 'triangle', 0.05);
      } else if (event.type === 'complete') {
        this.cash += event.mission.reward;
        this.hud.banner(`${event.mission.title}  +${formatMoney(event.mission.reward)}`, 'good');
        this.audio.mission(true);
      } else if (event.type === 'fail') {
        this.hud.banner('Mission failed', 'bad');
        this.hud.toast(event.reason);
        this.audio.mission(false);
      }
    }
    const active = this.missions.active;
    this.missions.list.forEach((mission, index) => {
      const beacon = this.startBeacons[index];
      beacon.visible = !active && this.missions.cooldownLeft(mission.id) <= 0;
      beacon.position.y = Math.sin(performance.now() / 300 + index) * 0.3;
    });
    const goal = this.missions.objective();
    this.goalBeacon.visible = !!goal;
    if (goal) this.goalBeacon.position.set(goal.x, Math.sin(performance.now() / 220) * 0.35, goal.z);
  }

  #services(dt) {
    this.healCd = Math.max(0, this.healCd - dt);
    const pos = this.player.car || this.player;
    const hospital = places.hospital();
    if (this.healCd <= 0 && this.player.health < 100 && Math.hypot(pos.x - hospital.x, pos.z - hospital.z) < 14) {
      this.player.health = 100;
      this.healCd = 8;
      this.hud.toast('Treated at Cone Hospital');
    }
  }

  #coolWanted(dt) {
    if (this.wanted.stars <= 0) {
      this.wanted.escaping = false;
      this.wanted.cool = 0;
      return;
    }
    if (this.seen) {
      this.wanted.cool = 0;
      this.wanted.escaping = false;
      return;
    }
    this.wanted.escaping = true;
    this.wanted.cool += dt;
    if (this.wanted.cool > 5.5 + this.wanted.stars * 2.2) {
      this.wanted.stars -= 1;
      this.wanted.cool = 0;
      if (this.wanted.stars === 0) this.hud.toast('Greensboro PD lost you');
    }
  }

  #crime(amount, reason) {
    const before = this.wanted.stars;
    this.wanted.stars = clamp(this.wanted.stars + amount, 0, 5);
    this.wanted.cool = 0;
    this.wanted.escaping = false;
    if (this.wanted.stars > before) {
      this.hud.banner(this.wanted.stars === 1 ? 'Wanted' : `${this.wanted.stars} stars`, 'heat');
      if (reason) this.hud.toast(reason);
      this.audio.blip(160 + this.wanted.stars * 50, 0.16, 'square', 0.04);
    }
  }

  #impact(car, impact) {
    car.health -= (impact - 12) * 1.3;
    this.audio.crash(impact);
    this.burst(car.x, 0.7, car.z, 0xffc46b, 5, 4);
    if (car.driver === 'player') {
      this.player.health -= impact * 0.32;
      this.hurt = Math.min(0.7, impact * 0.025);
      this.chase.kick(impact * 0.012);
      car.blame = 4;
    }
  }

  #explode(car) {
    if (!car || car.exploded) return;
    const playerDidIt = car.driver === 'player' || car.blame > 0;
    car.exploded = true;
    car.health = 0;
    this.burst(car.x, 1.1, car.z, 0xff6a1a, 14, 8);
    this.burst(car.x, 1.6, car.z, 0x666666, 8, 3);
    this.boomLight.position.set(car.x, 2.2, car.z);
    this.boomT = 0.4;
    this.audio.crash(20);
    this.chase.kick(0.45);
    if (car.driver === 'player') {
      this.player.health -= 36;
      this.hurt = 0.75;
      this.#exitCar();
    }
    for (const other of this.vehicles) {
      if (other === car || other.exploded) continue;
      const dist = Math.hypot(other.x - car.x, other.z - car.z);
      if (dist < 7.5) {
        other.health -= (7.5 - dist) * 12;
        if (playerDidIt) other.blame = 3;
      }
    }
    for (const ped of this.peds) {
      if (Math.hypot(ped.x - car.x, ped.z - car.z) < 9) {
        ped.scare = 3;
        ped.scareX = car.x;
        ped.scareZ = car.z;
      }
    }
    if (playerDidIt) this.#crime(1, 'Explosion');
  }

  #down(kind) {
    if (this.mode === 'down') return;
    if (this.player.car) this.#exitCar();
    this.mode = 'down';
    this.downT = 2.4;
    this.cash = Math.max(0, this.cash - (kind === 'busted' ? 400 : 200));
    this.wanted.stars = 0;
    this.wanted.cool = 0;
    this.wanted.escaping = false;
    this.player.bust = 0;
    this.player.mesh.visible = false;
    if (this.missions.active) this.missions.fail(kind === 'busted' ? 'Busted' : 'Wasted');
    this.hud.banner(kind === 'busted' ? 'Busted' : 'Wasted', 'bad');
    this.#exitLock();
  }

  #respawn() {
    const bed = places.hospital();
    this.player.x = bed.x;
    this.player.z = bed.z + 3;
    this.player.y = 0;
    this.player.yaw = bed.yaw;
    this.player.health = 100;
    this.player.mesh.visible = true;
    this.player.mesh.position.set(this.player.x, 0, this.player.z);
    this.chase.yaw = bed.yaw;
    this.mode = 'play';
    this.hud.toast('Discharged from Cone Hospital');
  }

  #syncVisuals(dt) {
    const night = this.cycle.night;
    const px = this.player.x;
    const pz = this.player.z;
    for (const car of this.vehicles) {
      const dx = car.x - px;
      const dz = car.z - pz;
      if (!car.exploded) car.group.visible = dx * dx + dz * dz < 340 * 340;
      syncVehicle(car, dt);
      if (!car.exploded) {
        setBrakeLights(car, (car.desired?.brake || 0) > 0.2);
        setHeadlights(car, night * (this.settings.night ?? 1));
      }
    }
    for (const bit of this.particles) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      bit.vy -= 9 * dt;
      bit.mesh.position.x += bit.vx * dt;
      bit.mesh.position.y += bit.vy * dt;
      bit.mesh.position.z += bit.vz * dt;
      bit.mesh.material.opacity = Math.max(0, bit.life);
      bit.mesh.visible = bit.life > 0;
    }
    this.boomLight.intensity = this.boomT > 0 ? this.boomT * 18 : 0;
    this.boomT = Math.max(0, this.boomT - dt);
    const showArrow = !this.entered && this.hero && !this.hero.exploded && this.mode === 'play';
    this.arrow.visible = showArrow;
    if (showArrow) {
      this.arrow.position.set(this.hero.x, 3.2 + Math.sin(performance.now() / 180) * 0.2, this.hero.z);
    }
    this.world.clouds.children.forEach((cloud, index) => {
      cloud.position.x += dt * (1.5 + index * 0.35);
      if (cloud.position.x > 460) cloud.position.x = -460;
    });
    this.world.water.position.y = 0.08 + Math.sin(performance.now() / 700) * 0.04;
  }

  #chevrons() {
    const shape = new THREE.Shape();
    // Tip is -Y so rotateX(-90) lays it on +Z, which yaw 0 points north.
    shape.moveTo(0, -1.35);
    shape.lineTo(-0.95, 0.85);
    shape.lineTo(-0.32, 0.85);
    shape.lineTo(0, 0.2);
    shape.lineTo(0.32, 0.85);
    shape.lineTo(0.95, 0.85);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffd15c,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const meshes = [];
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(geo, material);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }

  #guide(pos, goal) {
    if (!goal) {
      this.routeFull = null;
      this.routeDraw = null;
      this.routeRemain = 0;
      this.routeHint = '';
      this.routeKey = '';
      return;
    }
    const key = `${goal.x.toFixed(2)},${goal.z.toFixed(2)}`;
    const now = performance.now();
    const node = closestNodeId(pos.x, pos.z);
    const off = this.routeFull ? followRoute(this.routeFull, pos.x, pos.z).dist : Infinity;
    const elapsed = now - this.routeAt;
    const due = !this.routeFull
      || key !== this.routeKey
      || off > 18
      || elapsed > 500
      || (node !== this.routeNode && elapsed > 150);
    if (due) {
      this.routeFull = planRoute(pos.x, pos.z, goal.x, goal.z).points;
      this.routeKey = key;
      this.routeAt = now;
      this.routeNode = node;
    }
    const follow = followRoute(this.routeFull, pos.x, pos.z);
    this.routeDraw = follow.draw;
    this.routeRemain = follow.remain;
    this.routeHint = follow.hint;
  }

  #placeChevrons() {
    const points = this.mode === 'play' ? this.routeDraw : null;
    for (let i = 0; i < this.chevrons.length; i++) {
      const mesh = this.chevrons[i];
      const at = points && points.length > 1 ? pointAlong(points, 8 + i * 13) : null;
      mesh.visible = !!at;
      if (!at) continue;
      mesh.position.set(at.x, 0.22, at.z);
      mesh.rotation.y = at.yaw;
    }
  }

  #present(dt, input) {
    const player = this.player;
    const car = player.car;
    const pos = car || player;
    const district = sampleDistrict(pos.x, pos.z);
    const mission = this.missions.active;
    const goal = this.missions.objective();
    this.#guide(pos, goal);
    this.#placeChevrons();
    let objective = '';
    if (mission && goal) {
      const dist = Math.round(this.routeRemain);
      objective = `${mission.title} — ${goal.label} — ${dist} m — ${Math.max(0, Math.ceil(mission.timeLeft))}s`;
    }
    const markers = [];
    if (!mission) {
      for (const entry of this.missions.list) {
        if (this.missions.cooldownLeft(entry.id) <= 0) markers.push({ x: entry.start.x, z: entry.start.z, color: '#ffd56a' });
      }
    }
    this.audio.setDriving(!!car && this.mode === 'play', car ? car.speed : 0, car?.desired?.throttle || 0);
    let nearest = 999;
    for (const cop of this.cops) nearest = Math.min(nearest, Math.hypot(cop.x - pos.x, cop.z - pos.z));
    this.audio.setSiren(this.mode === 'play' && this.wanted.stars > 0 ? clamp(0.05 * (1 - nearest / 130), 0, 0.05) : 0);
    this.audio.setHorn(this.mode === 'play' && !!input.horn && !!car);
    this.hurt = Math.max(0, this.hurt - dt);
    this.hud.update(dt, {
      mode: this.mode,
      stars: this.wanted.stars,
      escaping: this.wanted.escaping,
      neighborhood: district.name,
      street: streetAt(pos.x, pos.z),
      time: this.timeOfDay,
      cash: this.cash,
      health: player.health,
      objective,
      prompt: this.mode === 'play' ? this.#prompt() : '',
      radio: car && this.mode === 'play' ? this.audio.caption() : '',
      inCar: !!car,
      mph: car ? Math.round(Math.abs(car.speed) * 2.237) : 0,
      carHealth: car ? (car.health / car.maxHealth) * 100 : 0,
      carName: car ? car.type.name : '',
      hurt: this.hurt,
      muted: this.audio.muted,
      x: pos.x,
      z: pos.z,
      yaw: car ? car.yaw : player.yaw,
      markers,
      target: goal,
      route: this.routeDraw,
      nav: this.routeHint,
      cops: this.cops,
      project: (x, z) => this.project.set(x, 2, z).project(this.camera),
      debug: this.debug,
      fps: this.fps,
    });
  }

  #prompt() {
    const player = this.player;
    if (player.car) {
      const garage = places.garage();
      if (Math.hypot(player.car.x - garage.x, player.car.z - garage.z) < 9 && player.car.health < player.car.maxHealth - 1) {
        return 'E  Repair $120';
      }
      const mission = this.missions.nearbyStart(player.car.x, player.car.z);
      if (mission) return `E  Start ${mission.title}`;
      return 'E  Exit vehicle';
    }
    const mission = this.missions.nearbyStart(player.x, player.z);
    if (mission) return `E  Start ${mission.title}`;
    const car = this.#nearestCar(player.x, player.z, 4);
    if (car) return `E  Enter ${car.type.name}`;
    return '';
  }

  #applyCycle() {
    const cycle = sampleCycle(this.timeOfDay);
    this.cycle = cycle;
    const bright = this.settings.night ?? 1;
    const night = cycle.night;
    const lit = night * bright;
    this.world.updateSky(cycle.top, cycle.horizon);
    this.scene.fog.color.copy(cycle.fog);
    this.scene.fog.near = 90 + night * 30;
    this.scene.fog.far = 470 + night * 80;
    this.scene.background.copy(cycle.horizon);
    this.sun.color.copy(cycle.sun);
    this.sun.intensity = cycle.sunI * (night > 0.45 ? bright : 1);
    const dir = cycle.sunDir;
    if (dir.y > 0.08) this.lift.copy(dir);
    else this.lift.set(-dir.x, 0.45, -dir.z).normalize();
    this.sun.position.copy(this.lift).multiplyScalar(90);
    this.hemi.intensity = cycle.hemi * (night > 0.2 ? Math.max(0.55, bright) : 1);
    this.hemi.color.copy(cycle.horizon);
    this.hemi.groundColor.copy(this.dayGround).lerp(this.nightGround, night);
    this.renderer.toneMappingExposure = cycle.exp * (1 + night * (bright - 1) * 0.35);
    this.world.sun.position.copy(dir).multiplyScalar(560);
    this.world.sun.visible = dir.y > 0.02;
    this.world.moon.position.copy(dir).multiplyScalar(-540);
    this.world.moon.visible = dir.y < 0.12;
    this.world.windowMat.emissiveIntensity = 0.06 + lit * 2.4;
    this.world.lampMat.emissiveIntensity = 0.04 + lit * 5;
    if (this.world.poolMat) this.world.poolMat.opacity = Math.min(0.85, lit * 0.7);
    if (this.world.bulbMat) this.world.bulbMat.opacity = Math.min(1, lit);
    this.#placeStreetLights(lit);
    const car = this.player.car;
    if (car && this.mode === 'play') {
      const ax = vehicleAxes(car.yaw);
      this.head.position.set(car.x + ax.fx * 2.1, 0.85, car.z + ax.fz * 2.1);
      this.headTarget.position.set(car.x + ax.fx * 24, 0.25, car.z + ax.fz * 24);
      this.head.intensity = Math.min(22, lit * 14);
    } else this.head.intensity = 0;
  }

  #placeStreetLights(lit) {
    const lamps = this.world.lamps || [];
    const x = this.player.car ? this.player.car.x : this.player.x;
    const z = this.player.car ? this.player.car.z : this.player.z;
    const nearest = lamps
      .map((lamp, index) => ({ index, d: (lamp.x - x) ** 2 + (lamp.z - z) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, this.streetLights.length);
    for (let i = 0; i < this.streetLights.length; i++) {
      const light = this.streetLights[i];
      const pick = lit > 0.05 ? nearest[i] : null;
      if (!pick) {
        light.intensity = 0;
        continue;
      }
      const lamp = lamps[pick.index];
      light.position.set(lamp.x, 4.3, lamp.z);
      light.intensity = Math.min(6, lit * 3.4);
    }
  }

  #makePlayer() {
    const spawn = places.player();
    const mesh = buildPerson({ skin: 0xd2a07a, shirt: 0x1f8a4c, pants: 0x243044 }, 1.22);
    mesh.position.set(spawn.x, 0, spawn.z);
    mesh.rotation.y = spawn.yaw;
    this.scene.add(mesh);
    return {
      mesh, x: spawn.x, z: spawn.z, y: 0, yaw: spawn.yaw, vy: 0,
      health: 100, phase: 0, car: null, invuln: 0, bust: 0,
    };
  }

  #spawnCars() {
    const heroAt = places.hero();
    this.hero = createVehicle(this.scene, 'sports', {
      x: heroAt.x, z: heroAt.z, yaw: heroAt.yaw, color: 0xd32525, role: 'parked', mass: 7,
    });
    const copAt = places.policeCar();
    const cruiser = createVehicle(this.scene, 'police', {
      x: copAt.x, z: copAt.z, yaw: copAt.yaw, role: 'parked', mass: 7,
    });
    const rallyAt = places.rallyCar();
    const rally = createVehicle(this.scene, 'muscle', {
      x: rallyAt.x, z: rallyAt.z, yaw: rallyAt.yaw, color: 0xe67e22, role: 'parked', mass: 7,
    });
    const parked = [this.hero, cruiser, rally];
    const spots = parkingSpots(parked.map((car) => ({ x: car.x, z: car.z, r: 11 })), 10);
    spots.forEach((spot, index) => {
      parked.push(createVehicle(this.scene, PARKED_TYPES[index % PARKED_TYPES.length], {
        x: spot.x,
        z: spot.z,
        yaw: spot.yaw,
        color: COLORS[index % COLORS.length],
        role: 'parked',
        mass: 6,
      }));
    });
    trafficRoutes().forEach((route, index) => {
      const at = route.pts[index % route.pts.length];
      const next = route.pts[(index + 1) % route.pts.length];
      const blocked = parked.some((car) => Math.hypot(car.x - at.x, car.z - at.z) < 9)
        || this.vehicles.some((car) => Math.hypot(car.x - at.x, car.z - at.z) < 9);
      if (blocked) return;
      const type = index % 6 === 0 ? 'van' : index % 3 === 0 ? 'taxi' : 'sedan';
      this.vehicles.push(createVehicle(this.scene, type, {
        x: at.x,
        z: at.z,
        yaw: Math.atan2(next.x - at.x, next.z - at.z),
        color: COLORS[(index + 2) % COLORS.length],
        role: 'traffic',
        driver: 'npc',
        route: route.pts,
        loop: route.loop,
        ri: index % route.pts.length,
        cruise: route.cruise,
      }));
    });
    this.vehicles.push(...parked);
  }

  #spawnPeds() {
    for (const route of createPopulationRoutes()) {
      const count = route.length > 8 ? 3 : 2;
      for (let i = 1; i <= count; i++) {
        this.peds.push(createPed(this.scene, route, Math.floor((route.length * i) / (count + 1))));
      }
    }
  }

  #beacons() {
    const make = (color, height) => {
      const group = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.75, 1.3, 8),
        new THREE.MeshBasicMaterial({ color }),
      );
      ring.position.y = 0.7;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.18, height, 5),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false }),
      );
      beam.position.y = height / 2;
      group.add(ring, beam);
      this.scene.add(group);
      return group;
    };
    this.startBeacons = this.missions.list.map((mission) => {
      const beacon = make(0xffd56a, 30);
      beacon.position.set(mission.start.x, 0, mission.start.z);
      return beacon;
    });
    this.goalBeacon = make(0x8fd0ff, 52);
    this.goalBeacon.visible = false;
  }

  #nearestCar(x, z, radius) {
    let best = null;
    let bestDist = radius;
    for (const car of this.vehicles) {
      if (car.exploded || car.driver === 'player') continue;
      const dist = Math.hypot(car.x - x, car.z - z);
      if (dist < bestDist) {
        best = car;
        bestDist = dist;
      }
    }
    return best;
  }

  #particles() {
    const list = [];
    const geo = new THREE.SphereGeometry(0.22, 5, 4);
    for (let i = 0; i < 42; i++) {
      const material = new THREE.MeshBasicMaterial({ color: 0xff8800, transparent: true });
      const mesh = new THREE.Mesh(geo, material);
      mesh.visible = false;
      this.scene.add(mesh);
      list.push({ mesh, life: 0, vx: 0, vy: 0, vz: 0 });
    }
    return list;
  }

  burst(x, y, z, color, count, speed) {
    let left = count;
    for (const bit of this.particles) {
      if (left <= 0) break;
      if (bit.life > 0) continue;
      left -= 1;
      bit.life = 0.45 + Math.random() * 0.35;
      bit.mesh.visible = true;
      bit.mesh.position.set(x, y, z);
      bit.mesh.material.color.set(color);
      bit.mesh.material.opacity = 1;
      bit.vx = (Math.random() - 0.5) * speed;
      bit.vy = Math.random() * speed * 0.8;
      bit.vz = (Math.random() - 0.5) * speed;
    }
  }

  #mute() {
    this.hud.toast(this.audio.toggleMute() ? 'Muted' : 'Sound on');
  }

  #exitLock() {
    if (document.pointerLockElement) {
      this.ignoreUnlock = true;
      document.exitPointerLock();
    }
  }
}
