import { ROADS } from './roads.js';
import { LAKE_CENTER } from './districts.js';
import { formatClock, formatMoney } from './util.js';

const LABELS = [
  ['Downtown', 0, -20],
  ['Hopper Field', 52, -140],
  ['UNCG', -170, -42],
  ['NC A&T', 210, 50],
  ['Friendly', -210, 150],
  ['Four Seasons', -230, -280],
  ['Bur-Mil', -120, 290],
  ['Lake Brandt', 28, 342],
  ['Coliseum', -70, -168],
  ['Cone Hospital', 130, 110],
];

export class Hud {
  constructor(root, settings = {}) {
    this.root = root;
    this.settings = settings;
    root.innerHTML = `
      <div id="title">
        <div class="card">
          <p class="eyebrow">Greensboro, North Carolina</p>
          <h1><span>GTA</span>GREENSBORO</h1>
          <p class="lede">A parody open-world drive through the Gate City. Steal a coupe on South Elm, outrun Greensboro PD, and make a little cash.</p>
          <button id="play" type="button">Click to play</button>
          <ul class="keys">
            <li><b>WASD</b> or arrows — walk and drive</li>
            <li><b>W</b> gas · <b>S</b> brake, then reverse · <b>A</b> left · <b>D</b> right</li>
            <li><b>Mouse</b> look — right turns right, up looks up</li>
            <li><b>Space</b> brake / jump · <b>Shift</b> handbrake / sprint</li>
            <li><b>E</b> enter, exit, missions · <b>M</b> map</li>
            <li><b>Q</b> radio · <b>H</b> horn · <b>T</b> day / night · <b>Esc</b> pause</li>
          </ul>
          <p class="fine">Unofficial parody. Not affiliated with Rockstar, Take-Two, or the City of Greensboro. Cartoon collisions, no gore.</p>
        </div>
      </div>
      <div id="hud">
        <div class="stars" id="stars"></div>
        <div class="place">
          <div id="hood">Downtown Greensboro</div>
          <div id="street">South Elm Street</div>
        </div>
        <div id="clock">12:40 PM</div>
        <div class="map-wrap" title="Minimap"><canvas id="minimap" width="360" height="360"></canvas></div>
        <div id="escape"></div>
        <div id="mission">
          <div id="objective"></div>
          <div id="gps"></div>
        </div>
        <div id="banner"></div>
        <div id="toast"></div>
        <div id="prompt"></div>
        <div id="arrow"></div>
        <div class="bottom">
          <div class="vitals">
            <div class="bar health"><span id="health"></span></div>
            <div id="cash">$200</div>
          </div>
          <div id="radio"></div>
          <div class="dash">
            <div id="speed">0</div>
            <div class="mph">MPH</div>
            <div class="bar car"><span id="carbar"></span></div>
            <div id="carname"></div>
          </div>
        </div>
        <div id="hurt"></div>
      </div>
      <div id="bigmap">
        <canvas id="mapfull"></canvas>
        <p>M or Esc to close · north is up</p>
      </div>
      <div id="pause">
        <div class="card">
          <p class="eyebrow">Paused</p>
          <h2>GTA GREENSBORO</h2>
          <ul class="keys">
            <li><b>W A S D</b> or arrows — walk with the camera, drive the car</li>
            <li><b>Mouse</b> — look right and up (click the city to capture)</li>
            <li><b>Space</b> — brake in a car, jump on foot</li>
            <li><b>Shift</b> — handbrake drift, or sprint</li>
            <li><b>E</b> — enter / exit a vehicle, start a mission, repair</li>
            <li><b>H</b> horn · <b>Q</b> radio · <b>T</b> day / night · <b>M</b> map · <b>K</b> mute</li>
          </ul>
          <div class="settings">
            <label>Mouse sensitivity <input id="set-mouse" type="range" min="0.4" max="2.2" step="0.05" /></label>
            <label class="check"><input id="set-invert-x" type="checkbox" /> Invert look X</label>
            <label class="check"><input id="set-invert-y" type="checkbox" /> Invert look Y</label>
            <label>Steering sensitivity <input id="set-steer" type="range" min="0.45" max="1.6" step="0.05" /></label>
            <label class="check"><input id="set-follow" type="checkbox" /> Camera returns behind the car</label>
            <label>Time speed
              <select id="set-time">
                <option value="paused">Paused</option>
                <option value="slow">Slow</option>
                <option value="normal">Normal</option>
                <option value="fast">Fast</option>
              </select>
            </label>
            <label>Night brightness <input id="set-night" type="range" min="0.45" max="1.8" step="0.05" /></label>
          </div>
          <p class="fine">Saved on this computer. Yellow beams are missions. Stars are Greensboro PD. Lose them by breaking line of sight.</p>
          <div class="row">
            <button id="resume" type="button">Resume</button>
            <button id="mute" type="button">Mute</button>
            <button id="restart" type="button">Restart</button>
          </div>
        </div>
      </div>
      <div id="fps"></div>
    `;
    this.minimap = root.querySelector('#minimap');
    this.mapfull = root.querySelector('#mapfull');
    this.mctx = this.minimap.getContext('2d');
    this.fctx = this.mapfull.getContext('2d');
    this.toastT = 0;
    this.bannerT = 0;
    root.querySelector('#play').addEventListener('click', () => this.onPlay?.());
    root.querySelector('#resume').addEventListener('click', () => this.onResume?.());
    root.querySelector('#mute').addEventListener('click', () => this.onMute?.());
    root.querySelector('#restart').addEventListener('click', () => this.onRestart?.());
    this.#bindSettings();
    this.resizeMap();
  }

  #bindSettings() {
    const mouse = this.root.querySelector('#set-mouse');
    const steer = this.root.querySelector('#set-steer');
    const invertX = this.root.querySelector('#set-invert-x');
    const invertY = this.root.querySelector('#set-invert-y');
    const follow = this.root.querySelector('#set-follow');
    const time = this.root.querySelector('#set-time');
    const night = this.root.querySelector('#set-night');
    const settings = this.settings;
    mouse.value = String(settings.mouse ?? 1);
    steer.value = String(settings.steer ?? 1);
    invertX.checked = !!settings.invertX;
    invertY.checked = !!settings.invertY;
    follow.checked = settings.cameraFollow !== false;
    time.value = settings.timeSpeed || 'normal';
    night.value = String(settings.night ?? 1);
    const publish = () => {
      this.onSettings?.({
        mouse: Number(mouse.value),
        steer: Number(steer.value),
        invertX: invertX.checked,
        invertY: invertY.checked,
        cameraFollow: follow.checked,
        timeSpeed: time.value,
        night: Number(night.value),
      });
    };
    for (const el of [mouse, steer, invertX, invertY, follow, time, night]) {
      el.addEventListener('input', publish);
      el.addEventListener('change', publish);
    }
  }

  resizeMap() {
    const w = Math.min(window.innerWidth - 48, 920);
    const h = Math.min(window.innerHeight - 80, 720);
    this.mapfull.width = w * 2;
    this.mapfull.height = h * 2;
    this.mapfull.style.width = `${w}px`;
    this.mapfull.style.height = `${h}px`;
  }

  toast(text) {
    const el = this.root.querySelector('#toast');
    el.textContent = text;
    el.classList.add('show');
    this.toastT = 2.6;
  }

  banner(text, kind = 'good') {
    const el = this.root.querySelector('#banner');
    el.textContent = text;
    el.className = `show ${kind}`;
    this.bannerT = 2.8;
  }

  update(dt, state) {
    this.root.dataset.mode = state.mode;
    this.root.querySelector('#mute').textContent = state.muted ? 'Unmute' : 'Mute';
    this.toastT = Math.max(0, this.toastT - dt);
    this.bannerT = Math.max(0, this.bannerT - dt);
    this.root.querySelector('#toast').classList.toggle('show', this.toastT > 0);
    const banner = this.root.querySelector('#banner');
    banner.classList.toggle('show', this.bannerT > 0);

    const stars = this.root.querySelector('#stars');
    stars.innerHTML = [1, 2, 3, 4, 5].map((n) => {
      const on = n <= state.stars;
      const blink = on && n === state.stars && state.escaping;
      return `<i class="${on ? 'on' : ''} ${blink ? 'blink' : ''}">★</i>`;
    }).join('');
    this.root.querySelector('#hood').textContent = state.neighborhood;
    this.root.querySelector('#street').textContent = state.street;
    this.root.querySelector('#clock').textContent = formatClock(state.time);
    this.root.querySelector('#cash').textContent = formatMoney(state.cash);
    this.root.querySelector('#health').style.width = `${Math.max(0, state.health)}%`;
    this.root.querySelector('#escape').textContent = state.escaping && state.stars > 0 ? 'Breaking line of sight…' : '';
    this.root.querySelector('#objective').textContent = state.objective || '';
    this.root.querySelector('#gps').textContent = state.nav || '';
    this.root.querySelector('#prompt').textContent = state.prompt || '';
    this.root.querySelector('#radio').textContent = state.radio || '';
    const dash = this.root.querySelector('.dash');
    dash.style.visibility = state.inCar ? 'visible' : 'hidden';
    this.root.querySelector('#speed').textContent = String(state.mph || 0);
    this.root.querySelector('#carbar').style.width = `${Math.max(0, state.carHealth || 0)}%`;
    this.root.querySelector('#carname').textContent = state.carName || '';
    this.root.querySelector('#hurt').style.opacity = String(state.hurt || 0);
    if (state.debug) {
      const fps = this.root.querySelector('#fps');
      fps.hidden = false;
      fps.textContent = `${state.fps | 0} fps`;
    }

    const view = {
      cx: state.x,
      cz: state.z,
      scale: state.inCar ? 1.15 : 1.55,
      yaw: state.yaw,
    };
    this.#draw(this.mctx, this.minimap.width, this.minimap.height, view, state, false);
    if (state.mode === 'map') {
      this.resizeMap();
      const span = 760;
      const scale = Math.min(this.mapfull.width, this.mapfull.height) / span;
      this.#draw(this.fctx, this.mapfull.width, this.mapfull.height, {
        cx: 0,
        cz: 30,
        scale,
        yaw: state.yaw,
      }, state, true);
    }
    this.#arrow(state);
  }

  #arrow(state) {
    const el = this.root.querySelector('#arrow');
    if (!state.target || state.mode !== 'play') {
      el.style.display = 'none';
      return;
    }
    const p = state.project(state.target.x, state.target.z);
    if (!p) {
      el.style.display = 'none';
      return;
    }
    const margin = 0.82;
    if (p.z < 1 && Math.abs(p.x) < margin && Math.abs(p.y) < margin) {
      el.style.display = 'none';
      return;
    }
    const ang = Math.atan2(p.x, -p.y);
    const rx = Math.cos(ang + Math.PI / 2);
    const ry = Math.sin(ang + Math.PI / 2);
    const edge = 0.78;
    const x = window.innerWidth / 2 + rx * edge * window.innerWidth * 0.42;
    const y = window.innerHeight / 2 + ry * edge * window.innerHeight * 0.38;
    el.style.display = 'block';
    el.style.transform = `translate(${x}px, ${y}px) rotate(${ang}rad)`;
  }

  #draw(ctx, w, h, view, state, labeled) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#163524';
    ctx.fillRect(0, 0, w, h);
    const to = (x, z) => ({
      x: w / 2 + (x - view.cx) * view.scale,
      y: h / 2 - (z - view.cz) * view.scale,
    });
    const lake = to(LAKE_CENTER.x, LAKE_CENTER.z);
    ctx.beginPath();
    ctx.arc(lake.x, lake.y, LAKE_CENTER.r * view.scale, 0, Math.PI * 2);
    ctx.fillStyle = '#2a7ea3';
    ctx.fill();
    ctx.lineCap = 'round';
    for (const road of ROADS) {
      const a = to(road.ax, road.az);
      const b = to(road.bx, road.bz);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = road.highway ? '#8b93a0' : '#5c6570';
      ctx.lineWidth = Math.max(labeled ? 3 : 2, road.width * view.scale * 0.55);
      ctx.stroke();
    }
    if (labeled) {
      ctx.fillStyle = 'rgba(244,239,228,0.86)';
      ctx.font = '700 22px Inter, sans-serif';
      ctx.textAlign = 'center';
      for (const [name, x, z] of LABELS) {
        const p = to(x, z);
        ctx.fillText(name, p.x, p.y);
      }
    }
    const drawDot = (x, z, color, r) => {
      const p = to(x, z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    for (const marker of state.markers || []) drawDot(marker.x, marker.z, marker.color, labeled ? 8 : 5);
    if (state.route && state.route.length > 1) {
      ctx.beginPath();
      const first = to(state.route[0].x, state.route[0].z);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < state.route.length; i++) {
        const p = to(state.route[i].x, state.route[i].z);
        ctx.lineTo(p.x, p.y);
      }
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(20, 12, 0, 0.72)';
      ctx.lineWidth = labeled ? 10 : 6;
      ctx.stroke();
      ctx.strokeStyle = '#ffd15c';
      ctx.lineWidth = labeled ? 5 : 3;
      ctx.stroke();
    }
    if (state.target) drawDot(state.target.x, state.target.z, '#ffe08a', labeled ? 9 : 6);
    for (const cop of state.cops || []) drawDot(cop.x, cop.z, '#ff4d4d', labeled ? 7 : 4);
    const p = to(state.x, state.z);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(state.yaw);
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (!labeled) {
      ctx.fillStyle = '#f4efe4';
      ctx.font = '700 18px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('N', w / 2, 22);
    }
  }
}
