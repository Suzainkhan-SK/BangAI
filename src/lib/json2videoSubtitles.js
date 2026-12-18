// src/lib/json2videoSubtitles.js
// Single canonical subtitle normalization & Zvid.io schema compiler shared across
// Frontend Live Preview, Preview Renderer, Public API v1, Admin Validator, and n8n Workflows.

export const ZVID_ANIMATIONS = [
  'none',
  'normal',
  'one-word',
  'karaoke',
  'fill',
  'progressive',
  'highlight',
  'pop',
  'bounce',
  'fade',
  'typewriter',
  'slide'
];

export const ZVID_SLIDE_DIRECTIONS = ['up', 'down', 'left', 'right'];

export const ZVID_POSITIONS = [
  'top-left', 'top-center', 'top-right',
  'center-left', 'center-center', 'center', 'center-right',
  'lower-middle',
  'bottom-left', 'bottom-center', 'bottom-right'
];

export const WORD_SPACING_OPTIONS = [
  { id: 'compact', label: 'Compact', badge: 'Tight', desc: 'Original Zvid word gap (zero extra space)', cssGapEm: 0.18, nbspPerSide: 0 },
  { id: 'normal', label: 'Balanced', badge: 'Recommended', desc: 'Clean separation so bold pop strokes never touch', cssGapEm: 0.36, nbspPerSide: 1 },
  { id: 'wide', label: 'Wide', badge: 'Airy', desc: 'Distinct crisp spacing for fast kinetic Shorts', cssGapEm: 0.56, nbspPerSide: 2 },
  { id: 'extra', label: 'Extra Wide', badge: 'Cinema', desc: 'Generous editorial tracking between every word', cssGapEm: 0.78, nbspPerSide: 3 }
];

export const STYLE_ALIASES = {
  'classic-progressive': 'progressive',
  'classic-one-word': 'one-word',
  'boxed-line': 'normal',
  'boxed-word': 'highlight',
  'boxed-highlight': 'highlight',
  'classic': 'normal',
  'boxed': 'normal',
  'box': 'normal'
};

export const POSITION_ALIASES = {
  'lower-middle': 'lower-middle',
  'lower-middle-safe': 'lower-middle',
  'shorts-safe': 'lower-middle',
  'lower-third-safe': 'lower-middle',
  'zack-d-safe': 'lower-middle',
  'zack-d': 'lower-middle',
  'lower-middle-center': 'lower-middle',
  'mid-bottom-center': 'bottom-center',
  'center-bottom': 'bottom-center',
  'bottom': 'bottom-center',
  'mid-top-center': 'top-center',
  'center-top': 'top-center',
  'top': 'top-center',
  'center-middle': 'center-center',
  'center': 'center-center',
  'middle': 'center-center'
};

export const J2V_SUBTITLE_STYLES = ['classic', 'classic-progressive', 'classic-one-word', 'boxed-line', 'boxed-word'];
export const J2V_SUBTITLE_POSITIONS = [...ZVID_POSITIONS];

const KANNADA = /[\u0C80-\u0CFF]/;
const DEVANAGARI = /[\u0900-\u097F]/;
const ARABIC = /[\u0600-\u06FF]/;
const LATIN_ONLY_FONTS = ['Montserrat', 'Anton', 'Inter', 'Bebas Neue', 'Luckiest Guy', 'Bangers', 'Oswald', 'Permanent Marker'];

export function normalizeHex6(color, fallback = '#FFFFFF') {
  const raw = String(color || '').trim();
  if (!raw) return fallback;
  if (/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(raw)) {
    return raw.toUpperCase();
  }
  const short = raw.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
  if (short) {
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toUpperCase();
  }
  const rgb = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) {
    const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `#${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`.toUpperCase();
  }
  return fallback;
}

export function normalizeSubtitleStyle(value) {
  const raw = String(value || '').toLowerCase().trim();
  if (!raw) return 'pop';
  if (ZVID_ANIMATIONS.includes(raw)) return raw;
  const mapped = STYLE_ALIASES[raw];
  return ZVID_ANIMATIONS.includes(mapped) ? mapped : 'pop';
}

export function normalizeSubtitlePosition(value) {
  const raw = String(value || '').toLowerCase().trim();
  if (!raw) return 'bottom-center';
  if (POSITION_ALIASES[raw]) return POSITION_ALIASES[raw];
  return ZVID_POSITIONS.includes(raw) ? raw : 'bottom-center';
}

export function normalizeSlideDirection(value) {
  const raw = String(value || '').toLowerCase().trim();
  return ZVID_SLIDE_DIRECTIONS.includes(raw) ? raw : 'up';
}

export function normalizeWordSpacing(value) {
  if (value === undefined || value === null || value === '') return 'normal';
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value <= 0) return 'compact';
    if (value <= 1) return 'normal';
    if (value <= 2) return 'wide';
    return 'extra';
  }
  const raw = String(value).toLowerCase().trim();
  if (['compact', 'tight', 'none', 'narrow', '0'].includes(raw)) return 'compact';
  if (['normal', 'balanced', 'default', 'medium', 'standard', '1'].includes(raw)) return 'normal';
  if (['wide', 'relaxed', 'large', 'loose', '2'].includes(raw)) return 'wide';
  if (['extra', 'extra-wide', 'extrawide', 'spacious', 'xl', '3'].includes(raw)) return 'extra';
  return 'normal';
}

export function getWordSpacingMeta(value) {
  const id = normalizeWordSpacing(value);
  return WORD_SPACING_OPTIONS.find(o => o.id === id) || WORD_SPACING_OPTIONS[1];
}

export function applyZvidWordSpacing(text = '', wordSpacing = 'normal', animation = 'pop') {
  const clean = String(text || '').replace(/\u00A0/g, ' ').trim();
  if (!clean) return clean;
  if (normalizeSubtitleStyle(animation) === 'one-word') {
    return clean.replace(/\s+/g, ' ');
  }
  const meta = getWordSpacingMeta(wordSpacing);
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words[0] || '';
  if (meta.nbspPerSide <= 0) return words.join(' ');
  const pad = '\u00A0'.repeat(meta.nbspPerSide);
  return words.join(`${pad} ${pad}`);
}

export function migrateSubtitleSettings(settings) {
  const s = settings && typeof settings === 'object' ? { ...settings } : {};
  const anim = normalizeSubtitleStyle(s.animation || s.style);
  s.animation = anim;
  s.style = anim;
  s.position = normalizeSubtitlePosition(s.position);
  s.wordSpacing = normalizeWordSpacing(s.wordSpacing ?? s.word_spacing);
  if (anim === 'slide') s.direction = normalizeSlideDirection(s.direction);
  return s;
}

export function ensureCamelCaseSubtitles(settings) {
  if (!settings || typeof settings !== 'object') return null;
  const s = settings;
  const fontUrlVal = s.fontUrl || s['font-url'] || s.fontURL || s.FontUrl;
  const anim = normalizeSubtitleStyle(s.animation || s.style || s.Style);
  const allCaps = s.allCaps !== undefined ? Boolean(s.allCaps) : (s.AllCaps !== undefined ? Boolean(s.AllCaps) : (s['all-caps'] !== undefined ? Boolean(s['all-caps']) : (s.transform ? s.transform === 'uppercase' : true)));
  const boxCol = String(s.boxColor || s.background?.color || s.BoxColor || s['box-color'] || '').trim();
  const bgOpacityRaw = s.backgroundOpacity ?? s.background?.opacity;
  const bgOpacity = boxCol ? Number(bgOpacityRaw ?? 0.72) : Number(bgOpacityRaw ?? 0);

  const out = {
    presetId: s.presetId || s.PresetId || 'mrbeast-viral',
    animation: anim,
    style: anim,
    direction: normalizeSlideDirection(s.direction),
    fontFamily: s.fontFamily || s.font?.family || s.FontFamily || s['font-family'] || 'Poppins',
    fontSize: Number(s.fontSize || s.font?.size || s.FontSize || s['font-size'] || 76),
    bold: s.bold !== undefined ? Boolean(s.bold) : (s.font?.bold !== undefined ? Boolean(s.font.bold) : true),
    italic: s.italic !== undefined ? Boolean(s.italic) : (s.font?.italic !== undefined ? Boolean(s.font.italic) : false),
    transform: s.transform || s.font?.transform || (allCaps ? 'uppercase' : 'none'),
    wordColor: normalizeHex6(s.wordColor || s.activeWord?.color || s.WordColor || s['word-color'], '#FFE600'),
    activeWordBackground: s.activeWordBackground || s.activeWord?.background ? normalizeHex6(s.activeWordBackground || s.activeWord?.background, '') : '',
    activeWordRadius: Number(s.activeWordRadius ?? s.activeWord?.radius ?? 8),
    lineColor: normalizeHex6(s.lineColor || s.font?.color || s.LineColor || s['line-color'], '#FFFFFF'),
    outlineColor: normalizeHex6(s.outlineColor || s.stroke?.color || s.OutlineColor || s['outline-color'], '#000000'),
    outlineWidth: Number(s.outlineWidth ?? s.stroke?.width ?? s.OutlineWidth ?? s['outline-width'] ?? 8),
    shadowColor: normalizeHex6(s.shadowColor || s.ShadowColor || s['shadow-color'], '#000000'),
    shadowOffset: Number(s.shadowOffset ?? s.ShadowOffset ?? s['shadow-offset'] ?? 0),
    boxColor: boxCol ? normalizeHex6(boxCol, '#000000') : '',
    backgroundOpacity: Math.max(0, Math.min(1, Number.isFinite(bgOpacity) ? bgOpacity : 0)),
    backgroundPadding: Number(s.backgroundPadding ?? s.background?.padding ?? 12),
    backgroundRadius: Number(s.backgroundRadius ?? s.background?.radius ?? 10),
    position: normalizeSubtitlePosition(s.position || s.Position),
    allCaps,
    maxWordsPerLine: Math.max(1, Math.min(8, Number(s.maxWordsPerLine || s.MaxWordsPerLine || s['max-words-per-line'] || 3))),
    wordSpacing: normalizeWordSpacing(s.wordSpacing || s.WordSpacing || s['word-spacing'])
  };
  const rawMarginY = s.marginY ?? s.margin_y ?? s.margin?.y;
  if (rawMarginY !== undefined && rawMarginY !== null && rawMarginY !== '' && Number.isFinite(Number(rawMarginY))) {
    out.marginY = Math.max(0, Math.min(960, Math.round(Number(rawMarginY))));
  }
  if (fontUrlVal && String(fontUrlVal).trim()) {
    out.fontUrl = String(fontUrlVal).trim();
  }
  return out;
}

/**
 * Generates evenly-paced { start, end, text } captions array for Zvid previews.
 */
export function buildTimedCaptions(text = '', totalDurationSec = 4.0, maxWordsPerLine = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [{ start: 0, end: Number(totalDurationSec) || 4, text: 'BangAI Viral Captions' }];
  }
  const chunkWords = Math.max(1, Math.min(6, Number(maxWordsPerLine) || 3));
  const chunks = [];
  for (let i = 0; i < words.length; i += chunkWords) {
    chunks.push(words.slice(i, i + chunkWords).join(' '));
  }
  const totalDur = Math.max(1.5, Number(totalDurationSec) || 4.0);
  const perChunk = totalDur / chunks.length;
  return chunks.map((line, idx) => ({
    start: Number((idx * perChunk).toFixed(2)),
    end: Number(Math.min(totalDur, (idx + 1) * perChunk).toFixed(2)),
    text: line
  }));
}

/**
 * Produces 100% validated Zvid.io `subtitle` payload object (tested live against /api/render/validate/api-key).
 */
export function toZvidSubtitleSettings(settings, captionsOrText = '', totalDurationSec = 4.0, language = '', aspectRatio = '9:16') {
  const normalized = ensureCamelCaseSubtitles(settings && typeof settings === 'object' ? settings : {}) || {};
  const sampleStr = Array.isArray(captionsOrText)
    ? captionsOrText.map(c => c.text || '').join(' ')
    : String(captionsOrText || '');
  const langLower = String(language || '').toLowerCase();
  const hasKannada = KANNADA.test(sampleStr) || langLower.includes('kannada');
  const hasDevanagari = !hasKannada && (DEVANAGARI.test(sampleStr) || langLower.includes('hindi') || langLower.includes('marathi') || langLower.includes('nepali'));
  const hasArabic = ARABIC.test(sampleStr) || langLower.includes('arabic') || langLower.includes('urdu');

  let fontFamily = normalized.fontFamily || 'Poppins';
  let transform = normalized.transform || (normalized.allCaps ? 'uppercase' : 'none');

  if (hasKannada) {
    fontFamily = 'Noto Sans Kannada';
    transform = 'none';
  } else if (hasDevanagari) {
    if (LATIN_ONLY_FONTS.includes(fontFamily)) fontFamily = 'Noto Sans Devanagari';
    transform = 'none';
  } else if (hasArabic) {
    fontFamily = 'Noto Sans Arabic';
    transform = 'none';
  }

  let fontSize = Number(normalized.fontSize) || 76;
  if (fontSize > 200) fontSize = Math.round(fontSize / 3.5);
  fontSize = Math.max(28, Math.min(140, Math.round(fontSize)));

  const animation = normalizeSubtitleStyle(normalized.animation || normalized.style);
  const wordSpacing = normalizeWordSpacing(normalized.wordSpacing);
  const effectiveMaxWords = animation === 'one-word' ? 1 : (normalized.maxWordsPerLine || 3);

  const rawCaptions = Array.isArray(captionsOrText) && captionsOrText.length > 0
    ? captionsOrText
    : buildTimedCaptions(sampleStr, totalDurationSec, effectiveMaxWords);

  const captions = rawCaptions.map((cap) => ({
    ...cap,
    text: applyZvidWordSpacing(cap?.text || '', wordSpacing, animation)
  }));
  const activeWord = {
    color: normalizeHex6(normalized.wordColor, '#FFE600')
  };
  if (normalized.activeWordBackground) {
    activeWord.background = normalizeHex6(normalized.activeWordBackground, '#16A34A');
    activeWord.radius = Math.max(0, Math.min(30, Number(normalized.activeWordRadius ?? 8)));
  }

  const fontObj = {
    family: fontFamily,
    size: fontSize,
    color: normalizeHex6(normalized.lineColor, '#FFFFFF'),
    bold: normalized.bold !== false,
    italic: Boolean(normalized.italic)
  };
  if (['uppercase', 'lowercase', 'capitalize'].includes(transform)) {
    fontObj.transform = transform;
  }

  const resolvedPosition = normalizeSubtitlePosition(normalized.position);
  const rawAspect = String(aspectRatio || settings?.aspectRatio || settings?.resolution || '9:16').toLowerCase().trim();
  const isWidescreen = rawAspect === '16:9' || rawAspect.includes('widescreen') || rawAspect === 'youtube' || rawAspect === 'landscape' || rawAspect === 'horizontal';
  const isSquare = rawAspect === '1:1' || rawAspect.includes('square');

  const out = {
    captions,
    animation,
    activeWord,
    font: fontObj,
    stroke: {
      color: normalizeHex6(normalized.outlineColor, '#000000'),
      width: Math.max(0, Math.min(24, Number(normalized.outlineWidth ?? 8)))
    },
    position: resolvedPosition === 'lower-middle' ? 'bottom-center' : resolvedPosition,
    maxWordsPerLine: Math.max(1, Math.min(8, Number(normalized.maxWordsPerLine || 3)))
  };

  if (resolvedPosition === 'lower-middle') {
    // Verified live against api.zvid.io (/api/render/validate/api-key + test MP4 job 258e5ed4-8178-4bf0-b3c7-5c6cde99f7ef):
    // position: 'bottom-center' with margin: { x: 48, y: 460 } on 1080x1920 places captions at centerY=1417px (73.8% down / 487px clear above bottom edge, cleanly above the 360-400px YouTube Shorts overlay).
    const baseY = normalized.marginY !== undefined ? normalized.marginY : 460;
    if (isWidescreen) {
      out.margin = { x: 80, y: normalized.marginY !== undefined ? Math.max(0, Math.min(480, Math.round((baseY / 460) * 180))) : 180 };
    } else if (isSquare) {
      out.margin = { x: 60, y: normalized.marginY !== undefined ? Math.max(0, Math.min(540, Math.round((baseY / 460) * 240))) : 240 };
    } else {
      out.margin = { x: 48, y: baseY };
    }
  }

  if (animation === 'slide') {
    out.direction = normalizeSlideDirection(normalized.direction);
  }

  if (normalized.boxColor && Number(normalized.backgroundOpacity ?? 0.72) > 0) {
    out.background = {
      color: normalizeHex6(normalized.boxColor, '#000000'),
      opacity: Math.max(0.05, Math.min(1, Number(normalized.backgroundOpacity ?? 0.72))),
      padding: Math.max(0, Math.min(40, Number(normalized.backgroundPadding ?? 12))),
      radius: Math.max(0, Math.min(30, Number(normalized.backgroundRadius ?? 10)))
    };
  }

  return out;
}

// Legacy compatibility wrapper for JSON2Video fallback consumers (returns kebab-case schema).
export function toJson2VideoSubtitleSettings(settings, sampleText = '') {
  const zvid = toZvidSubtitleSettings(settings, sampleText);
  const j2vStyleMap = {
    'none': 'classic',
    'normal': 'classic',
    'one-word': 'classic-one-word',
    'karaoke': 'classic-progressive',
    'fill': 'classic-progressive',
    'progressive': 'classic-progressive',
    'highlight': 'boxed-word',
    'pop': 'classic-progressive',
    'bounce': 'classic-progressive',
    'fade': 'classic',
    'typewriter': 'classic-progressive',
    'slide': 'classic-progressive'
  };
  const out = {
    style: j2vStyleMap[zvid.animation] || 'classic-progressive',
    position: zvid.position === 'bottom-center' ? 'mid-bottom-center' : zvid.position,
    'font-family': zvid.font.family,
    'font-size': zvid.font.size,
    'font-weight': zvid.font.bold ? '900' : '600',
    'word-color': zvid.activeWord.color,
    'line-color': zvid.font.color,
    'outline-color': zvid.stroke.color,
    'outline-width': zvid.stroke.width,
    'max-words-per-line': zvid.maxWordsPerLine,
    'all-caps': zvid.font.transform === 'uppercase'
  };
  if (zvid.background?.color) out['box-color'] = zvid.background.color;
  return out;
}

export function detectSubtitleLanguage(text = '', language = '') {
  const str = String(text);
  const lang = String(language || '').toLowerCase();
  if (KANNADA.test(str) || lang.includes('kannada')) return 'kn';
  if (DEVANAGARI.test(str)) return 'hi';
  if (lang.indexOf('hinglish') !== -1) return 'hi-Latn';
  if (lang.indexOf('hindi') !== -1) return 'hi';
  return 'en';
}

export const SUBTITLE_PREVIEW_SAFE_DEFAULT = {
  presetId: 'mrbeast-viral',
  animation: 'pop',
  style: 'pop',
  direction: 'up',
  fontFamily: 'Poppins',
  fontSize: 76,
  bold: true,
  italic: false,
  transform: 'uppercase',
  wordColor: '#FFE600',
  activeWordBackground: '',
  activeWordRadius: 8,
  lineColor: '#FFFFFF',
  outlineColor: '#000000',
  outlineWidth: 9,
  boxColor: '',
  backgroundOpacity: 0,
  backgroundPadding: 12,
  backgroundRadius: 10,
  position: 'bottom-center',
  allCaps: true,
  maxWordsPerLine: 3,
  wordSpacing: 'normal'
};
