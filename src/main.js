import * as THREE from 'three';
import './style.css';
import { Game } from './game/Game.js';

const app = document.querySelector('#app');
const ui = document.querySelector('#ui');
const boot = document.querySelector('#boot');
const bootError = document.querySelector('#boot-error');

function showBootError(error) {
  const message = error && error.message ? error.message : String(error);
  if (boot) boot.classList.remove('hidden');
  if (bootError) {
    bootError.textContent = `The city could not start. ${message} Try Chrome, Edge, or Firefox on this computer, and update the graphics driver if WebGL is blocked.`;
  }
  const heading = boot?.querySelector('h1');
  if (heading) heading.textContent = 'Graphics did not start';
}

function hideBoot() {
  if (boot && !bootError?.textContent) boot.classList.add('hidden');
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'default',
    failIfMajorPerformanceCaveat: false,
  });
} catch (error) {
  showBootError(error);
  throw error;
}

const canvas = renderer.domElement;
canvas.id = 'view';
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x87b4d6, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(canvas);

canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  showBootError(new Error('The graphics device reset while the city was running.'));
});

let game;
try {
  game = new Game(renderer, ui);
  game.setPointerTarget(canvas);
} catch (error) {
  showBootError(error);
  throw error;
}

const params = new URLSearchParams(location.search);
if (params.has('debug')) window.__game = game;

window.addEventListener('resize', () => game.resize());
game.start();
requestAnimationFrame(hideBoot);
