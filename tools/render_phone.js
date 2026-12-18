/* Renders the phone clips of the 3D Thor (src3d/render.js: same scene, real app screens) into
   out/m/*.mp4 + poster *.jpg. Phones play these instead of running WebGL while you scroll.
     NODE_PATH=$(npm root -g) NODE_MODS=/path/to/node_modules node tools/render_phone.js [clip ...]
   Needs three + esbuild in NODE_MODS, Playwright (chromium) and ffmpeg. Clip names: see CLIPS in render.js.
   Env: BG=#rrggbb page color the edges fade into (default #000000), SS=supersampling (1.5), CRF, WORK=dir for frames, KEEP=1 keeps frames, ONLY_STILL=1 renders frame 0 only. */
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os');

const ROOT = path.resolve(__dirname, '..');
const NM = process.env.NODE_MODS || path.join(ROOT, 'node_modules');
const WORK = process.env.WORK || fs.mkdtempSync(path.join(os.tmpdir(), 'thorclips-'));
const OUT = path.join(ROOT, 'out', 'm');
// frame sizes (CSS px x2 for phones); the clip is shown object-fit:contain in its slot, edges fade into the page
const SIZES = { hero: [800, 640], 'hero-in': [800, 640], s: [720, 1280], goal: [800, 520] };
const sizeOf = n => SIZES[n] || (n.startsWith('goal') ? SIZES.goal : n.startsWith('s') ? SIZES.s : SIZES.hero);
const CRF = +(process.env.CRF || 27);

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(WORK, { recursive: true });
execFileSync(path.join(NM, '.bin', 'esbuild'), [path.join(ROOT, 'src3d/render.js'), '--bundle', '--format=iife', '--target=es2020', '--outfile=' + path.join(WORK, 'render.bundle.js')], { env: { ...process.env, NODE_PATH: NM }, stdio: 'inherit' });
const logos = JSON.parse(fs.readFileSync(path.join(ROOT, 'logos.json'), 'utf8'));
const logoCss = Object.entries(logos).map(([k, v]) => `.lg-${k}{background-image:url(${v.uri})}`).join('\n');
const HTML = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;900&family=Roboto+Condensed:wght@700&display=block">
<style>html,body{margin:0;background:#000}canvas{display:block}${logoCss}</style>
<script>
window.VT = 0;
performance.now = () => window.VT;
(() => { const D = Date, BASE = new D(2026, 11, 19, 19, 42, 0).getTime();
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(BASE + window.VT); } static now() { return BASE + window.VT; } }; })();
</script>
<script src="appui.js"></script><script src="render.bundle.js"></script></head><body></body></html>`;
fs.writeFileSync(path.join(WORK, 'index.html'), HTML);
const FILES = { 'index.html': path.join(WORK, 'index.html'), 'render.bundle.js': path.join(WORK, 'render.bundle.js'), 'appui.js': path.join(ROOT, 'src/appui.js'), 'thor.bin': path.join(ROOT, 'out/thor.bin') };

(async () => {
  const srv = http.createServer((q, r) => { const f = FILES[q.url.slice(1).split('?')[0] || 'index.html']; if (!f) { r.writeHead(404); return r.end(); } r.writeHead(200); fs.createReadStream(f).pipe(r); });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.evaluate(async () => { await Promise.all(['900 20px Roboto', '500 20px Roboto', '400 20px Roboto', '700 20px "Roboto Condensed"'].map(f => document.fonts.load(f))); await document.fonts.ready; });
  const all = await p.evaluate(() => Object.keys(window.RENDER.CLIPS));
  const names = process.argv.slice(2).length ? process.argv.slice(2) : all;
  const [w0, h0] = sizeOf(names[0]);
  await p.evaluate(bg => { window.RENDER.bg = bg; }, process.env.BG || '#000000');
  await p.evaluate(([w, h, ss]) => window.RENDER.init(w, h, ss), [w0, h0, +(process.env.SS || 1.5)]);
  // logos load async: draw once and give the images a moment
  await p.evaluate(() => { window.RENDER.clip('hero'); window.RENDER.frame(0); });
  await p.waitForTimeout(1500);
  for (const n of names) {
    const [w, h] = sizeOf(n);
    await p.evaluate(([w, h]) => window.RENDER.size(w, h), [w, h]);
    const { frames } = await p.evaluate(n => window.RENDER.clip(n), n);
    const dir = path.join(WORK, n); fs.mkdirSync(dir, { recursive: true });
    const N = process.env.ONLY_STILL ? 1 : frames, t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const url = await p.evaluate(i => window.RENDER.frame(i), i);
      fs.writeFileSync(path.join(dir, `f${String(i).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
      if (i % 60 === 0) console.log(n, i, '/', N, ((Date.now() - t0) / (i + 1) / 1000).toFixed(2) + 's/frame');
    }
    // poster = the first frame (what Low Power Mode shows until a tap)
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, 'f0000.png'), '-q:v', '3', path.join(OUT, n + '.jpg')]);
    if (!process.env.ONLY_STILL) {
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, 'f%04d.png'),
        '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(CRF), '-profile:v', 'high', '-level', '4.0', '-g', '60',
        '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-colorspace', 'bt709', '-color_range', 'tv',
        '-movflags', '+faststart', '-an', path.join(OUT, n + '.mp4')]);
      if (!process.env.KEEP) fs.rmSync(dir, { recursive: true, force: true });
    }
    console.log('done', n, fs.existsSync(path.join(OUT, n + '.mp4')) ? fs.statSync(path.join(OUT, n + '.mp4')).size : '', fs.statSync(path.join(OUT, n + '.jpg')).size);
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
