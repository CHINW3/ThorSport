// Loads the renderer in Chromium with the real feeds (fetched from node, like Electron's main process) and takes screenshots.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || '/tmp/shots';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });
  await page.exposeFunction('__get', (url, headers) => new Promise((res, rej) => {   // curl: it already knows this sandbox's proxy
    require('child_process').execFile('curl', ['-sS', '-m', '30', '-f', '-A', 'ThorSport-Mac', ...Object.entries(headers || {}).flatMap(([k, v]) => ['-H', k + ': ' + v]), url], { maxBuffer: 64 * 1024 * 1024 }, (e, so) => (e ? rej(new Error('fetch failed')) : res(so)));
  }));
  await page.route(/^https:\/\//, (route) => {   // images: fetch them through curl too (this sandbox needs its proxy)
    require('child_process').execFile('curl', ['-sS', '-m', '20', '-f', '-L', '-A', 'Mozilla/5.0', route.request().url()], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 }, (e, so) => {
      if (e) return route.abort();
      const u = route.request().url(); const ct = /\.svg/.test(u) ? 'image/svg+xml' : /\.webp/.test(u) ? 'image/webp' : /\.jpe?g/.test(u) ? 'image/jpeg' : 'image/png';
      route.fulfill({ status: 200, contentType: ct, body: so });
    });
  });
  await page.addInitScript(() => { window.api = { get: (u, h) => window.__get(u, h) }; });
  await page.goto('file://' + path.resolve(__dirname, '../renderer/index.html'));
  const shot = async (name) => { await page.waitForTimeout(2500); await page.screenshot({ path: out + '/' + name + '.png' }); console.log('shot', name); };
  const pick = async (p, offset) => { await page.evaluate(([p, o]) => { document.querySelector('.item[data-p="' + p + '"]').click(); }, [p]); if (offset) { for (let i = 0; i < Math.abs(offset); i++) await page.click(offset < 0 ? '#prev' : '#next'); } };
  await shot('nhl');
  { const c = await page.$('.card'); if (c) { await c.click(); await shot('nhl_modal'); await page.keyboard.press('Escape'); } }
  await page.click('.tabs button[data-t="standings"]'); await shot('nhl_standings');
  await pick('hockey/qmjhl'); await shot('qmjhl');
  await page.click('.tabs button[data-t="standings"]'); await shot('qmjhl_standings');
  await pick('golf/pga', -2); await shot('pga');
  await pick('esports/cs2'); await shot('cs2');
  const card = await page.$('.card'); if (card) { await card.click(); await shot('modal'); await page.keyboard.press('Escape'); }
  await pick('racing/f1'); await shot('f1');
  await pick('esports/lol'); await shot('lol');
  await pick('cricket/all'); await shot('cricket');
  await b.close();
})();
