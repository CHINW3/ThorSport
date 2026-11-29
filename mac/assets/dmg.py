# dmgbuild settings: the installer window (background, icon spots, Applications shortcut).
# Used by .github/workflows/mac.yml:  dmgbuild -s mac/assets/dmg.py -D app=... -D bg=... ThorSport out.dmg
import os.path
app = defines['app']
files = [app]
symlinks = {'Applications': '/Applications'}
icon_locations = {os.path.basename(app): (170, 235), 'Applications': (490, 235)}
background = defines['bg']
window_rect = ((200, 140), (660, 450))   # 420 of content + the title bar
default_view = 'icon-view'
icon_size = 128
text_size = 13
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
format = 'UDZO'
