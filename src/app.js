import {
  CANVAS_W,
  CANVAS_H,
  layoutDocument,
  renderHandwrittenPage,
  extractDiagramInkCanvas,
  solveHomography,
  mapPoint,
  setMathHandFonts,
} from './engine.js?v=20261210a';
import { exportCanvasesToPdf } from './pdfExport.js';
import {
  GRID_COLS,
  GRID_ROWS,
  SAMPLE_48_CHARS,
  downloadSamplingSheet,
  extractGlyphsFromPhoto,
  savePersonalGlyphs,
  loadPersonalGlyphs,
  clearPersonalGlyphs,
} from './personalFont.js';

const DRAFT_STORAGE_KEY = 'realink_draft_v1';

const STYLE_PRESETS = {
  daily: { organicWarp: 0.0, jitter: 1.0, mistakeRate: 1.4, inkDensity: 86, blur: 0.24, dryInk: 10, inkRgb: [48, 50, 56] },
  neat:  { organicWarp: 0.0, jitter: 0.5, mistakeRate: 0.0, inkDensity: 90, blur: 0.18, dryInk: 4,  inkRgb: [38, 52, 82] },
  rush:  { organicWarp: 0.6, jitter: 1.5, mistakeRate: 2.6, inkDensity: 82, blur: 0.30, dryInk: 18, inkRgb: [58, 58, 62] },
  scan:  { organicWarp: 0.0, jitter: 0.7, mistakeRate: 0.4, inkDensity: 95, blur: 0.10, dryInk: 3,  inkRgb: [32, 34, 38] },
};

// Built-in open-source handwriting fonts (lazy-loaded on click for instant page open!)
const BUILTIN_FONTS = [
  { id: 'LongCang', cat: 'cn', name: '龙藏体 (Long Cang)', tag: '自然硬笔 · 简体全覆盖', file: './public/fonts/LongCang-Regular.ttf', sample: '走好我们这一代人的长征路 2026', loaded: false },
  { id: 'JasonHandwriting1', cat: 'cn', name: '清松手写 1 号 (自然中性笔)', tag: '大学生日常 · 强推', file: './public/fonts/JasonHandwriting1-Regular.woff2', sample: '概率论与数理统计作业，字迹极其自然', loaded: false },
  { id: 'ChenYuluoyan', cat: 'calli', name: '辰宇落雁体 2.0 (硬笔行楷)', tag: '清秀连笔 · 龙藏兜底', file: './public/fonts/ChenYuluoyan-2.0-Thin.ttf', sample: '从唯物辩证法的视角来看，事物的发展从来不是直线', loaded: false },
  { id: 'JasonHandwriting2', cat: 'cn', name: '清松手写 2 号 (工整笔记)', tag: '学霸工整 · 强推', file: './public/fonts/JasonHandwriting2-Regular.woff2', sample: '清风徐来，水波不兴，日常作业笔记', loaded: false },
  { id: 'JasonHandwriting3', cat: 'cn', name: '清松手写 3 号 (随性快写)', tag: '日常圆珠笔 · 推荐', file: './public/fonts/JasonHandwriting3-Regular.woff2', sample: '自动控制原理与电路分析实验报告', loaded: false },
  { id: 'JasonHandwriting4', cat: 'cn', name: '清松手写 4 号 (秀气圆润)', tag: '清秀手写 · 推荐', file: './public/fonts/JasonHandwriting4-Regular.woff2', sample: '少年易老学难成，一寸光阴不可轻', loaded: false },
  { id: 'JasonHandwriting5', cat: 'cn', name: '清松手写 5 号 (轻快行楷)', tag: '流畅硬笔 · 推荐', file: './public/fonts/JasonHandwriting5-Regular.woff2', sample: '千里之行始于足下，厚积薄发', loaded: false },
  { id: 'NaikaiFont', cat: 'cn', name: '内海手写体 (Naikai)', tag: '清秀极速 · 2MB', file: './public/fonts/NaikaiFont-Regular-Lite.woff2', sample: '结构清秀自然，手机端秒速加载', loaded: false },
  { id: 'BoleHandwriting', cat: 'cn', name: '伯乐手写体 (Bole)', tag: '中性笔手写 · 强推', file: './public/fonts/Bole-Handwriting.ttf', sample: '少年易老学难成，一寸光阴不可轻', loaded: false },
  { id: 'KleeOne', cat: 'cn', name: '克莱硬笔 (Klee One)', tag: '学霸硬笔手写', file: './public/fonts/KleeOne-Regular.ttf', sample: '自动控制原理与电路分析作业 123', loaded: false },
  { id: 'LXGWWenKai', cat: 'cn', name: '霞鹜文楷 (LXGW WenKai)', tag: '清秀工整', file: './public/fonts/LXGWWenKai-Regular.ttf', sample: '清风徐来，水波不兴，字迹清秀', loaded: false },
  { id: 'ZhiMangXing', cat: 'calli', name: '芝麻行书 (Zhi Mang Xing)', tag: '潇洒行书', file: './public/fonts/ZhiMangXing-Regular.ttf', sample: '落霞与孤鹜齐飞，秋水共长天一色', loaded: false },
  { id: 'MaShanZheng', cat: 'calli', name: '马善政楷书 (Ma Shan Zheng)', tag: '大气笔锋', file: './public/fonts/MaShanZheng-Regular.ttf', sample: '千里之行，始于足下，厚积薄发', loaded: false },
  { id: 'LiuJianMaoCao', cat: 'calli', name: '流江毛草 (Liu Jian Mao Cao)', tag: '狂放草书', file: './public/fonts/LiuJianMaoCao-Regular.ttf', sample: '飞流直下三千尺，疑是银河落九天', loaded: false },
  { id: 'Caveat', cat: 'en', name: 'Caveat', tag: '公式/英文 · 强推', file: './public/fonts/Caveat-Regular.ttf', sample: 'P(X=k) = λ^k e^(-λ) / k!  123', loaded: false },
  { id: 'Kalam', cat: 'en', name: 'Kalam', tag: '公式/英文 · 圆珠笔', file: './public/fonts/Kalam-Regular.ttf', sample: 'f(x) = ∫ sin(x) dx + C  2026', loaded: false },
  { id: 'Handlee', cat: 'en', name: 'Handlee', tag: '公式/英文 · 中性笔', file: './public/fonts/Handlee-Regular.ttf', sample: 'x₁, x₂, ..., x₆  k = 0, 1, 2', loaded: false },
  { id: 'PatrickHand', cat: 'en', name: 'Patrick Hand', tag: '公式/英文 · 工整笔记', file: './public/fonts/PatrickHand-Regular.ttf', sample: 'Clean student math & notes 123', loaded: false },
  { id: 'ArchitectsDaughter', cat: 'en', name: 'Architects Daughter', tag: '公式/英文 · 理工硬笔', file: './public/fonts/ArchitectsDaughter-Regular.ttf', sample: 'E = mc²  V = IR  f = 1/(2πRC)', loaded: false },
  { id: 'NothingYouCouldDo', cat: 'en', name: 'Nothing You Could Do', tag: '公式/英文 · 自然斜体', file: './public/fonts/NothingYouCouldDo-Regular.ttf', sample: 'lim (x→0) sin(x)/x = 1', loaded: false },
  { id: 'BadScript', cat: 'en', name: 'Bad Script', tag: '公式/英文 · 手写斜体', file: './public/fonts/BadScript-Regular.ttf', sample: 'Natural slanted math handwriting', loaded: false },
  { id: 'ReenieBeanie', cat: 'en', name: 'Reenie Beanie', tag: '公式/英文 · 轻快草写', file: './public/fonts/ReenieBeanie-Regular.ttf', sample: 'Quick ballpoint draft notes 012', loaded: false },
  { id: 'MarckScript', cat: 'en', name: 'Marck Script', tag: '公式/英文 · 流畅手写', file: './public/fonts/MarckScript-Regular.ttf', sample: 'Smooth pen formula strokes', loaded: false },
  { id: 'Schoolbell', cat: 'en', name: 'Schoolbell', tag: '公式/英文 · 课堂手写', file: './public/fonts/Schoolbell-Regular.ttf', sample: 'Classroom notebook 123456', loaded: false },
  { id: 'GloriaHallelujah', cat: 'en', name: 'Gloria Hallelujah', tag: '公式/英文 · 随性手写', file: './public/fonts/GloriaHallelujah-Regular.ttf', sample: 'Casual pen lettering ABC 789', loaded: false },
  { id: 'IndieFlower', cat: 'en', name: 'Indie Flower', tag: 'English · Casual', file: './public/fonts/IndieFlower-Regular.ttf', sample: 'Dear friend, writing you a real letter', loaded: false },
  { id: 'HomemadeApple', cat: 'en', name: 'Homemade Apple', tag: 'English · Cursive', file: './public/fonts/HomemadeApple-Regular.ttf', sample: 'Yours sincerely, RealInk Studio', loaded: false },
];

// Clean natural digits (Kalam + Handlee) + casual handwritten math letters (Caveat + NothingYouCouldDo + BadScript)
const MATH_HAND_PRELOAD_IDS = ['Kalam', 'Handlee', 'Caveat', 'NothingYouCouldDo', 'BadScript'];

const BUILTIN_TEMPLATES = [
  {
    id: 'generic-letter',
    name: '通用实拍信纸',
    src: './public/templates/generic-letter.jpg',
    rows: 20,
    arch: 0,
    baselineShift: -2,
    fontSize: 80,
    corners: [
      [149, 211],
      [629, 142],
      [719, 827],
      [130, 832],
    ],
    pageNumAnchor: [634, 852],
  },
  {
    id: 'desk-notebook',
    name: '暖光木桌本子',
    src: './public/templates/desk-notebook.jpg',
    rows: 22,
    arch: 3,
    baselineShift: -6,
    fontSize: 82,
    corners: [
      [164, 224],
      [840, 240],
      [874, 1110],
      [144, 1094],
    ],
    pageNumAnchor: null,
  },
  {
    id: 'green-manuscript',
    name: '绿色横线稿纸',
    src: './public/templates/green-manuscript.jpg',
    rows: 20,
    arch: 2,
    baselineShift: -6,
    fontSize: 84,
    corners: [
      [148, 202],
      [818, 190],
      [834, 1112],
      [132, 1102],
    ],
    pageNumAnchor: null,
  },
];

const SAMPLE_ENG = `工科高数、线代与电路物理综合练习

一、高数极限、定积分与分段函数：
由洛必达法则及分部积分得：
$$\\lim_{x \\to 0} \\frac{\\sin x - x}{x^3} = -\\frac{1}{6}, \\quad \\int_0^{\\pi} x\\sin x\\,dx = \\pi$$
已知分段函数在 $x=0$ 处连续，其表达式为：
$$f(x) = \\begin{cases} \\dfrac{\\sin 2x}{x}, & x > 0 \\\\ 2 + a x^2, & x \\le 0 \\end{cases}$$

二、线性代数矩阵与行列式计算：
设矩阵 $A$ 与其行列式满足：
$$A = \\begin{pmatrix} 2 & -1 & 0 \\\\ 1 & 3 & 2 \\\\ 0 & -1 & 1 \\end{pmatrix}, \\quad \\begin{vmatrix} 2 & -1 \\\\ 1 & 3 \\end{vmatrix} = 7$$

三、大学物理与电路分析（麦克斯韦与相量法）：
由安培环路定理与波动方程得 $\\vec{F} = m\\ddot{\\vec{r}}$：
$$\\oint_L \\vec{B}\\cdot d\\vec{l} = \\mu_0 I, \\quad \\frac{\\partial^2 u}{\\partial t^2} = a^2 \\nabla^2 u$$
取 $Z = 10\\angle 30^\\circ\\,\\Omega$，最终解得稳态响应为 $\\boxed{I = 2.2\\angle -30^\\circ\\text{ A}}$。`;

const SAMPLE_CN = `走好我们这一代人的长征路
——纪念红军长征胜利90周年学习心得

这学期马克思主义基本原理课上，老师讲到长征这段历史，配合纪录片里的画面，我才真正把课本上的“两万五千里”从一个干巴巴的数字，变成了一段能让人揪心的往事。今年是红军长征胜利90周年，1936年10月红军三大主力在甘肃会宁会师，到今天正好九十年。时间过去这么久，当年的雪山草地早就被后来人走成了路，但长征留下来的那股劲头，直到今天还在影响着我们。借着这次实践作业，我重新翻了一些史料，也对照自己这大半年的大学生活想了想，下面谈几点比较实在的体会。

长征并不是一开始就被称作伟大壮举的，出发时更多是被迫进行的战略转移。湘江战役之后，队伍从八万多人锐减到三万，后面还要翻雪山、过草地，缺衣少食，前有堵截、后有追兵。我印象最深的是过草地那一段，脚下是看不见底的沼泽，天上是雨雪交加，粮食吃完了就煮皮带、挖野菜，很多战士倒下之后连名字都没有留下来。就是在这样的条件下，红军不但没有散掉，反而一路走到了陕北。这里面最根本的支撑，是对革命前途始终不动摇的信念。`;

const SAMPLE_EN = `Notes on Photorealistic Ink Synthesis
-- RealInk Studio Demo

When we write by hand on real paper, no two characters ever look identical. Every stroke carries tiny variations in pen pressure, slant angle, baseline wave, and occasional cross-outs when our thoughts move faster than our fingers.

Even mathematical formulas like $E = mc^2$ or $\\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}$ render natively in your active handwriting font and merge directly into the photographed paper grain and shadows.`;

const state = {
  fonts: BUILTIN_FONTS.map((f) => ({ ...f })),
  fontFilter: 'all',
  activeFontId: 'LongCang',
  templates: [...BUILTIN_TEMPLATES],
  activeTemplateId: 'generic-letter',
  bgImage: null,
  corners: BUILTIN_TEMPLATES[0].corners.map((p) => [...p]),
  pageNumAnchor: BUILTIN_TEMPLATES[0].pageNumAnchor,
  diagrams: {}, // id -> { name, inkCanvas }
  diagramCounter: 0,
  personalGlyphs: {}, // char -> 128x128 white-ink canvas extracted from user's own photo!
  pages: [[]],
  currentPage: 0,
  showGrid: false,
  comparing: false,
  renderedCanvas: null,
  opts: {
    seed: 2026,
    fontSize: 80,
    numRows: 20,
    baselineShift: -2,
    arch: 0,
    hasTitle: true,
    indent: true,
    organicWarp: 0.0,
    jitter: 1.0,
    mistakeRate: 1.4,
    inkDensity: 86,
    blur: 0.24,
    dryInk: 10,
    inkRgb: [48, 50, 56],
    pageVariation: true,
    showPageNum: true,
    fontFamily: 'LongCang',
    mixMode: false,
    mixFonts: ['LongCang'],
    usePersonalGlyphs: true,
  },
};

const els = {
  textInput: document.getElementById('textInput'),
  charCount: document.getElementById('charCount'),
  draftStatus: document.getElementById('draftStatus'),
  pageInfo: document.getElementById('pageInfo'),
  fontList: document.getElementById('fontList'),
  fontFilterRow: document.getElementById('fontFilterRow'),
  fontDropZone: document.getElementById('fontDropZone'),
  fileFontInput: document.getElementById('fileFontInput'),
  fileDocInput: document.getElementById('fileDocInput'),
  fileDiagramInput: document.getElementById('fileDiagramInput'),
  fileBgInput: document.getElementById('fileBgInput'),
  templateList: document.getElementById('templateList'),
  previewCanvas: document.getElementById('previewCanvas'),
  overlayCanvas: document.getElementById('overlayCanvas'),
  renderToast: document.getElementById('renderToast'),
  renderStats: document.getElementById('renderStats'),
  pagerLabel: document.getElementById('pagerLabel'),
  btnPrevPage: document.getElementById('btnPrevPage'),
  btnNextPage: document.getElementById('btnNextPage'),
  btnToggleGrid: document.getElementById('btnToggleGrid'),
  btnCompare: document.getElementById('btnCompare'),
  btnRandomSeed: document.getElementById('btnRandomSeed'),
  btnCopyCurrent: document.getElementById('btnCopyCurrent'),
  btnExportCurrent: document.getElementById('btnExportCurrent'),
  btnExportPdf: document.getElementById('btnExportPdf'),
  btnExportAll: document.getElementById('btnExportAll'),
  btnAutoDetect: document.getElementById('btnAutoDetect'),
  btnSampleEng: document.getElementById('btnSampleEng'),
  btnSampleCN: document.getElementById('btnSampleCN'),
  btnSampleEN: document.getElementById('btnSampleEN'),
  btnClearText: document.getElementById('btnClearText'),
  btnMixMode: document.getElementById('btnMixMode'),
  btnPersonalFont: document.getElementById('btnPersonalFont'),
  personalStatus: document.getElementById('personalStatus'),
  personalStatusText: document.getElementById('personalStatusText'),
  ctrlUsePersonal: document.getElementById('ctrlUsePersonal'),
  personalModal: document.getElementById('personalModal'),
  btnClosePersonal: document.getElementById('btnClosePersonal'),
  btnDownloadSheet: document.getElementById('btnDownloadSheet'),
  filePersonalPhoto: document.getElementById('filePersonalPhoto'),
  personalGridCanvas: document.getElementById('personalGridCanvas'),
  personalEmptyTip: document.getElementById('personalEmptyTip'),
  personalExtractInfo: document.getElementById('personalExtractInfo'),
  personalThumbGrid: document.getElementById('personalThumbGrid'),
  btnClearPersonal: document.getElementById('btnClearPersonal'),
  btnApplyPersonal: document.getElementById('btnApplyPersonal'),
};

let renderTimer = null;
let saveDraftTimer = null;
function scheduleRender(delay = 80) {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderNow, delay);
  scheduleSaveDraft();
}

function scheduleSaveDraft() {
  clearTimeout(saveDraftTimer);
  saveDraftTimer = setTimeout(() => {
    try {
      const payload = {
        text: els.textInput.value || '',
        activeFontId: state.activeFontId,
        activeTemplateId: state.activeTemplateId,
        opts: {
          fontSize: state.opts.fontSize,
          numRows: state.opts.numRows,
          baselineShift: state.opts.baselineShift,
          arch: state.opts.arch,
          hasTitle: state.opts.hasTitle,
          indent: state.opts.indent,
          organicWarp: state.opts.organicWarp,
          jitter: state.opts.jitter,
          mistakeRate: state.opts.mistakeRate,
          inkDensity: state.opts.inkDensity,
          blur: state.opts.blur,
          dryInk: state.opts.dryInk,
          inkRgb: state.opts.inkRgb,
          pageVariation: state.opts.pageVariation,
          showPageNum: state.opts.showPageNum,
        },
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
      if (els.draftStatus) els.draftStatus.textContent = '已自动保存';
    } catch {}
  }, 450);
}

function loadSavedDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Lazy-load a font on demand
async function ensureFontLoaded(fontEntry) {
  if (fontEntry.loaded) return true;
  if (!fontEntry.file) return true;
  els.renderToast.textContent = `正在加载字体 ${fontEntry.name}...`;
  els.renderToast.classList.remove('hidden');
  try {
    const resp = await fetch(fontEntry.file);
    if (!resp.ok) return false;
    const buf = await resp.arrayBuffer();
    if (buf.byteLength < 8000) return false;
    const face = new FontFace(fontEntry.id, buf);
    await face.load();
    document.fonts.add(face);
    fontEntry.loaded = true;
    return true;
  } catch {
    return false;
  } finally {
    els.renderToast.textContent = '正在物理渲染...';
    els.renderToast.classList.add('hidden');
  }
}

async function selectFont(fontId) {
  const entry = state.fonts.find((f) => f.id === fontId);
  if (!entry) return;
  const ok = await ensureFontLoaded(entry);
  if (!ok) {
    alert(`字体 ${entry.name} 加载失败`);
    return;
  }

  if (state.opts.mixMode) {
    const idx = state.opts.mixFonts.indexOf(entry.id);
    if (idx >= 0) {
      if (state.opts.mixFonts.length > 1) state.opts.mixFonts.splice(idx, 1);
    } else {
      state.opts.mixFonts.push(entry.id);
    }
    state.activeFontId = state.opts.mixFonts[0];
    state.opts.fontFamily = state.activeFontId;
  } else {
    state.activeFontId = entry.id;
    state.opts.fontFamily = entry.id;
    state.opts.mixFonts = [entry.id];
  }

  renderFontList();
  relayout();
  scheduleRender(20);
}

function renderFontList() {
  els.fontList.innerHTML = '';
  for (const f of state.fonts) {
    const isSelected = state.opts.mixMode ? state.opts.mixFonts.includes(f.id) : f.id === state.activeFontId;
    if (state.fontFilter !== 'all' && !isSelected && f.cat && f.cat !== state.fontFilter) continue;
    const div = document.createElement('div');
    div.className = 'font-item' + (isSelected ? ' active' : '');
    const statusBadge = f.loaded ? (state.opts.mixMode && isSelected ? '✓ 已参与混排' : f.tag) : `${f.tag} · 点击加载`;
    div.innerHTML = `
      <div class="font-item-top">
        <span class="font-name">${f.name}</span>
        <span class="font-tag">${statusBadge}</span>
      </div>
      <div class="font-preview" style="font-family: '${f.id}', serif">${f.sample}</div>
    `;
    div.addEventListener('click', () => selectFont(f.id));
    els.fontList.appendChild(div);
  }
}

async function handleCustomFonts(fileList) {
  for (const file of fileList) {
    try {
      const buf = await file.arrayBuffer();
      const id = 'CustomFont_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
      const face = new FontFace(id, buf);
      await face.load();
      document.fonts.add(face);
      const cleanName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '');
      state.fonts.unshift({
        id,
        name: cleanName,
        tag: '本地导入',
        sample: '自定义手写字体 RealInk 2026',
        loaded: true,
      });
      state.activeFontId = id;
      state.opts.fontFamily = id;
    } catch (err) {
      alert(`字体 ${file.name} 加载失败：${err.message}`);
    }
  }
  renderFontList();
  relayout();
  scheduleRender(20);
}

function renderTemplateList() {
  els.templateList.innerHTML = '';
  for (const tpl of state.templates) {
    const div = document.createElement('div');
    div.className = 'tpl-item' + (tpl.id === state.activeTemplateId ? ' active' : '');
    div.innerHTML = `
      <img class="tpl-thumb" src="${tpl.src}" alt="${tpl.name}" />
      <div class="tpl-name">${tpl.name}</div>
    `;
    div.addEventListener('click', () => selectTemplate(tpl.id));
    els.templateList.appendChild(div);
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function syncGridOverlayState() {
  els.btnToggleGrid.classList.toggle('active', state.showGrid);
  els.overlayCanvas.classList.toggle('grid-active', state.showGrid);
}

function syncInkSwatchFromState() {
  const target = (state.opts.inkRgb || [14, 15, 19]).join(',');
  document.querySelectorAll('#inkSwatches .swatch').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rgb === target);
  });
}

async function selectTemplate(tplId, { skipSave = false } = {}) {
  const tpl = state.templates.find((t) => t.id === tplId);
  if (!tpl) return;
  state.activeTemplateId = tpl.id;
  renderTemplateList();

  const img = await loadImage(tpl.src);
  state.bgImage = img;
  state.corners = tpl.corners.map((p) => [...p]);
  state.pageNumAnchor = tpl.pageNumAnchor ? [...tpl.pageNumAnchor] : null;

  state.opts.numRows = tpl.rows;
  state.opts.arch = tpl.arch;
  state.opts.baselineShift = tpl.baselineShift;
  state.opts.fontSize = tpl.fontSize;
  syncControlsFromState();

  relayout();
  renderNow();
  if (!skipSave) scheduleSaveDraft();
}

async function handleCustomBgUpload(file) {
  const url = URL.createObjectURL(file);
  const img = await loadImage(url);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const id = 'custom-bg-' + Date.now();
  const tpl = {
    id,
    name: file.name.slice(0, 10),
    src: url,
    rows: state.opts.numRows,
    arch: 4,
    baselineShift: -8,
    fontSize: state.opts.fontSize,
    corners: [
      [Math.round(w * 0.14), Math.round(h * 0.16)],
      [Math.round(w * 0.86), Math.round(h * 0.16)],
      [Math.round(w * 0.88), Math.round(h * 0.86)],
      [Math.round(w * 0.12), Math.round(h * 0.86)],
    ],
    pageNumAnchor: null,
  };
  state.templates.unshift(tpl);
  state.showGrid = true;
  syncGridOverlayState();
  await selectTemplate(id);
}

// Upload engineering diagram / circuit / waveform -> extract dark ink & insert [img:figN:5]
async function handleDiagramUpload(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const inkCanvas = extractDiagramInkCanvas(img);
    state.diagramCounter++;
    const id = `fig${state.diagramCounter}`;
    state.diagrams[id] = { name: file.name, inkCanvas };

    const ta = els.textInput;
    const tag = `\n[img:${id}:5]\n`;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + tag + ta.value.slice(end);
    relayout();
    scheduleRender(20);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function parseDocx(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  let offset = 0;
  while (offset + 30 < bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const compMethod = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.slice(offset + 30, offset + 30 + nameLen));
    const dataStart = offset + 30 + nameLen + extraLen;
    const dataEnd = dataStart + compSize;

    if (name === 'word/document.xml') {
      const slice = bytes.slice(dataStart, dataEnd);
      let xmlText = '';
      if (compMethod === 0) {
        xmlText = new TextDecoder().decode(slice);
      } else if (compMethod === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(slice);
        writer.close();
        const outBuf = await new Response(ds.readable).arrayBuffer();
        xmlText = new TextDecoder().decode(outBuf);
      }
      const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
      const ps = Array.from(doc.getElementsByTagName('w:p'));
      return ps
        .map((p) =>
          Array.from(p.getElementsByTagName('w:t'))
            .map((t) => t.textContent || '')
            .join('')
            .trim()
        )
        .filter(Boolean)
        .join('\n\n');
    }
    offset = dataEnd;
    if (compSize === 0) break;
  }
  throw new Error('未能解析该 DOCX 文件');
}

function relayout() {
  const txt = els.textInput.value || '';
  els.charCount.textContent = `${txt.replace(/\s/g, '').length} 字`;
  state.pages = layoutDocument(txt, state.opts, state.diagrams);
  if (state.currentPage >= state.pages.length) {
    state.currentPage = Math.max(0, state.pages.length - 1);
  }
  updatePager();
}

function updatePager() {
  const total = state.pages.length;
  els.pageInfo.textContent = `共 ${total} 页`;
  els.pagerLabel.textContent = `第 ${state.currentPage + 1} / ${total} 页`;
  els.btnPrevPage.disabled = state.currentPage <= 0;
  els.btnNextPage.disabled = state.currentPage >= total - 1;
}

function renderNow() {
  if (!state.bgImage) return;
  const t0 = performance.now();
  els.renderToast.classList.remove('hidden');

  requestAnimationFrame(() => {
    const pCanvas = els.previewCanvas;
    const origW = state.bgImage.naturalWidth;
    const origH = state.bgImage.naturalHeight;
    let outW = origW;
    let outH = origH;

    if (state.comparing) {
      pCanvas.width = origW;
      pCanvas.height = origH;
      const pCtx = pCanvas.getContext('2d');
      pCtx.drawImage(state.bgImage, 0, 0, origW, origH);
    } else {
      const pageLines = state.pages[state.currentPage] || [];
      const out = renderHandwrittenPage({
        bgImage: state.bgImage,
        pageLines,
        pageNum: state.currentPage + 1,
        corners: state.corners,
        opts: state.opts,
        pageNumAnchor: state.pageNumAnchor,
        diagrams: state.diagrams,
        personalGlyphs: state.personalGlyphs,
      });
      state.renderedCanvas = out;
      outW = out.width;
      outH = out.height;
      pCanvas.width = outW;
      pCanvas.height = outH;
      const pCtx = pCanvas.getContext('2d');
      pCtx.drawImage(out, 0, 0);
    }

    drawOverlay();
    const dt = Math.round(performance.now() - t0);
    els.renderStats.textContent = `${outW}×${outH} · ${dt}ms`;
    els.renderToast.classList.add('hidden');
  });
}

function drawOverlay() {
  const oCanvas = els.overlayCanvas;
  const pCanvas = els.previewCanvas;
  oCanvas.width = state.bgImage ? state.bgImage.naturalWidth : pCanvas.width;
  oCanvas.height = state.bgImage ? state.bgImage.naturalHeight : pCanvas.height;
  const ctx = oCanvas.getContext('2d');
  ctx.clearRect(0, 0, oCanvas.width, oCanvas.height);

  if (!state.showGrid || state.comparing) return;

  const c = state.corners;
  const flatQuad = [
    [0, 0],
    [CANVAS_W, 0],
    [CANVAS_W, CANVAS_H],
    [0, CANVAS_H],
  ];
  const Hfwd = solveHomography(c, flatQuad);

  ctx.save();
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.42)';
  ctx.lineWidth = Math.max(1, oCanvas.width / 750);
  const rows = state.opts.numRows;
  for (let r = 1; r < rows; r++) {
    const v = (r / rows) * CANVAS_H;
    const p1 = mapPoint(Hfwd, 0, v);
    const p2 = mapPoint(Hfwd, CANVAS_W, v);
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.stroke();
  }

  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = Math.max(2, oCanvas.width / 420);
  ctx.beginPath();
  ctx.moveTo(c[0][0], c[0][1]);
  ctx.lineTo(c[1][0], c[1][1]);
  ctx.lineTo(c[2][0], c[2][1]);
  ctx.lineTo(c[3][0], c[3][1]);
  ctx.closePath();
  ctx.stroke();

  const labels = ['TL', 'TR', 'BR', 'BL'];
  const rHandle = Math.max(9, oCanvas.width / 75);
  c.forEach(([x, y], idx) => {
    ctx.beginPath();
    ctx.arc(x, y, rHandle, 0, Math.PI * 2);
    ctx.fillStyle = draggingIdx === idx ? '#f59e0b' : '#2563eb';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(rHandle * 0.85)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[idx], x, y);
  });
  ctx.restore();
}

let draggingIdx = -1;
function getPointerPosOnCanvas(e) {
  const rect = els.overlayCanvas.getBoundingClientRect();
  return [
    (e.clientX - rect.left) * (els.overlayCanvas.width / rect.width),
    (e.clientY - rect.top) * (els.overlayCanvas.height / rect.height),
  ];
}

els.overlayCanvas.addEventListener('pointerdown', (e) => {
  if (!state.showGrid) return;
  const [x, y] = getPointerPosOnCanvas(e);
  const hitR = Math.max(24, els.overlayCanvas.width / 32);
  let best = -1;
  let bestDist = hitR;
  state.corners.forEach(([cx, cy], idx) => {
    const d = Math.hypot(x - cx, y - cy);
    if (d < bestDist) {
      bestDist = d;
      best = idx;
    }
  });
  if (best !== -1) {
    draggingIdx = best;
    els.overlayCanvas.setPointerCapture(e.pointerId);
    drawOverlay();
  }
});

els.overlayCanvas.addEventListener('pointermove', (e) => {
  if (draggingIdx === -1) return;
  const [x, y] = getPointerPosOnCanvas(e);
  state.corners[draggingIdx] = [
    Math.max(0, Math.min(els.overlayCanvas.width, x)),
    Math.max(0, Math.min(els.overlayCanvas.height, y)),
  ];
  drawOverlay();
});

els.overlayCanvas.addEventListener('pointerup', () => {
  if (draggingIdx !== -1) {
    draggingIdx = -1;
    drawOverlay();
    scheduleRender(30);
  }
});

function syncControlsFromState() {
  const set = (id, val, lblId, lblTxt) => {
    document.getElementById(id).value = val;
    if (lblId) document.getElementById(lblId).textContent = lblTxt;
  };
  set('ctrlFontSize', state.opts.fontSize, 'valFontSize', state.opts.fontSize);
  set('ctrlRows', state.opts.numRows, 'valRows', state.opts.numRows);
  set('ctrlBaseline', state.opts.baselineShift, 'valBaseline', state.opts.baselineShift);
  set('ctrlArch', state.opts.arch, 'valArch', state.opts.arch);
  set('ctrlWarp', Math.round(state.opts.organicWarp * 10), 'valWarp', `${state.opts.organicWarp.toFixed(1)}x`);
  set('ctrlJitter', Math.round(state.opts.jitter * 10), 'valJitter', `${state.opts.jitter.toFixed(1)}x`);
  set('ctrlMistake', Math.round(state.opts.mistakeRate * 10), 'valMistake', `${state.opts.mistakeRate.toFixed(1)}%`);
  set('ctrlInkDensity', state.opts.inkDensity, 'valInkDensity', `${state.opts.inkDensity}%`);
  set('ctrlBlur', state.opts.blur * 10, 'valBlur', `${state.opts.blur.toFixed(2)}px`);
  set('ctrlDryInk', state.opts.dryInk, 'valDryInk', `${state.opts.dryInk}%`);
  document.getElementById('ctrlHasTitle').checked = state.opts.hasTitle;
  document.getElementById('ctrlIndent').checked = state.opts.indent;
  document.getElementById('ctrlPageVar').checked = state.opts.pageVariation;
  document.getElementById('ctrlPageNum').checked = state.opts.showPageNum;
}

function bindControls() {
  const bindRange = (id, lblId, handler, needsRelayout = false) => {
    const el = document.getElementById(id);
    el.addEventListener('input', () => {
      const txt = handler(parseFloat(el.value));
      document.getElementById(lblId).textContent = txt;
      if (needsRelayout) relayout();
      scheduleRender(70);
    });
  };

  bindRange('ctrlFontSize', 'valFontSize', (v) => ((state.opts.fontSize = v), `${v}`), true);
  bindRange('ctrlRows', 'valRows', (v) => ((state.opts.numRows = v), `${v}`), true);
  bindRange('ctrlBaseline', 'valBaseline', (v) => ((state.opts.baselineShift = v), `${v}`));
  bindRange('ctrlArch', 'valArch', (v) => ((state.opts.arch = v), `${v}`));
  bindRange('ctrlWarp', 'valWarp', (v) => ((state.opts.organicWarp = v / 10), `${(v / 10).toFixed(1)}x`));
  bindRange('ctrlJitter', 'valJitter', (v) => ((state.opts.jitter = v / 10), `${(v / 10).toFixed(1)}x`));
  bindRange('ctrlMistake', 'valMistake', (v) => ((state.opts.mistakeRate = v / 10), `${(v / 10).toFixed(1)}%`), true);
  bindRange('ctrlInkDensity', 'valInkDensity', (v) => ((state.opts.inkDensity = v), `${v}%`));
  bindRange('ctrlBlur', 'valBlur', (v) => ((state.opts.blur = v / 10), `${(v / 10).toFixed(2)}px`));
  bindRange('ctrlDryInk', 'valDryInk', (v) => ((state.opts.dryInk = v), `${v}%`));

  document.getElementById('ctrlHasTitle').addEventListener('change', (e) => {
    state.opts.hasTitle = e.target.checked;
    relayout();
    scheduleRender(30);
  });
  document.getElementById('ctrlIndent').addEventListener('change', (e) => {
    state.opts.indent = e.target.checked;
    relayout();
    scheduleRender(30);
  });
  document.getElementById('ctrlPageVar').addEventListener('change', (e) => {
    state.opts.pageVariation = e.target.checked;
    scheduleRender(30);
  });
  document.getElementById('ctrlPageNum').addEventListener('change', (e) => {
    state.opts.showPageNum = e.target.checked;
    scheduleRender(30);
  });

  document.querySelectorAll('#inkSwatches .swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#inkSwatches .swatch').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.opts.inkRgb = btn.dataset.rgb.split(',').map(Number);
      scheduleRender(20);
    });
  });

  if (els.fontFilterRow) {
    els.fontFilterRow.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        els.fontFilterRow.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.fontFilter = pill.dataset.cat || 'all';
        renderFontList();
      });
    });
  }

  document.querySelectorAll('#stylePresets .preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = STYLE_PRESETS[btn.dataset.preset];
      if (!preset) return;
      document.querySelectorAll('#stylePresets .preset-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      Object.assign(state.opts, preset);
      if (preset.inkRgb) state.opts.inkRgb = [...preset.inkRgb];
      syncInkSwatchFromState();
      syncControlsFromState();
      relayout();
      scheduleRender(20);
    });
  });

  els.textInput.addEventListener('input', () => {
    if (els.draftStatus) els.draftStatus.textContent = '保存中...';
    relayout();
    scheduleRender(120);
  });

  if (els.btnClearText) {
    els.btnClearText.addEventListener('click', () => {
      els.textInput.value = '';
      state.currentPage = 0;
      if (els.draftStatus) els.draftStatus.textContent = '保存中...';
      relayout();
      scheduleRender(20);
      els.textInput.focus();
    });
  }

  els.btnSampleEng.addEventListener('click', () => {
    els.textInput.value = SAMPLE_ENG;
    state.opts.hasTitle = true;
    state.opts.indent = false;
    syncControlsFromState();
    relayout();
    scheduleRender(20);
  });

  els.btnSampleCN.addEventListener('click', () => {
    els.textInput.value = SAMPLE_CN;
    state.opts.hasTitle = true;
    state.opts.indent = true;
    syncControlsFromState();
    relayout();
    scheduleRender(20);
  });

  els.btnSampleEN.addEventListener('click', async () => {
    els.textInput.value = SAMPLE_EN;
    state.opts.hasTitle = true;
    state.opts.indent = false;
    syncControlsFromState();
    await selectFont('Caveat');
  });

  els.fileFontInput.addEventListener('change', (e) => handleCustomFonts(e.target.files));
  els.fileBgInput.addEventListener('change', (e) => {
    if (e.target.files[0]) handleCustomBgUpload(e.target.files[0]);
  });
  els.fileDiagramInput.addEventListener('change', (e) => {
    if (e.target.files[0]) handleDiagramUpload(e.target.files[0]);
    e.target.value = '';
  });
  els.fileDocInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      els.textInput.value = file.name.toLowerCase().endsWith('.docx')
        ? await parseDocx(await file.arrayBuffer())
        : await file.text();
      relayout();
      scheduleRender(20);
    } catch (err) {
      alert(err.message);
    }
  });

  els.fontDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.fontDropZone.classList.add('dragover');
  });
  els.fontDropZone.addEventListener('dragleave', () => els.fontDropZone.classList.remove('dragover'));
  els.fontDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.fontDropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleCustomFonts(e.dataTransfer.files);
  });

  els.btnToggleGrid.addEventListener('click', () => {
    state.showGrid = !state.showGrid;
    syncGridOverlayState();
    drawOverlay();
  });

  els.btnCompare.addEventListener('pointerdown', () => {
    state.comparing = true;
    renderNow();
  });
  const endCompare = () => {
    if (state.comparing) {
      state.comparing = false;
      renderNow();
    }
  };
  els.btnCompare.addEventListener('pointerup', endCompare);
  els.btnCompare.addEventListener('pointerleave', endCompare);

  els.btnRandomSeed.addEventListener('click', () => {
    state.opts.seed = Math.floor(Math.random() * 100000);
    relayout();
    scheduleRender(20);
  });

  els.btnPrevPage.addEventListener('click', () => {
    if (state.currentPage > 0) {
      state.currentPage--;
      updatePager();
      renderNow();
    }
  });

  els.btnNextPage.addEventListener('click', () => {
    if (state.currentPage < state.pages.length - 1) {
      state.currentPage++;
      updatePager();
      renderNow();
    }
  });

  if (els.btnCopyCurrent) {
    els.btnCopyCurrent.addEventListener('click', async () => {
      if (!state.renderedCanvas) return;
      const origText = els.btnCopyCurrent.textContent;
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
        alert('当前浏览器或非 HTTPS 环境不支持直接复制图片，请点击“导出当前页”。');
        return;
      }
      els.btnCopyCurrent.disabled = true;
      try {
        const blob = await new Promise((resolve) => state.renderedCanvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('生成图片失败');
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        els.btnCopyCurrent.textContent = '✅ 已复制';
        setTimeout(() => {
          els.btnCopyCurrent.textContent = origText;
        }, 1800);
      } catch {
        alert('复制图片失败（可能被浏览器权限拦截），请点击“导出当前页”。');
        els.btnCopyCurrent.textContent = origText;
      } finally {
        els.btnCopyCurrent.disabled = false;
      }
    });
  }

  els.btnExportCurrent.addEventListener('click', () => {
    if (!state.renderedCanvas) return;
    downloadCanvas(state.renderedCanvas, `RealInk_Page_${state.currentPage + 1}.jpg`);
  });

  // Export all pages as a single multi-page high-res PDF (pure JS, zero deps!)
  els.btnExportPdf.addEventListener('click', async () => {
    if (!state.bgImage) return;
    els.btnExportPdf.disabled = true;
    const total = state.pages.length;
    try {
      const canvases = [];
      for (let i = 0; i < total; i++) {
        els.btnExportPdf.textContent = `⏳ 渲染 PDF (${i + 1}/${total})...`;
        await new Promise((r) => requestAnimationFrame(r));
        canvases.push(
          renderHandwrittenPage({
            bgImage: state.bgImage,
            pageLines: state.pages[i],
            pageNum: i + 1,
            corners: state.corners,
            opts: state.opts,
            pageNumAnchor: state.pageNumAnchor,
            diagrams: state.diagrams,
            personalGlyphs: state.personalGlyphs,
          })
        );
      }
      els.btnExportPdf.textContent = '⏳ 打包 PDF...';
      await new Promise((r) => requestAnimationFrame(r));
      await exportCanvasesToPdf(canvases, `RealInk_${total}Pages.pdf`);
    } finally {
      els.btnExportPdf.disabled = false;
      els.btnExportPdf.textContent = '📄 导出多页 PDF';
    }
  });

  // Auto-detect bright paper quad corners from uploaded smartphone photo
  els.btnAutoDetect.addEventListener('click', () => {
    if (!state.bgImage) return;
    const bw = state.bgImage.naturalWidth;
    const bh = state.bgImage.naturalHeight;
    const sw = 240;
    const sh = Math.round((bh / bw) * sw);
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(state.bgImage, 0, 0, sw, sh);
    const px = g.getImageData(0, 0, sw, sh).data;

    // Estimate paper brightness threshold from center 40% region
    let sumLum = 0;
    let cnt = 0;
    for (let y = Math.floor(sh * 0.3); y < Math.floor(sh * 0.7); y++) {
      for (let x = Math.floor(sw * 0.3); x < Math.floor(sw * 0.7); x++) {
        const idx = (y * sw + x) * 4;
        sumLum += 0.299 * px[idx] + 0.587 * px[idx + 1] + 0.114 * px[idx + 2];
        cnt++;
      }
    }
    const avgCenter = sumLum / Math.max(1, cnt);
    const thresh = Math.max(110, avgCenter - 32);

    // Find extreme corners (min x+y, max x-y, max x+y, min x-y) among bright paper pixels
    let tl = [sw * 0.15, sh * 0.15], tr = [sw * 0.85, sh * 0.15];
    let br = [sw * 0.85, sh * 0.85], bl = [sw * 0.15, sh * 0.85];
    let minSum = Infinity, maxDiff = -Infinity, maxSum = -Infinity, minDiff = Infinity;

    for (let y = 4; y < sh - 4; y++) {
      for (let x = 4; x < sw - 4; x++) {
        const idx = (y * sw + x) * 4;
        const lum = 0.299 * px[idx] + 0.587 * px[idx + 1] + 0.114 * px[idx + 2];
        if (lum >= thresh) {
          const s = x + y;
          const d = x - y;
          if (s < minSum) { minSum = s; tl = [x, y]; }
          if (d > maxDiff) { maxDiff = d; tr = [x, y]; }
          if (s > maxSum) { maxSum = s; br = [x, y]; }
          if (d < minDiff) { minDiff = d; bl = [x, y]; }
        }
      }
    }

    // Inset slightly inside paper margins for realistic writing bounds
    const scaleX = bw / sw;
    const scaleY = bh / sh;
    const cx = (tl[0] + tr[0] + br[0] + bl[0]) / 4;
    const cy = (tl[1] + tr[1] + br[1] + bl[1]) / 4;
    const inset = (pt, fx = 0.88, fy = 0.84) => [
      Math.round((cx + (pt[0] - cx) * fx) * scaleX),
      Math.round((cy + (pt[1] - cy) * fy) * scaleY),
    ];

    state.corners = [inset(tl), inset(tr), inset(br), inset(bl)];
    state.showGrid = true;
    syncGridOverlayState();
    renderNow();
  });

  els.btnExportAll.addEventListener('click', async () => {
    if (!state.bgImage) return;
    els.btnExportAll.disabled = true;
    const total = state.pages.length;
    try {
      for (let i = 0; i < total; i++) {
        els.btnExportAll.textContent = `⏳ 导出 JPG (${i + 1}/${total})...`;
        await new Promise((r) => requestAnimationFrame(r));
        const out = renderHandwrittenPage({
          bgImage: state.bgImage,
          pageLines: state.pages[i],
          pageNum: i + 1,
          corners: state.corners,
          opts: state.opts,
          pageNumAnchor: state.pageNumAnchor,
          diagrams: state.diagrams,
          personalGlyphs: state.personalGlyphs,
        });
        downloadCanvas(out, `RealInk_Page_${i + 1}.jpg`);
        await new Promise((r) => setTimeout(r, 250));
      }
    } finally {
      els.btnExportAll.disabled = false;
      els.btnExportAll.textContent = '📦 全部 JPG';
    }
  });

  // Plotter-style Multi-Font Mixing toggle
  els.btnMixMode.addEventListener('click', async () => {
    state.opts.mixMode = !state.opts.mixMode;
    els.btnMixMode.classList.toggle('active', state.opts.mixMode);
    if (state.opts.mixMode && state.opts.mixFonts.length < 2) {
      // Auto-select BoleHandwriting + LongCang as natural pair
      const second = state.fonts.find((f) => f.id !== state.activeFontId);
      if (second) {
        const ok = await ensureFontLoaded(second);
        if (ok && !state.opts.mixFonts.includes(second.id)) {
          state.opts.mixFonts.push(second.id);
        }
      }
    }
    renderFontList();
    scheduleRender(20);
  });

  // Personal 1-Photo Handwriting Extractor Modal logic
  let uploadedPersonalImg = null;
  let pendingGlyphs = {};

  function updatePersonalStatusUI() {
    const cnt = Object.keys(state.personalGlyphs).length;
    if (cnt > 0) {
      els.personalStatus.classList.remove('hidden');
      els.personalStatusText.textContent = `已加载我的亲笔字库 (${cnt}/${SAMPLE_48_CHARS.length} 高频字)`;
    } else {
      els.personalStatus.classList.add('hidden');
    }
  }

  function runPersonalExtractionPreview() {
    if (!uploadedPersonalImg) return;
    const crop = {
      left: parseFloat(document.getElementById('pLeft').value) / 100,
      right: parseFloat(document.getElementById('pRight').value) / 100,
      top: parseFloat(document.getElementById('pTop').value) / 100,
      bottom: parseFloat(document.getElementById('pBot').value) / 100,
    };
    const sens = parseFloat(document.getElementById('pSens').value);

    // Draw photo + red 8x6 alignment grid
    const gc = els.personalGridCanvas;
    const iw = uploadedPersonalImg.naturalWidth;
    const ih = uploadedPersonalImg.naturalHeight;
    const scale = Math.min(520 / iw, 430 / ih);
    gc.width = Math.round(iw * scale);
    gc.height = Math.round(ih * scale);
    const gctx = gc.getContext('2d');
    gctx.drawImage(uploadedPersonalImg, 0, 0, gc.width, gc.height);

    const x0 = crop.left * gc.width;
    const y0 = crop.top * gc.height;
    const gw = (crop.right - crop.left) * gc.width;
    const gh = (crop.bottom - crop.top) * gc.height;
    gctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    gctx.lineWidth = 1.5;
    gctx.strokeRect(x0, y0, gw, gh);
    for (let c = 1; c < GRID_COLS; c++) {
      const lx = x0 + (gw * c) / GRID_COLS;
      gctx.beginPath(); gctx.moveTo(lx, y0); gctx.lineTo(lx, y0 + gh); gctx.stroke();
    }
    for (let r = 1; r < GRID_ROWS; r++) {
      const ly = y0 + (gh * r) / GRID_ROWS;
      gctx.beginPath(); gctx.moveTo(x0, ly); gctx.lineTo(x0 + gw, ly); gctx.stroke();
    }

    // Run real extraction
    const { glyphs, count } = extractGlyphsFromPhoto(uploadedPersonalImg, crop, sens);
    pendingGlyphs = glyphs;
    els.personalExtractInfo.textContent = `已自动提取 ${count} / ${SAMPLE_48_CHARS.length} 个亲笔字（点击保存即可立即生效）`;
    els.btnApplyPersonal.disabled = count === 0;

    // Render preview thumbnails
    els.personalThumbGrid.innerHTML = '';
    for (const [ch, gCanvas] of Object.entries(glyphs)) {
      const cell = document.createElement('div');
      cell.className = 'thumb-cell';
      cell.title = ch;
      const tc = document.createElement('canvas');
      tc.width = 48;
      tc.height = 48;
      tc.getContext('2d').drawImage(gCanvas, 0, 0, 48, 48);
      cell.appendChild(tc);
      els.personalThumbGrid.appendChild(cell);
    }
  }

  els.btnPersonalFont.addEventListener('click', () => {
    els.personalModal.classList.remove('hidden');
  });
  els.btnClosePersonal.addEventListener('click', () => {
    els.personalModal.classList.add('hidden');
  });
  els.btnDownloadSheet.addEventListener('click', downloadSamplingSheet);

  els.filePersonalPhoto.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      uploadedPersonalImg = await loadImage(url);
      els.personalEmptyTip.classList.add('hidden');
      runPersonalExtractionPreview();
    } finally {
      URL.revokeObjectURL(url);
    }
  });

  ['pLeft', 'pRight', 'pTop', 'pBot', 'pSens'].forEach((id) => {
    const el = document.getElementById(id);
    const lblId = 'v' + id[0].toUpperCase() + id.slice(1);
    el.addEventListener('input', () => {
      document.getElementById(lblId).textContent = id === 'pSens' ? el.value : `${el.value}%`;
      runPersonalExtractionPreview();
    });
  });

  els.btnApplyPersonal.addEventListener('click', () => {
    state.personalGlyphs = pendingGlyphs;
    state.opts.usePersonalGlyphs = true;
    els.ctrlUsePersonal.checked = true;
    savePersonalGlyphs(state.personalGlyphs);
    updatePersonalStatusUI();
    els.personalModal.classList.add('hidden');
    scheduleRender(20);
  });

  els.btnClearPersonal.addEventListener('click', () => {
    state.personalGlyphs = {};
    pendingGlyphs = {};
    clearPersonalGlyphs();
    updatePersonalStatusUI();
    els.personalThumbGrid.innerHTML = '';
    els.personalExtractInfo.textContent = '已清空个人亲笔字库';
    scheduleRender(20);
  });

  els.ctrlUsePersonal.addEventListener('change', (e) => {
    state.opts.usePersonalGlyphs = e.target.checked;
    scheduleRender(20);
  });

  // Expose status updater for init
  state._updatePersonalStatusUI = updatePersonalStatusUI;
}

function downloadCanvas(canvas, filename) {
  canvas.toBlob(
    (blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    },
    'image/jpeg',
    0.93
  );
}

async function init() {
  const draft = loadSavedDraft();

  // Restore saved draft or default to classic Chinese photorealistic essay
  els.textInput.value = draft && typeof draft.text === 'string' ? draft.text : SAMPLE_CN;
  state.opts.indent = true;
  state.showGrid = false;
  syncGridOverlayState();

  bindControls();
  renderTemplateList();
  renderFontList();

  // Restore saved personal handwriting glyphs if user extracted them previously
  state.personalGlyphs = await loadPersonalGlyphs();
  if (state._updatePersonalStatusUI) state._updatePersonalStatusUI();

  // Always load default CJK fallback font first, plus restored font if different
  await ensureFontLoaded(state.fonts[0]);
  if (draft && draft.activeFontId && draft.activeFontId !== state.fonts[0].id) {
    const savedFont = state.fonts.find((f) => f.id === draft.activeFontId);
    if (savedFont && (await ensureFontLoaded(savedFont))) {
      state.activeFontId = savedFont.id;
      state.opts.fontFamily = savedFont.id;
      state.opts.mixFonts = [savedFont.id];
    }
  }
  renderFontList();

  const initTplId =
    draft && draft.activeTemplateId && state.templates.some((t) => t.id === draft.activeTemplateId)
      ? draft.activeTemplateId
      : 'generic-letter';
  await selectTemplate(initTplId, { skipSave: true });

  // Re-apply saved draft physics/layout parameters on top of template defaults
  if (draft && draft.opts && typeof draft.opts === 'object') {
    const allowedKeys = [
      'fontSize', 'numRows', 'baselineShift', 'arch', 'hasTitle', 'indent',
      'organicWarp', 'jitter', 'mistakeRate', 'inkDensity', 'blur', 'dryInk',
      'pageVariation', 'showPageNum',
    ];
    for (const k of allowedKeys) {
      if (draft.opts[k] !== undefined && draft.opts[k] !== null) {
        state.opts[k] = draft.opts[k];
      }
    }
    if (Array.isArray(draft.opts.inkRgb) && draft.opts.inkRgb.length === 3) {
      state.opts.inkRgb = draft.opts.inkRgb.map(Number);
    }
    syncInkSwatchFromState();
    syncControlsFromState();
    relayout();
    renderNow();
    if (els.draftStatus) els.draftStatus.textContent = '已恢复上次草稿';
  } else {
    syncInkSwatchFromState();
  }

  // Silently preload the lightweight 6-font Plotter Math Handwriting Pool (~310KB total)
  // so formulas immediately render with authentic multi-font handwritten letters & digits!
  Promise.all(
    MATH_HAND_PRELOAD_IDS.map((id) => {
      const f = state.fonts.find((x) => x.id === id);
      return f ? ensureFontLoaded(f).then((ok) => (ok ? id : null)) : Promise.resolve(null);
    })
  ).then((ids) => {
    const loaded = ids.filter(Boolean);
    if (loaded.length > 0) {
      setMathHandFonts(loaded);
      renderFontList();
      relayout();
      scheduleRender(20);
    }
  });
}

init();
