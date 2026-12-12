import { DEFAULT_MODEL, MODELS } from './models.js';
import { isHexColor } from './mask.js';

/**
 * Settings kept in localStorage. Photos, masks and edits are never stored:
 * they live in memory for this tab only.
 */
export const SETTINGS_KEY = 'clearcut.settings';
export const BACKUP_KIND = 'clearcut-settings';

/**
 * Background colour presets. "Plain" are the everyday backdrops ("ID-photo blue"
 * is the common passport/visa backdrop); "paper" are bold flat cut-paper colours.
 */
export const COLOR_PRESETS = [
  { id: 'white', label: 'White', hex: '#ffffff', group: 'plain' },
  { id: 'id-blue', label: 'ID-photo blue', hex: '#438edb', group: 'plain' },
  { id: 'light-grey', label: 'Light grey', hex: '#f0f0f0', group: 'plain' },
  { id: 'black', label: 'Black', hex: '#000000', group: 'plain' },
  { id: 'lemon', label: 'Lemon paper', hex: '#f4c430', group: 'paper' },
  { id: 'vermilion', label: 'Vermilion paper', hex: '#e4412b', group: 'paper' },
  { id: 'coral', label: 'Coral paper', hex: '#f2937e', group: 'paper' },
  { id: 'leaf', label: 'Leaf green paper', hex: '#2f8f5b', group: 'paper' },
  { id: 'cobalt', label: 'Cobalt paper', hex: '#2350c4', group: 'paper' },
  { id: 'plum', label: 'Plum paper', hex: '#6b2d5c', group: 'paper' },
];

export const OUTPUT_MODES = ['transparent', 'color', 'blur', 'image'];

export const DEFAULT_SETTINGS = {
  model: DEFAULT_MODEL, // 'general' | 'portrait' | 'detail'
  backend: 'auto', // 'auto' (WebGPU when available) | 'wasm'
  mode: 'transparent', // output background
  color: '#ffffff',
  blur: 12, // background blur strength (px at 1000 px wide)
  feather: 1, // edge feather radius (px at 1000 px wide)
  cleanup: true, // remove faint haze / make subject solid
  shadow: false, // soft "paper lift" shadow under the subject
  format: 'png', // 'png' | 'webp'
  quality: 0.92, // WebP quality
  brushSize: 40, // screen px
  hardness: 0.6,
  customColors: [], // up to 8 recently used colours
};

const num = (v, min, max, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
};

/** Normalise stored or imported settings, dropping anything unknown or invalid. */
export function migrateSettings(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const s = { ...DEFAULT_SETTINGS };
  if (MODELS.some((m) => m.id === r.model)) s.model = r.model;
  s.backend = r.backend === 'wasm' ? 'wasm' : 'auto';
  if (OUTPUT_MODES.includes(r.mode) && r.mode !== 'image') s.mode = r.mode; // custom images aren't stored
  if (isHexColor(r.color)) s.color = r.color.toLowerCase();
  s.blur = num(r.blur, 0, 40, DEFAULT_SETTINGS.blur);
  s.feather = num(r.feather, 0, 20, DEFAULT_SETTINGS.feather);
  s.cleanup = r.cleanup !== false;
  s.shadow = r.shadow === true;
  if (['png', 'webp'].includes(r.format)) s.format = r.format;
  s.quality = num(r.quality, 0.5, 1, DEFAULT_SETTINGS.quality);
  s.brushSize = num(r.brushSize, 4, 200, DEFAULT_SETTINGS.brushSize);
  s.hardness = num(r.hardness, 0, 1, DEFAULT_SETTINGS.hardness);
  s.customColors = Array.isArray(r.customColors)
    ? [...new Set(r.customColors.filter(isHexColor).map((c) => c.toLowerCase()))].slice(0, 8)
    : [];
  return s;
}

/** Remember a colour the user picked (most recent first, max 8, presets excluded). */
export function rememberColor(list, hex) {
  if (!isHexColor(hex)) return list;
  const c = hex.toLowerCase();
  if (COLOR_PRESETS.some((p) => p.hex === c)) return list;
  return [c, ...list.filter((x) => x !== c)].slice(0, 8);
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return migrateSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return migrateSettings(null);
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage full or unavailable - settings just won't persist */
  }
}

export function clearSettings() {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    /* ignore */
  }
}

/** Export document (JSON). Contains settings only - never photos. */
export function buildBackup(settings, version) {
  return { kind: BACKUP_KIND, version: 1, appVersion: version, exportedAt: new Date().toISOString(), settings: migrateSettings(settings) };
}

/** Parse an imported backup; throws a friendly Error if it isn't one. */
export function parseBackup(text) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!doc || doc.kind !== BACKUP_KIND || typeof doc.settings !== 'object') {
    throw new Error('That file is not a Clearcut settings backup.');
  }
  if (Number(doc.version) > 1) throw new Error('That backup comes from a newer version of Clearcut. Update the app and try again.');
  return migrateSettings(doc.settings);
}
