import * as THREE from 'three';
import './style.css';
import { Game } from './game/Game.js';

const app = document.querySelector('#app');
const ui = document.querySelector('#ui');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
} catch (error) {
  app.textContent = 'This browser could not start WebGL, so the city cannot be drawn.';
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.domElement.tabIndex = 0;
app.appendChild(renderer.domElement);

const params = new URLSearchParams(location.search);
const game = new Game(renderer, ui);
if (params.has('debug') || params.has('capture')) window.__game = game;
if (params.has('capture')) {
  const copy = document.createElement('canvas');
  copy.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;';
  document.body.appendChild(copy);
  const ctx = copy.getContext('2d');
  renderer.domElement.style.opacity = '0';
  const draw = () => {
    if (copy.width !== renderer.domElement.width) {
      copy.width = renderer.domElement.width;
      copy.height = renderer.domElement.height;
    }
    ctx.drawImage(renderer.domElement, 0, 0);
    requestAnimationFrame(draw);
  };
  draw();
}
window.addEventListener('resize', () => game.resize());
game.start();
