/* The AYN Thor in 3D, from the real scan (thor.bin). One fixed canvas over the page; the Thor sits in
   whichever device slot is on screen (hero, "how it works", goal), flies from the hero into the story,
   and shows the real app on its screens (appui.js). Falls back to the CSS-drawn Thor without WebGL.
   Phones and tablets don't run this: phone.js plays pre-rendered clips of this same scene instead. */
import { THREE, parseModel, buildThor, P, KEYS, storyAt, mixPose, placeCamera, clamp, lerp, ss } from './scene.js';

const html = document.documentElement;
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;

function ok() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

async function main() {
  const TS = window.TS;
  if (html.classList.contains('thor-vid') || !TS || !window.ThorUI || !ok()) return;
  const mounts = ['hero', 'story', 'goal'].map(k => ({ k, m: document.querySelector(`[data-device="${k}"]`), api: TS.dev[k] })).filter(s => s.m && s.api);
  if (!mounts.length) return;

  const geos = parseModel(await (await fetch('thor.bin')).arrayBuffer());

  /* ---------- renderer ---------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'thor3d'; canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  R.setClearColor(0x000000, 0);
  const { scene, cam, look, canvasTex } = buildThor(R, geos);

  /* ---------- one game per slot, drawn into canvas textures by appui.js ---------- */
  for (const s of mounts) {
    const cv = {};
    for (const [k, w, h] of [['top', 1280, 720], ['bot', 826, 720]]) { cv[k] = document.createElement('canvas'); cv[k].width = w; cv[k].height = h; }
    s.game = window.ThorUI.create(cv, s.api);
    s.api.uis = s.api.uis || []; s.api.uis.push(s.game);
    s.tex = { top: canvasTex(cv.top), bot: canvasTex(cv.bot) };
  }

  const cur = { ...P.hero, t: P.hero.t.slice(), ang: 0 };
  const mix = mixPose;
  const storySec = document.getElementById('story'), stage = document.querySelector('.story__sticky');
  // story pose follows scroll progress (--sp from main.js); without it, the current scene
  const spOf = () => { const v = storySec && parseFloat(storySec.style.getPropertyValue('--sp')); return isFinite(v) ? v : ((+(stage && stage.dataset.scene) || 0) + .5) / 5; };
  const rectOf = el => el.getBoundingClientRect();

  let W = 0, H = 0;
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const resize = () => { W = innerWidth; H = innerHeight; R.setSize(W, H, false); };
  addEventListener('resize', resize); resize();

  // pointer parallax in the hero
  let px = 0, py = 0, ppx = 0, ppy = 0;
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; } }, { passive: true });

  const t0 = performance.now();
  let lastDraw = 0, lastT = t0, shake = 0;
  html.classList.add('has3d');

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - lastT) / 1000); lastT = now;
    const T = (now - t0) / 1000;

    // ---- which slot holds the Thor (hero -> story is a flight, the goal slot just scrolls in)
    const sl = Object.fromEntries(mounts.map(s => [s.k, { s, r: rectOf(s.m) }]));
    const vis = r => r.bottom > -40 && r.top < H + 40 && r.width > 0;
    let A = null, B = null, k = 0;
    if (sl.goal && vis(sl.goal.r)) A = sl.goal;
    else if (sl.story && sl.hero && vis(sl.story.r)) {
      const r = sl.story.r, home = (H - r.height) / 2;
      k = ss((H - r.top) / Math.max(1, H - home));
      if (k < 1 && vis(sl.hero.r)) { A = sl.hero; B = sl.story; } else A = sl.story;
      if (!B) k = 0;
    } else if (sl.hero && vis(sl.hero.r)) A = sl.hero;
    else if (sl.story && vis(sl.story.r)) A = sl.story;
    if (!A) { canvas.style.visibility = 'hidden'; return; }
    canvas.style.visibility = '';

    // ---- target pose
    const poseFor = s => s.k === 'story' ? storyAt(spOf()) : P[s.k];
    const target = B ? mix(poseFor(A.s), poseFor(B.s), k) : poseFor(A.s);
    const holder = B && k > .5 ? B : A;
    // follow the target closely while the story scrolls (no lag behind the page), glide elsewhere
    const damp = 1 - Math.exp(-dt * (B || holder.s.k === 'story' ? 14 : 3.2));
    for (const n of KEYS) if (n !== 'ang') cur[n] = lerp(cur[n], target[n], damp);
    cur.t = cur.t.map((v, i) => lerp(v, target.t[i], damp));
    // the hero opens the lid once, from closed, after the model loads (1.6 s, ease-out)
    const intro = REDUCE ? 1 : 1 - (1 - clamp((T - .2) / 1.6)) ** 3;
    cur.ang = Math.min(target.ang, lerp(0, target.ang, intro));

    // ---- camera: frame = slot rect (or the flight between two slots) scaled by the pose
    const r = B ? { left: lerp(A.r.left, B.r.left, k), top: lerp(A.r.top, B.r.top, k), width: lerp(A.r.width, B.r.width, k), height: lerp(A.r.height, B.r.height, k) } : A.r;
    const fw = r.width * cur.z, fh = r.height * cur.z, fl = r.left + r.width * (.5 + cur.ox) - fw / 2, ft = r.top + r.height * (.5 + cur.oy) - fh / 2;
    ppx = lerp(ppx, holder.s.k === 'hero' ? px : 0, 1 - Math.exp(-dt * 3)); ppy = lerp(ppy, holder.s.k === 'hero' ? py : 0, 1 - Math.exp(-dt * 3));
    shake *= Math.exp(-dt * 4);
    placeCamera(cam, cur, { yaw: ppx * .35 + (1 - intro) * -.5, pitch: ppy * .2 + (1 - intro) * .35, dist: (1 - intro) * 90, shake, T });
    cam.fov = 28; cam.aspect = fw / fh;
    cam.setViewOffset(fw, fh, -fl, -ft, W, H);
    cam.updateProjectionMatrix();

    // ---- screens: the game of the slot the Thor is in
    const s = holder.s, game = s.game;
    if (now - lastDraw > 33) { lastDraw = now; game.draw(); s.tex.top.needsUpdate = s.tex.bot.needsUpdate = true; }
    const cel = game.celebrating(), cl = s.api.el.classList, TM = TS.TEAMS, st = s.api.st;
    if (cel && !s.wasCel) shake = 1;
    s.wasCel = cel;
    look({
      ang: cur.ang, tex: s.tex, cel, focus: cl.contains('is-ledfocus'), T,
      led: cl.contains('is-goal') ? 'goal' : cl.contains('is-win') ? 'win' : cl.contains('is-tight') ? 'tight' : 'team',
      home: TM[st.home], away: TM[st.away],
    });
    R.render(scene, cam);
  }
  requestAnimationFrame(frame);
}
main().catch(e => { html.classList.remove('has3d'); console.warn('3D Thor off:', e); });
