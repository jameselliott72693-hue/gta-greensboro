import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const STOPS = [
  { t: 0.0, top: '#12182c', horizon: '#e08a62', fog: '#c47c68', sun: '#ffb07a', sunI: 0.22, amb: '#243050', ambI: 0.32, hemi: 0.28, exp: 0.82 },
  { t: 0.08, top: '#6ea2d4', horizon: '#f3c4a4', fog: '#e2c0a6', sun: '#ffe0b8', sunI: 0.9, amb: '#f0d2b8', ambI: 0.48, hemi: 0.45, exp: 0.98 },
  { t: 0.2, top: '#3d8ed4', horizon: '#c5e4fb', fog: '#b7d4ee', sun: '#fff4dd', sunI: 1.2, amb: '#d5e4f5', ambI: 0.58, hemi: 0.55, exp: 1.05 },
  { t: 0.48, top: '#2f86d6', horizon: '#b7ddf8', fog: '#a9cfea', sun: '#fffaf0', sunI: 1.28, amb: '#d0e2f4', ambI: 0.62, hemi: 0.58, exp: 1.06 },
  { t: 0.66, top: '#355a92', horizon: '#f0a06a', fog: '#e0a888', sun: '#ff9d5c', sunI: 0.78, amb: '#e7b394', ambI: 0.46, hemi: 0.4, exp: 0.98 },
  { t: 0.76, top: '#24345c', horizon: '#d47858', fog: '#4a3a58', sun: '#ff8a55', sunI: 0.34, amb: '#3a3458', ambI: 0.4, hemi: 0.38, exp: 0.9 },
  { t: 0.88, top: '#1a2748', horizon: '#3d527f', fog: '#243556', sun: '#c5d4f4', sunI: 0.28, amb: '#4d6494', ambI: 0.62, hemi: 0.7, exp: 1.02 },
  { t: 1, top: '#12182c', horizon: '#e08a62', fog: '#c47c68', sun: '#ffb07a', sunI: 0.22, amb: '#243050', ambI: 0.32, hemi: 0.28, exp: 0.82 },
];

function mixHex(a, b, u) {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return ca.lerp(cb, u);
}

export function sunDirection(t) {
  const a = (t - 0.27) * Math.PI * 2;
  const y = Math.sin(a) * 0.78 + 0.05;
  const x = Math.cos(a);
  const z = 0.32;
  const len = Math.hypot(x, y, z) || 1;
  return new THREE.Vector3(x / len, y / len, z / len);
}

/** Real seconds for one in-game day. Normal is a 48-minute day: 2 real seconds per in-game minute. */
export const DAY_LENGTH = {
  paused: Infinity,
  slow: 96 * 60,
  normal: 48 * 60,
  fast: 12 * 60,
};

export function timeRate(speed = 'normal') {
  const seconds = DAY_LENGTH[speed] ?? DAY_LENGTH.normal;
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return 1 / seconds;
}

export function advanceTime(t, dt, speed = 'normal') {
  const rate = timeRate(speed);
  if (!rate) return t;
  const next = t + dt * rate;
  return ((next % 1) + 1) % 1;
}

/** Jump between a bright afternoon and the middle of the night. */
export function toggleDayNight(t) {
  return nightAmount(t) > 0.4 ? 0.4 : 0.9;
}

export function nightAmount(t) {
  const y = sunDirection(t).y;
  return clamp(1 - (y + 0.02) / 0.45, 0, 1);
}

export function sampleCycle(t) {
  const wrapped = ((t % 1) + 1) % 1;
  let i = 0;
  while (i < STOPS.length - 2 && STOPS[i + 1].t < wrapped) i += 1;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  const u = clamp((wrapped - a.t) / (b.t - a.t || 1), 0, 1);
  const sunDir = sunDirection(wrapped);
  return {
    top: mixHex(a.top, b.top, u),
    horizon: mixHex(a.horizon, b.horizon, u),
    fog: mixHex(a.fog, b.fog, u),
    sun: mixHex(a.sun, b.sun, u),
    sunI: lerp(a.sunI, b.sunI, u),
    amb: mixHex(a.amb, b.amb, u),
    ambI: lerp(a.ambI, b.ambI, u),
    hemi: lerp(a.hemi, b.hemi, u),
    exp: lerp(a.exp, b.exp, u),
    sunDir,
    night: nightAmount(wrapped),
  };
}
