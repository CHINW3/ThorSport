// Data layer: every league becomes the same simple shape.
//   game  = { id, league, state: 'pre'|'in'|'post', detail, startMs, away: side, home: side, note, board? }
//   side  = { abbr, name, logo, score, color, record, winner }
(function () {
  const get = (url, headers) => window.api.get(url, headers);
  const getJson = async (url, headers) => JSON.parse(await get(url, headers));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());

  const SOC_COLS = ['GP', 'W', 'D', 'L', 'GD', 'PTS'];
  const SOC_STATS = ['gamesPlayed', 'wins', 'ties', 'losses', 'pointDifferential', 'points'];

  // ---- the leagues. kind: espn | ht (HockeyTech) | bo3 (esports) | golf
  const L = (label, path, kind, o) => Object.assign({ label, path, kind }, o || {});
  const ESPN_HOCKEY = { cols: ['GP', 'W', 'L', 'OT', 'PTS'], stats: ['gamesPlayed', 'wins', 'losses', 'otLosses', 'points'], sort: 'points', line: 8 };
  const ESPN_BASKET = { cols: ['W', 'L', 'GB', 'PCT'], stats: ['wins', 'losses', 'gamesBehind', 'winPercent'], sort: 'winPercent', line: 6 };
  const COLLEGE = { cols: ['W', 'L', 'PCT'], stats: ['wins', 'losses', 'winPercent'], sort: 'winPercent' };
  const HT_COLS = { cols: ['GP', 'W', 'L', 'OTL', 'PTS', 'PCT'] };
  const soccer = (label, path, line) => L(label, path, 'espn', { cols: SOC_COLS, stats: SOC_STATS, sort: 'points', line });

  const GROUPS = [
    { name: 'Hockey', icon: '🏒', leagues: [
      L('NHL', 'hockey/nhl', 'espn', ESPN_HOCKEY),
      L('AHL', 'hockey/ahl', 'ht', { client: 'ahl', key: 'ccb91f29d6744675', mode: 'division', line: 4 }),
      L('PWHL', 'hockey/pwhl', 'ht', { client: 'pwhl', key: '446521baf8c38984', mode: 'conference', line: 4 }),
      L('QMJHL', 'hockey/qmjhl', 'ht', { client: 'lhjmq', dir: 'lhjmq', key: 'f322673b6bcae299', mode: 'conference', line: 8 }),
      L('OHL', 'hockey/ohl', 'ht', { client: 'ohl', key: '2976319eb44abe94', mode: 'conference', line: 8 }),
      L('WHL', 'hockey/whl', 'ht', { client: 'whl', key: '41b145a848f4bd67', mode: 'conference', line: 8 }),
      L('USHL', 'hockey/ushl', 'ht', { client: 'ushl', key: 'e828f89b243dc43f', mode: 'conference', line: 8 }),
      L('ECHL', 'hockey/echl', 'ht', { client: 'echl', key: '2c2b89ea7345cae8', mode: 'conference', line: 7 }),
      L('NCAA', 'hockey/mens-college-hockey', 'espn', Object.assign({ query: 'limit=300' }, COLLEGE)),
    ] },
    { name: 'Basketball', icon: '🏀', leagues: [
      L('NBA', 'basketball/nba', 'espn', ESPN_BASKET),
      L('WNBA', 'basketball/wnba', 'espn', Object.assign({}, ESPN_BASKET, { line: 4 })),
      L('NCAAM', 'basketball/mens-college-basketball', 'espn', Object.assign({ query: 'groups=50&limit=300' }, COLLEGE)),
      L('NCAAW', 'basketball/womens-college-basketball', 'espn', Object.assign({ query: 'groups=50&limit=300' }, COLLEGE)),
    ] },
    { name: 'Football', icon: '🏈', leagues: [
      L('NFL', 'football/nfl', 'espn', { cols: ['W', 'L', 'T', 'PCT'], stats: ['wins', 'losses', 'ties', 'winPercent'], sort: 'winPercent', line: 7 }),
      L('NCAAF', 'football/college-football', 'espn', Object.assign({ query: 'groups=80&limit=300' }, COLLEGE)),
    ] },
    { name: 'Baseball', icon: '⚾', leagues: [ L('MLB', 'baseball/mlb', 'espn', Object.assign({}, ESPN_BASKET, { line: 6 })) ] },
    { name: 'Soccer', icon: '⚽', leagues: [
      soccer('EPL', 'soccer/eng.1', 4), soccer('MLS', 'soccer/usa.1', 9), soccer('UCL', 'soccer/uefa.champions', 8),
      soccer('La Liga', 'soccer/esp.1', 4), soccer('Bundesliga', 'soccer/ger.1', 4), soccer('Serie A', 'soccer/ita.1', 4), soccer('Ligue 1', 'soccer/fra.1', 4),
      soccer('Championship', 'soccer/eng.2', 2), soccer('World Cup', 'soccer/fifa.world', 2), soccer('Nations League', 'soccer/uefa.nations', 1),
    ] },
    { name: 'Golf', icon: '⛳', leagues: [ L('PGA Tour', 'golf/pga', 'golf') ] },
    { name: 'Esports', icon: '🎮', leagues: [
      L('CS2', 'esports/cs2', 'bo3', { disc: 1 }), L('Valorant', 'esports/valorant', 'bo3', { disc: 2 }),
      L('Dota 2', 'esports/dota2', 'bo3', { disc: 4 }), L('R6 Siege', 'esports/r6', 'bo3', { disc: 7 }),
    ] },
  ];
  const ALL = GROUPS.flatMap((g) => g.leagues.map((l) => Object.assign(l, { group: g.name })));
  const byPath = (p) => ALL.find((l) => l.path === p);

  const side = () => ({ abbr: '', name: '', logo: '', score: '', color: '', record: '', winner: false });
  const num = (s) => { const v = parseFloat(String(s).replace('+', '')); return isNaN(v) ? 0 : v; };

  // ---------------------------------------------------------------- ESPN
  async function espnScores(lg, date) {
    const q = [date ? 'dates=' + date : '', lg.query || ''].filter(Boolean).join('&');
    const root = await getJson('https://site.api.espn.com/apis/site/v2/sports/' + lg.path + '/scoreboard' + (q ? '?' + q : ''));
    const out = [];
    for (const ev of root.events || []) {
      const comp = (ev.competitions || [])[0];
      if (!comp || !comp.competitors || comp.competitors.length < 2) continue;
      const g = { id: ev.id, league: lg.path, startMs: Date.parse(ev.date), away: side(), home: side(), note: '' };
      const t = (comp.status || ev.status || {}).type || {};
      g.state = t.state || 'pre';
      g.detail = g.state === 'pre' ? '' : (t.shortDetail || t.detail || '');
      if (g.state === 'pre' && /postponed|canceled|delayed/i.test(t.description || '')) g.detail = t.description;
      for (const c of comp.competitors) {
        const s = c.homeAway === 'home' ? g.home : g.away;
        const tm = c.team || {};
        s.abbr = tm.abbreviation || ''; s.name = tm.shortDisplayName || tm.displayName || s.abbr;
        s.logo = tm.logo || ''; s.color = tm.color ? '#' + tm.color : '';
        s.score = g.state === 'pre' ? '' : String(c.score && c.score.displayValue !== undefined ? c.score.displayValue : (c.score || ''));
        s.record = ((c.records || [])[0] || {}).summary || '';
        s.winner = !!c.winner;
      }
      const notes = comp.notes || []; if (notes.length) g.note = notes[0].headline || '';
      if (comp.broadcast) g.tv = comp.broadcast;
      if (comp.situation && comp.situation.downDistanceText) g.situation = comp.situation.downDistanceText;
      out.push(g);
    }
    return out;
  }

  async function espnStandings(lg) {
    const root = await getJson('https://site.api.espn.com/apis/v2/sports/' + lg.path + '/standings' + (lg.query ? '?' + lg.query : ''));
    const nodes = (root.children && root.children.length) ? root.children : [root];
    const groups = [];
    for (const n of nodes) {
      const entries = (n.standings && n.standings.entries) || [];
      if (!entries.length) continue;
      const rows = entries.map((e) => {
        const st = {};
        for (const s of e.stats || []) st[s.name] = s;
        const tm = e.team || {};
        return {
          abbr: tm.abbreviation, name: tm.displayName || tm.name, logo: (tm.logos && tm.logos[0] && tm.logos[0].href) || '',
          cells: lg.stats.map((k) => (st[k] ? (st[k].displayValue !== undefined ? st[k].displayValue : st[k].value) : '–')),
          sort: st[lg.sort] ? num(st[lg.sort].value) : 0, tie: st.wins ? num(st.wins.value) : 0,
        };
      });
      rows.sort((a, b) => b.sort - a.sort || b.tie - a.tie);
      groups.push({ title: n.name || n.abbreviation || '', rows });
    }
    return groups;
  }

  // ---------------------------------------------------------------- HockeyTech (AHL, PWHL, QMJHL, OHL, WHL, USHL, ECHL)
  const htBase = (lg) => 'https://lscluster.hockeytech.com/feed/index.php?feed=modulekit&key=' + lg.key + '&client_code=' + lg.client + '&fmt=json&lang=en';
  const htLogo = (lg, id, given) => given || ('https://assets.leaguestat.com/' + (lg.dir || lg.client) + '/logos/' + id + '.png');
  const htColor = (code) => {
    let h = 0; for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return ['#4DA3FF', '#FF4D5E', '#34C759', '#B57BFF', '#FFB524', '#2BE0D8', '#FF8A3D', '#E0E0E0'][h % 8];
  };
  async function htScores(lg, date) {
    const root = await getJson(htBase(lg) + '&view=scorebar&numberofdaysback=8&numberofdaysahead=8');
    const list = (root.SiteKit && root.SiteKit.Scorebar) || [];
    const want = date ? date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6, 8) : (() => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); })();
    const out = [];
    for (const o of list) {
      if (o.Date !== want) continue;
      const g = { id: lg.client + o.ID, league: lg.path, startMs: Date.parse(o.GameDateISO8601), away: side(), home: side(), note: '' };
      const status = parseInt(o.GameStatus || '1', 10);
      g.state = status === 1 ? 'pre' : status === 4 ? 'post' : 'in';
      const per = o.PeriodNameShort || '';
      g.detail = g.state === 'pre' ? '' : g.state === 'post' ? (/^OT/.test(per) ? 'Final/OT' : /^SO/.test(per) ? 'Final/SO' : 'Final') : (o.GameClock ? o.GameClock + ' - ' + per : (o.GameStatusString || per));
      for (const [s, k] of [[g.home, 'Home'], [g.away, 'Visitor']]) {
        s.abbr = String(o[k + 'Code'] || '').toUpperCase(); s.name = o[k + 'Nickname'] || s.abbr;
        s.logo = htLogo(lg, o[k + 'ID'], o[k + 'Logo']); s.color = htColor(s.abbr);
        s.score = status === 1 ? '' : String(o[k + 'Goals'] || '0');
        s.record = (o[k + 'Wins'] || 0) + '-' + (o[k + 'RegulationLosses'] || 0) + '-' + (o[k + 'OTLosses'] || 0) + '-' + (o[k + 'ShootoutLosses'] || 0);
      }
      const h = parseInt(g.home.score, 10), a = parseInt(g.away.score, 10);
      if (g.state === 'post' && !isNaN(h) && !isNaN(a)) { g.home.winner = h > a; g.away.winner = a > h; }
      out.push(g);
    }
    return out;
  }
  async function htStandings(lg) {
    const root = await getJson(htBase(lg) + '&view=statviewtype&type=standings&stat=' + lg.mode);
    const rows = (root.SiteKit && root.SiteKit.Statviewtype) || [];
    const groups = []; let cur = null;
    for (const r of rows) {
      if (!r.team_code) { if (r.name && r.name !== 'null') { cur = { title: r.name, rows: [] }; groups.push(cur); } continue; }
      if (!cur) { cur = { title: lg.label, rows: [] }; groups.push(cur); }
      if (String(r.name || '').startsWith('-')) continue;   // guest teams from other leagues
      const pct = String(r.percentage || '');
      cur.rows.push({
        abbr: String(r.team_code).toUpperCase(), name: (r.nickname && r.nickname !== 'null') ? r.nickname : r.name, logo: htLogo(lg, r.team_id, ''),
        cells: [r.games_played, r.wins, r.losses, (+r.ot_losses || 0) + (+r.shootout_losses || 0), r.points, pct.startsWith('0.') ? pct.slice(1) : pct],
        sort: 1000 - (+r.rank || 0),
      });
    }
    for (const g of groups) g.rows.sort((a, b) => b.sort - a.sort);
    return groups.filter((g) => g.rows.length);
  }

  // ---------------------------------------------------------------- esports (bo3.gg)
  async function bo3Scores(lg, date) {
    const base = 'https://api.bo3.gg/api/v1/matches?with=teams,tournament&page%5Blimit%5D=100&filter%5Bmatches.discipline_id%5D%5Beq%5D=' + lg.disc;
    const [a, b] = await Promise.all([
      getJson(base + '&filter%5Bmatches.status%5D%5Bin%5D=current,upcoming&sort=start_date'),
      getJson(base + '&filter%5Bmatches.status%5D%5Bin%5D=finished&sort=-start_date'),
    ]);
    const all = [];
    for (const m of [...(a.results || []), ...(b.results || [])]) {
      if (!m.team1 || !m.team2) continue;
      const g = { id: 'bo3' + m.id, league: lg.path, startMs: Date.parse(m.start_date), away: side(), home: side(), note: m.tournament ? m.tournament.name : '' };
      g.state = m.status === 'current' ? 'in' : m.status === 'finished' ? 'post' : 'pre';
      const fill = (s, t, sc) => {
        s.name = t.name; const n = t.name.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
        s.abbr = n.length <= 4 ? n : n.includes(' ') ? n.split(' ').map((w) => w[0]).join('').slice(0, 4) : n.slice(0, 3);
        s.logo = t.image_url || ''; s.color = htColor(s.name); s.score = String(sc || 0);
      };
      fill(g.away, m.team1, m.team1_score); fill(g.home, m.team2, m.team2_score);
      if (g.state === 'post') { g.away.winner = m.winner_team_id === m.team1.id; g.home.winner = m.winner_team_id === m.team2.id; }
      g.detail = g.state === 'pre' ? 'BO' + m.bo_type : g.state === 'post' ? 'Final · BO' + m.bo_type : 'BO' + m.bo_type + ' · Map ' + (+m.team1_score + +m.team2_score + 1);
      const bet = m.bet_updates;
      if (bet && g.state !== 'post' && bet.team_1 && bet.team_2 && bet.team_1.coeff > 1 && bet.team_2.coeff > 1) {
        const p1 = 1 / bet.team_1.coeff, p2 = 1 / bet.team_2.coeff;
        g.odds = [Math.round(100 * p1 / (p1 + p2)), Math.round(100 * p2 / (p1 + p2))];
      }
      all.push(g);
    }
    const want = date || ymd(new Date());
    let day = all.filter((g) => g.state === 'in' || ymd(new Date(g.startMs)) === want);
    if (!day.length && !date) day = all.filter((g) => g.startMs > Date.now()).slice(0, 8);
    return day;
  }

  // ---------------------------------------------------------------- golf (PGA Tour leaderboard)
  const parN = (s) => { s = String(s || '').trim(); if (s === 'E') return 0; const v = parseInt(s.replace('+', ''), 10); return isNaN(v) ? 999 : v; };
  async function golfScores(lg, date) {
    const root = await getJson('https://site.api.espn.com/apis/site/v2/sports/golf/pga/scoreboard' + (date ? '?dates=' + date : ''));
    const out = [];
    for (const ev of root.events || []) {
      const comp = (ev.competitions || [])[0] || {};
      const g = { id: 'golf' + ev.id, league: lg.path, sport: 'golf', startMs: Date.parse(ev.date), event: ev.name, away: side(), home: side(), note: comp.broadcast || '', board: [] };
      g.state = ((ev.status || {}).type || {}).state || 'pre';
      const round = ((comp.status || {}).period) || 1;
      g.detail = g.state === 'in' ? 'Round ' + round : g.state === 'post' ? 'Final' : new Date(g.startMs).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
      const people = comp.competitors || [];
      const rows = people.map((c, i) => {
        const a = c.athlete || {};
        const r = { pos: '', name: a.displayName || a.fullName || '', flag: (a.flag || {}).href || '', total: c.score || '–', today: '–', thru: '', rounds: ['', '', '', ''], order: c.order || i + 1 };
        for (let k = 0; k < (c.linescores || []).length; k++) {
          const rd = c.linescores[k], holes = rd.linescores || [];
          const played = holes.filter((h) => h.value !== undefined).length;
          const idx = (rd.period || k + 1) - 1;
          if (played >= 18 || (!holes.length && rd.value > 0)) { if (idx < 4) r.rounds[idx] = String(Math.round(rd.value)); r.today = rd.displayValue || '–'; r.thru = 'F'; }
          else if (played > 0) { r.today = rd.displayValue || '–'; r.thru = String(played); if (idx < 4) r.rounds[idx] = String(Math.round(rd.value)); }
        }
        return r;
      }).sort((a, b) => a.order - b.order);
      rows.forEach((r, i) => {
        const same = (j) => j >= 0 && j < rows.length && rows[j].total === r.total;
        const first = i > 0 && same(i - 1) ? rows[i - 1]._pos : i + 1; r._pos = first;
        r.pos = (same(i - 1) || same(i + 1) ? 'T' : '') + first;
      });
      g.board = rows;
      if (rows.length) { g.home.name = rows[0].name; g.home.score = rows[0].total; }
      out.push(g);
    }
    return out;
  }

  window.Feeds = {
    GROUPS, ALL, byPath, ymd,
    scores(lg, date) {
      switch (lg.kind) { case 'espn': return espnScores(lg, date); case 'ht': return htScores(lg, date); case 'bo3': return bo3Scores(lg, date); case 'golf': return golfScores(lg, date); }
      return Promise.resolve([]);
    },
    standings(lg) {
      switch (lg.kind) { case 'espn': return espnStandings(lg); case 'ht': return htStandings(lg); }
      return Promise.resolve([]);
    },
    parN,
  };
})();
