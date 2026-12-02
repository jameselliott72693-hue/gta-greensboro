import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const STOPS = [
  { t: 0.0, top: '#12182c', horizon: '#e08a62', fog: '#c47c68', sun: '#ffb07a', sunI: 0.22, amb: '#243050', ambI: 0.32, hemi: 0.28, exp: 0.82 },
  { t: 0.08, top: '#6ea2d4', horizon: '#f3c4a4', fog: '#e2c0a6', sun: '#ffe0b8', sunI: 0.9, amb: '#f0d2b8', ambI: 0.48, hemi: 0.45, exp: 0.98 },
  { t: 0.2, top: '#3d8ed4', horizon: '#c5e4fb', fog: '#b7d4ee', sun: '#fff4dd', sunI: 1.2, amb: '#d5e4f5', ambI: 0.58, hemi: 0.55, exp: 1.05 },
  { t: 0.48, top: '#2f86d6', horizon: '#b7ddf8', fog: '#a9cfea', sun: '#fffaf0', sunI: 1.28, amb: '#d0e2f4', ambI: 0.62, hemi: 0.58, exp: 1.06 },
  { t: 0.66, top: '#355a92', horizon: '#f0a06a', fog: '#e0a888', sun: '#ff9d5c', sunI: 0.78, amb: '#e7b394', ambI: 0.46, hemi: 0.4, exp: 0.98 },
  { t: 0.76, top: '#1a2040', horizon: '#c45a48', fog: '#3a2a40', sun: '#ff7a45', sunI: 0.26, amb: '#241c38', ambI: 0.26, hemi: 0.22, exp: 0.78 },
  { t: 0.88, top: '#070b16', horizon: '#1a2340', fog: '#101628', sun: '#8aa0d0', sunI: 0.06, amb: '#161c34', ambI: 0.2, hemi: 0.16, exp: 0.68 },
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
