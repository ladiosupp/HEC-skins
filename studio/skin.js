(function () {
  'use strict';
  const STORAGE_KEY = 'hec_skin_id';
  const BOOT_KEY = 'hec_skin_boot_pending';
  const BUILTIN_IDS = new Set(['default', 'light', 'oled', 'barista', 'rose']);
  // 页面 origin 是 file:///android_asset/www/index.html，WebView 的 fetch 不支持 file 方案；
  // 内置皮肤资源统一走 shouldInterceptRequest 提供的 https 资产通道（与 arbiter.js 同款）。
  const ASSET_BASE = (window.HxBridge && location.protocol === 'file:') ? 'https://appassets.androidplatform.net/assets/www/' : './';
  function assetUrl(p) {
    if (!p) return '';
    return /^(https?:)?\/\//i.test(p) || /^(blob:|data:)/i.test(p) ? p : ASSET_BASE + p;
  }

  // 内置皮肤注册表（与 skins/<id>/skin.json 对齐；Phase 4 外部自定义皮肤通过 register() 动态追加）
  const DEFAULT_CANVAS = {
    raw: '#63d89b', raw2: '#ffffff', decaid: '#c77dff', target: '#f0c75e', cmd: '#e8833a',
    press: '#63d89b', press2: '#63d89b', mflow: '#6ea8fe', temp: '#f2a0aa',
    vec: '#8fd7ff', vecdn: '#e9c276', weight: '#ffffff',
    grid: '#232830', axis: '#7d8592', halo: '#171a1f',
    bandTxt: 'rgba(232,234,238,.45)', nowLine: 'rgba(232,234,238,.35)', nowTxt: '#b7bfcc',
    stepAltA: 'rgba(110,168,254,.07)', stepAltB: 'rgba(232,234,238,.05)',
    popGrid: 'rgba(255,255,255,0.06)', popSplit: 'rgba(255,255,255,0.11)', popAxis: '#6c7483',
    edtGrid: 'rgba(255,255,255,0.07)', edtSplit: 'rgba(255,255,255,0.14)',
    edtHandle: '#e8eaee', edtHandleStroke: '#121418',
    replayGrid: '#2b3038', replayAxis: '#7d8592',
    phasePill: {
      stage1: ['#20304d', '#9cc0ff'], stage2: ['#3d2c17', '#f5c078'], stage3: ['#173a2a', '#8fe0b0'],
      dumping: ['#3d1d22', '#f2a0aa'], soak: ['#322040', '#d5a8f5'], idle: ['#2a2f37', '#cfd5de']
    }
  };

  const FORBIDDEN_SKIN_IDS = new Set(['__proto__', 'constructor', 'prototype']);
  const SKINS = Object.assign(Object.create(null), {
    default: {
      id: 'default', name: '默认暗色', nameEn: 'Dark',
      colorScheme: 'dark', themeColor: '#121418',
      designW: 1280, designH: 800, themeCss: '', homeHtml: '', homeCss: '', standbyHtml: '', standbyCss: '',
      canvas: DEFAULT_CANVAS
    },
    light: {
      id: 'light', name: '浅色日间', nameEn: 'Light',
      colorScheme: 'light', themeColor: '#eef1f6',
      designW: 1280, designH: 800, themeCss: 'skins/light/theme.css', homeHtml: '', homeCss: '', standbyHtml: '', standbyCss: '',
      canvas: {
        raw: '#15803d', raw2: '#1e293b', decaid: '#7c3aed', target: '#b45309', cmd: '#c2410c',
        press: '#15803d', press2: '#15803d', mflow: '#2563eb', temp: '#dc2626',
        vec: '#0284c7', vecdn: '#b45309', weight: '#0f172a',
        grid: '#e2e8f0', axis: '#64748b', halo: '#ffffff',
        bandTxt: 'rgba(15,23,42,.55)', nowLine: 'rgba(15,23,42,.35)', nowTxt: '#334155',
        stepAltA: 'rgba(37,99,235,.07)', stepAltB: 'rgba(15,23,42,.04)',
        popGrid: 'rgba(15,23,42,0.08)', popSplit: 'rgba(15,23,42,0.14)', popAxis: '#64748b',
        edtGrid: 'rgba(15,23,42,0.09)', edtSplit: 'rgba(15,23,42,0.16)',
        edtHandle: '#1e293b', edtHandleStroke: '#ffffff',
        replayGrid: '#dde3ec', replayAxis: '#64748b',
        phasePill: {
          stage1: ['#dbeafe', '#1d4ed8'], stage2: ['#fef3c7', '#b45309'], stage3: ['#dcfce7', '#15803d'],
          dumping: ['#fee2e2', '#b91c1c'], soak: ['#f3e8ff', '#7e22ce'], idle: ['#e2e8f0', '#475569']
        }
      }
    },
    oled: {
      id: 'oled', name: '纯黑 OLED', nameEn: 'OLED Black',
      colorScheme: 'dark', themeColor: '#000000',
      designW: 1280, designH: 800, themeCss: 'skins/oled/theme.css', homeHtml: '', homeCss: '', standbyHtml: '', standbyCss: '',
      canvas: Object.assign({}, DEFAULT_CANVAS, {
        grid: '#181d26', axis: '#8a94a6', halo: '#000000',
        edtHandleStroke: '#000000', replayGrid: '#1c222d'
      })
    },
    barista: {
      id: 'barista', name: '吧台大屏', nameEn: 'Barista',
      colorScheme: 'dark', themeColor: '#110f0d',
      designW: 1280, designH: 800,
      themeCss: 'skins/barista/theme.css',
      homeHtml: 'skins/barista/home.html',
      homeCss: 'skins/barista/home.css',
      standbyHtml: '', standbyCss: '',
      canvas: Object.assign({}, DEFAULT_CANVAS, {
        raw: '#6de3a0', target: '#f2b84b', cmd: '#ea7e3c',
        press: '#6de3a0', press2: '#6de3a0', mflow: '#74b3ff', temp: '#f49ca8',
        grid: '#26211c', axis: '#9b8f82', halo: '#171411',
        bandTxt: 'rgba(245,236,224,.45)', nowLine: 'rgba(242,184,75,.42)', nowTxt: '#e6c88a',
        replayGrid: '#2a241e', replayAxis: '#9b8f82'
      })
    },
    rose: {
      id: 'rose', name: '粉紫玻璃', nameEn: 'Rose Glass',
      colorScheme: 'dark', themeColor: '#170a26',
      designW: 1280, designH: 800, themeCss: 'skins/rose/theme.css', homeHtml: '', homeCss: '', standbyHtml: '', standbyCss: '',
      canvas: Object.assign({}, DEFAULT_CANVAS, {
        raw: '#7ef0b5', target: '#f6d365', cmd: '#f59e6c',
        press: '#7ef0b5', press2: '#7ef0b5', mflow: '#8cc8ff', temp: '#fda4af',
        grid: 'rgba(255,216,248,0.14)', axis: '#d5bce8', halo: '#1a0c2e',
        bandTxt: 'rgba(253,247,255,.52)', nowLine: 'rgba(244,114,182,.45)', nowTxt: '#f3d8ff',
        stepAltA: 'rgba(192,132,252,.11)', stepAltB: 'rgba(244,114,182,.07)',
        popGrid: 'rgba(255,216,248,0.09)', popSplit: 'rgba(255,216,248,0.16)', popAxis: '#c4aadf',
        edtGrid: 'rgba(255,216,248,0.10)', edtSplit: 'rgba(255,216,248,0.18)',
        edtHandle: '#fdf7ff', edtHandleStroke: '#170a26',
        replayGrid: 'rgba(255,216,248,0.14)', replayAxis: '#d5bce8'
      })
    }
  });

  const STANDBY_HEC_PATH =
    'M194.56 341.77L259.41 341.77L259.41 479.58L372.89 479.58L372.89 341.77L618.1 341.77L561.36 406.62L437.74 406.62L437.74 479.58L526.91 479.58L526.91 544.42L437.74 544.42L437.74 617.38L561.36 617.38L618.1 682.23L372.89 682.23L372.89 544.42L259.41 544.42L259.41 682.23L194.56 682.23Z' +
    'M829.44 387.5A170.23 170.23 0 1 0 829.44 636.5L785.21 589.07A105.38 105.38 0 1 1 785.21 434.93Z';

  const STANDBY_PALETTES = {
    default: { clock: '#eef1f6', colon: '#e8833a', date: '#9aa3b2' },
    light:   { clock: '#eef1f6', colon: '#cbd5e1', date: '#cbd5e1' },
    oled:    { clock: '#f1f5f9', colon: '#7dd3fc', date: '#8a94a6' },
    barista: { clock: '#f5ece0', colon: '#f2b84b', date: '#b0a394' },
    rose:    { clock: '#ffffff', colon: '#ffffff', date: '#e5e6ff', glassClock: true }
  };

  // v8 统一左上全局主光源（与 HEC 字母高光同源）+ 每颗泡泡独立受光角/距离衰减/字母面反光弧
  const ROSE_KEY_X = 130, ROSE_KEY_Y = 130;
  const ROSE_BUBBLES = [
    { cx: 174, cy: 356, r: 22, refX: 230, refY: 420 },
    { cx: 158, cy: 414, r: 10.5, refX: 220, refY: 440 },
    { cx: 316, cy: 424, r: 13.5, refX: 340, refY: 490 },
    { cx: 634, cy: 346, r: 17.5, refX: 600, refY: 420 },
    { cx: 668, cy: 374, r: 8.5, refX: 670, refY: 440 },
    { cx: 846, cy: 636, r: 19.5, refX: 770, refY: 590 },
    { cx: 816, cy: 674, r: 9.5, refX: 760, refY: 620 },
    { cx: 554, cy: 576, r: 12.5, refX: 520, refY: 550 }
  ];

  function buildRoseBubbles(uid) {
    let defs = '';
    let shapes = '';
    for (let idx = 0; idx < ROSE_BUBBLES.length; idx++) {
      const b = ROSE_BUBBLES[idx];
      const dx = ROSE_KEY_X - b.cx, dy = ROSE_KEY_Y - b.cy;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist, uy = dy / dist;
      const keyDeg = Math.atan2(uy, ux) * 180 / Math.PI;
      const atten = Math.max(0.55, Math.min(1.0, 1.12 - dist / 1150));

      const rx = b.refX - b.cx, ry = b.refY - b.cy;
      const rdist = Math.hypot(rx, ry) || 1;
      const rux = rx / rdist, ruy = ry / rdist;
      const bounceDeg = Math.atan2(ruy, rux) * 180 / Math.PI;

      const fx = (50 + ux * 28).toFixed(1) + '%';
      const fy = (50 + uy * 28).toFixed(1) + '%';
      const x1 = (50 + ux * 50).toFixed(1) + '%';
      const y1 = (50 + uy * 50).toFixed(1) + '%';
      const x2 = (50 - ux * 50).toFixed(1) + '%';
      const y2 = (50 - uy * 50).toFixed(1) + '%';

      const fillId = 'bf_' + uid + '_' + idx;
      const rimId = 'br_' + uid + '_' + idx;
      defs +=
        '<radialGradient id="' + fillId + '" cx="50%" cy="50%" r="54%" fx="' + fx + '" fy="' + fy + '">' +
          '<stop offset="0%" stop-color="#ffffff" stop-opacity="' + (0.14 * atten).toFixed(2) + '"/>' +
          '<stop offset="46%" stop-color="#5a5b9f" stop-opacity="0.02"/>' +
          '<stop offset="76%" stop-color="#8788d4" stop-opacity="' + (0.16 * atten).toFixed(2) + '"/>' +
          '<stop offset="91%" stop-color="#a5f3fc" stop-opacity="' + (0.28 * atten).toFixed(2) + '"/>' +
          '<stop offset="100%" stop-color="#5a5b9f" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<linearGradient id="' + rimId + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' +
          '<stop offset="0%" stop-color="#ffffff" stop-opacity="' + (0.88 * atten).toFixed(2) + '"/>' +
          '<stop offset="30%" stop-color="#a5f3fc" stop-opacity="' + (0.62 * atten).toFixed(2) + '"/>' +
          '<stop offset="68%" stop-color="#8788d4" stop-opacity="0.34"/>' +
          '<stop offset="100%" stop-color="#3f407a" stop-opacity="0.18"/>' +
        '</linearGradient>';

      const hlX = (b.cx + ux * b.r * 0.46).toFixed(1);
      const hlY = (b.cy + uy * b.r * 0.46).toFixed(1);
      const hlRx = (b.r * 0.27).toFixed(1);
      const hlRy = (b.r * 0.13).toFixed(1);
      const hlRot = (keyDeg + 90).toFixed(1);

      const bnX = (b.cx + rux * b.r * 0.56).toFixed(1);
      const bnY = (b.cy + ruy * b.r * 0.56).toFixed(1);
      const bnRx = (b.r * 0.22).toFixed(1);
      const bnRy = (b.r * 0.09).toFixed(1);
      const bnRot = (bounceDeg + 90).toFixed(1);

      const sw = Math.max(1.15, b.r * 0.088).toFixed(2);
      shapes +=
        '<g>' +
          '<circle cx="' + b.cx + '" cy="' + b.cy + '" r="' + (b.r * 1.03).toFixed(1) + '" fill="url(#' + fillId + ')" filter="url(#bub_soft_f_' + uid + ')"/>' +
          '<circle cx="' + b.cx + '" cy="' + b.cy + '" r="' + b.r + '" fill="none" stroke="url(#' + rimId + ')" stroke-width="' + sw + '" filter="url(#bub_rim_f_' + uid + ')"/>' +
          '<ellipse cx="' + hlX + '" cy="' + hlY + '" rx="' + hlRx + '" ry="' + hlRy + '" transform="rotate(' + hlRot + ' ' + hlX + ' ' + hlY + ')" fill="#ffffff" fill-opacity="' + (0.84 * atten).toFixed(2) + '" filter="url(#bub_hl_f_' + uid + ')"/>' +
          '<ellipse cx="' + bnX + '" cy="' + bnY + '" rx="' + bnRx + '" ry="' + bnRy + '" transform="rotate(' + bnRot + ' ' + bnX + ' ' + bnY + ')" fill="#9e9fe6" fill-opacity="0.46" filter="url(#bub_rim_f_' + uid + ')"/>' +
        '</g>';
    }
    return { defs: defs, shapes: shapes };
  }

  const STANDBY_BIND_KEYS = new Set([
    'clock', 'clockHm', 'clockSec', 'date', 'weekday',
    'state', 'stateRaw', 'asleep', 'connected', 'temp', 'waterMm'
  ]);

  const STANDBY_SHIFTS = [
    [0, 0], [2, 0], [2, 2], [0, 2], [-2, 0], [-2, -2], [0, -2], [2, -2]
  ];

  function buildStandbySvg(skinId, uid) {
    const id = Object.prototype.hasOwnProperty.call(STANDBY_PALETTES, skinId) ? skinId : 'default';
    const cp = 'sbcp_' + uid;
    if (id === 'default') {
      return '<svg viewBox="155 305 715 415" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<clipPath id="' + cp + '"><path d="' + STANDBY_HEC_PATH + '"/></clipPath>' +
          '<linearGradient id="sbg_' + uid + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#fff4e4"/>' +
            '<stop offset="18%" stop-color="#f6b97c"/>' +
            '<stop offset="44%" stop-color="#e8833a"/>' +
            '<stop offset="56%" stop-color="#ffd5a8"/>' +
            '<stop offset="76%" stop-color="#9e4d18"/>' +
            '<stop offset="100%" stop-color="#f09c5a"/>' +
          '</linearGradient>' +
          '<linearGradient id="sbsw_' + uid + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>' +
            '<stop offset="38%" stop-color="#fff4e6" stop-opacity="0.22"/>' +
            '<stop offset="50%" stop-color="#ffffff" stop-opacity="0.82"/>' +
            '<stop offset="62%" stop-color="#fff4e6" stop-opacity="0.22"/>' +
            '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
          '</linearGradient>' +
          '<filter id="sbbr_' + uid + '" x="-15%" y="-15%" width="130%" height="130%">' +
            '<feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#e8833a" flood-opacity="0.28"/>' +
          '</filter>' +
          '<pattern id="sbpat_' + uid + '" width="40" height="4" patternUnits="userSpaceOnUse">' +
            '<line x1="0" y1="1" x2="40" y2="1" stroke="#ffffff" stroke-opacity="0.10" stroke-width="1"/>' +
            '<line x1="0" y1="3" x2="40" y2="3" stroke="#000000" stroke-opacity="0.16" stroke-width="1"/>' +
          '</pattern>' +
        '</defs>' +
        '<g filter="url(#sbbr_' + uid + ')">' +
          '<path d="' + STANDBY_HEC_PATH + '" fill="url(#sbg_' + uid + ')" stroke="#ffe0bc" stroke-opacity="0.58" stroke-width="3" stroke-linejoin="round"/>' +
          '<g clip-path="url(#' + cp + ')">' +
            '<rect x="155" y="305" width="715" height="415" fill="url(#sbpat_' + uid + ')"/>' +
            '<g class="sheen-sweep"><polygon points="240,280 410,280 270,740 100,740" fill="url(#sbsw_' + uid + ')"/></g>' +
          '</g>' +
        '</g>' +
      '</svg>';
    }
    if (id === 'light') {
      return '<svg viewBox="155 305 715 415" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<clipPath id="' + cp + '"><path d="' + STANDBY_HEC_PATH + '"/></clipPath>' +
          '<linearGradient id="sbg_' + uid + '" x1="0%" y1="0%" x2="100%" y2="85%">' +
            '<stop offset="0%" stop-color="#f8fafc"/>' +
            '<stop offset="35%" stop-color="#dbe4ef"/>' +
            '<stop offset="68%" stop-color="#94a3b8"/>' +
            '<stop offset="100%" stop-color="#eef2f7"/>' +
          '</linearGradient>' +
          '<radialGradient id="sbink_' + uid + '" cx="48%" cy="52%" r="55%">' +
            '<stop offset="0%" stop-color="#93c5fd" stop-opacity="0.18"/>' +
            '<stop offset="60%" stop-color="#e2e8f0" stop-opacity="0.06"/>' +
            '<stop offset="100%" stop-color="#000000" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<filter id="sbf_' + uid + '" x="-10%" y="-10%" width="120%" height="120%">' +
            '<feTurbulence type="fractalNoise" baseFrequency="0.025 0.08" numOctaves="3" seed="7" result="noise"/>' +
            '<feDisplacementMap in="SourceGraphic" in2="noise" scale="11" xChannelSelector="R" yChannelSelector="G"/>' +
          '</filter>' +
        '</defs>' +
        '<ellipse cx="515" cy="512" rx="340" ry="155" fill="url(#sbink_' + uid + ')"/>' +
        '<g filter="url(#sbf_' + uid + ')">' +
          '<path d="' + STANDBY_HEC_PATH + '" fill="url(#sbg_' + uid + ')"/>' +
          '<g clip-path="url(#' + cp + ')">' +
            '<path d="M160 440 Q420 400 860 455" stroke="#000000" stroke-opacity="0.28" stroke-width="12" fill="none"/>' +
            '<path d="M170 575 Q520 615 860 548" stroke="#000000" stroke-opacity="0.22" stroke-width="8" fill="none"/>' +
            '<path d="M180 378 Q490 360 850 405" stroke="#ffffff" stroke-opacity="0.32" stroke-width="5" fill="none"/>' +
          '</g>' +
        '</g>' +
      '</svg>';
    }
    if (id === 'oled') {
      return '<svg viewBox="155 305 715 415" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<linearGradient id="sbg_' + uid + '" x1="0%" y1="0%" x2="8%" y2="100%">' +
            '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.30"/>' +
            '<stop offset="32%" stop-color="#bae6fd" stop-opacity="0.14"/>' +
            '<stop offset="68%" stop-color="#0f172a" stop-opacity="0.58"/>' +
            '<stop offset="100%" stop-color="#e2e8f0" stop-opacity="0.20"/>' +
          '</linearGradient>' +
          '<linearGradient id="sbrim_' + uid + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#ffffff"/>' +
            '<stop offset="38%" stop-color="#7dd3fc"/>' +
            '<stop offset="72%" stop-color="#cbd5e1" stop-opacity="0.78"/>' +
            '<stop offset="100%" stop-color="#f59e0b"/>' +
          '</linearGradient>' +
          '<filter id="sbf_' + uid + '" x="-15%" y="-15%" width="130%" height="130%">' +
            '<feDropShadow dx="0" dy="0" stdDeviation="11" flood-color="#7dd3fc" flood-opacity="0.30"/>' +
          '</filter>' +
        '</defs>' +
        '<g filter="url(#sbf_' + uid + ')">' +
          '<path d="' + STANDBY_HEC_PATH + '" fill="url(#sbg_' + uid + ')" stroke="url(#sbrim_' + uid + ')" stroke-width="5.5" stroke-linejoin="round"/>' +
        '</g>' +
      '</svg>';
    }
    if (id === 'barista') {
      return '<svg viewBox="155 305 715 415" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<clipPath id="' + cp + '"><path d="' + STANDBY_HEC_PATH + '"/></clipPath>' +
          '<linearGradient id="sbg_' + uid + '" x1="12%" y1="0%" x2="88%" y2="100%">' +
            '<stop offset="0%" stop-color="#fff5d6"/>' +
            '<stop offset="22%" stop-color="#f2c464"/>' +
            '<stop offset="46%" stop-color="#b97822"/>' +
            '<stop offset="62%" stop-color="#ffe7a8"/>' +
            '<stop offset="82%" stop-color="#7c4a12"/>' +
            '<stop offset="100%" stop-color="#e6ad45"/>' +
          '</linearGradient>' +
          '<linearGradient id="sbrim_' + uid + '" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#fff7de" stop-opacity="0.9"/>' +
            '<stop offset="100%" stop-color="#6b3e0d" stop-opacity="0.8"/>' +
          '</linearGradient>' +
          '<linearGradient id="sbsoft_' + uid + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#fff9e8" stop-opacity="0.22"/>' +
            '<stop offset="45%" stop-color="#fff9e8" stop-opacity="0"/>' +
            '<stop offset="70%" stop-color="#fff9e8" stop-opacity="0.14"/>' +
            '<stop offset="100%" stop-color="#fff9e8" stop-opacity="0"/>' +
          '</linearGradient>' +
          '<pattern id="sbpat_' + uid + '" width="60" height="5" patternUnits="userSpaceOnUse">' +
            '<line x1="0" y1="2" x2="60" y2="2" stroke="#fff8e0" stroke-opacity="0.13" stroke-width="1"/>' +
            '<line x1="0" y1="4" x2="60" y2="4" stroke="#2c1604" stroke-opacity="0.22" stroke-width="1"/>' +
          '</pattern>' +
          '<filter id="sbf_' + uid + '" x="-15%" y="-15%" width="130%" height="130%">' +
            '<feDropShadow dx="0" dy="16" stdDeviation="18" flood-color="#d99a32" flood-opacity="0.30"/>' +
          '</filter>' +
        '</defs>' +
        '<g filter="url(#sbf_' + uid + ')">' +
          '<path d="' + STANDBY_HEC_PATH + '" transform="translate(0,7)" fill="#4d2c0a" opacity="0.85"/>' +
          '<path d="' + STANDBY_HEC_PATH + '" fill="url(#sbg_' + uid + ')" stroke="url(#sbrim_' + uid + ')" stroke-width="3.5" stroke-linejoin="round"/>' +
          '<g clip-path="url(#' + cp + ')">' +
            '<rect x="155" y="305" width="715" height="415" fill="url(#sbpat_' + uid + ')"/>' +
            '<rect x="155" y="305" width="715" height="415" fill="url(#sbsoft_' + uid + ')"/>' +
          '</g>' +
        '</g>' +
      '</svg>';
    }
    const bub = buildRoseBubbles(uid);
    return '<svg viewBox="135 285 755 455" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<clipPath id="' + cp + '"><path d="' + STANDBY_HEC_PATH + '"/></clipPath>' +
        '<linearGradient id="g_' + uid + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
          '<stop offset="0%" stop-color="#c3c4f5"/>' +
          '<stop offset="28%" stop-color="#8788d4"/>' +
          '<stop offset="58%" stop-color="#5a5b9f"/>' +
          '<stop offset="84%" stop-color="#3f407a"/>' +
          '<stop offset="100%" stop-color="#7677c4"/>' +
        '</linearGradient>' +
        '<linearGradient id="sbgl_' + uid + '" x1="0%" y1="0%" x2="35%" y2="100%">' +
          '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.42"/>' +
          '<stop offset="46%" stop-color="#ffffff" stop-opacity="0.04"/>' +
          '<stop offset="100%" stop-color="#5a5b9f" stop-opacity="0.22"/>' +
        '</linearGradient>' +
        '<linearGradient id="sbrim_' + uid + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
          '<stop offset="0%" stop-color="#e5e6ff"/>' +
          '<stop offset="52%" stop-color="#9e9fe6"/>' +
          '<stop offset="100%" stop-color="#5a5b9f"/>' +
        '</linearGradient>' +
        '<filter id="sbf_' + uid + '" x="-20%" y="-20%" width="140%" height="140%">' +
          '<feDropShadow dx="0" dy="0" stdDeviation="18" flood-color="#5a5b9f" flood-opacity="0.68"/>' +
          '<feDropShadow dx="0" dy="0" stdDeviation="7" flood-color="#9e9fe6" flood-opacity="0.32"/>' +
        '</filter>' +
        '<filter id="bub_soft_f_' + uid + '" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="0.95"/></filter>' +
        '<filter id="bub_rim_f_' + uid + '" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="0.65"/></filter>' +
        '<filter id="bub_hl_f_' + uid + '" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="0.45"/></filter>' +
        bub.defs +
      '</defs>' +
      '<g filter="url(#sbf_' + uid + ')">' +
        '<path d="' + STANDBY_HEC_PATH + '" fill="url(#g_' + uid + ')" stroke="url(#sbrim_' + uid + ')" stroke-width="4" stroke-linejoin="round"/>' +
        '<g clip-path="url(#' + cp + ')">' +
          '<rect x="155" y="305" width="715" height="415" fill="url(#sbgl_' + uid + ')"/>' +
        '</g>' +
      '</g>' +
      '<g>' + bub.shapes + '</g>' +
    '</svg>';
  }

  function isStandbyEn() {
    if (window.HxLang && typeof window.HxLang.isEn === 'function') return !!window.HxLang.isEn();
    return !!(document.documentElement && /^en/i.test(document.documentElement.lang || ''));
  }

  function formatStandbyClock(now) {
    const d = now || new Date();
    const pad = (n) => (n < 10 ? '0' : '') + n;
    const hh = pad(d.getHours());
    const mm = pad(d.getMinutes());
    const ss = pad(d.getSeconds());
    const en = isStandbyEn();
    const wk = en
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]
      : ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    const dateStr = en
      ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getDate()
      : (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return {
      hh: hh, mm: mm, ss: ss,
      clock: hh + ':' + mm + ':' + ss,
      clockHm: hh + ':' + mm,
      clockSec: ss,
      date: dateStr,
      weekday: wk,
      dateLine: dateStr + ' · ' + wk
    };
  }

  function sanitizeStandbyHtml(html) {
    const frag = sanitizeHomeHtml(html);
    if (frag && frag.querySelectorAll) {
      frag.querySelectorAll('[data-hec-slot]').forEach(function (el) { el.removeAttribute('data-hec-slot'); });
      frag.querySelectorAll('[data-hec-action]').forEach(function (el) { el.removeAttribute('data-hec-action'); });
    }
    return frag;
  }

  // 安全消毒：禁止皮肤 HTML 执行任何脚本、SVG/MathML/SMIL 绕过或 DOM ID 劫持，防触碰 window.HxBridge
  const BLOCKED_TAGS = new Set([
    'SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'STYLE', 'META', 'BASE', 'FORM', 'NOSCRIPT', 'TEMPLATE',
    'SVG', 'MATH', 'FOREIGNOBJECT', 'SET', 'ANIMATE', 'ANIMATEMOTION', 'ANIMATETRANSFORM', 'USE', 'FEIMAGE'
  ]);
  const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster']);

  function isSafeSkinUrl(raw) {
    const cleaned = String(raw || '').replace(/[\u0000-\u0020]+/g, '');
    if (!cleaned) return true;
    if (/^https?:\/\//i.test(cleaned)) return true;
    if (cleaned.startsWith('//')) return false;
    const head = cleaned.split(/[/?#]/)[0];
    return head.indexOf(':') < 0;
  }

  function sanitizeNode(node) {
    const children = Array.prototype.slice.call(node.childNodes || []);
    for (let i = 0; i < children.length; i++) {
      const ch = children[i];
      if (ch.nodeType === 1) {
        if (BLOCKED_TAGS.has(ch.tagName.toUpperCase())) {
          ch.remove();
          continue;
        }
        const attrs = Array.prototype.slice.call(ch.attributes || []);
        for (let j = 0; j < attrs.length; j++) {
          const name = attrs[j].name.toLowerCase();
          const val = String(attrs[j].value || '');
          if (name.startsWith('on') || name === 'id' || name === 'srcdoc') {
            ch.removeAttribute(attrs[j].name);
          } else if (URL_ATTRS.has(name) && !isSafeSkinUrl(val)) {
            ch.removeAttribute(attrs[j].name);
          }
        }
        sanitizeNode(ch);
      } else if (ch.nodeType === 8) {
        ch.remove();
      }
    }
  }

  function sanitizeHomeHtml(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    sanitizeNode(doc.body);
    const frag = document.createDocumentFragment();
    while (doc.body.firstChild) frag.appendChild(document.adoptNode(doc.body.firstChild));
    return frag;
  }

  // 可迁入自定义首页的宿主复合节点（保留原有 Canvas 与事件监听）
  const SLOT_GROUPS = {
    charts: ['boxFlow', 'boxPress', 'boxMerge'],
    takeover: ['takeoverBanner'],
    grinder: ['cardGrinder'],
    bean: ['cardBean']
  };
  const slotAnchors = new Map();

  function rememberAnchor(el) {
    if (!el || slotAnchors.has(el.id)) return;
    const anchor = document.createComment('hec-slot-' + el.id);
    if (el.parentNode) el.parentNode.insertBefore(anchor, el);
    slotAnchors.set(el.id, anchor);
  }

  function restoreSlots() {
    slotAnchors.forEach(function (anchor, id) {
      const el = document.getElementById(id);
      if (el && anchor.parentNode && el.parentNode !== anchor.parentNode) {
        anchor.parentNode.insertBefore(el, anchor.nextSibling);
      }
    });
  }

  function mountSlots(host) {
    if (!host) return;
    Object.keys(SLOT_GROUPS).forEach(function (slotName) {
      const target = host.querySelector('[data-hec-slot="' + slotName + '"]');
      if (!target) return;
      SLOT_GROUPS[slotName].forEach(function (id) {
        const el = document.getElementById(id);
        if (!el) return;
        rememberAnchor(el);
        target.appendChild(el);
      });
    });
  }

  let curId = 'default';
  let importCb = null;
  let bootSafe = false;
  let bootTimer = 0;
  let homeActive = false;
  let homeLoadedFor = '';
  let homeLoadSeq = 0;
  let controlMode = true;
  let actionsMap = {};
  let i18nTranslator = null;
  let bindCache = Object.create(null);
  let cachedBinds = [], cachedShows = [], cachedHides = [];
  let lastState = null;
  let delegated = false;
  let standbyVisible = false;
  let standbyCustomActive = false;
  let standbyLoadSeq = 0;
  let standbySvgSeq = 0;
  let standbyClockTimer = 0;
  let standbyShiftTimer = 0;
  let standbyShiftIdx = 0;
  let standbyTapArmed = false;
  let standbyDelegated = false;
  let standbyBinds = [];
  function refreshDomCaches(host) {
    if (!host) { cachedBinds = []; cachedShows = []; cachedHides = []; return; }
    cachedBinds = Array.prototype.slice.call(host.querySelectorAll('[data-hec-bind]'));
    cachedShows = Array.prototype.slice.call(host.querySelectorAll('[data-hec-show]'));
    cachedHides = Array.prototype.slice.call(host.querySelectorAll('[data-hec-hide]'));
  }

  const SAFE_CSS_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+|\.\d+))?\s*\))$/;
  function safeCanvasColor(v, fb) {
    return (typeof v === 'string' && SAFE_CSS_COLOR_RE.test(v.trim())) ? v.trim() : fb;
  }

  function mergeCanvas(over) {
    if (!over || typeof over !== 'object') return DEFAULT_CANVAS;
    const out = {};
    for (const k of Object.keys(DEFAULT_CANVAS)) {
      if (k === 'phasePill') {
        const pp = {};
        const src = (over.phasePill && typeof over.phasePill === 'object') ? over.phasePill : {};
        for (const pk of Object.keys(DEFAULT_CANVAS.phasePill)) {
          const defPair = DEFAULT_CANVAS.phasePill[pk];
          const ovPair = Array.isArray(src[pk]) ? src[pk] : [];
          pp[pk] = [safeCanvasColor(ovPair[0], defPair[0]), safeCanvasColor(ovPair[1], defPair[1])];
        }
        out.phasePill = pp;
      } else {
        out[k] = safeCanvasColor(over[k], DEFAULT_CANVAS[k]);
      }
    }
    return out;
  }

  function setStylesheet(id, href) {
    let link = document.getElementById(id);
    if (href) {
      if (!link) {
        link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        document.head.appendChild(link);
      }
      if (link.getAttribute('href') !== href) link.setAttribute('href', href);
    } else if (link) {
      link.remove();
    }
  }

  function ensureDelegation(host) {
    if (delegated || !host) return;
    delegated = true;
    host.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-hec-action]');
      if (!btn || !host.contains(btn)) return;
      const act = btn.getAttribute('data-hec-action');
      const fn = actionsMap[act];
      if (typeof fn === 'function') fn(btn, e);
    });
  }

  function applyI18nToHost(host) {
    if (!host || typeof i18nTranslator !== 'function') return;
    host.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = i18nTranslator(el.getAttribute('data-i18n'));
    });
    host.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      el.title = i18nTranslator(el.getAttribute('data-i18n-title'));
    });
  }

  function applyVisibility() {
    const host = document.getElementById('skinHome');
    const customOn = !!(homeActive && controlMode && host);
    if (document.body) document.body.classList.toggle('skin-custom-home', customOn);
    if (host) host.hidden = !customOn;
    const ca = document.getElementById('controlAside');
    const cv = document.getElementById('controlView');
    const st = document.getElementById('sideToggle');
    if (controlMode) {
      if (ca) ca.hidden = customOn;
      if (cv) cv.hidden = customOn;
      if (st) st.hidden = customOn;
    }
  }

  function dispatchHomeLayoutChange() {
    try {
      window.dispatchEvent(new CustomEvent('hechomelayoutchange', {
        detail: { id: curId, custom: homeActive }
      }));
    } catch (_) {}
  }

  function syncHomeLayout() {
    const host = document.getElementById('skinHome');
    if (!host) return; // <head> 阶段 DOM 未就绪，DOMContentLoaded 后会自动再调
    ensureDelegation(host);
    const skin = SKINS[curId] || SKINS.default;
    const seq = ++homeLoadSeq;

    if (!skin.homeHtml) {
      restoreSlots();
      host.innerHTML = '';
      host.removeAttribute('style');
      homeActive = false;
      homeLoadedFor = '';
      bindCache = Object.create(null);
      refreshDomCaches(null);
      setStylesheet('hecSkinHomeCss', '');
      applyVisibility();
      dispatchHomeLayoutChange();
      return;
    }

    setStylesheet('hecSkinHomeCss', assetUrl(skin.homeCss));
    if (homeActive && homeLoadedFor === skin.homeHtml) {
      mountSlots(host);
      applyVisibility();
      if (lastState) publish(lastState);
      dispatchHomeLayoutChange();
      return;
    }

    fetch(assetUrl(skin.homeHtml), { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .then(function (html) {
        if (seq !== homeLoadSeq) return;
        restoreSlots();
        host.innerHTML = '';
        host.appendChild(sanitizeHomeHtml(html));
        mountSlots(host);
        homeActive = true;
        homeLoadedFor = skin.homeHtml;
        bindCache = Object.create(null);
        refreshDomCaches(host);
        applyI18nToHost(host);
        applyVisibility();
        if (lastState) publish(lastState);
        dispatchHomeLayoutChange();
      })
      .catch(function (err) {
        if (seq !== homeLoadSeq) return;
        console.warn('[HecSkin] homeHtml load failed, fallback to default layout:', err);
        restoreSlots();
        host.innerHTML = '';
        host.removeAttribute('style');
        homeActive = false;
        homeLoadedFor = '';
        bindCache = Object.create(null);
        refreshDomCaches(null);
        setStylesheet('hecSkinHomeCss', '');
        applyVisibility();
        dispatchHomeLayoutChange();
      });
  }

  function standbyDimBridge(on) {
    try { if (window.HxBridge && window.HxBridge.setStandbyDim) window.HxBridge.setStandbyDim(!!on); } catch (_) {}
  }

  function installStandbyClickShield() {
    const exitAt = Date.now();
    const shield = function (ev) {
      if (Date.now() - exitAt < 450) {
        if (ev.preventDefault) ev.preventDefault();
        if (ev.stopPropagation) ev.stopPropagation();
      }
    };
    document.addEventListener('click', shield, true);
    setTimeout(function () {
      document.removeEventListener('click', shield, true);
    }, 480);
  }

  function ensureStandbyDelegation(host) {
    if (standbyDelegated || !host) return;
    standbyDelegated = true;
    const consume = function (e) {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
    };
    host.addEventListener('pointerdown', function (e) {
      if (!standbyVisible) return;
      consume(e);
      standbyTapArmed = true;
    }, true);
    host.addEventListener('pointerup', function (e) {
      if (!standbyVisible) return;
      consume(e);
      if (standbyTapArmed) {
        standbyTapArmed = false;
        installStandbyClickShield();
        setStandbyVisible(false);
      }
    }, true);
    host.addEventListener('pointercancel', function () {
      standbyTapArmed = false;
    }, true);
    host.addEventListener('click', function (e) {
      if (!standbyVisible) return;
      consume(e);
      standbyTapArmed = false;
      setStandbyVisible(false);
    }, true);
  }

  function updateStandbyClock() {
    if (!standbyVisible) return;
    const host = document.getElementById('skinStandby');
    if (!host) return;
    const clk = formatStandbyClock(new Date());
    if (!standbyCustomActive) {
      const skin = SKINS[curId] || SKINS.default;
      const pal = Object.prototype.hasOwnProperty.call(STANDBY_PALETTES, skin.id)
        ? STANDBY_PALETTES[skin.id] : STANDBY_PALETTES.default;
      const timeEl = host.querySelector('.clk-time');
      const dateEl = host.querySelector('.clk-date');
      if (timeEl) {
        const sepStyle = pal.glassClock ? '' : ' style="color:' + pal.colon + '"';
        const html = '<span class="clk-part">' + clk.hh + '</span>' +
          '<span class="clk-sep" aria-hidden="true"' + sepStyle + '><i></i><i></i></span>' +
          '<span class="clk-part">' + clk.mm + '</span>';
        if (timeEl._hecLastVal !== html) {
          timeEl._hecLastVal = html;
          timeEl.innerHTML = html;
        }
      }
      if (dateEl && dateEl.textContent !== clk.dateLine) {
        dateEl.textContent = clk.dateLine;
      }
    } else {
      publishStandbyState(clk);
    }
  }

  function publishStandbyState(clkObj) {
    if (!standbyVisible || !standbyCustomActive || !standbyBinds.length) return;
    const clk = clkObj || formatStandbyClock(new Date());
    const st = lastState || {};
    const data = {
      clock: clk.clock,
      clockHm: clk.clockHm,
      clockSec: clk.clockSec,
      date: clk.date,
      weekday: clk.weekday,
      state: st.state,
      stateRaw: st.stateRaw,
      asleep: st.asleep,
      connected: st.connected,
      temp: st.temp,
      waterMm: st.waterMm
    };
    for (let i = 0; i < standbyBinds.length; i++) {
      const el = standbyBinds[i];
      const key = el.getAttribute('data-hec-bind');
      if (!STANDBY_BIND_KEYS.has(key)) continue;
      const val = data[key] == null ? '—' : String(data[key]);
      if (el._hecLastVal !== val) {
        el._hecLastVal = val;
        el.textContent = val;
      }
    }
  }

  function applyStandbyShift(reset) {
    const host = document.getElementById('skinStandby');
    if (!host) return;
    const inner = host.querySelector('.skin-standby-inner');
    if (!inner) return;
    if (reset) {
      standbyShiftIdx = 0;
      inner.style.transform = 'translate3d(0px, 0px, 0px)';
      return;
    }
    standbyShiftIdx = (standbyShiftIdx + 1) % STANDBY_SHIFTS.length;
    const pair = STANDBY_SHIFTS[standbyShiftIdx];
    inner.style.transform = 'translate3d(' + pair[0] + 'px, ' + pair[1] + 'px, 0px)';
  }

  function stopStandbyTimers() {
    if (standbyClockTimer) { clearInterval(standbyClockTimer); standbyClockTimer = 0; }
    if (standbyShiftTimer) { clearInterval(standbyShiftTimer); standbyShiftTimer = 0; }
  }

  function startStandbyTimers() {
    stopStandbyTimers();
    updateStandbyClock();
    standbyClockTimer = setInterval(updateStandbyClock, 1000);
    standbyShiftTimer = setInterval(function () { applyStandbyShift(false); }, 60000);
  }

  function renderBuiltinStandby(host) {
    const skin = SKINS[curId] || SKINS.default;
    const palKey = Object.prototype.hasOwnProperty.call(STANDBY_PALETTES, skin.id) ? skin.id : 'default';
    const pal = STANDBY_PALETTES[palKey];
    const clk = formatStandbyClock(new Date());
    setStylesheet('hecSkinStandbyCss', '');
    standbyCustomActive = false;
    standbyBinds = [];
    standbySvgSeq++;
    host.setAttribute('data-standby-skin', palKey);
    host.setAttribute('data-standby-custom', '0');
    const glassCls = pal.glassClock ? ' glass-white' : '';
    const sepStyle = pal.glassClock ? '' : ' style="color:' + pal.colon + '"';
    host.innerHTML =
      '<div class="skin-standby-inner">' +
        '<div class="skin-standby-logo">' + buildStandbySvg(palKey, palKey + '_' + standbySvgSeq) + '</div>' +
        '<div class="skin-standby-clock-row">' +
          '<div class="clk-time' + glassCls + '" style="color:' + pal.clock + '">' +
            '<span class="clk-part">' + clk.hh + '</span>' +
            '<span class="clk-sep" aria-hidden="true"' + sepStyle + '><i></i><i></i></span>' +
            '<span class="clk-part">' + clk.mm + '</span>' +
          '</div>' +
          '<div class="clk-date' + glassCls + '" style="color:' + pal.date + '">' + clk.dateLine + '</div>' +
        '</div>' +
      '</div>';
    applyStandbyShift(true);
  }

  function syncStandbyContent() {
    const host = document.getElementById('skinStandby');
    if (!host) return;
    ensureStandbyDelegation(host);
    const seq = ++standbyLoadSeq;
    const skin = SKINS[curId] || SKINS.default;
    if (!standbyVisible) {
      setStylesheet('hecSkinStandbyCss', '');
      return;
    }
    if (!skin.standbyHtml) {
      renderBuiltinStandby(host);
      return;
    }
    setStylesheet('hecSkinStandbyCss', assetUrl(skin.standbyCss));
    fetch(assetUrl(skin.standbyHtml), { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .then(function (html) {
        if (seq !== standbyLoadSeq || !standbyVisible) return;
        const frag = sanitizeStandbyHtml(html);
        const hasNodes = frag && frag.childNodes && frag.childNodes.length > 0;
        const hasContent = hasNodes && ((frag.querySelector && frag.querySelector('*')) || (frag.textContent && frag.textContent.trim()));
        if (!hasContent) {
          console.warn('[HecSkin] standbyHtml empty after sanitize, fallback to built-in standby');
          renderBuiltinStandby(host);
          return;
        }
        host.setAttribute('data-standby-skin', skin.id);
        host.setAttribute('data-standby-custom', '1');
        host.innerHTML = '';
        const inner = document.createElement('div');
        inner.className = 'skin-standby-inner';
        const wrap = document.createElement('div');
        wrap.className = 'skin-standby-custom';
        wrap.appendChild(frag);
        inner.appendChild(wrap);
        host.appendChild(inner);
        standbyCustomActive = true;
        standbyBinds = Array.prototype.slice.call(wrap.querySelectorAll('[data-hec-bind]'))
          .filter(function (el) { return STANDBY_BIND_KEYS.has(el.getAttribute('data-hec-bind')); });
        applyI18nToHost(wrap);
        applyStandbyShift(true);
        publishStandbyState();
      })
      .catch(function (err) {
        if (seq !== standbyLoadSeq || !standbyVisible) return;
        console.warn('[HecSkin] standbyHtml load failed, fallback to built-in standby:', err);
        renderBuiltinStandby(host);
      });
  }

  function setStandbyVisible(on) {
    const next = !!on;
    const host = document.getElementById('skinStandby');
    if (next === standbyVisible) {
      if (next && host) host.hidden = false;
      return standbyVisible;
    }
    standbyVisible = next;
    standbyTapArmed = false;
    if (host) {
      ensureStandbyDelegation(host);
      host.hidden = !next;
    }
    if (next) {
      syncStandbyContent();
      startStandbyTimers();
      standbyDimBridge(true);
    } else {
      standbyLoadSeq++;
      stopStandbyTimers();
      applyStandbyShift(true);
      setStylesheet('hecSkinStandbyCss', '');
      standbyCustomActive = false;
      standbyBinds = [];
      if (host) host.innerHTML = '';
      standbyDimBridge(false);
    }
    try {
      window.dispatchEvent(new CustomEvent('hecstandbychange', { detail: { visible: next, id: curId } }));
    } catch (_) {}
    return standbyVisible;
  }

  function publish(state) {
    lastState = state;
    if (standbyVisible && standbyCustomActive) publishStandbyState();
    if (!homeActive || !state) return;
    const host = document.getElementById('skinHome');
    if (!host) return;

    // 根状态属性（便于皮肤 CSS 按机态/连接/HX 切换配色）
    const attrs = {
      'data-hec-state': state.stateRaw || 'idle',
      'data-hec-conn': state.connState || 'idle',
      'data-hec-hx': state.isHx ? '1' : '0',
      'data-hec-extracting': state.extracting ? '1' : '0',
      'data-hec-locked': state.locked ? '1' : '0',
      'data-hec-weight-locked': (state.locked || state.isHx) ? '1' : '0',
      'data-hec-asleep': state.asleep ? '1' : '0',
      'data-hec-equip': state.equipOn ? '1' : '0',
      'data-hec-active-fav': state.activeFav ? String(state.activeFav) : '0',
      'data-hec-fav1-empty': state.fav1Empty ? '1' : '0',
      'data-hec-fav2-empty': state.fav2Empty ? '1' : '0'
    };
    Object.keys(attrs).forEach(function (k) {
      const ck = 'attr:' + k;
      if (bindCache[ck] !== attrs[k]) {
        bindCache[ck] = attrs[k];
        host.setAttribute(k, attrs[k]);
      }
    });

    // 数值型 CSS 自定义属性（供纯 CSS 指针表盘与进度条使用）
    if (bindCache['var:--hec-num-ready'] !== '1') {
      bindCache['var:--hec-num-ready'] = '1';
      host.style.setProperty('--hec-num-ready', '1');
    }
    const numMap = [
      ['pressure', '--hec-num-pressure'],
      ['mflow', '--hec-num-mflow'],
      ['flow', '--hec-num-flow'],
      ['temp', '--hec-num-temp'],
      ['weight', '--hec-num-weight'],
      ['targetWeight', '--hec-num-target-weight'],
      ['targetTemp', '--hec-num-target-temp']
    ];
    for (let i = 0; i < numMap.length; i++) {
      const key = numMap[i][0], cssVar = numMap[i][1];
      const n = parseFloat(state[key]);
      const val = Number.isFinite(n) ? String(n) : '';
      const ck = 'var:' + cssVar;
      if (bindCache[ck] !== val) {
        bindCache[ck] = val;
        if (val) host.style.setProperty(cssVar, val);
        else host.style.removeProperty(cssVar);
      }
    }

    // 文本数据绑定
    for (let i = 0; i < cachedBinds.length; i++) {
      const el = cachedBinds[i];
      const key = el.getAttribute('data-hec-bind');
      if (!Object.prototype.hasOwnProperty.call(state, key)) continue;
      const val = state[key] == null ? '—' : String(state[key]);
      if (el._hecLastVal !== val) {
        el._hecLastVal = val;
        el.textContent = val;
      }
    }

    // 显隐绑定
    for (let i = 0; i < cachedShows.length; i++) {
      const el = cachedShows[i];
      const flag = !!state[el.getAttribute('data-hec-show')];
      if (el.hidden === flag) el.hidden = !flag;
    }
    for (let i = 0; i < cachedHides.length; i++) {
      const el = cachedHides[i];
      const flag = !!state[el.getAttribute('data-hec-hide')];
      if (el.hidden !== flag) el.hidden = flag;
    }
  }

  function apply(id, persist) {
    const skin = (typeof id === 'string' && !FORBIDDEN_SKIN_IDS.has(id) && Object.prototype.hasOwnProperty.call(SKINS, id)) ? SKINS[id] : SKINS.default;
    curId = skin.id;
    const root = document.documentElement;
    root.dataset.skin = skin.id;
    root.style.colorScheme = skin.colorScheme || 'dark';

    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc && skin.themeColor) tc.setAttribute('content', skin.themeColor);

    setStylesheet('hecSkinCss', assetUrl(skin.themeCss));

    window.HecTheme = mergeCanvas(skin.canvas);

    if (window.__hecViewport && typeof window.__hecViewport.setDesign === 'function') {
      window.__hecViewport.setDesign(skin.designW || skin.designWidth || 1280, skin.designH || skin.designHeight || 800);
    }

    if (persist !== false) {
      try { localStorage.setItem(STORAGE_KEY, skin.id); } catch (_) {}
    }

    try {
      if (window.HxBridge && typeof window.HxBridge.setActiveSkin === 'function') {
        window.HxBridge.setActiveSkin(skin.id);
      }
    } catch (_) {}

    syncHomeLayout();
    if (standbyVisible) syncStandbyContent();

    try {
      window.dispatchEvent(new CustomEvent('hecskinchange', { detail: skin }));
    } catch (_) {}
    return skin;
  }

  function loadExternalSkins() {
    Object.keys(SKINS).forEach(function (k) {
      if (!BUILTIN_IDS.has(k)) delete SKINS[k];
    });
    if (!window.HxBridge || typeof window.HxBridge.listSkins !== 'function') return;
    try {
      const arr = JSON.parse(window.HxBridge.listSkins() || '[]');
      if (!Array.isArray(arr)) return;
      for (let i = 0; i < arr.length; i++) {
        const d = arr[i];
        if (!d || typeof d.id !== 'string' || !d.id || BUILTIN_IDS.has(d.id) || FORBIDDEN_SKIN_IDS.has(d.id)) continue;
        SKINS[d.id] = Object.assign({
          colorScheme: 'dark', themeColor: '#121418', designW: 1280, designH: 800,
          themeCss: '', homeHtml: '', homeCss: '', standbyHtml: '', standbyCss: '', custom: true
        }, d, { custom: true, canvas: mergeCanvas(d.canvas) });
      }
    } catch (_) {}
  }

  function canManageExternal() {
    return !!(window.HxBridge && typeof window.HxBridge.importSkinZip === 'function');
  }

  function canOnlineCatalog() {
    return !!(window.HxBridge && typeof window.HxBridge.fetchSkinCatalog === 'function' && typeof window.HxBridge.installSkinFromUrl === 'function');
  }

  let skinBridgeCbSeq = 0;

  window.__hecSkinImportDone = function (raw) {
    let res = { ok: false, error: 'unknown' };
    try { res = typeof raw === 'string' ? JSON.parse(raw) : (raw || res); } catch (_) {}
    if (res && res.ok && res.id) {
      loadExternalSkins();
      apply(res.id, true);
    }
    const cb = importCb;
    importCb = null;
    if (typeof cb === 'function') cb(res);
  };

  window.HecSkin = {
    list: function () { return Object.keys(SKINS).map(function (k) { return SKINS[k]; }); },
    getId: function () { return curId; },
    get: function () { return SKINS[curId] || SKINS.default; },
    hasHomeLayout: function () { return homeActive; },
    canManageExternal: canManageExternal,
    canOnlineCatalog: canOnlineCatalog,
    refreshExternal: loadExternalSkins,
    fetchCatalog: function (cb) {
      if (!canOnlineCatalog()) {
        if (typeof cb === 'function') cb({ ok: false, error: '仅 APK 环境支持在线皮肤' });
        return;
      }
      const cbName = '__hecSkinCatCb_' + (++skinBridgeCbSeq);
      window[cbName] = function (raw) {
        try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
        let res = { ok: false, error: '解析失败' };
        try { res = typeof raw === 'string' ? JSON.parse(raw) : (raw || res); } catch (_) {}
        if (typeof cb === 'function') cb(res);
      };
      try {
        window.HxBridge.fetchSkinCatalog(cbName);
      } catch (e) {
        try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
        if (typeof cb === 'function') cb({ ok: false, error: String((e && e.message) || e) });
      }
    },
    installRemote: function (item, cb) {
      if (!canOnlineCatalog() || !item) {
        if (typeof cb === 'function') cb({ ok: false, error: '仅 APK 环境支持在线皮肤' });
        return;
      }
      const cbName = '__hecSkinRemCb_' + (++skinBridgeCbSeq);
      window[cbName] = function (raw) {
        try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
        let res = { ok: false, error: 'unknown' };
        try { res = typeof raw === 'string' ? JSON.parse(raw) : (raw || res); } catch (_) {}
        if (res && res.ok && res.id) {
          loadExternalSkins();
          apply(res.id, true);
        }
        if (typeof cb === 'function') cb(res);
      };
      try {
        window.HxBridge.installSkinFromUrl(
          String(item.cfUrl || item.url || ''),
          String(item.githubUrl || ''),
          String(item.sha256 || ''),
          cbName
        );
      } catch (e) {
        try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
        if (typeof cb === 'function') cb({ ok: false, error: String((e && e.message) || e) });
      }
    },
    importZip: function (cb) {
      if (!canManageExternal()) {
        if (typeof cb === 'function') cb({ ok: false, error: '仅 APK 环境支持导入' });
        return;
      }
      importCb = cb || null;
      window.HxBridge.importSkinZip();
    },
    removeExternal: function (id) {
      if (!window.HxBridge || typeof window.HxBridge.deleteSkin !== 'function') {
        return { ok: false, error: '仅 APK 环境支持删除' };
      }
      let res = { ok: false, error: 'unknown' };
      try { res = JSON.parse(window.HxBridge.deleteSkin(id) || '{}'); } catch (_) {}
      if (res && res.ok) {
        loadExternalSkins();
        if (curId === id) apply('default', true);
      }
      return res;
    },
    apply: apply,
    publish: publish,
    setActions: function (map) { actionsMap = map || {}; },
    setControlMode: function (isControl) {
      controlMode = !!isControl;
      if (controlMode && homeActive) {
        const host = document.getElementById('skinHome');
        if (host) mountSlots(host);
      } else if (!controlMode) {
        restoreSlots();
      }
      applyVisibility();
    },
    applyI18n: function (fn) {
      if (typeof fn === 'function') i18nTranslator = fn;
      applyI18nToHost(document.getElementById('skinHome'));
      if (standbyVisible) {
        if (standbyCustomActive) applyI18nToHost(document.getElementById('skinStandby'));
        else updateStandbyClock();
      }
    },
    register: function (def) {
      if (!def || !def.id) return;
      SKINS[def.id] = Object.assign({
        colorScheme: 'dark', themeColor: '#121418', designW: 1280, designH: 800,
        themeCss: '', homeHtml: '', homeCss: '', standbyHtml: '', standbyCss: ''
      }, def, { canvas: mergeCanvas(def.canvas) });
    },
    enterStandby: function () { return setStandbyVisible(true); },
    exitStandby: function () { return setStandbyVisible(false); },
    setStandbyVisible: setStandbyVisible,
    isStandbyVisible: function () { return standbyVisible; },
    refreshStandby: function () { if (standbyVisible) syncStandbyContent(); },
    _sanitizeHomeHtml: sanitizeHomeHtml,
    _sanitizeStandbyHtml: sanitizeStandbyHtml,
    _buildStandbySvg: buildStandbySvg,
    _formatStandbyClock: formatStandbyClock,
    _STANDBY_HEC_PATH: STANDBY_HEC_PATH
  };

  loadExternalSkins();

  let saved = 'default';
  try {
    saved = localStorage.getItem(STORAGE_KEY) || 'default';
    const pending = localStorage.getItem(BOOT_KEY) || '';
    const savedSkin = (typeof saved === 'string' && Object.prototype.hasOwnProperty.call(SKINS, saved)) ? SKINS[saved] : null;
    if (pending && pending === saved && savedSkin && savedSkin.custom) {
      // 上次启动加载该自定义皮肤未通过安全期，自动回退默认皮肤防锁死
      saved = 'default';
      localStorage.setItem(STORAGE_KEY, 'default');
      localStorage.removeItem(BOOT_KEY);
    } else if (savedSkin && savedSkin.custom) {
      localStorage.setItem(BOOT_KEY, saved);
    } else if (pending) {
      localStorage.removeItem(BOOT_KEY);
    }
  } catch (_) {}

  apply(saved, false);

  // 安全期兜底：自定义皮肤启动 3 秒内若发生未捕获异常则自动回退默认
  window.addEventListener('error', function () {
    if (bootSafe) return;
    const sk = SKINS[curId];
    if (sk && sk.custom) {
      try { localStorage.removeItem(BOOT_KEY); } catch (_) {}
      apply('default', true);
    }
  });
  bootTimer = setTimeout(function () {
    bootSafe = true;
    try { localStorage.removeItem(BOOT_KEY); } catch (_) {}
  }, 3000);

  window.addEventListener('hxresume', function () {
    if (standbyVisible) standbyDimBridge(true);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncHomeLayout);
  }
})();
