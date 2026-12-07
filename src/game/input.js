const CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight',
  'KeyE', 'KeyM', 'KeyQ', 'KeyH', 'KeyT', 'KeyP', 'KeyK', 'F3', 'Escape',
]);

export class Input {
  constructor(el) {
    this.el = el;
    this.down = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.wheel = 0;
    this.padPressed = new Set();
    this.padDown = new Set();

    window.addEventListener('keydown', (e) => {
      if (CODES.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.pressed.clear();
    });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement) {
        this.mouseX += e.movementX;
        this.mouseY += e.movementY;
      }
    });
    window.addEventListener('wheel', (e) => {
      if (e.target === el || e.target === document.body || e.target?.id === 'view') {
        e.preventDefault();
        this.wheel += Math.sign(e.deltaY);
      }
    }, { passive: false });
    window.addEventListener('contextmenu', (e) => {
      if (e.target === el || e.target?.id === 'view') e.preventDefault();
    });
  }

  held(code) {
    return this.down.has(code);
  }

  hit(code) {
    return this.pressed.has(code);
  }

  /** Snapshot of movement, look, and edge-triggered actions. */
  frame() {
    const gp = this.#gamepad();
    const forward = this.held('KeyW') || this.held('ArrowUp');
    const back = this.held('KeyS') || this.held('ArrowDown');
    const left = this.held('KeyA') || this.held('ArrowLeft');
    const right = this.held('KeyD') || this.held('ArrowRight');
    return {
      forward,
      back,
      left,
      right,
      brake: this.held('Space') || gp.brake,
      handbrake: this.held('ShiftLeft') || this.held('ShiftRight') || gp.handbrake,
      sprint: this.held('ShiftLeft') || this.held('ShiftRight') || gp.sprint,
      jump: this.hit('Space') || gp.jump,
      enter: this.hit('KeyE') || gp.enter,
      map: this.hit('KeyM') || gp.map,
      pause: this.hit('KeyP') || this.hit('Escape') || gp.pause,
      radio: this.hit('KeyQ') || gp.radio,
      horn: this.held('KeyH') || gp.horn,
      time: this.hit('KeyT'),
      mute: this.hit('KeyK'),
      diag: this.hit('F3'),
      gpSteer: gp.steer,
      gpMoveX: gp.moveX,
      gpMoveY: gp.moveY,
      gpThrottle: gp.throttle,
      lookStickX: gp.lookX,
      lookStickY: gp.lookY,
      mouseX: this.mouseX,
      mouseY: this.mouseY,
      wheel: this.wheel,
    };
  }

  endFrame() {
    this.pressed.clear();
    this.mouseX = 0;
    this.mouseY = 0;
    this.wheel = 0;
    this.padPressed.clear();
  }

  #gamepad() {
    const empty = {
      steer: 0, moveX: 0, moveY: 0, throttle: 0, brake: false, handbrake: false,
      sprint: false, jump: false, enter: false, map: false, pause: false, radio: false,
      horn: false, lookX: 0, lookY: 0,
    };
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const candidate of pads) {
      if (candidate && candidate.connected) {
        pad = candidate;
        break;
      }
    }
    if (!pad) return empty;
    const dead = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    const btn = (i) => (pad.buttons[i] && pad.buttons[i].pressed ? pad.buttons[i].value || 1 : 0);
    const edge = (name, on) => {
      if (on && !this.padDown.has(name)) this.padPressed.add(name);
      if (on) this.padDown.add(name);
      else this.padDown.delete(name);
      return this.padPressed.has(name);
    };
    const lx = dead(pad.axes[0] || 0);
    const ly = dead(pad.axes[1] || 0);
    const rx = dead(pad.axes[2] || 0);
    const ry = dead(pad.axes[3] || 0);
    const rt = Math.max(btn(7), pad.axes.length > 5 ? Math.max(0, pad.axes[5] || 0) : 0);
    const lt = btn(6);
    return {
      steer: lx,
      moveX: lx,
      moveY: -ly,
      throttle: Math.max(rt, ly < -0.25 ? -ly : 0),
      brake: lt > 0.2 || btn(0) > 0,
      handbrake: btn(1) > 0,
      sprint: btn(1) > 0 || btn(10) > 0,
      jump: edge('jump', btn(0) > 0),
      enter: edge('enter', btn(2) > 0),
      map: edge('map', btn(8) > 0),
      pause: edge('pause', btn(9) > 0),
      radio: edge('radio', btn(5) > 0),
      horn: btn(3) > 0,
      lookX: rx,
      lookY: ry,
    };
  }
}
