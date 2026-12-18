import json, os, sys
SP = sys.argv[1]
OUT_SITE = sys.argv[2]          # standalone index.html
OUT_ART = sys.argv[3]           # artifact page (no doctype/html/head/body)
src = lambda p: open(os.path.join(SP, 'src', p), encoding='utf-8').read()
logos = json.load(open(os.path.join(SP, 'logos.json')))

css = src('site.css') + '\n' + src('device.css')
logo_css = '\n'.join(f".lg-{k}{{background-image:url({v['uri']})}}" for k, v in logos.items())
css = css.replace('/*LOGOS*/', '')
LOGO_STYLE = f'<style id="logos">\n{logo_css}\n</style>'

ICON = json.load(open(os.path.join(SP, 'icon.json')))['icon']
body = src('body.html').replace('<!--ICON-->', ICON)
js = src('appui.js') + '\n' + src('main.js') + '\n' + src('phone.js')

import re, html as _html, datetime
SITE_URL = 'https://chinw3.github.io/ThorSport/'
REPO = 'https://github.com/CHINW3/ThorSport'
TITLE_SITE = 'ThorSport · Live sports scores for Android, Mac, Windows and the AYN Thor'
DESC = ('Free live sports scores for Android phones, tablets, dual-screen handhelds (AYN Thor, Retroid Pocket Duo), Mac and Windows: 50+ leagues, goal horns, shot maps and win chances.')
EARLY = ("<script>(function(d){var h=d.documentElement;if(!h.lang)h.lang='en';"
         "try{var c=d.createElement('canvas');if(window.WebGLRenderingContext&&(c.getContext('webgl2')||c.getContext('webgl'))){h.classList.add('gl');"
         "setTimeout(function(){if(!h.classList.contains('has3d'))h.classList.remove('gl')},8000)}}catch(e){}})(document)</script>")
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100,500..800'
         '&amp;family=Roboto:wght@400;500;900&amp;family=Roboto+Condensed:wght@700&amp;display=swap">')
LIBS = ''

# FAQ structured data comes straight from the visible FAQ markup, so the two always match
def text(x): return re.sub(r'\s+', ' ', _html.unescape(re.sub(r'<[^>]+>', '', x))).strip()
faq = [{'@type': 'Question', 'name': text(q), 'acceptedAnswer': {'@type': 'Answer', 'text': text(a)}}
       for q, a in re.findall(r'<details[^>]*>\s*<summary>([^<]*)</summary>\s*<p>(.*?)</p>\s*</details>', body, re.S)]
assert len(faq) >= 3, len(faq)
LD = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'SoftwareApplication', '@id': SITE_URL + '#app', 'name': 'ThorSport', 'operatingSystem': 'Android 11+, macOS, Windows',
     'applicationCategory': 'SportsApplication', 'description': DESC, 'url': SITE_URL,
     'downloadUrl': [REPO + '/releases/latest', SITE_URL], 'image': SITE_URL + 'og.png', 'screenshot': SITE_URL + 'og.png',
     'inLanguage': ['en', 'fr'], 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'},
     'author': {'@type': 'Person', 'name': 'CHINW3', 'url': 'https://github.com/CHINW3'}, 'sameAs': [REPO],
     'alternateName': 'ThorSport live scores', 'softwareVersion': '3.83',
     'featureList': ['Live scores for 50+ leagues', 'NHL, NFL, NBA, MLB, MLS, Premier League, F1, PGA Tour, CFL, AFL, rugby, college sports, junior hockey, cricket and esports', 'Goal alerts with real NHL team horns', 'NHL shot map', 'Win-chance graph (Polymarket)', 'Standings and playoff brackets', 'Dual-screen mode for the AYN Thor and Retroid Pocket Duo', 'Mac desktop widget and menu bar score', 'Windows app with a desktop widget and tray score', 'English and French'],
     'keywords': 'live sports scores app, NHL scores, NFL scores, NBA scores, AYN Thor app, Retroid Pocket Duo, dual screen, Android sports app, Mac sports scores, Windows sports scores app, goal horn'},
    {'@type': 'WebSite', '@id': SITE_URL + '#site', 'name': 'ThorSport', 'url': SITE_URL, 'inLanguage': 'en'},
    {'@type': 'FAQPage', '@id': SITE_URL + '#faq', 'mainEntity': faq},
]}
LD_TAG = '<script type="application/ld+json">' + json.dumps(LD, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + '</script>'

def head(title, extra):
    return f"""<title>{title}</title>
{extra}
<meta name="description" content="{DESC}">
<meta name="theme-color" content="#04060c">
{FONTS}
{EARLY}
<style>
{css}
</style>"""
SITE_META = f"""<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="application-name" content="ThorSport">
<link rel="canonical" href="{SITE_URL}">
<link rel="sitemap" type="application/xml" href="{SITE_URL}sitemap.xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ThorSport">
<meta property="og:locale" content="en_US">
<meta property="og:url" content="{SITE_URL}">
<meta property="og:title" content="ThorSport · Every game. Both screens.">
<meta property="og:description" content="{DESC}">
<meta property="og:image" content="{SITE_URL}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="ThorSport on an AYN Thor: a hockey game on the top screen and a GOAL screen on the bottom screen.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="ThorSport · Every game. Both screens.">
<meta name="twitter:description" content="{DESC}">
<meta name="twitter:image" content="{SITE_URL}og.png">
{LD_TAG}"""
FAV = ('<link rel="icon" type="image/png" sizes="96x96" href="favicon.png">\n'
       '<link rel="apple-touch-icon" href="apple-touch-icon.png">')

site = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
{head(TITLE_SITE, SITE_META)}
{FAV}
</head>
<body>
{body}
{LOGO_STYLE}
{LIBS}
<script>
{js}
</script>
<script>if(!document.documentElement.classList.contains('thor-vid')){{var s3=document.createElement('script');s3.src='thor3d.js';document.body.appendChild(s3)}}</script>
</body>
</html>
"""
art = f"""{head('ThorSport', '<meta name="claude:viewport-fit-sides" content="cover">')}
{body}
{LOGO_STYLE}
{LIBS}
<script>window.__TS_ARTIFACT = true;</script>
<script>
{js}
</script>
"""
os.makedirs(os.path.dirname(OUT_SITE), exist_ok=True)
os.makedirs(os.path.dirname(OUT_ART), exist_ok=True)
open(OUT_SITE, 'w', encoding='utf-8').write(site)
open(OUT_ART, 'w', encoding='utf-8').write(art)
today = datetime.date.today().isoformat()
open(os.path.join(os.path.dirname(OUT_SITE), 'sitemap.xml'), 'w').write(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    f'  <url><loc>{SITE_URL}</loc><lastmod>{today}</lastmod></url>\n</urlset>\n')
print('site', len(site.encode()) // 1024, 'KB; artifact', len(art.encode()) // 1024, 'KB; faq', len(faq))
