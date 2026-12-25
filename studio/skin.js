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
      designW: 1280, designH: 800, themeCss: '', homeHtml: '', homeCss: '',
      canvas: DEFAULT_CANVAS
    },
    light: {
      id: 'light', name: '浅色日间', nameEn: 'Light',
      colorScheme: 'light', themeColor: '#eef1f6',
      designW: 1280, designH: 800, themeCss: 'skins/light/theme.css', homeHtml: '', homeCss: '',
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
      designW: 1280, designH: 800, themeCss: 'skins/oled/theme.css', homeHtml: '', homeCss: '',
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
      designW: 1280, designH: 800, themeCss: 'skins/rose/theme.css', homeHtml: '', homeCss: '',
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
    grinder: ['cardGrinder']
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
  function refreshDomCaches(host) {
    if (!host) { cachedBinds = []; cachedShows = []; cachedHides = []; return; }
    cachedBinds = Array.prototype.slice.call(host.querySelectorAll('[data-hec-bind]'));
    cachedShows = Array.prototype.slice.call(host.querySelectorAll('[data-hec-show]'));
    cachedHides = Array.prototype.slice.call(host.querySelectorAll('[data-hec-hide]'));
  }

  function mergeCanvas(over) {
    if (!over) return DEFAULT_CANVAS;
    return Object.assign({}, DEFAULT_CANVAS, over, {
      phasePill: Object.assign({}, DEFAULT_CANVAS.phasePill, over.phasePill || {})
    });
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
        homeActive = false;
        homeLoadedFor = '';
        setStylesheet('hecSkinHomeCss', '');
        applyVisibility();
        dispatchHomeLayoutChange();
      });
  }

  function publish(state) {
    lastState = state;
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
      'data-hec-equip': state.equipOn ? '1' : '0'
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

    syncHomeLayout();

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
          themeCss: '', homeHtml: '', homeCss: '', custom: true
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
      window.__hecSkinCatCb = function (raw) {
        let res = { ok: false, error: '解析失败' };
        try { res = typeof raw === 'string' ? JSON.parse(raw) : (raw || res); } catch (_) {}
        if (typeof cb === 'function') cb(res);
      };
      window.HxBridge.fetchSkinCatalog('__hecSkinCatCb');
    },
    installRemote: function (item, cb) {
      if (!canOnlineCatalog() || !item) {
        if (typeof cb === 'function') cb({ ok: false, error: '仅 APK 环境支持在线皮肤' });
        return;
      }
      window.__hecSkinRemCb = function (raw) {
        let res = { ok: false, error: 'unknown' };
        try { res = typeof raw === 'string' ? JSON.parse(raw) : (raw || res); } catch (_) {}
        if (res && res.ok && res.id) {
          loadExternalSkins();
          apply(res.id, true);
        }
        if (typeof cb === 'function') cb(res);
      };
      window.HxBridge.installSkinFromUrl(
        String(item.cfUrl || item.url || ''),
        String(item.githubUrl || ''),
        String(item.sha256 || ''),
        '__hecSkinRemCb'
      );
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
    },
    register: function (def) {
      if (!def || !def.id) return;
      SKINS[def.id] = Object.assign({
        colorScheme: 'dark', themeColor: '#121418', designW: 1280, designH: 800,
        themeCss: '', homeHtml: '', homeCss: ''
      }, def, { canvas: mergeCanvas(def.canvas) });
    },
    _sanitizeHomeHtml: sanitizeHomeHtml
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncHomeLayout);
  }
})();
