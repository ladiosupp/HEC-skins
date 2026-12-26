(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  if (params.get('bar') === '0') return;

  // ---- Validation constants (strictly aligned with tools/skin-kit/validate-skin.mjs) ----
  const ID_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;
  const RESERVED_IDS = new Set(['default', 'light', 'oled', 'barista', 'rose']);
  const ALLOWED_EXT = new Set([
    '.json', '.css', '.html', '.svg', '.png', '.jpg', '.jpeg', '.webp',
    '.woff2', '.woff', '.ttf', '.otf'
  ]);
  const MAX_TOTAL_BYTES = 8 * 1024 * 1024;
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  const MAX_FILES = 60;
  const BLOCKED_TAGS = new Set([
    'script', 'iframe', 'object', 'embed', 'link', 'style',
    'meta', 'base', 'form', 'noscript', 'template',
    'svg', 'math', 'foreignobject', 'set', 'animate',
    'animatemotion', 'animatetransform', 'use', 'feimage'
  ]);
  const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster']);
  const DANGEROUS_URL_RE = /^(?:javascript|vbscript|data\s*:\s*text\/html)/i;
  const KNOWN_ACTIONS = new Set([
    'pick-curve', 'new-curve', 'edit-curve', 'import-curve-share',
    'temp-up', 'temp-down', 'temp-keypad',
    'weight-up', 'weight-down', 'weight-keypad',
    'equip-open', 'equip-toggle', 'equip-tools',
    'tare', 'conn', 'alg-mode', 'sleep', 'grinder', 'review-score', 'settings', 'mode-replay'
  ]);
  const KNOWN_SLOTS = new Set(['charts', 'takeover', 'grinder']);
  const KNOWN_STANDBY_BINDS = new Set([
    'clock', 'clockHm', 'clockSec', 'date', 'weekday',
    'state', 'stateRaw', 'asleep', 'connected', 'temp', 'waterMm'
  ]);
  const MIN_APP_VER_RE = /^\d+\.\d+(?:\.\d+)?$/;
  const KNOWN_STATES = new Set([
    'state', 'stateRaw', 'connState', 'connLabel', 'algMode',
    'curveName', 'curveTag', 'targetTemp', 'targetWeight',
    'time', 'weight', 'flow', 'pressure', 'temp', 'mflow',
    'phase', 'trendAng', 'waterMm', 'sleepLabel',
    'grinderName', 'grinderGap', 'grinderUnit', 'grinderRpm',
    'equipLabel', 'equipTool',
    'isHx', 'extracting', 'locked', 'asleep', 'connected', 'hasGrinder', 'takeover',
    'equipOn', 'hasEquipTool'
  ]);

  const MIME_BY_EXT = {
    '.json': 'application/json',
    '.css': 'text/css',
    '.html': 'text/html',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf'
  };

  function extOf(p) {
    const i = String(p || '').toLowerCase().lastIndexOf('.');
    return i < 0 ? '' : p.toLowerCase().slice(i);
  }
  function isAllowedExt(p) { return ALLOWED_EXT.has(extOf(p)); }
  function isSafeRelPath(rel) {
    return typeof rel === 'string' && rel.length > 0 &&
      !rel.startsWith('/') && !rel.startsWith('\\') && !rel.includes('..') && !rel.includes('\\');
  }
  function isIgnoredEntry(name) {
    return name.startsWith('__MACOSX/') || name.endsWith('/.DS_Store') || name === '.DS_Store';
  }

  // ---- Pure-JS CRC32 & ZIP reader / writer (zero dependencies) ----
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  async function inflateRaw(compBytes) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('Browser does not support DecompressionStream');
    }
    const ds = new DecompressionStream('deflate-raw');
    const w = ds.writable.getWriter();
    w.write(compBytes);
    w.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function deflateRaw(rawBytes) {
    if (typeof CompressionStream !== 'function' || rawBytes.length === 0) return null;
    try {
      const cs = new CompressionStream('deflate-raw');
      const w = cs.writable.getWriter();
      w.write(rawBytes);
      w.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return new Uint8Array(buf);
    } catch (_) {
      return null;
    }
  }

  async function readZipEntries(arrayBuf) {
    const u8 = new Uint8Array(arrayBuf);
    const dv = new DataView(arrayBuf);
    let eocdOff = -1;
    const minOff = Math.max(0, u8.length - 65557);
    for (let i = u8.length - 22; i >= minOff; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocdOff = i; break; }
    }
    if (eocdOff < 0) throw new Error('Invalid ZIP: EOCD not found');

    const cdCount = dv.getUint16(eocdOff + 10, true);
    const cdOffset = dv.getUint32(eocdOff + 16, true);
    const td = new TextDecoder('utf-8');
    const entries = [];
    let pos = cdOffset;

    for (let i = 0; i < cdCount; i++) {
      if (pos + 46 > u8.length || dv.getUint32(pos, true) !== 0x02014b50) {
        throw new Error('Invalid ZIP: corrupt central directory');
      }
      const method = dv.getUint16(pos + 10, true);
      const compSize = dv.getUint32(pos + 20, true);
      const nameLen = dv.getUint16(pos + 28, true);
      const extraLen = dv.getUint16(pos + 30, true);
      const commentLen = dv.getUint16(pos + 32, true);
      const localOff = dv.getUint32(pos + 42, true);
      const rawName = td.decode(u8.subarray(pos + 46, pos + 46 + nameLen));
      pos += 46 + nameLen + extraLen + commentLen;

      if (rawName.endsWith('/')) continue;
      if (localOff + 30 > u8.length || dv.getUint32(localOff, true) !== 0x04034b50) {
        throw new Error('Invalid ZIP: corrupt local header for ' + rawName);
      }
      const lNameLen = dv.getUint16(localOff + 26, true);
      const lExtraLen = dv.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const compData = u8.subarray(dataStart, dataStart + compSize);

      let data;
      if (method === 0) data = new Uint8Array(compData);
      else if (method === 8) data = await inflateRaw(compData);
      else throw new Error('Unsupported ZIP compression method ' + method);

      entries.push({ rawName: rawName, data: data, size: data.length });
    }
    return entries;
  }

  async function buildZipBlob(files) {
    const te = new TextEncoder();
    const sorted = files.slice().sort(function (a, b) { return a.relPath.localeCompare(b.relPath); });
    const localParts = [];
    const cdParts = [];
    let offset = 0;

    for (let i = 0; i < sorted.length; i++) {
      const f = sorted[i];
      const nameBuf = te.encode(f.relPath);
      const raw = f.data;
      const def = await deflateRaw(raw);
      const useDef = !!(def && def.length < raw.length);
      const body = useDef ? def : raw;
      const method = useDef ? 8 : 0;
      const crc = crc32(raw);

      const lfh = new Uint8Array(30);
      const lv = new DataView(lfh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, method, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, body.length, true);
      lv.setUint32(22, raw.length, true);
      lv.setUint16(26, nameBuf.length, true);
      lv.setUint16(28, 0, true);
      localParts.push(lfh, nameBuf, body);

      const cdh = new Uint8Array(46);
      const cv = new DataView(cdh.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, method, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, body.length, true);
      cv.setUint32(24, raw.length, true);
      cv.setUint16(28, nameBuf.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cdParts.push(cdh, nameBuf);

      offset += lfh.length + nameBuf.length + body.length;
    }

    let cdLen = 0;
    for (let i = 0; i < cdParts.length; i++) cdLen += cdParts[i].length;
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, sorted.length, true);
    ev.setUint16(10, sorted.length, true);
    ev.setUint32(12, cdLen, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(localParts.concat(cdParts, [eocd]), { type: 'application/zip' });
  }

  // ---- Browser-side skin validator (mirrors validate-skin.mjs) ----
  function validateHomeHtml(html, relPath, errors, warnings, fieldName) {
    const label = fieldName || 'homeHtml';
    const isStandby = label === 'standbyHtml';
    const stripped = html.replace(/<!--[\s\S]*?-->/g, '');
    const tagRe = /<\s*\/?\s*([a-zA-Z][a-zA-Z0-9:-]*)([^>]*?)>/g;
    let m;
    while ((m = tagRe.exec(stripped)) !== null) {
      const fullTag = m[0];
      const tagName = m[1].toLowerCase();
      const attrStr = m[2] || '';
      if (BLOCKED_TAGS.has(tagName) && !fullTag.startsWith('</')) {
        errors.push({ code: 'HTML_BLOCKED_TAG', path: relPath, message: label + ' 禁止 <' + tagName + '>' });
      }
      if (fullTag.startsWith('</')) continue;
      const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am;
      while ((am = attrRe.exec(attrStr)) !== null) {
        const attrName = am[1].toLowerCase();
        const attrVal = (am[2] != null ? am[2] : (am[3] != null ? am[3] : (am[4] || ''))).trim();
        if (attrName.startsWith('on') && attrName.length > 2) {
          errors.push({ code: 'HTML_INLINE_EVENT', path: relPath, message: label + ' 禁止内联事件 ' + attrName });
        }
        if (URL_ATTRS.has(attrName) && DANGEROUS_URL_RE.test(attrVal.replace(/[\u0000-\u0020]+/g, ''))) {
          errors.push({ code: 'HTML_DANGEROUS_URL', path: relPath, message: label + ' 危险 URL: ' + attrName });
        }
        if (isStandby) {
          if (attrName === 'data-hec-action') {
            warnings.push({ code: 'STANDBY_ACTION_IGNORED', path: relPath, message: 'standbyHtml 会忽略 data-hec-action="' + attrVal + '"' });
          }
          if (attrName === 'data-hec-slot') {
            warnings.push({ code: 'STANDBY_SLOT_IGNORED', path: relPath, message: 'standbyHtml 禁止 data-hec-slot="' + attrVal + '"' });
          }
          if (attrName === 'data-hec-bind' && attrVal && !KNOWN_STANDBY_BINDS.has(attrVal)) {
            warnings.push({ code: 'UNKNOWN_STANDBY_BIND', path: relPath, message: '未知待机绑定 data-hec-bind="' + attrVal + '"' });
          }
        } else {
          if (attrName === 'data-hec-action' && attrVal && !KNOWN_ACTIONS.has(attrVal)) {
            warnings.push({ code: 'UNKNOWN_ACTION', path: relPath, message: '未知 data-hec-action="' + attrVal + '"' });
          }
          if (attrName === 'data-hec-slot' && attrVal && !KNOWN_SLOTS.has(attrVal)) {
            warnings.push({ code: 'UNKNOWN_SLOT', path: relPath, message: '未知 data-hec-slot="' + attrVal + '"' });
          }
          if ((attrName === 'data-hec-bind' || attrName === 'data-hec-show' || attrName === 'data-hec-hide') &&
            attrVal && !KNOWN_STATES.has(attrVal)) {
            warnings.push({ code: 'UNKNOWN_STATE_KEY', path: relPath, message: '未知 ' + attrName + '="' + attrVal + '"' });
          }
        }
      }
    }
  }

  function validateEntries(rawEntries) {
    const errors = [];
    const warnings = [];
    const td = new TextDecoder('utf-8');
    let count = 0;
    let totalBytes = 0;
    const validFiles = [];

    for (let i = 0; i < rawEntries.length; i++) {
      const entry = rawEntries[i];
      const normalized = entry.rawName.replace(/\\/g, '/').replace(/^\/+/, '');
      if (!normalized || isIgnoredEntry(normalized)) continue;
      if (!isSafeRelPath(normalized)) {
        errors.push({ code: 'UNSAFE_PATH', path: normalized, message: '非法路径: ' + normalized });
        continue;
      }
      if (!isAllowedExt(normalized)) {
        errors.push({ code: 'DISALLOWED_EXT', path: normalized, message: '不支持的文件类型: ' + normalized });
        continue;
      }
      count++;
      if (count > MAX_FILES) {
        errors.push({ code: 'TOO_MANY_FILES', message: '文件数量超过上限 (' + MAX_FILES + ')' });
        break;
      }
      if (entry.size > MAX_FILE_BYTES) {
        errors.push({ code: 'FILE_TOO_LARGE', path: normalized, message: '单文件超过 2MB: ' + normalized });
      }
      totalBytes += entry.size;
      if (totalBytes > MAX_TOTAL_BYTES) {
        errors.push({ code: 'TOTAL_TOO_LARGE', message: '皮肤包总大小超过 8MB' });
      }
      validFiles.push({ relPath: normalized, size: entry.size, data: entry.data });
    }

    if (count === 0 && errors.length === 0) {
      errors.push({ code: 'EMPTY_PACKAGE', message: '皮肤目录或 ZIP 为空' });
    }

    const fileMap = new Map();
    validFiles.forEach(function (f) { fileMap.set(f.relPath, f); });
    let rootPrefix = '';
    let manifestEntry = fileMap.get('skin.json');
    if (!manifestEntry) {
      const topDirs = new Set(validFiles.map(function (f) { return f.relPath.split('/')[0]; }));
      if (topDirs.size === 1) {
        const onlyTop = Array.from(topDirs)[0];
        const nested = fileMap.get(onlyTop + '/skin.json');
        if (nested) {
          rootPrefix = onlyTop + '/';
          manifestEntry = nested;
        }
      }
    }

    let meta = null;
    if (!manifestEntry) {
      errors.push({ code: 'MISSING_MANIFEST', message: '缺少 skin.json' });
    } else {
      try {
        const parsed = JSON.parse(td.decode(manifestEntry.data));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          errors.push({ code: 'INVALID_MANIFEST', message: 'skin.json 根节点必须是对象' });
        } else {
          meta = parsed;
        }
      } catch (e) {
        errors.push({ code: 'INVALID_JSON', path: manifestEntry.relPath, message: 'skin.json JSON 解析失败: ' + e.message });
      }
    }

    const contentMap = new Map();
    validFiles.forEach(function (f) {
      if (rootPrefix && f.relPath.startsWith(rootPrefix)) {
        contentMap.set(f.relPath.slice(rootPrefix.length), f);
      } else if (!rootPrefix) {
        contentMap.set(f.relPath, f);
      }
    });

    if (meta) {
      const id = typeof meta.id === 'string' ? meta.id.trim() : '';
      const name = typeof meta.name === 'string' ? meta.name.trim() : '';
      if (!ID_PATTERN.test(id)) {
        errors.push({ code: 'INVALID_ID', message: 'skin.json id 不合法（1~40位字母/数字/_/-）' });
      } else if (RESERVED_IDS.has(id.toLowerCase())) {
        errors.push({ code: 'RESERVED_ID', message: 'id 与内置皮肤冲突: ' + id });
      }
      if (!name) errors.push({ code: 'MISSING_NAME', message: 'skin.json 缺少 name' });
      if (meta.colorScheme !== undefined && meta.colorScheme !== 'dark' && meta.colorScheme !== 'light') {
        errors.push({ code: 'INVALID_COLOR_SCHEME', message: 'colorScheme 必须是 dark 或 light' });
      }
      if (meta.designW !== undefined && (typeof meta.designW !== 'number' || meta.designW <= 0)) {
        errors.push({ code: 'INVALID_DESIGN_SIZE', message: 'designW 必须是正数' });
      }
      if (meta.designH !== undefined && (typeof meta.designH !== 'number' || meta.designH <= 0)) {
        errors.push({ code: 'INVALID_DESIGN_SIZE', message: 'designH 必须是正数' });
      }

      if (meta.minAppVer !== undefined && meta.minAppVer !== null && !(typeof meta.minAppVer === 'string' && meta.minAppVer.trim() === '')) {
        if (typeof meta.minAppVer !== 'string' || !MIN_APP_VER_RE.test(meta.minAppVer.trim())) {
          errors.push({ code: 'INVALID_MIN_APP_VER', path: 'minAppVer', message: 'minAppVer 格式不合法（如 1.71）' });
        }
      }

      ['themeCss', 'homeHtml', 'homeCss', 'standbyHtml', 'standbyCss'].forEach(function (field) {
        const val = meta[field];
        if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) return;
        if (typeof val !== 'string') {
          errors.push({ code: 'INVALID_ASSET_FIELD', path: field, message: field + ' 必须是字符串' });
          return;
        }
        const rel = val.trim();
        if (!isSafeRelPath(rel) || !isAllowedExt(rel)) {
          errors.push({ code: 'INVALID_ASSET_PATH', path: rel, message: '资源路径不合法 (' + field + '): ' + rel });
          return;
        }
        const asset = contentMap.get(rel);
        if (!asset) {
          errors.push({ code: 'MISSING_ASSET', path: rel, message: '缺少资源文件 (' + field + '): ' + rel });
          return;
        }
        if (field === 'homeHtml' || field === 'standbyHtml') {
          validateHomeHtml(td.decode(asset.data), rel, errors, warnings, field);
        }
      });
    }

    const normalizedFiles = [];
    contentMap.forEach(function (f, relPath) {
      normalizedFiles.push({ relPath: relPath, size: f.size, data: f.data });
    });

    return { ok: errors.length === 0, meta: meta, errors: errors, warnings: warnings, files: normalizedFiles };
  }

  // ---- Hot-reload blob URL manager ----
  let activeBlobUrls = [];
  let loadedCustom = null; // { id, meta, files, validation }

  function revokeBlobs() {
    for (let i = 0; i < activeBlobUrls.length; i++) {
      try { URL.revokeObjectURL(activeBlobUrls[i]); } catch (_) {}
    }
    activeBlobUrls = [];
  }

  function makeBlobUrl(data, relPath) {
    const mime = MIME_BY_EXT[extOf(relPath)] || 'application/octet-stream';
    const url = URL.createObjectURL(new Blob([data], { type: mime }));
    activeBlobUrls.push(url);
    return url;
  }

  function resolveRelPath(baseFile, ref) {
    const clean = String(ref || '').split('#')[0].split('?')[0].trim();
    if (!clean || /^(https?:|data:|blob:|\/)/i.test(clean)) return null;
    const baseDir = baseFile.includes('/') ? baseFile.slice(0, baseFile.lastIndexOf('/') + 1) : '';
    const parts = (baseDir + clean).split('/');
    const stack = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p || p === '.') continue;
      if (p === '..') stack.pop();
      else stack.push(p);
    }
    return stack.join('/');
  }

  function hotReloadSkin(rawEntries) {
    const res = validateEntries(rawEntries);
    const td = new TextDecoder('utf-8');
    loadedCustom = {
      id: (res.meta && res.meta.id) ? String(res.meta.id).trim() : 'custom-preview',
      meta: res.meta,
      files: res.files,
      validation: res
    };
    renderValidationBadge(res);

    if (!res.meta) return;

    revokeBlobs();
    const assetBlobMap = new Map();
    res.files.forEach(function (f) {
      const ext = extOf(f.relPath);
      if (ext !== '.css' && ext !== '.html') {
        assetBlobMap.set(f.relPath, makeBlobUrl(f.data, f.relPath));
      }
    });

    function rewriteCss(cssText, cssRel) {
      return cssText.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, function (full, q, ref) {
        const resolved = resolveRelPath(cssRel, ref);
        if (resolved && assetBlobMap.has(resolved)) {
          return 'url("' + assetBlobMap.get(resolved) + '")';
        }
        return full;
      });
    }

    function rewriteHtml(htmlText, htmlRel) {
      return htmlText.replace(/(src|href)\s*=\s*(['"])([^'"]+)\2/gi, function (full, attr, q, ref) {
        const resolved = resolveRelPath(htmlRel, ref);
        if (resolved && assetBlobMap.has(resolved)) {
          return attr + '="' + assetBlobMap.get(resolved) + '"';
        }
        return full;
      });
    }

    const fileMap = new Map();
    res.files.forEach(function (f) { fileMap.set(f.relPath, f); });

    const previewId = RESERVED_IDS.has(loadedCustom.id.toLowerCase())
      ? ('preview-' + loadedCustom.id)
      : loadedCustom.id;

    let themeCssUrl = '';
    if (res.meta.themeCss && fileMap.has(res.meta.themeCss)) {
      const css = rewriteCss(td.decode(fileMap.get(res.meta.themeCss).data), res.meta.themeCss);
      themeCssUrl = makeBlobUrl(new TextEncoder().encode(css), 'theme.css');
    }

    let homeCssUrl = '';
    if (res.meta.homeCss && fileMap.has(res.meta.homeCss)) {
      const css = rewriteCss(td.decode(fileMap.get(res.meta.homeCss).data), res.meta.homeCss);
      homeCssUrl = makeBlobUrl(new TextEncoder().encode(css), 'home.css');
    }

    let homeHtmlUrl = '';
    if (res.meta.homeHtml && fileMap.has(res.meta.homeHtml)) {
      const html = rewriteHtml(td.decode(fileMap.get(res.meta.homeHtml).data), res.meta.homeHtml);
      homeHtmlUrl = makeBlobUrl(new TextEncoder().encode(html), 'home.html');
    }

    let standbyCssUrl = '';
    if (res.meta.standbyCss && fileMap.has(res.meta.standbyCss)) {
      const css = rewriteCss(td.decode(fileMap.get(res.meta.standbyCss).data), res.meta.standbyCss);
      standbyCssUrl = makeBlobUrl(new TextEncoder().encode(css), 'standby.css');
    }

    let standbyHtmlUrl = '';
    if (res.meta.standbyHtml && fileMap.has(res.meta.standbyHtml)) {
      const html = rewriteHtml(td.decode(fileMap.get(res.meta.standbyHtml).data), res.meta.standbyHtml);
      standbyHtmlUrl = makeBlobUrl(new TextEncoder().encode(html), 'standby.html');
    }

    if (window.HecSkin) {
      window.HecSkin.register({
        id: previewId,
        name: (res.meta.name || previewId) + ' [Local]',
        nameEn: (res.meta.nameEn || res.meta.name || previewId) + ' [Local]',
        colorScheme: res.meta.colorScheme || 'dark',
        themeColor: res.meta.themeColor || '#121418',
        designW: res.meta.designW || 1280,
        designH: res.meta.designH || 800,
        themeCss: themeCssUrl,
        homeHtml: homeHtmlUrl,
        homeCss: homeCssUrl,
        standbyHtml: standbyHtmlUrl,
        standbyCss: standbyCssUrl,
        minAppVer: res.meta.minAppVer || '',
        canvas: res.meta.canvas || null,
        custom: true
      });
      window.HecSkin.apply(previewId, false);
    }
    refreshSkinDropdown();
  }

  // ---- Drag & Drop directory / ZIP ingestion ----
  function readFileEntry(entry, prefix) {
    return new Promise(function (resolve) {
      if (entry.isFile) {
        entry.file(function (file) {
          file.arrayBuffer().then(function (buf) {
            resolve([{ rawName: prefix ? (prefix + '/' + entry.name) : entry.name, data: new Uint8Array(buf), size: buf.byteLength }]);
          }).catch(function () { resolve([]); });
        }, function () { resolve([]); });
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        const acc = [];
        function readBatch() {
          reader.readEntries(function (batch) {
            if (!batch || batch.length === 0) {
              Promise.all(acc.map(function (ch) {
                return readFileEntry(ch, prefix ? (prefix + '/' + entry.name) : entry.name);
              })).then(function (nested) {
                resolve([].concat.apply([], nested));
              });
            } else {
              for (let i = 0; i < batch.length; i++) acc.push(batch[i]);
              readBatch();
            }
          }, function () { resolve([]); });
        }
        readBatch();
      } else {
        resolve([]);
      }
    });
  }

  async function handleZipFile(file) {
    try {
      const buf = await file.arrayBuffer();
      const entries = await readZipEntries(buf);
      hotReloadSkin(entries);
    } catch (e) {
      renderValidationBadge({ ok: false, errors: [{ code: 'ZIP_READ_ERROR', message: e.message }], warnings: [] });
    }
  }

  async function handleFileList(fileList) {
    if (!fileList || fileList.length === 0) return;
    if (fileList.length === 1 && fileList[0].name.toLowerCase().endsWith('.zip')) {
      await handleZipFile(fileList[0]);
      return;
    }
    const entries = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const buf = await f.arrayBuffer();
      const rel = f.webkitRelativePath || f.name;
      entries.push({ rawName: rel, data: new Uint8Array(buf), size: buf.byteLength });
    }
    hotReloadSkin(entries);
  }

  async function exportCurrentSkinZip() {
    let filesToPack = null;
    let zipName = 'hec-skin.zip';

    if (loadedCustom && loadedCustom.files && loadedCustom.files.length > 0 &&
        window.HecSkin && window.HecSkin.getId().replace(/^preview-/, '') === loadedCustom.id) {
      filesToPack = loadedCustom.files;
      zipName = (loadedCustom.id || 'custom-skin') + '.zip';
    } else if (window.HecSkin) {
      const cur = window.HecSkin.get();
      zipName = (cur.id || 'default') + '-skin.zip';
      const paths = ['skins/' + cur.id + '/skin.json'];
      if (cur.themeCss && !/^(blob:|data:|https?:)/i.test(cur.themeCss)) paths.push(cur.themeCss);
      if (cur.homeHtml && !/^(blob:|data:|https?:)/i.test(cur.homeHtml)) paths.push(cur.homeHtml);
      if (cur.homeCss && !/^(blob:|data:|https?:)/i.test(cur.homeCss)) paths.push(cur.homeCss);
      if (cur.standbyHtml && !/^(blob:|data:|https?:)/i.test(cur.standbyHtml)) paths.push(cur.standbyHtml);
      if (cur.standbyCss && !/^(blob:|data:|https?:)/i.test(cur.standbyCss)) paths.push(cur.standbyCss);

      filesToPack = [];
      for (let i = 0; i < paths.length; i++) {
        try {
          const resp = await fetch('./' + paths[i]);
          if (!resp.ok) continue;
          const buf = await resp.arrayBuffer();
          const rel = paths[i].replace(/^skins\/[^/]+\//, '');
          filesToPack.push({ relPath: rel, data: new Uint8Array(buf), size: buf.byteLength });
        } catch (_) {}
      }
    }

    if (!filesToPack || filesToPack.length === 0) return;
    const blob = await buildZipBlob(filesToPack);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }

  // ---- Resolution preset scaling ----
  const BAR_H = 38;
  let curPreset = 'auto';

  function applyResolution(preset) {
    curPreset = preset || 'auto';
    const body = document.body;
    const html = document.documentElement;
    if (!body) return;

    if (curPreset === 'auto') {
      html.style.background = '';
      html.style.overflow = '';
      body.style.width = '';
      body.style.height = '';
      body.style.position = '';
      body.style.left = '';
      body.style.top = '';
      body.style.transform = '';
      body.style.transformOrigin = '';
      body.style.boxShadow = '';
      body.style.paddingTop = BAR_H + 'px';
      if (window.__hecViewport) window.__hecViewport.apply(window.innerWidth, window.innerHeight - BAR_H, window.devicePixelRatio || 1);
      if (window.HecStudio) window.HecStudio.redraw();
      return;
    }

    const parts = curPreset.split('x');
    const tw = parseInt(parts[0], 10);
    const th = parseInt(parts[1], 10);
    if (!(tw > 0 && th > 0)) return;

    const availW = Math.max(320, window.innerWidth - 24);
    const availH = Math.max(240, window.innerHeight - BAR_H - 24);
    const scale = Math.min(1, availW / tw, availH / th);
    const left = Math.max(12, Math.round((window.innerWidth - tw * scale) / 2));
    const top = BAR_H + Math.max(12, Math.round((window.innerHeight - BAR_H - th * scale) / 2));

    html.style.background = '#090b0f';
    html.style.overflow = 'hidden';
    body.style.paddingTop = '0';
    body.style.position = 'fixed';
    body.style.left = left + 'px';
    body.style.top = top + 'px';
    body.style.width = tw + 'px';
    body.style.height = th + 'px';
    body.style.transformOrigin = 'top left';
    body.style.transform = 'scale(' + scale.toFixed(4) + ')';
    body.style.boxShadow = '0 12px 48px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.14)';

    if (window.__hecViewport) window.__hecViewport.apply(tw, th, 1);
    if (window.HecStudio) {
      requestAnimationFrame(function () { window.HecStudio.redraw(); });
    }
  }

  // ---- Studio Bar UI ----
  let barEl, skinSel, modalSel, resSel, valBtn, valPop, dropOverlay;

  function refreshSkinDropdown() {
    if (!skinSel || !window.HecSkin) return;
    const skins = window.HecSkin.list();
    const cur = window.HecSkin.getId();
    skinSel.innerHTML = skins.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === cur ? ' selected' : '') + '>' + (s.name || s.id) + '</option>';
    }).join('');
  }

  function renderValidationBadge(res) {
    if (!valBtn || !valPop) return;
    const errN = (res.errors || []).length;
    const warnN = (res.warnings || []).length;
    valBtn.hidden = false;
    if (errN > 0) {
      valBtn.className = 'sb-btn sb-bad';
      valBtn.textContent = '✕ ' + errN + ' 错误' + (warnN ? (' · ' + warnN + ' 警告') : '');
    } else if (warnN > 0) {
      valBtn.className = 'sb-btn sb-warn';
      valBtn.textContent = '⚠ ' + warnN + ' 警告';
    } else {
      valBtn.className = 'sb-btn sb-ok';
      valBtn.textContent = '✓ 校验通过';
    }

    const lines = [];
    (res.errors || []).forEach(function (e) {
      lines.push('<div class="sb-vrow err"><b>' + e.code + '</b> ' + e.message + '</div>');
    });
    (res.warnings || []).forEach(function (w) {
      lines.push('<div class="sb-vrow warn"><b>' + w.code + '</b> ' + w.message + '</div>');
    });
    if (lines.length === 0) {
      lines.push('<div class="sb-vrow ok"><b>PASS</b> 符合 HEC 皮肤规范（' + (res.files ? res.files.length : 0) + ' 个文件）</div>');
    }
    valPop.innerHTML = lines.join('');
  }

  function syncBarState(snap) {
    if (!barEl || !snap) return;
    barEl.querySelectorAll('[data-sb-scene]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-sb-scene') === snap.scene && snap.modal === 'none');
    });
    if (modalSel) modalSel.value = snap.modal || 'none';
    if (skinSel) skinSel.value = snap.skin || 'default';
    const langBtn = barEl.querySelector('#sbLang');
    if (langBtn) langBtn.textContent = snap.lang === 'en' ? 'EN' : '中文';
  }

  function mountBar() {
    const style = document.createElement('style');
    style.id = 'hecStudioBarStyle';
    style.textContent =
      '#hecStudioBar{position:fixed;top:0;left:0;right:0;height:38px;z-index:99999;background:rgba(13,16,22,.94);backdrop-filter:blur(10px);border-bottom:1px solid #2b3445;display:flex;align-items:center;gap:7px;padding:0 10px;font:12px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#dbe2ee;user-select:none;box-sizing:border-box}' +
      '#hecStudioBar .sb-brand{font-weight:800;color:#f5c078;letter-spacing:.03em;white-space:nowrap;margin-right:2px}' +
      '#hecStudioBar .sb-sep{width:1px;height:18px;background:#2b3445;flex:none}' +
      '#hecStudioBar select{height:26px;padding:0 7px;border-radius:6px;border:1px solid #323c4e;background:#161b24;color:#e8eaee;font:12px -apple-system,sans-serif;width:auto;cursor:pointer}' +
      '#hecStudioBar .sb-seg{display:inline-flex;border:1px solid #323c4e;border-radius:6px;overflow:hidden;background:#161b24}' +
      '#hecStudioBar .sb-seg button{height:24px;padding:0 8px;border:0;border-radius:0;background:transparent;color:#9aa4b5;font:600 11.5px -apple-system,sans-serif;cursor:pointer}' +
      '#hecStudioBar .sb-seg button+button{border-left:1px solid #2a3242}' +
      '#hecStudioBar .sb-seg button.on{background:#e8833a;color:#1a1208}' +
      '#hecStudioBar .sb-btn{height:26px;padding:0 9px;border-radius:6px;border:1px solid #323c4e;background:#1b2230;color:#dbe2ee;font:600 11.5px -apple-system,sans-serif;cursor:pointer;white-space:nowrap}' +
      '#hecStudioBar .sb-btn:hover{filter:brightness(1.15)}' +
      '#hecStudioBar .sb-btn.pri{background:#233554;border-color:#3b5d96;color:#b8d4ff}' +
      '#hecStudioBar .sb-btn.sb-ok{background:#173a2a;border-color:#2b6b4d;color:#8fe0b0}' +
      '#hecStudioBar .sb-btn.sb-warn{background:#3b2d16;border-color:#7a5d29;color:#ffd58a}' +
      '#hecStudioBar .sb-btn.sb-bad{background:#3d1d22;border-color:#7a333d;color:#f2a0aa}' +
      '#hecStudioBar .sb-sp{flex:1}' +
      '#hecStudioValPop{position:fixed;top:42px;right:12px;z-index:99999;width:min(420px,90vw);max-height:55vh;overflow-y:auto;background:#141820;border:1px solid #344055;border-radius:10px;padding:10px 12px;box-shadow:0 14px 36px rgba(0,0,0,.65);font:12px/1.5 ui-monospace,monospace;color:#dbe2ee}' +
      '#hecStudioValPop .sb-vrow{padding:4px 0;border-bottom:1px solid #222834}' +
      '#hecStudioValPop .sb-vrow:last-child{border-bottom:0}' +
      '#hecStudioValPop .sb-vrow.err b{color:#f2a0aa}' +
      '#hecStudioValPop .sb-vrow.warn b{color:#ffd58a}' +
      '#hecStudioValPop .sb-vrow.ok b{color:#8fe0b0}' +
      '#hecStudioDrop{position:fixed;inset:0;z-index:100000;background:rgba(10,14,22,.82);border:3px dashed #6ea8fe;display:flex;align-items:center;justify-content:center;font:700 20px -apple-system,sans-serif;color:#b8d4ff;pointer-events:none}' +
      '#hecStudioDrop[hidden]{display:none}';
    document.head.appendChild(style);

    barEl = document.createElement('div');
    barEl.id = 'hecStudioBar';
    barEl.innerHTML =
      '<span class="sb-brand">HEC Skin Studio</span>' +
      '<select id="sbSkin" title="Skin"></select>' +
      '<div class="sb-seg">' +
        '<button type="button" data-sb-scene="idle">Idle</button>' +
        '<button type="button" data-sb-scene="extracting">Extract</button>' +
        '<button type="button" data-sb-scene="takeover">Takeover</button>' +
        '<button type="button" data-sb-scene="sleep">Sleep</button>' +
        '<button type="button" data-sb-scene="standby">Standby</button>' +
      '</div>' +
      '<select id="sbModal" title="Modal">' +
        '<option value="none">Modal: None</option>' +
        '<option value="kp">Keypad</option>' +
        '<option value="curve">Pick Curve</option>' +
        '<option value="summary">Summary</option>' +
        '<option value="report">Report & AI</option>' +
        '<option value="equip">Smart Brew</option>' +
        '<option value="grinder">Grinder</option>' +
        '<option value="sleep">Sleep Confirm</option>' +
        '<option value="settings">Settings</option>' +
      '</select>' +
      '<select id="sbRes" title="Resolution Preset">' +
        '<option value="auto">Auto</option>' +
        '<option value="1280x800">1280×800</option>' +
        '<option value="2000x1200">2000×1200</option>' +
        '<option value="1920x1080">1920×1080</option>' +
        '<option value="800x1280">800×1280</option>' +
      '</select>' +
      '<button type="button" class="sb-btn" id="sbLang">中文</button>' +
      '<span class="sb-sp"></span>' +
      '<button type="button" class="sb-btn" id="sbVal" hidden></button>' +
      '<button type="button" class="sb-btn" id="sbLoadZip">导入 ZIP</button>' +
      '<button type="button" class="sb-btn" id="sbLoadDir">导入文件夹</button>' +
      '<button type="button" class="sb-btn pri" id="sbExport">导出 ZIP</button>' +
      '<input type="file" id="sbZipIn" accept=".zip" style="display:none">' +
      '<input type="file" id="sbDirIn" webkitdirectory multiple style="display:none">';

    valPop = document.createElement('div');
    valPop.id = 'hecStudioValPop';
    valPop.hidden = true;

    dropOverlay = document.createElement('div');
    dropOverlay.id = 'hecStudioDrop';
    dropOverlay.hidden = true;
    dropOverlay.textContent = '松开鼠标以热重载皮肤（支持文件夹或 .zip）';

    document.documentElement.appendChild(barEl);
    document.documentElement.appendChild(valPop);
    document.documentElement.appendChild(dropOverlay);

    skinSel = barEl.querySelector('#sbSkin');
    modalSel = barEl.querySelector('#sbModal');
    resSel = barEl.querySelector('#sbRes');
    valBtn = barEl.querySelector('#sbVal');

    refreshSkinDropdown();

    skinSel.addEventListener('change', function () {
      if (window.HecStudio) window.HecStudio.setSkin(skinSel.value);
    });
    barEl.querySelectorAll('[data-sb-scene]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (window.HecStudio) window.HecStudio.setScene(btn.getAttribute('data-sb-scene'));
      });
    });
    modalSel.addEventListener('change', function () {
      if (window.HecStudio) window.HecStudio.setModal(modalSel.value);
    });
    resSel.addEventListener('change', function () {
      applyResolution(resSel.value);
    });
    barEl.querySelector('#sbLang').addEventListener('click', function () {
      if (!window.HecStudio) return;
      const cur = window.HecStudio.getState().lang;
      window.HecStudio.setLang(cur === 'en' ? 'zh' : 'en');
    });
    valBtn.addEventListener('click', function () {
      valPop.hidden = !valPop.hidden;
    });
    barEl.querySelector('#sbLoadZip').addEventListener('click', function () {
      barEl.querySelector('#sbZipIn').click();
    });
    barEl.querySelector('#sbLoadDir').addEventListener('click', function () {
      barEl.querySelector('#sbDirIn').click();
    });
    barEl.querySelector('#sbZipIn').addEventListener('change', function (e) {
      handleFileList(e.target.files);
      e.target.value = '';
    });
    barEl.querySelector('#sbDirIn').addEventListener('change', function (e) {
      handleFileList(e.target.files);
      e.target.value = '';
    });
    barEl.querySelector('#sbExport').addEventListener('click', exportCurrentSkinZip);

    // Drag & Drop handlers
    let dragDepth = 0;
    window.addEventListener('dragenter', function (e) {
      e.preventDefault();
      dragDepth++;
      dropOverlay.hidden = false;
    });
    window.addEventListener('dragover', function (e) {
      e.preventDefault();
    });
    window.addEventListener('dragleave', function () {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropOverlay.hidden = true;
    });
    window.addEventListener('drop', async function (e) {
      e.preventDefault();
      dragDepth = 0;
      dropOverlay.hidden = true;
      const dt = e.dataTransfer;
      if (!dt) return;

      if (dt.items && dt.items.length > 0 && typeof dt.items[0].webkitGetAsEntry === 'function') {
        const firstEntry = dt.items[0].webkitGetAsEntry();
        if (firstEntry && firstEntry.isDirectory) {
          const entries = await readFileEntry(firstEntry, '');
          hotReloadSkin(entries);
          return;
        }
      }
      if (dt.files && dt.files.length > 0) {
        await handleFileList(dt.files);
      }
    });

    window.addEventListener('resize', function () {
      if (curPreset !== 'auto') applyResolution(curPreset);
    });

    if (window.HecStudio) {
      window.HecStudio.onChange(syncBarState);
      const initSnap = window.HecStudio.getState();
      syncBarState(initSnap);
      if (initSnap.initW > 0 && initSnap.initH > 0) {
        const key = initSnap.initW + 'x' + initSnap.initH;
        if (Array.from(resSel.options).some(function (o) { return o.value === key; })) {
          resSel.value = key;
        }
        applyResolution(key);
      } else {
        applyResolution('auto');
      }
    } else {
      applyResolution('auto');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountBar);
  } else {
    mountBar();
  }
})();
