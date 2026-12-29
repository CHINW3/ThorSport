#!/usr/bin/env python3
"""Collects the apps' anonymous counters into one file (stats.json) for the website's stats page.

Run by .github/workflows/stats.yml every hour. Reads (never adds to) the counters at countapi.mileshilliard.com:
  thorsport_opens_<yyyymmdd>, thorsport_mac_opens_<yyyymmdd>, thorsport_win_opens_<yyyymmdd>, thorsport_store_opens_<yyyymmdd>   users per day (Android, Mac, Windows, Microsoft Store)
  thorsport_v_<x_y>, thorsport_mac_v_<x_y_z>, thorsport_win_v_<x_y_z>, thorsport_store_v_<x_y_z>                            versions
  thorsport_off_<Sport>                                       sports switched off completely
  thorsport_fav_<league>_<TEAM>                               favourite teams (every team of every league is tried)
Also reads the GitHub release download counts (api.github.com, GITHUB_TOKEN when set) and keeps:
  days       every day since the start (older days are carried over from the previous stats.json)
  downloads  each release's downloads (latest.json = update checks, counted apart)
  history    one snapshot per UTC day of the running totals (downloads, versions, sports off; favourite teams for the
             last 40 days), so the page can show what happened each day (today minus yesterday) and what is trending
Usage: python3 tools/stats.py out.json
"""
import json, os, re, sys, time, urllib.request, urllib.error, datetime
from concurrent.futures import ThreadPoolExecutor

API = 'https://countapi.mileshilliard.com/api/v1/get/'
UA = {'User-Agent': 'ThorSport-stats'}


def fetch(url, timeout=20):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


REPO = 'CHINW3/ThorSport'


def releases():
    """Every release with its downloads per platform; None when GitHub could not be read."""
    h = dict(UA, Accept='application/vnd.github+json')
    if os.environ.get('GITHUB_TOKEN'):
        h['Authorization'] = 'Bearer ' + os.environ['GITHUB_TOKEN']
    out, page = [], 1
    try:
        while True:
            req = urllib.request.Request('https://api.github.com/repos/%s/releases?per_page=100&page=%d' % (REPO, page), headers=h)
            with urllib.request.urlopen(req, timeout=30) as r:
                batch = json.loads(r.read().decode('utf-8'))
            for rel in batch:
                tag = rel.get('tag_name', '')
                plat = 'mac' if tag.startswith('mac-') else 'win' if tag.startswith('win-') else 'store' if tag.startswith('store-') else 'android'
                dl = sum(a.get('download_count', 0) for a in rel.get('assets', []) if not a['name'].endswith('.json'))
                chk = sum(a.get('download_count', 0) for a in rel.get('assets', []) if a['name'].endswith('.json'))
                assets = [{'name': a['name'], 'n': a.get('download_count', 0)} for a in rel.get('assets', []) if not a['name'].endswith('.json')]
                out.append({'tag': tag, 'p': plat, 'date': (rel.get('published_at') or rel.get('created_at') or '')[:10], 'at': rel.get('published_at') or rel.get('created_at') or '', 'n': dl, 'checks': chk, 'a': assets})
            if len(batch) < 100:
                break
            page += 1
    except Exception as e:
        print('releases failed', e, file=sys.stderr)
        return None
    out.sort(key=lambda x: x['at'])
    return out


def count(key):
    """The counter's value; 0 when it doesn't exist (404); None when it could not be read (refused, timeout...)."""
    for attempt in range(6):
        try:
            return fetch(API + key).get('value', 0) or 0
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return 0
        except Exception:
            pass
        time.sleep(1.5 * (attempt + 1))   # refused or slow: wait a bit longer each time
    return None


def key(s):
    return re.sub(r'[^A-Za-z0-9]+', '_', s)[:60]


ESPN = [('hockey/nhl', 'NHL'), ('hockey/mens-college-hockey', 'NCAA hockey'), ('hockey/womens-college-hockey', 'NCAA hockey (W)'),
        ('basketball/nba', 'NBA'), ('basketball/wnba', 'WNBA'), ('basketball/mens-college-basketball', 'NCAAM'),
        ('basketball/womens-college-basketball', 'NCAAW'), ('football/nfl', 'NFL'), ('football/college-football', 'NCAAF'),
        ('football/cfl', 'CFL'), ('baseball/mlb', 'MLB'), ('baseball/college-baseball', 'NCAA baseball'),
        ('soccer/eng.1', 'Premier League'), ('soccer/usa.1', 'MLS'), ('soccer/uefa.champions', 'Champions League'),
        ('soccer/esp.1', 'La Liga'), ('soccer/ger.1', 'Bundesliga'), ('soccer/ita.1', 'Serie A'), ('soccer/fra.1', 'Ligue 1'),
        ('soccer/mex.1', 'Liga MX'), ('soccer/usa.nwsl', 'NWSL'), ('soccer/ned.1', 'Eredivisie'), ('soccer/por.1', 'Liga Portugal'),
        ('soccer/eng.2', 'Championship'), ('soccer/eng.3', 'League One'), ('soccer/eng.4', 'League Two'),
        ('soccer/uefa.europa', 'Europa League'), ('soccer/uefa.europa.conf', 'Conference League'),
        ('soccer/fifa.world', 'World Cup'), ('soccer/uefa.nations', 'Nations League'),
        ('rugby/180659', 'Six Nations'), ('rugby/244293', 'Rugby Championship'), ('rugby/164205', 'Rugby World Cup'),
        ('rugby/267979', 'Premiership'), ('rugby/270559', 'Top 14'), ('rugby/270557', 'URC'), ('rugby/242041', 'Super Rugby'),
        ('rugby/289234', 'Rugby tests'), ('rugby-league/3', 'NRL')]
HT = [('hockey/ahl', 'AHL', 'ahl', 'ccb91f29d6744675', 'ahl', 'division'), ('hockey/pwhl', 'PWHL', 'pwhl', '446521baf8c38984', 'pwhl', 'conference'),
      ('hockey/qmjhl', 'QMJHL', 'lhjmq', 'f322673b6bcae299', 'lhjmq', 'conference'), ('hockey/ohl', 'OHL', 'ohl', '2976319eb44abe94', 'ohl', 'conference'),
      ('hockey/whl', 'WHL', 'whl', '41b145a848f4bd67', 'whl', 'conference'), ('hockey/ushl', 'USHL', 'ushl', 'e828f89b243dc43f', 'ushl', 'conference'),
      ('hockey/echl', 'ECHL', 'echl', '2c2b89ea7345cae8', 'echl', 'conference')]
SPORTS = ['Hockey', 'Basketball', 'Football', 'Baseball', 'Soccer', 'Racing & golf', 'Cricket', 'Esports', 'Rugby']


def teams():
    out = []
    for path, label in ESPN:
        try:
            j = fetch('https://site.api.espn.com/apis/site/v2/sports/' + path + '/teams?limit=1000')
            for w in j['sports'][0]['leagues'][0]['teams']:
                t = w['team']
                color = t.get('color') if t.get('color') not in (None, '000000') else t.get('alternateColor')
                logo = ((t.get('logos') or [{}])[0]).get('href', '')
                if not logo and path == 'football/cfl':
                    logo = 'cfl/' + t['abbreviation'] + '.png'
                out.append({'k': key(path + '|' + t['abbreviation']), 'name': t.get('displayName', ''), 'league': label, 'logo': logo, 'color': '#' + color if color else ''})
        except Exception as e:
            print('teams failed', path, e, file=sys.stderr)
    for path, label, client, k, d, mode in HT:
        try:
            u = ('https://lscluster.hockeytech.com/feed/index.php?feed=modulekit&key=%s&client_code=%s&fmt=json&lang=en'
                 '&view=statviewtype&type=standings&stat=%s') % (k, client, mode)
            seen = set()
            for x in fetch(u)['SiteKit']['Statviewtype']:
                c = x.get('team_code')
                if not c or str(x.get('name', '')).startswith('-') or c.upper() in seen:
                    continue
                seen.add(c.upper())
                city = str(x.get('name', '')).split(',')[0]
                nick = x.get('nickname') if x.get('nickname') not in (None, 'null', '') else ''
                name = (city + ' ' + nick).strip() if nick and nick not in city else city
                out.append({'k': key(path + '|' + c.upper()), 'name': name, 'league': label,
                            'logo': 'https://assets.leaguestat.com/%s/logos/%s.png' % (d, x['team_id']), 'color': ''})
        except Exception as e:
            print('teams failed', path, e, file=sys.stderr)
    return out


def main():
    today = datetime.datetime.utcnow().date()
    days = [(today - datetime.timedelta(days=i)).strftime('%Y%m%d') for i in range(59, -1, -1)]
    vers = [('Android 3.%d' % a, 'thorsport_v_3_%d' % a) for a in range(71, 120)]
    vers += [('Mac 1.%d.%d' % (b, c), 'thorsport_mac_v_1_%d_%d' % (b, c)) for b in range(9, 20) for c in range(10)]
    vers += [('Mac 2.%d.%d' % (b, c), 'thorsport_mac_v_2_%d_%d' % (b, c)) for b in range(10) for c in range(10)]
    vers += [('Windows 1.%d.%d' % (b, c), 'thorsport_win_v_1_%d_%d' % (b, c)) for b in range(10, 20) for c in range(10)]
    vers += [('Windows 2.%d.%d' % (b, c), 'thorsport_win_v_2_%d_%d' % (b, c)) for b in range(10) for c in range(10)]
    vers += [('Store 1.%d.%d' % (b, c), 'thorsport_store_v_1_%d_%d' % (b, c)) for b in range(11, 20) for c in range(10)]
    vers += [('Store 2.%d.%d' % (b, c), 'thorsport_store_v_2_%d_%d' % (b, c)) for b in range(10) for c in range(10)]
    ts = teams()
    keys = ['thorsport_opens_' + d for d in days] + ['thorsport_mac_opens_' + d for d in days] + ['thorsport_win_opens_' + d for d in days] + ['thorsport_store_opens_' + d for d in days] + [v[1] for v in vers]
    keys += ['thorsport_off_' + key(s) for s in SPORTS] + ['thorsport_fav_' + t['k'] for t in ts]
    with ThreadPoolExecutor(8) as ex:   # gentle: too many at once and the counter service starts refusing
        val = dict(zip(keys, ex.map(count, keys)))
    # Counters only ever go up: a counter that could not be read keeps its last known value (never shown lower).
    prev = {}
    old = {}
    try:
        old = json.load(open(sys.argv[1]))
        for x in old.get('days', []):
            prev['thorsport_opens_' + x['d']] = x.get('android', 0); prev['thorsport_mac_opens_' + x['d']] = x.get('mac', 0)
            prev['thorsport_win_opens_' + x['d']] = x.get('win', 0); prev['thorsport_store_opens_' + x['d']] = x.get('store', 0)
        for x in old.get('favs', []):
            prev['fav:' + x['name'] + '|' + x['league']] = x.get('n', 0)
        vkey = {v[0]: v[1] for v in vers}
        for x in old.get('versions', []):
            if x['v'] in vkey:
                prev[vkey[x['v']]] = x.get('n', 0)
        for x in old.get('off', []):
            prev['thorsport_off_' + key(x['sport'])] = x.get('n', 0)
    except Exception:
        pass
    failed = [k for k, v in val.items() if v is None]
    for k in keys:
        val[k] = max(val[k] or 0, prev.get(k, 0))
    for t in ts:   # favourites are keyed by name in the old file
        k = 'thorsport_fav_' + t['k']
        val[k] = max(val[k], prev.get('fav:' + t['name'] + '|' + t['league'], 0))
    if failed:
        print('could not read', len(failed), 'counters (kept their last values):', ', '.join(failed[:10]), file=sys.stderr)
    favs = [dict(t, n=val['thorsport_fav_' + t['k']]) for t in ts if val['thorsport_fav_' + t['k']] > 0]
    favs.sort(key=lambda t: -t['n'])
    for f in favs:
        del f['k']
    # every day since the start: the last 60 from the counters, older ones as they were in the previous file
    day_rows = {x['d']: x for x in (old.get('days', []) if isinstance(old, dict) else [])}
    for d in days:
        day_rows[d] = {'d': d, 'android': val['thorsport_opens_' + d], 'mac': val['thorsport_mac_opens_' + d], 'win': val['thorsport_win_opens_' + d], 'store': val['thorsport_store_opens_' + d]}
    first = min([d for d, x in day_rows.items() if x['android'] + x['mac'] + x.get('win', 0) + x.get('store', 0) > 0] or [days[-1]])
    first = min(first, days[-30])
    all_days = [day_rows[d] for d in sorted(day_rows) if d >= first]

    rels = releases()
    if rels is None:   # GitHub could not be read: keep the last known numbers
        rels = (old.get('downloads') if isinstance(old, dict) else None) or []
    dl_tot = {}
    for r in rels:
        dl_tot[r['p']] = dl_tot.get(r['p'], 0) + r['n']
    checks = sum(r.get('checks', 0) for r in rels)

    # today's snapshot of the running totals (one per UTC day, overwritten each hour)
    hist = [h for h in (old.get('history', []) if isinstance(old, dict) else []) if h.get('d') != days[-1]]
    hist.append({'d': days[-1], 'dl': dl_tot, 'checks': checks,
                 'v': {v[0]: val[v[1]] for v in vers if val[v[1]] > 0},
                 'off': {s: val['thorsport_off_' + key(s)] for s in SPORTS if val['thorsport_off_' + key(s)] > 0},
                 'f': {f['name'] + '|' + f['league']: f['n'] for f in favs}})
    hist.sort(key=lambda h: h['d'])
    for h in hist[:-40]:   # favourite teams are the big part: keep them for the last 40 days only
        h.pop('f', None)

    out = {
        'updated': datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ'),
        'days': all_days,
        'downloads': rels,
        'history': hist,
        'versions': sorted([{'v': v[0], 'n': val[v[1]]} for v in vers if val[v[1]] > 0], key=lambda x: -x['n']),
        'off': sorted([{'sport': s, 'n': val['thorsport_off_' + key(s)]} for s in SPORTS if val['thorsport_off_' + key(s)] > 0], key=lambda x: -x['n']),
        'favs': favs,
        'teamsChecked': len(ts),
    }
    with open(sys.argv[1], 'w') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('ok', len(keys), 'counters,', len(ts), 'teams,', len(favs), 'favourites')


if __name__ == '__main__':
    main()
