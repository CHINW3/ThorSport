// English / French. T('key') or T('key', n) for "{n}".
(function () {
  const FR = {
    'My teams': 'Mes équipes', 'Today': "Aujourd'hui", 'Yesterday': 'Hier', 'Tomorrow': 'Demain', 'This week': 'Cette semaine',
    'SCORES': 'POINTAGES', 'STANDINGS': 'CLASSEMENT', 'Live now': 'En direct', 'Upcoming': 'À venir', 'Final': 'Final',
    'Loading…': 'Chargement…', 'Offline?': 'Hors ligne?', 'Could not load this league. Check your connection.': 'Impossible de charger cette ligue. Vérifie ta connexion.',
    'No games {n}': 'Aucun match {n}', 'None of your teams play {n}': 'Aucune de tes équipes ne joue {n}', 'No teams yet': 'Aucune équipe',
    'Click the ★ next to a team to follow it.': "Clique sur l'★ à côté d'une équipe pour la suivre.", 'Use ‹ › to look at another day.': 'Utilise ‹ › pour voir un autre jour.',
    'No standings': 'Pas de classement', 'This league has no table right now.': "Cette ligue n'a pas de classement en ce moment.",
    'Settings': 'Réglages', 'Back': 'Retour', 'Alerts on': 'Alertes activées', 'Alerts off': 'Alertes désactivées',
    '← → day · T today · R refresh · ↑ ↓ league': '← → jour · T aujourd\'hui · R actualiser · ↑ ↓ ligue',
    'Welcome to ThorSport': 'Bienvenue dans ThorSport', 'Pick your language': 'Choisis ta langue', 'What do you follow?': 'Tu suis quoi?',
    'You can change this later in Settings.': 'Tu peux changer ça plus tard dans les Réglages.', 'Next': 'Suivant', 'Start': 'Commencer', 'Pick at least one.': 'Choisis-en au moins un.',
    'Language': 'Langue', 'Goal alerts': 'Alertes de but', 'Goal alerts for the teams you follow (★)': 'Alertes de but pour les équipes que tu suis (★)',
    'Horn': 'Klaxon', 'Team horn (NHL)': "Klaxon de l'équipe (LNH)", 'Classic horn': 'Klaxon classique', 'No sound': 'Aucun son',
    'Full-screen goal animation': 'Animation de but plein écran', 'Mac notifications': 'Notifications Mac', 'Try it': 'Essayer',
    'Leagues': 'Ligues', 'Show': 'Afficher', 'Hide all': 'Tout cacher', 'Show all': 'Tout afficher', 'Updates': 'Mises à jour',
    'Check now': 'Vérifier', 'You have the latest version.': 'Tu as la dernière version.', 'Checking…': 'Vérification…',
    'A new version of ThorSport is out.': 'Une nouvelle version de ThorSport est sortie.', 'Download': 'Télécharger', 'Later': 'Plus tard',
    'Run the welcome setup again': "Refaire l'accueil", 'About': 'À propos', 'Could not check (offline?).': 'Vérification impossible (hors ligne?).',
    'GOAL!': 'BUT!', 'SCORE!': 'ILS MARQUENT!', '{n} scored!': '{n} marque!', 'Team stats': "Statistiques d'équipe", 'Top players': 'Meilleurs joueurs',
    'Scoring': 'Pointage', 'Win chance': 'Chances de gagner', 'Shot map': 'Carte des tirs', 'Goal': 'But', 'Shot': 'Tir', 'Missed': 'Raté',
    'Polymarket': 'Polymarket', 'bookmakers': 'parieurs', 'ESPN model': 'modèle ESPN', 'Kills': 'Éliminations', 'gold': 'or', 'min': 'min',
    'Goals': 'Buts', 'No details for this game yet.': 'Pas encore de détails pour ce match.', 'Start of game': 'Début du match', 'Now': 'Maintenant', 'Last 24 h': 'Dernières 24 h',
    'Follow': 'Suivre', 'Following': 'Suivi', 'Last race': 'Dernière course', 'This weekend': 'Cette fin de semaine',
    'Update now': 'Mettre à jour', 'Downloading the update…': 'Téléchargement de la mise à jour…', 'Restarting ThorSport…': 'Redémarrage de ThorSport…',
    'Could not update by itself. Download it instead:': 'Mise à jour automatique impossible. Télécharge-la plutôt :',
    'Pick your favourite teams': 'Choisis tes équipes favorites', 'Search': 'Rechercher', 'You can also tap ★ on any game later.': 'Tu pourras aussi toucher ★ sur un match plus tard.',
    'Scores': 'Pointages', 'Standings': 'Classement',
    'Widget & menu bar': 'Widget et barre des menus', 'Desktop widget with your teams': 'Widget sur le bureau avec tes équipes',
    'Keep the widget above other windows': 'Garder le widget au-dessus des fenêtres', 'Score in the menu bar': 'Pointage dans la barre des menus',
    'The widget and the menu bar show the teams you follow (★).': 'Le widget et la barre des menus montrent les équipes que tu suis (★).',
    'Click a league to show or hide it in the sidebar.': 'Clique sur une ligue pour l’afficher ou la cacher dans la barre latérale.',
    'When your team scores': 'Quand ton équipe marque', 'Animation + horn': 'Animation + klaxon', 'Horn only': 'Klaxon seulement', 'Menu bar flash only': 'Clignote dans la barre des menus seulement',
    'The animation only shows while ThorSport is the window you are using, never over a call or another app. Quiet mode in the menu bar silences everything.': "L'animation s'affiche seulement quand ThorSport est la fenêtre active, jamais par-dessus un appel ou une autre app. Le mode silencieux dans la barre des menus coupe tout.",
    'Anonymous usage count (once a day, nothing personal)': "Compte d'usage anonyme (une fois par jour, rien de personnel)",
    'Win chance (bookmakers)': 'Chances de gagner (parieurs)',
    // Windows wording (see OS below)
    'Windows notifications': 'Notifications Windows', 'Taskbar flash only': 'Clignote dans la barre des tâches seulement',
    'The animation only shows while ThorSport is the window you are using, never over a call or another app. Quiet mode in the tray menu silences everything.': "L'animation s'affiche seulement quand ThorSport est la fenêtre active, jamais par-dessus un appel ou une autre app. Le mode silencieux dans le menu de la zone de notification coupe tout.",
    'Widget & tray': 'Widget et zone de notification', 'Score in the system tray': 'Pointage dans la zone de notification (près de l’horloge)',
    'The widget and the tray show the teams you follow (★).': 'Le widget et la zone de notification montrent les équipes que tu suis (★).',
  };
  const lang = () => { try { return JSON.parse(localStorage.getItem('lang')) || ((navigator.language || 'en').startsWith('fr') ? 'fr' : 'en'); } catch (e) { return 'en'; } };
  window.T = (k, n) => { const s = (lang() === 'fr' && FR[k]) || k; return n === undefined ? s : s.replace('{n}', n); };
  window.T.lang = lang;
  // Mac or Windows: the html gets a "win" class on Windows (fonts, title bar), and OS() swaps the Mac words for Windows ones
  const WIN = !!(window.api && window.api.platform === 'win32');
  if (WIN) document.documentElement.classList.add('win');
  const WINTXT = {
    'Mac notifications': 'Windows notifications', 'Menu bar flash only': 'Taskbar flash only',
    'The animation only shows while ThorSport is the window you are using, never over a call or another app. Quiet mode in the menu bar silences everything.': 'The animation only shows while ThorSport is the window you are using, never over a call or another app. Quiet mode in the tray menu silences everything.',
    'Widget & menu bar': 'Widget & tray', 'Score in the menu bar': 'Score in the system tray',
    'The widget and the menu bar show the teams you follow (★).': 'The widget and the tray show the teams you follow (★).',
  };
  window.OS = (k) => (WIN && WINTXT[k]) || k;
  window.OS.win = WIN;
})();
