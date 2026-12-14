(function () {
  'use strict';

  // ---- URL params ----
  const params = new URLSearchParams(location.search);
  const INIT_SKIN = (params.get('skin') || '').trim();
  const INIT_SCENE = (params.get('scene') || 'extracting').trim().toLowerCase();
  const INIT_LANG = (params.get('lang') || 'zh').trim().toLowerCase() === 'en' ? 'en' : 'zh';
  const INIT_W = parseInt(params.get('w') || '0', 10) || 0;
  const INIT_H = parseInt(params.get('h') || '0', 10) || 0;
  const SHOW_BAR = params.get('bar') !== '0';

  // ---- i18n dictionary (zh / en) ----
  const I18N_EN = {
    '学习中心': 'Settings & Info',
    '控制': 'Control',
    '回放': 'Replay',
    '选曲线 · 调温重量 · 实时调流': 'Profiles · Temp & Weight · Live Chart',
    'ProfileReplayer 原页': 'Shot Replay View',
    'recorder 在录': 'Recording',
    '咖啡机休眠': 'Sleep DE1',
    '唤醒咖啡机': 'Wake DE1',
    '抓取': 'Fetch',
    '选择杯': 'Select Shot',
    '数据源 · Decaid 地址': 'Data Source · Decaid URL',
    '抓取并合并': 'Fetch & Merge',
    '自动抓取': 'Auto Fetch',
    '间隔': 'Interval',
    '30 秒': '30 s',
    '1 分钟': '1 min',
    '2 分钟': '2 min',
    '5 分钟': '5 min',
    '10 分钟': '10 min',
    '本地导入': 'Local Import',
    '选择已下载的 JSON': 'Choose JSON',
    '归档': 'Archive',
    '导出归档 JSON': 'Export Archive JSON',
    '清空归档': 'Clear Archive',
    '曲线选择': 'Profile',
    '新建曲线': 'New Profile',
    '编辑曲线': 'Edit Profile',
    '萃取温度': 'Brew Temp',
    '萃取液重': 'Target Weight',
    '切换/连接磨豆机': 'Switch / Connect Grinder',
    'MT80 磨豆机': 'MT80 Grinder',
    'Decaid 地址': 'Decaid Host',
    '控制模式': 'Control Mode',
    '接管原因': 'Takeover Reason',
    '接管时刻': 'Takeover At',
    '当前指令': 'Active Command',
    '开头': 'Start',
    '上一个事件': 'Prev Event',
    '下一个事件': 'Next Event',
    '结尾': 'End',
    '循环': 'Loop',
    '长按拖动排序': 'Drag to reorder',
    '杯流 (g/s)': 'Cup Flow (g/s)',
    '秤重 (g)': 'Weight (g)',
    '压力 (bar) · 流量 (ml/s)': 'Pressure (bar) · Flow (ml/s)',
    '本杯已被插件接管，HEC状态为只读，将在下一杯恢复': 'Shot taken over by plugin. HEC is read-only until next shot.',
    '温度': 'Pressure · Flow · Temp',
    '收起侧栏': 'Toggle Sidebar',
    '滤波': 'Filter',
    '时间': 'Time',
    '重量': 'Weight',
    '杯流': 'Flow',
    '压力': 'Pressure',
    '机流': 'M.Flow',
    '阶段': 'Phase',
    '趋势角': 'Trend',
    '空闲': 'Idle',
    '萃取中': 'Extracting',
    '休眠': 'Sleeping',
    '已接管': 'Takeover',
    '已连接': 'Connected',
    'HyperEx 自动': 'HyperEx Auto',
    '普通 DE1': 'Plain DE1',
    '确认': 'Confirm',
    '取消': 'Cancel',
    '关闭': 'Close',
    '完成': 'Done',
    '再来一杯': 'Next Shot',
    '皮肤设置': 'Skin Settings',
    '外观皮肤': 'Theme Skin',
    '在线皮肤': 'Online Skins',
    '休眠咖啡机': 'Sleep Machine',
    '唤醒': 'Wake Up',
    '已归零': 'Scale Tared',
    '磨豆机选择': 'Grinder Picker',
    '新建/编辑曲线': 'Profile Editor (Mock)',
    '杯末评分': 'Shot Summary',
    '评分': 'Score',
    '通过分享码下载曲线': 'Download Profile by Share Code',
    '开启智萃': 'Smart Brew',
    '智萃已开启': 'Smart Brew On',
    '点击切换开/关': 'Toggle Smart Brew',
    'HEC 智萃': 'HEC Smart Brew',
    '萃取工具档案': 'Brew Tool Profiles'
  };

  let lang = INIT_LANG;
  function t(key) {
    if (lang === 'en') return I18N_EN[key] || key;
    return key;
  }

  // ---- 32-second desensitized synthetic extraction curve (0..32s, step 0.25s) ----
  const CURVE_DURATION = 32;
  const CURVE_STEP = 0.25;
  const MOCK_CURVE = (function buildMockCurve() {
    const pts = [];
    let weight = 0;
    const n = Math.round(CURVE_DURATION / CURVE_STEP);
    for (let i = 0; i <= n; i++) {
      const sec = +(i * CURVE_STEP).toFixed(2);
      let press = 0;
      let mflow = 0;
      let decaid = 0;
      let target = 2.0;
      let cmd = 2.0;
      let temp = 91.2;
      let phase = 'soak';

      if (sec < 6) {
        const u = sec / 6;
        press = 0.4 + 2.4 * Math.sin(u * Math.PI * 0.5);
        mflow = 4.2 * Math.exp(-sec * 0.45) + 1.4;
        decaid = sec < 4.5 ? 0 : (sec - 4.5) * 0.28;
        target = 0.8 + u * 1.0;
        cmd = target + 0.15;
        temp = 91.2 + 0.8 * u;
        phase = 'soak';
      } else if (sec < 12) {
        const u = (sec - 6) / 6;
        press = 2.8 + 5.8 * (1 - Math.pow(1 - u, 2));
        mflow = 1.8 + 0.65 * Math.sin(u * Math.PI);
        decaid = 0.42 + 1.65 * Math.pow(u, 0.85);
        target = 1.8 + 0.25 * u;
        cmd = target + 0.08 * Math.sin(u * Math.PI);
        temp = 92.0 + 0.12 * Math.sin(u * Math.PI);
        phase = 'stage1';
      } else if (sec < 24) {
        const u = (sec - 12) / 12;
        press = 8.6 - 1.8 * u + 0.12 * Math.sin(sec * 0.9);
        mflow = 2.15 - 0.18 * u + 0.05 * Math.cos(sec * 0.7);
        decaid = 2.05 - 0.12 * u + 0.07 * Math.sin(sec * 0.65);
        target = 2.05 - 0.1 * u;
        cmd = target + 0.05 * Math.cos(sec * 0.5);
        temp = 92.0 - 0.2 * u;
        phase = 'stage2';
      } else {
        const u = (sec - 24) / 8;
        press = 6.8 - 2.6 * u;
        mflow = 1.95 - 0.65 * u;
        decaid = 1.93 - 0.75 * u;
        target = 1.95 - 0.6 * u;
        cmd = target - 0.08 * u;
        temp = 91.8 - 0.35 * u;
        phase = 'stage3';
      }

      const ripple = sec < 4.5 ? 0 : 0.11 * Math.sin(sec * 2.7) + 0.05 * Math.cos(sec * 5.1);
      const raw = Math.max(0, decaid + ripple);
      if (i > 0) weight += decaid * CURVE_STEP;

      pts.push({
        t: sec,
        raw: +raw.toFixed(3),
        decaid: +Math.max(0, decaid).toFixed(3),
        target: +target.toFixed(3),
        cmd: +Math.max(0, cmd).toFixed(3),
        press: +press.toFixed(2),
        mflow: +mflow.toFixed(2),
        temp: +temp.toFixed(2),
        weight: +weight.toFixed(2),
        phase: phase
      });
    }
    return pts;
  })();

  const MOCK_PROFILES = [
    { name: 'HyperEx Blooming 1:2.2', tag: 'HX · 3-Stage', type: 'HX', temp: 92.0, weight: 36.0, grinder: 'MT80' },
    { name: 'HyperEx Sweet Turbo', tag: 'HX · Turbo', type: 'HX', temp: 90.5, weight: 42.0, grinder: 'MT80' },
    { name: 'Londinium Lever Mock', tag: 'DE1 · Lever', type: 'DE1', temp: 93.0, weight: 38.0, grinder: 'Lagom P64' },
    { name: 'Classic 9-Bar Flat', tag: 'DE1 · Flat', type: 'DE1', temp: 92.5, weight: 36.0, grinder: 'Niche Zero' },
    { name: 'Light Roast Allongé', tag: 'HX · Filter', type: 'HX', temp: 94.0, weight: 72.0, grinder: 'MT80' },
    { name: 'Decaf Gentle Decline', tag: 'DE1 · Soft', type: 'DE1', temp: 89.5, weight: 34.0, grinder: '' }
  ];

  const MOCK_GRINDERS = [
    { name: 'MT80', gap: 185, unit: 'um', rpm: 1100, online: true, bound: true },
    { name: 'Lagom P64', gap: 1.4, unit: 'div', rpm: 900, online: true, bound: false },
    { name: 'Niche Zero', gap: 14, unit: 'num', rpm: 330, online: false, bound: false }
  ];

  // ---- Studio runtime state ----
  const st = {
    scene: 'extracting', // idle | extracting | takeover | sleep
    modal: 'none',       // none | kp | curve | summary | sleep | settings | conn | grinder | editor
    controlMode: true,
    isHx: true,
    curveIdx: 0,
    targetTemp: 92.0,
    targetWeight: 36.0,
    waterMm: 42,
    rawOn: true,
    rawWin: 1.0,
    grinderIdx: 0,
    connHost: '192.168.31.15:8080',
    playTime: 22.5,
    tareOffset: 0,
    playing: false,
    kpField: 'temp',
    kpBuf: '',
    equipOn: true,
    equipTool: '虎鲸手柄'
  };

  let toastTimer = 0;
  function showToast(msg) {
    let el = document.getElementById('studioToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'studioToast';
      el.className = 'hec-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1800);
  }

  function sampleAt(sec) {
    const idx = Math.max(0, Math.min(MOCK_CURVE.length - 1, Math.round(sec / CURVE_STEP)));
    return MOCK_CURVE[idx];
  }

  function buildPublishState() {
    const prof = MOCK_PROFILES[st.curveIdx] || MOCK_PROFILES[0];
    const gr = MOCK_GRINDERS[st.grinderIdx] || MOCK_GRINDERS[0];
    const isExtracting = st.scene === 'extracting' || st.scene === 'takeover';
    const isTakeover = st.scene === 'takeover';
    const isAsleep = st.scene === 'sleep';
    const pt = isExtracting ? sampleAt(st.playTime) : MOCK_CURVE[0];
    const wVal = Math.max(0, (isExtracting ? pt.weight : 0) - st.tareOffset);

    let stateRaw = 'idle';
    let stateLabel = t('空闲');
    if (isAsleep) { stateRaw = 'sleep'; stateLabel = t('休眠'); }
    else if (isTakeover) { stateRaw = 'espresso'; stateLabel = t('已接管'); }
    else if (isExtracting) { stateRaw = 'espresso'; stateLabel = t('萃取中'); }

    const phaseLabel = isExtracting
      ? (pt.phase === 'soak' ? 'SOAK' : pt.phase.toUpperCase())
      : (isAsleep ? 'SLEEP' : 'IDLE');

    return {
      state: stateLabel,
      stateRaw: stateRaw,
      connState: isAsleep ? 'sleep' : 'ok',
      connLabel: st.connHost,
      algMode: st.isHx ? t('HyperEx 自动') : t('普通 DE1'),
      curveName: prof.name,
      curveTag: prof.tag,
      targetTemp: st.targetTemp.toFixed(1),
      targetWeight: st.targetWeight.toFixed(1),
      time: isExtracting ? pt.t.toFixed(1) : '0.0',
      weight: wVal.toFixed(1),
      flow: isExtracting ? pt.decaid.toFixed(2) : '0.00',
      pressure: isExtracting ? pt.press.toFixed(1) : '0.0',
      temp: isExtracting ? pt.temp.toFixed(1) : (isAsleep ? '26.4' : st.targetTemp.toFixed(1)),
      mflow: isExtracting ? pt.mflow.toFixed(2) : '0.00',
      phase: phaseLabel,
      trendAng: isExtracting ? (pt.t < 14 ? '+6°' : '-2°') : '0°',
      waterMm: String(st.waterMm),
      sleepLabel: isAsleep ? t('唤醒咖啡机') : t('咖啡机休眠'),
      grinderName: gr.name,
      grinderGap: String(gr.gap),
      grinderUnit: gr.unit,
      grinderRpm: String(gr.rpm),
      equipLabel: st.equipOn ? t('智萃已开启') : t('开启智萃'),
      equipTool: st.equipOn ? st.equipTool : null,
      isHx: st.isHx,
      extracting: isExtracting,
      locked: isExtracting || isAsleep,
      asleep: isAsleep,
      connected: true,
      hasGrinder: true,
      takeover: isTakeover,
      equipOn: !!st.equipOn,
      hasEquipTool: !!(st.equipOn && st.equipTool)
    };
  }

  // ---- Update default DOM + HecSkin.publish ----
  function syncDom() {
    const snap = buildPublishState();
    const theme = window.HecTheme || {};

    // Header
    const appVer = document.getElementById('appVer');
    if (appVer) appVer.textContent = 'Studio';
    const devTag = document.getElementById('devTag');
    if (devTag) devTag.hidden = false;

    const de1Pill = document.getElementById('de1Pill');
    const de1Txt = document.getElementById('de1PillTxt');
    if (de1Pill && de1Txt) {
      de1Pill.className = 'de1pill ' + (snap.asleep ? 'sleep' : (snap.extracting ? 'espresso' : 'idle'));
      de1Txt.textContent = snap.state;
    }

    const hbPill = document.getElementById('hbPill');
    const hbTxt = document.getElementById('hbPillTxt');
    if (hbPill && hbTxt) {
      hbPill.hidden = false;
      hbPill.className = 'hb ok';
      hbTxt.textContent = 'DE1 · Mock';
    }

    const waterPill = document.getElementById('waterPill');
    const waterFill = document.getElementById('waterFill');
    const waterTxt = document.getElementById('waterTxt');
    if (waterPill && waterFill && waterTxt) {
      waterPill.hidden = false;
      const pct = Math.max(10, Math.min(100, Math.round((st.waterMm / 45) * 100)));
      waterFill.style.width = pct + '%';
      waterTxt.textContent = st.waterMm + ' mm';
      waterPill.className = 'waterpill' + (st.waterMm < 12 ? ' low' : (st.waterMm < 18 ? ' warn' : ''));
    }

    const sleepBtn = document.getElementById('sleepBtn');
    const sleepLb = document.getElementById('sleepLb');
    const sleepIc = document.getElementById('sleepIc');
    if (sleepBtn && sleepLb) {
      sleepBtn.hidden = false;
      sleepBtn.classList.toggle('wake', snap.asleep);
      sleepLb.textContent = snap.sleepLabel;
      if (sleepIc) {
        sleepIc.innerHTML = snap.asleep
          ? '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="8" r="3.5"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2"/></svg>'
          : '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12.5 9.8A5.2 5.2 0 0 1 6.2 3.5a5.5 5.5 0 1 0 6.3 6.3Z"/></svg>';
      }
    }

    const langSel = document.getElementById('lang');
    if (langSel) langSel.value = lang;

    // Control aside
    const curveLb = document.getElementById('curveLb');
    const curveTag = document.getElementById('curveTag');
    if (curveLb) curveLb.textContent = snap.curveName;
    if (curveTag) {
      curveTag.textContent = snap.curveTag;
      curveTag.className = 'curvetag' + (snap.isHx ? '' : ' plain');
    }

    const eqRow = document.getElementById('eqSwitchRow');
    const eqTxt = document.getElementById('eqSwitchTxt');
    const eqTool = document.getElementById('eqSwitchTool');
    if (eqRow) {
      eqRow.classList.toggle('on', snap.equipOn);
      eqRow.setAttribute('aria-checked', String(snap.equipOn));
    }
    if (eqTxt) eqTxt.textContent = snap.equipLabel;
    if (eqTool) {
      eqTool.textContent = snap.hasEquipTool ? snap.equipTool : '';
      eqTool.hidden = !snap.hasEquipTool;
    }

    const dialTemp = document.getElementById('dialTemp');
    if (dialTemp) {
      const dv = dialTemp.querySelector('.dv');
      if (dv) dv.textContent = snap.targetTemp;
      dialTemp.classList.toggle('locked', snap.locked);
    }
    const dialWeight = document.getElementById('dialWeight');
    if (dialWeight) {
      const dv = dialWeight.querySelector('.dv');
      if (dv) dv.textContent = snap.targetWeight;
      dialWeight.classList.toggle('locked', snap.locked);
      dialWeight.classList.toggle('hxlock', snap.isHx);
    }

    const cardGr = document.getElementById('cardGrinder');
    if (cardGr) {
      cardGr.hidden = false;
      cardGr.classList.add('is-bound', 'is-electric');
      const gTitle = document.getElementById('grCardTitle');
      const gGap = document.getElementById('grCardGap');
      const gUnit = document.getElementById('grCardUnit');
      const gRpm = document.getElementById('grCardRpm');
      const gBadge = document.getElementById('grCardBadge');
      if (gTitle) gTitle.textContent = snap.grinderName;
      if (gGap) gGap.textContent = snap.grinderGap;
      if (gUnit) gUnit.textContent = snap.grinderUnit;
      if (gRpm) gRpm.textContent = snap.grinderRpm;
      if (gBadge) {
        gBadge.hidden = false;
        gBadge.className = 'gr-stat bound';
        gBadge.textContent = lang === 'en' ? 'Bound' : '已绑定';
      }
    }

    const connBtn = document.getElementById('connBtn');
    const connLb = document.getElementById('connLb');
    if (connBtn && connLb) {
      connBtn.className = 'connbtn ok';
      connLb.textContent = snap.connLabel;
    }

    const algBtn = document.getElementById('algModeBtn');
    const algLb = document.getElementById('algModeLb');
    if (algBtn && algLb) {
      algBtn.className = 'connbtn ' + (snap.isHx ? 'hec' : 'ok');
      algLb.textContent = snap.algMode;
    }

    const takeoverBox = document.getElementById('takeoverBox');
    const takeoverBanner = document.getElementById('takeoverBanner');
    if (takeoverBox) takeoverBox.hidden = !snap.takeover;
    if (takeoverBanner) takeoverBanner.hidden = !snap.takeover;
    if (snap.takeover) {
      const r = document.getElementById('kvTakeReason');
      const at = document.getElementById('kvTakeAt');
      const cmd = document.getElementById('kvTakeCmd');
      if (r) r.textContent = lang === 'en' ? 'Plugin override (mock)' : '插件接管（模拟）';
      if (at) at.textContent = '14.5s';
      if (cmd) cmd.textContent = '2.00 g/s';
    }

    // Control 7 live cards
    const hecCards = document.getElementById('hecCards');
    if (hecCards) {
      hecCards.classList.toggle('plain', !snap.isHx);
      const pillKey = snap.extracting ? sampleAt(st.playTime).phase : 'idle';
      const pillColors = (theme.phasePill && theme.phasePill[pillKey]) || ['#2a2f37', '#cfd5de'];
      const items = [
        { k: t('时间'), v: snap.time + '<small>s</small>' },
        { k: t('重量'), v: snap.weight + '<small>g</small>', cls: 'tareable', act: 'tare' },
        { k: t('杯流'), v: snap.flow + '<small>g/s</small>' },
        { k: t('压力'), v: snap.pressure + '<small>bar</small>' },
        { k: t('温度'), v: snap.temp + '<small>°C</small>' },
        { k: t('机流'), v: snap.mflow + '<small>ml/s</small>' }
      ];
      if (snap.isHx) {
        items.push({
          k: t('阶段'),
          v: '<span class="phasepill" style="background:' + pillColors[0] + ';color:' + pillColors[1] + '">' + snap.phase + '</span>'
        });
      }
      hecCards.innerHTML = items.map(function (it) {
        return '<div class="card' + (it.cls ? ' ' + it.cls : '') + '"' + (it.act ? ' data-card-act="' + it.act + '"' : '') + '>' +
          '<div class="k">' + it.k + '</div><div class="v">' + it.v + '</div></div>';
      }).join('');
    }

    // Mode toggle visibility
    const ca = document.getElementById('controlAside');
    const cv = document.getElementById('controlView');
    const ra = document.getElementById('replayAside');
    const rv = document.getElementById('replayView');
    const modeLb = document.getElementById('modeLb');
    if (modeLb) modeLb.textContent = st.controlMode ? t('控制') : t('回放');
    if (ra) ra.hidden = st.controlMode;
    if (rv) rv.hidden = st.controlMode;
    document.body.classList.toggle('hec-mode', st.controlMode);
    if (window.HecSkin && typeof window.HecSkin.setControlMode === 'function') {
      window.HecSkin.setControlMode(st.controlMode);
    } else {
      if (ca) ca.hidden = !st.controlMode;
      if (cv) cv.hidden = !st.controlMode;
    }

    // Publish to custom skin home
    if (window.HecSkin && typeof window.HecSkin.publish === 'function') {
      window.HecSkin.publish(snap);
    }

    updateLegends();
    drawAllCharts();
  }

  function updateLegends() {
    const th = window.HecTheme || {};
    const lgFlow = document.getElementById('lgFlow');
    if (lgFlow) {
      lgFlow.innerHTML =
        '<span class="lg"><i style="background:' + (th.raw || '#63d89b') + '"></i>RAW</span>' +
        '<span class="lg"><i style="background:' + (th.decaid || '#c77dff') + '"></i>Decaid</span>' +
        '<span class="lg dash" style="color:' + (th.target || '#f0c75e') + '"><i></i>Target</span>' +
        '<span class="lg"><i style="background:' + (th.cmd || '#e8833a') + '"></i>Cmd</span>';
    }
    const lgPress = document.getElementById('lgPress');
    if (lgPress) {
      lgPress.innerHTML =
        '<span class="lg"><i style="background:' + (th.press || '#63d89b') + '"></i>' + t('压力') + ' (bar)</span>' +
        '<span class="lg"><i style="background:' + (th.mflow || '#6ea8fe') + '"></i>' + t('机流') + ' (ml/s)</span>' +
        '<span class="lg"><i style="background:' + (th.temp || '#f2a0aa') + '"></i>' + t('温度') + ' (°C)</span>';
    }
    const rwV = document.getElementById('rawWinV');
    if (rwV) rwV.textContent = st.rawWin.toFixed(1) + 's';
    const rawChk = document.getElementById('hecRawToggle');
    if (rawChk) rawChk.checked = st.rawOn;
  }

  // ---- Pure Canvas Chart Renderer (reads window.HecTheme & __hecViewport.dpr) ----
  function getDpr() {
    const vpDpr = window.__hecViewport && window.__hecViewport.dpr;
    const raw = (vpDpr > 0 ? vpDpr : (window.devicePixelRatio || 1));
    return Math.max(1, Math.min(3, raw));
  }

  function prepCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!(rect.width > 4 && rect.height > 4)) return null;
    const dpr = getDpr();
    const cw = Math.round(rect.width * dpr);
    const ch = Math.round(rect.height * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    return { ctx: ctx, w: rect.width, h: rect.height };
  }

  function drawGrid(ctx, w, h, pad, yTicks, yMax, yFmt, th, isReplay) {
    const plotW = w - pad.l - pad.r;
    const plotH = h - pad.t - pad.b;
    const gridCol = isReplay ? (th.replayGrid || '#2b3038') : (th.grid || '#232830');
    const axisCol = isReplay ? (th.replayAxis || '#7d8592') : (th.axis || '#7d8592');

    // Stage shading bands
    const bands = [
      [0, 6, th.stepAltA || 'rgba(110,168,254,.07)', 'SOAK'],
      [6, 12, th.stepAltB || 'rgba(232,234,238,.05)', 'S1'],
      [12, 24, th.stepAltA || 'rgba(110,168,254,.07)', 'S2'],
      [24, 32, th.stepAltB || 'rgba(232,234,238,.05)', 'S3']
    ];
    for (let i = 0; i < bands.length; i++) {
      const b = bands[i];
      const x1 = pad.l + (b[0] / CURVE_DURATION) * plotW;
      const x2 = pad.l + (b[1] / CURVE_DURATION) * plotW;
      ctx.fillStyle = b[2];
      ctx.fillRect(x1, pad.t, x2 - x1, plotH);
      ctx.fillStyle = th.bandTxt || 'rgba(232,234,238,.45)';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(b[3], x1 + 4, pad.t + 12);
    }

    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = axisCol;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= yTicks; i++) {
      const v = (yMax / yTicks) * i;
      const y = pad.t + plotH - (v / yMax) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad.l, y + 0.5);
      ctx.lineTo(pad.l + plotW, y + 0.5);
      ctx.stroke();
      ctx.fillText(yFmt ? yFmt(v) : String(v), pad.l - 6, y);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let s = 0; s <= CURVE_DURATION; s += 8) {
      const x = pad.l + (s / CURVE_DURATION) * plotW;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, pad.t);
      ctx.lineTo(x + 0.5, pad.t + plotH);
      ctx.stroke();
      ctx.fillText(s + 's', x, pad.t + plotH + 4);
    }
  }

  function drawLine(ctx, pts, limitT, pad, plotW, plotH, yMax, key, color, lineW, dashed) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW || 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.t > limitT) break;
      const x = pad.l + (p.t / CURVE_DURATION) * plotW;
      const y = pad.t + plotH - (Math.max(0, Math.min(yMax, p[key])) / yMax) * plotH;
      if (!started) { ctx.moveTo(x, y); started = true; }
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawNowLine(ctx, limitT, pad, plotW, plotH, th) {
    if (!(limitT > 0 && limitT < CURVE_DURATION)) return;
    const x = pad.l + (limitT / CURVE_DURATION) * plotW;
    ctx.save();
    ctx.strokeStyle = th.nowLine || 'rgba(232,234,238,.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x + 0.5, pad.t);
    ctx.lineTo(x + 0.5, pad.t + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = th.nowTxt || '#b7bfcc';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = x > pad.l + plotW - 44 ? 'right' : 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(limitT.toFixed(1) + 's', x + (x > pad.l + plotW - 44 ? -4 : 4), pad.t + 2);
    ctx.restore();
  }

  function drawFlowCanvas(canvas, isReplay) {
    const g = prepCanvas(canvas);
    if (!g) return;
    const th = window.HecTheme || {};
    const pad = { l: 34, r: 12, t: 10, b: 20 };
    const plotW = g.w - pad.l - pad.r;
    const plotH = g.h - pad.t - pad.b;
    drawGrid(g.ctx, g.w, g.h, pad, 4, 4.0, function (v) { return v.toFixed(1); }, th, isReplay);

    const isLive = st.scene === 'extracting' || st.scene === 'takeover';
    const limitT = isReplay ? CURVE_DURATION : (isLive ? st.playTime : (st.scene === 'idle' ? CURVE_DURATION : 0));
    if (limitT <= 0) return;

    drawLine(g.ctx, MOCK_CURVE, CURVE_DURATION, pad, plotW, plotH, 4.0, 'target', th.target || '#f0c75e', 1.6, true);
    if (st.isHx) {
      drawLine(g.ctx, MOCK_CURVE, limitT, pad, plotW, plotH, 4.0, 'cmd', th.cmd || '#e8833a', 1.6, false);
    }
    if (st.rawOn) {
      drawLine(g.ctx, MOCK_CURVE, limitT, pad, plotW, plotH, 4.0, 'raw', th.raw || '#63d89b', 1.4, false);
    }
    drawLine(g.ctx, MOCK_CURVE, limitT, pad, plotW, plotH, 4.0, 'decaid', th.decaid || '#c77dff', 2.2, false);
    if (isLive && !isReplay) drawNowLine(g.ctx, limitT, pad, plotW, plotH, th);
  }

  function drawPressCanvas(canvas, isReplay) {
    const g = prepCanvas(canvas);
    if (!g) return;
    const th = window.HecTheme || {};
    const pad = { l: 34, r: 34, t: 10, b: 20 };
    const plotW = g.w - pad.l - pad.r;
    const plotH = g.h - pad.t - pad.b;
    drawGrid(g.ctx, g.w, g.h, pad, 5, 10.0, function (v) { return v.toFixed(0); }, th, isReplay);

    // Right Y-axis for Temp (85..95°C)
    g.ctx.fillStyle = th.temp || '#f2a0aa';
    g.ctx.font = '10px ui-monospace, monospace';
    g.ctx.textAlign = 'left';
    g.ctx.textBaseline = 'middle';
    [85, 90, 95].forEach(function (tv) {
      const y = pad.t + plotH - ((tv - 85) / 10) * plotH;
      g.ctx.fillText(tv + '°', pad.l + plotW + 4, y);
    });

    const isLive = st.scene === 'extracting' || st.scene === 'takeover';
    const limitT = isReplay ? CURVE_DURATION : (isLive ? st.playTime : (st.scene === 'idle' ? CURVE_DURATION : 0));
    if (limitT <= 0) return;

    drawLine(g.ctx, MOCK_CURVE, limitT, pad, plotW, plotH, 10.0, 'press', th.press || '#63d89b', 2.0, false);
    drawLine(g.ctx, MOCK_CURVE, limitT, pad, plotW, plotH, 10.0, 'mflow', th.mflow || '#6ea8fe', 1.8, false);

    // Temp mapped 85..95 -> 0..10
    const tempPts = MOCK_CURVE.map(function (p) { return { t: p.t, v: p.temp - 85 }; });
    drawLine(g.ctx, tempPts, limitT, pad, plotW, plotH, 10.0, 'v', th.temp || '#f2a0aa', 1.6, true);
    if (isLive && !isReplay) drawNowLine(g.ctx, limitT, pad, plotW, plotH, th);
  }

  function drawWeightCanvas(canvas) {
    const g = prepCanvas(canvas);
    if (!g) return;
    const th = window.HecTheme || {};
    const pad = { l: 34, r: 12, t: 10, b: 20 };
    const plotW = g.w - pad.l - pad.r;
    const plotH = g.h - pad.t - pad.b;
    drawGrid(g.ctx, g.w, g.h, pad, 4, 40.0, function (v) { return v.toFixed(0); }, th, true);
    drawLine(g.ctx, MOCK_CURVE, CURVE_DURATION, pad, plotW, plotH, 40.0, 'weight', th.weight || '#ffffff', 2.0, false);
  }

  function drawAllCharts() {
    drawFlowCanvas(document.getElementById('hcFlow'), false);
    drawPressCanvas(document.getElementById('hcPress'), false);
    if (document.getElementById('boxMerge') && !document.getElementById('boxMerge').hidden) {
      drawFlowCanvas(document.getElementById('hcMerge'), false);
    }
    if (!st.controlMode) {
      drawFlowCanvas(document.getElementById('cFlow'), true);
      drawWeightCanvas(document.getElementById('cWeight'));
      drawPressCanvas(document.getElementById('cPress'), true);
    }
  }

  // ---- Modals (Real DOM structure from index.html CSS) ----
  function closeAllModals() {
    ['hecDim', 'lrnDim', 'sumDim', 'sumCount', 'edtDim', 'eqDim'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) { el.hidden = true; el.innerHTML = ''; }
    });
    const kp = document.getElementById('hecKpWrap');
    if (kp) kp.remove();
    document.querySelectorAll('.dial.kp-active').forEach(function (d) { d.classList.remove('kp-active'); });
    st.modal = 'none';
    notifyStudioChange();
  }

  function openKeypad(field) {
    closeAllModals();
    st.modal = 'kp';
    st.kpField = field === 'weight' ? 'weight' : 'temp';
    st.kpBuf = st.kpField === 'temp' ? st.targetTemp.toFixed(1) : st.targetWeight.toFixed(1);

    const dialEl = document.getElementById(st.kpField === 'temp' ? 'dialTemp' : 'dialWeight');
    if (dialEl) dialEl.classList.add('kp-active');

    const wrap = document.createElement('div');
    wrap.id = 'hecKpWrap';
    wrap.className = 'hec-kp-wrap';

    const title = st.kpField === 'temp' ? t('萃取温度') : t('萃取液重');
    const unit = st.kpField === 'temp' ? '°C (80–100)' : 'g (10–120)';

    wrap.innerHTML =
      '<div class="sum-kp" style="top:110px">' +
        '<div class="hec-kp-t"><b>' + title + '</b><span>' + unit + '</span></div>' +
        '<div class="kp-n" id="studioKpDisp">' + st.kpBuf + '</div>' +
        '<div class="kp-grid">' +
          ['1','2','3','4','5','6','7','8','9','.','0','⌫'].map(function (k) {
            return '<button type="button" class="kp-key" data-k="' + k + '">' + k + '</button>';
          }).join('') +
        '</div>' +
        '<button type="button" class="kp-done" id="studioKpDone">' + t('完成') + '</button>' +
      '</div>';

    wrap.addEventListener('click', function (e) {
      if (e.target === wrap) { closeAllModals(); return; }
      const btn = e.target.closest('.kp-key');
      if (btn) {
        const k = btn.getAttribute('data-k');
        if (k === '⌫') st.kpBuf = st.kpBuf.slice(0, -1);
        else if (k === '.' && st.kpBuf.includes('.')) return;
        else if (st.kpBuf.length < 5) st.kpBuf += k;
        const disp = document.getElementById('studioKpDisp');
        if (disp) {
          disp.textContent = st.kpBuf || '0';
          disp.classList.toggle('ph', !st.kpBuf);
        }
        return;
      }
      if (e.target.closest('#studioKpDone')) {
        const v = parseFloat(st.kpBuf);
        if (Number.isFinite(v)) {
          if (st.kpField === 'temp') st.targetTemp = Math.max(80, Math.min(100, v));
          else st.targetWeight = Math.max(10, Math.min(120, v));
        }
        closeAllModals();
        syncDom();
      }
    });

    const main = document.querySelector('main') || document.body;
    main.appendChild(wrap);
    notifyStudioChange();
  }

  function openCurvePicker() {
    closeAllModals();
    st.modal = 'curve';
    const dim = document.getElementById('hecDim');
    if (!dim) return;
    dim.hidden = false;
    dim.innerHTML =
      '<div class="modal crv-modal">' +
        '<div class="crv-head">' +
          '<h3>' + t('曲线选择') + '</h3>' +
          '<div class="crv-types"><div class="seg">' +
            '<button type="button" class="on">All <b>' + MOCK_PROFILES.length + '</b></button>' +
            '<button type="button">HX <b>3</b></button>' +
            '<button type="button">DE1 <b>3</b></button>' +
          '</div></div>' +
          '<span class="src">Mock Profiles</span>' +
          '<button type="button" class="lrn-x" data-close="1">✕</button>' +
        '</div>' +
        '<div class="favclip"><div class="favrow">' +
          MOCK_PROFILES.slice(0, 3).map(function (p, i) {
            return '<button type="button" class="fav filled" data-pick="' + i + '"><span class="fk">FAV ' + (i + 1) + '</span><span class="fn">' + p.name + '</span></button>';
          }).join('') +
          '<div class="fav empty"><span class="fk">FAV 4</span><span class="fn">—</span></div>' +
        '</div></div>' +
        '<div class="crv-scroll"><div class="crv-page">' +
          MOCK_PROFILES.map(function (p, i) {
            return '<div class="crv-it' + (i === st.curveIdx ? ' sel' : '') + '" data-pick="' + i + '">' +
              '<span class="nm">' + p.name + '</span>' +
              (p.grinder ? '<span class="grb">' + p.grinder + '</span>' : '') +
              '<span class="cmeta">' + p.temp.toFixed(1) + '°C · ' + p.weight.toFixed(0) + 'g</span>' +
            '</div>';
          }).join('') +
        '</div></div>' +
      '</div>';

    dim.onclick = function (e) {
      if (e.target === dim || e.target.closest('[data-close]')) { closeAllModals(); return; }
      const item = e.target.closest('[data-pick]');
      if (item) {
        st.curveIdx = parseInt(item.getAttribute('data-pick'), 10) || 0;
        const p = MOCK_PROFILES[st.curveIdx];
        if (p) {
          st.targetTemp = p.temp;
          st.targetWeight = p.weight;
          st.isHx = p.type === 'HX';
        }
        closeAllModals();
        syncDom();
      }
    };
    notifyStudioChange();
  }

  function openSummaryModal() {
    closeAllModals();
    st.modal = 'summary';
    const dim = document.getElementById('sumDim');
    if (!dim) return;
    dim.hidden = false;
    dim.innerHTML =
      '<div class="modal lrn-modal sum-modal no-anim">' +
        '<div class="lrn-head">' +
          '<h3>' + t('杯末评分') + '</h3>' +
          '<span class="src">' + (MOCK_PROFILES[st.curveIdx] || MOCK_PROFILES[0]).name + ' · 30.2s · 36.1g</span>' +
          '<button type="button" class="lrn-x" data-close="1">✕</button>' +
        '</div>' +
        '<div class="lrn-body">' +
          '<div class="sum-simple">' +
            '<div class="sum-hero-row">' +
              '<div class="sum-stages">' +
                '<div class="strow"><span class="k">S1</span><span class="lrn-pill ok">OK</span><span class="err">+0.04 g/s</span></div>' +
                '<div class="strow"><span class="k">S2</span><span class="lrn-pill ok">OK</span><span class="err">-0.02 g/s</span></div>' +
                '<div class="strow"><span class="k">S3</span><span class="lrn-pill info">SOFT</span><span class="err">-0.05 g/s</span></div>' +
              '</div>' +
              '<div class="sum-hero">' +
                '<div class="n good">92</div>' +
                '<div class="lb"><span class="lrn-pill ok">' + (lang === 'en' ? 'Balanced' : '追踪优秀') + '</span><span>18.0g → 36.1g</span></div>' +
                '<div class="meta">Mock Summary · Zero Algorithm</div>' +
              '</div>' +
              '<div class="sum-side"><div class="sum-side-wrap">' +
                '<div class="sum-side-title">' + (lang === 'en' ? 'Telemetry' : '本杯特征') + '</div>' +
                '<div class="sum-pill-slot"><span class="lrn-pill ok">Peak 8.6 bar</span></div>' +
                '<div class="sum-pill-slot"><span class="lrn-pill info">Avg 91.9 °C</span></div>' +
                '<div class="sum-pill-slot"><span class="lrn-pill mute">MT80 · 185 um</span></div>' +
              '</div></div>' +
            '</div>' +
            '<div class="sum-grind-banner ok">' +
              '<span class="gb-k">' + (lang === 'en' ? 'Grind Tip' : '研磨参考') + '</span>' +
              '<span class="gb-d">' + (lang === 'en' ? 'Mock preview state — grind setting looks on target.' : '模拟预览状态 — 当前研磨度与萃取流速匹配良好。') + '</span>' +
            '</div>' +
            '<div class="sum-inputrow">' +
              '<div class="sum-dialfield"><span class="lbl">TDS</span><div class="sum-dial"><span class="dv">9.8</span><small>%</small></div></div>' +
              '<div class="gap"></div>' +
              '<div class="sum-dialfield"><span class="lbl">EY</span><div class="sum-dial"><span class="dv">20.4</span><small>%</small></div></div>' +
            '</div>' +
            '<button type="button" class="sum-again" data-close="1">' + t('再来一杯') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    dim.onclick = function (e) {
      if (e.target === dim || e.target.closest('[data-close]')) closeAllModals();
    };
    notifyStudioChange();
  }

  function openSleepModal() {
    closeAllModals();
    st.modal = 'sleep';
    const dim = document.getElementById('hecDim');
    if (!dim) return;
    const isAsleep = st.scene === 'sleep';
    dim.hidden = false;
    dim.innerHTML =
      '<div class="modal">' +
        '<h3>' + (isAsleep ? t('唤醒咖啡机') : t('休眠咖啡机')) + '</h3>' +
        '<p class="why">Mock DE1 Power Control</p>' +
        '<div class="sleep-stat"><span class="k">' + (lang === 'en' ? 'Current:' : '当前状态：') + '</span>' +
          '<span class="de1pill ' + (isAsleep ? 'sleep' : 'idle') + '"><span class="dot"></span>' + (isAsleep ? t('休眠') : t('空闲')) + '</span>' +
        '</div>' +
        '<p class="sleep-ask">' + (isAsleep
          ? (lang === 'en' ? 'Wake up DE1 from sleep mode?' : '确认唤醒 DE1 咖啡机？')
          : (lang === 'en' ? 'Put DE1 into sleep mode?' : '确认让 DE1 进入休眠状态？')) + '</p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="ghost" data-close="1">' + t('取消') + '</button>' +
          '<button type="button" class="primary" id="studioSleepGo">' + t('确认') + '</button>' +
        '</div>' +
      '</div>';

    dim.onclick = function (e) {
      if (e.target === dim || e.target.closest('[data-close]')) { closeAllModals(); return; }
      if (e.target.closest('#studioSleepGo')) {
        st.scene = isAsleep ? 'idle' : 'sleep';
        closeAllModals();
        syncDom();
      }
    };
    notifyStudioChange();
  }

  function openSettingsModal() {
    closeAllModals();
    st.modal = 'settings';
    const dim = document.getElementById('lrnDim');
    if (!dim) return;
    const skins = (window.HecSkin && window.HecSkin.list()) || [];
    const curSkin = (window.HecSkin && window.HecSkin.getId()) || 'default';
    dim.hidden = false;
    dim.innerHTML =
      '<div class="modal lrn-modal">' +
        '<div class="lrn-top">' +
          '<div class="ftabs">' +
            '<button type="button" class="ftab sel">' + t('皮肤设置') + '</button>' +
            '<button type="button" class="ftab">Studio Info</button>' +
          '</div>' +
          '<button type="button" class="lrn-x" data-close="1">✕</button>' +
        '</div>' +
        '<div class="lrn-body">' +
          '<div class="lrn-sec setgrp">' +
            '<h4>' + t('外观皮肤') + '</h4>' +
            '<div class="setrow">' +
              '<select class="skin-sel" id="studioModalSkinSel">' +
                skins.map(function (s) {
                  const lbl = lang === 'en' ? (s.nameEn || s.name || s.id) : (s.name || s.id);
                  return '<option value="' + s.id + '"' + (s.id === curSkin ? ' selected' : '') + '>' + lbl + ' (' + s.id + ')</option>';
                }).join('') +
              '</select>' +
              '<span class="lrn-pill info">' + (window.HecSkin && window.HecSkin.hasHomeLayout() ? 'Custom Home' : 'Theme CSS') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="lrn-sec setgrp">' +
            '<h4>Skin Studio Runtime</h4>' +
            '<div class="lrn-grid">' +
              '<div class="lrn-card"><div class="k">Mode</div><div class="v good">Zero-Algo</div><div class="s">11 business JS stripped</div></div>' +
              '<div class="lrn-card"><div class="k">Viewport DPR</div><div class="v">' + getDpr() + 'x</div><div class="s">' + window.innerWidth + ' × ' + window.innerHeight + '</div></div>' +
              '<div class="lrn-card"><div class="k">Actions</div><div class="v">21 / 21</div><div class="s">All contract actions wired</div></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const sel = document.getElementById('studioModalSkinSel');
    if (sel) {
      sel.onchange = function () {
        if (window.HecSkin) window.HecSkin.apply(sel.value, false);
        notifyStudioChange();
      };
    }
    dim.onclick = function (e) {
      if (e.target === dim || e.target.closest('[data-close]')) closeAllModals();
    };
    notifyStudioChange();
  }

  function openConnModal() {
    closeAllModals();
    st.modal = 'conn';
    const dim = document.getElementById('hecDim');
    if (!dim) return;
    dim.hidden = false;
    dim.innerHTML =
      '<div class="modal">' +
        '<h3>' + t('Decaid 地址') + '</h3>' +
        '<p class="why">Mock Connection Endpoint</p>' +
        '<input type="text" id="studioConnIn" value="' + st.connHost + '">' +
        '<div class="modal-actions">' +
          '<button type="button" class="ghost" data-close="1">' + t('取消') + '</button>' +
          '<button type="button" class="primary" id="studioConnSave">' + t('确认') + '</button>' +
        '</div>' +
      '</div>';
    dim.onclick = function (e) {
      if (e.target === dim || e.target.closest('[data-close]')) { closeAllModals(); return; }
      if (e.target.closest('#studioConnSave')) {
        const inp = document.getElementById('studioConnIn');
        if (inp && inp.value.trim()) st.connHost = inp.value.trim();
        closeAllModals();
        syncDom();
      }
    };
    notifyStudioChange();
  }

  function openGrinderModal() {
    closeAllModals();
    st.modal = 'grinder';
    const dim = document.getElementById('hecDim');
    if (!dim) return;
    dim.hidden = false;
    dim.innerHTML =
      '<div class="modal crv-modal grnd-picker">' +
        '<div class="crv-head">' +
          '<h3>' + t('磨豆机选择') + '</h3>' +
          '<button type="button" class="lrn-x" data-close="1">✕</button>' +
        '</div>' +
        '<div class="gp-grid">' +
          MOCK_GRINDERS.map(function (g, i) {
            return '<div class="gp-card' + (i === st.grinderIdx ? ' sel' : '') + '" data-gr="' + i + '">' +
              '<div class="gp-hd"><span class="gp-dot' + (g.online ? ' on' : '') + '"></span><span class="gp-name">' + g.name + '</span>' +
              (i === st.grinderIdx ? '<span class="gp-cur">Active</span>' : '') + '</div>' +
              '<div class="gp-vals"><span class="gp-metric"><b>' + g.gap + '</b><small>' + g.unit + '</small></span>' +
              '<span class="gp-metric rpm"><b>' + g.rpm + '</b><small>rpm</small></span></div>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>';
    dim.onclick = function (e) {
      if (e.target === dim || e.target.closest('[data-close]')) { closeAllModals(); return; }
      const card = e.target.closest('[data-gr]');
      if (card) {
        st.grinderIdx = parseInt(card.getAttribute('data-gr'), 10) || 0;
        closeAllModals();
        syncDom();
      }
    };
    notifyStudioChange();
  }

  function openEditorModal(isNew) {
    closeAllModals();
    st.modal = 'editor';
    const dim = document.getElementById('edtDim');
    if (!dim) return;
    const prof = MOCK_PROFILES[st.curveIdx] || MOCK_PROFILES[0];
    dim.hidden = false;
    dim.innerHTML =
      '<div class="modal edt-modal">' +
        '<div class="lrn-top edt-top">' +
          '<div class="edt-ftabs"><button type="button" class="edt-ftab" aria-selected="true">' + t('新建/编辑曲线') + '</button></div>' +
          '<div class="edt-head-acts">' +
            '<input type="text" class="edt-title-in" value="' + (isNew ? 'New Mock Profile' : prof.name) + '">' +
            '<button type="button" class="ic-btn pri" data-close="1">' + t('完成') + '</button>' +
            '<button type="button" class="lrn-x" data-close="1">✕</button>' +
          '</div>' +
        '</div>' +
        '<div class="edt-body">' +
          '<div class="edt-col-left">' +
            '<div class="edt-strip">' +
              '<div class="step-chip" data-active="true"><div class="sc-top"><span class="sc-nm">1. Pre-infuse</span></div><div class="sc-bot"><span>6.0s</span><span class="sc-tag">2.8 bar</span></div></div>' +
              '<div class="step-chip"><div class="sc-top"><span class="sc-nm">2. Ramp</span></div><div class="sc-bot"><span>6.0s</span><span class="sc-tag">8.6 bar</span></div></div>' +
              '<div class="step-chip"><div class="sc-top"><span class="sc-nm">3. Main Flow</span></div><div class="sc-bot"><span>12.0s</span><span class="sc-tag">2.0 g/s</span></div></div>' +
              '<div class="step-chip"><div class="sc-top"><span class="sc-nm">4. Decline</span></div><div class="sc-bot"><span>8.0s</span><span class="sc-tag">1.2 g/s</span></div></div>' +
            '</div>' +
            '<p class="lrn-note">Studio Mock Editor — visual preview only (zero algorithm).</p>' +
          '</div>' +
        '</div>' +
      '</div>';
    dim.onclick = function (e) {
      if (e.target === dim || e.target.closest('[data-close]')) closeAllModals();
    };
    notifyStudioChange();
  }

  function openEquipModal() {
    closeAllModals();
    st.modal = 'equip';
    const dim = document.getElementById('eqDim');
    if (!dim) return;
    dim.hidden = false;
    dim.innerHTML =
      '<div class="modal eq-boot-modal">' +
        '<div class="eq-top">' +
          '<div class="eq-top-l"><span class="eq-top-dot"></span><span>' + t('HEC 智萃') + '</span></div>' +
          '<div class="eq-top-r"><button type="button" class="eq-btn close" data-close="1">✕</button></div>' +
        '</div>' +
        '<div class="eq-hero"><div class="sb-hero-glow">' + t('HEC 智萃') + '</div>' +
          '<div class="eq-hero-sub">' + (lang === 'en' ? 'Mock Smart Brew preview — tool recognized' : '模拟智萃预览 — 已识别萃取工具') + '</div></div>' +
        '<div class="eq-body">' +
          '<div class="eq-pane"><div class="eq-pane-hd"><span class="eq-pane-title">' + t('萃取工具档案') + '</span></div>' +
            '<div class="eq-tool-list"><div class="tool-row-card active"><span class="tool-dot"></span><span class="tool-name">' + st.equipTool + '</span></div></div></div>' +
          '<div class="eq-pane"><div class="eq-pane-hd"><span class="eq-pane-title">' + (MOCK_PROFILES[st.curveIdx] || MOCK_PROFILES[0]).name + '</span></div>' +
            '<div class="eq-curve-grid"><div class="crv-thumb-card active"><div class="crv-thumb-hd"><span class="crv-thumb-title">' + (MOCK_PROFILES[st.curveIdx] || MOCK_PROFILES[0]).name + '</span><span class="crv-thumb-badge">Mock</span></div></div></div></div>' +
        '</div>' +
      '</div>';
    dim.onclick = function (e) {
      if (e.target === dim || e.target.closest('[data-close]')) closeAllModals();
    };
    notifyStudioChange();
  }

  // ---- 21 Mock Actions (100% aligned with validate-skin.mjs KNOWN_ACTIONS) ----
  const ACTIONS = {
    'pick-curve': function () { openCurvePicker(); },
    'new-curve': function () { openEditorModal(true); },
    'edit-curve': function () { openEditorModal(false); },
    'import-curve-share': function () { showToast(t('通过分享码下载曲线') + ' (Mock)'); },
    'temp-up': function () {
      st.targetTemp = Math.min(100, +(st.targetTemp + 0.5).toFixed(1));
      syncDom();
    },
    'temp-down': function () {
      st.targetTemp = Math.max(80, +(st.targetTemp - 0.5).toFixed(1));
      syncDom();
    },
    'temp-keypad': function () { openKeypad('temp'); },
    'weight-up': function () {
      st.targetWeight = Math.min(120, +(st.targetWeight + 1.0).toFixed(1));
      syncDom();
    },
    'weight-down': function () {
      st.targetWeight = Math.max(10, +(st.targetWeight - 1.0).toFixed(1));
      syncDom();
    },
    'weight-keypad': function () { openKeypad('weight'); },
    'equip-open': function () {
      st.equipOn = true;
      syncDom();
      openEquipModal();
    },
    'equip-toggle': function () {
      st.equipOn = !st.equipOn;
      syncDom();
    },
    'equip-tools': function () { openEquipModal(); },
    'tare': function () {
      const isExtracting = st.scene === 'extracting' || st.scene === 'takeover';
      st.tareOffset = isExtracting ? sampleAt(st.playTime).weight : 0;
      showToast(t('已归零'));
      syncDom();
    },
    'conn': function () { openConnModal(); },
    'alg-mode': function () {
      st.isHx = !st.isHx;
      syncDom();
    },
    'sleep': function () { openSleepModal(); },
    'grinder': function () { openGrinderModal(); },
    'review-score': function () { openSummaryModal(); },
    'settings': function () { openSettingsModal(); },
    'mode-replay': function () {
      st.controlMode = !st.controlMode;
      syncDom();
    }
  };

  // ---- i18n DOM walker ----
  function applyLangToDocument() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      el.title = t(el.getAttribute('data-i18n-title'));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    if (window.HecSkin && typeof window.HecSkin.applyI18n === 'function') {
      window.HecSkin.applyI18n(t);
    }
  }

  // ---- Wire default UI events ----
  function bindDefaultUi() {
    const on = function (id, fn) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };
    on('curveBtn', ACTIONS['pick-curve']);
    on('curveNewBtn', ACTIONS['new-curve']);
    on('curveEditBtn', ACTIONS['edit-curve']);
    on('curveShareDlBtn', ACTIONS['import-curve-share']);
    on('eqSwitchTrack', function (e) { e.stopPropagation(); ACTIONS['equip-toggle'](); });
    on('eqSwitchRow', function (e) { if (e.target.closest('#eqSwitchTrack')) return; ACTIONS['equip-open'](); });
    on('cardGrinder', ACTIONS.grinder);
    on('connBtn', ACTIONS.conn);
    on('algModeBtn', ACTIONS['alg-mode']);
    on('sleepBtn', ACTIONS.sleep);
    on('appTitle', ACTIONS.settings);
    on('modeBtn', ACTIONS['mode-replay']);
    on('sideToggle', function () {
      document.body.classList.toggle('side-collapsed');
      setTimeout(drawAllCharts, 260);
    });

    const dialTemp = document.getElementById('dialTemp');
    if (dialTemp) {
      dialTemp.addEventListener('click', function (e) {
        const step = e.target.closest('button[data-step]');
        if (step) {
          (step.getAttribute('data-step') === '1' ? ACTIONS['temp-up'] : ACTIONS['temp-down'])();
        } else if (e.target.closest('.dial-num')) {
          ACTIONS['temp-keypad']();
        }
      });
    }
    const dialWeight = document.getElementById('dialWeight');
    if (dialWeight) {
      dialWeight.addEventListener('click', function (e) {
        const step = e.target.closest('button[data-step]');
        if (step) {
          (step.getAttribute('data-step') === '1' ? ACTIONS['weight-up'] : ACTIONS['weight-down'])();
        } else if (e.target.closest('.dial-num')) {
          ACTIONS['weight-keypad']();
        }
      });
    }

    const hecCards = document.getElementById('hecCards');
    if (hecCards) {
      hecCards.addEventListener('click', function (e) {
        const c = e.target.closest('[data-card-act="tare"]');
        if (c) ACTIONS.tare();
      });
    }

    const rawToggle = document.getElementById('hecRawToggle');
    if (rawToggle) {
      rawToggle.addEventListener('change', function () {
        st.rawOn = !!rawToggle.checked;
        drawAllCharts();
      });
    }
    const rawWin = document.getElementById('rawWin');
    if (rawWin) {
      rawWin.addEventListener('click', function (e) {
        const b = e.target.closest('button[data-rw]');
        if (!b) return;
        const delta = parseInt(b.getAttribute('data-rw'), 10) * 0.1;
        st.rawWin = Math.max(0, Math.min(2.0, +(st.rawWin + delta).toFixed(1)));
        updateLegends();
      });
    }

    const langSel = document.getElementById('lang');
    if (langSel) {
      langSel.addEventListener('change', function () {
        setLang(langSel.value);
      });
    }
  }

  // ---- Studio external API (consumed by studio-bar.js & CI) ----
  const listeners = [];
  function notifyStudioChange() {
    for (let i = 0; i < listeners.length; i++) {
      try { listeners[i](getSnapshot()); } catch (_) {}
    }
  }

  function setScene(scene) {
    const s = String(scene || 'idle').toLowerCase();
    if (s === 'modal-kp') {
      st.scene = 'idle';
      st.tareOffset = 0;
      syncDom();
      openKeypad('temp');
      return;
    }
    if (s === 'modal-summary') {
      st.scene = 'idle';
      st.tareOffset = 0;
      syncDom();
      openSummaryModal();
      return;
    }
    closeAllModals();
    if (s === 'idle' || s === 'extracting' || s === 'takeover' || s === 'sleep') {
      st.scene = s;
    } else {
      st.scene = 'extracting';
    }
    st.tareOffset = 0;
    if (st.scene === 'extracting' || st.scene === 'takeover') {
      st.playTime = 22.5;
    }
    syncDom();
    notifyStudioChange();
  }

  function setModal(modal) {
    const m = String(modal || 'none').toLowerCase();
    if (m === 'none') { closeAllModals(); return; }
    if (m === 'kp' || m === 'modal-kp') { openKeypad('temp'); return; }
    if (m === 'curve' || m === 'pick-curve') { openCurvePicker(); return; }
    if (m === 'summary' || m === 'modal-summary') { openSummaryModal(); return; }
    if (m === 'sleep') { openSleepModal(); return; }
    if (m === 'settings') { openSettingsModal(); return; }
    if (m === 'conn') { openConnModal(); return; }
    if (m === 'grinder') { openGrinderModal(); return; }
    if (m === 'editor') { openEditorModal(false); return; }
    if (m === 'equip') { openEquipModal(); return; }
  }

  function setLang(next) {
    lang = next === 'en' ? 'en' : 'zh';
    applyLangToDocument();
    syncDom();
    notifyStudioChange();
  }

  function setSkin(id) {
    if (window.HecSkin && typeof window.HecSkin.apply === 'function') {
      window.HecSkin.apply(id, false);
    }
    notifyStudioChange();
  }

  function getSnapshot() {
    return {
      scene: st.scene,
      modal: st.modal,
      lang: lang,
      skin: (window.HecSkin && window.HecSkin.getId()) || 'default',
      showBar: SHOW_BAR,
      initW: INIT_W,
      initH: INIT_H
    };
  }

  window.HecStudio = {
    actions: ACTIONS,
    curve: MOCK_CURVE,
    setScene: setScene,
    setModal: setModal,
    setLang: setLang,
    setSkin: setSkin,
    redraw: drawAllCharts,
    sync: syncDom,
    getState: getSnapshot,
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
  };

  // ---- Boot ----
  function boot() {
    if (window.HecSkin) {
      window.HecSkin.setActions(ACTIONS);
      window.HecSkin.applyI18n(t);
      if (INIT_SKIN) window.HecSkin.apply(INIT_SKIN, false);
    }

    if (INIT_W > 0 && INIT_H > 0 && window.__hecViewport && typeof window.__hecViewport.apply === 'function') {
      window.__hecViewport.apply(INIT_W, INIT_H, window.devicePixelRatio || 1);
    }

    bindDefaultUi();
    applyLangToDocument();
    setScene(INIT_SCENE);

    window.addEventListener('hecskinchange', function () {
      syncDom();
      notifyStudioChange();
    });
    window.addEventListener('hechomelayoutchange', function () {
      syncDom();
      requestAnimationFrame(drawAllCharts);
    });
    window.addEventListener('resize', drawAllCharts);

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(function () { drawAllCharts(); });
      ['boxFlow', 'boxPress', 'boxMerge'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) ro.observe(el);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
