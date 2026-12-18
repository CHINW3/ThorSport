/* The AYN Thor scene, shared by the live page (thor3d.js) and the offline renderer of the phone clips
   (render.js, tools/render_phone.js): model, studio lights, shell, screens, stick lights, camera poses. */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export { THREE };
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ss = k => { k = clamp(k); return k * k * (3 - 2 * k); };
export const eio = k => { k = clamp(k); return k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; };
const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

/* thor.bin: [u32 json length][json meta][per part: quantized u16 positions, u16/u32 indices] */
export function parseModel(buf) {
  const jl = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl)));
  let off = 4 + jl; const geos = {};
  for (const m of meta) {
    const q = new Uint16Array(buf, off, m.v * 3); off += Math.ceil(m.v * 6 / 4) * 4;
    const idx = m.i32 ? new Uint32Array(buf, off, m.t * 3) : new Uint16Array(buf, off, m.t * 3); off += Math.ceil(m.t * 3 * (m.i32 ? 4 : 2) / 4) * 4;
    const pos = new Float32Array(m.v * 3);
    for (let i = 0; i < m.v * 3; i++) { const a = i % 3; pos[i] = m.min[a] + q[i] / 65535 * (m.max[a] - m.min[a]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx.slice(), 1));
    geos[m.name] = toCreasedNormals(g, Math.PI / 5);
  }
  return geos;
}

/* poses: where the camera sits for each slot (and each story step).
   t: what the camera looks at; yaw/pitch/dist: where it sits; ang: lid angle; z: frame scale vs the slot; ox: x offset (share of the slot) */
export const P = {
  hero: { t: [0, 46, -28], yaw: -.5, pitch: .3, dist: 400, ang: 126, z: 1.1, oy: -.08 },
  s0: { oy: -0.13, t: [0, 52, -36], yaw: -.22, pitch: .22, dist: 360, ang: 122, z: .62 },
  s1: { oy: -0.12, t: [0, 88, -70], yaw: -.1, pitch: .6, dist: 245, ang: 122, z: .72 },
  s2: { oy: -0.12, t: [0, 50, -34], yaw: .18, pitch: .26, dist: 330, ang: 122, z: .66 },
  s3: { oy: -0.06, t: [0, 24, 8], yaw: .12, pitch: .34, dist: 185, ang: 122, z: .55 },   // low, across the stick rings
  s4: { oy: -0.1, t: [0, 20, 18], yaw: -.45, pitch: 1.12, dist: 250, ang: 122, z: .6 },   // D-pad + ABXY
  goal: { t: [0, 48, -30], yaw: .42, pitch: .28, dist: 390, ang: 126, z: 1.1, ox: 0 },
};
export const KEYS = ['yaw', 'pitch', 'dist', 'ang', 'z', 'ox', 'oy'];
Object.values(P).forEach(p => { p.ox = p.ox || 0; p.oy = p.oy || 0; });
export const SCENES = 5;   // story steps 0..4
export const storyPose = n => P['s' + clamp(Math.round(+n) || 0, 0, SCENES - 1)];
const mixPose = (a, b, k) => { const o = { t: a.t.map((v, i) => lerp(v, b.t[i], k)) }; KEYS.forEach(n => { o[n] = lerp(a[n], b[n], k); }); return o; };
export { mixPose };
/* story progress 0..1 -> a pose gliding through the five scenes (each scene holds in the middle of its fifth) */
export function storyAt(sp) {
  const f = clamp(sp * SCENES - .5, 0, SCENES - 1), i = Math.min(SCENES - 2, Math.floor(f)), k = f - i;
  return mixPose(P['s' + i], P['s' + (i + 1)], ss(clamp((k - .2) / .6)));
}

/* camera from a pose: orbit around t */
export function placeCamera(cam, pose, extra = {}) {
  const yaw = pose.yaw + (extra.yaw || 0), pitch = clamp(pose.pitch + (extra.pitch || 0), -.2, 1.35), dist = pose.dist + (extra.dist || 0);
  const [x, y, z] = pose.t;
  cam.position.set(x + Math.sin(yaw) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, z + Math.cos(yaw) * Math.cos(pitch) * dist);
  if (extra.shake > .01) { const T = extra.T || 0; cam.position.x += Math.sin(T * 61) * extra.shake * 2.2; cam.position.y += Math.sin(T * 47 + 1) * extra.shake * 1.6; }
  cam.lookAt(x, y, z);
}

/* the scene: studio lights, the scanned shell, both screens, stick lights */
export function buildThor(R, geos) {
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R);
  scene.environment = pm.fromScene(new RoomEnvironment(R), .04).texture;
  const cam = new THREE.PerspectiveCamera(28, 1, 5, 4000);
  const key = new THREE.SpotLight(0xfff3e6, 3.6, 0, .5, .9, 0); key.position.set(-260, 520, 260); scene.add(key, key.target);
  const rimL = new THREE.SpotLight(0x8fb0ff, 3.2, 0, .45, 1, 0); rimL.position.set(-420, 60, -360); scene.add(rimL, rimL.target);
  const rimR = new THREE.SpotLight(0xffc06a, 3.6, 0, .45, 1, 0); rimR.position.set(440, 70, -320); scene.add(rimR, rimR.target);
  const fill = new THREE.SpotLight(0xdfe6ff, 1.4, 0, .6, 1, 0); fill.position.set(320, 160, 420); scene.add(fill, fill.target);
  const goalL = new THREE.PointLight(0xff2a3a, 0, 520, 1.6); goalL.position.set(0, 90, 60); scene.add(goalL);
  [key, rimL, rimR, fill].forEach(l => l.target.position.set(0, 30, -10));

  // the Thor: base + lid on the measured hinge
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

  const canvasTex = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t; };
  let curTex = null;
  /* look(): screens + stick lights + goal light for one moment.
     s = { ang, tex:{top,bot}, cel, focus, led: 'team'|'goal'|'win'|'tight', home:{c1,c2}, away:{c1,c2}, T } */
  function look(s) {
    setAngle(s.ang);
    if (curTex !== s.tex) { curTex = s.tex; topS.mat.map = s.tex.top; botS.mat.map = s.tex.bot; topS.mat.needsUpdate = botS.mat.needsUpdate = true; }
    const on = clamp((s.ang - 70) / 45), dim = s.focus ? .4 : 1;
    topS.mat.color.setScalar(on * dim * (s.cel ? 1.15 : .95)); botS.mat.color.setScalar(on * dim * (s.cel ? 1.1 : .95));
    // like Leds.java: away team left, home team right; a goal swaps the scorer's two colors
    let L = hexRGB(s.away.c1), Rr = hexRGB(s.home.c1), pulse = 1;
    if (s.led === 'win') L = Rr = hexRGB('#ffc21a');
    if (s.led === 'tight') pulse = .25 + .75 * (.5 + .5 * Math.cos(s.T * Math.PI * 2 / 2.4));
    if (s.cel || s.led === 'goal') {
      const a = hexRGB(s.home.c1), b = hexRGB(s.home.c2), odd = Math.floor(s.T / .26) % 2;
      L = odd ? b : a; Rr = odd ? a : b;
    }
    const ringOn = clamp((s.ang - 90) / 30) * pulse;
    rings[0].mat.color.setRGB(...L.map(v => v * ringOn)); rings[1].mat.color.setRGB(...Rr.map(v => v * ringOn));
    rings[0].gm.color.setRGB(...L.map(v => v * ringOn * .9)); rings[1].gm.color.setRGB(...Rr.map(v => v * ringOn * .9));
    goalL.intensity = s.cel ? 1800 : 0; goalL.color.setRGB(...hexRGB(s.home.c1));
  }
  return { scene, cam, look, canvasTex, setAngle };
}
