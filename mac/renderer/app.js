(function () {
  const F = window.Feeds, T = window.T, OS = window.OS, WIN = window.OS.win;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  const MINE = { label: 'My teams', path: 'mine', kind: 'mine', group: '' };
  const SETTINGS = { label: 'Settings', path: 'settings', kind: 'settings', group: '' };
  const state = {
    lg: F.byPath(store.get('league', 'hockey/nhl')) || F.ALL[0],
    tab: 'scores',
    offset: 0,                 // days from today
    games: [], standings: [],
    favs: new Set(store.get('favs', [])),   // "path|ABBR"
    hidden: new Set(store.get('hidden', [])), // league paths hidden from the sidebar
    alerts: store.get('alerts', true),
    horn: store.get('horn', 'team'),          // team | classic | off
    overlay: store.get('overlay', true),
    alertStyle: store.get('alertStyle', store.get('overlay', true) ? 'full' : 'horn'),
    quiet: false,
    notif: store.get('notif', true),
    liveCount: {},
    prev: {},                  // game id -> last seen "away-home" score (goal alerts)
    game: null, detail: null,  // the open game page
    update: null,
    loading: false, error: '',
  };
  if (store.get('league', '') === 'mine') state.lg = MINE;
  const visible = () => F.ALL.filter((l) => !state.hidden.has(l.path));

  // ------------------------------------------------------------ dates
  const dayDate = () => { const d = new Date(); d.setDate(d.getDate() + state.offset); return d; };
  const dateKey = () => (state.offset === 0 ? null : F.ymd(dayDate()));
  function dateText() {
    if (state.offset === 0) return T('Today');
    if (state.offset === -1) return T('Yesterday');
    if (state.offset === 1) return T('Tomorrow');
    return dayDate().toLocaleDateString(T.lang(), { weekday: 'short', month: 'short', day: 'numeric' });
  }

  // ------------------------------------------------------------ favorites + alerts
  const favKey = (lg, abbr) => lg.path + '|' + abbr;
  const isFav = (lg, abbr) => state.favs.has(favKey(lg, abbr));
  function toggleFav(lg, abbr) {
    const k = favKey(lg, abbr);
    if (!state.favs.delete(k)) state.favs.add(k);
    store.set('favs', [...state.favs]);
    if (window.api.favsChanged) window.api.favsChanged();
    sendUsage();
  }
  function synthHorn() {   // a short brass-style horn, made in the browser
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime, out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, now); out.gain.exponentialRampToValueAtTime(0.35, now + 0.04); out.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      out.connect(ctx.destination);
      [233, 233 * 1.5, 466].forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * (i === 1 ? 1.002 : 1);
        const g = ctx.createGain(); g.gain.value = i === 2 ? 0.25 : 0.5; o.connect(g); g.connect(out); o.start(now); o.stop(now + 1.7);
      });
    } catch (e) { /* no audio */ }
  }
  // NHL team horns: horns/<espn abbreviation>.mp3 (Utah is "uta"); everyone else gets the classic horn
  const HORNS = 'ana bos buf car cbj cgy chi col dal det edm fla la min mtl nj nsh nyi nyr ott phi pit sea sj stl tb tor uta van vgk wpg wsh'.split(' ');
  let playing = null;
  // anonymous count (see main.js): at launch, and again when a team is starred so it counts the same day
  function sendUsage() {
    if (window.api.usage) window.api.usage({ favs: [...state.favs], hiddenSports: F.GROUPS.filter((g) => g.leagues.every((l) => state.hidden.has(l.path))).map((g) => g.name) });
  }
  function horn(lg, abbr) {
    if (state.horn === 'off') return;
    const k = String(abbr || '').toLowerCase().replace(/^utah$/, 'uta');
    if (state.horn === 'team' && lg && lg.path === 'hockey/nhl' && HORNS.includes(k)) {
      try { if (playing) playing.pause(); playing = new Audio('horns/' + k + '.mp3'); playing.volume = 0.8; playing.play().catch(synthHorn); return; } catch (e) { /* fall through */ }
    }
    synthHorn();
  }
  function notify(title, body) {
    const t = $('#toast'); t.innerHTML = esc(title) + '<small>' + esc(body) + '</small>'; t.classList.remove('hidden');
    clearTimeout(notify.t); notify.t = setTimeout(() => t.classList.add('hidden'), 6000);
    if (!state.notif) return;
    try {
      if ('Notification' in window) {
        if (Notification.permission === 'default') Notification.requestPermission();
        if (Notification.permission === 'granted') new Notification(title, { body });
      }
    } catch (e) { /* ignore */ }
  }
  // the full-screen goal animation: team colors, big logo, scorer
  function goalOverlay(lg, g, s) {
    if (!state.overlay) return;
    const o = $('#goal'), goalSport = /^(hockey|soccer)\//.test(lg.path);
    const last = (g.goals || []).filter((x) => x.home === (s === g.home)).pop();
    o.style.setProperty('--c', s.color || '#4DA3FF');
    o.innerHTML = '<div class="burst"></div><div class="gin">' + (s.logo ? '<img src="' + esc(s.logo) + '" alt="" referrerpolicy="no-referrer">' : '') +
      '<div class="gword">' + T(goalSport ? 'GOAL!' : 'SCORE!') + '</div><div class="gteam">' + esc(s.name) + (last ? ' · ' + esc(last.who) : '') + '</div>' +
      '<div class="gscore">' + esc(g.away.abbr) + ' ' + esc(g.away.score) + ' – ' + esc(g.home.score) + ' ' + esc(g.home.abbr) + '</div></div>';
    o.classList.remove('hidden', 'go'); void o.offsetWidth; o.classList.add('go');
    clearTimeout(goalOverlay.t); goalOverlay.t = setTimeout(() => o.classList.add('hidden'), 6500);
  }
  $('#goal').addEventListener('click', () => $('#goal').classList.add('hidden'));
  // full = animation + horn, horn = horn only, quiet = menu bar flash only (no sound). Quiet mode in the menu bar forces quiet.
  // The big animation only shows when ThorSport is the window you are using: never over a call, a screen share or another app.
  function celebrate(lg, g, s) {
    const score = g.away.abbr + ' ' + g.away.score + '–' + g.home.score + ' ' + g.home.abbr;
    const style = state.quiet ? 'quiet' : state.alertStyle;
    if (window.api.goalFlash) window.api.goalFlash(s.abbr + ' ' + T('GOAL!'));   // short: the menu bar has little room
    if (style === 'quiet') return;
    horn(lg, s.abbr);
    if (style === 'full' && document.hasFocus()) goalOverlay(lg, g, s);
    notify(T('{n} scored!', s.name), score);
  }
  function checkGoals(lg, games) {
    for (const g of games) {
      if (g.state !== 'in' || g.sport) continue;
      const key = g.id, now = g.away.score + '-' + g.home.score, was = state.prev[key];
      state.prev[key] = now;
      if (was === undefined || was === now) continue;
      const [wa, wh] = was.split('-').map(Number), [na, nh] = [Number(g.away.score), Number(g.home.score)];
      const scorer = na > wa ? g.away : nh > wh ? g.home : null;
      if (scorer && isFav(lg, scorer.abbr) && state.alerts) celebrate(lg, g, scorer);
    }
  }

  // ------------------------------------------------------------ loading
  let seq = 0;
  async function load(quiet) {
    if (state.lg.kind === 'settings') { render(); return; }
    const mine = ++seq;
    if (!quiet) { state.loading = true; state.error = ''; render(); }
    try {
      if (state.lg.kind === 'mine') {
        const paths = [...new Set([...state.favs].map((k) => k.split('|')[0]))];
        const results = await Promise.all(paths.map(async (p) => {
          const lg = F.byPath(p); if (!lg) return [];
          try {
            const gs = await F.scores(lg, dateKey());
            const mineSet = new Set([...state.favs].filter((k) => k.startsWith(p + '|')).map((k) => k.split('|')[1]));
            const list = gs.filter((g) => mineSet.has(g.away.abbr) || mineSet.has(g.home.abbr));
            list.forEach((g) => { g.lg = lg; });
            checkGoals(lg, list);
            return list;
          } catch (e) { return []; }
        }));
        if (mine !== seq) return;
        state.games = results.flat(); state.standings = [];
      } else if (state.tab === 'standings') {
        const st = await F.standings(state.lg);
        if (mine !== seq) return;
        state.standings = st;
      } else {
        const gs = await F.scores(state.lg, dateKey());
        if (mine !== seq) return;
        gs.forEach((g) => { g.lg = state.lg; });
        checkGoals(state.lg, gs);
        state.games = gs;
      }
      state.error = '';
    } catch (e) {
      if (mine !== seq) return;
      state.error = T('Could not load this league. Check your connection.') + ' (' + (e.message || e) + ')';
    }
    state.loading = false;
    if (quiet) state.quietRender = true;
    if (state.game) {   // keep the open game page fresh
      const g = state.games.find((x) => x.id === state.game.id);
      if (g) { state.game = g; loadDetail(true); }
    }
    render();
  }
  async function refreshBadges() {
    const leagues = visible().filter((l) => l.kind === 'espn' || l.kind === 'ht');
    for (let i = 0; i < leagues.length; i += 4) {   // 4 at a time: no burst of 30 requests that makes the app stutter
      await Promise.all(leagues.slice(i, i + 4).map(async (lg) => {
        try { state.liveCount[lg.path] = (await F.scores(lg, null)).filter((g) => g.state === 'in').length; } catch (e) { /* skip */ }
      }));
    }
    renderNav();
  }

  // ------------------------------------------------------------ render: sidebar
  function renderNav() {
    const nav = $('#nav');
    let html = '<div class="grp"><button class="item' + (state.lg.kind === 'mine' ? ' on' : '') + '" data-p="mine"><span>★ ' + T('My teams') + '</span></button></div>';
    for (const g of F.GROUPS) {
      const ls = g.leagues.filter((l) => !state.hidden.has(l.path));
      if (!ls.length) continue;
      html += '<div class="grp"><h4>' + g.icon + ' ' + esc(g.name) + '</h4>';
      for (const l of ls) {
        const n = state.liveCount[l.path];
        html += '<button class="item' + (state.lg.path === l.path ? ' on' : '') + '" data-p="' + l.path + '"><span class="ll">' + (F.leagueLogo(l) ? '<img src="' + esc(F.leagueLogo(l)) + '" alt="" referrerpolicy="no-referrer">' : '<i></i>') + esc(l.label) + '</span>' + (n ? '<span class="n">' + n + '</span>' : '') + '</button>';
      }
      html += '</div>';
    }
    nav.innerHTML = html;
    nav.querySelectorAll('.item').forEach((b) => b.addEventListener('click', () => pick(b.dataset.p)));
    const btn = $('#soundBtn'); btn.textContent = state.alerts ? '🔔 ' + T('Alerts on') : '🔕 ' + T('Alerts off'); btn.classList.toggle('off', !state.alerts);
    const sb = $('#setBtn'); sb.textContent = '⚙︎ ' + T('Settings'); sb.classList.toggle('on', state.lg.kind === 'settings');
    $('.hint').textContent = T('← → day · T today · R refresh · ↑ ↓ league');
  }

  function logoHtml(s, cls) {
    return s.logo ? '<img ' + (cls ? 'class="' + cls + '" ' : '') + 'src="' + esc(s.logo) + '" alt="" data-ph="' + esc(s.abbr).slice(0, 3) + '" referrerpolicy="no-referrer">'
      : '<div class="ph">' + esc(s.abbr).slice(0, 3) + '</div>';
  }
  const fmtTime = (ms) => new Date(ms).toLocaleTimeString(T.lang(), { hour: 'numeric', minute: '2-digit' });
  // upcoming games: the time, and the day too when it is not today ("Sat, Nov 30 · 7:00 PM")
  const fmtWhen = (ms) => {
    const d = new Date(ms), now = new Date(), tm = new Date(); tm.setDate(now.getDate() + 1);
    const same = (a, b) => a.toDateString() === b.toDateString();
    const day = same(d, now) ? '' : same(d, tm) ? T('Tomorrow') : d.toLocaleDateString(T.lang(), { weekday: 'short', month: 'short', day: 'numeric' });
    return (day ? day + ' · ' : '') + fmtTime(ms);
  };
  const statusText = (g) => g.state === 'pre' ? fmtWhen(g.startMs) : g.detail;
  const oddsBar = (g) => '<div class="oddsbar"><i style="width:' + g.odds[0] + '%;background:' + (g.away.color || '#4DA3FF') + '"></i><i style="width:' + g.odds[1] + '%;background:' + (g.home.color || '#FF4D5E') + '"></i></div>';
  const dotaText = (d) => T('Kills') + ' ' + d.ak + '–' + d.hk + ' · ' + esc(d.leader) + ' +' + (Math.abs(d.lead) / 1000).toFixed(1) + 'k ' + T('gold') + ' · ' + d.mins + ' ' + T('min');

  function cardHtml(g, i) {
    const lg = g.lg || state.lg;
    const row = (s, cls) => '<div class="row ' + cls + '">' + logoHtml(s) + '<div class="nm"><b>' + esc(s.name) + '</b><small>' + esc(s.record) + '</small></div>' +
      '<button class="star' + (isFav(lg, s.abbr) ? ' on' : '') + '" data-fav="' + esc(lg.path + '|' + s.abbr) + '" title="' + T('Follow') + ' ' + esc(s.name) + '">★</button><div class="sc' + (String(s.score).length > 6 ? ' long' : '') + '">' + esc(s.score) + '</div></div>';
    const cls = (a, b) => (g.state === 'post' ? (a.winner ? 'win' : b.winner ? 'lose' : '') : '');
    return '<article class="card ' + (g.state === 'in' ? 'live' : '') + '" data-i="' + i + '" style="--a:' + (g.away.color || 'transparent') + ';--h:' + (g.home.color || 'transparent') + ';animation-delay:' + Math.min(i, 12) * 25 + 'ms">' +
      '<div class="glow"></div><div class="status"><span class="' + (g.state === 'in' ? 'l' : '') + '">' + (g.state === 'in' ? '● ' : '') + esc(statusText(g)) + '</span><span>' + (g.state === 'pre' && g.detail ? esc(g.detail) : esc(g.tv || '')) + '</span></div>' +
      row(g.away, cls(g.away, g.home)) + row(g.home, cls(g.home, g.away)) + (g.odds ? oddsBar(g) : '') +
      (g.dota ? '<div class="note live">' + dotaText(g.dota) + '</div>' : '') +
      (g.note ? '<div class="note">' + esc(g.note) + '</div>' : '') + (g.lg && state.lg.kind === 'mine' ? '<div class="note">' + esc(g.lg.label) + '</div>' : '') + '</article>';
  }

  function scoresHtml() {
    if (state.lg.kind === 'golf') return golfHtml();
    if (state.lg.kind === 'f1') return f1Html();
    if (!state.games.length) {
      const mine = state.lg.kind === 'mine';
      return '<div class="empty"><div><b>' + (mine ? (state.favs.size ? T('None of your teams play {n}', dateText().toLowerCase()) : T('No teams yet')) : T('No games {n}', dateText().toLowerCase())) + '</b>' +
        (mine ? T('Click the ★ next to a team to follow it.') : T('Use ‹ › to look at another day.')) + '</div></div>';
    }
    const live = [], soon = [], done = [];
    state.games.forEach((g, i) => { g._i = i; (g.state === 'in' ? live : g.state === 'pre' ? soon : done).push(g); });
    soon.sort((a, b) => a.startMs - b.startMs);
    const sec = (t, list) => list.length ? '<div class="section">' + T(t) + '</div><div class="grid">' + list.map((g) => cardHtml(g, g._i)).join('') + '</div>' : '';
    return sec('Live now', live) + sec('Upcoming', soon) + sec('Final', done);
  }

  function f1Html() {
    const g = state.games[0];
    if (!g) return '<div class="empty"><div><b>No race weekend</b>Nothing is scheduled right now.</div></div>';
    const when = (ms) => new Date(ms).toLocaleString(T.lang(), { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    let h = '<div class="hero f1"><div><div class="k">FORMULA 1' + (g.round ? ' · ROUND ' + esc(g.round) : '') + '</div><h2>' + esc(g.event || 'Race weekend') + '</h2><div style="color:var(--muted)">' + esc(g.venue || '') + '</div></div></div>';
    if (g.sessions.length) {
      h += '<div class="section">' + T('This weekend') + '</div><div class="grid">' + g.sessions.map((s) =>
        '<article class="card ' + (s.state === 'in' ? 'live' : '') + '"><div class="status"><span class="' + (s.state === 'in' ? 'l' : '') + '">' + (s.state === 'in' ? '● LIVE' : s.state === 'post' ? 'DONE' : 'UPCOMING') + '</span><span>' + esc(when(s.ms)) + '</span></div><div class="row"><div class="nm"><b style="font-size:19px">' + esc(s.name) + '</b></div></div></article>').join('') + '</div>';
    }
    if (g.last) {
      h += '<div class="section">' + T('Last race') + ' · ' + esc(g.last.name) + '</div><div class="stand"><table><thead><tr><th>#</th><th>DRIVER</th><th>TEAM</th><th>TIME / STATUS</th><th>PTS</th></tr></thead><tbody>' +
        g.last.results.map((r) => '<tr><td>' + esc(r.pos) + '</td><td class="team"><i style="width:4px;height:20px;border-radius:2px;background:' + r.color + '"></i>' + esc(r.name) + '</td><td>' + esc(r.team) + '</td><td>' + esc(r.time) + '</td><td class="pts">' + esc(r.pts) + '</td></tr>').join('') + '</tbody></table></div>';
    }
    return h;
  }

  function parClass(s) { return F.parN(s) < 0 ? 'under' : ''; }
  function golfHtml() {
    const g = state.games[0];
    if (!g) return '<div class="empty"><div><b>No tournament this week</b>' + T('Use ‹ › to look at another day.') + '</div></div>';
    const lead = g.board[0];
    let h = '<div class="hero"><div><div class="k">PGA TOUR · ' + (g.state === 'in' ? '● ' : '') + esc(g.detail) + '</div><h2>' + esc(g.event) + '</h2><div style="color:var(--muted)">' + esc(g.note) + '</div></div>' +
      (lead ? '<div class="lead"><small>' + (g.state === 'post' ? 'WINNER' : 'LEADER') + '</small><b>' + esc(lead.name) + '</b><span class="' + parClass(lead.total) + '">' + esc(lead.total) + '</span></div>' : '') + '</div>';
    if (!g.board.length) return h + '<div class="empty" style="height:30vh"><div>The leaderboard opens when the first round starts.</div></div>';
    h += '<div class="stand"><table class="lb"><thead><tr><th>POS</th><th>PLAYER</th><th>TODAY</th><th>THRU</th><th>R1</th><th>R2</th><th>R3</th><th>R4</th><th>TOTAL</th></tr></thead><tbody>';
    g.board.slice(0, 80).forEach((r, i) => {
      h += '<tr class="' + (i === 0 ? 'first' : '') + '"><td class="pos">' + esc(r.pos) + '</td><td class="team">' + (r.flag ? '<img src="' + esc(r.flag) + '" alt="" referrerpolicy="no-referrer">' : '') + esc(r.name) + '</td>' +
        '<td class="' + parClass(r.today) + '">' + esc(r.today) + '</td><td class="thru' + (r.thru === 'F' ? ' f' : '') + '">' + esc(r.thru) + '</td>' +
        r.rounds.map((x) => '<td class="rd">' + esc(x) + '</td>').join('') + '<td class="tot ' + parClass(r.total) + '">' + esc(r.total) + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }

  function standingsHtml() {
    if (!state.standings.length) return '<div class="empty"><div><b>' + T('No standings') + '</b>' + T('This league has no table right now.') + '</div></div>';
    const lg = state.lg;
    return state.standings.map((g) => {
      const cols = g.cols || lg.cols || ['GP', 'W', 'L', 'OTL', 'PTS', 'PCT'];
      let h = '<div class="stand">' + (g.title ? '<h3>' + esc(g.title) + '</h3>' : '') + '<table><thead><tr><th>#</th><th>TEAM</th>' + cols.map((c) => '<th>' + c + '</th>').join('') + '<th></th></tr></thead><tbody>';
      g.rows.forEach((r, i) => {
        const cut = lg.line && i === lg.line;
        h += '<tr class="' + (cut ? 'cut ' : '') + (isFav(lg, r.abbr) ? 'mine' : '') + '"><td>' + (i + 1) + '</td><td class="team">' + (r.logo ? '<img src="' + esc(r.logo) + '" alt="" referrerpolicy="no-referrer">' : '') + esc(r.name) + '</td>' +
          r.cells.map((c, k) => '<td class="' + (k === r.cells.length - 1 || cols[k] === 'PTS' ? 'pts' : '') + '">' + esc(c) + '</td>').join('') +
          '<td>' + (r.abbr ? '<button class="star' + (isFav(lg, r.abbr) ? ' on' : '') + '" data-fav="' + esc(lg.path + '|' + r.abbr) + '">★</button>' : '') + '</td></tr>';
      });
      return h + '</tbody></table></div>';
    }).join('');
  }

  // ------------------------------------------------------------ the game page
  function openGame(g) {
    if (!g) return;
    state.game = g; state.detail = { loading: true };
    render(); $('#view').scrollTop = 0;
    loadDetail(false);
  }
  async function loadDetail(quiet) {
    const g = state.game, lg = g.lg || state.lg;
    const [sum, shots, hist] = await Promise.all([
      F.summary(lg, g).catch(() => null),
      lg.path === 'hockey/nhl' ? F.shotMap(g).catch(() => null) : null,
      F.polyHistory(g).catch(() => null),
    ]);
    if (state.game !== g && (!state.game || state.game.id !== g.id)) return;
    state.detail = { sum, shots, hist };
    if (!quiet || state.game) render();
  }
  function graphHtml(pts, g, label, pre, timed) {
    const W = 600, H = 150, n = pts.length;
    // for the hover readout: when each point is (Polymarket: one a minute from the start, or every 30 min over the last day)
    const step = pre ? 1800000 : 60000, t0 = timed ? (pre ? Date.now() - (n - 1) * step : g.startMs) : 0;
    const xy = pts.map((p, i) => [(i / (n - 1)) * W, H - (p / 100) * H]);
    const line = xy.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const last = pts[n - 1];
    return '<div class="panel"><h3>' + T('Win chance') + ' <small>' + esc(label) + '</small></h3>' +
      '<div class="wpk"><span style="color:' + (g.away.color || '#4DA3FF') + '">' + esc(g.away.abbr) + ' ' + Math.round(last) + '%</span><span style="color:' + (g.home.color || '#FF4D5E') + '">' + Math.round(100 - last) + '% ' + esc(g.home.abbr) + '</span></div>' +
      '<div class="wpwrap" data-pts="' + esc(JSON.stringify(pts.map((p) => Math.round(p * 10) / 10))) + '" data-t0="' + t0 + '" data-step="' + step + '" data-a="' + esc(g.away.abbr) + '" data-h="' + esc(g.home.abbr) + '" data-ac="' + esc(g.away.color || '#4DA3FF') + '">' +
      '<svg class="wp" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><line x1="0" x2="' + W + '" y1="' + H / 2 + '" y2="' + H / 2 + '" class="mid"/>' +
      '<polygon points="0,' + H + ' ' + line + ' ' + W + ',' + H + '" fill="' + (g.away.color || '#4DA3FF') + '" opacity=".18"/>' +
      '<polyline points="' + line + '" fill="none" stroke="' + (g.away.color || '#4DA3FF') + '" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg><i class="wpcur hidden"></i><i class="wpdot hidden"></i><div class="wptip hidden"></div></div>' +
      '<div class="wpx"><span>' + (pre ? T('Last 24 h') : T('Start of game')) + '</span><span>' + T('Now') + '</span></div></div>';
  }
  // hover the win-chance graph: a line at the cursor, a dot on the curve, both teams' chances and the time
  function bindGraph(w) {
    const pts = JSON.parse(w.dataset.pts), n = pts.length, t0 = +w.dataset.t0, step = +w.dataset.step;
    const cur = w.querySelector('.wpcur'), dot = w.querySelector('.wpdot'), tip = w.querySelector('.wptip');
    const show = (on) => [cur, dot, tip].forEach((el) => el.classList.toggle('hidden', !on));
    w.addEventListener('mouseleave', () => show(false));
    w.addEventListener('mousemove', (e) => {
      const r = w.getBoundingClientRect(), fx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const i = Math.round(fx * (n - 1)), p = pts[i], x = (i / (n - 1)) * r.width, y = r.height - (p / 100) * r.height;
      cur.style.left = x + 'px'; dot.style.left = x + 'px'; dot.style.top = y + 'px'; dot.style.background = w.dataset.ac;
      const when = t0 ? new Date(t0 + i * step).toLocaleTimeString(T.lang(), { hour: 'numeric', minute: '2-digit' }) + (step === 60000 ? ' · ' + i + ' ' + T('min') : '') : '';
      tip.innerHTML = '<b>' + esc(w.dataset.a) + ' ' + Math.round(p) + '%</b><b>' + esc(w.dataset.h) + ' ' + Math.round(100 - p) + '%</b>' + (when ? '<small>' + esc(when) + '</small>' : '');
      tip.style.left = Math.min(r.width - 120, Math.max(0, x - 60)) + 'px';
      show(true);
    });
  }
  function rinkHtml(shots, g) {
    const X = (x) => (x + 100) * 3, Y = (y) => (42.5 - y) * 3;   // 600 x 255
    const ac = g.away.color || '#4DA3FF', hc = g.home.color || '#FF4D5E';
    let s = '<div class="panel"><h3>' + T('Shot map') + ' <small><b style="color:' + ac + '">●</b> ' + esc(g.away.abbr) + ' &nbsp; <b style="color:' + hc + '">●</b> ' + esc(g.home.abbr) + ' &nbsp; ★ ' + T('Goal') + ' &nbsp; ○ ' + T('Missed') + '</small></h3>' +
      '<svg class="rink" viewBox="0 0 600 255"><rect x="1" y="1" width="598" height="253" rx="84" class="ice"/>' +
      '<line x1="300" x2="300" y1="1" y2="254" class="red"/><line x1="225" x2="225" y1="1" y2="254" class="blue"/><line x1="375" x2="375" y1="1" y2="254" class="blue"/>' +
      '<line x1="33" x2="33" y1="12" y2="243" class="red thin"/><line x1="567" x2="567" y1="12" y2="243" class="red thin"/><circle cx="300" cy="127.5" r="45" class="red thin" fill="none"/>' +
      '<path d="M33 118 a10 10 0 0 0 0 19" class="crease"/><path d="M567 118 a10 10 0 0 1 0 19" class="crease"/>';
    for (const p of shots) {
      const c = p.home ? hc : ac, cx = X(p.x).toFixed(1), cy = Y(p.y).toFixed(1), tip = esc(p.time + ' · ' + (p.who || '') + ' · ' + T(p.goal ? 'Goal' : p.missed ? 'Missed' : 'Shot'));
      s += p.goal ? '<g class="gl"><title>' + tip + '</title><path transform="translate(' + cx + ' ' + cy + ')" d="M0-11 3.2-3.5 11-3.4 4.8 1.6 7 9.5 0 5 -7 9.5 -4.8 1.6 -11-3.4 -3.2-3.5Z" fill="' + c + '" stroke="#fff" stroke-width="1.5"/></g>'
        : '<circle cx="' + cx + '" cy="' + cy + '" r="5" ' + (p.missed ? 'fill="none" stroke="' + c + '" stroke-width="1.6" opacity=".7"' : 'fill="' + c + '" opacity=".85"') + '><title>' + tip + '</title></circle>';
    }
    return s + '</svg></div>';
  }
  function gameHtml() {
    const g = state.game, lg = g.lg || state.lg, d = state.detail || {}, sum = d.sum;
    const side = (s) => '<div class="team-col">' + logoHtml(s) + '<b>' + esc(s.name) + '</b><small>' + esc(s.record) + '</small>' +
      '<button class="follow' + (isFav(lg, s.abbr) ? ' on' : '') + '" data-fav="' + esc(lg.path + '|' + s.abbr) + '">★ ' + T(isFav(lg, s.abbr) ? 'Following' : 'Follow') + '</button></div>';
    let h = '<button class="back">‹ ' + T('Back') + '</button>' +
      '<div class="ghero" style="--a:' + (g.away.color || 'transparent') + ';--h:' + (g.home.color || 'transparent') + '"><div class="glow"></div>' +
      side(g.away) + '<div class="mid"><div class="det ' + (g.state === 'in' ? 'l' : '') + '">' + (g.state === 'in' ? '● ' : '') + esc(statusText(g)) + '</div>' +
      '<div class="sc">' + (g.state === 'pre' ? 'vs' : esc(g.away.score) + '<span>–</span>' + esc(g.home.score)) + '</div>' +
      '<div class="info">' + [g.note, g.tv, g.situation].filter(Boolean).map(esc).join(' · ') + '</div></div>' + side(g.home) + '</div>';
    if (sum && sum.lines && sum.lines.home.length) {
      const n = sum.lines.home.length;
      h += '<div class="panel"><table class="ls"><thead><tr><th></th>' + Array.from({ length: n }, (_, i) => '<th>' + (i + 1) + '</th>').join('') + '<th>T</th></tr></thead><tbody>' +
        [[g.away, sum.lines.away], [g.home, sum.lines.home]].map(([s, l]) => '<tr><td class="tm">' + esc(s.abbr) + '</td>' + Array.from({ length: n }, (_, i) => '<td>' + esc(l[i] == null ? '' : l[i]) + '</td>').join('') + '<td class="t">' + esc(s.score) + '</td></tr>').join('') + '</tbody></table></div>';
    }
    if (g.dota) h += '<div class="panel dota"><b>Dota 2 · LIVE</b> ' + dotaText(g.dota) + '</div>';
    const cols = [];
    if (d.hist) cols.push(graphHtml(d.hist, g, 'Polymarket', g.state === 'pre', true));
    else if (sum && sum.wp.length > 2) cols.push(graphHtml(sum.wp, g, T('ESPN model'), false, false));
    else if (g.odds) cols.push('<div class="panel"><h3>' + T('Win chance') + ' <small>' + esc(g.oddsSource || T('bookmakers')) + '</small></h3><div class="wpk"><span>' + esc(g.away.abbr) + ' ' + g.odds[0] + '%</span><span>' + g.odds[1] + '% ' + esc(g.home.abbr) + '</span></div>' + oddsBar(g) + '</div>');
    if (d.shots && d.shots.length) cols.push(rinkHtml(d.shots, g));
    const plays = (sum && sum.plays.length) ? sum.plays : (g.goals || []).map((o) => ({ time: o.time, text: o.who + (o.extra ? ' (' + o.extra + ')' : ''), home: o.home, score: '' }));
    if (plays.length) cols.push('<div class="panel"><h3>' + T('Scoring') + '</h3><div class="plays">' + plays.map((p) => '<div class="play ' + (p.home ? 'h' : 'a') + '" style="--c:' + ((p.home ? g.home.color : g.away.color) || '#888') + '"><span class="t">' + esc(p.time) + '</span><span class="tx">' + esc(p.text) + '</span><span class="s">' + esc(p.score) + '</span></div>').join('') + '</div></div>');
    if (sum && sum.stats.length) cols.push('<div class="panel"><h3>' + T('Team stats') + '</h3>' + sum.stats.map(([lab, a, hv]) => {
      const av = parseFloat(a), hn = parseFloat(hv), tot = av + hn, pa = tot > 0 && !isNaN(tot) ? (av / tot) * 100 : 50;
      return '<div class="stat"><span>' + esc(a) + '</span><small>' + esc(lab) + '</small><span>' + esc(hv) + '</span><div class="sb"><i style="width:' + pa + '%;background:' + (g.away.color || '#4DA3FF') + '"></i><i style="width:' + (100 - pa) + '%;background:' + (g.home.color || '#FF4D5E') + '"></i></div></div>';
    }).join('') + '</div>');
    if (sum && sum.leaders.length) cols.push('<div class="panel"><h3>' + T('Top players') + '</h3><div class="leaders">' + sum.leaders.map((l) =>
      '<div class="ldr" style="--c:' + ((l.home ? g.home.color : g.away.color) || '#888') + '">' + (l.img ? '<img src="' + esc(l.img) + '" alt="" referrerpolicy="no-referrer">' : '<div class="ph">' + esc(l.team) + '</div>') +
      '<div><small>' + esc(l.cat) + ' · ' + esc(l.team) + '</small><b>' + esc(l.name) + '</b><span>' + esc(l.val) + '</span></div></div>').join('') + '</div></div>');
    if (d.loading) h += '<div class="empty" style="height:20vh"><div>' + T('Loading…') + '</div></div>';
    else if (!cols.length) h += '<div class="empty" style="height:20vh"><div>' + T('No details for this game yet.') + '</div></div>';
    return h + '<div class="gcols">' + cols.join('') + '</div>';
  }

  // ------------------------------------------------------------ settings
  const opt = (name, val, label, cur) => '<label class="opt"><input type="radio" name="' + name + '" value="' + val + '"' + (cur === val ? ' checked' : '') + '><span>' + label + '</span></label>';
  const sw = (key, label, on) => '<label class="sw"><span>' + label + '</span><input type="checkbox" data-k="' + key + '"' + (on ? ' checked' : '') + '><i></i></label>';
  function settingsHtml() {
    let h = '<div class="settings">';
    h += '<section><h3>' + T('Language') + '</h3><div class="opts">' + opt('lang', 'en', 'English', T.lang()) + opt('lang', 'fr', 'Français', T.lang()) + '</div></section>';
    h += '<section><h3>' + T('Goal alerts') + '</h3>' + sw('alerts', T('Goal alerts for the teams you follow (★)'), state.alerts) + sw('notif', T(OS('Mac notifications')), state.notif) +
      '<p class="muted" style="margin:10px 0 0">' + T('When your team scores') + '</p><div class="opts">' + opt('alertStyle', 'full', T('Animation + horn'), state.alertStyle) + opt('alertStyle', 'horn', T('Horn only'), state.alertStyle) + opt('alertStyle', 'quiet', T(OS('Menu bar flash only')), state.alertStyle) + '</div>' +
      '<p class="muted" style="font-size:12px;margin:-4px 0 10px">' + T(OS('The animation only shows while ThorSport is the window you are using, never over a call or another app. Quiet mode in the menu bar silences everything.')) + '</p>' +
      '<p class="muted" style="margin:0">' + T('Horn') + '</p>' +
      '<div class="opts">' + opt('horn', 'team', T('Team horn (NHL)'), state.horn) + opt('horn', 'classic', T('Classic horn'), state.horn) + opt('horn', 'off', T('No sound'), state.horn) + '</div>' +
      '<button class="btn" id="tryGoal">🚨 ' + T('Try it') + '</button></section>';
    if (window.api.setPref) {
      const p = state.prefs || {};
      h += '<section><h3>' + T(OS('Widget & menu bar')) + '</h3>' + sw('p:widget', T('Desktop widget with your teams'), p.widget) + sw('p:widgetTop', T('Keep the widget above other windows'), p.widgetTop) +
        sw('p:menubar', T(OS('Score in the menu bar')), p.menubar) + '<p class="muted" style="margin-top:8px">' + T(OS('The widget and the menu bar show the teams you follow (★).')) + '</p></section>';
    }
    h += '<section><h3>' + T('Leagues') + '</h3><p class="muted">' + T('Click a league to show or hide it in the sidebar.') + '</p>';
    for (const g of F.GROUPS) {
      const on = g.leagues.filter((l) => !state.hidden.has(l.path)).length;
      h += '<div class="lsport"><div class="lhead"><span class="lic">' + g.icon + '</span><div><b>' + esc(g.name) + '</b><small>' + on + ' / ' + g.leagues.length + '</small></div>' +
        '<label class="sw mini"><input type="checkbox" data-grp="' + esc(g.name) + '"' + (on ? ' checked' : '') + '><i></i></label></div>' +
        '<div class="ltiles' + (on ? '' : ' off') + '">' + g.leagues.map((l) => '<button class="ltile' + (state.hidden.has(l.path) ? '' : ' on') + '" data-lg="' + l.path + '">' +
          (F.leagueLogo(l) ? '<img src="' + esc(F.leagueLogo(l)) + '" alt="" referrerpolicy="no-referrer">' : '<span class="lph">' + g.icon + '</span>') + '<span>' + esc(l.label) + '</span></button>').join('') + '</div></div>';
    }
    h += '</section>';
    const u = state.update;
    if (!window.api.store) h += '<section><h3>' + T('Updates') + '</h3><p class="muted" id="updMsg">' + (u === 'checking' ? T('Checking…') : u && u.url ? T('A new version of ThorSport is out.') : u && u.error ? T('Could not check (offline?).') : u ? T('You have the latest version.') : '') + '</p>' +
      (u && u.url ? '<button class="btn primary" id="getUpd">' + T('Update now') + '</button> ' : '') + '<button class="btn" id="chkUpd">' + T('Check now') + '</button></section>';
    h += '<section><h3>' + T('About') + '</h3><p class="muted">ThorSport for ' + (window.api.store ? 'Windows (Microsoft Store) ' : WIN ? 'Windows ' : 'Mac ') + esc(state.version || '') + '</p><button class="btn" id="rewelcome">' + T('Run the welcome setup again') + '</button></section>';
    return h + '</div>';
  }
  function bindSettings(v) {
    v.querySelectorAll('input[name=lang]').forEach((i) => i.addEventListener('change', () => { store.set('lang', i.value); render(); }));
    v.querySelectorAll('input[name=alertStyle]').forEach((i) => i.addEventListener('change', () => { state.alertStyle = i.value; store.set('alertStyle', i.value); }));
    v.querySelectorAll('input[name=horn]').forEach((i) => i.addEventListener('change', () => { state.horn = i.value; store.set('horn', i.value); horn(F.byPath('hockey/nhl'), 'mtl'); }));
    v.querySelectorAll('input[data-k]').forEach((i) => i.addEventListener('change', async () => {
      const k = i.dataset.k;
      if (k.startsWith('p:')) { state.prefs = await window.api.setPref(k.slice(2), i.checked); return; }
      state[k] = i.checked; store.set(k, i.checked); renderNav();
    }));
    v.querySelectorAll('button[data-lg]').forEach((b) => b.addEventListener('click', () => { const p = b.dataset.lg; if (!state.hidden.delete(p)) state.hidden.add(p); saveHidden(); }));
    v.querySelectorAll('input[data-grp]').forEach((i) => i.addEventListener('change', () => {
      const g = F.GROUPS.find((x) => x.name === i.dataset.grp);
      g.leagues.forEach((l) => (i.checked ? state.hidden.delete(l.path) : state.hidden.add(l.path))); saveHidden();
    }));
    const on = (id, f) => { const b = v.querySelector(id); if (b) b.addEventListener('click', f); };
    on('#tryGoal', () => {
      const g = { away: { abbr: 'BUF', name: 'Sabres', score: '2', color: '#00468B', logo: 'https://a.espncdn.com/i/teamlogos/nhl/500/buf.png' }, home: { abbr: 'MTL', name: 'Canadiens', score: '3', color: '#AF1E2D', logo: 'https://a.espncdn.com/i/teamlogos/nhl/500/mtl.png' }, goals: [{ home: true, who: 'C. Caufield' }] };
      const lg = F.byPath('hockey/nhl'); horn(lg, 'mtl'); goalOverlay(lg, g, g.home);
    });
    on('#chkUpd', () => checkUpdate(true));
    on('#getUpd', () => installUpdate());
    on('#rewelcome', () => welcome());
  }
  function saveHidden() { store.set('hidden', [...state.hidden]); render(); }

  // ------------------------------------------------------------ first start: language + sports
  function welcome() {
    const w = $('#welcome');
    let step = 0, groups = new Set(F.GROUPS.filter((g) => g.leagues.some((l) => !state.hidden.has(l.path))).map((g) => g.name));
    let tlg = null, tlist = null, tq = '';
    const pickable = () => F.GROUPS.filter((g) => groups.has(g.name)).flatMap((g) => g.leagues).filter((l) => l.kind === 'espn' || l.kind === 'ht');
    const loadTeams = async (lg) => { tlg = lg; tlist = null; draw(); try { tlist = await F.teams(lg); } catch (e) { tlist = []; } if (tlg === lg) draw(); };
    const dots = () => '<div class="wdots">' + [0, 1, 2].map((i) => '<i class="' + (step === i ? 'on' : '') + '"></i>').join('') + '</div>';
    const draw = () => {
      let body;
      if (step === 0) body = '<p>' + T('Pick your language') + '</p><div class="wchips">' + [['en', 'English'], ['fr', 'Français']].map(([k, l]) => '<button class="wchip' + (T.lang() === k ? ' on' : '') + '" data-lang="' + k + '">' + l + '</button>').join('') + '</div>';
      else if (step === 1) body = '<p>' + T('What do you follow?') + '</p><div class="wchips">' + F.GROUPS.map((g) => '<button class="wchip big' + (groups.has(g.name) ? ' on' : '') + '" data-g="' + esc(g.name) + '"><span>' + g.icon + '</span>' + esc(g.name) + '</button>').join('') + '</div><small>' + T('You can change this later in Settings.') + '</small>';
      else {
        const ls = pickable();
        if (!tlg && ls.length) { loadTeams(ls[0]); return; }
        const n = [...state.favs].length;
        const shown = (tlist || []).filter((t) => !tq || t.name.toLowerCase().includes(tq) || String(t.abbr).toLowerCase().includes(tq));
        body = '<p>' + T('Pick your favourite teams') + (n ? ' · <b class="cnt">' + n + ' ★</b>' : '') + '</p>' +
          '<div class="wleagues">' + ls.map((l) => '<button class="wl' + (tlg === l ? ' on' : '') + '" data-tl="' + l.path + '">' + (F.leagueLogo(l) ? '<img src="' + esc(F.leagueLogo(l)) + '" alt="">' : '') + esc(l.label) + '</button>').join('') + '</div>' +
          '<input class="wsearch" placeholder="' + T('Search') + '" value="' + esc(tq) + '">' +
          '<div class="wteams">' + (tlist === null ? '<div class="wload">' + T('Loading…') + '</div>' : shown.map((t) => '<button class="wt' + (isFav(tlg, t.abbr) ? ' on' : '') + '" data-ta="' + esc(t.abbr) + '">' + (t.logo ? '<img src="' + esc(t.logo) + '" alt="" referrerpolicy="no-referrer">' : '<div class="ph">' + esc(t.abbr) + '</div>') + '<span>' + esc(t.name) + '</span></button>').join('')) + '</div>' +
          '<small>' + T('You can also tap ★ on any game later.') + '</small>';
      }
      w.innerHTML = '<div class="wbox' + (step === 2 ? ' wide' : '') + '"><img class="wlogo" src="icon.png" alt=""><h1>' + T('Welcome to ThorSport') + '</h1>' + body + dots() +
        '<div class="wbtns">' + (step > 0 ? '<button class="btn wback">← ' + T('Back') + '</button>' : '') + '<button class="btn primary wnext">' + T(step < 2 ? 'Next' : 'Start') + ' →</button></div></div>';
      w.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { store.set('lang', b.dataset.lang); draw(); }));
      w.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => { if (!groups.delete(b.dataset.g)) groups.add(b.dataset.g); draw(); }));
      w.querySelectorAll('[data-tl]').forEach((b) => b.addEventListener('click', () => { tq = ''; loadTeams(F.byPath(b.dataset.tl)); }));
      w.querySelectorAll('[data-ta]').forEach((b) => b.addEventListener('click', () => { toggleFav(tlg, b.dataset.ta); b.classList.toggle('on'); const c = w.querySelector('p'); const n = state.favs.size; c.innerHTML = T('Pick your favourite teams') + (n ? ' · <b class="cnt">' + n + ' ★</b>' : ''); }));
      const sq = w.querySelector('.wsearch');
      if (sq) sq.addEventListener('input', () => { tq = sq.value.toLowerCase(); const pos = sq.selectionStart; draw(); const n2 = w.querySelector('.wsearch'); n2.focus(); n2.setSelectionRange(pos, pos); });
      const back = w.querySelector('.wback'); if (back) back.addEventListener('click', () => { step--; draw(); });
      w.querySelector('.wnext').addEventListener('click', () => {
        if (step === 0) { if (!store.get('lang', null)) store.set('lang', T.lang()); step = 1; draw(); return; }
        if (step === 1) {
          if (!groups.size) { w.querySelector('small').textContent = T('Pick at least one.'); return; }
          state.hidden = new Set(F.GROUPS.filter((g) => !groups.has(g.name)).flatMap((g) => g.leagues.map((l) => l.path)));
          store.set('hidden', [...state.hidden]);
          step = 2; tlg = null; draw(); return;
        }
        store.set('setupDone', true);
        w.classList.add('hidden');
        if (state.favs.size) { pick('mine'); refreshBadges(); return; }
        if (state.hidden.has(state.lg.path)) { const first = visible()[0]; if (first) { pick(first.path); return; } }
        render(); refreshBadges();
      });
    };
    w.classList.remove('hidden'); draw();
  }

  // ------------------------------------------------------------ updates
  async function checkUpdate(manual) {
    if (!window.api.checkUpdate || window.api.store) return;   // Store build: the Store does the updates
    if (manual) { state.update = 'checking'; render(); }
    try { state.update = (await window.api.checkUpdate()) || {}; } catch (e) { state.update = { error: true }; }
    const u = state.update, b = $('#updbar');
    if (u && u.url && store.get('skipUpdate', '') !== u.date) {
      b.innerHTML = '⬆︎ ' + T('A new version of ThorSport is out.') + ' <button class="btn primary" id="ub1">' + T('Update now') + '</button><button class="btn" id="ub2">' + T('Later') + '</button>';
      b.classList.remove('hidden');
      $('#ub1').onclick = () => installUpdate();
      $('#ub2').onclick = () => { store.set('skipUpdate', u.date); b.classList.add('hidden'); };
    }
    if (state.lg.kind === 'settings') render();
  }

  // download + swap + relaunch, done by the main process; if that is not possible (app in a folder we can't write), open the .dmg
  async function installUpdate() {
    const u = state.update, b = $('#updbar');
    if (!u || !u.url) return;
    if (!u.zip || !window.api.installUpdate) { window.open(u.url); return; }
    b.classList.remove('hidden');
    b.innerHTML = '⬇︎ ' + T('Downloading the update…') + ' <div class="upbar"><i style="width:0%"></i></div><span id="uppct">0%</span>';
    if (window.api.onUpdateProgress && !installUpdate.hooked) {
      installUpdate.hooked = true;
      window.api.onUpdateProgress((p) => { const i = b.querySelector('.upbar i'), t = $('#uppct'); if (i) i.style.width = p + '%'; if (t) t.textContent = p + '%'; });
    }
    try { await window.api.installUpdate(u.zip); b.innerHTML = '✓ ' + T('Restarting ThorSport…'); }
    catch (e) {
      b.innerHTML = T('Could not update by itself. Download it instead:') + ' <button class="btn primary" id="ub3">' + T('Download') + '</button>';
      $('#ub3').onclick = () => window.open(u.url);
    }
  }

  // ------------------------------------------------------------ main render
  function render() {
    const lg = state.lg, v = $('#view');
    document.documentElement.lang = T.lang();
    const lgLogo = F.leagueLogo(lg);
    $('#lgName').innerHTML = lg.kind === 'mine' ? '★ ' + T('My teams') : lg.kind === 'settings' ? T('Settings') : (lgLogo ? '<img class="tlogo" src="' + esc(lgLogo) + '" alt="" referrerpolicy="no-referrer">' : '') + esc(lg.label);
    const anyLive = state.games.some((g) => g.state === 'in');
    $('#live').classList.toggle('hidden', !anyLive || lg.kind === 'settings');
    const hasStand = (lg.kind === 'espn' || lg.kind === 'ht' || lg.kind === 'f1') && !state.game;
    $('#tabs').style.display = hasStand ? '' : 'none';
    $('#tabs').innerHTML = hasStand ? '<button data-t="scores" class="' + (state.tab === 'scores' ? 'on' : '') + '">' + T('Scores') + '</button><button data-t="standings" class="' + (state.tab === 'standings' ? 'on' : '') + '">' + T('Standings') + '</button>' : '';
    $('#tabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { if (state.tab === b.dataset.t) return; state.tab = b.dataset.t; state.standings = []; load(); }));
    $('#datenav').style.visibility = state.tab === 'standings' || lg.kind === 'f1' || lg.kind === 'settings' || state.game ? 'hidden' : 'visible';
    $('#dateLabel').textContent = lg.kind === 'golf' ? (state.offset === 0 ? T('This week') : (state.offset > 0 ? '+' : '') + state.offset + ' d') : dateText();
    const top = v.scrollTop;
    if (lg.kind === 'settings') { state.lastHtml = null; v.innerHTML = settingsHtml(); bindSettings(v); renderNav(); v.scrollTop = top; return; }
    let html;
    if (state.game) html = gameHtml();
    else if (state.loading && !state.games.length && !state.standings.length) html = '<div class="empty"><div>' + T('Loading…') + '</div></div>';
    else if (state.error && !state.games.length && !state.standings.length) html = '<div class="empty"><div><b>' + T('Offline?') + '</b>' + esc(state.error) + '</div></div>';
    else html = state.tab === 'standings' && hasStand ? standingsHtml() : scoresHtml();
    // live refreshes every 10 s: nothing changed = leave the page alone (no flicker, no logo reloads, no lag);
    // something changed = update it without replaying the slide-in animation
    v.classList.toggle('quiet', !!state.quietRender);
    state.quietRender = false;
    if (html === state.lastHtml) { renderNav(); return; }
    state.lastHtml = html;
    v.innerHTML = html;
    v.scrollTop = top;
    v.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); const [p, a] = b.dataset.fav.split('|'); toggleFav(F.byPath(p) || state.lg, a); render();
    }));
    v.querySelectorAll('.card[data-i]').forEach((c) => c.addEventListener('click', () => openGame(state.games[+c.dataset.i])));
    const back = v.querySelector('.back'); if (back) back.addEventListener('click', closeGame);
    v.querySelectorAll('.wpwrap').forEach(bindGraph);
    renderNav();
  }
  function closeGame() { state.game = null; state.detail = null; render(); }

  // a logo that does not load becomes a round badge with the team's letters (no inline handlers: the page has a strict CSP)
  document.addEventListener('error', (e) => {
    const im = e.target;
    if (im && im.tagName === 'IMG' && im.dataset.ph !== undefined) { const d = document.createElement('div'); d.className = 'ph'; d.textContent = im.dataset.ph; im.replaceWith(d); }
    else if (im && im.tagName === 'IMG' && !im.classList.contains('wlogo')) im.remove();
  }, true);

  // ------------------------------------------------------------ navigation
  function pick(path) {
    state.lg = path === 'mine' ? MINE : path === 'settings' ? SETTINGS : F.byPath(path);
    if (path !== 'settings') store.set('league', path);
    state.offset = 0; state.tab = 'scores'; state.games = []; state.standings = []; state.game = null; state.detail = null;
    $('#view').scrollTop = 0;
    load();
  }
  const step = (d) => { if (state.game || state.lg.kind === 'settings') return; state.offset += d * (state.lg.kind === 'golf' ? 7 : 1); state.tab = 'scores'; state.games = []; load(); };
  $('#prev').addEventListener('click', () => step(-1));
  $('#next').addEventListener('click', () => step(1));
  $('#dateLabel').addEventListener('click', () => { state.offset = 0; load(); });
  $('#soundBtn').addEventListener('click', () => { state.alerts = !state.alerts; store.set('alerts', state.alerts); if (state.alerts) horn(); renderNav(); if (state.lg.kind === 'settings') render(); });
  $('#setBtn').addEventListener('click', () => pick('settings'));
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !$('#welcome').classList.contains('hidden')) return;
    if (e.key === 'Escape') { if (!$('#goal').classList.contains('hidden')) $('#goal').classList.add('hidden'); else if (state.game) closeGame(); }
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 't' || e.key === 'T') { state.offset = 0; load(); }
    else if (e.key === 'r' || e.key === 'R') load(true);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const all = [MINE, ...visible()], i = all.findIndex((l) => l.path === state.lg.path);
      pick(all[(Math.max(i, 0) + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].path);
    }
  });

  // live refresh: every 10 s while something is live, else every minute
  function tick() {
    const live = state.games.some((g) => g.state === 'in');
    if (state.lg.kind !== 'settings') load(true);
    setTimeout(tick, live ? 10000 : 60000);
  }
  if (state.hidden.has(state.lg.path)) state.lg = visible()[0] || MINE;
  if (window.api.info) window.api.info().then((i) => { state.version = i.version; }).catch(() => {});
  if (window.api.prefs) window.api.prefs().then((p) => { state.prefs = p; state.quiet = !!p.quiet; }).catch(() => {});
  if (window.api.onQuiet) window.api.onQuiet((q) => { state.quiet = q; });
  renderNav(); render(); load();
  if (!store.get('setupDone', false)) welcome();
  // anonymous daily count (main process decides if/when it is sent; see main.js)
  setTimeout(sendUsage, 20000);
  setTimeout(tick, 15000);
  refreshBadges(); setInterval(refreshBadges, 120000);
  setTimeout(() => checkUpdate(false), 5000); setInterval(() => checkUpdate(false), 6 * 3600000);
  window.__state = state; window.__test = { celebrate, openGame, pick, welcome };
})();
