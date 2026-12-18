/* ThorSport's real screens, drawn the way the Android app draws them (ThorView.java: same palette,
   fonts, proportions). Used on the hero and goal-screen devices: top = NHL board with the rink,
   bottom = the GAME page, and the goal celebration split over both screens. */
window.ThorUI = (() => {
  'use strict';
  const TEXT = '#F4F5F7', MUTED = '#8B919C', DIM = '#5E636D', LIVE = '#FF3B30', AMBER = '#FFB524', HAIR = 'rgba(255,255,255,.12)', ACCENT = '#FF3B47';
  const F = { black: '900 {}px Roboto,Arial,sans-serif', cond: '700 {}px "Roboto Condensed","Arial Narrow",sans-serif', med: '500 {}px Roboto,Arial,sans-serif', reg: '400 {}px Roboto,Arial,sans-serif' };
  // card = the app's card color (ESPN + COLOR_FIX), ice = shot dots, led = the two stick colors
  const T = {
    mtl: { ab: 'MTL', card: '#192168', ice: '#AF1E2D', rec: '19-11-4', p: ['C. Caufield', 'N. Suzuki', 'J. Slafkovsky', 'L. Hutson', 'I. Demidov'] },
    tor: { ab: 'TOR', card: '#003E7E', ice: '#1F5FB8', rec: '17-12-5', p: ['A. Matthews', 'W. Nylander', 'J. Tavares', 'M. Knies', 'M. Rielly'] },
    bos: { ab: 'BOS', card: '#231F20', ice: '#C8920C', rec: '18-14-2', p: ['D. Pastrnak', 'P. Zacha', 'M. Geekie', 'C. McAvoy', 'E. Lindholm'] },
    edm: { ab: 'EDM', card: '#00205B', ice: '#1F3E7A', rec: '18-12-3', p: ['C. McDavid', 'L. Draisaitl', 'Z. Hyman', 'E. Bouchard', 'R. Nugent-Hopkins'] },
    dal: { ab: 'DAL', card: '#20864C', ice: '#1C7A44', rec: '20-9-4', p: ['J. Robertson', 'M. Rantanen', 'W. Johnston', 'M. Heiskanen', 'R. Hintz'] },
    sea: { ab: 'SEA', card: '#000D33', ice: '#2B8F9C', rec: '15-14-4', p: ['M. Beniers', 'J. McCann', 'J. Eberle', 'B. Montour', 'S. Kartye'] },
    vgk: { ab: 'VGK', card: '#344043', ice: '#8C7440', rec: '19-10-5', p: ['J. Eichel', 'M. Marner', 'M. Stone', 'T. Hertl', 'S. Theodore'] },
  };
  const img = {};
  function logoImg(k) {
    if (k in img) return img[k];
    img[k] = null;
    const probe = document.createElement('i');
    probe.className = 'logo lg-' + k; probe.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.appendChild(probe);
    const m = /url\(["']?(.*?)["']?\)/.exec(getComputedStyle(probe).backgroundImage || '');
    probe.remove();
    if (m) { const i = new Image(); i.onload = () => { img[k] = i; }; i.src = m[1]; }
    return null;
  }
  if (document.fonts && document.fonts.load) ['900 20px Roboto', '500 20px Roboto', '400 20px Roboto', '700 20px "Roboto Condensed"'].forEach(f => document.fonts.load(f).catch(() => {}));

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${clamp(a / 255)})`; };
  const rng = seed => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
  const easeOutBack = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2; };
  function text(x, s, X, cy, size, font, col, align = 'left', maxW = 1e9) {
    x.font = font.replace('{}', size); x.fillStyle = col; x.textAlign = align; x.textBaseline = 'middle';
    let t = s; const tw = x.measureText(t).width;   // like ThorView.fit(): shrink (down to 45%) before cutting
    if (tw > maxW) { x.font = font.replace('{}', Math.max(size * .45, size * maxW / tw * .99)); while (t.length > 1 && x.measureText(t).width > maxW) t = t.slice(0, -2) + '…'; }
    x.fillText(t, X, cy);
  }
  function rr(x, l, t, r, b, rad, fill) { x.beginPath(); if (x.roundRect) x.roundRect(l, t, r - l, b - t, Math.max(0, rad)); else x.rect(l, t, r - l, b - t); x.fillStyle = fill; x.fill(); }
  function logo(x, k, cx, cy, s, a = 1) { const i = logoImg(k); if (!i) return; x.globalAlpha = a; const r = i.naturalWidth / i.naturalHeight, w = r >= 1 ? s : s * r, h = r >= 1 ? s / r : s; x.drawImage(i, cx - w / 2, cy - h / 2, w, h); x.globalAlpha = 1; }
  function tag(x, s, cx, cy, ts, bg, fg) { x.font = F.cond.replace('{}', ts); const tw = x.measureText(s).width + ts * .9, th = ts * 1.45; rr(x, cx - tw / 2, cy - th / 2, cx + tw / 2, cy + th / 2, th / 2, bg); text(x, s, cx, cy, ts, F.cond, fg, 'center'); }
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  /* ---------------- one device = one game ---------------- */
  /* create(): draws one game into two canvases (also used as textures on the 3D Thor) */
  function create(cv, dev) {
    const g = { t0: performance.now(), shots: [], goals: [], extra: 0, odds: [], cel: -1, scorer: '', next: 0 };
    const now = () => (performance.now() - g.t0) / 1000;
    function reset() {
      const r = rng(11 + (dev.st.home.charCodeAt(0) * 7 + dev.st.away.charCodeAt(1)) % 97);
      g.t0 = performance.now(); g.shots = []; g.extra = 0; g.cel = -1; g.next = 1.2;
      for (let i = 0; i < 54; i++) {
        const home = i % 2 === 0, dir = home ? 1 : -1, sx = dir * (40 + r() * 52);
        g.shots.push({ home, x: sx, y: (r() - .5) * 2 * (34 - Math.max(0, Math.abs(sx) - 70) * .6), missed: r() < .36, t: -1 });
      }
      const H = T[dev.st.home], A = T[dev.st.away];
      g.goals = [[0, A.p[1], 'P2 11:40'], [1, H.p[2], 'P2 3:02'], [0, A.p[0], 'P1 15:27'], [1, H.p[1], 'P1 6:51']];
      [[0, -78, 6, A.p[0]], [1, 74, -12, H.p[1]], [0, -82, -14, A.p[1]], [1, 80, 9, H.p[2]]].forEach(([h, sx, sy, who]) => g.shots.push({ home: !!h, x: sx, y: sy, goal: true, who: who.split(' ').pop().toUpperCase(), t: -1 }));
      g.odds = [.5, .46, .52, .58, .55, .49, .44, .5, .57, .6, .53, .47, .42, .45, .41];
    }
    const clockSecs = () => Math.max(30, 401 - Math.floor(now()));
    function goal(len) {
      const H = T[dev.st.home], t = now(), r = rng(Math.floor(performance.now()) % 997 + 3);
      const who = H.p[g.extra % H.p.length];
      g.extra++; g.cel = t; g.celLen = len / 1000; g.scorer = who; g.scoreAt = fmt(clockSecs());
      g.shots.push({ home: true, x: 78 + r() * 8, y: (r() - .5) * 18, goal: true, who: who.split(' ').pop().toUpperCase(), t, me: 1 });
      g.goals.unshift([1, who, 'P3 ' + g.scoreAt, 1]);
      g.odds.push(Math.max(.04, g.odds[g.odds.length - 1] - .27));
    }
    function liveShots(t) {   // a new shot every couple of seconds, like a real game
      while (t >= g.next) {
        const r = rng(Math.floor(g.next * 1000) + 17), home = r() < .55, dir = home ? 1 : -1, sx = dir * (55 + r() * 35);
        g.shots.push({ home, x: sx, y: (r() - .5) * 50, missed: r() < .4, t: g.next });
        g.next += 1.6 + r() * 1.4;
      }
    }
    function state() {
      const t = now(); liveShots(t);
      const H = T[dev.st.home], A = T[dev.st.away], cel = g.cel >= 0 && t - g.cel < g.celLen ? { ms: (t - g.cel) * 1000, len: g.celLen * 1000 } : null;
      const hs = g.shots.filter(s => s.home && !s.missed).length - 4, as = g.shots.filter(s => !s.home && !s.missed).length - 6;
      return { t, H, A, hk: dev.st.home, ak: dev.st.away, hl: dev.st.home, al: dev.st.away, h: 2 + g.extra, a: 2, hShots: hs, aShots: as, clock: fmt(clockSecs()), pp: g.extra === 0, cel };
    }

    /* ---- header (both screens) ---- */
    function header(x, w, hh, top) {
      const pad = w * .02, cy = hh / 2, ls = hh * .42, chipH = hh * .66;
      x.font = F.black.replace('{}', ls);
      const lw = x.measureText('NHL').width, logoW = chipH * .78, L = pad, R = pad + logoW + lw + chipH * 1.25;
      rr(x, L, cy - chipH / 2, R, cy + chipH / 2, chipH / 2, '#161920');
      logo(x, 'l-nhl', L + chipH * .3 + logoW / 2, cy, chipH * .66);
      text(x, 'NHL', L + chipH * .4 + logoW, cy, ls, F.black, TEXT);
      const chx = R - chipH * .42, s = chipH * .12;
      x.strokeStyle = MUTED; x.lineWidth = hh * .035; x.lineCap = 'round'; x.beginPath(); x.moveTo(chx - s, cy - s / 2); x.lineTo(chx, cy + s / 2); x.lineTo(chx + s, cy - s / 2); x.stroke();
      const d = new Date(), clockW = w * .14;
      text(x, d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), w - pad, cy - hh * .12, hh * .34, F.med, TEXT, 'right');
      text(x, d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase() + ' ' + d.getDate() + '  82%', w - pad, cy + hh * .22, hh * .19, F.cond, MUTED, 'right');
      const segH = hh * .66, dw = segH * 1.05, dr = w - pad - clockW - hh * .15, dl = dr - dw;
      rr(x, dl, cy - segH / 2, dr, cy + segH / 2, segH * .3, ACCENT);
      const ix = (dl + dr) / 2, iw = dw * .5, ih = segH * .26;
      rr(x, ix - iw / 2, cy - ih - segH * .04, ix + iw / 2, cy - segH * .04, 2, '#000');
      rr(x, ix - iw * .4, cy + segH * .04, ix + iw * .4, cy + segH * .04 + ih * .9, 2, '#000');
      x.fillStyle = HAIR; x.fillRect(0, hh - 1, w, 1);
      if (top) return;
      const segR = dl - hh * .15, segW = Math.min(w * .54, segR - R - hh * .15), segL = segR - segW;
      rr(x, segL, cy - segH / 2, segR, cy + segH / 2, segH / 2, '#161920');
      const each = segW / 4, inset = segH * .09;
      ['LIVE', 'GAME', 'STANDINGS', 'PLAYOFFS'].forEach((lb, i) => {
        const l = segL + i * each, tcx = l + each / 2, on = i === 1;
        if (on) rr(x, l + inset, cy - segH / 2 + inset, l + each - inset, cy + segH / 2 - inset, (segH - 2 * inset) / 2, TEXT);
        text(x, lb, tcx, cy, segH * .34, F.cond, on ? '#000' : MUTED, 'center', each * .9);
        if (i === 0) {
          x.font = F.cond.replace('{}', segH * .34); const bx = tcx + x.measureText(lb).width / 2 + segH * .22, br = segH * .17;
          x.fillStyle = LIVE; x.beginPath(); x.arc(bx, cy - segH * .18, br, 0, 7); x.fill(); text(x, '6', bx, cy - segH * .18, br * 1.3, F.cond, TEXT, 'center');
        }
      });
    }

    /* ---- top screen: hockey board ---- */
    function drawTop(x, w, h, s) {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
      const hh = h * .085, tickH = h * .058, hb = h - tickH;
      header(x, w, hh, true);
      const top = hh, H = hb - top, gap = w * .016, topH = H * .22, pw = w * .33;
      [[s.A, s.ak, s.a, s.aShots], [s.H, s.hk, s.h, s.hShots]].forEach(([tm, k, sc, sog], i) => {
        const left = i === 0, X = left ? gap : w - gap - pw, r = { l: X, t: top, r: X + pw, b: top + topH };
        const gr = x.createLinearGradient(0, top, 0, top + topH); gr.addColorStop(0, alpha(tm.card, 0x90)); gr.addColorStop(1, alpha(tm.card, 0x18));
        rr(x, r.l, r.t, r.r, r.b, topH * .15, gr);
        const ls = topH * .62, lx = left ? r.l + gap + ls / 2 : r.r - gap - ls / 2, cy = (r.t + r.b) / 2;
        logo(x, k, lx, cy - topH * .08, ls);
        text(x, tm.ab, lx, r.b - topH * .12, topH * .13, F.cond, TEXT, 'center');
        const sx = left ? r.r - gap * 1.5 : r.l + gap * 1.5;
        text(x, String(sc), sx, cy - topH * .08, topH * .6, F.black, TEXT, left ? 'right' : 'left');
        text(x, 'SOG ' + sog, sx, r.b - topH * .12, topH * .11, F.cond, MUTED, left ? 'right' : 'left');
      });
      const cx = w / 2, cw = w - 4 * gap - 2 * pw;
      rr(x, cx - cw / 2, top, cx + cw / 2, top + topH, topH * .15, '#06070A');
      text(x, '3RD', cx, top + topH * .18, topH * .11, F.cond, MUTED, 'center');
      x.shadowColor = alpha(AMBER, 0x99); x.shadowBlur = topH * .1;
      text(x, s.clock, cx, top + topH * .45, topH * .26, F.black, AMBER, 'center', cw * .95);
      x.shadowBlur = 0;
      const label = s.pp ? `POWER PLAY ${s.H.ab} 5v4` : '5 ON 5', bg = s.pp ? AMBER : '#22252D', pillH = topH * .2;
      x.font = F.black.replace('{}', pillH * .52); const tw = Math.min(cw * .95, x.measureText(label).width + pillH);
      if (s.pp) { x.shadowColor = bg; x.shadowBlur = pillH * (.6 + .4 * Math.sin(s.t * 1000 / 220)); }
      rr(x, cx - tw / 2, top + topH * .68, cx + tw / 2, top + topH * .68 + pillH, pillH / 2, bg); x.shadowBlur = 0;
      text(x, label, cx, top + topH * .68 + pillH / 2, pillH * .52, F.black, s.pp ? '#000' : MUTED, 'center', tw);
      const aT = top + topH + gap * 2.2, aB = top + H * .87;
      let rw = w - 2 * gap, rh = rw * 85 / 200; if (rh > aB - aT) { rh = aB - aT; rw = rh * 200 / 85; }
      const rk = { l: cx - rw / 2, t: aT + (aB - aT - rh) / 2 }; rk.r = rk.l + rw; rk.b = rk.t + rh;
      rink(x, s, rk);
      const kT = aB + gap * .6, kB = hb - gap * .8, kh = kB - kT;
      rr(x, gap, kT, w - gap - kh - gap * .6, kB, kh * .3, '#12141A');
      rr(x, w - gap - kh, kT, w - gap, kB, kh * .3, '#12141A');
      speaker(x, w - gap - kh / 2, (kT + kB) / 2, kh);
      const last = g.shots[g.shots.length - 1], tm = last.home ? s.H : s.A;
      const who = last.goal && last.t > 0 ? g.scorer : tm.p[(Math.floor(last.t * 3) % 4 + 4) % 4 + 1] || tm.p[0];
      text(x, last.goal ? 'GOAL' : last.missed ? 'MISSED' : 'SHOT', gap + kh * .4, (kT + kB) / 2, kh * .32, F.cond, last.goal ? LIVE : AMBER);
      text(x, `${who} (${tm.ab})  ·  ${s.clock} - 3rd`, gap + kh * 2.6, (kT + kB) / 2, kh * .36, F.reg, TEXT, 'left', w - gap * 3 - kh * 3.8);
      legend(x, cx, aB - gap * .35, gap * .75);
      x.fillStyle = '#0C0E13'; x.fillRect(0, hb, w, tickH);
      const tk = ['NYR 0 – 0 PIT  1st 12:05', 'VAN 2 – 4 CGY  3rd 9:51', 'WPG @ COL  9:00 PM', 'FLA 1 – 1 TBL  2nd 2:18', 'LAK 3 – 2 ANA  FINAL'].join('      •      ');
      x.save(); x.beginPath(); x.rect(0, hb, w, tickH); x.clip();
      x.font = F.cond.replace('{}', tickH * .42); const span = x.measureText(tk + '      •      ').width, off = (s.t * w * .05) % span;
      text(x, tk + '      •      ' + tk, w * .02 - off, hb + tickH / 2, tickH * .42, F.cond, '#C9CDD3');
      x.restore();
      if (s.cel) celebration(x, w, h, s, 'top');
    }
    function speaker(x, cx, cy, sz) {
      x.fillStyle = MUTED; const a = sz * .12;
      x.beginPath(); x.moveTo(cx - a * 1.6, cy - a * .6); x.lineTo(cx - a * .6, cy - a * .6); x.lineTo(cx + a * .6, cy - a * 1.6); x.lineTo(cx + a * .6, cy + a * 1.6); x.lineTo(cx - a * .6, cy + a * .6); x.lineTo(cx - a * 1.6, cy + a * .6); x.fill();
      x.strokeStyle = MUTED; x.lineWidth = sz * .04; x.beginPath(); x.arc(cx + a * .9, cy, a * 1.1, -.9, .9); x.stroke();
    }
    function legend(x, cx, cy, size) {
      const labels = ['Shot', 'Missed', 'Goal']; x.font = F.cond.replace('{}', size);
      const r = size * .38, gx = size * 1.4, tw = labels.map(l => x.measureText(l).width);
      let total = gx * 2; tw.forEach(v => { total += r * 2 + size * .4 + v; });
      let X = cx - total / 2;
      labels.forEach((l, i) => {
        x.beginPath(); x.arc(X + r, cy, i === 2 ? r * 1.15 : r, 0, 7);
        if (i === 1) { x.strokeStyle = MUTED; x.lineWidth = Math.max(1, r * .35); x.stroke(); } else { x.fillStyle = i === 2 ? '#fff' : MUTED; x.fill(); }
        text(x, l, X + r * 2 + size * .4, cy, size, F.cond, MUTED); X += r * 2 + size * .4 + tw[i] + gx;
      });
    }
    function rink(x, s, R) {
      const k = (R.r - R.l) / 200, corner = 28 * k, cx = (R.l + R.r) / 2, cy = (R.t + R.b) / 2;
      const shape = () => { x.beginPath(); if (x.roundRect) x.roundRect(R.l, R.t, R.r - R.l, R.b - R.t, corner); else x.rect(R.l, R.t, R.r - R.l, R.b - R.t); };
      x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 3 * k; x.shadowOffsetY = 1.2 * k; shape(); x.fillStyle = '#E9EEF3'; x.fill(); x.restore();
      x.save(); shape(); x.clip();
      const ice = x.createLinearGradient(0, R.t, 0, R.b); ice.addColorStop(0, '#F7F9FB'); ice.addColorStop(1, '#E1E8EF'); x.fillStyle = ice; x.fillRect(R.l, R.t, R.r - R.l, R.b - R.t);
      x.fillStyle = alpha(s.H.ice, 0x14); x.fillRect(R.l, R.t, cx - 25 * k - R.l, R.b - R.t);
      x.fillStyle = alpha(s.A.ice, 0x14); x.fillRect(cx + 25 * k, R.t, R.r - cx - 25 * k, R.b - R.t);
      logo(x, s.hk, cx, cy, 24 * k, 60 / 255);
      const RED = '#D5243A', BLUE = '#1F5FD1', thin = Math.max(1, .35 * k);
      x.fillStyle = BLUE; for (const d of [-1, 1]) x.fillRect(cx + d * 25 * k - .5 * k, R.t, k, R.b - R.t);
      x.fillStyle = RED; x.fillRect(cx - .5 * k, R.t, k, R.b - R.t);
      for (const d of [-1, 1]) x.fillRect(cx + d * 89 * k - thin / 2, R.t, thin, R.b - R.t);
      x.lineWidth = thin; x.strokeStyle = BLUE; x.beginPath(); x.arc(cx, cy, 15 * k, 0, 7); x.stroke();
      x.strokeStyle = RED; for (const sx of [-69, 69]) for (const sy of [-22, 22]) { x.beginPath(); x.arc(cx + sx * k, cy - sy * k, 15 * k, 0, 7); x.stroke(); }
      x.fillStyle = RED; for (const sx of [-69, -20, 20, 69]) for (const sy of [-22, 22]) { x.beginPath(); x.arc(cx + sx * k, cy - sy * k, k, 0, 7); x.fill(); }
      for (const d of [-1, 1]) {
        const gx = cx + d * 89 * k, a0 = d > 0 ? Math.PI / 2 : -Math.PI / 2;
        x.fillStyle = '#9BD0F5'; x.beginPath(); x.moveTo(gx, cy); x.arc(gx, cy, 6 * k, a0, a0 + Math.PI); x.fill();
        x.strokeStyle = RED; x.lineWidth = thin; x.beginPath(); x.arc(gx, cy, 6 * k, a0, a0 + Math.PI); x.stroke();
        x.strokeStyle = '#5A6270'; x.lineWidth = Math.max(1.2, .5 * k); x.strokeRect(d > 0 ? gx : gx - 3.4 * k, cy - 3 * k, 3.4 * k, 6 * k);
      }
      const r0 = Math.max(2.5, 1.7 * k);
      for (let pass = 0; pass < 3; pass++) for (const sh of g.shots) {
        const kind = sh.goal ? 2 : sh.missed ? 0 : 1; if (kind !== pass) continue;
        const px = cx + sh.x * k, py = cy - sh.y * k, col = sh.home ? s.H.ice : s.A.ice;
        if (kind === 0) { x.strokeStyle = alpha(col, 0x99); x.lineWidth = Math.max(1, r0 * .28); x.beginPath(); x.arc(px, py, r0 * .75, 0, 7); x.stroke(); }
        else if (kind === 1) { x.fillStyle = col; x.beginPath(); x.arc(px, py, r0, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = Math.max(.8, r0 * .25); x.stroke(); }
        else {
          x.save(); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = r0 * .8; x.shadowOffsetY = r0 * .2; x.fillStyle = col; x.beginPath(); x.arc(px, py, r0 * 1.7, 0, 7); x.fill(); x.restore();
          x.strokeStyle = '#fff'; x.lineWidth = r0 * .35; x.beginPath(); x.arc(px, py, r0 * 1.7, 0, 7); x.stroke();
          x.fillStyle = '#fff'; x.beginPath(); x.arc(px, py, r0 * .55, 0, 7); x.fill();
          tag(x, sh.who, px, py - r0 * 3.4 < R.t + 4 * k ? py + r0 * 3.4 : py - r0 * 3.4, 2.4 * k, 'rgba(21,24,32,.94)', '#fff');
        }
      }
      const nw = g.shots[g.shots.length - 1];
      if (nw.t > 0 && s.t - nw.t < 1.8) {
        const f = ((s.t - nw.t) % .9) / .9, px = cx + nw.x * k, py = cy - nw.y * k, col = nw.home ? s.H.ice : s.A.ice;
        x.strokeStyle = alpha(col, 220 * (1 - f)); x.lineWidth = Math.max(1.5, r0 * .4 * (1 - f)); x.beginPath(); x.arc(px, py, r0 * (1.4 + f * 4), 0, 7); x.stroke();
      }
      x.restore();
      x.lineWidth = Math.max(2, 1.1 * k); x.strokeStyle = '#F2F4F7'; shape(); x.stroke();
      x.lineWidth = Math.max(1, .4 * k); x.strokeStyle = '#8A94A3'; shape(); x.stroke();
      tag(x, s.H.ab, R.l + 14 * k, R.t - 3.2 * k, 2.8 * k, s.H.ice, '#fff');
      tag(x, s.A.ab, R.r - 14 * k, R.t - 3.2 * k, 2.8 * k, s.A.ice, '#fff');
    }

    /* ---- bottom screen: GAME page ---- */
    function drawBot(x, w, h, s) {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
      const hh = h * .085; header(x, w, hh, false);
      const top = hh + h * .01, gap = w * .02, H = h - top, ac = s.A.ice, hc = s.H.ice;
      const band = { l: gap * .8, t: top, r: w - gap * .8, b: top + H * .2 }, bh = band.b - band.t, bcy = (band.t + band.b) / 2;
      const bg = x.createLinearGradient(band.l, 0, band.r, 0); bg.addColorStop(0, alpha(s.A.card, 0xC0)); bg.addColorStop(.5, '#0E1015'); bg.addColorStop(1, alpha(s.H.card, 0xC0));
      rr(x, band.l, band.t, band.r, band.b, bh * .2, bg);
      const st = `${s.clock} - 3RD`; x.font = F.cond.replace('{}', bh * .15); const half = (x.measureText(st).width + bh * .4) / 2 + bh * .18;
      [[s.A, s.ak, s.a], [s.H, s.hk, s.h]].forEach(([tm, k, sc], i) => {
        const left = i === 0, ls = bh * .66, lx = left ? band.l + bh * .55 : band.r - bh * .55;
        logo(x, k, lx, bcy, ls);
        const nx = left ? lx + ls * .72 : lx - ls * .72, al = left ? 'left' : 'right';
        text(x, tm.ab, nx, band.t + bh * .4, bh * .25, F.black, TEXT, al);
        text(x, tm.rec, nx, band.t + bh * .68, bh * .15, F.med, 'rgba(255,255,255,.8)', al);
        text(x, String(sc), left ? (band.l + band.r) / 2 - half : (band.l + band.r) / 2 + half, bcy, bh * .6, F.black, TEXT, left ? 'right' : 'left');
      });
      x.font = F.cond.replace('{}', bh * .15); const pw = x.measureText(st).width + bh * .4, mx = (band.l + band.r) / 2;
      rr(x, mx - pw / 2, bcy - bh * .14, mx + pw / 2, bcy + bh * .14, bh * .14, LIVE);
      text(x, st, mx, bcy, bh * .15, F.cond, TEXT, 'center');
      const by = band.b + gap * 1.2, bb = h - gap * .8, splitX = w * .54;
      const lx0 = gap * .8, lx1 = splitX - gap, lab = (t, X, Y) => text(x, t, X, Y, H * .024, F.cond, MUTED);
      lab('SCORING', lx0, by);
      const lineH = H * .15, leadRowH = H * .046, leadH = H * .05 + leadRowH * 2 + gap * .6, ty = by + H * .04;
      const room = bb - lineH - leadH - ty, evH = Math.max(H * .068, Math.min(H * .095, room / g.goals.length)), maxEv = Math.floor(room / evH);
      const shownN = Math.min(maxEv, g.goals.length);
      g.goals.slice(0, shownN).forEach((gl, i) => {
        const tm = gl[0] ? s.H : s.A, k = gl[0] ? s.hk : s.ak, ey = ty + i * evH, ecy = ey + evH * .46;
        if (gl[3] && i === 0) { const lg = x.createLinearGradient(lx0, 0, lx1, 0); lg.addColorStop(0, alpha(tm.ice, 0x55)); lg.addColorStop(1, alpha(tm.ice, 0)); rr(x, lx0, ey, lx1, ey + evH * .92, evH * .2, lg); }
        rr(x, lx0, ey + evH * .14, lx0 + evH * .07, ey + evH * .78, 2, tm.ice);
        logo(x, k, lx0 + evH * .55, ecy, evH * .56);
        const tx = lx0 + evH, per = gl[2].split(' ');
        text(x, gl[1], tx, ey + evH * .33, evH * .3, F.black, TEXT, 'left', (lx1 - tx) * .72);
        text(x, gl[3] ? (s.pp || g.extra > 1 ? 'Even strength' : 'PPG') + ' · ' + tm.p[(g.goals.length + 1) % 5] : tm.p[(i + 2) % 5], tx, ey + evH * .66, evH * .2, F.med, MUTED, 'left', (lx1 - tx) * .74);
        text(x, per[1] + ' ' + ({ P1: '1ST', P2: '2ND', P3: '3RD' })[per[0]], lx1 - evH * .2, ecy, evH * .22, F.cond, MUTED, 'right');
        if (i < shownN - 1) { x.fillStyle = HAIR; x.fillRect(tx, ey + evH * .94, lx1 - tx, 1); }
      });
      let ly2 = bb - lineH - leadH + gap * .3; lab('TOP PLAYERS', lx0, ly2); ly2 += H * .045;
      [[s.H, s.hk, 'C', s.H.p[0], g.extra ? g.extra + ' G, 1 A' : '0 G, 2 A'], [s.A, s.ak, 'C', s.A.p[0], '1 G, 1 A']].forEach((L, k2) => {
        const cy = ly2 + leadRowH * (k2 + .5);
        logo(x, L[1], lx0 + leadRowH * .35, cy, leadRowH * .62);
        text(x, L[2], lx0 + leadRowH * .85, cy, leadRowH * .3, F.cond, MUTED);
        const px = lx0 + (lx1 - lx0) * .28; text(x, L[3], px, cy, leadRowH * .4, F.black, TEXT, 'left', (lx1 - px) * .5);
        text(x, L[4], lx1, cy, leadRowH * .32, F.med, '#C9CDD3', 'right');
      });
      lineTable(x, s, { l: lx0, t: bb - lineH, r: lx1, b: bb });
      x.fillStyle = HAIR; x.fillRect(splitX, by, 1, bb - by);
      const rx0 = splitX + gap, rx1 = w - gap * .8; let ry = by;
      lab('WIN CHANCE', rx0, ry); text(x, 'ESPN', rx1, ry, H * .022, F.med, DIM, 'right');
      const big = H * .065, cy = ry + H * .08, pa = Math.round(g.odds[g.odds.length - 1] * 100), ph = 100 - pa;
      text(x, pa + '%', rx0, cy, big, F.black, pa >= ph ? TEXT : MUTED); text(x, ph + '%', rx1, cy, big, F.black, ph > pa ? TEXT : MUTED, 'right');
      text(x, s.A.ab, rx0, cy + big * .78, H * .022, F.cond, MUTED); text(x, s.H.ab, rx1, cy + big * .78, H * .022, F.cond, MUTED, 'right');
      const gr = { l: rx0, t: cy + big * 1.05, r: rx1, b: cy + big * 1.05 + H * .24 }; oddsGraph(x, gr, ac, hc);
      ry = gr.b + gap * 1.2; lab('TEAM STATS', rx0, ry); ry += H * .035;
      const rows = [['Shots', s.aShots, s.hShots], ['Hits', 19, 23], ['Faceoff %', 46, 54], ['Blocked', 12, 9], ['Power play', '1/2', g.extra ? '2/4' : '1/4']];
      const avail = bb - ry, n = Math.min(rows.length, Math.max(1, Math.floor(avail / (H * .05)))), rowH = Math.min(H * .075, avail / n);
      rows.slice(0, n).forEach(r => {
        const cy2 = ry + rowH * .42, vs = Math.min(rowH * .5, H * .036);
        text(x, String(r[1]), rx0, cy2, vs, F.black, TEXT); text(x, String(r[2]), rx1, cy2, vs, F.black, TEXT, 'right');
        text(x, r[0].toUpperCase(), (rx0 + rx1) / 2, cy2 - rowH * .06, Math.min(rowH * .28, H * .02), F.cond, MUTED, 'center');
        if (typeof r[1] === 'number') {
          const m = Math.max(r[1], r[2]), mid = (rx0 + rx1) / 2, hf = (rx1 - rx0) * .22, yb = cy2 + rowH * .22, bh2 = rowH * .08;
          rr(x, mid - hf, yb, mid + hf, yb + bh2, bh2 / 2, '#22252D'); rr(x, mid - hf * r[1] / m, yb, mid - 2, yb + bh2, bh2 / 2, ac); rr(x, mid + 2, yb, mid + hf * r[2] / m, yb + bh2, bh2 / 2, hc);
        }
        ry += rowH;
      });
      if (s.cel) celebration(x, w, h, s, 'bottom');
    }
    function lineTable(x, s, r) {
      const H = r.b - r.t; rr(x, r.l, r.t, r.r, r.b, H * .14, '#14161B');
      const pad = H * .12, nameW = (r.r - r.l) * .2, totW = (r.r - r.l) * .14, colW = (r.r - r.l - nameW - totW - pad * 2) / 3, rh = (H - pad) / 3, x0 = r.l + pad, y0 = r.t + pad * .5;
      for (let i = 0; i < 3; i++) text(x, String(i + 1), x0 + nameW + colW * (i + .5), y0 + rh * .5, rh * .36, F.cond, DIM, 'center');
      text(x, 'T', r.r - pad - totW / 2, y0 + rh * .5, rh * .36, F.cond, DIM, 'center');
      [[s.A, ['1', '1', '0'], s.a], [s.H, ['1', '1', String(g.extra)], s.h]].forEach(([tm, lines, sc], sd) => {
        const cy = y0 + rh * (1.5 + sd);
        text(x, tm.ab, x0, cy, rh * .42, F.black, MUTED);
        lines.forEach((v, i) => text(x, v, x0 + nameW + colW * (i + .5), cy, rh * .42, F.med, TEXT, 'center'));
        text(x, String(sc), r.r - pad - totW / 2, cy, rh * .48, F.black, TEXT, 'center');
      });
    }
    function oddsGraph(x, r, ac, hc) {
      const H = r.b - r.t, pts = g.odds; rr(x, r.l, r.t, r.r, r.b, H * .1, '#111318');
      const padX = H * .08, padY = H * .1, x0 = r.l + padX, x1 = r.r - padX, y0 = r.t + padY, y1 = r.b - padY, mid = (y0 + y1) / 2;
      x.fillStyle = 'rgba(255,255,255,.19)'; for (let X = x0; X < x1; X += H * .06) x.fillRect(X, mid - .5, Math.min(H * .03, x1 - X), 1);
      let span = .12; pts.forEach(v => { span = Math.max(span, Math.abs(v - .5) + .04); }); span = Math.min(.5, span);
      const P = pts.map((v, i) => [x0 + (x1 - x0) * i / (pts.length - 1), mid - (y1 - y0) / 2 * clamp((v - .5) / span, -1, 1)]);
      for (const [above, col] of [[true, ac], [false, hc]]) {
        x.save(); x.beginPath(); x.rect(x0, above ? y0 : mid, x1 - x0, (y1 - y0) / 2); x.clip();
        x.beginPath(); x.moveTo(P[0][0], mid); P.forEach(([px, py]) => x.lineTo(px, py)); x.lineTo(P[P.length - 1][0], mid); x.closePath(); x.fillStyle = alpha(col, 0x66); x.fill(); x.restore();
      }
      x.beginPath(); P.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.strokeStyle = TEXT; x.lineWidth = Math.max(1.2, H * .012); x.stroke();
      const [ex, ey] = P[P.length - 1]; x.fillStyle = TEXT; x.beginPath(); x.arc(ex, ey, H * .03, 0, 7); x.fill();
    }

    /* ---- goal celebration, split over both screens (drawCelebration + drawGoalFx) ---- */
    function celebration(x, w, h, s, part) {
      const t = s.cel.ms, CEL = s.cel.len, col = s.H.ice;
      const fade = Math.max(0, Math.min(1, t / 150) * Math.min(1, (CEL - t) / 450));
      x.fillStyle = `rgba(0,0,0,${.94 * fade})`; x.fillRect(0, 0, w, h);
      const HH = h * 2, oy = part === 'bottom' ? h : 0;
      const pulse = .5 + .5 * Math.sin(t * 2 * Math.PI / 420), a = (70 + 160 * pulse) * fade;
      const rg = x.createRadialGradient(w / 2, HH * .45 - oy, 0, w / 2, HH * .45 - oy, Math.max(w, HH) * .8);
      rg.addColorStop(0, alpha(col, a)); rg.addColorStop(1, alpha(col, a / 5)); x.fillStyle = rg; x.fillRect(0, 0, w, h);
      x.fillStyle = `rgba(255,255,255,${.11 * fade})`;
      for (let i = 0; i < 4; i++) { const bx = ((t / 6 * w / 1920 + i * w / 4) % (w * 1.4)) - w * .2; x.save(); x.translate(bx, h / 2); x.rotate(.314); x.fillRect(-w * .03, -h * 1.5, w * .06, h * 3); x.restore(); }
      const r = rng(4242), cols = [col, TEXT, AMBER, s.H.card];
      for (let i = 0; i < 120; i++) {
        const x0 = r() * w, sp = HH * (.25 + r() * .35), yy = -HH * .1 - r() * HH * .6 + sp * t / 1000 - oy, sz = h * (.008 + r() * .01);
        if (yy > h * 1.05 || yy < -h * .05) continue;
        x.save(); x.translate(x0 + Math.sin(t / 300 + i) * w * .02, yy); x.rotate(((t / 4 + i * 37) % 360) * Math.PI / 180); x.fillStyle = cols[i % 4]; x.globalAlpha = fade; x.fillRect(-sz, -sz * .5, sz * 2, sz); x.restore();
      }
      x.globalAlpha = 1;
      const lamp = '#FF2020';
      if (t < 80) { x.fillStyle = `rgba(255,255,255,${.9 * (1 - t / 80)})`; x.fillRect(0, 0, w, h); }
      else if (t < 900 && Math.floor((t - 80) / 110) % 2 === 0) { x.fillStyle = alpha(lamp, 110 * (1 - (t - 80) / 820) * fade); x.fillRect(0, 0, w, h); }
      const lx = w / 2, ly = -oy - h * .02, len = Math.max(w, HH) * 1.4;
      for (let i = 0; i < 2; i++) {
        const ang = (90 + 55 * Math.sin(t / 380 + i * Math.PI)) * Math.PI / 180, ex = lx + Math.cos(ang) * len, ey = ly + Math.sin(ang) * len, hf = len * .09;
        const nx = -Math.sin(ang) * hf, ny = Math.cos(ang) * hf, lg = x.createLinearGradient(lx, ly, ex, ey);
        lg.addColorStop(0, alpha(lamp, 120 * fade)); lg.addColorStop(1, alpha(lamp, 0));
        x.beginPath(); x.moveTo(lx, ly); x.lineTo(ex + nx, ey + ny); x.lineTo(ex - nx, ey - ny); x.closePath(); x.fillStyle = lg; x.fill();
      }
      if (part === 'top') for (let i = 0; i < 3; i++) {
        const kk = (t - 320 - i * 160) / 900; if (kk < 0 || kk > 1) continue;
        x.strokeStyle = alpha(i === 1 ? '#FFFFFF' : lamp, 220 * (1 - kk) * fade); x.lineWidth = h * .02 * (1 - kk);
        x.beginPath(); x.arc(w / 2, h * .36, h * (.2 + .9 * kk), 0, 7); x.stroke();
      }
      const k = Math.min(1, t / 520), beat = 1 + .05 * Math.sin(t * 2 * Math.PI / 420), slamK = Math.min(1, t / 320), slam = 1 + 1.6 * (1 - slamK) ** 2;
      const sh = t >= 320 && t < 900 ? h * .028 * (1 - (t - 320) / 580) : 0;
      x.save(); if (sh > 0) x.translate(Math.sin(t * .9) * sh, Math.cos(t * 1.3) * sh * .7);
      x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = h * .05; x.shadowOffsetY = h * .008;
      if (part === 'top') {
        logo(x, s.hk, w / 2, h * .36, h * .5 * Math.max(.01, easeOutBack(k)), fade);
        x.shadowColor = alpha('#FF2A40', 255 * fade); x.shadowBlur = h * .12; x.shadowOffsetY = 0;
        x.globalAlpha = fade * Math.min(1, slamK * 2);
        text(x, 'GOAL!', w / 2, h * .86, h * .22 * beat * slam, F.black, TEXT, 'center');
      } else {
        const pop = Math.max(.01, easeOutBack(clamp((t - 250) / 520)));
        x.globalAlpha = fade;
        text(x, `${s.A.ab}  ${s.a}  –  ${s.h}  ${s.H.ab}`, w / 2, h * .5, h * .17 * pop, F.black, TEXT, 'center', w * .95);
        text(x, `${g.scorer.toUpperCase()}  ·  ${g.scoreAt} - 3RD`, w / 2, h * .72, h * .065, F.cond, AMBER, 'center', w * .92);
      }
      x.globalAlpha = 1; x.restore();
    }

    const ctx = { top: cv.top.getContext('2d'), bot: cv.bot.getContext('2d') };
    reset();
    return {
      reset, goal, state, cv,
      draw() { const s = state(); drawTop(ctx.top, cv.top.width, cv.top.height, s); drawBot(ctx.bot, cv.bot.width, cv.bot.height, s); return s; },
      celebrating() { return g.cel >= 0 && now() - g.cel < g.celLen; },
    };
  }

  /* attach(): the flat fallback, real screens on the CSS-drawn Thor */
  function attach(devEl, dev) {
    const mk = sel => { const c = document.createElement('canvas'); c.className = 'real'; c.setAttribute('aria-hidden', 'true'); devEl.querySelector(sel).prepend(c); return c; };
    const cv = { top: mk('.screen--top'), bot: mk('.screen--bot') };
    devEl.classList.add('has-real');
    const G = create(cv, dev);
    /* ---- render loop: 30 fps, only while the device is on screen ---- */
    let vis = false, raf = 0, last = 0;
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const k of ['top', 'bot']) { const c = cv[k], W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr); if (W && (c.width !== W || c.height !== H)) { c.width = W; c.height = H; } }
    };
    const draw = () => { size(); G.draw(); };
    const loop = ts => { raf = 0; if (!vis || document.hidden || document.documentElement.classList.contains('has3d')) return; if (ts - last > 32) { last = ts; draw(); } raf = requestAnimationFrame(loop); };
    const run = () => { if (vis && !raf) raf = requestAnimationFrame(loop); };
    if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => { vis = e.isIntersecting; run(); }), { threshold: 0 }).observe(devEl);
    else vis = true;
    document.addEventListener('visibilitychange', run);
    addEventListener('resize', () => { if (!vis) return; draw(); });
    return { reset: G.reset, goal: G.goal, draw, play() { vis = true; run(); } };
  }
  return { attach, create, T };
})();
