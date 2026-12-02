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
    bootError.textContent = `The city could not start. ${message} Try another browser, or update your graphics driver. Chrome, Edge, and Firefox on a desktop all work.`;
  }
  const heading = boot?.querySelector('h1');
  if (heading) heading.textContent = 'Graphics did not start';
}

const view = document.createElement('canvas');
view.id = 'view';
app.appendChild(view);
const viewCtx = view.getContext('2d', { alpha: false });

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    // "high-performance" picks a GPU that often never composites into the
    // window, so the page stays black even though the buffer has a picture.
    powerPreference: 'default',
    failIfMajorPerformanceCaveat: false,
    preserveDrawingBuffer: true,
  });
} catch (error) {
  showBootError(error);
  throw error;
}

renderer.domElement.id = 'gl';
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
// The WebGL surface stays in the document (some browsers will not draw if it
// is detached) but it is a 1px layer. A fullscreen WebGL canvas is what was
// painting black over the whole window on desktop.
app.appendChild(renderer.domElement);
function parkGL() {
  const el = renderer.domElement;
  el.style.position = 'fixed';
  el.style.left = '0';
  el.style.top = '0';
  el.style.width = '1px';
  el.style.height = '1px';
  el.style.opacity = '0';
  el.style.pointerEvents = 'none';
  el.style.zIndex = '-1';
}
const setSize = renderer.setSize.bind(renderer);
renderer.setSize = (width, height) => {
  setSize(width, height, false);
  parkGL();
};
renderer.setSize(window.innerWidth, window.innerHeight);

function present() {
  const src = renderer.domElement;
  if (view.width !== src.width || view.height !== src.height) {
    view.width = src.width;
    view.height = src.height;
  }
  viewCtx.drawImage(src, 0, 0);
  if (boot && !boot.classList.contains('hidden') && !bootError.textContent) {
    boot.classList.add('hidden');
  }
}

const renderScene = renderer.render.bind(renderer);
renderer.render = function renderAndPresent(scene, camera) {
  renderScene(scene, camera);
  present();
};

renderer.domElement.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  showBootError(new Error('The graphics device reset while the city was running.'));
});

let game;
try {
  game = new Game(renderer, ui);
  game.setPointerTarget(view);
} catch (error) {
  showBootError(error);
  throw error;
}

const params = new URLSearchParams(location.search);
if (params.has('debug') || params.has('capture')) window.__game = game;

window.addEventListener('resize', () => game.resize());
game.start();
