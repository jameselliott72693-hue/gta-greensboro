import * as THREE from 'three';
import './style.css';
import { Game } from './game/Game.js';

const BUILD = typeof __GTA_BUILD__ === 'string' ? __GTA_BUILD__ : 'dev';

const app = document.querySelector('#app');
const ui = document.querySelector('#ui');
const boot = document.querySelector('#boot');
const bootError = document.querySelector('#boot-error');
const fatal = document.querySelector('#fatal');
const fatalText = document.querySelector('#fatal-text');
const diag = document.querySelector('#diag');
const stamp = document.querySelector('#build-stamp');

if (stamp) stamp.textContent = `build ${BUILD}`;

const params = new URLSearchParams(location.search);
let diagOn = params.has('debug');
let contextLost = false;
let webglVersion = 0;
let glInfo = { vendor: 'unknown', renderer: 'unknown' };

function showFatal(error) {
  const message = error && error.message ? error.message : String(error);
  diagOn = true;
  if (diag) diag.hidden = false;
  if (fatal && fatalText) {
    fatal.hidden = false;
    fatalText.textContent = message;
  }
  if (boot) boot.classList.remove('hidden');
  if (bootError) bootError.textContent = message;
}

function hideBoot() {
  if (boot && !bootError?.textContent) boot.classList.add('hidden');
}

window.reportGameError = (error, options = {}) => {
  console.error(error);
  if (options.fatal === false) {
    diagOn = true;
    if (diag) diag.hidden = false;
    return;
  }
  showFatal(error);
};

window.addEventListener('error', (event) => {
  window.reportGameError(event.error || new Error(event.message || 'Script error'));
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason instanceof Error ? event.reason : new Error(String(event.reason));
  window.reportGameError(reason);
});

function showNoWebGL() {
  showFatal(new Error(
    'WebGL is unavailable, so the city cannot be drawn. In Chrome, open chrome://settings/system and turn on “Use graphics acceleration when available”, then relaunch Chrome. Check chrome://gpu to see whether WebGL is disabled.',
  ));
}

function createRenderer() {
  const canvas = document.createElement('canvas');
  canvas.id = 'view';
  canvas.width = Math.max(2, window.innerWidth);
  canvas.height = Math.max(2, window.innerHeight);
  const attrs = {
    alpha: false,
    antialias: true,
    powerPreference: 'default',
    failIfMajorPerformanceCaveat: false,
  };
  let gl = canvas.getContext('webgl2', attrs);
  if (gl) webglVersion = 2;
  else {
    gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    if (gl) webglVersion = 1;
  }
  if (!gl) {
    showNoWebGL();
    return null;
  }
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  if (debug) {
    glInfo = {
      vendor: gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) || 'unknown',
      renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) || 'unknown',
    };
  }
  try {
    return new THREE.WebGLRenderer({
      canvas,
      context: gl,
      alpha: false,
      antialias: true,
      powerPreference: 'default',
    });
  } catch (error) {
    showFatal(error);
    return null;
  }
}

function paintDiagnostics(game) {
  if (!diag) return;
  diag.hidden = !diagOn;
  if (!diagOn) return;
  const canvas = document.querySelector('#view');
  const rect = canvas ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
  const style = canvas ? getComputedStyle(canvas) : null;
  const hit = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  const info = game?.renderer?.info?.render;
  const audioState = game?.audio?.ctx?.state || 'not created';
  diag.textContent = [
    `build ${BUILD}`,
    `WebGL ${webglVersion || 'none'}`,
    `vendor ${glInfo.vendor}`,
    `renderer ${glInfo.renderer}`,
    `canvas css ${Math.round(rect.width)}×${Math.round(rect.height)} buf ${canvas?.width || 0}×${canvas?.height || 0}`,
    `visibility ${style?.visibility || 'n/a'} display ${style?.display || 'n/a'} opacity ${style?.opacity || 'n/a'} z ${style?.zIndex || 'n/a'}`,
    `devicePixelRatio ${window.devicePixelRatio}`,
    `frames ${game?.framesRendered || 0} calls ${info?.calls ?? 'n/a'} triangles ${info?.triangles ?? 'n/a'}`,
    `audio ${audioState}`,
    `context lost ${contextLost}`,
    `center hit ${hit ? `${hit.tagName}${hit.id ? '#' + hit.id : ''}` : 'none'}`,
    'F3 hides this panel',
  ].join('\n');
}

window.toggleDiagnostics = () => {
  diagOn = !diagOn;
  paintDiagnostics(window.__game);
};

window.refreshDiagnostics = (game) => {
  window.__game = game;
  paintDiagnostics(game);
};

const renderer = createRenderer();
if (renderer) {

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(Math.max(2, window.innerWidth), Math.max(2, window.innerHeight));
renderer.setClearColor(0x87b4d6, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

renderer.domElement.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  showFatal(new Error('The graphics device reset (webglcontextlost). Reload the page. Check chrome://gpu if this keeps happening.'));
  paintDiagnostics(window.__game);
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  paintDiagnostics(window.__game);
});

let game;
try {
  game = new Game(renderer, ui);
  game.setPointerTarget(renderer.domElement);
  window.__game = game;
} catch (error) {
  showFatal(error);
  throw error;
}

window.addEventListener('resize', () => {
  try {
    game.resize();
  } catch (error) {
    showFatal(error);
  }
});

try {
  game.start();
} catch (error) {
  showFatal(error);
  throw error;
}

requestAnimationFrame(() => {
  hideBoot();
  paintDiagnostics(game);
});

if (diagOn) paintDiagnostics(game);
}
