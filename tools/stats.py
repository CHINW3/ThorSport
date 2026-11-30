#!/usr/bin/env python3
"""Collects the apps' anonymous counters into one file (stats.json) for the website's stats page.

Run by .github/workflows/stats.yml every hour. Reads (never adds to) the counters at countapi.mileshilliard.com:
  thorsport_opens_<yyyymmdd>, thorsport_mac_opens_<yyyymmdd>   users per day (Android, Mac)
  thorsport_v_<x_y>, thorsport_mac_v_<x_y_z>                  versions
  thorsport_off_<Sport>                                       sports switched off completely
  thorsport_fav_<league>_<TEAM>                               favourite teams (every team of every league is tried)
Usage: python3 tools/stats.py out.json
"""
import json, re, sys, urllib.request, datetime
from concurrent.futures import ThreadPoolExecutor

API = 'https://countapi.mileshilliard.com/api/v1/get/'
UA = {'User-Agent': 'ThorSport-stats'}


def fetch(url, timeout=20):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def count(key):
    for _ in range(3):
        try:
            return fetch(API + key).get('value', 0) or 0
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return 0
        except Exception:
            pass
    return 0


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
        ('soccer/fifa.world', 'World Cup'), ('soccer/uefa.nations', 'Nations League')]
HT = [('hockey/ahl', 'AHL', 'ahl', 'ccb91f29d6744675', 'ahl', 'division'), ('hockey/pwhl', 'PWHL', 'pwhl', '446521baf8c38984', 'pwhl', 'conference'),
      ('hockey/qmjhl', 'QMJHL', 'lhjmq', 'f322673b6bcae299', 'lhjmq', 'conference'), ('hockey/ohl', 'OHL', 'ohl', '2976319eb44abe94', 'ohl', 'conference'),
      ('hockey/whl', 'WHL', 'whl', '41b145a848f4bd67', 'whl', 'conference'), ('hockey/ushl', 'USHL', 'ushl', 'e828f89b243dc43f', 'ushl', 'conference'),
      ('hockey/echl', 'ECHL', 'echl', '2c2b89ea7345cae8', 'echl', 'conference')]
SPORTS = ['Hockey', 'Basketball', 'Football', 'Baseball', 'Soccer', 'Racing & golf', 'Cricket', 'Esports']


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
    ts = teams()
    keys = ['thorsport_opens_' + d for d in days] + ['thorsport_mac_opens_' + d for d in days] + [v[1] for v in vers]
    keys += ['thorsport_off_' + key(s) for s in SPORTS] + ['thorsport_fav_' + t['k'] for t in ts]
    with ThreadPoolExecutor(24) as ex:
        val = dict(zip(keys, ex.map(count, keys)))
    favs = [dict(t, n=val['thorsport_fav_' + t['k']]) for t in ts if val['thorsport_fav_' + t['k']] > 0]
    favs.sort(key=lambda t: -t['n'])
    for f in favs:
        del f['k']
    out = {
        'updated': datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ'),
        'days': [{'d': d, 'android': val['thorsport_opens_' + d], 'mac': val['thorsport_mac_opens_' + d]} for d in days],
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
