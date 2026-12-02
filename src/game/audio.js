const STATIONS = [
  {
    id: 'off',
    name: 'Radio Off',
    lines: ['The cabin is quiet. Q cycles stations.'],
  },
  {
    id: 'elm',
    name: '92.3 ELM',
    kind: 'rock',
    bpm: 128,
    lines: [
      '92.3 Elm — songs we wrote about South Elm this morning.',
      'That was a riff in the key of Gate City.',
      'Traffic on Wendover is moving, unless you are the traffic.',
      'Next: an instrumental called Battleground After Dark.',
    ],
  },
  {
    id: 'hop',
    name: '98.7 THE HOP',
    kind: 'pop',
    bpm: 116,
    lines: [
      '98.7 The Hop. Home of the Grasshoppers and this melody.',
      'Friendly Center called. They want their parking lot back.',
      'You are hearing a song that does not exist, on purpose.',
      'Request line is closed. We are a browser.',
    ],
  },
  {
    id: 'piedmont',
    name: '88.5 PIEDMONT',
    kind: 'pad',
    bpm: 70,
    lines: [
      '88.5 Piedmont. A long note for a long loop.',
      'Today on Piedmont: the urban loop, slowly.',
      'Lake Brandt, described musically, without lyrics.',
    ],
  },
  {
    id: 'talk',
    name: 'AM 560 GATE CITY',
    kind: 'talk',
    bpm: 90,
    lines: [
      'AM 560. Caller says I-40 has too many exits. We agree.',
      'Our guest is a parking meter. It has thoughts.',
      'Coming up: is the coliseum bigger than your coupe? Yes.',
      'This is Gate City Talk. Please do not call.',
    ],
  },
];

export class AudioBus {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.station = 1;
    this.line = 0;
    this.lineT = 0;
    this.inCar = false;
    this.step = 0;
    this.nextTime = 0;
    this.noise = null;
  }

  get current() {
    return STATIONS[this.station];
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(ctx.destination);

    this.engine = ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 240;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engine.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engine.start();

    this.siren = ctx.createOscillator();
    this.siren.type = 'square';
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.siren.connect(this.sirenGain);
    this.sirenGain.connect(this.master);
    this.siren.start();

    this.horn = ctx.createOscillator();
    this.horn.type = 'square';
    this.horn.frequency.value = 392;
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    this.horn.connect(this.hornGain);
    this.hornGain.connect(this.master);
    this.horn.start();

    this.radioGain = ctx.createGain();
    this.radioGain.gain.value = 0;
    this.radioGain.connect(this.master);
    const length = ctx.sampleRate * 1;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    this.nextTime = ctx.currentTime + 0.05;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }

  cycleStation() {
    this.station = (this.station + 1) % STATIONS.length;
    this.line = 0;
    this.lineT = 0;
    return this.current;
  }

  setDriving(on, speed, throttle) {
    this.inCar = on;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const gain = on ? 0.018 + Math.min(0.04, Math.abs(speed) * 0.0008 + (throttle > 0 ? 0.012 : 0)) : 0;
    this.engineGain.gain.setTargetAtTime(gain, now, 0.08);
    this.engine.frequency.setTargetAtTime(48 + Math.abs(speed) * 3.1 + (throttle > 0 ? 18 : 0), now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(180 + Math.abs(speed) * 18, now, 0.1);
    const radio = on && this.current.id !== 'off' ? 0.07 : 0;
    this.radioGain.gain.setTargetAtTime(radio, now, 0.1);
  }

  setSiren(amount) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.sirenGain.gain.setTargetAtTime(amount, now, 0.1);
    const wobble = 620 + Math.sin(now * 9) * 90;
    this.siren.frequency.setTargetAtTime(wobble, now, 0.05);
  }

  setHorn(on) {
    if (!this.ctx) return;
    this.hornGain.gain.setTargetAtTime(on ? 0.03 : 0, this.ctx.currentTime, 0.03);
  }

  blip(freq, dur = 0.12, type = 'square', gain = 0.05) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    osc.stop(this.ctx.currentTime + dur + 0.02);
  }

  crash(impact) {
    if (!this.ctx || impact < 4) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    const g = this.ctx.createGain();
    const vol = Math.min(0.18, impact * 0.008);
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.28);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
    src.stop(this.ctx.currentTime + 0.3);
    this.blip(70, 0.18, 'sine', Math.min(0.08, impact * 0.004));
  }

  mission(ok) {
    const notes = ok ? [523, 659, 784] : [392, 311, 233];
    notes.forEach((n, i) => setTimeout(() => this.blip(n, 0.18, 'triangle', 0.06), i * 110));
  }

  update(dt) {
    this.lineT += dt;
    if (this.lineT > 7) {
      this.lineT = 0;
      const lines = this.current.lines;
      this.line = (this.line + 1) % lines.length;
    }
    if (!this.ctx || !this.inCar || this.current.id === 'off') return;
    const ctx = this.ctx;
    const station = this.current;
    while (this.nextTime < ctx.currentTime + 0.25) {
      this.#schedule(station, this.nextTime);
      const spb = 60 / station.bpm;
      this.nextTime += spb / 2;
      this.step += 1;
    }
  }

  caption() {
    return `${this.current.name} — ${this.current.lines[this.line]}`;
  }

  #schedule(station, time) {
    if (station.kind === 'talk') {
      if (this.step % 4 !== 0) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 500 + (this.step % 5) * 140;
      filter.Q.value = 4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.03, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.radioGain);
      src.start(time);
      src.stop(time + 0.24);
      return;
    }
    const beat = this.step % 8;
    if (station.kind !== 'pad' && beat % 2 === 0) this.#tone(station.kind === 'rock' ? 90 : 110, time, 0.08, 'sine', 0.04);
    if (station.kind === 'rock' && beat % 2 === 1) this.#noiseHat(time);
    const scale = station.kind === 'pop'
      ? [262, 294, 330, 392, 440, 523]
      : station.kind === 'pad'
        ? [196, 247, 294, 392]
        : [220, 247, 277, 330, 370, 415];
    if (station.kind === 'pad') {
      if (beat === 0) this.#tone(scale[(this.step / 8) % scale.length | 0], time, 1.6, 'sine', 0.03);
      return;
    }
    if (beat % 2 === 0) {
      const note = scale[(beat + this.step) % scale.length];
      this.#tone(note, time, 0.16, station.kind === 'rock' ? 'sawtooth' : 'square', 0.025);
    }
  }

  #tone(freq, time, dur, type, gain) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.radioGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  #noiseHat(time) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.radioGain);
    src.start(time);
    src.stop(time + 0.05);
  }
}
