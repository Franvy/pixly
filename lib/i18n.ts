// 轻量 i18n:仅按浏览器语言自动检测(zh-* -> 中文,其余 -> 英文),不引第三方库。
// 字典以 Strings 接口约束,zh/en 必须键位对齐(缺键即编译报错)。带参文案用函数表达。

export type Locale = 'zh' | 'en'

/** 依据浏览器语言检测 locale;SSR(无 navigator)回退中文,与 layout 的 lang="zh-CN" 一致。 */
export function detectLocale(): Locale {
  if (typeof navigator === 'undefined') return 'zh'
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]
  return langs.some((l) => typeof l === 'string' && l.toLowerCase().startsWith('zh')) ? 'zh' : 'en'
}

export interface Strings {
  appTitle: string
  consoleTitle: string

  status: {
    loaded: string
    selectFirst: string
    repairing: string
    repairDone: string
    repairFailed: string
    unsupportedType: string
    tooLarge: string
    decodeFailed: string
    gen1024: string
    gen1024Done: string
    genFailed: string
    reset: string
    noPattern: string
    patternGenerating: (brand: string) => string
    patternDone: (brand: string) => string
    patternFailed: string
  }

  meta: {
    outputSize: (v: string) => string
    detectScale: (v: string) => string
    colors: (v: string | number) => string
    processMs: (v: string | number) => string
    e2eMs: (v: string | number) => string
  }

  presets: { fast: string; quality: string; strict: string }
  sections: { presets: string; detection: string; cleanup: string }
  fields: {
    maxColors: string
    pixelBlock: string
    detectMethod: string
    edgeStrategy: string
    downscaleMethod: string
    dominantThreshold: string
    alphaThreshold: string
    fixedPalette: string
  }
  detectOptions: { auto: string; runs: string; edge: string }
  edgeOptions: { tiled: string; legacy: string }
  downscaleOptions: {
    dominant: string; median: string; mode: string; mean: string
    domMean: string; nearest: string; contentAdaptive: string
  }
  cleanup: { autoColorCount: string; snapGrid: string; cleanupMorph: string; cleanupJaggy: string }
  actions: { repairing: string; repair: string; reset: string }

  upload: {
    changeAria: string
    selectAria: string
    sourceAlt: string
    imageSelected: string
    change: string
    changeHintPre: string
    changeHintPost: string
    dropPre: string
    dropAction: string
    pasteHintPre: string
    pasteHintPost: string
    formats: string
  }

  metrics: { outputSize: string; detectScale: string; colors: string; processTime: string }

  board: {
    title: string
    subtitle: string
    toolBrush: string
    toolEraser: string
    toolPicker: string
    toolNone: string
    undo: string
    redo: string
    grid: string
    fitView: string
    toggleGridTitle: string
    fitViewTitle: string
    zoom: string
    emptyStage: string
    panHint: string
    colorInfoDefault: string
    paletteEmpty: string
    currentColorAria: string
    selectColorAria: (hex: string) => string
    toolShortcut: (label: string, shortcut: string) => string
  }

  brand: {
    title: string
    export: string
    brandLabel: string
    dataUnavailable: string
    summary: (brand: string, colors: number, total: string) => string
    summaryPendingBrand: (brand: string) => string
    summaryPending: string
    note: string
    waiting: string
    pieces: (n: string) => string
  }

  numberLocale: string
}

const zh: Strings = {
  appTitle: 'Pixly · 像素修复引擎',
  consoleTitle: '控制台',

  status: {
    loaded: '已加载原图，点击“开始修复”',
    selectFirst: '请先选择图片',
    repairing: '正在修复…',
    repairDone: '修复完成，可在画板上直接编辑',
    repairFailed: '处理失败，请稍后重试。',
    unsupportedType: '不支持该文件类型，请上传 PNG / JPG / WebP / GIF / BMP 图片',
    tooLarge: '文件超过 50 MB，请换一张更小的图片',
    decodeFailed: '无法解码这张图片，文件可能已损坏',
    gen1024: '正在生成 1024×1024 像素图...',
    gen1024Done: '1024×1024 像素图已生成并开始下载。',
    genFailed: '生成失败。',
    reset: '参数已重置',
    noPattern: '暂无可导出的拼豆图纸。',
    patternGenerating: (b) => `正在生成 ${b} 拼豆图纸...`,
    patternDone: (b) => `${b} 拼豆图纸已生成并开始下载。`,
    patternFailed: '生成拼豆图纸失败。',
  },

  meta: {
    outputSize: (v) => `输出尺寸：${v}`,
    detectScale: (v) => `检测尺度：${v}`,
    colors: (v) => `颜色数：${v}`,
    processMs: (v) => `处理耗时：${v} ms`,
    e2eMs: (v) => `端到端耗时：${v} ms`,
  },

  presets: { fast: '极速', quality: '高质量', strict: '严格像素风' },
  sections: { presets: '快速预设', detection: '检测与降采样', cleanup: '清理选项' },
  fields: {
    maxColors: '最大颜色数',
    pixelBlock: '像素块大小',
    detectMethod: '像素尺寸检测',
    edgeStrategy: 'Edge 策略',
    downscaleMethod: '降采样方法',
    dominantThreshold: '主导色阈值',
    alphaThreshold: 'Alpha 阈值',
    fixedPalette: '固定调色板（逗号分隔）',
  },
  detectOptions: { auto: '自动（Auto）', runs: '连续段检测（Runs）', edge: '边缘检测（Edge）' },
  edgeOptions: { tiled: '分块模式（Tiled）', legacy: '传统模式（Legacy）' },
  downscaleOptions: {
    dominant: '主导色（Dominant）',
    median: '中位数（Median）',
    mode: '众数（Mode）',
    mean: '均值（Mean）',
    domMean: '主导均值（DomMean）',
    nearest: '最近邻（Nearest）',
    contentAdaptive: '内容自适应（Content-Adaptive）',
  },
  cleanup: { autoColorCount: '自动检测颜色数', snapGrid: '网格对齐裁剪', cleanupMorph: '形态学清理', cleanupJaggy: '锯齿清理' },
  actions: { repairing: '修复中…', repair: '开始修复', reset: '重置参数' },

  upload: {
    changeAria: '更换图片',
    selectAria: '选择图片',
    sourceAlt: '原图预览',
    imageSelected: '已选择图片',
    change: '更换',
    changeHintPre: '点击 / 拖拽 / ',
    changeHintPost: ' 粘贴可更换图片',
    dropPre: '拖拽图片到此处，或',
    dropAction: '点击选择文件',
    pasteHintPre: '也可直接',
    pasteHintPost: '粘贴剪贴板图片',
    formats: '支持 PNG · JPG · WebP · GIF · BMP，单文件最大 50 MB',
  },

  metrics: { outputSize: '输出尺寸', detectScale: '检测尺度', colors: '颜色数量', processTime: '处理耗时' },

  board: {
    title: '像素画板',
    subtitle: '修复结果 · 无限画布 · 可直接编辑',
    toolBrush: '画笔',
    toolEraser: '橡皮',
    toolPicker: '取色',
    toolNone: '未选工具',
    undo: '撤销',
    redo: '重做',
    grid: '网格',
    fitView: '复位视图',
    toggleGridTitle: '切换网格',
    fitViewTitle: '复位视图（适应并居中）',
    zoom: '显示倍率',
    emptyStage: '等待修复结果。生成完成后，这里会变成可直接点改像素的无限画板。',
    panHint: '中键拖动平移 · ⌘/Ctrl + 滚轮缩放',
    colorInfoDefault: '选择结果后可直接点击像素修改颜色',
    paletteEmpty: '等待修复结果后生成调色板',
    currentColorAria: '当前画笔颜色',
    selectColorAria: (hex) => `选择 ${hex}`,
    toolShortcut: (label, shortcut) => `${label}（快捷键 ${shortcut}）`,
  },

  brand: {
    title: '颜色数量统计',
    export: '导出拼豆图纸',
    brandLabel: '拼豆品牌',
    dataUnavailable: '品牌色数据不可用',
    summary: (brand, colors, total) => `${brand ? brand + ' · ' : ''}${colors} 种颜色 · ${total} 颗`,
    summaryPendingBrand: (brand) => `处理完成后显示 ${brand} 品牌色统计`,
    summaryPending: '处理完成后显示颜色数量统计',
    note: '切换品牌后，颜色名称、数量与导出图纸都会同步更新。统计始终基于当前像素画板内容。',
    waiting: '等待修复结果',
    pieces: (n) => `${n} 颗`,
  },

  numberLocale: 'zh-CN',
}

const en: Strings = {
  appTitle: 'Pixly · Pixel Repair Engine',
  consoleTitle: 'Console',

  status: {
    loaded: 'Image loaded — click “Repair”',
    selectFirst: 'Please select an image first',
    repairing: 'Repairing…',
    repairDone: 'Repair complete — edit directly on the board',
    repairFailed: 'Processing failed. Please try again.',
    unsupportedType: 'Unsupported file type. Please use a PNG, JPG, WebP, GIF, or BMP image.',
    tooLarge: 'File is larger than 50 MB. Please use a smaller image.',
    decodeFailed: 'This image could not be decoded. The file may be damaged.',
    gen1024: 'Generating 1024×1024 image…',
    gen1024Done: '1024×1024 image generated and downloading.',
    genFailed: 'Generation failed.',
    reset: 'Parameters reset',
    noPattern: 'No pattern available to export.',
    patternGenerating: (b) => `Generating ${b} bead pattern…`,
    patternDone: (b) => `${b} bead pattern generated and downloading.`,
    patternFailed: 'Failed to generate bead pattern.',
  },

  meta: {
    outputSize: (v) => `Output size: ${v}`,
    detectScale: (v) => `Detect scale: ${v}`,
    colors: (v) => `Colors: ${v}`,
    processMs: (v) => `Process time: ${v} ms`,
    e2eMs: (v) => `End-to-end: ${v} ms`,
  },

  presets: { fast: 'Fast', quality: 'Quality', strict: 'Strict Pixel' },
  sections: { presets: 'Presets', detection: 'Detection & Downscale', cleanup: 'Cleanup' },
  fields: {
    maxColors: 'Max colors',
    pixelBlock: 'Pixel block size',
    detectMethod: 'Pixel size detection',
    edgeStrategy: 'Edge strategy',
    downscaleMethod: 'Downscale method',
    dominantThreshold: 'Dominant threshold',
    alphaThreshold: 'Alpha threshold',
    fixedPalette: 'Fixed palette (comma-separated)',
  },
  detectOptions: { auto: 'Auto', runs: 'Runs', edge: 'Edge' },
  edgeOptions: { tiled: 'Tiled', legacy: 'Legacy' },
  downscaleOptions: {
    dominant: 'Dominant',
    median: 'Median',
    mode: 'Mode',
    mean: 'Mean',
    domMean: 'DomMean',
    nearest: 'Nearest',
    contentAdaptive: 'Content-Adaptive',
  },
  cleanup: { autoColorCount: 'Auto color count', snapGrid: 'Snap-to-grid crop', cleanupMorph: 'Morphological cleanup', cleanupJaggy: 'De-jaggy' },
  actions: { repairing: 'Repairing…', repair: 'Repair', reset: 'Reset' },

  upload: {
    changeAria: 'Change image',
    selectAria: 'Select image',
    sourceAlt: 'Source preview',
    imageSelected: 'Image selected',
    change: 'Change',
    changeHintPre: 'Click / drop / ',
    changeHintPost: ' to paste & change',
    dropPre: 'Drag an image here, or ',
    dropAction: 'click to select',
    pasteHintPre: 'Or paste from clipboard with',
    pasteHintPost: '',
    formats: 'PNG · JPG · WebP · GIF · BMP · up to 50 MB per file',
  },

  metrics: { outputSize: 'Output size', detectScale: 'Detect scale', colors: 'Colors', processTime: 'Process time' },

  board: {
    title: 'Pixel Board',
    subtitle: 'Repaired result · infinite canvas · editable',
    toolBrush: 'Brush',
    toolEraser: 'Eraser',
    toolPicker: 'Picker',
    toolNone: 'No tool',
    undo: 'Undo',
    redo: 'Redo',
    grid: 'Grid',
    fitView: 'Fit view',
    toggleGridTitle: 'Toggle grid',
    fitViewTitle: 'Fit view (center & fit)',
    zoom: 'Zoom',
    emptyStage: 'Waiting for a repaired result. Once generated, this becomes an infinite, pixel-editable canvas.',
    panHint: 'Middle-drag to pan · ⌘/Ctrl + wheel to zoom',
    colorInfoDefault: 'Click a pixel to recolor after repair',
    paletteEmpty: 'Palette appears after repair',
    currentColorAria: 'Current brush color',
    selectColorAria: (hex) => `Select ${hex}`,
    toolShortcut: (label, shortcut) => `${label} (shortcut ${shortcut})`,
  },

  brand: {
    title: 'Color count',
    export: 'Export pattern',
    brandLabel: 'Bead brand',
    dataUnavailable: 'Brand color data unavailable',
    summary: (brand, colors, total) => `${brand ? brand + ' · ' : ''}${colors} colors · ${total} pcs`,
    summaryPendingBrand: (brand) => `${brand} brand color stats appear after processing`,
    summaryPending: 'Color count appears after processing',
    note: 'Switching brand updates color names, counts and the exported pattern. Stats always reflect the current board.',
    waiting: 'Waiting for result',
    pieces: (n) => `${n} pcs`,
  },

  numberLocale: 'en-US',
}

export const dictionaries: Record<Locale, Strings> = { zh, en }
