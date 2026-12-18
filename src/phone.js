/* Phones and tablets: no live WebGL while scrolling. The 3D Thor plays as pre-rendered clips of the same
   scene (tools/render_phone.js → m/*.mp4 + m/*.jpg posters) inside the device slots, so it scrolls with
   the page like any image. Low Power Mode blocks autoplay: the posters show until the first tap. */
(() => {
  const html = document.documentElement, TS = window.TS;
  if (!TS || window.__TS_ARTIFACT || !(innerWidth < 960 || matchMedia('(pointer: coarse)').matches)) return;
  if (!document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"')) return;
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  html.classList.add('thor-vid', 'has3d');
  // clips fade into black; on any other page color, blend them so the edges still vanish
  let bg = getComputedStyle(document.body).backgroundColor;
  if (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') bg = getComputedStyle(html).backgroundColor;
  if (bg && !/^rgba?\(0, 0, 0(, 1)?\)$/.test(bg)) html.classList.add('tvid-blend');
  const M = 'm/', vids = [];

  function box(mount) {
    const b = document.createElement('div'); b.className = 'tvid'; b.setAttribute('aria-hidden', 'true');
    if (getComputedStyle(mount).position === 'static') mount.style.position = 'relative';
    mount.appendChild(b); return b;
  }
  function video(b, name, loop) {
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.loop = loop; v.preload = 'none';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('disablepictureinpicture', '');
    v.poster = M + name + '.jpg'; v.dataset.src = M + name + '.mp4';
    b.appendChild(v); vids.push(v); return v;
  }
  const load = v => { if (!v.src && v.dataset.src) { v.src = v.dataset.src; v.preload = 'auto'; } };
  const want = new Set();   // clips that should be playing (autoplay may have refused them)
  const play = v => { if (REDUCE) return; want.add(v); load(v); const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  const stop = v => { want.delete(v); v.pause(); };
  // play only what is on screen; fetch a section's clips a screen ahead
  const watch = (el, on, off, near) => {
    new IntersectionObserver(es => es.forEach(e => (e.isIntersecting ? on : off)()), { threshold: 0 }).observe(el);
    if (near) new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) near(); }), { rootMargin: '80% 0px' }).observe(el);
  };

  /* hero: lid opens once, then the loop (Montréal scores every 9.8 s, like the page's hero cycle) */
  const heroM = document.querySelector('[data-device="hero"]');
  if (heroM) {
    const b = box(heroM), loop = video(b, 'hero', true), intro = REDUCE ? null : video(b, 'hero-in', false);
    let vis = false, introDone = !intro;
    if (intro) {
      loop.classList.add('is-off');
      intro.addEventListener('ended', () => { introDone = true; loop.classList.remove('is-off'); intro.classList.add('is-off'); if (vis) play(loop); });
      intro.addEventListener('error', () => { introDone = true; loop.classList.remove('is-off'); intro.classList.add('is-off'); });
    }
    load(loop);
    watch(heroM, () => { vis = true; if (introDone) play(loop); else { load(loop); play(intro); } }, () => { vis = false; stop(loop); if (intro) stop(intro); });
  }

  /* story: one clip per step, cross-faded when the step changes */
  const storyM = document.querySelector('[data-device="story"]'), stage = document.querySelector('.story__sticky');
  if (storyM && stage) {
    const b = box(storyM), clips = [0, 1, 2, 3, 4].map(i => video(b, 's' + i, true));
    let vis = false, cur = -1;
    const set = () => {
      const i = Math.max(0, Math.min(clips.length - 1, +stage.dataset.scene || 0));
      clips.forEach((v, k) => { v.classList.toggle('is-off', k !== i); if (k !== i && cur !== -1) setTimeout(() => { if (k !== cur) stop(v); }, 500); });
      cur = i;
      if (vis) { try { clips[i].currentTime = 0; } catch (e) { /* not loaded yet */ } play(clips[i]); }
    };
    new MutationObserver(set).observe(stage, { attributes: true, attributeFilter: ['data-scene'] });
    watch(storyM, () => { vis = true; play(clips[cur]); }, () => { vis = false; clips.forEach(stop); }, () => clips.forEach(load));
    set();
  }

  /* goal: one preloaded clip per team, so switching teams and scoring is instant */
  const goalM = document.querySelector('[data-device="goal"]'), gd = TS.dev.goal;
  if (goalM && gd) {
    const b = box(goalM), TEAMS = ['mtl', 'tor', 'bos', 'edm', 'dal', 'sea'];
    const clip = {};
    TEAMS.forEach(k => { clip[k] = video(b, 'goal-' + k, false); clip[k].classList.add('is-off'); });
    const team = () => (TEAMS.includes(gd.st.home) ? gd.st.home : 'mtl');
    const show = () => {
      const k = team();
      TEAMS.forEach(t => { const v = clip[t]; if (t !== k) { stop(v); v.classList.add('is-off'); } });
      const v = clip[k]; v.classList.remove('is-off'); stop(v); try { v.currentTime = 0; } catch (e) { /* not loaded yet */ }
    };
    gd.uis = gd.uis || [];
    gd.uis.push({ reset: show, goal() { show(); const v = clip[team()]; want.add(v); load(v); try { v.currentTime = 0; } catch (e) { /* not loaded yet */ } const p = v.play(); if (p && p.catch) p.catch(() => {}); }, draw() {} });
    watch(goalM, () => {}, () => TEAMS.forEach(t => stop(clip[t])), () => TEAMS.forEach(t => load(clip[t])));
    show();
  }

  /* Low Power Mode: autoplay is refused until the page gets a tap; unlock every clip on the first one */
  const unlock = () => {
    removeEventListener('touchend', unlock, true); removeEventListener('click', unlock, true);
    if (REDUCE) return;
    vids.forEach(v => { if (!v.paused || !v.src) return; const p = v.play(); if (p && p.then) p.then(() => { if (!want.has(v)) v.pause(); }).catch(() => {}); });
  };
  addEventListener('touchend', unlock, true); addEventListener('click', unlock, true);
})();
