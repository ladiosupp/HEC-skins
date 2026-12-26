#!/usr/bin/env node
// H17: validate-skin.mjs 与 APK SkinStore 导入契约对齐回归（合法样例 + 非法样例 + 规则锁）。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSkin } from './validate-skin.mjs';

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(toolsDir, '..');
const reportOf = (p) => {
  const res = validateSkin(p);
  return res && res.report ? res.report : res;
};
const codesOf = (rep) => (rep.errors || []).map((e) => e.code);

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hec-skin-validate-'));
function makeSkin(name, manifest, files) {
  const dir = path.join(tmpRoot, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'skin.json'), JSON.stringify(manifest, null, 2), 'utf8');
  for (const [rel, content] of Object.entries(files || {})) {
    const out = path.join(dir, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, content, 'utf8');
  }
  return dir;
}

try {
  // 1) Existing legal samples pass.
  for (const rel of ['skins/minimal-amber', 'skins/custom-compact', 'templates/custom-home', 'templates/minimal-color']) {
    const rep = reportOf(path.join(rootDir, rel));
    assert.equal(rep.ok, true, rel + ' should be valid: ' + JSON.stringify(rep.errors));
  }
  console.log('[PASS] 1. legal sample/template skins validate');

  // 2) _dev_live id (case-insensitive) rejected like SkinStore.
  for (const id of ['_dev_live', '_DEV_LIVE']) {
    const dir = makeSkin('id-' + id, {
      id, name: 'Reserved', version: '1.0.0', themeCss: 'theme.css',
    }, { 'theme.css': 'body{}' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false, id + ' must be rejected');
    assert.ok(codesOf(rep).includes('RESERVED_ID'), id + ' errors=' + codesOf(rep).join(','));
  }
  console.log('[PASS] 2. _dev_live reserved id rejected (case-insensitive)');

  // 3) File names with spaces / non-ASCII rejected (SkinStore SAFE_REL_PATTERN).
  for (const badName of ['bad file.css', '主题.css']) {
    const dir = makeSkin('bad-' + encodeURIComponent(badName), {
      id: 'valid-id-' + Math.random().toString(36).slice(2, 8), name: 'Bad Path', version: '1.0.0', themeCss: 'theme.css',
    }, { 'theme.css': 'body{}', [badName]: '/*extra*/' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false, badName + ' must be rejected');
    assert.ok(codesOf(rep).includes('UNSAFE_PATH'), badName + ' errors=' + codesOf(rep).join(','));
  }
  // Declared asset path with spaces / colon / quote is also rejected.
  for (const badRel of ['bad file.css', 'colon:name.css', 'quote"name.css']) {
    const dir = makeSkin('bad-declared-' + Math.random().toString(36).slice(2, 8), {
      id: 'bad-declared', name: 'Bad Declared', version: '1.0.0', themeCss: badRel,
    }, { 'theme.css': 'body{}' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false, badRel + ' declared path must be rejected');
    assert.ok(codesOf(rep).includes('INVALID_ASSET_PATH'), badRel + ' errors=' + codesOf(rep).join(','));
  }
  console.log('[PASS] 3. spaces / Chinese / colon / quote paths rejected');

  // 4) Path segment '.' and '..' rejection mirrors SkinStore.isSafeRelPath.
  for (const badRel of ['a/./b.css', 'a/../b.css', '../x.css', 'a//b.css']) {
    const dir = makeSkin('seg-' + Math.random().toString(36).slice(2, 8), {
      id: 'seg-' + Math.random().toString(36).slice(2, 8), name: 'Seg', version: '1.0.0', themeCss: 'theme.css',
    }, { 'theme.css': 'body{}' });
    // Validate declared path through manifest field (works even when fs cannot create './' names on Windows).
    const manifestPath = path.join(dir, 'skin.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.themeCss = badRel;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest), 'utf8');
    const rep = reportOf(dir);
    assert.equal(rep.ok, false, badRel + ' must be rejected');
    assert.ok(codesOf(rep).includes('INVALID_ASSET_PATH'), badRel + ' errors=' + codesOf(rep).join(','));
  }
  console.log('[PASS] 4. dot/dotdot/empty path segments rejected');

  // 5) Valid fixture with normal nested path still passes.
  {
    const dir = makeSkin('valid-fixture', {
      id: 'valid-fixture', name: 'Valid Fixture', version: '1.0.0', themeCss: 'assets/theme.css',
    }, { 'assets/theme.css': 'body{color:#fff}' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, true, JSON.stringify(rep.errors));
  }
  console.log('[PASS] 5. legal fixture with nested path passes');

  // 6) Lock contract against APK SkinStore.java when sibling repo is present.
  const skinStorePath = path.resolve(rootDir, '..', 'HyperExController', 'app', 'src', 'main', 'java', 'com', 'ladios', 'hxcontroller', 'SkinStore.java');
  assert.ok(fs.existsSync(skinStorePath), 'SkinStore.java must exist for contract lock');
  const skinStore = fs.readFileSync(skinStorePath, 'utf8');
  assert.ok(skinStore.includes('Pattern.compile("^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$")'), 'SkinStore SAFE_REL_PATTERN present');
  assert.ok(skinStore.includes('DEV_LIVE_ID = "_dev_live"'), 'SkinStore _dev_live reserved');
  assert.ok(skinStore.includes('RESERVED_IDS.contains(id.toLowerCase(Locale.US)) || DEV_LIVE_ID.equalsIgnoreCase(id)'));
  const validatorSrc = fs.readFileSync(path.join(toolsDir, 'validate-skin.mjs'), 'utf8');
  assert.ok(validatorSrc.includes('SAFE_REL_PATTERN = /^[A-Za-z0-9._-]+(\\/[A-Za-z0-9._-]+)*$/;'));
  assert.ok(validatorSrc.includes("'_dev_live'"));
  console.log('[PASS] 6. validator contract locked against SkinStore.java');

  // 7) Early-exit failures keep the { report, normalizedFiles } API contract and yield JSON from the CLI.
  {
    const missing = path.join(tmpRoot, 'no-such-dir-xyz');
    const res = validateSkin(missing);
    assert.equal(res.report?.ok, false);
    assert.equal(res.report?.errors?.[0]?.code, 'INPUT_NOT_FOUND');
    assert.deepEqual(res.normalizedFiles, []);

    const cli = spawnSync(process.execPath, [path.join(toolsDir, 'validate-skin.mjs'), missing], { encoding: 'utf8' });
    assert.equal(cli.status, 1, 'missing path CLI exit=' + cli.status + ' stderr=' + cli.stderr);
    assert.equal(JSON.parse(cli.stdout).ok, false);
    assert.ok(!cli.stderr.includes('TypeError'), 'missing path CLI stderr=' + cli.stderr);
  }

  {
    const badZip = path.join(tmpRoot, 'bad.zip');
    fs.writeFileSync(badZip, 'not a zip', 'utf8');
    const res = validateSkin(badZip);
    assert.equal(res.report?.ok, false);
    assert.equal(res.report?.errors?.[0]?.code, 'ZIP_READ_ERROR');
    assert.deepEqual(res.normalizedFiles, []);

    const cli = spawnSync(process.execPath, [path.join(toolsDir, 'validate-skin.mjs'), badZip], { encoding: 'utf8' });
    assert.equal(cli.status, 1, 'bad zip CLI exit=' + cli.status + ' stderr=' + cli.stderr);
    assert.equal(JSON.parse(cli.stdout).ok, false);
    assert.ok(!cli.stderr.includes('TypeError'), 'bad zip CLI stderr=' + cli.stderr);
  }
  console.log('[PASS] 7. early-exit failures keep report contract and CLI JSON');

  // 8) Preview cover contract checks: legal webp/png, missing warning, disguised script, bad ext, size caps.
  const validPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x03, 0xc0, 0x00, 0x00, 0x02, 0x58
  ]);
  const validWebp = Buffer.concat([
    Buffer.from('RIFF', 'ascii'),
    Buffer.alloc(4),
    Buffer.from('WEBP', 'ascii'),
    Buffer.from('VP8 ', 'ascii'),
    Buffer.alloc(12)
  ]);
  {
    const dir = makeSkin('prev-missing', {
      id: 'prev-missing', name: 'No Preview', version: '1.0.0', themeCss: 'theme.css'
    }, { 'theme.css': 'body{}' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, true, 'missing preview should not block validation');
    assert.ok((rep.warnings || []).some((w) => w.code === 'MISSING_PREVIEW'), 'expected MISSING_PREVIEW warning');
    assert.equal(rep.skin.preview, null);
  }
  {
    const dir = makeSkin('prev-webp', {
      id: 'prev-webp', name: 'With WebP', version: '1.0.0', themeCss: 'theme.css', preview: 'preview.webp'
    }, { 'theme.css': 'body{}', 'preview.webp': validWebp });
    const rep = reportOf(dir);
    assert.equal(rep.ok, true, JSON.stringify(rep.errors));
    assert.equal(rep.skin.preview, 'preview.webp');
    assert.ok(!(rep.warnings || []).some((w) => w.code === 'MISSING_PREVIEW'));
  }
  {
    const dir = makeSkin('prev-auto-png', {
      id: 'prev-auto-png', name: 'Auto PNG', version: '1.0.0', themeCss: 'theme.css'
    }, { 'theme.css': 'body{}', 'preview.png': validPng });
    const rep = reportOf(dir);
    assert.equal(rep.ok, true, JSON.stringify(rep.errors));
    assert.equal(rep.skin.preview, 'preview.png');
  }
  {
    const dir = makeSkin('prev-fake', {
      id: 'prev-fake', name: 'Fake WebP', version: '1.0.0', themeCss: 'theme.css'
    }, { 'theme.css': 'body{}', 'preview.webp': '<script>alert(1)</script>' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false);
    assert.ok(codesOf(rep).includes('INVALID_PREVIEW_IMAGE'), 'errors=' + codesOf(rep).join(','));
  }
  {
    const dir = makeSkin('prev-bad-ext', {
      id: 'prev-bad-ext', name: 'Bad Ext', version: '1.0.0', themeCss: 'theme.css', preview: 'preview.svg'
    }, { 'theme.css': 'body{}', 'preview.svg': '<svg></svg>' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false);
    assert.ok(codesOf(rep).includes('INVALID_PREVIEW_EXT'), 'errors=' + codesOf(rep).join(','));
  }
  {
    const warnBuf = Buffer.concat([validWebp, Buffer.alloc(130 * 1024)]);
    const dir = makeSkin('prev-warn-size', {
      id: 'prev-warn-size', name: 'Warn Size', version: '1.0.0', themeCss: 'theme.css'
    }, { 'theme.css': 'body{}', 'preview.webp': warnBuf });
    const rep = reportOf(dir);
    assert.equal(rep.ok, true, JSON.stringify(rep.errors));
    assert.ok((rep.warnings || []).some((w) => w.code === 'PREVIEW_SIZE_RECOMMENDED'));
  }
  {
    const hugeBuf = Buffer.concat([validWebp, Buffer.alloc(520 * 1024)]);
    const dir = makeSkin('prev-too-big', {
      id: 'prev-too-big', name: 'Too Big', version: '1.0.0', themeCss: 'theme.css'
    }, { 'theme.css': 'body{}', 'preview.webp': hugeBuf });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false);
    assert.ok(codesOf(rep).includes('PREVIEW_TOO_LARGE'), 'errors=' + codesOf(rep).join(','));
  }
  console.log('[PASS] 8. preview cover validation (valid, missing warning, fake header, bad ext, size caps)');

  // 9) Standby overlay & minAppVer checks.
  {
    const dir = makeSkin('sb-valid', {
      id: 'sb-valid', name: 'Standby Valid', version: '1.0.0', minAppVer: '1.71',
      themeCss: 'theme.css', standbyHtml: 'standby.html', standbyCss: 'standby.css'
    }, {
      'theme.css': 'body{}',
      'standby.css': '.sb{color:#fff}',
      'standby.html': '<div class="sb"><b data-hec-bind="clockHm">00:00</b><span data-hec-bind="date"></span><span data-hec-bind="waterMm"></span></div>'
    });
    const rep = reportOf(dir);
    assert.equal(rep.ok, true, JSON.stringify(rep.errors));
    assert.ok(!(rep.warnings || []).some((w) => w.code === 'UNKNOWN_STANDBY_BIND' || w.code === 'STANDBY_SLOT_IGNORED' || w.code === 'STANDBY_ACTION_IGNORED'));
  }
  {
    const dir = makeSkin('sb-warns', {
      id: 'sb-warns', name: 'Standby Warns', version: '1.0.0', minAppVer: '1.71.0',
      themeCss: 'theme.css', standbyHtml: 'standby.html'
    }, {
      'theme.css': 'body{}',
      'standby.html': '<div data-hec-slot="charts"><button data-hec-action="tare"></button><span data-hec-bind="pressure"></span></div>'
    });
    const rep = reportOf(dir);
    assert.equal(rep.ok, true, JSON.stringify(rep.errors));
    const wCodes = (rep.warnings || []).map((w) => w.code);
    assert.ok(wCodes.includes('STANDBY_SLOT_IGNORED'), 'warnings=' + wCodes.join(','));
    assert.ok(wCodes.includes('STANDBY_ACTION_IGNORED'), 'warnings=' + wCodes.join(','));
    assert.ok(wCodes.includes('UNKNOWN_STANDBY_BIND'), 'warnings=' + wCodes.join(','));
  }
  {
    const dir = makeSkin('sb-blocked', {
      id: 'sb-blocked', name: 'Standby Blocked', version: '1.0.0',
      themeCss: 'theme.css', standbyHtml: 'standby.html'
    }, {
      'theme.css': 'body{}',
      'standby.html': '<div><svg></svg><script>alert(1)</script></div>'
    });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false);
    assert.ok(codesOf(rep).includes('HTML_BLOCKED_TAG'), 'errors=' + codesOf(rep).join(','));
  }
  {
    const dir = makeSkin('sb-bad-ver', {
      id: 'sb-bad-ver', name: 'Bad MinAppVer', version: '1.0.0', minAppVer: 'v1.x',
      themeCss: 'theme.css'
    }, { 'theme.css': 'body{}' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false);
    assert.ok(codesOf(rep).includes('INVALID_MIN_APP_VER'), 'errors=' + codesOf(rep).join(','));
  }
  {
    const dir = makeSkin('sb-missing', {
      id: 'sb-missing', name: 'Missing Standby', version: '1.0.0',
      themeCss: 'theme.css', standbyHtml: 'standby.html'
    }, { 'theme.css': 'body{}' });
    const rep = reportOf(dir);
    assert.equal(rep.ok, false);
    assert.ok(codesOf(rep).includes('MISSING_ASSET'), 'errors=' + codesOf(rep).join(','));
  }
  console.log('[PASS] 9. standbyHtml/standbyCss/minAppVer validation (valid, warnings, blocked tags, invalid ver, missing asset)');

  console.log('ALL VALIDATE-SKIN H17 CHECKS PASSED');
} finally {
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch (_) {}
}
