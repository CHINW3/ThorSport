/* Offline renderer for the phone clips (driven by tools/render_phone.js): the same scene as the live 3D
   Thor (scene.js) with the real app screens (appui.js), on a virtual clock, one frame at a time.
   The harness page sets window.VT (ms) before each frame; performance.now/Date read it. */
import { THREE, parseModel, buildThor, P, placeCamera, clamp } from './scene.js';

// team colors of the page (main.js TEAMS) and the goal-section rivals
const TEAMS = {
  mtl: { c1: '#e8323f', c2: '#3a5bd9' }, tor: { c1: '#2f6bff', c2: '#e9f0ff' }, bos: { c1: '#ffb81c', c2: '#f2f2f2' },
  edm: { c1: '#ff6a1f', c2: '#2f5fe0' }, dal: { c1: '#19c46e', c2: '#c9d1dc' }, sea: { c1: '#5fd6e0', c2: '#e8323f' }, vgk: { c1: '#d9b25f', c2: '#9aa5b5' },
};
const RIVAL = { mtl: 'tor', tor: 'mtl', bos: 'mtl', edm: 'vgk', dal: 'vgk', sea: 'vgk' };

/* clips: pose, length (s), timeline (s) of what main.js does to that device, camera sway (a loop returns to its start) */
const goalClip = k => ({ pose: P.goal, dur: 4.2, home: k, away: RIVAL[k], ev: [[0, 'reset'], [.25, 'goal', 2600]], sway: 0, fov: 25, shiftY: .075 });
// hero + goal: landscape, shown object-fit:contain in their slots. story: portrait, full screen (the pin), Thor in the upper part, captions below.
export const CLIPS = {
  'hero-in': { pose: P.hero, dur: 2.2, home: 'mtl', away: 'tor', ev: [[0, 'reset']], intro: true, fov: 27 },
  hero: { pose: P.hero, dur: 9.8, home: 'mtl', away: 'tor', ev: [[0, 'reset'], [3.6, 'goal', 2600]], sway: .07, fov: 27 },
  s0: { pose: P.s0, dur: 8, ev: [[0, 'reset']], sway: .14, hf: 32, shiftY: .08 },
  s1: { pose: P.s1, dur: 6, ev: [[0, 'reset']], sway: .03, breathe: -18, hf: 38, shiftY: .14 },
  s2: { pose: P.s2, dur: 4.2, ev: [[0, 'reset'], [.6, 'goal', 2300]], sway: .03, hf: 33, shiftY: .1 },
  s3: { pose: P.s3, dur: 8.7, focus: true, ev: [[0, 'reset'], [0, 'led', 'team'], [1.8, 'led', 'goal'], [4.1, 'led', 'win'], [5.9, 'led', 'tight']], sway: .04, hf: 46, shiftY: .1 },
  s4: { pose: P.s4, dur: 6, ev: [[0, 'reset']], sway: .05, hf: 42, shiftY: .1 },
};
['mtl', 'tor', 'bos', 'edm', 'dal', 'sea'].forEach(k => { CLIPS['goal-' + k] = goalClip(k); });

let R, thor, out, ox, W, H, SS;
const cv = { top: document.createElement('canvas'), bot: document.createElement('canvas') };
cv.top.width = 1280; cv.top.height = 720; cv.bot.width = 826; cv.bot.height = 720;

window.RENDER = {
  CLIPS,
  async init(w, h, ss = 1) {
    W = w; H = h; SS = ss;
    const geos = parseModel(await (await fetch('thor.bin')).arrayBuffer());
    const canvas = document.createElement('canvas');
    R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    R.setClearColor(0x000000, 0); R.setPixelRatio(1); R.setSize(W * SS, H * SS, false);
    thor = buildThor(R, geos);
    out = document.createElement('canvas'); out.width = W; out.height = H; ox = out.getContext('2d');
    document.body.appendChild(out);
    return true;
  },
  size(w, h) { W = w; H = h; R.setSize(W * SS, H * SS, false); out.width = W; out.height = H; },
  /* start a clip: a fresh game for its teams */
  clip(name, opts = {}) {
    const c = { ...CLIPS[name], ...opts };
    const dev = { st: { home: c.home || 'mtl', away: c.away || 'tor' } };
    const game = window.ThorUI.create(cv, dev);
    const tex = this.tex || (this.tex = { top: thor.canvasTex(cv.top), bot: thor.canvasTex(cv.bot) });
    this.cur = { c, dev, game, tex, done: 0, led: 'team', ledGoalUntil: -1, wasCel: false, t0: window.VT };
    game.draw();   // warm up logos/fonts
    return { frames: Math.round(c.dur * 30) };
  },
  /* draw frame i (30 fps) of the current clip; returns a PNG data URL */
  frame(i, fade = .1) {
    const S = this.cur, c = S.c, t = i / 30;
    window.VT = S.t0 + t * 1000;
    while (S.done < c.ev.length && c.ev[S.done][0] <= t + 1e-6) {
      const [, kind, arg] = c.ev[S.done++];
      if (kind === 'reset') { S.game.reset(); S.led = 'team'; S.ledGoalUntil = -1; S.shakeAt = undefined; S.wasCel = false; }
      if (kind === 'goal') { S.game.goal(arg + 600); S.ledGoalUntil = t + arg / 1000; }
      if (kind === 'led') S.led = arg;
    }
    S.game.draw(); S.tex.top.needsUpdate = S.tex.bot.needsUpdate = true;
    const cel = S.game.celebrating();
    if (cel && !S.wasCel) S.shakeAt = t;
    S.wasCel = cel;
    const shake = S.shakeAt === undefined ? 0 : Math.exp(-4 * (t - S.shakeAt));
    const intro = c.intro ? 1 - (1 - clamp((t - .1) / 1.6)) ** 3 : 1;
    const pose = c.pose, ang = c.intro ? pose.ang * intro : pose.ang;
    const led = t < S.ledGoalUntil ? 'goal' : S.led;
    thor.look({ ang, tex: S.tex, cel, focus: !!c.focus, led, T: (window.VT) / 1000, home: TEAMS[S.dev.st.home], away: TEAMS[S.dev.st.away] });
    const wave = Math.sin(t / c.dur * Math.PI * 2), sway = (c.sway || 0) * wave, breathe = (c.breathe || 0) * (.5 - .5 * Math.cos(t / c.dur * Math.PI * 2));
    thor.cam.aspect = W / H;
    thor.cam.fov = c.hf ? 2 * Math.atan(Math.tan(c.hf * Math.PI / 360) / thor.cam.aspect) * 180 / Math.PI : (c.fov || 28);
    placeCamera(thor.cam, pose, { yaw: sway + (1 - intro) * -.5, pitch: (1 - intro) * .35, dist: (c.dist || 0) + breathe + (1 - intro) * 90, shake, T: t });
    if (c.shiftY || c.shiftX) thor.cam.setViewOffset(W, H, (c.shiftX || 0) * W, (c.shiftY || 0) * H, W, H); else thor.cam.clearViewOffset();
    thor.cam.updateProjectionMatrix();
    R.render(thor.scene, thor.cam);
    // composite onto the page background, fade every edge into it (no visible rectangle)
    const BG = this.bg || '#000000', n = parseInt(BG.slice(1), 16), rgb = `${n >> 16},${n >> 8 & 255},${n & 255}`;
    ox.globalCompositeOperation = 'source-over'; ox.fillStyle = BG; ox.fillRect(0, 0, W, H);
    ox.imageSmoothingQuality = 'high'; ox.drawImage(R.domElement, 0, 0, W, H);
    const fx = W * fade, fy = H * fade, edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const g = ox.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(.25, `rgba(${rgb},.85)`); g.addColorStop(1, `rgba(${rgb},0)`);
      ox.fillStyle = g; ox.fillRect(rx, ry, rw, rh);
    };
    edge(0, 0, fx, 0, 0, 0, fx, H); edge(W, 0, W - fx, 0, W - fx, 0, fx, H);
    edge(0, 0, 0, fy, 0, 0, W, fy); edge(0, H, 0, H - fy, 0, H - fy, W, fy);
    ox.fillStyle = BG; ox.fillRect(0, 0, W, 2); ox.fillRect(0, H - 2, W, 2); ox.fillRect(0, 0, 2, H); ox.fillRect(W - 2, 0, 2, H);
    return out.toDataURL('image/png');
  },
};
