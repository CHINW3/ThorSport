(function () {
  const F = window.Feeds;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  const MINE = { label: '★ My teams', path: 'mine', kind: 'mine', group: '' };
  const state = {
    lg: F.byPath(store.get('league', 'hockey/nhl')) || F.ALL[0],
    tab: 'scores',
    offset: 0,                 // days from today
    games: [], standings: [],
    favs: new Set(store.get('favs', [])),   // "path|ABBR"
    alerts: store.get('alerts', true),
    liveCount: {},             // path -> live games (for the sidebar badges)
    prev: {},                  // game id -> last seen "away-home" score (goal alerts)
    loading: false, error: '',
  };
  if (state.lg.path === 'mine') state.lg = MINE;

  // ------------------------------------------------------------ dates
  const dayDate = () => { const d = new Date(); d.setDate(d.getDate() + state.offset); return d; };
  const dateKey = () => (state.offset === 0 ? null : F.ymd(dayDate()));
  function dateText() {
    if (state.offset === 0) return 'Today';
    if (state.offset === -1) return 'Yesterday';
    if (state.offset === 1) return 'Tomorrow';
    return dayDate().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  // ------------------------------------------------------------ favorites + alerts
  const favKey = (lg, abbr) => lg.path + '|' + abbr;
  const isFav = (lg, abbr) => state.favs.has(favKey(lg, abbr));
  function toggleFav(lg, abbr) {
    const k = favKey(lg, abbr);
    if (!state.favs.delete(k)) state.favs.add(k);
    store.set('favs', [...state.favs]);
  }
  function horn() {   // a short brass-style horn, made in the browser (no sound files)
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
  function notify(title, body) {
    const t = $('#toast'); t.innerHTML = esc(title) + '<small>' + esc(body) + '</small>'; t.classList.remove('hidden');
    clearTimeout(notify.t); notify.t = setTimeout(() => t.classList.add('hidden'), 6000);
    try {
      if ('Notification' in window) {
        if (Notification.permission === 'default') Notification.requestPermission();
        if (Notification.permission === 'granted') new Notification(title, { body });
      }
    } catch (e) { /* ignore */ }
  }
  function checkGoals(lg, games) {
    for (const g of games) {
      if (g.state !== 'in' || g.sport) { continue; }
      const key = g.id, now = g.away.score + '-' + g.home.score, was = state.prev[key];
      state.prev[key] = now;
      if (was === undefined || was === now) continue;
      const [wa, wh] = was.split('-').map(Number), [na, nh] = [Number(g.away.score), Number(g.home.score)];
      const scorer = na > wa ? g.away : nh > wh ? g.home : null;
      if (scorer && isFav(lg, scorer.abbr) && state.alerts) {
        horn(); notify(scorer.name + ' scored!', g.away.abbr + ' ' + g.away.score + ' – ' + g.home.score + ' ' + g.home.abbr);
      }
    }
  }

  // ------------------------------------------------------------ loading
  let seq = 0;
  async function load(quiet) {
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
        if (!quiet || true) checkGoals(state.lg, gs);
        state.games = gs;
      }
      state.error = '';
    } catch (e) {
      if (mine !== seq) return;
      state.error = 'Could not load this league (' + (e.message || e) + '). Check your connection.';
    }
    state.loading = false; render();
  }
  // live badges in the sidebar: count live games per league, cheaply (today only)
  async function refreshBadges() {
    const leagues = F.ALL.filter((l) => l.kind === 'espn' || l.kind === 'ht');
    await Promise.all(leagues.map(async (lg) => {
      try { state.liveCount[lg.path] = (await F.scores(lg, null)).filter((g) => g.state === 'in').length; } catch (e) { /* skip */ }
    }));
    renderNav();
  }

  // ------------------------------------------------------------ render
  function renderNav() {
    const nav = $('#nav');
    let html = '<div class="grp"><button class="item' + (state.lg.kind === 'mine' ? ' on' : '') + '" data-p="mine"><span>★ My teams</span></button></div>';
    for (const g of F.GROUPS) {
      html += '<div class="grp"><h4>' + g.icon + ' ' + esc(g.name) + '</h4>';
      for (const l of g.leagues) {
        const n = state.liveCount[l.path];
        html += '<button class="item' + (state.lg.path === l.path ? ' on' : '') + '" data-p="' + l.path + '"><span>' + esc(l.label) + '</span>' + (n ? '<span class="n">' + n + '</span>' : '') + '</button>';
      }
      html += '</div>';
    }
    nav.innerHTML = html;
    nav.querySelectorAll('.item').forEach((b) => b.addEventListener('click', () => pick(b.dataset.p)));
    const btn = $('#soundBtn'); btn.textContent = state.alerts ? '🔔 Alerts on' : '🔕 Alerts off'; btn.classList.toggle('off', !state.alerts);
  }

  function logoHtml(s, cls) {
    return s.logo ? '<img ' + (cls ? 'class="' + cls + '" ' : '') + 'src="' + esc(s.logo) + '" alt="" data-ph="' + esc(s.abbr).slice(0, 3) + '" referrerpolicy="no-referrer">'
      : '<div class="ph">' + esc(s.abbr).slice(0, 3) + '</div>';
  }
  const fmtTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const statusText = (g) => g.state === 'pre' ? fmtTime(g.startMs) : g.detail;

  function cardHtml(g, i) {
    const lg = g.lg || state.lg;
    const row = (s, cls) => '<div class="row ' + cls + '">' + logoHtml(s) + '<div class="nm"><b>' + esc(s.name) + '</b><small>' + esc(s.record) + '</small></div>' +
      '<button class="star' + (isFav(lg, s.abbr) ? ' on' : '') + '" data-fav="' + esc(lg.path + '|' + s.abbr) + '" title="Follow ' + esc(s.name) + '">★</button><div class="sc' + (String(s.score).length > 6 ? ' long' : '') + '">' + esc(s.score) + '</div></div>';
    const cls = (a, b) => (g.state === 'post' ? (a.winner ? 'win' : b.winner ? 'lose' : '') : '');
    const odds = g.odds ? '<div class="oddsbar"><i style="width:' + g.odds[0] + '%;background:' + (g.away.color || '#4DA3FF') + '"></i><i style="width:' + g.odds[1] + '%;background:' + (g.home.color || '#FF4D5E') + '"></i></div>' : '';
    return '<article class="card ' + (g.state === 'in' ? 'live' : '') + '" data-i="' + i + '" style="--a:' + (g.away.color || 'transparent') + ';--h:' + (g.home.color || 'transparent') + ';animation-delay:' + Math.min(i, 12) * 25 + 'ms">' +
      '<div class="glow"></div><div class="status"><span class="' + (g.state === 'in' ? 'l' : '') + '">' + (g.state === 'in' ? '● ' : '') + esc(statusText(g)) + '</span><span>' + (g.state === 'pre' && g.detail ? esc(g.detail) : esc(g.tv || '')) + '</span></div>' +
      row(g.away, cls(g.away, g.home)) + row(g.home, cls(g.home, g.away)) + odds +
      (g.note ? '<div class="note">' + esc(g.note) + '</div>' : '') + (g.lg && state.lg.kind === 'mine' ? '<div class="note">' + esc(g.lg.label) + '</div>' : '') + '</article>';
  }

  function scoresHtml() {
    if (state.lg.kind === 'golf') return golfHtml();
    if (state.lg.kind === 'f1') return f1Html();
    if (!state.games.length) {
      return '<div class="empty"><div><b>' + (state.lg.kind === 'mine' ? (state.favs.size ? 'None of your teams play ' + dateText().toLowerCase() : 'No teams yet') : 'No games ' + dateText().toLowerCase()) + '</b>' +
        (state.lg.kind === 'mine' ? 'Hover a game and click the ★ next to a team to follow it.' : 'Use ‹ › to look at another day.') + '</div></div>';
    }
    const live = [], soon = [], done = [];
    state.games.forEach((g, i) => { g._i = i; (g.state === 'in' ? live : g.state === 'pre' ? soon : done).push(g); });
    soon.sort((a, b) => a.startMs - b.startMs);
    const sec = (t, list) => list.length ? '<div class="section">' + t + '</div><div class="grid">' + list.map((g) => cardHtml(g, g._i)).join('') + '</div>' : '';
    return sec('Live now', live) + sec('Upcoming', soon) + sec('Final', done);
  }

  function f1Html() {
    const g = state.games[0];
    if (!g) return '<div class="empty"><div><b>No race weekend</b>Nothing is scheduled right now.</div></div>';
    const when = (ms) => new Date(ms).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    let h = '<div class="hero f1"><div><div class="k">FORMULA 1' + (g.round ? ' · ROUND ' + esc(g.round) : '') + '</div><h2>' + esc(g.event || 'Race weekend') + '</h2><div style="color:var(--muted)">' + esc(g.venue || '') + '</div></div></div>';
    if (g.sessions.length) {
      h += '<div class="section">This weekend</div><div class="grid">' + g.sessions.map((s) =>
        '<article class="card ' + (s.state === 'in' ? 'live' : '') + '"><div class="status"><span class="' + (s.state === 'in' ? 'l' : '') + '">' + (s.state === 'in' ? '● LIVE' : s.state === 'post' ? 'DONE' : 'UPCOMING') + '</span><span>' + esc(when(s.ms)) + '</span></div><div class="row"><div class="nm"><b style="font-size:19px">' + esc(s.name) + '</b></div></div></article>').join('') + '</div>';
    }
    if (g.last) {
      h += '<div class="section">Last race · ' + esc(g.last.name) + '</div><div class="stand"><table><thead><tr><th>#</th><th>DRIVER</th><th>TEAM</th><th>TIME / STATUS</th><th>PTS</th></tr></thead><tbody>' +
        g.last.results.map((r) => '<tr><td>' + esc(r.pos) + '</td><td class="team"><i style="width:4px;height:20px;border-radius:2px;background:' + r.color + '"></i>' + esc(r.name) + '</td><td>' + esc(r.team) + '</td><td>' + esc(r.time) + '</td><td class="pts">' + esc(r.pts) + '</td></tr>').join('') + '</tbody></table></div>';
    }
    return h;
  }

  function parClass(s) { return F.parN(s) < 0 ? 'under' : ''; }
  function golfHtml() {
    const g = state.games[0];
    if (!g) return '<div class="empty"><div><b>No tournament this week</b>Use ‹ › to look at another week.</div></div>';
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
    if (!state.standings.length) return '<div class="empty"><div><b>No standings</b>This league has no table right now.</div></div>';
    const lg = state.lg;
    return state.standings.map((g) => {
      const cols = g.cols || lg.cols || ['GP', 'W', 'L', 'OTL', 'PTS', 'PCT'];
      let h = '<div class="stand">' + (g.title ? '<h3>' + esc(g.title) + '</h3>' : '') + '<table><thead><tr><th>#</th><th>TEAM</th>' + cols.map((c) => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>';
      g.rows.forEach((r, i) => {
        const cut = lg.line && i === lg.line;
        h += '<tr class="' + (cut ? 'cut ' : '') + (isFav(lg, r.abbr) ? 'mine' : '') + '"><td>' + (i + 1) + '</td><td class="team">' + (r.logo ? '<img src="' + esc(r.logo) + '" alt="" referrerpolicy="no-referrer">' : '') + esc(r.name) + '</td>' +
          r.cells.map((c, k) => '<td class="' + (k === r.cells.length - 1 || cols[k] === 'PTS' ? 'pts' : '') + '">' + esc(c) + '</td>').join('') + '</tr>';
      });
      return h + '</tbody></table></div>';
    }).join('');
  }

  function render() {
    const lg = state.lg;
    $('#lgName').textContent = lg.kind === 'mine' ? '★ My teams' : lg.label;
    const anyLive = state.games.some((g) => g.state === 'in');
    $('#live').classList.toggle('hidden', !anyLive);
    const hasStand = lg.kind === 'espn' || lg.kind === 'ht' || lg.kind === 'f1';
    $('#tabs').style.display = hasStand ? '' : 'none';
    $('#tabs').innerHTML = hasStand ? '<button data-t="scores" class="' + (state.tab === 'scores' ? 'on' : '') + '">SCORES</button><button data-t="standings" class="' + (state.tab === 'standings' ? 'on' : '') + '">STANDINGS</button>' : '';
    $('#tabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.t; load(); }));
    $('#datenav').style.visibility = state.tab === 'standings' || lg.kind === 'f1' ? 'hidden' : 'visible';
    $('#dateLabel').textContent = lg.kind === 'golf' ? (state.offset === 0 ? 'This week' : (state.offset > 0 ? '+' : '') + state.offset + ' days') : dateText();
    const v = $('#view');
    if (state.loading && !state.games.length && !state.standings.length) v.innerHTML = '<div class="empty"><div>Loading…</div></div>';
    else if (state.error && !state.games.length && !state.standings.length) v.innerHTML = '<div class="empty"><div><b>Offline?</b>' + esc(state.error) + '</div></div>';
    else {
      const top = v.scrollTop;
      v.innerHTML = state.tab === 'standings' && hasStand ? standingsHtml() : scoresHtml();
      v.scrollTop = top;
    }
    v.querySelectorAll('.card').forEach((c) => c.addEventListener('click', (e) => {
      const star = e.target.closest('.star');
      if (star) { const [p, a] = star.dataset.fav.split('|'); toggleFav(F.byPath(p) || state.lg, a); render(); renderNav(); return; }
      openGame(state.games[+c.dataset.i]);
    }));
    renderNav();
  }

  function openGame(g) {
    if (!g) return;
    const m = $('#modal');
    const side = (s) => '<div class="team-col">' + logoHtml(s) + '<b>' + esc(s.name) + '</b><small>' + esc(s.record) + '</small></div>';
    m.innerHTML = '<div class="sheet" style="--a:' + (g.away.color || 'transparent') + ';--h:' + (g.home.color || 'transparent') + '"><div class="glow"></div><button class="x" aria-label="Close">×</button>' +
      '<div class="big">' + side(g.away) + '<div class="mid"><div class="det ' + (g.state === 'in' ? 'l' : '') + '">' + (g.state === 'in' ? '● ' : '') + esc(statusText(g)) + '</div>' +
      '<div class="sc">' + (g.state === 'pre' ? 'vs' : esc(g.away.score) + '<span>–</span>' + esc(g.home.score)) + '</div></div>' + side(g.home) + '</div>' +
      (g.odds ? '<div class="oddsbig"><div class="lab"><span>' + esc(g.away.abbr) + ' ' + g.odds[0] + '%</span><span>Win chance (bookmakers)</span><span>' + g.odds[1] + '% ' + esc(g.home.abbr) + '</span></div><div class="oddsbar"><i style="width:' + g.odds[0] + '%;background:' + (g.away.color || '#4DA3FF') + '"></i><i style="width:' + g.odds[1] + '%;background:' + (g.home.color || '#FF4D5E') + '"></i></div></div>' : '') +
      (g.goals && g.goals.length ? '<div class="goals">' + g.goals.map((o) => '<div class="goal ' + (o.home ? 'h' : 'a') + '"><span class="t">' + esc(o.time) + '</span><b>' + esc(o.who) + '</b><span class="tm">' + esc(o.team) + (o.extra ? ' · ' + esc(o.extra) : '') + '</span></div>').join('') + '</div>' : '') +
      '<div class="info">' + [g.note, g.tv, g.situation].filter(Boolean).map(esc).join('  ·  ') + '</div></div>';
    m.classList.remove('hidden');
    m.onclick = (e) => { if (e.target === m || e.target.closest('.x')) m.classList.add('hidden'); };
  }

  // a logo that does not load becomes a round badge with the team's letters (no inline handlers: the page has a strict CSP)
  document.addEventListener('error', (e) => {
    const im = e.target;
    if (im && im.tagName === 'IMG' && im.dataset.ph !== undefined) { const d = document.createElement('div'); d.className = 'ph'; d.textContent = im.dataset.ph; im.replaceWith(d); }
    else if (im && im.tagName === 'IMG') im.remove();
  }, true);

  // ------------------------------------------------------------ navigation
  function pick(path) {
    state.lg = path === 'mine' ? MINE : F.byPath(path);
    store.set('league', path);
    state.offset = 0; state.tab = 'scores'; state.games = []; state.standings = [];
    load();
  }
  const step = (d) => { state.offset += d * (state.lg.kind === 'golf' ? 7 : 1); state.tab = 'scores'; state.games = []; load(); };
  $('#prev').addEventListener('click', () => step(-1));
  $('#next').addEventListener('click', () => step(1));
  $('#dateLabel').addEventListener('click', () => { state.offset = 0; load(); });
  $('#soundBtn').addEventListener('click', () => { state.alerts = !state.alerts; store.set('alerts', state.alerts); if (state.alerts) horn(); renderNav(); });
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') $('#modal').classList.add('hidden');
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 't' || e.key === 'T') { state.offset = 0; load(); }
    else if (e.key === 'r' || e.key === 'R') load(true);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const all = [MINE, ...F.ALL], i = all.findIndex((l) => l.path === state.lg.path);
      pick(all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].path);
    }
  });

  // live refresh: every 10 s while something is live, else every minute; badges every 2 minutes
  function tick() {
    const live = state.games.some((g) => g.state === 'in');
    load(true);
    setTimeout(tick, live ? 10000 : 60000);
  }
  renderNav(); render(); load();
  setTimeout(tick, 15000);
  refreshBadges(); setInterval(refreshBadges, 120000);
  window.__state = state;
})();
