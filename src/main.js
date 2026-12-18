(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const html = document.documentElement;
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MOTION = !REDUCE;

  const restart = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  const onView = (el, cb, opts = { threshold: .3 }) => {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(es => es.forEach(e => cb(e.isIntersecting)), opts).observe(el);
  };

  /* ---------- teams ---------- */
  const TEAMS = {
    mtl: { ab: 'MTL', name: 'Montréal', c1: '#e8323f', c2: '#3a5bd9' },
    tor: { ab: 'TOR', name: 'Toronto', c1: '#2f6bff', c2: '#e9f0ff' },
    bos: { ab: 'BOS', name: 'Boston', c1: '#ffb81c', c2: '#f2f2f2' },
    edm: { ab: 'EDM', name: 'Edmonton', c1: '#ff6a1f', c2: '#2f5fe0' },
    dal: { ab: 'DAL', name: 'Dallas', c1: '#19c46e', c2: '#c9d1dc' },
    sea: { ab: 'SEA', name: 'Seattle', c1: '#5fd6e0', c2: '#e8323f' },
    vgk: { ab: 'VGK', name: 'Vegas', c1: '#d9b25f', c2: '#9aa5b5' }
  };
  const RIVAL = { mtl: 'tor', tor: 'mtl', bos: 'mtl', edm: 'vgk', dal: 'vgk', sea: 'vgk' };

  /* ---------- drawn devices ---------- */
  const tpl = $('#tpl-device');
  function makeDevice(mount) {
    mount.appendChild(tpl.content.cloneNode(true));
    const el = mount.querySelector('.dev');
    const scope = mount.closest('[data-scope]') || mount;
    [['topShot', '.screen--top'], ['botShot', '.screen--bot']].forEach(([k, sel]) => {
      const src = mount.dataset[k];
      if (!src) return;
      const img = new Image();
      img.className = 'shot'; img.alt = ''; img.decoding = 'async'; img.src = src;
      el.querySelector(sel).prepend(img);
    });
    const q = s => $$(s, el);
    const st = { h: 2, a: 2, home: 'mtl', away: 'tor', top: 'tv', bot: 'board', t: [], g1: 0, g2: 0 };
    const setNum = (n, v, pop) => { n.textContent = v; if (pop) restart(n, 'pop'); };
    const api = {
      el, scope, st,
      show(screen, name) { q(`.screen--${screen} .pn`).forEach(p => p.classList.toggle('is-on', p.dataset.pn === name)); },
      view(top, bot) { st.top = top; st.bot = bot; api.show('top', top); api.show('bot', bot); },
      score(h, a, pop) {
        st.h = h; st.a = a;
        q('[data-h]').forEach(n => setNum(n, h, pop === 'h'));
        q('[data-a]').forEach(n => setNum(n, a, pop === 'a'));
        q('[data-box="h"]').forEach(n => n.classList.toggle('is-lead', h > a));
        q('[data-box="a"]').forEach(n => n.classList.toggle('is-lead', a > h));
      },
      teams(h, a) {
        st.home = h; st.away = a;
        const H = TEAMS[h], A = TEAMS[a];
        const swap = (n, k) => { [...n.classList].forEach(c => { if (c.startsWith('lg-')) n.classList.remove(c); }); n.classList.add('lg-' + k); };
        q('[data-ht]').forEach(n => { n.textContent = H.ab; });
        q('[data-at]').forEach(n => { n.textContent = A.ab; });
        q('[data-hlogo]').forEach(n => swap(n, h));
        q('[data-alogo]').forEach(n => swap(n, a));
        scope.style.setProperty('--t1', H.c1);
        scope.style.setProperty('--t2', H.c2);
        scope.style.setProperty('--opp', A.c1);
        // stick lights like the app: away team's color on the left stick, home team's on the right
        el.style.setProperty('--led-l', A.c1);
        el.style.setProperty('--led-r', H.c1);
      },
      play(kind, text) {
        q('[data-lpk]').forEach(n => { n.textContent = kind; });
        q('[data-lpt]').forEach(n => { n.textContent = text; });
      },
      led(mode) {
        el.classList.toggle('is-win', mode === 'win');
        el.classList.toggle('is-tight', mode === 'tight');
        if (mode === 'goal') restart(el, 'is-goal'); else el.classList.remove('is-goal');
      },
      later(fn, ms) { st.t.push(setTimeout(fn, ms)); },
      clear() { st.t.forEach(clearTimeout); st.t = []; clearTimeout(st.g1); clearTimeout(st.g2); },
      reset() {
        api.clear();
        el.classList.remove('is-goal', 'has-new', 'is-win', 'is-tight');
        scope.classList.remove('is-goal');
        api.score(2, 2);
        api.play('SHOT', `${TEAMS[st.away].ab} #34 · 3RD 6:41`);
        api.view(st.top, st.bot);
        api.uis.forEach(u => u.reset());
      },
      goal(hold = 2400) {
        const H = TEAMS[st.home];
        clearTimeout(st.g1); clearTimeout(st.g2);
        // on a goal the sticks swap the scoring team's two colors
        el.style.setProperty('--g1', H.c1); el.style.setProperty('--g2', H.c2);
        api.uis.forEach(u => u.goal(hold + 600));
        restart(el, 'is-goal'); restart(scope, 'is-goal');
        el.classList.add('has-new');
        api.show('bot', 'goal');
        st.g1 = setTimeout(() => { api.score(st.h + 1, st.a, 'h'); api.play('GOAL', `${H.ab} #14 · 3RD 6:18`); }, 250);
        st.g2 = setTimeout(() => {
          api.show('bot', st.bot);
          q('.pn--bd [data-h]').forEach(n => restart(n, 'pop'));
          el.classList.remove('is-goal'); scope.classList.remove('is-goal');
        }, hold);
      }
    };
    api.uis = [];
    if (mount.hasAttribute('data-real') && window.ThorUI) api.uis.push(window.ThorUI.attach(el, api));
    return api;
  }
  const dev = {};
  $$('[data-device]').forEach(m => { dev[m.dataset.device] = makeDevice(m); });
  Object.values(dev).forEach(d => { d.teams('mtl', 'tor'); d.reset(); });
  window.TS = { dev, TEAMS };   // thor3d.js (the 3D Thor) reads the devices and team colors

  /* hero: Montréal scores on a loop while the hero is on screen */
  const hero = dev.hero;
  if (hero) {
    if (REDUCE) {
      hero.score(3, 2); hero.play('GOAL', 'MTL #14 · 3RD 6:18'); hero.el.classList.add('has-new');
    } else {
      let on = false;
      const cycle = () => { hero.reset(); hero.later(() => hero.goal(2600), 3600); hero.later(cycle, 9800); };
      onView(hero.el, vis => {
        if (vis && !on) { on = true; cycle(); }
        else if (!vis && on) { on = false; hero.clear(); }
      }, { threshold: .1 });
    }
  }

  /* ---------- story: one pinned Thor, five scenes, driven by scroll progress ---------- */
  const story = dev.story;
  const storySec = $('#story');
  const stage = $('.story__sticky');
  const caps = $$('.caption');
  if (story && stage && storySec) {
    const SCENES = [
      { top: 'tv', bot: 'board' },                // the Thor turns to face you
      { top: 'board', bot: 'board' },             // zoom on the top screen shot map
      { top: 'tv', bot: 'board', loop: 'goal' },  // a goal takes over both screens
      { top: 'tv', bot: 'board', loop: 'leds' },  // the sticks light up
      { top: 'tv', bot: 'board' }                 // made for buttons
    ];
    let cur = -1;
    const scene = i => {
      if (i === cur) return;
      cur = i;
      caps.forEach(c => c.classList.toggle('is-on', +c.dataset.scene === i));
      stage.dataset.scene = i;
      const S = SCENES[i];
      story.st.top = S.top; story.st.bot = S.bot;
      story.reset();
      story.led('team');
      story.el.classList.toggle('is-ledfocus', S.loop === 'leds');
      if (S.loop === 'goal') {
        if (REDUCE) story.score(3, 2);
        else { const run = () => { story.score(2, 2); story.later(() => story.goal(2300), 600); story.later(run, 4200); }; run(); }
      }
      if (S.loop === 'leds') {
        const modes = ['team', 'goal', 'win', 'tight'], dur = { team: 1800, goal: 2300, win: 1800, tight: 2800 };
        let k = 0;
        const run = () => { const m = modes[k++ % 4]; story.led(m); if (!REDUCE) story.later(run, dur[m]); };
        run();
      }
    };
    // one rect read per frame while scrolling: p = 0 when #story's top hits the viewport top, 1 when its bottom hits the bottom
    let ticking = false, inView = true;
    const update = () => {
      ticking = false;
      const r = storySec.getBoundingClientRect(), vh = innerHeight;
      if (!(r.bottom > 0 && r.top < vh)) { if (inView) { inView = false; story.clear(); cur = -1; } return; }
      inView = true;
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)));
      storySec.style.setProperty('--sp', p.toFixed(4));
      scene(Math.min(4, Math.floor(p * 5)));
    };
    const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener('scroll', req, { passive: true });
    addEventListener('resize', req, { passive: true });
    scene(0); update();
  }

  /* ---------- confetti ---------- */
  const confetti = (() => {
    const c = $('#confetti');
    if (!c || !c.getContext) return { burst() {} };
    const ctx = c.getContext('2d');
    let W = 0, H = 0, parts = [], raf = 0;
    const size = () => { const dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    addEventListener('resize', size); size();
    const tick = () => {
      ctx.clearRect(0, 0, W, H);
      parts = parts.filter(p => p.life < p.max && p.y < H + 60);
      for (const p of parts) {
        p.life++; p.vx *= .985; p.vy = p.vy * .985 + p.g; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.tl += p.vt;
        ctx.globalAlpha = Math.min(1, (p.max - p.life) / 40);
        ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.cos(p.tl));
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w * .45, 0, 6.283); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      raf = parts.length ? requestAnimationFrame(tick) : 0;
      if (!raf) ctx.clearRect(0, 0, W, H);
    };
    return {
      burst(x, y, colors, n, spread, angle, power) {
        for (let i = 0; i < n; i++) {
          const a = angle + (Math.random() - .5) * spread, v = power * (.45 + Math.random() * .75);
          parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .3 + Math.random() * .14, w: 6 + Math.random() * 7, h: 8 + Math.random() * 10,
            r: Math.random() * 6.28, vr: (Math.random() - .5) * .35, tl: Math.random() * 6.28, vt: .08 + Math.random() * .12,
            color: colors[i % colors.length], round: Math.random() < .2, life: 0, max: 150 + Math.random() * 90 });
        }
        if (!raf) raf = requestAnimationFrame(tick);
      }
    };
  })();

  /* ---------- synthesized goal horn ---------- */
  let actx = null;
  function horn() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t = actx.currentTime + .03, dur = 2.5;
      const master = actx.createGain();
      master.gain.setValueAtTime(.0001, t);
      master.gain.exponentialRampToValueAtTime(.3, t + .06);
      master.gain.setValueAtTime(.3, t + dur - .5);
      master.gain.exponentialRampToValueAtTime(.0001, t + dur);
      master.connect(actx.destination);
      const lp = actx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 5;
      lp.frequency.setValueAtTime(320, t);
      lp.frequency.exponentialRampToValueAtTime(1700, t + .12);
      lp.connect(master);
      const shaper = actx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i * 2 / 1024 - 1; curve[i] = (1 + 24) * x / (1 + 24 * Math.abs(x)); }
      shaper.curve = curve; shaper.connect(lp);
      [[138.6, 1], [207.7, .7], [277.2, .45], [69.3, .55]].forEach(([f, g]) => {
        const o = actx.createOscillator(), og = actx.createGain(), lfo = actx.createOscillator(), lg = actx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * .96, t);
        o.frequency.exponentialRampToValueAtTime(f, t + .08);
        o.frequency.setValueAtTime(f, t + dur - .4);
        o.frequency.exponentialRampToValueAtTime(f * .93, t + dur);
        lfo.frequency.value = 5.5; lg.gain.value = f * .006;
        lfo.connect(lg).connect(o.frequency);
        og.gain.value = g * .3;
        o.connect(og).connect(shaper);
        o.start(t); o.stop(t + dur + .05); lfo.start(t); lfo.stop(t + dur + .05);
      });
      const buf = actx.createBuffer(1, actx.sampleRate * 3, actx.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const ns = actx.createBufferSource(), bp = actx.createBiquadFilter(), ng = actx.createGain();
      ns.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = .6;
      ng.gain.setValueAtTime(.0001, t);
      ng.gain.exponentialRampToValueAtTime(.12, t + .5);
      ng.gain.exponentialRampToValueAtTime(.0001, t + 3);
      ns.connect(bp).connect(ng).connect(actx.destination);
      ns.start(t); ns.stop(t + 3);
    } catch (e) { /* audio unavailable */ }
  }

  /* ---------- goal horns: each team's own horn (the app's files), synthesized horn as a fallback ---------- */
  // horns are fetched and decoded up front (Web Audio), so a press plays instantly and can be repeated or switched fast
  const hornBuf = {};
  let hornSrc = null;
  const ac = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } return actx; };
  const getHorn = k => {
    if (!hornBuf[k]) hornBuf[k] = fetch('horns/' + k + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(b => new Promise((res, rej) => ac().decodeAudioData(b, res, rej))).catch(() => null);
    return hornBuf[k];
  };
  function playHorn(k) {
    const c = ac();
    if (!c) return;
    if (c.state === 'suspended') c.resume();
    if (hornSrc) { try { hornSrc.stop(); } catch (e) { /* already stopped */ } hornSrc = null; }
    getHorn(k).then(buf => {
      if (k !== picked) return;
      if (!buf) { horn(); return; }
      if (hornSrc) { try { hornSrc.stop(); } catch (e) { /* already stopped */ } }
      const src = c.createBufferSource(), g = c.createGain();
      g.gain.value = .85; src.buffer = buf; src.connect(g).connect(c.destination); src.start();
      hornSrc = src;
    });
  }

  /* ---------- the goal button ---------- */
  const gd = dev.goal;
  const goalSec = $('#goal'), gBtn = $('#goalBtn'), takeover = $('#takeover'), announce = $('#announce'), snd = $('#snd'), padHint = $('#padHint');
  let picked = 'mtl', lastGoal = 0, tkT = 0, hitT = 0, goalVisible = false;
  function pickTeam(k) {
    picked = k;
    if (gd) { gd.teams(k, RIVAL[k]); gd.reset(); }
    if (goalSec) {
      goalSec.style.setProperty('--t1', TEAMS[k].c1);
      const h = TEAMS[k].c1.slice(1), L = [0, 2, 4].map(i => { const v = parseInt(h.substr(i, 2), 16) / 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
      goalSec.style.setProperty('--t1ink', (.2126 * L[0] + .7152 * L[1] + .0722 * L[2]) > .25 ? '#07090d' : '#fff');
    }
    if (takeover) takeover.style.setProperty('--t1', TEAMS[k].c1);
    if (goalVisible) getHorn(k);
  }
  $$('input[name="team"]').forEach(r => r.addEventListener('change', () => { if (r.checked) pickTeam(r.value); }));
  pickTeam(($('input[name="team"]:checked') || {}).value || 'mtl');

  function celebrate() {
    const now = performance.now();
    if (now - lastGoal < 250 || !gd) return;
    lastGoal = now;
    const T = TEAMS[picked];
    announce.textContent = `Goal! ${T.name} leads ${gd.st.h + 1} to ${gd.st.a}.`;
    gd.goal(2600);
    if (snd && snd.checked) playHorn(picked);
    restart(gBtn, 'is-hit'); clearTimeout(hitT); hitT = setTimeout(() => gBtn.classList.remove('is-hit'), 520);
    clearTimeout(tkT);
    if (REDUCE) {
      takeover.classList.add('is-static');
      tkT = setTimeout(() => takeover.classList.remove('is-static'), 1200);
      return;
    }
    restart(takeover, 'is-on');
    tkT = setTimeout(() => takeover.classList.remove('is-on'), 1700);
  }
  if (gBtn) gBtn.addEventListener('click', celebrate);

  /* A on any connected controller scores, while the goal section is on screen */
  let gpRaf = 0;
  const gpPrev = {};
  onView(goalSec, v => { goalVisible = v; if (v) ['mtl', 'tor', 'bos', 'edm', 'dal', 'sea'].forEach(getHorn); }, { threshold: 0, rootMargin: '50% 0px' });
  if (snd) snd.addEventListener('change', () => { if (!snd.checked && playing) playing.pause(); });
  const poll = () => {
    let pads = [];
    try { pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch (e) { pads = []; }
    let any = false;
    pads.forEach(p => {
      if (!p) return;
      any = true;
      const a = !!(p.buttons[0] && p.buttons[0].pressed);
      if (a && !gpPrev[p.index] && goalVisible) celebrate();
      gpPrev[p.index] = a;
    });
    gpRaf = any ? requestAnimationFrame(poll) : 0;
  };
  addEventListener('gamepadconnected', () => {
    if (padHint) { padHint.textContent = 'Controller connected. Press A to score.'; padHint.hidden = false; }
    if (!gpRaf) gpRaf = requestAnimationFrame(poll);
  });

  /* ---------- one download button that knows your platform ---------- */
  {
    const ua = navigator.userAgent || '', touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    const os = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/.test(ua) || touchMac ? 'ios' : /Mac/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'win' : 'android';
    const LABEL = { android: 'Download for Android', mac: 'Download for Mac', win: 'Download for Windows', ios: 'Get it for Android, Mac or PC' };
    $$('[data-dl]').forEach(a => {
      if (os === 'mac') a.setAttribute('data-mac', '');
      if (os === 'win') { a.setAttribute('data-win', ''); a.href = 'https://github.com/CHINW3/ThorSport/releases/download/win-latest/ThorSport-Setup-x64.exe'; }
      if (os === 'ios') { a.href = '#download'; a.removeAttribute('download'); }
      const lab = $('[data-dl-label]', a);
      if (lab && !a.classList.contains('nav__cta')) lab.textContent = LABEL[os];
    });
  }

  // latest release (standalone hosting only)
  const rel = $('[data-release]');
  if (rel && !window.__TS_ARTIFACT && window.fetch) {
    fetch('https://api.github.com/repos/CHINW3/ThorSport/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (!j || !j.tag_name) return;
        const when = j.published_at ? new Date(j.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
        rel.textContent = `v${j.tag_name.replace(/^v/, '')}${when ? ' · ' + when : ''}`;
      })
      .catch(() => {});
  }

  /* ---------- reveal ---------- */
  {
    const rv = $$('.rv');
    if (MOTION && 'IntersectionObserver' in window) {
      html.classList.add('rv-on');
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
      rv.forEach(n => io.observe(n));
    }
  }

  // in-page links scroll smoothly and move focus to the target
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href').slice(1);
    const t = id && document.getElementById(id);
    if (!t) return;
    e.preventDefault();
    t.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' });
    if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
    t.focus({ preventScroll: true });
  }));

  window.__tsReady = true;
})();

// Mac buttons: the newest "mac-vX.Y.Z" release (its download count adds up), the Intel .dmg on Intel Macs. Fallback: mac-latest.
(function () { var intel = false; try { var gl = document.createElement("canvas").getContext("webgl"); var e = gl && gl.getExtension("WEBGL_debug_renderer_info"); var r = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ""; intel = /Intel|AMD|Radeon/i.test(r) && /Mac/.test(navigator.platform); } catch (_) {}
  var file = intel ? "ThorSport-x64.dmg" : "ThorSport-arm64.dmg";
  var set = function (base) { document.querySelectorAll("a[data-mac]").forEach(function (a) { a.href = base + file; }); };
  set("https://github.com/CHINW3/ThorSport/releases/download/mac-latest/");
  fetch("https://api.github.com/repos/CHINW3/ThorSport/releases?per_page=30").then(function (r) { return r.json(); }).then(function (list) {
    var best = null, num = function (t) { return t.replace("mac-v", "").split(".").map(Number); }, newer = function (a, b) { for (var k = 0; k < 3; k++) { if ((a[k] || 0) !== (b[k] || 0)) return (a[k] || 0) > (b[k] || 0); } return false; };
    for (var i = 0; i < list.length; i++) { var t = list[i].tag_name || ""; if (/^mac-v/.test(t) && (list[i].assets || []).some(function (x) { return x.name === file; }) && (!best || newer(num(t), num(best)))) best = t; }
    if (best) set("https://github.com/CHINW3/ThorSport/releases/download/" + best + "/");   // the highest version, not the first listed
  }).catch(function () {});
})();

// Windows buttons: the newest "win-vX.Y.Z" release (its download count adds up). Fallback: win-latest.
(function () {
  var file = "ThorSport-Setup-x64.exe";
  var set = function (base) { document.querySelectorAll("a[data-win]").forEach(function (a) { a.href = base + file; }); };
  set("https://github.com/CHINW3/ThorSport/releases/download/win-latest/");
  fetch("https://api.github.com/repos/CHINW3/ThorSport/releases?per_page=30").then(function (r) { return r.json(); }).then(function (list) {
    var best = null, num = function (t) { return t.replace("win-v", "").split(".").map(Number); }, newer = function (a, b) { for (var k = 0; k < 3; k++) { if ((a[k] || 0) !== (b[k] || 0)) return (a[k] || 0) > (b[k] || 0); } return false; };
    for (var i = 0; i < list.length; i++) { var t = list[i].tag_name || ""; if (/^win-v/.test(t) && (list[i].assets || []).some(function (x) { return x.name === file; }) && (!best || newer(num(t), num(best)))) best = t; }
    if (best) set("https://github.com/CHINW3/ThorSport/releases/download/" + best + "/");
  }).catch(function () {});
})();
