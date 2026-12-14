// Desktop widget: today's games of the teams you follow (★), live first. Also feeds the menu-bar score.
(function () {
  const F = window.Feeds, T = window.T;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const favs = () => { try { return JSON.parse(localStorage.getItem('favs')) || []; } catch (e) { return []; } };
  const time = (ms) => {
    const d = new Date(ms), t = d.toLocaleTimeString(T.lang(), { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString(T.lang(), { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + t;
  };
  let games = [], timer = null;

  async function refresh() {
    const fv = favs(), byLg = {};
    fv.forEach((k) => { const [p, a] = k.split('|'); (byLg[p] = byLg[p] || new Set()).add(a); });
    const all = await Promise.all(Object.keys(byLg).map(async (p) => {
      const lg = F.byPath(p); if (!lg || lg.kind === 'golf' || lg.kind === 'f1') return [];
      try { return (await F.scores(lg, null)).filter((g) => byLg[p].has(g.away.abbr) || byLg[p].has(g.home.abbr)).map((g) => Object.assign(g, { lg, mine: byLg[p].has(g.home.abbr) ? g.home : g.away })); }
      catch (e) { return []; }
    }));
    const rank = (g) => (g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2);
    games = all.flat().sort((a, b) => rank(a) - rank(b) || a.startMs - b.startMs);
    draw(); tray();
    clearTimeout(timer); timer = setTimeout(refresh, games.some((g) => g.state === 'in') ? 10000 : 60000);
  }

  function line(g) {
    const s = g.state === 'pre' ? time(g.startMs) : g.detail;
    return g.state === 'pre' ? g.away.abbr + ' @ ' + g.home.abbr + ' · ' + s : g.away.abbr + ' ' + g.away.score + '–' + g.home.score + ' ' + g.home.abbr + ' · ' + s;
  }
  function tray() {
    if (!window.api.tray) return;
    const g = games[0];
    const icon = (lg) => ({ Hockey: '🏒', Basketball: '🏀', Football: '🏈', Baseball: '⚾', Soccer: '⚽', Cricket: '🏏', Esports: '🎮' }[lg.group] || '');
    // menu bar: as short as possible, or macOS hides it when the bar is full (next to the notch). The menu keeps the full lines.
    const t = (ms) => new Date(ms).toLocaleTimeString(T.lang(), { hour: 'numeric', minute: '2-digit' });
    const short = !g ? '' : g.state === 'pre' ? (g.mine ? g.mine.abbr : g.home.abbr) + ' ' + t(g.startMs) : g.away.abbr + ' ' + g.away.score + '–' + g.home.score + ' ' + g.home.abbr;
    window.api.tray({ title: short, lines: games.map((x) => icon(x.lg) + ' ' + line(x)) });
  }
  function logo(s) { return s.logo ? '<img src="' + esc(s.logo) + '" alt="" referrerpolicy="no-referrer">' : '<i>' + esc(String(s.abbr).slice(0, 3)) + '</i>'; }
  function draw() {
    document.getElementById('live').classList.toggle('hidden', !games.some((g) => g.state === 'in'));
    const el = document.getElementById('list');
    if (!favs().length) { el.innerHTML = '<div class="empty">' + T('No teams yet') + '<small>' + T('Click the ★ next to a team to follow it.') + '</small></div>'; return; }
    if (!games.length) { el.innerHTML = '<div class="empty">' + T('None of your teams play {n}', T('Today').toLowerCase()) + '</div>'; return; }
    el.innerHTML = games.map((g) => {
      const row = (s) => '<div class="r' + (g.state === 'post' && !s.winner ? ' lose' : '') + '">' + logo(s) + '<span>' + esc(s.name) + '</span><b>' + esc(g.state === 'pre' ? '' : s.score) + '</b></div>';
      return '<div class="g' + (g.state === 'in' ? ' live' : '') + '" style="--a:' + (g.away.color || '#888') + ';--h:' + (g.home.color || '#888') + '">' +
        '<div class="st"><span>' + (g.state === 'in' ? '● ' : '') + esc(g.state === 'pre' ? time(g.startMs) : g.detail) + '</span><span>' + esc(g.lg.label) + '</span></div>' + row(g.away) + row(g.home) + '</div>';
    }).join('');
  }
  document.getElementById('open').addEventListener('click', () => window.api.openMain && window.api.openMain());
  if (window.api.onPrefsChanged) window.api.onPrefsChanged(() => refresh());
  window.addEventListener('storage', (e) => { if (e.key === 'favs' || e.key === 'lang') refresh(); });
  refresh();
})();
