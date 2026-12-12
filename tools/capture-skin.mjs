#!/usr/bin/env node
/**
 * HEC Skin Headless Screenshot & Runtime Check (Playwright Chromium).
 *
 * Mounts the HEC Skin Studio shell and target skin directory on a local HTTP
 * server, renders 4 standard scenarios, captures console/page/network errors,
 * and exits non-zero if any runtime error occurs.
 *
 * Usage:
 *   node capture-skin.mjs <skin-dir> [--out <out-dir>] [--studio <studio-dir>] [--lang zh|en]
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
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

const SCENARIOS = [
  { name: 'idle-1280x800', label: '待机 1280x800', scene: 'idle', width: 1280, height: 800 },
  { name: 'extracting-1280x800', label: '萃取中 1280x800', scene: 'extracting', width: 1280, height: 800 },
  { name: 'summary-1280x800', label: '弹窗/评分页 1280x800', scene: 'modal-summary', width: 1280, height: 800 },
  { name: 'wide-1920x1080', label: '宽屏 1920x1080', scene: 'extracting', width: 1920, height: 1080 }
];

function parseArgs(argv) {
  const opts = {
    skinDir: null,
    outDir: path.resolve(process.cwd(), 'screenshots'),
    studioDir: null,
    lang: 'zh',
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || ''
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') {
      opts.outDir = path.resolve(argv[++i] || '');
    } else if (a === '--studio') {
      opts.studioDir = path.resolve(argv[++i] || '');
    } else if (a === '--lang') {
      opts.lang = argv[++i] === 'en' ? 'en' : 'zh';
    } else if (a === '--executable-path') {
      opts.executablePath = argv[++i] || '';
    } else if (a === '-h' || a === '--help') {
      console.log('Usage: node capture-skin.mjs <skin-dir> [--out <out-dir>] [--studio <studio-dir>] [--lang zh|en]');
      process.exit(0);
    } else if (!a.startsWith('-') && !opts.skinDir) {
      opts.skinDir = path.resolve(a);
    }
  }
  return opts;
}

function resolveStudioDir(explicit) {
  const candidates = explicit
    ? [explicit]
    : [
        path.resolve(process.cwd(), 'studio'),
        path.resolve(__dirname, '../studio'),
        path.resolve(__dirname, '../skin-studio/dist')
      ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html')) && fs.existsSync(path.join(dir, 'skin.js'))) {
      return dir;
    }
  }
  throw new Error(`Studio directory not found (expected index.html + skin.js). Checked: ${candidates.join(', ')}`);
}

function safeResolve(rootDir, reqPath) {
  const decoded = decodeURIComponent(reqPath.split('?')[0]);
  const cleaned = decoded.replace(/^\/+/, '');
  const full = path.resolve(rootDir, cleaned || 'index.html');
  const rel = path.relative(rootDir, full);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return full;
}

function startStaticServer(studioDir, skinDir) {
  const realStudio = fs.realpathSync(studioDir);
  const realSkin = fs.realpathSync(skinDir);

  const server = http.createServer((req, res) => {
    const rawUrl = req.url || '/';
    let filePath = null;

    if (rawUrl.startsWith('/__skin__/')) {
      filePath = safeResolve(realSkin, rawUrl.slice('/__skin__/'.length));
    } else {
      filePath = safeResolve(realStudio, rawUrl === '/' ? '/index.html' : rawUrl);
    }

    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      if (rawUrl.split('?')[0] === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function loadPlaywright() {
  const cwdReq = createRequire(path.join(process.cwd(), 'package.json'));
  for (const mod of ['playwright', 'playwright-core']) {
    try {
      const m = await import(mod);
      if (m?.chromium || m?.default?.chromium) return m.chromium ? m : m.default;
    } catch (_) {}
    try {
      const resolved = cwdReq.resolve(mod);
      const m = await import(pathToFileURL(resolved).href);
      if (m?.chromium || m?.default?.chromium) return m.chromium ? m : m.default;
    } catch (_) {}
  }
  throw new Error('Playwright not found. Install with: npm i -D playwright && npx playwright install chromium');
}

async function launchChromium(pw, executablePath) {
  const baseOpts = {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  };
  if (executablePath) {
    return pw.chromium.launch({ ...baseOpts, executablePath });
  }
  try {
    return await pw.chromium.launch(baseOpts);
  } catch (primaryErr) {
    // Fallback to system Chrome / Edge for local runs without bundled Chromium
    for (const channel of ['chrome', 'msedge']) {
      try {
        return await pw.chromium.launch({ ...baseOpts, channel });
      } catch (_) {}
    }
    throw primaryErr;
  }
}

function buildSkinDef(meta) {
  const prefix = (p) => {
    const s = typeof p === 'string' ? p.trim() : '';
    return s ? `__skin__/${s}` : '';
  };
  return {
    ...meta,
    id: String(meta.id).trim(),
    custom: true,
    themeCss: prefix(meta.themeCss),
    homeHtml: prefix(meta.homeHtml),
    homeCss: prefix(meta.homeCss)
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.skinDir) {
    console.error(JSON.stringify({ ok: false, errors: ['Missing required <skin-dir> argument'] }, null, 2));
    process.exit(1);
  }

  const manifestPath = path.join(opts.skinDir, 'skin.json');
  if (!fs.existsSync(manifestPath)) {
    console.error(JSON.stringify({ ok: false, errors: [`skin.json not found in ${opts.skinDir}`] }, null, 2));
    process.exit(1);
  }

  const meta = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!meta || typeof meta.id !== 'string' || !meta.id.trim()) {
    console.error(JSON.stringify({ ok: false, errors: ['skin.json is missing a valid "id"'] }, null, 2));
    process.exit(1);
  }

  const studioDir = resolveStudioDir(opts.studioDir);
  const skinDef = buildSkinDef(meta);
  fs.mkdirSync(opts.outDir, { recursive: true });

  const pw = await loadPlaywright();
  const { server, port } = await startStaticServer(studioDir, opts.skinDir);
  let browser = null;

  const shots = [];
  const errors = [];

  try {
    browser = await launchChromium(pw, opts.executablePath);

    for (const sc of SCENARIOS) {
      const context = await browser.newContext({
        viewport: { width: sc.width, height: sc.height },
        deviceScaleFactor: 1
      });
      const page = await context.newPage();
      const scErrors = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          scErrors.push(`[${sc.name}] console.error: ${msg.text()}`);
        }
      });
      page.on('pageerror', (err) => {
        scErrors.push(`[${sc.name}] pageerror: ${err.message}`);
      });
      page.on('requestfailed', (req) => {
        const url = req.url();
        if (url.endsWith('/favicon.ico')) return;
        const reason = req.failure()?.errorText || 'failed';
        if (reason === 'net::ERR_ABORTED') return;
        scErrors.push(`[${sc.name}] requestfailed (${reason}): ${url}`);
      });
      page.on('response', (res) => {
        if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) {
          scErrors.push(`[${sc.name}] HTTP ${res.status()}: ${res.url()}`);
        }
      });

      const url = `http://127.0.0.1:${port}/?bar=0&scene=${encodeURIComponent(sc.scene)}&lang=${opts.lang}&w=${sc.width}&h=${sc.height}`;
      await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForFunction(() => !!(window.HecSkin && window.HecStudio), { timeout: 10000 });

      await page.evaluate((def) => {
        window.HecSkin.register(def);
        window.HecSkin.apply(def.id, false);
      }, skinDef);

      if (skinDef.homeHtml) {
        await page.waitForFunction(() => {
          const host = document.getElementById('skinHome');
          return !!(host && host.childElementCount > 0);
        }, { timeout: 10000 });
      }

      // Wait for stylesheets, fonts, and chart redraws to settle
      await page.evaluate(async (scene) => {
        const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]'));
        await Promise.all(links.map((ln) => {
          if (ln.sheet) return Promise.resolve();
          return new Promise((r) => {
            ln.addEventListener('load', r, { once: true });
            ln.addEventListener('error', r, { once: true });
            setTimeout(r, 3000);
          });
        }));
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
        window.HecStudio.setScene(scene);
        window.HecStudio.redraw();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }, sc.scene);

      await page.waitForTimeout(250);

      const outFile = path.join(opts.outDir, `${sc.name}.png`);
      await page.screenshot({ path: outFile, type: 'png' });
      const bytes = fs.statSync(outFile).size;

      shots.push({
        name: sc.name,
        label: sc.label,
        scene: sc.scene,
        width: sc.width,
        height: sc.height,
        path: outFile,
        bytes
      });
      errors.push(...scErrors);

      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    await new Promise((r) => server.close(r));
  }

  const report = {
    ok: errors.length === 0,
    skinId: skinDef.id,
    studioDir,
    outDir: opts.outDir,
    shots,
    errors
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, errors: [err.stack || err.message] }, null, 2));
  process.exit(1);
});
