#!/usr/bin/env node
/**
 * HEC Online Skins Catalog Builder (Node ESM, zero external dependencies).
 *
 * Scans skins/* (or explicit --skin dirs), validates and packs each skin via
 * validate-skin.mjs, and writes skins.json compatible with dl.hec.fan/skins.json.
 *
 * Usage:
 *   node build-catalog.mjs [--skins-dir <dir>] [--skin <dir> ...] [--out <out-dir>]
 *                          [--cf-origin https://dl.hec.fan]
 *                          [--release-repo ladiosupp/HECrelease]
 *                          [--release-tag skins]
 *                          [--strict-dir-name]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArgs(argv) {
  const opts = {
    skinsDir: null,
    explicitSkins: [],
    outDir: path.resolve(process.cwd(), 'dist-skins'),
    cfOrigin: 'https://dl.hec.fan',
    releaseRepo: 'ladiosupp/HECrelease',
    releaseTag: 'skins',
    validatorPath: null,
    strictDirName: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--skins-dir') {
      opts.skinsDir = path.resolve(argv[++i] || '');
    } else if (a === '--skin') {
      opts.explicitSkins.push(path.resolve(argv[++i] || ''));
    } else if (a === '--out') {
      opts.outDir = path.resolve(argv[++i] || '');
    } else if (a === '--cf-origin') {
      opts.cfOrigin = String(argv[++i] || '').replace(/\/+$/, '');
    } else if (a === '--release-repo') {
      opts.releaseRepo = String(argv[++i] || '').trim();
    } else if (a === '--release-tag') {
      opts.releaseTag = String(argv[++i] || '').trim();
    } else if (a === '--validator') {
      opts.validatorPath = path.resolve(argv[++i] || '');
    } else if (a === '--strict-dir-name') {
      opts.strictDirName = true;
    } else if (a === '-h' || a === '--help') {
      console.log('Usage: node build-catalog.mjs [--skins-dir <dir>] [--skin <dir> ...] [--out <out-dir>] [--strict-dir-name]');
      process.exit(0);
    }
  }
  if (!opts.skinsDir && opts.explicitSkins.length === 0) {
    opts.skinsDir = path.resolve(process.cwd(), 'skins');
  }
  return opts;
}

function resolveValidator(explicit) {
  const candidates = explicit
    ? [explicit]
    : [
        path.resolve(__dirname, 'validate-skin.mjs'),
        path.resolve(__dirname, '../skin-kit/validate-skin.mjs'),
        path.resolve(process.cwd(), 'tools/validate-skin.mjs')
      ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`validate-skin.mjs not found. Checked: ${candidates.join(', ')}`);
}

function discoverSkinDirs(opts) {
  const dirs = [];
  if (opts.skinsDir) {
    if (!fs.existsSync(opts.skinsDir)) {
      throw new Error(`Skins directory not found: ${opts.skinsDir}`);
    }
    const items = fs.readdirSync(opts.skinsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      dirs.push({ dirName: item.name, fullPath: path.join(opts.skinsDir, item.name), fromScan: true });
    }
  }
  for (const fullPath of opts.explicitSkins) {
    dirs.push({ dirName: path.basename(fullPath), fullPath, fromScan: false });
  }
  return dirs;
}

function runValidateAndPack(validatorPath, skinDir, outZip) {
  try {
    const stdout = execFileSync(process.execPath, [validatorPath, skinDir, '--pack', outZip], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return JSON.parse(stdout);
  } catch (err) {
    const raw = (err.stdout || err.stderr || '').toString().trim();
    try {
      return JSON.parse(raw);
    } catch (_) {
      return { ok: false, errors: [{ code: 'VALIDATOR_EXEC_ERROR', message: raw || err.message }] };
    }
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const validatorPath = resolveValidator(opts.validatorPath);
  const skinDirs = discoverSkinDirs(opts);

  fs.mkdirSync(opts.outDir, { recursive: true });

  const catalog = [];
  const seenIds = new Set();
  const errors = [];
  const warnings = [];

  for (const item of skinDirs) {
    const manifestPath = path.join(item.fullPath, 'skin.json');
    if (!fs.existsSync(manifestPath)) {
      errors.push({ skin: item.dirName, code: 'MISSING_MANIFEST', message: `缺少 skin.json: ${item.fullPath}` });
      continue;
    }

    let meta;
    try {
      meta = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (e) {
      errors.push({ skin: item.dirName, code: 'INVALID_JSON', message: `skin.json 解析失败: ${e.message}` });
      continue;
    }

    const id = typeof meta.id === 'string' ? meta.id.trim() : '';
    if (!id) {
      errors.push({ skin: item.dirName, code: 'INVALID_ID', message: 'skin.json 缺少 id' });
      continue;
    }

    if (item.fromScan && opts.strictDirName && item.dirName !== id) {
      errors.push({
        skin: item.dirName,
        code: 'DIR_ID_MISMATCH',
        message: `目录名 (${item.dirName}) 必须与 skin.json 的 id (${id}) 一致`
      });
      continue;
    }

    if (seenIds.has(id)) {
      errors.push({ skin: item.dirName, code: 'DUPLICATE_ID', message: `重复的皮肤 id: ${id}` });
      continue;
    }
    seenIds.add(id);

    const file = `${id}.zip`;
    const zipPath = path.join(opts.outDir, file);
    const report = runValidateAndPack(validatorPath, item.fullPath, zipPath);

    if (!report.ok || !report.pack) {
      errors.push({
        skin: id,
        code: 'VALIDATION_FAILED',
        message: `皮肤校验失败: ${id}`,
        details: report.errors || []
      });
      continue;
    }

    if (Array.isArray(report.warnings) && report.warnings.length > 0) {
      warnings.push({ skin: id, warnings: report.warnings });
    }

    const encodedTag = encodeURIComponent(opts.releaseTag);
    const encodedFile = encodeURIComponent(file);

    // Auto-detect preview cover (validated preview field, else preview.webp / preview.png)
    let previewRel = (report.skin && report.skin.preview) || '';
    if (!previewRel && typeof meta.preview === 'string' && meta.preview.trim()) {
      previewRel = meta.preview.trim();
    }
    if (!previewRel) {
      for (const cand of ['preview.webp', 'preview.png']) {
        if (fs.existsSync(path.join(item.fullPath, cand))) {
          previewRel = cand;
          break;
        }
      }
    }
    let previewFile = null;
    let previewUrl = null;
    let previewFallback = null;
    if (previewRel) {
      const previewExt = path.extname(previewRel).toLowerCase();
      const previewSrc = path.join(item.fullPath, previewRel);
      if ((previewExt === '.webp' || previewExt === '.png') && fs.existsSync(previewSrc)) {
        previewFile = `${id}-preview${previewExt}`;
        fs.copyFileSync(previewSrc, path.join(opts.outDir, previewFile));
        const encodedPreview = encodeURIComponent(previewFile);
        previewUrl = `${opts.cfOrigin}/file/hec/${encodedTag}/${encodedPreview}`;
        previewFallback = `https://github.com/${opts.releaseRepo}/releases/download/${encodedTag}/${encodedPreview}`;
      }
    }

    const entry = {
      id,
      name: String(meta.name || id).trim(),
      ...(meta.nameEn ? { nameEn: String(meta.nameEn).trim() } : {}),
      version: String(meta.version || '1.0.0').trim(),
      ...(meta.author ? { author: String(meta.author).trim() } : {}),
      ...(meta.description ? { description: String(meta.description).trim() } : {}),
      colorScheme: meta.colorScheme === 'light' ? 'light' : 'dark',
      ...(meta.themeColor ? { themeColor: String(meta.themeColor).trim() } : {}),
      hasCustomHome: Boolean(meta.homeHtml && String(meta.homeHtml).trim()),
      hasCustomStandby: Boolean(meta.standbyHtml && String(meta.standbyHtml).trim()),
      ...(meta.minAppVer && String(meta.minAppVer).trim() ? { minAppVer: String(meta.minAppVer).trim() } : {}),
      file,
      size: report.pack.bytes,
      sha256: report.pack.sha256,
      cfUrl: `${opts.cfOrigin}/file/hec/${encodedTag}/${encodedFile}`,
      githubUrl: `https://github.com/${opts.releaseRepo}/releases/download/${encodedTag}/${encodedFile}`,
      ...(previewUrl ? { preview: previewUrl, previewFallback } : {})
    };
    catalog.push(entry);
  }

  catalog.sort((a, b) => a.id.localeCompare(b.id));

  const catalogObj = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    skins: catalog
  };

  const catalogPath = path.join(opts.outDir, 'skins.json');
  if (errors.length === 0) {
    fs.writeFileSync(catalogPath, JSON.stringify(catalogObj, null, 2) + '\n', 'utf8');
  }

  const summary = {
    ok: errors.length === 0,
    outDir: opts.outDir,
    catalogPath: errors.length === 0 ? catalogPath : null,
    count: catalog.length,
    skins: catalog.map((s) => ({
      id: s.id,
      file: s.file,
      size: s.size,
      sha256: s.sha256,
      ...(s.preview ? { previewFile: decodeURIComponent(s.preview.split('/').pop() || '') } : {})
    })),
    warnings,
    errors
  };
  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.ok ? 0 : 1);
}

main();
