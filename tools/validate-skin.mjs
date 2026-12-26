#!/usr/bin/env node
/**
 * HEC Skin Validator & Packager (Node ESM, zero external dependencies).
 * Strictly aligned with SkinStore.java & skin.js sanitization rules.
 *
 * Usage:
 *   node validate-skin.mjs <skin-dir-or-zip> [--pack <out.zip>]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;
const SAFE_REL_PATTERN = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
const RESERVED_IDS = new Set(['default', 'light', 'oled', 'barista', 'rose', '_dev_live']);
const ALLOWED_EXT = new Set([
  '.json', '.css', '.html', '.svg', '.png', '.jpg', '.jpeg', '.webp',
  '.woff2', '.woff', '.ttf', '.otf'
]);
const MAX_TOTAL_BYTES = 8 * 1024 * 1024;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_FILES = 60;
const PREVIEW_EXT = new Set(['.webp', '.png']);
const PREVIEW_CANDIDATES = ['preview.webp', 'preview.png'];
const RECOMMENDED_PREVIEW_BYTES = 120 * 1024;
const MAX_PREVIEW_BYTES = 512 * 1024;

const BLOCKED_TAGS = new Set([
  'script', 'iframe', 'object', 'embed', 'link', 'style',
  'meta', 'base', 'form', 'noscript', 'template',
  'svg', 'math', 'foreignobject', 'set', 'animate',
  'animatemotion', 'animatetransform', 'use', 'feimage'
]);
const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster']);
const DANGEROUS_URL_RE = /^(?:javascript|vbscript|data\s*:\s*text\/html)/i;

const KNOWN_ACTIONS = new Set([
  'pick-curve', 'select-fav-1', 'select-fav-2', 'new-curve', 'edit-curve', 'import-curve-share',
  'temp-up', 'temp-down', 'temp-keypad',
  'weight-up', 'weight-down', 'weight-keypad',
  'equip-open', 'equip-toggle', 'equip-tools',
  'tare', 'conn', 'alg-mode', 'sleep', 'grinder', 'review-score', 'settings', 'mode-replay'
]);
const KNOWN_SLOTS = new Set(['charts', 'takeover', 'grinder', 'bean']);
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
  'equipOn', 'hasEquipTool',
  'fav1Name', 'fav2Name', 'fav1Empty', 'fav2Empty', 'activeFav'
]);

function isValidSkinId(id) {
  return typeof id === 'string' && ID_PATTERN.test(id);
}

function isAllowedExt(p) {
  if (typeof p !== 'string') return false;
  const lower = p.toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot < 0) return false;
  return ALLOWED_EXT.has(lower.slice(dot));
}

function isPreviewExt(p) {
  if (typeof p !== 'string') return false;
  const lower = p.toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot < 0) return false;
  return PREVIEW_EXT.has(lower.slice(dot));
}

function isValidPreviewImage(buf, relPath) {
  if (!Buffer.isBuffer(buf)) return false;
  const lower = relPath.toLowerCase();
  if (lower.endsWith('.png')) {
    return buf.length >= 24 &&
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
  }
  if (lower.endsWith('.webp')) {
    return buf.length >= 16 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}

function validatePreviewAsset(rel, asset, errors, warnings) {
  if (!isPreviewExt(rel)) {
    errors.push({ code: 'INVALID_PREVIEW_EXT', path: rel, message: `封面图仅支持 .webp 或 .png（推荐 preview.webp）: ${rel}` });
    return;
  }
  if (asset.size > MAX_PREVIEW_BYTES) {
    errors.push({ code: 'PREVIEW_TOO_LARGE', path: rel, message: `封面图超过 512KB 上限: ${rel} (${asset.size} bytes)` });
  } else if (asset.size > RECOMMENDED_PREVIEW_BYTES) {
    warnings.push({ code: 'PREVIEW_SIZE_RECOMMENDED', path: rel, message: `封面图超过建议体积 120KB: ${rel} (${(asset.size / 1024).toFixed(1)} KB)` });
  }
  if (!isValidPreviewImage(asset.data, rel)) {
    errors.push({ code: 'INVALID_PREVIEW_IMAGE', path: rel, message: `封面图文件头无效或非合法图片（防止伪装脚本）: ${rel}` });
  }
}

function isSafeRelPath(rel) {
  if (typeof rel !== 'string' || rel.length === 0) return false;
  if (rel.includes('..') || rel.includes('\\') || !SAFE_REL_PATTERN.test(rel)) return false;
  for (const seg of rel.split('/')) {
    if (seg === '.' || seg === '..') return false;
  }
  return true;
}

function isIgnoredEntry(name) {
  return name.startsWith('__MACOSX/') || name.endsWith('/.DS_Store') || name === '.DS_Store';
}

// ---- Minimal CRC32 & ZIP reader/writer (zero deps, compatible with Java ZipInputStream) ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function readZipEntries(zipBuf) {
  let eocdOffset = -1;
  const minOff = Math.max(0, zipBuf.length - 65557);
  for (let i = zipBuf.length - 22; i >= minOff; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid ZIP: EOCD signature not found');

  const cdCount = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  const entries = [];
  let pos = cdOffset;

  for (let i = 0; i < cdCount; i++) {
    if (pos + 46 > zipBuf.length || zipBuf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Invalid ZIP: corrupt central directory header');
    }
    const method = zipBuf.readUInt16LE(pos + 10);
    const compSize = zipBuf.readUInt32LE(pos + 20);
    const uncompSize = zipBuf.readUInt32LE(pos + 24);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localOff = zipBuf.readUInt32LE(pos + 42);
    const rawName = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    const isDir = rawName.endsWith('/');
    if (isDir) continue;

    if (localOff + 30 > zipBuf.length || zipBuf.readUInt32LE(localOff) !== 0x04034b50) {
      throw new Error(`Invalid ZIP: corrupt local header for ${rawName}`);
    }
    const lNameLen = zipBuf.readUInt16LE(localOff + 26);
    const lExtraLen = zipBuf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const compData = zipBuf.subarray(dataStart, dataStart + compSize);

    let data;
    if (method === 0) {
      data = Buffer.from(compData);
    } else if (method === 8) {
      data = zlib.inflateRawSync(compData, { maxOutputLength: MAX_FILE_BYTES + 1 });
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for ${rawName}`);
    }
    entries.push({ rawName, size: data.length, uncompSize, data });
  }
  return entries;
}

function buildZip(files) {
  // Deterministic ordering for reproducible SHA256
  const sorted = [...files].sort((a, b) => a.relPath.localeCompare(b.relPath));
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const f of sorted) {
    const nameBuf = Buffer.from(f.relPath, 'utf8');
    const raw = f.data;
    const deflated = raw.length > 0 ? zlib.deflateRawSync(raw, { level: 9 }) : Buffer.alloc(0);
    const useDeflate = deflated.length < raw.length;
    const body = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10); // mod time
    lfh.writeUInt16LE(0x5421, 12); // mod date (2022-01-01 fixed for determinism)
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(body.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);

    localParts.push(lfh, nameBuf, body);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8 flag
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0x5421, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(body.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);

    cdParts.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + body.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(sorted.length, 8);
  eocd.writeUInt16LE(sorted.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// ---- Directory scanner ----

function collectDirEntries(rootDir, errors) {
  const realRoot = fs.realpathSync(rootDir);
  const entries = [];

  function walk(curDir, relPrefix) {
    const items = fs.readdirSync(curDir, { withFileTypes: true });
    items.sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      const rel = relPrefix ? `${relPrefix}/${item.name}` : item.name;
      if (isIgnoredEntry(rel)) continue;
      const full = path.join(curDir, item.name);
      let realFull;
      try {
        realFull = fs.realpathSync(full);
      } catch (e) {
        errors.push({ code: 'UNREADABLE_PATH', path: rel, message: `无法访问路径: ${rel}` });
        continue;
      }
      const relToRoot = path.relative(realRoot, realFull);
      if (relToRoot.startsWith('..') || path.isAbsolute(relToRoot)) {
        errors.push({ code: 'PATH_TRAVERSAL', path: rel, message: `路径越界（符号链接指向目录外）: ${rel}` });
        continue;
      }
      const st = fs.statSync(realFull);
      if (st.isDirectory()) {
        walk(full, rel);
      } else if (st.isFile()) {
        entries.push({ rawName: rel, size: st.size, fullPath: realFull, data: null });
      }
    }
  }

  walk(rootDir, '');
  return entries;
}

// ---- homeHtml static security & contract check ----

function validateHomeHtml(html, relPath, errors, warnings, fieldName = 'homeHtml') {
  const isStandby = fieldName === 'standbyHtml';
  const stripped = html.replace(/<!--[\s\S]*?-->/g, '');
  const tagRe = /<\s*\/?\s*([a-zA-Z][a-zA-Z0-9:-]*)([^>]*?)>/g;
  let m;
  while ((m = tagRe.exec(stripped)) !== null) {
    const fullTag = m[0];
    const tagName = m[1].toLowerCase();
    const attrStr = m[2] || '';

    if (BLOCKED_TAGS.has(tagName) && !fullTag.startsWith('</')) {
      errors.push({
        code: 'HTML_BLOCKED_TAG',
        path: relPath,
        message: `${fieldName} 禁止使用 <${tagName}> 标签（会被 skin.js 消毒移除）`
      });
    }

    if (fullTag.startsWith('</')) continue;

    // Parse attributes on opening tag
    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let am;
    while ((am = attrRe.exec(attrStr)) !== null) {
      const attrName = am[1].toLowerCase();
      const attrVal = (am[2] ?? am[3] ?? am[4] ?? '').trim();

      if (attrName.startsWith('on') && attrName.length > 2) {
        errors.push({
          code: 'HTML_INLINE_EVENT',
          path: relPath,
          message: `${fieldName} 禁止内联事件属性 ${attrName}`
        });
      }

      if (URL_ATTRS.has(attrName)) {
        const cleaned = attrVal.replace(/[\u0000-\u0020]+/g, '');
        if (DANGEROUS_URL_RE.test(cleaned)) {
          errors.push({
            code: 'HTML_DANGEROUS_URL',
            path: relPath,
            message: `${fieldName} 禁止危险 URL 协议 (${attrName}="${attrVal.slice(0, 40)}")`
          });
        }
      }

      if (isStandby) {
        if (attrName === 'data-hec-action') {
          warnings.push({
            code: 'STANDBY_ACTION_IGNORED',
            path: relPath,
            message: `standbyHtml 会忽略 data-hec-action="${attrVal}"（待机页单点固定回首页）`
          });
        }
        if (attrName === 'data-hec-slot') {
          warnings.push({
            code: 'STANDBY_SLOT_IGNORED',
            path: relPath,
            message: `standbyHtml 禁止使用 data-hec-slot="${attrVal}"（运行时会被移除）`
          });
        }
        if (attrName === 'data-hec-bind' && attrVal && !KNOWN_STANDBY_BINDS.has(attrVal)) {
          warnings.push({
            code: 'UNKNOWN_STANDBY_BIND',
            path: relPath,
            message: `未知的待机绑定 data-hec-bind="${attrVal}"`
          });
        }
      } else {
        if (attrName === 'data-hec-action' && attrVal && !KNOWN_ACTIONS.has(attrVal)) {
          warnings.push({
            code: 'UNKNOWN_ACTION',
            path: relPath,
            message: `未知的 data-hec-action="${attrVal}"`
          });
        }
        if (attrName === 'data-hec-slot' && attrVal && !KNOWN_SLOTS.has(attrVal)) {
          warnings.push({
            code: 'UNKNOWN_SLOT',
            path: relPath,
            message: `未知的 data-hec-slot="${attrVal}"`
          });
        }
        if ((attrName === 'data-hec-bind' || attrName === 'data-hec-show' || attrName === 'data-hec-hide')
          && attrVal && !KNOWN_STATES.has(attrVal)) {
          warnings.push({
            code: 'UNKNOWN_STATE_KEY',
            path: relPath,
            message: `未知的 ${attrName}="${attrVal}"`
          });
        }
      }
    }
  }
}

// ---- Core validator ----

export function validateSkin(inputPath) {
  const errors = [];
  const warnings = [];
  const absInput = path.resolve(inputPath);
  const failResult = (code, message) => ({
    report: {
      ok: false,
      input: absInput,
      skin: null,
      stats: null,
      errors: [{ code, message }],
      warnings
    },
    normalizedFiles: []
  });

  if (!fs.existsSync(absInput)) {
    return failResult('INPUT_NOT_FOUND', `路径不存在: ${absInput}`);
  }

  const stat = fs.statSync(absInput);
  const isZip = stat.isFile() && absInput.toLowerCase().endsWith('.zip');
  let rawEntries = [];
  let inputZipSha256 = null;
  let inputZipBytes = null;

  if (isZip) {
    try {
      const zipBuf = fs.readFileSync(absInput);
      inputZipBytes = zipBuf.length;
      inputZipSha256 = sha256Hex(zipBuf);
      rawEntries = readZipEntries(zipBuf);
    } catch (e) {
      return failResult('ZIP_READ_ERROR', e.message);
    }
  } else if (stat.isDirectory()) {
    rawEntries = collectDirEntries(absInput, errors);
  } else {
    return failResult('INVALID_INPUT', '输入必须是皮肤目录或 .zip 文件');
  }

  // Filter & validate entries (mirrors SkinStore.importZipStream)
  let count = 0;
  let totalBytes = 0;
  const validFiles = [];

  for (const entry of rawEntries) {
    const normalized = entry.rawName.replace(/\\/g, '/');
    if (isIgnoredEntry(normalized)) continue;

    if (!isSafeRelPath(entry.rawName) || !isSafeRelPath(normalized)) {
      errors.push({ code: 'UNSAFE_PATH', path: entry.rawName, message: `包含非法或越界路径: ${entry.rawName}` });
      continue;
    }

    if (!isAllowedExt(normalized)) {
      errors.push({ code: 'DISALLOWED_EXT', path: normalized, message: `不支持的文件类型（禁止脚本）: ${normalized}` });
      continue;
    }

    count++;
    if (count > MAX_FILES) {
      errors.push({ code: 'TOO_MANY_FILES', message: `文件数量超过上限 (${MAX_FILES})` });
      break;
    }

    if (entry.size > MAX_FILE_BYTES) {
      errors.push({ code: 'FILE_TOO_LARGE', path: normalized, message: `单文件超过 2MB: ${normalized} (${entry.size} bytes)` });
    }
    totalBytes += entry.size;
    if (totalBytes > MAX_TOTAL_BYTES) {
      errors.push({ code: 'TOTAL_TOO_LARGE', message: `皮肤包总大小超过 8MB (${totalBytes} bytes)` });
    }

    const data = entry.data ?? fs.readFileSync(entry.fullPath);
    validFiles.push({ relPath: normalized, size: data.length, data });
  }

  if (count === 0 && errors.length === 0) {
    errors.push({ code: 'EMPTY_PACKAGE', message: '皮肤目录或压缩包为空' });
  }

  // Locate skin.json (root or single top-level directory, matching SkinStore.java)
  const fileMap = new Map(validFiles.map((f) => [f.relPath, f]));
  let rootPrefix = '';
  let manifestEntry = fileMap.get('skin.json');

  if (!manifestEntry) {
    const topDirs = new Set(validFiles.map((f) => f.relPath.split('/')[0]));
    if (topDirs.size === 1) {
      const onlyTop = [...topDirs][0];
      const nested = fileMap.get(`${onlyTop}/skin.json`);
      if (nested) {
        rootPrefix = `${onlyTop}/`;
        manifestEntry = nested;
      }
    }
  }

  let meta = null;
  if (!manifestEntry) {
    errors.push({ code: 'MISSING_MANIFEST', message: '缺少 skin.json' });
  } else {
    try {
      const parsed = JSON.parse(manifestEntry.data.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        errors.push({ code: 'INVALID_MANIFEST', message: 'skin.json 根节点必须是 JSON 对象' });
      } else {
        meta = parsed;
      }
    } catch (e) {
      errors.push({ code: 'INVALID_JSON', path: manifestEntry.relPath, message: `skin.json 解析失败: ${e.message}` });
    }
  }

  const contentMap = new Map();
  for (const f of validFiles) {
    if (rootPrefix && f.relPath.startsWith(rootPrefix)) {
      contentMap.set(f.relPath.slice(rootPrefix.length), f);
    } else if (!rootPrefix) {
      contentMap.set(f.relPath, f);
    }
  }

  if (meta) {
    const id = typeof meta.id === 'string' ? meta.id.trim() : '';
    const name = typeof meta.name === 'string' ? meta.name.trim() : '';

    if (!isValidSkinId(id)) {
      errors.push({ code: 'INVALID_ID', message: 'skin.json 的 id 不合法（仅限字母/数字/_/-，1~40位）' });
    } else if (RESERVED_IDS.has(id.toLowerCase())) {
      errors.push({ code: 'RESERVED_ID', message: `id 与内置皮肤冲突: ${id}` });
    }

    if (!name) {
      errors.push({ code: 'MISSING_NAME', message: 'skin.json 缺少 name' });
    }

    if (meta.colorScheme !== undefined && meta.colorScheme !== 'dark' && meta.colorScheme !== 'light') {
      errors.push({ code: 'INVALID_COLOR_SCHEME', message: `colorScheme 必须是 "dark" 或 "light"，当前为: ${meta.colorScheme}` });
    }
    if (meta.designW !== undefined && (typeof meta.designW !== 'number' || !Number.isFinite(meta.designW) || meta.designW <= 0)) {
      errors.push({ code: 'INVALID_DESIGN_SIZE', message: 'designW 必须是正数' });
    }
    if (meta.designH !== undefined && (typeof meta.designH !== 'number' || !Number.isFinite(meta.designH) || meta.designH <= 0)) {
      errors.push({ code: 'INVALID_DESIGN_SIZE', message: 'designH 必须是正数' });
    }

    if (meta.minAppVer !== undefined && meta.minAppVer !== null && !(typeof meta.minAppVer === 'string' && meta.minAppVer.trim() === '')) {
      if (typeof meta.minAppVer !== 'string' || !MIN_APP_VER_RE.test(meta.minAppVer.trim())) {
        errors.push({ code: 'INVALID_MIN_APP_VER', path: 'minAppVer', message: `minAppVer 格式不合法（示例 "1.71" 或 "1.71.0"）: ${meta.minAppVer}` });
      }
    }

    for (const field of ['themeCss', 'homeHtml', 'homeCss', 'standbyHtml', 'standbyCss']) {
      const val = meta[field];
      if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) continue;
      if (typeof val !== 'string') {
        errors.push({ code: 'INVALID_ASSET_FIELD', path: field, message: `${field} 必须是字符串` });
        continue;
      }
      const rel = val.trim();
      if (!isSafeRelPath(rel) || !isAllowedExt(rel)) {
        errors.push({ code: 'INVALID_ASSET_PATH', path: rel, message: `资源路径不合法 (${field}): ${rel}` });
        continue;
      }
      const asset = contentMap.get(rel);
      if (!asset) {
        errors.push({ code: 'MISSING_ASSET', path: rel, message: `缺少声明的资源文件 (${field}): ${rel}` });
        continue;
      }
      if (field === 'homeHtml' || field === 'standbyHtml') {
        validateHomeHtml(asset.data.toString('utf8'), rel, errors, warnings, field);
      }
    }

    // Validate optional preview cover (declared meta.preview or root preview.webp / preview.png)
    const rawPreview = meta.preview;
    if (rawPreview !== undefined && rawPreview !== null && !(typeof rawPreview === 'string' && rawPreview.trim() === '')) {
      if (typeof rawPreview !== 'string') {
        errors.push({ code: 'INVALID_ASSET_FIELD', path: 'preview', message: 'preview 必须是字符串' });
      } else {
        const rel = rawPreview.trim();
        if (!isSafeRelPath(rel)) {
          errors.push({ code: 'INVALID_ASSET_PATH', path: rel, message: `封面路径不合法 (preview): ${rel}` });
        } else if (!isPreviewExt(rel)) {
          errors.push({ code: 'INVALID_PREVIEW_EXT', path: rel, message: `封面图仅支持 .webp 或 .png（推荐 preview.webp）: ${rel}` });
        } else {
          const asset = contentMap.get(rel);
          if (!asset) {
            errors.push({ code: 'MISSING_ASSET', path: rel, message: `缺少声明的封面文件 (preview): ${rel}` });
          } else {
            validatePreviewAsset(rel, asset, errors, warnings);
            meta._resolvedPreview = rel;
          }
        }
      }
    } else {
      let foundPreview = null;
      for (const cand of PREVIEW_CANDIDATES) {
        const asset = contentMap.get(cand);
        if (asset) {
          foundPreview = { rel: cand, asset };
          break;
        }
      }
      if (foundPreview) {
        validatePreviewAsset(foundPreview.rel, foundPreview.asset, errors, warnings);
        meta._resolvedPreview = foundPreview.rel;
      } else {
        warnings.push({
          code: 'MISSING_PREVIEW',
          message: '缺少封面图 preview.webp（建议 16:10 横屏 960x600 或 1280x800，≤120KB，兼容 preview.png）'
        });
      }
    }
  }

  const normalizedFiles = [...contentMap.entries()].map(([relPath, f]) => ({
    relPath,
    size: f.size,
    data: f.data
  }));

  const report = {
    ok: errors.length === 0,
    input: absInput,
    skin: meta ? {
      id: typeof meta.id === 'string' ? meta.id.trim() : null,
      name: typeof meta.name === 'string' ? meta.name.trim() : null,
      version: meta.version ?? null,
      preview: meta._resolvedPreview || null
    } : null,
    stats: {
      fileCount: count,
      totalBytes,
      maxFiles: MAX_FILES,
      maxFileBytes: MAX_FILE_BYTES,
      maxTotalBytes: MAX_TOTAL_BYTES
    },
    ...(inputZipSha256 ? { zip: { bytes: inputZipBytes, sha256: inputZipSha256 } } : {}),
    errors,
    warnings
  };

  return { report, normalizedFiles };
}

// ---- CLI entry ----

function main() {
  const args = process.argv.slice(2);
  let inputPath = null;
  let packOut = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--pack') {
      packOut = args[++i];
      if (!packOut) {
        console.error(JSON.stringify({ ok: false, errors: [{ code: 'CLI_ERROR', message: '--pack 需要指定输出路径' }] }, null, 2));
        process.exit(1);
      }
    } else if (args[i] === '-h' || args[i] === '--help') {
      console.log('Usage: node validate-skin.mjs <skin-dir-or-zip> [--pack <out.zip>]');
      process.exit(0);
    } else if (!inputPath) {
      inputPath = args[i];
    }
  }

  if (!inputPath) {
    console.error(JSON.stringify({ ok: false, errors: [{ code: 'CLI_ERROR', message: '请指定皮肤目录或 .zip 路径' }] }, null, 2));
    process.exit(1);
  }

  const { report, normalizedFiles } = validateSkin(inputPath);

  if (packOut && report.ok) {
    const absOut = path.resolve(packOut);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    const zipBuf = buildZip(normalizedFiles);
    fs.writeFileSync(absOut, zipBuf);
    report.pack = {
      path: absOut,
      bytes: zipBuf.length,
      sha256: sha256Hex(zipBuf)
    };
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirectRun) main();
