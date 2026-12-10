/**
 * RealInk Handwritten LaTeX Math Engine (Pure Canvas, Zero Dependencies)
 *
 * Parses LaTeX expressions ($...$ and $$...$$) into an AST and renders them
 * using the active handwriting font with organic human micro-variations:
 * - \frac{a}{b} with slightly curved hand-drawn fraction bar
 * - Superscripts (^), subscripts (_), and combined sub+sup
 * - \sqrt{...} with hand-drawn radical sign
 * - \int, \sum, \prod, \lim with limits
 * - \left( ... \right), \left[ ... \right], \left| ... \right|
 * - \underline{...} with natural hand-drawn pen underline
 * - Full Greek & engineering symbol dictionary
 */

const SYMBOLS = {
  // Greek lowercase
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'θ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
  tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  // Greek uppercase
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  // Operators & relations
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓',
  approx: '≈', neq: '≠', ne: '≠', le: '≤', leq: '≤', ge: '≥', geq: '≥',
  equiv: '≡', sim: '∼', propto: '∝', infty: '∞',
  partial: '∂', nabla: '∇', circ: '°', deg: '°', angle: '∠',
  to: '→', rightarrow: '→', Rightarrow: '⇒', leftarrow: '←', Leftarrow: '⇐',
  leftrightarrow: '↔', Leftrightarrow: '⇔', mapsto: '↦',
  therefore: '∴', because: '∵', forall: '∀', exists: '∃',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩',
  emptyset: '∅', varnothing: '∅', perp: '⊥', parallel: '∥', triangle: '△', cong: '≅',
  iff: '⇔', implies: '⇒', langle: '⟨', rangle: '⟩', prime: '′', '|': '‖',
  dots: '…', ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
  // Big ops
  int: '∫', iint: '∬', iiint: '∭', oint: '∮', sum: '∑', prod: '∏',
  // Standard functions
  sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc',
  arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctan',
  sinh: 'sinh', cosh: 'cosh', tanh: 'tanh',
  lg: 'lg', ln: 'ln', log: 'log', exp: 'exp', lim: 'lim',
  max: 'max', min: 'min', sup: 'sup', inf: 'inf', det: 'det', dim: 'dim', arg: 'arg',
  // Spacing & punctuation
  ',': ' ', ';': ' ', ':': ' ', '!': '', quad: '  ', qquad: '   ', ' ': ' ',
  '%': '%', '{': '{', '}': '}', '&': ' ',
};

// Formatting-only LaTeX directives that should be silently ignored (never printed as literal words!)
const IGNORE_CMDS = new Set([
  'displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle',
  'limits', 'nolimits', 'big', 'Big', 'bigg', 'Bigg',
  'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr', 'Biggl', 'Biggr',
  'rm', 'bf', 'it', 'sf', 'tt', 'sl', 'sc', 'nonumber', 'notag', 'hfill',
]);

const BIG_OPS = new Set(['int', 'iint', 'iiint', 'oint', 'sum', 'prod']);

// Plotter-style multi-font handwriting pools:
// - MATH_HAND_POOL: casual handwritten letters (x, y, P, k, etc.)
// - DIGIT_HAND_POOL: clean, consistent natural neutral-pen digits (0-9) so numbers never look weird/mismatched!
let MATH_HAND_POOL = [];
let DIGIT_HAND_POOL = [];
const CLEAN_DIGIT_CANDIDATES = new Set(['Kalam', 'Handlee', 'PatrickHand']);
const MATH_FONT_SCALE = {
  Caveat: 1.14,
  Kalam: 0.94,
  Handlee: 0.96,
  PatrickHand: 0.98,
  BadScript: 1.04,
  ArchitectsDaughter: 0.90,
  NothingYouCouldDo: 1.06,
  ReenieBeanie: 1.18,
  IndieFlower: 1.00,
  GloriaHallelujah: 0.88,
  MarckScript: 1.10,
  Schoolbell: 1.00,
};

export function setMathHandFonts(fontIds) {
  if (Array.isArray(fontIds)) {
    MATH_HAND_POOL = fontIds.filter(Boolean);
    const cleanDigits = MATH_HAND_POOL.filter((id) => CLEAN_DIGIT_CANDIDATES.has(id));
    DIGIT_HAND_POOL = cleanDigits.length > 0 ? cleanDigits : MATH_HAND_POOL;
  }
}

export function getMathHandFonts() {
  return MATH_HAND_POOL;
}

export function getDigitHandFonts() {
  return DIGIT_HAND_POOL;
}

export function getMathFontScale(fontId) {
  return MATH_FONT_SCALE[fontId] || 1.0;
}

function isMathLatinChar(ch) {
  return /^[a-zA-Z0-9()\[\]{}=+\-*/.,!|:;<>?'"]$/.test(ch);
}

function getMeasureFontForChar(ch, fallbackFamily) {
  if (/^[0-9]$/.test(ch) && DIGIT_HAND_POOL.length > 0) {
    return DIGIT_HAND_POOL[0];
  }
  if (isMathLatinChar(ch) && MATH_HAND_POOL.length > 0) {
    return MATH_HAND_POOL[0];
  }
  return fallbackFamily;
}

const HAND_GLYPHS = new Set([
  'λ', 'π', '∞', '∼', '…', '⋯', 'α', 'β', 'γ', 'θ', 'ω', 'φ', 'μ', 'σ', 'Δ',
  '→', '≈', '≤', '≥', '≠', '±', '×',
  '∂', '∇', 'Ω', '∠', '°', '⊥', '∥', '∝',
  '=', '+', '-',
]);

function getHandGlyphWidth(ch, fontSize) {
  if (ch === 'λ') return fontSize * 0.56;
  if (ch === 'π') return fontSize * 0.62;
  if (ch === '∞' || ch === '∝') return fontSize * 0.80;
  if (ch === '∼' || ch === '≈') return fontSize * 0.66;
  if (ch === '…' || ch === '⋯') return fontSize * 0.78;
  if (ch === '→') return fontSize * 0.84;
  if (ch === 'ω' || ch === 'Δ' || ch === '∇' || ch === 'Ω') return fontSize * 0.68;
  if (ch === '°') return fontSize * 0.36;
  if (ch === '∥') return fontSize * 0.44;
  if (ch === '=' || ch === '+') return fontSize * 0.58;
  if (ch === '-') return fontSize * 0.50;
  if (ch === 'α' || ch === 'β' || ch === 'γ' || ch === 'θ' || ch === 'φ' || ch === 'μ' || ch === 'σ' || ch === '∂') return fontSize * 0.58;
  if (ch === '≤' || ch === '≥' || ch === '≠' || ch === '±' || ch === '×' || ch === '∠' || ch === '⊥') return fontSize * 0.62;
  return fontSize * 0.6;
}

function drawHandGlyph(ctx, ch, x, baselineY, fontSize, rng, jitter, inkAlpha) {
  const w = getHandGlyphWidth(ch, fontSize);
  const lw = Math.max(2.2, fontSize * 0.043);
  const a = Math.max(0.76, Math.min(0.95, inkAlpha * rng.gauss(1.0, 0.03)));
  const j = (s) => rng.gauss(0, s * jitter);

  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
  ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (ch === 'λ') {
    // Natural student handwritten lambda: curved main diagonal + lower-left leg
    const x0 = x + w * 0.22 + j(1.2);
    const y0 = baselineY - fontSize * 0.72 + j(1.2);
    const x1 = x + w * 0.84 + j(1.4);
    const y1 = baselineY - fontSize * 0.02 + j(1.2);
    ctx.beginPath();
    ctx.moveTo(x0 - w * 0.1, y0 + fontSize * 0.04);
    ctx.quadraticCurveTo(x0 + w * 0.14, y0 - fontSize * 0.06, x0 + w * 0.24, y0 + fontSize * 0.14);
    ctx.quadraticCurveTo(x + w * 0.56, baselineY - fontSize * 0.34, x1, y1);
    ctx.stroke();

    const mx = x + w * 0.48 + j(1.0);
    const my = baselineY - fontSize * 0.38 + j(1.0);
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.quadraticCurveTo(x + w * 0.32 + j(1.2), baselineY - fontSize * 0.16, x + w * 0.12 + j(1.2), baselineY + fontSize * 0.01 + j(1.0));
    ctx.stroke();
  } else if (ch === 'π') {
    // Handwritten pi: slightly waved top bar + two slightly slanted legs
    const topY = baselineY - fontSize * 0.52 + j(1.0);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.06, topY + fontSize * 0.05 + j(1));
    ctx.quadraticCurveTo(x + w * 0.5, topY - fontSize * 0.06 + j(1), x + w * 0.94, topY + j(1));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.34, topY + fontSize * 0.02);
    ctx.quadraticCurveTo(x + w * 0.30 + j(1), baselineY - fontSize * 0.22, x + w * 0.20 + j(1.2), baselineY + j(1));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.68, topY + fontSize * 0.01);
    ctx.quadraticCurveTo(x + w * 0.64 + j(1), baselineY - fontSize * 0.16, x + w * 0.72 + j(1.2), baselineY - fontSize * 0.01);
    ctx.lineTo(x + w * 0.86 + j(1), baselineY - fontSize * 0.05);
    ctx.stroke();
  } else if (ch === '∞') {
    // Handwritten figure-eight infinity loop
    const cy = baselineY - fontSize * 0.28 + j(1.2);
    const rx = w * 0.22;
    const ry = fontSize * 0.17;
    const lx = x + w * 0.27;
    const rxC = x + w * 0.72;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.50, cy);
    ctx.bezierCurveTo(lx + rx * 0.4, cy - ry * 1.4, lx - rx * 1.1, cy - ry * 1.2, lx - rx * 1.0, cy + j(1));
    ctx.bezierCurveTo(lx - rx * 1.0, cy + ry * 1.3, lx + rx * 0.5, cy + ry * 1.3, x + w * 0.50, cy);
    ctx.bezierCurveTo(rxC - rx * 0.4, cy - ry * 1.3, rxC + rx * 1.1, cy - ry * 1.25, rxC + rx * 1.05, cy + j(1));
    ctx.bezierCurveTo(rxC + rx * 1.0, cy + ry * 1.25, rxC - rx * 0.5, cy + ry * 1.35, x + w * 0.50 + j(1.5), cy + j(1.2));
    ctx.stroke();
  } else if (ch === '∼') {
    const cy = baselineY - fontSize * 0.28 + j(1.0);
    const amp = fontSize * 0.09;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.10, cy + amp * 0.5);
    ctx.bezierCurveTo(x + w * 0.30, cy - amp * 1.6, x + w * 0.44, cy - amp * 1.2, x + w * 0.52, cy);
    ctx.bezierCurveTo(x + w * 0.62, cy + amp * 1.4, x + w * 0.76, cy + amp * 1.3, x + w * 0.90, cy - amp * 0.5);
    ctx.stroke();
  } else if (ch === '…' || ch === '⋯') {
    const cy = ch === '⋯' ? baselineY - fontSize * 0.28 : baselineY - fontSize * 0.07;
    const r = Math.max(2.0, fontSize * 0.036);
    for (let k = 0; k < 3; k++) {
      const dx = x + w * (0.20 + k * 0.30) + j(1.2);
      const dy = cy + j(1.3);
      ctx.beginPath();
      ctx.arc(dx, dy, r * rng.uniform(0.85, 1.18), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ch === 'α') {
    const cy = baselineY - fontSize * 0.25;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.86 + j(1), cy - fontSize * 0.22);
    ctx.bezierCurveTo(x + w * 0.52, cy + fontSize * 0.34, x + w * 0.08, cy + fontSize * 0.28, x + w * 0.12, cy - fontSize * 0.02);
    ctx.bezierCurveTo(x + w * 0.14, cy - fontSize * 0.30, x + w * 0.56, cy - fontSize * 0.28, x + w * 0.74, cy + fontSize * 0.16);
    ctx.quadraticCurveTo(x + w * 0.82, cy + fontSize * 0.28, x + w * 0.94, cy + fontSize * 0.20);
    ctx.stroke();
  } else if (ch === 'β') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.16 + j(1), baselineY + fontSize * 0.18);
    ctx.quadraticCurveTo(x + w * 0.26, baselineY - fontSize * 0.32, x + w * 0.36, baselineY - fontSize * 0.66);
    ctx.bezierCurveTo(x + w * 0.44, baselineY - fontSize * 0.76, x + w * 0.82, baselineY - fontSize * 0.70, x + w * 0.74, baselineY - fontSize * 0.46);
    ctx.bezierCurveTo(x + w * 0.68, baselineY - fontSize * 0.34, x + w * 0.44, baselineY - fontSize * 0.34, x + w * 0.42, baselineY - fontSize * 0.34);
    ctx.bezierCurveTo(x + w * 0.84, baselineY - fontSize * 0.32, x + w * 0.88, baselineY + fontSize * 0.04, x + w * 0.32, baselineY + fontSize * 0.01);
    ctx.stroke();
  } else if (ch === 'γ') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.12, baselineY - fontSize * 0.44 + j(1));
    ctx.quadraticCurveTo(x + w * 0.34, baselineY - fontSize * 0.48, x + w * 0.48, baselineY - fontSize * 0.06);
    ctx.quadraticCurveTo(x + w * 0.54, baselineY + fontSize * 0.20, x + w * 0.42, baselineY + fontSize * 0.22);
    ctx.quadraticCurveTo(x + w * 0.32, baselineY + fontSize * 0.18, x + w * 0.54, baselineY - fontSize * 0.10);
    ctx.quadraticCurveTo(x + w * 0.74, baselineY - fontSize * 0.34, x + w * 0.88, baselineY - fontSize * 0.50);
    ctx.stroke();
  } else if (ch === 'θ') {
    const cx = x + w * 0.5, cy = baselineY - fontSize * 0.34;
    ctx.beginPath();
    ctx.ellipse(cx + j(1), cy + j(1), w * 0.34, fontSize * 0.34, 0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.18, cy + j(1.2));
    ctx.quadraticCurveTo(cx, cy - fontSize * 0.03, x + w * 0.82, cy - fontSize * 0.02 + j(1.2));
    ctx.stroke();
  } else if (ch === 'ω') {
    const topY = baselineY - fontSize * 0.46;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.16, topY + j(1));
    ctx.bezierCurveTo(x + w * 0.04, baselineY + fontSize * 0.06, x + w * 0.38, baselineY + fontSize * 0.06, x + w * 0.48, baselineY - fontSize * 0.24);
    ctx.bezierCurveTo(x + w * 0.48, baselineY + fontSize * 0.06, x + w * 0.86, baselineY + fontSize * 0.06, x + w * 0.84, topY + j(1));
    ctx.stroke();
  } else if (ch === 'φ') {
    const cx = x + w * 0.5, cy = baselineY - fontSize * 0.26;
    ctx.beginPath();
    ctx.ellipse(cx + j(1), cy + j(1), w * 0.34, fontSize * 0.22, -0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.14, baselineY - fontSize * 0.62);
    ctx.quadraticCurveTo(cx, cy, cx - w * 0.14, baselineY + fontSize * 0.18);
    ctx.stroke();
  } else if (ch === 'μ') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.24, baselineY - fontSize * 0.46);
    ctx.quadraticCurveTo(x + w * 0.20, baselineY - fontSize * 0.1, x + w * 0.12, baselineY + fontSize * 0.22);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.24, baselineY - fontSize * 0.20);
    ctx.quadraticCurveTo(x + w * 0.42, baselineY + fontSize * 0.08, x + w * 0.72, baselineY - fontSize * 0.44);
    ctx.quadraticCurveTo(x + w * 0.68, baselineY - fontSize * 0.04, x + w * 0.86, baselineY - fontSize * 0.02);
    ctx.stroke();
  } else if (ch === 'σ') {
    const cy = baselineY - fontSize * 0.24;
    ctx.beginPath();
    ctx.arc(x + w * 0.42, cy, w * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.42, cy - w * 0.28);
    ctx.quadraticCurveTo(x + w * 0.72, cy - w * 0.32, x + w * 0.92, cy - w * 0.24);
    ctx.stroke();
  } else if (ch === 'Δ') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.50 + j(1.2), baselineY - fontSize * 0.68 + j(1));
    ctx.lineTo(x + w * 0.10 + j(1.2), baselineY - fontSize * 0.02 + j(1));
    ctx.lineTo(x + w * 0.90 + j(1.2), baselineY - fontSize * 0.02 + j(1));
    ctx.closePath();
    ctx.stroke();
  } else if (ch === '→') {
    const cy = baselineY - fontSize * 0.28 + j(1);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.08, cy + j(1));
    ctx.quadraticCurveTo(x + w * 0.5, cy - fontSize * 0.02 + j(1), x + w * 0.90, cy + j(1));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.68, cy - fontSize * 0.14);
    ctx.lineTo(x + w * 0.90, cy);
    ctx.lineTo(x + w * 0.68, cy + fontSize * 0.14);
    ctx.stroke();
  } else if (ch === '≈') {
    for (const dy of [-fontSize * 0.36, -fontSize * 0.20]) {
      const cy = baselineY + dy + j(0.8);
      const amp = fontSize * 0.055;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.10, cy + amp);
      ctx.bezierCurveTo(x + w * 0.32, cy - amp * 1.6, x + w * 0.44, cy - amp, x + w * 0.52, cy);
      ctx.bezierCurveTo(x + w * 0.64, cy + amp * 1.4, x + w * 0.76, cy + amp, x + w * 0.90, cy - amp);
      ctx.stroke();
    }
  } else if (ch === '≤' || ch === '≥') {
    const cy = baselineY - fontSize * 0.34;
    ctx.beginPath();
    if (ch === '≤') {
      ctx.moveTo(x + w * 0.82, cy - fontSize * 0.18);
      ctx.lineTo(x + w * 0.18, cy);
      ctx.lineTo(x + w * 0.82, cy + fontSize * 0.16);
    } else {
      ctx.moveTo(x + w * 0.18, cy - fontSize * 0.18);
      ctx.lineTo(x + w * 0.82, cy);
      ctx.lineTo(x + w * 0.18, cy + fontSize * 0.16);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.18, baselineY - fontSize * 0.06 + j(1));
    ctx.lineTo(x + w * 0.82, baselineY - fontSize * 0.08 + j(1));
    ctx.stroke();
  } else if (ch === '≠') {
    const y1 = baselineY - fontSize * 0.36, y2 = baselineY - fontSize * 0.18;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.12, y1 + j(1)); ctx.lineTo(x + w * 0.88, y1 - fontSize * 0.02 + j(1));
    ctx.moveTo(x + w * 0.12, y2 + j(1)); ctx.lineTo(x + w * 0.88, y2 - fontSize * 0.02 + j(1));
    ctx.moveTo(x + w * 0.70, baselineY - fontSize * 0.52); ctx.lineTo(x + w * 0.30, baselineY - fontSize * 0.02);
    ctx.stroke();
  } else if (ch === '±') {
    const cy = baselineY - fontSize * 0.34;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.18, cy); ctx.lineTo(x + w * 0.82, cy - fontSize * 0.01);
    ctx.moveTo(x + w * 0.50, cy - fontSize * 0.20); ctx.lineTo(x + w * 0.49, cy + fontSize * 0.18);
    ctx.moveTo(x + w * 0.18, baselineY - fontSize * 0.06); ctx.lineTo(x + w * 0.82, baselineY - fontSize * 0.07);
    ctx.stroke();
  } else if (ch === '×') {
    const cy = baselineY - fontSize * 0.28;
    const r = fontSize * 0.18;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5 - r, cy - r); ctx.lineTo(x + w * 0.5 + r, cy + r);
    ctx.moveTo(x + w * 0.5 + r, cy - r); ctx.lineTo(x + w * 0.5 - r, cy + r);
    ctx.stroke();
  } else if (ch === '∂') {
    // Handwritten partial derivative
    const cx = x + w * 0.48;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.24, baselineY - fontSize * 0.56 + j(1));
    ctx.bezierCurveTo(x + w * 0.46, baselineY - fontSize * 0.72, x + w * 0.86, baselineY - fontSize * 0.58, x + w * 0.80, baselineY - fontSize * 0.22);
    ctx.bezierCurveTo(x + w * 0.74, baselineY + fontSize * 0.06, x + w * 0.16, baselineY + fontSize * 0.06, x + w * 0.16, baselineY - fontSize * 0.18);
    ctx.bezierCurveTo(x + w * 0.16, baselineY - fontSize * 0.38, x + w * 0.64, baselineY - fontSize * 0.38, x + w * 0.78, baselineY - fontSize * 0.22);
    ctx.stroke();
  } else if (ch === '∇') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.10 + j(1), baselineY - fontSize * 0.64 + j(1));
    ctx.lineTo(x + w * 0.90 + j(1), baselineY - fontSize * 0.65 + j(1));
    ctx.lineTo(x + w * 0.50 + j(1), baselineY - fontSize * 0.02 + j(1));
    ctx.closePath();
    ctx.stroke();
  } else if (ch === 'Ω') {
    // Handwritten Ohm horseshoe
    const cy = baselineY - fontSize * 0.34;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.10, baselineY - fontSize * 0.02 + j(1));
    ctx.lineTo(x + w * 0.34, baselineY - fontSize * 0.03 + j(1));
    ctx.bezierCurveTo(x + w * 0.06, cy + fontSize * 0.06, x + w * 0.12, baselineY - fontSize * 0.66, x + w * 0.50, baselineY - fontSize * 0.66);
    ctx.bezierCurveTo(x + w * 0.88, baselineY - fontSize * 0.66, x + w * 0.94, cy + fontSize * 0.06, x + w * 0.66, baselineY - fontSize * 0.03 + j(1));
    ctx.lineTo(x + w * 0.90, baselineY - fontSize * 0.02 + j(1));
    ctx.stroke();
  } else if (ch === '∠') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.80, baselineY - fontSize * 0.56 + j(1));
    ctx.lineTo(x + w * 0.14, baselineY - fontSize * 0.04 + j(1));
    ctx.lineTo(x + w * 0.88, baselineY - fontSize * 0.04 + j(1));
    ctx.stroke();
  } else if (ch === '°') {
    ctx.beginPath();
    ctx.arc(x + w * 0.5, baselineY - fontSize * 0.56 + j(0.8), fontSize * 0.085, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ch === '⊥') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.50 + j(1), baselineY - fontSize * 0.62);
    ctx.lineTo(x + w * 0.49 + j(1), baselineY - fontSize * 0.04);
    ctx.moveTo(x + w * 0.12, baselineY - fontSize * 0.04 + j(1));
    ctx.lineTo(x + w * 0.88, baselineY - fontSize * 0.05 + j(1));
    ctx.stroke();
  } else if (ch === '∥') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.34, baselineY - fontSize * 0.64); ctx.lineTo(x + w * 0.24, baselineY + fontSize * 0.02);
    ctx.moveTo(x + w * 0.72, baselineY - fontSize * 0.64); ctx.lineTo(x + w * 0.62, baselineY + fontSize * 0.02);
    ctx.stroke();
  } else if (ch === '∝') {
    const cy = baselineY - fontSize * 0.28;
    const ry = fontSize * 0.17;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.88, cy - ry * 0.9);
    ctx.bezierCurveTo(x + w * 0.44, cy + ry * 1.4, x + w * 0.06, cy + ry * 1.3, x + w * 0.10, cy);
    ctx.bezierCurveTo(x + w * 0.10, cy - ry * 1.3, x + w * 0.44, cy - ry * 1.3, x + w * 0.88, cy + ry * 0.9);
    ctx.stroke();
  } else if (ch === '=') {
    // Casual handwritten equals: two slightly uneven, gently tilted strokes
    const y1 = baselineY - fontSize * 0.36 + j(1.6);
    const y2 = baselineY - fontSize * 0.19 + j(1.6);
    const tilt = rng.uniform(0.5, 2.2) * jitter;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.10 + j(1.2), y1 + tilt * 0.5);
    ctx.quadraticCurveTo(x + w * 0.50, y1 + j(1.2), x + w * 0.88 + j(1.5), y1 - tilt * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.14 + j(1.4), y2 + tilt * 0.5);
    ctx.quadraticCurveTo(x + w * 0.52, y2 + j(1.2), x + w * 0.92 + j(1.5), y2 - tilt * 0.5);
    ctx.stroke();
  } else if (ch === '+') {
    const cy = baselineY - fontSize * 0.28 + j(1.8);
    const cx = x + w * 0.50 + j(1.4);
    const rx = w * 0.38;
    const ry = fontSize * 0.20;
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy + rng.uniform(0, 1.8) * jitter);
    ctx.quadraticCurveTo(cx, cy + j(1.2), cx + rx, cy - rng.uniform(0, 1.8) * jitter);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + rng.uniform(-1.5, 2.5) * jitter, cy - ry);
    ctx.quadraticCurveTo(cx + j(1), cy, cx - rng.uniform(-1.5, 2.5) * jitter, cy + ry);
    ctx.stroke();
  } else if (ch === '-') {
    const cy = baselineY - fontSize * 0.28 + j(1.8);
    const tilt = rng.uniform(0.4, 2.0) * jitter;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.12 + j(1), cy + tilt * 0.5);
    ctx.quadraticCurveTo(x + w * 0.50, cy + j(1.3), x + w * 0.88 + j(1.2), cy - tilt * 0.5);
    ctx.stroke();
  }

  ctx.restore();
  return w;
}

function drawHandBigOp(ctx, sym, x, baselineY, fontSize, rng, jitter, inkAlpha) {
  const bigSize = fontSize * 1.42;
  const lw = Math.max(3.2, fontSize * 0.056);
  const a = Math.max(0.86, Math.min(1.0, inkAlpha * rng.gauss(1.0, 0.025)));
  const j = (s) => rng.gauss(0, s * jitter);

  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const topY = baselineY - bigSize * 0.56;
  const botY = baselineY + bigSize * 0.26;
  const midY = (topY + botY) / 2;

  if (sym === '∑') {
    const w = bigSize * 0.64;
    const xL = x + fontSize * 0.06;
    const xR = xL + w;
    // Top bar (with slight hand-drawn serif hook), diagonal inward, diagonal outward, bottom bar
    ctx.beginPath();
    ctx.moveTo(xR + j(1.5), topY + bigSize * 0.08 + j(1.2));
    ctx.lineTo(xR - w * 0.06 + j(1.2), topY + j(1.2));
    ctx.quadraticCurveTo(xL + w * 0.45, topY + j(1.5), xL + j(1.2), topY + j(1.2));
    ctx.lineTo(xL + w * 0.54 + j(1.6), midY + j(1.5));
    ctx.lineTo(xL + j(1.4), botY + j(1.2));
    ctx.quadraticCurveTo(xL + w * 0.52, botY + j(1.5), xR - w * 0.04 + j(1.4), botY + j(1.2));
    ctx.lineTo(xR + w * 0.03 + j(1.4), botY - bigSize * 0.09 + j(1.2));
    ctx.stroke();
    ctx.restore();
    return w + fontSize * 0.14;
  }

  if (sym === '∏') {
    const w = bigSize * 0.68;
    const xL = x + fontSize * 0.06;
    const xR = xL + w;
    // Slightly overhanging top bar + two slightly slanted vertical legs
    ctx.beginPath();
    ctx.moveTo(xL - w * 0.06 + j(1.2), topY + j(1.4));
    ctx.quadraticCurveTo(xL + w * 0.5, topY - fontSize * 0.03 + j(1.4), xR + w * 0.06 + j(1.2), topY + j(1.4));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(xL + w * 0.20 + j(1.2), topY + fontSize * 0.02);
    ctx.quadraticCurveTo(xL + w * 0.18 + j(1.5), midY, xL + w * 0.16 + j(1.4), botY + j(1.2));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(xL + w * 0.80 + j(1.2), topY + fontSize * 0.02);
    ctx.quadraticCurveTo(xL + w * 0.78 + j(1.5), midY, xL + w * 0.76 + j(1.4), botY + j(1.2));
    ctx.stroke();
    ctx.restore();
    return w + fontSize * 0.14;
  }

  if (sym === '∫' || sym === '∮' || sym === '∬') {
    const drawSingleInt = (cx, w) => {
      ctx.beginPath();
      ctx.moveTo(cx + w * 0.34 + j(1.2), topY + bigSize * 0.05 + j(1));
      ctx.quadraticCurveTo(cx + w * 0.14, topY - bigSize * 0.07, cx + w * 0.06, topY + bigSize * 0.12);
      ctx.bezierCurveTo(cx - w * 0.02, midY - bigSize * 0.1, cx + w * 0.02, midY + bigSize * 0.1, cx - w * 0.08, botY - bigSize * 0.12);
      ctx.quadraticCurveTo(cx - w * 0.16, botY + bigSize * 0.07, cx - w * 0.34 + j(1.2), botY - bigSize * 0.05 + j(1));
      ctx.stroke();
    };
    const w = bigSize * 0.42;
    if (sym === '∬') {
      drawSingleInt(x + fontSize * 0.06 + w * 0.42, w);
      drawSingleInt(x + fontSize * 0.06 + w * 1.10, w);
      ctx.restore();
      return w * 1.65 + fontSize * 0.14;
    }
    const cx = x + fontSize * 0.06 + w * 0.5;
    drawSingleInt(cx, w);
    if (sym === '∮') {
      ctx.beginPath();
      ctx.ellipse(cx + j(1), midY + j(1), bigSize * 0.14, bigSize * 0.12, -0.15, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return w + fontSize * 0.14;
  }

  ctx.restore();
  return null;
}

// Tokenizer
function tokenizeLatex(input) {
  const tokens = [];
  let i = 0;
  const s = input.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '\\') {
      i++;
      if (i < s.length && /[a-zA-Z]/.test(s[i])) {
        let cmd = '';
        while (i < s.length && /[a-zA-Z]/.test(s[i])) {
          cmd += s[i++];
        }
        tokens.push({ type: 'cmd', value: cmd });
      } else if (i < s.length) {
        tokens.push({ type: 'cmd', value: s[i++] });
      }
    } else if (ch === '{' || ch === '}' || ch === '^' || ch === '_' || ch === '[' || ch === ']') {
      tokens.push({ type: ch, value: ch });
      i++;
    } else {
      tokens.push({ type: 'char', value: ch });
      i++;
    }
  }
  return tokens;
}

// Recursive Descent Parser
export function parseLatex(input) {
  const tokens = tokenizeLatex(input);
  let pos = 0;

  function peek() {
    return tokens[pos] || null;
  }
  function next() {
    return tokens[pos++] || null;
  }

  function parseGroupOrAtom() {
    const tok = peek();
    if (!tok) return { type: 'row', items: [] };
    if (tok.type === '{') {
      next();
      const items = [];
      while (peek() && peek().type !== '}') {
        items.push(parseTerm());
      }
      if (peek() && peek().type === '}') next();
      return { type: 'row', items };
    }
    return parseAtom();
  }

  function parseAtom() {
    const tok = next();
    if (!tok) return { type: 'text', value: '' };

    if (tok.type === 'cmd') {
      const cmd = tok.value;
      if (IGNORE_CMDS.has(cmd)) {
        return { type: 'text', value: '' };
      }
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac' || cmd === 'cfrac') {
        const num = parseGroupOrAtom();
        const den = parseGroupOrAtom();
        return { type: 'frac', num, den };
      }
      if (cmd === 'binom' || cmd === 'dbinom' || cmd === 'tbinom') {
        const top = parseGroupOrAtom();
        const bot = parseGroupOrAtom();
        return { type: 'delim', open: '(', close: ')', body: { type: 'frac', num: top, den: bot } };
      }
      if (cmd === 'sqrt') {
        let root = null;
        if (peek() && peek().type === '[') {
          next();
          const rItems = [];
          while (peek() && peek().type !== ']') rItems.push(parseTerm());
          if (peek() && peek().type === ']') next();
          root = { type: 'row', items: rItems };
        }
        const body = parseGroupOrAtom();
        return { type: 'sqrt', root, body };
      }
      if (cmd === 'begin') {
        const envNode = parseGroupOrAtom();
        const envName = (envNode.items ? envNode.items.map((x) => x.value || '').join('') : envNode.value || '').trim();
        const matRows = [];
        let curRow = [];
        let curCell = [];
        while (peek()) {
          const t = peek();
          if (t.type === 'cmd' && t.value === 'end') {
            next();
            parseGroupOrAtom(); // consume {envName}
            break;
          }
          if (t.type === 'char' && t.value === '&') {
            next();
            curRow.push({ type: 'row', items: curCell });
            curCell = [];
            continue;
          }
          if (t.type === 'cmd' && t.value === '\\') {
            next();
            curRow.push({ type: 'row', items: curCell });
            matRows.push(curRow);
            curRow = [];
            curCell = [];
            continue;
          }
          curCell.push(parseTerm());
        }
        if (curCell.length > 0 || curRow.length > 0) {
          curRow.push({ type: 'row', items: curCell });
          matRows.push(curRow);
        }
        return { type: 'matrix', kind: envName, rows: matRows };
      }
      if (cmd === 'underline' || cmd === 'overline' || cmd === 'bar') {
        const body = parseGroupOrAtom();
        return { type: cmd === 'bar' ? 'overline' : cmd, body };
      }
      if (cmd === 'vec' || cmd === 'overrightarrow') {
        return { type: 'accent', accent: 'vec', body: parseGroupOrAtom() };
      }
      if (cmd === 'hat' || cmd === 'widehat') {
        return { type: 'accent', accent: 'hat', body: parseGroupOrAtom() };
      }
      if (cmd === 'tilde' || cmd === 'widetilde') {
        return { type: 'accent', accent: 'tilde', body: parseGroupOrAtom() };
      }
      if (cmd === 'dot' || cmd === 'ddot') {
        return { type: 'accent', accent: cmd, body: parseGroupOrAtom() };
      }
      if (cmd === 'boxed') {
        return { type: 'boxed', body: parseGroupOrAtom() };
      }
      if (cmd === 'lim' || cmd === 'max' || cmd === 'min' || cmd === 'sup' || cmd === 'inf') {
        return { type: 'limop', value: cmd };
      }
      if (cmd === 'text' || cmd === 'mathrm' || cmd === 'mathbf' || cmd === 'mathit' || cmd === 'boldsymbol' || cmd === 'bm' || cmd === 'mathbb' || cmd === 'mathcal' || cmd === 'operatorname' || cmd === 'ce' || cmd === 'textbf' || cmd === 'textit') {
        return parseGroupOrAtom();
      }
      if (cmd === 'color' || cmd === 'textcolor') {
        parseGroupOrAtom(); // skip color name
        return cmd === 'textcolor' ? parseGroupOrAtom() : { type: 'text', value: '' };
      }
      if (cmd === 'left') {
        const openTok = next();
        const open = openTok ? (openTok.type === 'cmd' ? (SYMBOLS[openTok.value] || openTok.value) : openTok.value) : '(';
        const items = [];
        while (peek() && !(peek().type === 'cmd' && peek().value === 'right')) {
          items.push(parseTerm());
        }
        let close = ')';
        if (peek() && peek().type === 'cmd' && peek().value === 'right') {
          next();
          const closeTok = next();
          close = closeTok ? (closeTok.type === 'cmd' ? (SYMBOLS[closeTok.value] || closeTok.value) : closeTok.value) : ')';
        }
        return { type: 'delim', open: open === '.' ? '' : open, close: close === '.' ? '' : close, body: { type: 'row', items } };
      }
      if (BIG_OPS.has(cmd)) {
        return { type: 'bigop', value: SYMBOLS[cmd] || cmd };
      }
      if (cmd in SYMBOLS) {
        return { type: 'text', value: SYMBOLS[cmd] };
      }
      return { type: 'text', value: cmd };
    }

    if (tok.type === '{') {
      const items = [];
      while (peek() && peek().type !== '}') items.push(parseTerm());
      if (peek() && peek().type === '}') next();
      return { type: 'row', items };
    }

    return { type: 'text', value: tok.value };
  }

  function parseTerm() {
    let base = parseAtom();
    let sup = null;
    let sub = null;
    while (peek() && (peek().type === '^' || peek().type === '_')) {
      const op = next().type;
      const arg = parseGroupOrAtom();
      if (op === '^') sup = arg;
      else sub = arg;
    }
    if (sup || sub) {
      return { type: 'script', base, sup, sub };
    }
    return base;
  }

  const items = [];
  while (peek()) {
    items.push(parseTerm());
  }
  return { type: 'row', items };
}

/**
 * Measure AST node layout box: { width, ascent, descent }
 */
export function measureMathNode(ctx, node, fontSize, fontFamily) {
  if (!node) return { width: 0, ascent: 0, descent: 0 };

  switch (node.type) {
    case 'text': {
      const val = node.value;
      const isOp = /^[=+\-<>≈≠≤≥±×÷→⇒∼]$/.test(val);
      const pad = isOp ? fontSize * 0.16 : 0;
      let w = 0;
      for (const ch of val) {
        if (HAND_GLYPHS.has(ch)) {
          w += getHandGlyphWidth(ch, fontSize);
        } else {
          const mf = getMeasureFontForChar(ch, fontFamily);
          const sc = MATH_FONT_SCALE[mf] || 1.0;
          ctx.font = `${(fontSize * sc).toFixed(1)}px "${mf}", "${fontFamily}", serif`;
          w += ctx.measureText(ch).width;
        }
      }
      return { width: w + pad * 2, ascent: fontSize * 0.72, descent: fontSize * 0.22 };
    }

    case 'bigop': {
      const bigSize = fontSize * 1.42;
      let w;
      if (node.value === '∑') w = bigSize * 0.64 + fontSize * 0.14;
      else if (node.value === '∏') w = bigSize * 0.68 + fontSize * 0.14;
      else if (node.value === '∫' || node.value === '∮') w = bigSize * 0.42 + fontSize * 0.14;
      else if (node.value === '∬') w = bigSize * 0.42 * 1.65 + fontSize * 0.14;
      else {
        ctx.font = `${bigSize.toFixed(1)}px "${fontFamily}", serif`;
        w = ctx.measureText(node.value).width + fontSize * 0.12;
      }
      return { width: w, ascent: bigSize * 0.60, descent: bigSize * 0.30 };
    }

    case 'limop': {
      const mf = getMeasureFontForChar('l', fontFamily);
      const sc = MATH_FONT_SCALE[mf] || 1.0;
      ctx.font = `${(fontSize * sc).toFixed(1)}px "${mf}", "${fontFamily}", serif`;
      return { width: ctx.measureText(node.value).width + fontSize * 0.1, ascent: fontSize * 0.68, descent: fontSize * 0.18 };
    }

    case 'row': {
      let width = 0;
      let ascent = fontSize * 0.62;
      let descent = fontSize * 0.18;
      for (const item of node.items) {
        const m = measureMathNode(ctx, item, fontSize, fontFamily);
        width += m.width + fontSize * 0.025;
        if (m.ascent > ascent) ascent = m.ascent;
        if (m.descent > descent) descent = m.descent;
      }
      return { width, ascent, descent };
    }

    case 'script': {
      const b = measureMathNode(ctx, node.base, fontSize, fontFamily);
      const isStackedBigOp = node.base && ((node.base.type === 'bigop' && (node.base.value === '∑' || node.base.value === '∏')) || node.base.type === 'limop');
      if (isStackedBigOp) {
        const limSize = fontSize * 0.54;
        const supM = node.sup ? measureMathNode(ctx, node.sup, limSize, fontFamily) : null;
        const subM = node.sub ? measureMathNode(ctx, node.sub, limSize, fontFamily) : null;
        const w = Math.max(b.width, supM ? supM.width : 0, subM ? subM.width : 0) + fontSize * 0.12;
        const gap = fontSize * 0.08;
        return {
          width: w,
          ascent: b.ascent + (supM ? gap + supM.ascent + supM.descent : 0),
          descent: b.descent + (subM ? gap + subM.ascent + subM.descent : 0),
        };
      }
      const sSize = fontSize * 0.62;
      const supM = node.sup ? measureMathNode(ctx, node.sup, sSize, fontFamily) : null;
      const subM = node.sub ? measureMathNode(ctx, node.sub, sSize, fontFamily) : null;
      const extraW = Math.max(supM ? supM.width : 0, subM ? subM.width : 0);
      const supLift = b.ascent * 0.52;
      const subDrop = b.descent * 0.65 + sSize * 0.35;
      return {
        width: b.width + extraW + fontSize * 0.04,
        ascent: Math.max(b.ascent, supM ? supLift + supM.ascent : 0),
        descent: Math.max(b.descent, subM ? subDrop + subM.descent : 0),
      };
    }

    case 'frac': {
      const fSize = fontSize * 0.74;
      const numM = measureMathNode(ctx, node.num, fSize, fontFamily);
      const denM = measureMathNode(ctx, node.den, fSize, fontFamily);
      const barPad = fontSize * 0.16;
      const w = Math.max(numM.width, denM.width) + barPad * 2;
      const axis = fontSize * 0.3;
      const gap = fontSize * 0.12;
      return {
        width: w + fontSize * 0.12,
        ascent: axis + gap + numM.descent + numM.ascent,
        descent: Math.max(fontSize * 0.2, -axis + gap + denM.ascent + denM.descent),
      };
    }

    case 'sqrt': {
      const bodyM = measureMathNode(ctx, node.body, fontSize * 0.94, fontFamily);
      const hookW = fontSize * 0.48;
      const padTop = fontSize * 0.18;
      return {
        width: hookW + bodyM.width + fontSize * 0.12,
        ascent: bodyM.ascent + padTop,
        descent: bodyM.descent + fontSize * 0.05,
      };
    }

    case 'delim': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      const dw = (node.open ? fontSize * 0.36 : 0) + (node.close ? fontSize * 0.36 : 0);
      return {
        width: bodyM.width + dw + fontSize * 0.08,
        ascent: bodyM.ascent + fontSize * 0.06,
        descent: bodyM.descent + fontSize * 0.06,
      };
    }

    case 'underline':
    case 'overline': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      return {
        width: bodyM.width,
        ascent: bodyM.ascent + (node.type === 'overline' ? fontSize * 0.14 : 0),
        descent: bodyM.descent + (node.type === 'underline' ? fontSize * 0.22 : 0),
      };
    }

    case 'accent': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      return {
        width: Math.max(bodyM.width, fontSize * 0.42),
        ascent: bodyM.ascent + fontSize * 0.28,
        descent: bodyM.descent,
      };
    }

    case 'boxed': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      const pad = fontSize * 0.18;
      return {
        width: bodyM.width + pad * 2,
        ascent: bodyM.ascent + pad,
        descent: bodyM.descent + pad,
      };
    }

    case 'matrix': {
      const isCases = node.kind === 'cases';
      const cellSize = fontSize * (node.rows.length >= 3 ? 0.78 : 0.86);
      const colGap = isCases ? fontSize * 0.45 : fontSize * 0.36;
      const rowGap = fontSize * 0.18;
      const numCols = Math.max(1, ...node.rows.map((r) => r.length));
      const colW = new Array(numCols).fill(0);
      const rowH = [];
      for (const row of node.rows) {
        let maxA = cellSize * 0.65;
        let maxD = cellSize * 0.22;
        row.forEach((cell, cIdx) => {
          const m = measureMathNode(ctx, cell, cellSize, fontFamily);
          if (m.width > colW[cIdx]) colW[cIdx] = m.width;
          if (m.ascent > maxA) maxA = m.ascent;
          if (m.descent > maxD) maxD = m.descent;
        });
        rowH.push({ ascent: maxA, descent: maxD, h: maxA + maxD });
      }
      const innerW = colW.reduce((a, b) => a + b, 0) + colGap * (numCols - 1);
      const totalH = rowH.reduce((a, r) => a + r.h, 0) + rowGap * Math.max(0, rowH.length - 1);
      const delimW = isCases ? fontSize * 0.46 : (node.kind === 'matrix' ? fontSize * 0.16 : fontSize * 0.76);
      const axis = fontSize * 0.28;
      return {
        width: innerW + delimW,
        ascent: totalH / 2 + axis,
        descent: Math.max(fontSize * 0.2, totalH / 2 - axis),
      };
    }

    default:
      return { width: 0, ascent: fontSize * 0.7, descent: fontSize * 0.2 };
  }
}

/**
 * Draw hand-drawn slightly wobbly line segment
 */
function drawHandLine(ctx, x1, y1, x2, y2, width, rng, alpha) {
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1 + rng.uniform(-1.5, 1.5));
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 + rng.uniform(-2.2, 2.2);
  ctx.quadraticCurveTo(mx, my, x2, y2 + rng.uniform(-1.5, 1.5));
  ctx.stroke();
  ctx.restore();
}

/**
 * Render AST node onto mask canvas at (x, baselineY) with organic handwriting variation
 */
export function drawMathNode(ctx, node, x, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha) {
  if (!node) return 0;

  switch (node.type) {
    case 'text': {
      const val = node.value;
      const isOp = /^[=+\-<>≈≠≤≥±×÷→⇒∼]$/.test(val);
      const pad = isOp ? fontSize * 0.16 : 0;
      let curX = x + pad;

      for (const ch of val) {
        if (HAND_GLYPHS.has(ch)) {
          curX += drawHandGlyph(ctx, ch, curX, baselineY, fontSize, rng, jitter, inkAlpha);
          continue;
        }
        // Plotter-style multi-font selection:
        // Digits use the clean, consistent DIGIT_HAND_POOL (Kalam/Handlee) so numbers look natural & readable;
        // Variable letters sample the casual MATH_HAND_POOL for organic handwriting variety!
        let activeFont = fontFamily;
        let optical = 1.0;
        const isDigit = /^[0-9]$/.test(ch);
        const isLatin = isMathLatinChar(ch);
        if (isDigit && DIGIT_HAND_POOL.length > 0) {
          activeFont = DIGIT_HAND_POOL[rng.random() < 0.78 ? 0 : Math.floor(rng.random() * DIGIT_HAND_POOL.length)];
          optical = (MATH_FONT_SCALE[activeFont] || 0.95) * 0.95;
        } else if (isLatin && MATH_HAND_POOL.length > 0) {
          activeFont = MATH_HAND_POOL[Math.floor(rng.random() * MATH_HAND_POOL.length)];
          optical = MATH_FONT_SCALE[activeFont] || 1.0;
        }

        const isVarLetter = /^[a-zA-Z]$/.test(ch);
        const fsize = isDigit
          ? fontSize * optical * Math.max(0.94, Math.min(1.06, rng.gauss(1.0, 0.028 * jitter)))
          : fontSize * optical * Math.max(0.88, Math.min(1.13, rng.gauss(1.0, 0.052 * jitter)));
        ctx.save();
        ctx.font = `${fsize.toFixed(1)}px "${activeFont}", "${fontFamily}", serif`;
        ctx.textBaseline = 'alphabetic';
        const w = ctx.measureText(ch).width;

        const angle = isDigit
          ? rng.gauss(0.2, 1.6 * jitter) * (Math.PI / 180)
          : rng.gauss(0.4, 3.1 * jitter) * (Math.PI / 180);
        // Digits stay clean & naturally upright-ish; variables slant loosely like real handwriting
        const shear = isDigit
          ? rng.gauss(-0.04, 0.018 * jitter)
          : isVarLetter
          ? rng.gauss(-0.14, 0.045 * jitter)
          : rng.gauss(-0.05, 0.036 * jitter);
        const dy = isDigit ? rng.gauss(0, 1.8 * jitter) : rng.gauss(0, 3.4 * jitter);
        const a = Math.max(0.76, Math.min(0.96, inkAlpha * rng.gauss(1.0, 0.042)));

        ctx.translate(curX + w / 2, baselineY + dy - fsize * 0.3);
        ctx.rotate(angle);
        ctx.transform(1, 0, shear, 1, 0, 0);
        ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
        ctx.fillText(ch, -w / 2, fsize * 0.3);
        // Light 0.5mm gel-pen stroke weight matching CJK handwriting
        ctx.lineWidth = Math.max(0.5, fsize * 0.009);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(a * 0.26).toFixed(3)})`;
        ctx.strokeText(ch, -w / 2, fsize * 0.3);
        ctx.restore();
        curX += w + rng.uniform(-0.025, 0.04) * fontSize * jitter;
      }
      return (curX - x) + pad;
    }

    case 'bigop': {
      const drawnW = drawHandBigOp(ctx, node.value, x, baselineY, fontSize, rng, jitter, inkAlpha);
      if (drawnW !== null) return drawnW;

      const bigSize = fontSize * 1.42;
      ctx.save();
      ctx.font = `${bigSize.toFixed(1)}px "${fontFamily}", serif`;
      ctx.textBaseline = 'alphabetic';
      const w = ctx.measureText(node.value).width;
      ctx.translate(x + w / 2 + fontSize * 0.06, baselineY - fontSize * 0.25);
      ctx.rotate(rng.gauss(0, 1.5 * jitter) * (Math.PI / 180));
      ctx.fillStyle = `rgba(255, 255, 255, ${inkAlpha.toFixed(3)})`;
      ctx.fillText(node.value, -w / 2, bigSize * 0.26);
      ctx.restore();
      return w + fontSize * 0.12;
    }

    case 'limop': {
      return drawMathNode(ctx, { type: 'text', value: node.value }, x + fontSize * 0.05, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha) + fontSize * 0.05;
    }

    case 'row': {
      let curX = x;
      for (const item of node.items) {
        const adv = drawMathNode(ctx, item, curX, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha);
        curX += adv + fontSize * 0.025;
      }
      return curX - x;
    }

    case 'script': {
      const bM = measureMathNode(ctx, node.base, fontSize, fontFamily);
      const isStackedBigOp = node.base && ((node.base.type === 'bigop' && (node.base.value === '∑' || node.base.value === '∏')) || node.base.type === 'limop');
      if (isStackedBigOp) {
        const limSize = fontSize * 0.54;
        const supM = node.sup ? measureMathNode(ctx, node.sup, limSize, fontFamily) : null;
        const subM = node.sub ? measureMathNode(ctx, node.sub, limSize, fontFamily) : null;
        const boxW = Math.max(bM.width, supM ? supM.width : 0, subM ? subM.width : 0) + fontSize * 0.12;
        const gap = fontSize * 0.07;
        const baseX = x + (boxW - bM.width) / 2;
        drawMathNode(ctx, node.base, baseX, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha);
        if (node.sup && supM) {
          const supX = x + (boxW - supM.width) / 2 + rng.gauss(0, 1.5 * jitter);
          const supY = baselineY - bM.ascent - gap - supM.descent * 0.6;
          drawMathNode(ctx, node.sup, supX, supY, limSize, fontFamily, rng, jitter, inkAlpha);
        }
        if (node.sub && subM) {
          const subX = x + (boxW - subM.width) / 2 + rng.gauss(0, 1.5 * jitter);
          const subY = baselineY + bM.descent + gap + subM.ascent * 0.85;
          drawMathNode(ctx, node.sub, subX, subY, limSize, fontFamily, rng, jitter, inkAlpha);
        }
        return boxW;
      }

      drawMathNode(ctx, node.base, x, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha);
      const sSize = fontSize * 0.62;
      const sx = x + bM.width + fontSize * 0.02;
      let maxW = 0;
      if (node.sup) {
        const wSup = drawMathNode(ctx, node.sup, sx, baselineY - bM.ascent * 0.56, sSize, fontFamily, rng, jitter, inkAlpha);
        if (wSup > maxW) maxW = wSup;
      }
      if (node.sub) {
        const wSub = drawMathNode(ctx, node.sub, sx, baselineY + bM.descent * 0.55 + sSize * 0.36, sSize, fontFamily, rng, jitter, inkAlpha);
        if (wSub > maxW) maxW = wSub;
      }
      return bM.width + maxW + fontSize * 0.04;
    }

    case 'frac': {
      const fSize = fontSize * 0.74;
      const numM = measureMathNode(ctx, node.num, fSize, fontFamily);
      const denM = measureMathNode(ctx, node.den, fSize, fontFamily);
      const barPad = fontSize * 0.16;
      const boxW = Math.max(numM.width, denM.width) + barPad * 2;
      const axisY = baselineY - fontSize * 0.3;
      const gap = fontSize * 0.11;

      const numX = x + fontSize * 0.06 + (boxW - numM.width) / 2 + rng.gauss(0, fontSize * 0.06 * jitter);
      const numBaseY = axisY - gap - numM.descent + rng.gauss(0, 2.0 * jitter);
      drawMathNode(ctx, node.num, numX, numBaseY, fSize, fontFamily, rng, jitter, inkAlpha);

      const denX = x + fontSize * 0.06 + (boxW - denM.width) / 2 + rng.gauss(0, fontSize * 0.06 * jitter);
      const denBaseY = axisY + gap + denM.ascent + rng.gauss(0, 2.0 * jitter);
      drawMathNode(ctx, node.den, denX, denBaseY, fSize, fontFamily, rng, jitter, inkAlpha);

      // Casual handwritten fraction bar: natural right-upward slant + slightly loose right overhang
      const slant = rng.uniform(1.5, 4.2) * jitter;
      drawHandLine(
        ctx,
        x + fontSize * 0.03,
        axisY + slant * 0.5,
        x + fontSize * 0.11 + boxW,
        axisY - slant * 0.5,
        Math.max(2.6, fontSize * 0.042),
        rng,
        inkAlpha * 0.94
      );
      return boxW + fontSize * 0.12;
    }

    case 'sqrt': {
      const bSize = fontSize * 0.94;
      const bodyM = measureMathNode(ctx, node.body, bSize, fontFamily);
      const hookW = fontSize * 0.48;
      const topY = baselineY - bodyM.ascent - fontSize * 0.12;
      const botY = baselineY + bodyM.descent * 0.5;
      const lw = Math.max(3.2, fontSize * 0.048);

      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${inkAlpha.toFixed(3)})`;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x + hookW * 0.08, baselineY - fontSize * 0.28);
      ctx.lineTo(x + hookW * 0.32, baselineY - fontSize * 0.34);
      ctx.lineTo(x + hookW * 0.56, botY);
      ctx.lineTo(x + hookW * 0.92, topY);
      ctx.lineTo(x + hookW + bodyM.width + fontSize * 0.08, topY + rng.uniform(-2, 2));
      ctx.stroke();
      ctx.restore();

      if (node.root) {
        drawMathNode(ctx, node.root, x, baselineY - fontSize * 0.46, fontSize * 0.48, fontFamily, rng, jitter, inkAlpha);
      }
      drawMathNode(ctx, node.body, x + hookW + fontSize * 0.02, baselineY, bSize, fontFamily, rng, jitter, inkAlpha);
      return hookW + bodyM.width + fontSize * 0.12;
    }

    case 'delim': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      const topY = baselineY - bodyM.ascent - fontSize * 0.05;
      const botY = baselineY + bodyM.descent + fontSize * 0.05;
      const midY = (topY + botY) / 2;
      const dw = fontSize * 0.34;
      let curX = x + fontSize * 0.04;

      const drawHandBracket = (ch, bx) => {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${inkAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(2.8, fontSize * 0.048);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const j = (s) => rng.gauss(0, s * jitter);
        ctx.beginPath();
        if (ch === '(') {
          ctx.moveTo(bx + dw * 0.80 + j(1.2), topY + j(1.2));
          ctx.quadraticCurveTo(bx + dw * 0.08 + j(1.5), midY, bx + dw * 0.78 + j(1.2), botY + j(1.2));
        } else if (ch === ')') {
          ctx.moveTo(bx + dw * 0.20 + j(1.2), topY + j(1.2));
          ctx.quadraticCurveTo(bx + dw * 0.92 + j(1.5), midY, bx + dw * 0.22 + j(1.2), botY + j(1.2));
        } else if (ch === '[') {
          ctx.moveTo(bx + dw * 0.82, topY + j(1));
          ctx.lineTo(bx + dw * 0.28 + j(1), topY + j(1));
          ctx.lineTo(bx + dw * 0.26 + j(1), botY + j(1));
          ctx.lineTo(bx + dw * 0.82, botY + j(1));
        } else if (ch === ']') {
          ctx.moveTo(bx + dw * 0.18, topY + j(1));
          ctx.lineTo(bx + dw * 0.72 + j(1), topY + j(1));
          ctx.lineTo(bx + dw * 0.74 + j(1), botY + j(1));
          ctx.lineTo(bx + dw * 0.18, botY + j(1));
        } else if (ch === '|') {
          ctx.moveTo(bx + dw * 0.50 + j(1), topY + j(1));
          ctx.quadraticCurveTo(bx + dw * 0.48 + j(1.2), midY, bx + dw * 0.50 + j(1), botY + j(1));
        } else {
          ctx.font = `${fontSize.toFixed(1)}px "${fontFamily}", serif`;
          ctx.textBaseline = 'middle';
          ctx.fillStyle = `rgba(255, 255, 255, ${inkAlpha.toFixed(3)})`;
          ctx.fillText(ch, bx, midY);
        }
        ctx.stroke();
        ctx.restore();
      };

      if (node.open) {
        drawHandBracket(node.open, curX);
        curX += dw;
      }
      const bw = drawMathNode(ctx, node.body, curX, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha);
      curX += bw;
      if (node.close) {
        drawHandBracket(node.close, curX);
        curX += dw;
      }
      return curX - x + fontSize * 0.04;
    }

    case 'underline': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      const w = drawMathNode(ctx, node.body, x, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha);
      drawHandLine(
        ctx,
        x - 4,
        baselineY + bodyM.descent + fontSize * 0.1,
        x + w + 4,
        baselineY + bodyM.descent + fontSize * 0.12,
        Math.max(3.5, fontSize * 0.05),
        rng,
        inkAlpha * 0.92
      );
      return w;
    }

    case 'overline': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      const w = drawMathNode(ctx, node.body, x, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha);
      drawHandLine(
        ctx,
        x,
        baselineY - bodyM.ascent - fontSize * 0.06,
        x + w,
        baselineY - bodyM.ascent - fontSize * 0.06,
        Math.max(3.2, fontSize * 0.045),
        rng,
        inkAlpha * 0.92
      );
      return w;
    }

    case 'accent': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      const w = Math.max(bodyM.width, fontSize * 0.42);
      drawMathNode(ctx, node.body, x + (w - bodyM.width) / 2, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha);
      const topY = baselineY - bodyM.ascent - fontSize * 0.12;
      const lw = Math.max(2.6, fontSize * 0.044);
      const j = (s) => rng.gauss(0, s * jitter);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(inkAlpha * 0.94).toFixed(3)})`;
      ctx.fillStyle = `rgba(255, 255, 255, ${(inkAlpha * 0.94).toFixed(3)})`;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (node.accent === 'vec') {
        const x1 = x + w * 0.06;
        const x2 = x + w * 0.96;
        ctx.beginPath();
        ctx.moveTo(x1, topY + j(1));
        ctx.quadraticCurveTo((x1 + x2) / 2, topY - fontSize * 0.02 + j(1), x2, topY - fontSize * 0.01 + j(1));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x2 - fontSize * 0.15, topY - fontSize * 0.09);
        ctx.lineTo(x2, topY - fontSize * 0.01);
        ctx.lineTo(x2 - fontSize * 0.14, topY + fontSize * 0.07);
        ctx.stroke();
      } else if (node.accent === 'hat') {
        ctx.beginPath();
        ctx.moveTo(x + w * 0.14, topY + fontSize * 0.04 + j(1));
        ctx.lineTo(x + w * 0.50 + j(1), topY - fontSize * 0.12 + j(1));
        ctx.lineTo(x + w * 0.86, topY + fontSize * 0.04 + j(1));
        ctx.stroke();
      } else if (node.accent === 'tilde') {
        const amp = fontSize * 0.06;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.10, topY + amp * 0.4);
        ctx.bezierCurveTo(x + w * 0.34, topY - amp * 1.6, x + w * 0.66, topY + amp * 1.6, x + w * 0.90, topY - amp * 0.4);
        ctx.stroke();
      } else if (node.accent === 'dot' || node.accent === 'ddot') {
        const r = Math.max(2.2, fontSize * 0.042);
        if (node.accent === 'dot') {
          ctx.beginPath();
          ctx.arc(x + w * 0.52 + j(1), topY - fontSize * 0.02 + j(1), r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(x + w * 0.34 + j(1), topY - fontSize * 0.02 + j(1), r, 0, Math.PI * 2);
          ctx.arc(x + w * 0.68 + j(1), topY - fontSize * 0.02 + j(1), r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      return w;
    }

    case 'boxed': {
      const bodyM = measureMathNode(ctx, node.body, fontSize, fontFamily);
      const pad = fontSize * 0.18;
      drawMathNode(ctx, node.body, x + pad, baselineY, fontSize, fontFamily, rng, jitter, inkAlpha);
      const x1 = x + pad * 0.25;
      const x2 = x + bodyM.width + pad * 1.75;
      const y1 = baselineY - bodyM.ascent - pad * 0.7;
      const y2 = baselineY + bodyM.descent + pad * 0.7;
      const lw = Math.max(2.8, fontSize * 0.042);
      drawHandLine(ctx, x1, y1, x2, y1, lw, rng, inkAlpha * 0.90);
      drawHandLine(ctx, x2, y1, x2, y2, lw, rng, inkAlpha * 0.90);
      drawHandLine(ctx, x2, y2, x1, y2, lw, rng, inkAlpha * 0.90);
      drawHandLine(ctx, x1, y2, x1, y1, lw, rng, inkAlpha * 0.90);
      return bodyM.width + pad * 2;
    }

    case 'matrix': {
      const isCases = node.kind === 'cases';
      const cellSize = fontSize * (node.rows.length >= 3 ? 0.78 : 0.86);
      const colGap = isCases ? fontSize * 0.45 : fontSize * 0.36;
      const rowGap = fontSize * 0.18;
      const numCols = Math.max(1, ...node.rows.map((r) => r.length));
      const colW = new Array(numCols).fill(0);
      const cellBox = [];
      const rowMeta = [];

      for (const row of node.rows) {
        let maxA = cellSize * 0.65;
        let maxD = cellSize * 0.22;
        const boxes = row.map((cell, cIdx) => {
          const m = measureMathNode(ctx, cell, cellSize, fontFamily);
          if (m.width > colW[cIdx]) colW[cIdx] = m.width;
          if (m.ascent > maxA) maxA = m.ascent;
          if (m.descent > maxD) maxD = m.descent;
          return m;
        });
        cellBox.push(boxes);
        rowMeta.push({ ascent: maxA, descent: maxD, h: maxA + maxD });
      }

      const innerW = colW.reduce((a, b) => a + b, 0) + colGap * (numCols - 1);
      const totalH = rowMeta.reduce((a, r) => a + r.h, 0) + rowGap * Math.max(0, rowMeta.length - 1);
      const axisY = baselineY - fontSize * 0.28;
      const topY = axisY - totalH / 2;
      const botY = axisY + totalH / 2;

      const leftDelimW = isCases ? fontSize * 0.42 : (node.kind === 'matrix' ? fontSize * 0.08 : fontSize * 0.38);
      const rightDelimW = isCases ? fontSize * 0.04 : (node.kind === 'matrix' ? fontSize * 0.08 : fontSize * 0.38);
      const lw = Math.max(2.8, fontSize * 0.048);
      const j = (s) => rng.gauss(0, s * jitter);

      // Draw hand-drawn matrix brackets / determinant bars / piecewise left brace
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(inkAlpha * 0.95).toFixed(3)})`;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const lx = x + fontSize * 0.04;
      const rx = x + leftDelimW + innerW + fontSize * 0.04;

      if (isCases || node.kind === 'Bmatrix') {
        // Hand-drawn left curly brace {
        const bx = lx + leftDelimW * 0.68;
        const tipX = lx + leftDelimW * 0.14;
        ctx.beginPath();
        ctx.moveTo(bx + j(1.2), topY + j(1.2));
        ctx.bezierCurveTo(bx - leftDelimW * 0.45, topY + totalH * 0.04, bx - leftDelimW * 0.15, axisY - totalH * 0.08, tipX + j(1.2), axisY + j(1.2));
        ctx.bezierCurveTo(bx - leftDelimW * 0.15, axisY + totalH * 0.08, bx - leftDelimW * 0.45, botY - totalH * 0.04, bx + j(1.2), botY + j(1.2));
        ctx.stroke();
        if (node.kind === 'Bmatrix') {
          const rbx = rx + rightDelimW * 0.22;
          const rtipX = rx + rightDelimW * 0.78;
          ctx.beginPath();
          ctx.moveTo(rbx + j(1.2), topY + j(1.2));
          ctx.bezierCurveTo(rbx + rightDelimW * 0.45, topY + totalH * 0.04, rbx + rightDelimW * 0.15, axisY - totalH * 0.08, rtipX + j(1.2), axisY + j(1.2));
          ctx.bezierCurveTo(rbx + rightDelimW * 0.15, axisY + totalH * 0.08, rbx + rightDelimW * 0.45, botY - totalH * 0.04, rbx + j(1.2), botY + j(1.2));
          ctx.stroke();
        }
      } else if (node.kind === 'pmatrix') {
        ctx.beginPath();
        ctx.moveTo(lx + leftDelimW * 0.78 + j(1.2), topY + j(1));
        ctx.quadraticCurveTo(lx + leftDelimW * 0.08 + j(1.5), axisY, lx + leftDelimW * 0.78 + j(1.2), botY + j(1));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rx + rightDelimW * 0.22 + j(1.2), topY + j(1));
        ctx.quadraticCurveTo(rx + rightDelimW * 0.92 + j(1.5), axisY, rx + rightDelimW * 0.22 + j(1.2), botY + j(1));
        ctx.stroke();
      } else if (node.kind === 'bmatrix') {
        ctx.beginPath();
        ctx.moveTo(lx + leftDelimW * 0.80, topY + j(1));
        ctx.lineTo(lx + leftDelimW * 0.28 + j(1), topY + j(1));
        ctx.lineTo(lx + leftDelimW * 0.26 + j(1), botY + j(1));
        ctx.lineTo(lx + leftDelimW * 0.80, botY + j(1));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rx + rightDelimW * 0.20, topY + j(1));
        ctx.lineTo(rx + rightDelimW * 0.72 + j(1), topY + j(1));
        ctx.lineTo(rx + rightDelimW * 0.74 + j(1), botY + j(1));
        ctx.lineTo(rx + rightDelimW * 0.20, botY + j(1));
        ctx.stroke();
      } else if (node.kind === 'vmatrix') {
        ctx.beginPath();
        ctx.moveTo(lx + leftDelimW * 0.52 + j(1), topY + j(1));
        ctx.quadraticCurveTo(lx + leftDelimW * 0.50 + j(1.4), axisY, lx + leftDelimW * 0.52 + j(1), botY + j(1));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rx + rightDelimW * 0.48 + j(1), topY + j(1));
        ctx.quadraticCurveTo(rx + rightDelimW * 0.50 + j(1.4), axisY, rx + rightDelimW * 0.48 + j(1), botY + j(1));
        ctx.stroke();
      }
      ctx.restore();

      // Draw every row & column cell
      let curY = topY;
      node.rows.forEach((row, rIdx) => {
        const rm = rowMeta[rIdx];
        const cellBaseY = curY + rm.ascent;
        let curX = x + leftDelimW;
        row.forEach((cell, cIdx) => {
          const m = cellBox[rIdx][cIdx];
          const baseCellX = isCases ? curX : curX + (colW[cIdx] - m.width) / 2;
          const cellX = baseCellX + rng.gauss(0, fontSize * 0.05 * jitter);
          drawMathNode(ctx, cell, cellX, cellBaseY + rng.gauss(0, fontSize * 0.045 * jitter), cellSize, fontFamily, rng, jitter, inkAlpha);
          curX += colW[cIdx] + colGap;
        });
        curY += rm.h + rowGap;
      });

      return innerW + leftDelimW + rightDelimW;
    }

    default:
      return 0;
  }
}
