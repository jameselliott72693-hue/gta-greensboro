export const SETTINGS_KEY = 'gta-greensboro-settings';

export function defaultSettings() {
  return {
    mouse: 1,
    invertX: false,
    invertY: false,
    steer: 1,
    cameraFollow: true,
    drove: false,
    timeSpeed: 'normal',
    night: 1,
  };
}

export function loadSettings(storage = globalThis.localStorage) {
  const settings = defaultSettings();
  try {
    const raw = storage?.getItem?.(SETTINGS_KEY);
    if (!raw) return settings;
    const parsed = JSON.parse(raw);
    if (typeof parsed.mouse === 'number') settings.mouse = clampSetting(parsed.mouse, 0.4, 2.2);
    if (typeof parsed.steer === 'number') settings.steer = clampSetting(parsed.steer, 0.45, 1.6);
    settings.invertX = !!parsed.invertX;
    settings.invertY = !!parsed.invertY;
    if (typeof parsed.cameraFollow === 'boolean') settings.cameraFollow = parsed.cameraFollow;
    settings.drove = !!parsed.drove;
    if (parsed.timeSpeed === 'paused' || parsed.timeSpeed === 'slow' || parsed.timeSpeed === 'normal' || parsed.timeSpeed === 'fast') {
      settings.timeSpeed = parsed.timeSpeed;
    }
    if (typeof parsed.night === 'number') settings.night = clampSetting(parsed.night, 0.45, 1.8);
  } catch {
    return defaultSettings();
  }
  return settings;
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  try {
    storage?.setItem?.(SETTINGS_KEY, JSON.stringify({
      mouse: settings.mouse,
      invertX: !!settings.invertX,
      invertY: !!settings.invertY,
      steer: settings.steer,
      cameraFollow: !!settings.cameraFollow,
      drove: !!settings.drove,
      timeSpeed: settings.timeSpeed || 'normal',
      night: typeof settings.night === 'number' ? settings.night : 1,
    }));
  } catch {
    // Private mode and blocked storage should not stop play.
  }
}

function clampSetting(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
