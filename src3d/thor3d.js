/* The AYN Thor in 3D, from the real scan (thor.bin). One fixed canvas over the page; the Thor sits in
   whichever device slot is on screen (hero, "how it works", goal), flies from the hero into the story,
   and shows the real app on its screens (appui.js). Falls back to the CSS-drawn Thor without WebGL. */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const html = document.documentElement;
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ss = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const eio = k => { k = clamp(k); return k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; };

function ok() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

async function main() {
  const TS = window.TS;
  if (!TS || !window.ThorUI || !ok()) return;
  const mounts = ['hero', 'story', 'goal'].map(k => ({ k, m: document.querySelector(`[data-device="${k}"]`), api: TS.dev[k] })).filter(s => s.m && s.api);
  if (!mounts.length) return;

  /* ---------- model ---------- */
  const buf = await (await fetch('thor.bin')).arrayBuffer();
  const jl = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl)));
  let off = 4 + jl; const geos = {};
  for (const m of meta) {
    const q = new Uint16Array(buf, off, m.v * 3); off += Math.ceil(m.v * 6 / 4) * 4;
    const idx = m.i32 ? new Uint32Array(buf, off, m.t * 3) : new Uint16Array(buf, off, m.t * 3); off += Math.ceil(m.t * 3 * (m.i32 ? 4 : 2) / 4) * 4;
    const pos = new Float32Array(m.v * 3);
    for (let i = 0; i < m.v * 3; i++) { const a = i % 3; pos[i] = m.min[a] + q[i] / 65535 * (m.max[a] - m.min[a]); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx.slice(), 1));
    geos[m.name] = toCreasedNormals(g, Math.PI / 5);
  }

  /* ---------- renderer ---------- */
  // phones: the canvas lives inside the slot and scrolls with the page (no per-frame syncing), 30 fps, lighter screens
  const PHONE = innerWidth < 960 || matchMedia('(pointer: coarse)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = PHONE ? 'thor3d thor3d--slot' : 'thor3d'; canvas.setAttribute('aria-hidden', 'true');
  if (!PHONE) document.body.appendChild(canvas);
  const R = new THREE.WebGLRenderer({ canvas, antialias: !PHONE || (window.devicePixelRatio || 1) < 2, alpha: true, powerPreference: 'high-performance' });
  R.setClearColor(0x000000, 0);
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R);
  scene.environment = pm.fromScene(new RoomEnvironment(R), .04).texture;
  const cam = new THREE.PerspectiveCamera(28, 1, 5, 4000);
  const key = new THREE.SpotLight(0xfff3e6, 3.6, 0, .5, .9, 0); key.position.set(-260, 520, 260); scene.add(key, key.target);
  const rimL = new THREE.SpotLight(0x8fb0ff, 3.2, 0, .45, 1, 0); rimL.position.set(-420, 60, -360); scene.add(rimL, rimL.target);
  const rimR = new THREE.SpotLight(0xffc06a, 3.6, 0, .45, 1, 0); rimR.position.set(440, 70, -320); scene.add(rimR, rimR.target);
  const fill = new THREE.SpotLight(0xdfe6ff, 1.4, 0, .6, 1, 0); fill.position.set(320, 160, 420); scene.add(fill, fill.target);
  const goalL = new THREE.PointLight(0xff2a3a, 0, 520, 1.6); scene.add(goalL);
  [key, rimL, rimR, fill].forEach(l => l.target.position.set(0, 30, -10));

  /* ---------- the Thor: base + lid on the measured hinge ---------- */
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x0d0e12, roughness: .38, metalness: 0, clearcoat: .25, clearcoatRoughness: .4, envMapIntensity: .7 });
  const devG = new THREE.Group(); scene.add(devG);
  const file = new THREE.Group(); file.rotation.x = Math.PI / 2; file.position.y = 31.6; devG.add(file);
  file.add(new THREE.Mesh(geos.base, shell));
  const HP = new THREE.Vector3(0, -40.95, 5.5);
  const pivot = new THREE.Group(); pivot.position.copy(HP); file.add(pivot);
  const lidG = new THREE.Group(); lidG.position.copy(HP).multiplyScalar(-1); pivot.add(lidG);
  lidG.add(new THREE.Mesh(geos.lid, shell));
  const setAngle = deg => { pivot.rotation.x = THREE.MathUtils.degToRad(180 - deg); };

  function plane(parent, w, h, cx, cy, z, tilt) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(cx, cy, z); m.rotation.set(Math.PI + tilt, 0, 0); parent.add(m);
    return { m, mat };
  }
  const topS = plane(lidG, 132.4, 72.8, 0, -87.5, 5.30, 0);
  const botS = plane(file, 73.6, 64.1, 0, 1.0, 9.38, .00925);

  // stick lights: an emissive ring + a soft glow around each stick (left stick high, right stick low, from the scan)
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 18, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.2, 'rgba(255,255,255,.55)'); g.addColorStop(.42, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const rings = [[-57.1, -12.3], [55.8, 16.4]].map(([x, y]) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
    const r = new THREE.Mesh(new THREE.TorusGeometry(10.6, .8, 12, 64), mat); r.position.set(x, y, 9.2); file.add(r);
    const gm = new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), gm); gl.position.set(x, y, 8.6); gl.rotation.x = Math.PI; file.add(gl);
    return { mat, gm };
  });

  /* ---------- one game per slot, drawn into canvas textures by appui.js ---------- */
  const SC = PHONE ? { top: [960, 540], bot: [620, 540] } : { top: [1280, 720], bot: [826, 720] };
  for (const s of mounts) {
    const cv = {};
    for (const k of ['top', 'bot']) { cv[k] = document.createElement('canvas'); [cv[k].width, cv[k].height] = SC[k]; }
    s.game = window.ThorUI.create(cv, s.api);
    s.api.uis = s.api.uis || []; s.api.uis.push(s.game);
    s.tex = {};
    for (const k of ['top', 'bot']) { const t = new THREE.CanvasTexture(cv[k]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); s.tex[k] = t; }
  }

  /* ---------- poses: where the camera sits for each slot (and each story step) ---------- */
  // t: what the camera looks at; yaw/pitch/dist: where it sits; ang: lid angle; z: frame scale vs the slot
  const P = {
    hero: { t: [0, 46, -28], yaw: -.62, pitch: .30, dist: 400, ang: 128, z: 1.06, ox: .1 },
    s0: { t: [0, 52, -36], yaw: -.22, pitch: .22, dist: 360, ang: 122, z: 1.15 },
    s1: { t: [0, 88, -70], yaw: -.1, pitch: .6, dist: 245, ang: 122, z: 1.15 },
    s2: { t: [0, 50, -34], yaw: .18, pitch: .26, dist: 330, ang: 122, z: 1.15 },
    s3: { t: [0, 34, 0], yaw: .16, pitch: .9, dist: 300, ang: 122, z: 1.15 },
    goal: { t: [0, 48, -30], yaw: .5, pitch: .28, dist: 390, ang: 126, z: 1.25 },
  };
  const KEYS = ['yaw', 'pitch', 'dist', 'ang', 'z', 'ox'];
  Object.values(P).forEach(p => { p.ox = p.ox || 0; });
  const cur = { t: [0, 46, -28], yaw: -1.1, pitch: .7, dist: 460, ang: 0, z: 1.06, ox: .1 };
  const mix = (a, b, k) => { const o = { t: a.t.map((v, i) => lerp(v, b.t[i], k)) }; KEYS.forEach(n => { o[n] = lerp(a[n], b[n], k); }); return o; };

  const stage = document.querySelector('.story__sticky'), storyCol = document.querySelector('.story__stage');
  const rectOf = el => el.getBoundingClientRect();
  const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  let W = 0, H = 0, CW = 0, CH = 0;
  const DPR = Math.min(window.devicePixelRatio || 1, PHONE ? 1.5 : 1.5);
  R.setPixelRatio(DPR);
  const resize = () => { W = innerWidth; H = innerHeight; if (!PHONE) { CW = W; CH = H; R.setSize(W, H, false); } };
  addEventListener('resize', resize); resize();
  const fitSlot = mount => {   // phones: move the canvas into the slot that holds the Thor, size it to the slot plus a margin
    if (canvas.parentNode !== mount) { mount.style.position = 'relative'; mount.appendChild(canvas); }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w && (w !== CW || h !== CH)) { CW = w; CH = h; R.setSize(w, h, false); }
  };

  // pointer parallax in the hero
  let px = 0, py = 0, ppx = 0, ppy = 0;
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; } }, { passive: true });

  const t0 = performance.now();
  let lastDraw = 0, lastT = t0, lastRender = 0, active = null, shake = 0;
  html.classList.add('has3d');

  function frame(now) {
    requestAnimationFrame(frame);
    if (PHONE && now - lastRender < 31) return;
    lastRender = now;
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
      if (innerWidth < 960) A = k < .5 && vis(sl.hero.r) ? sl.hero : sl.story;   // phones: no flight over the text
      else if (k < 1 && vis(sl.hero.r)) { A = sl.hero; B = sl.story; } else A = sl.story;
      if (!B) k = 0;
    } else if (sl.hero && vis(sl.hero.r)) A = sl.hero;
    else if (sl.story && vis(sl.story.r)) A = sl.story;
    if (!A) { canvas.style.visibility = 'hidden'; return; }
    canvas.style.visibility = '';

    // ---- target pose
    const poseFor = s => {
      if (s.k === 'story') return P['s' + clamp(+(stage && stage.dataset.scene) || 0, 0, 3)];
      return P[s.k];
    };
    let target = B ? mix(poseFor(A.s), poseFor(B.s), k) : poseFor(A.s);
    const holder = B && k > .5 ? B : A;
    const damp = 1 - Math.exp(-dt * (B ? 12 : 3.2));
    for (const n of KEYS) if (n !== 'ang') cur[n] = lerp(cur[n], target[n], damp);
    cur.t = cur.t.map((v, i) => lerp(v, target.t[i], damp));
    // the hero opens the lid once, after the model loads
    const intro = REDUCE ? 1 : eio((T - .35) / 2.1);
    cur.ang = Math.min(target.ang, lerp(0, target.ang, intro));
    setAngle(cur.ang);

    // ---- camera: frame = slot rect (or the flight between two slots) scaled by the pose
    const r = B ? { left: lerp(A.r.left, B.r.left, k), top: lerp(A.r.top, B.r.top, k), width: lerp(A.r.width, B.r.width, k), height: lerp(A.r.height, B.r.height, k) } : A.r;
    const zz = cur.z * (innerWidth < 960 ? (holder.s.k === 'story' ? .8 : .86) : 1), fw = r.width * zz, fh = r.height * zz, fl = r.left + r.width * (.5 + (innerWidth >= 960 ? cur.ox : 0)) - fw / 2, ft = r.top + r.height / 2 - fh / 2;
    ppx = lerp(ppx, holder.s.k === 'hero' ? px : 0, 1 - Math.exp(-dt * 3)); ppy = lerp(ppy, holder.s.k === 'hero' ? py : 0, 1 - Math.exp(-dt * 3));
    const yaw = cur.yaw + ppx * .35 + (1 - intro) * -.5, pitch = clamp(cur.pitch + ppy * .2 + (1 - intro) * .35, -.2, 1.35), dist = cur.dist + (1 - intro) * 90;
    const tg = new THREE.Vector3(...cur.t);
    cam.position.set(tg.x + Math.sin(yaw) * Math.cos(pitch) * dist, tg.y + Math.sin(pitch) * dist, tg.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    shake *= Math.exp(-dt * 4);
    if (shake > .01) { cam.position.x += Math.sin(T * 61) * shake * 2.2; cam.position.y += Math.sin(T * 47 + 1) * shake * 1.6; }
    cam.lookAt(tg);
    cam.fov = 28; cam.aspect = fw / fh;
    if (PHONE) {   // frame relative to the canvas, which sits in the slot
      fitSlot(holder.s.m);
      const c = canvas.getBoundingClientRect();
      cam.setViewOffset(fw, fh, -(fl - c.left), -(ft - c.top), CW, CH);
    } else cam.setViewOffset(fw, fh, -fl, -ft, W, H);
    cam.updateProjectionMatrix();

    // story close-ups stay in their column: soft mask on the text side
    if (holder.s.k === 'story' && !B && storyCol && !PHONE) {
      const c = rectOf(storyCol), desk = innerWidth >= 900;
      canvas.style.maskImage = canvas.style.webkitMaskImage = desk
        ? `linear-gradient(to right, transparent ${c.left - 70}px, #000 ${c.left + 30}px)`
        : `linear-gradient(to bottom, #000 ${c.bottom - 30}px, transparent ${c.bottom}px)`;
    } else if (!PHONE) canvas.style.maskImage = canvas.style.webkitMaskImage = '';

    // ---- screens: the game of the slot the Thor is in
    const s = holder.s, game = s.game;
    if (active !== s) { active = s; topS.mat.map = s.tex.top; botS.mat.map = s.tex.bot; topS.mat.needsUpdate = botS.mat.needsUpdate = true; }
    if (now - lastDraw > (PHONE ? 80 : 33)) { lastDraw = now; game.draw(); s.tex.top.needsUpdate = s.tex.bot.needsUpdate = true; }
    const cel = game.celebrating(), on = clamp((cur.ang - 70) / 45), dim = s.api.el.classList.contains('is-ledfocus') ? .4 : 1;
    topS.mat.color.setScalar(on * dim * (cel ? 1.15 : .95)); botS.mat.color.setScalar(on * dim * (cel ? 1.1 : .95));
    if (cel && !s.wasCel) shake = 1;
    s.wasCel = cel;

    // ---- stick lights, like Leds.java: away team left, home team right; a goal swaps the scorer's two colors
    const TM = TS.TEAMS, st = s.api.st, cl = s.api.el.classList;
    let L = hexRGB(TM[st.away].c1), Rr = hexRGB(TM[st.home].c1), pulse = 1;
    if (cl.contains('is-win')) L = Rr = hexRGB('#ffc21a');
    if (cl.contains('is-tight')) pulse = .25 + .75 * (.5 + .5 * Math.cos(T * Math.PI * 2 / 2.4));
    if (cel || cl.contains('is-goal')) {
      const a = hexRGB(TM[st.home].c1), b = hexRGB(TM[st.home].c2), odd = Math.floor(T / .26) % 2;
      L = odd ? b : a; Rr = odd ? a : b;
    }
    const ringOn = clamp((cur.ang - 90) / 30) * pulse;
    rings[0].mat.color.setRGB(...L.map(v => v * ringOn)); rings[1].mat.color.setRGB(...Rr.map(v => v * ringOn));
    rings[0].gm.color.setRGB(...L.map(v => v * ringOn * .9)); rings[1].gm.color.setRGB(...Rr.map(v => v * ringOn * .9));
    goalL.intensity = cel ? 1800 : 0; goalL.color.setRGB(...hexRGB(TM[st.home].c1)); goalL.position.set(0, 90, 60);

    R.render(scene, cam);
  }
  requestAnimationFrame(frame);
}
main().catch(e => { html.classList.remove('has3d'); console.warn('3D Thor off:', e); });
