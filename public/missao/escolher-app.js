/*
 * Escolher a app Missão: Web App, Android (APK) ou iPhone.
 * Partilhado pelas landings estáticas (/ricardogarcia, /rubenpereira, ...).
 * Uso: <script src="/missao/escolher-app.js" defer></script>
 *      e qualquer elemento com data-missao-app abre o seletor.
 * Língua: data-missao-lang no elemento, ou <html lang>. PT por omissão.
 * API: window.MissaoApp.abrir('pt'|'fr'|'en')
 */
(function () {
  if (window.MissaoApp) return;
  var WEB = '/ricardogarcia/app';
  var APK = '/downloads/missao.apk';
  var T = {
    pt: {
      t: 'Escolhe como queres a app Missão', s: 'É grátis nas três versões. A tua conta e o teu progresso são os mesmos em todas.',
      web: 'Web App', webS: 'Abre já no browser, sem instalar nada. Funciona em computador, Android e iPhone.', webC: 'Abrir a Web App',
      apk: 'Android (APK)', apkS: 'Instala o ficheiro no telemóvel Android. Se o Android pedir, autoriza a instalação a partir do browser.', apkC: 'Descarregar o APK',
      ios: 'iPhone (iOS)', iosS: 'Abre a app no Safari, toca em Partilhar e depois em «Adicionar ao ecrã principal». Fica com ícone, como uma app.', iosC: 'Abrir no Safari',
      rec: 'Recomendado para ti', fechar: 'Fechar'
    },
    fr: {
      t: 'Choisis comment avoir l’app Mission', s: 'Gratuite dans les trois versions. Ton compte et ta progression sont les mêmes partout.',
      web: 'Web App', webS: 'S’ouvre tout de suite dans le navigateur, sans rien installer. Ordinateur, Android et iPhone.', webC: 'Ouvrir la Web App',
      apk: 'Android (APK)', apkS: 'Installe le fichier sur ton téléphone Android. Si Android le demande, autorise l’installation depuis le navigateur.', apkC: 'Télécharger l’APK',
      ios: 'iPhone (iOS)', iosS: 'Ouvre l’app dans Safari, touche Partager puis « Sur l’écran d’accueil ». Elle aura son icône, comme une app.', iosC: 'Ouvrir dans Safari',
      rec: 'Recommandé pour toi', fechar: 'Fermer'
    },
    en: {
      t: 'Choose how you want the Mission app', s: 'Free in all three versions. Your account and progress are the same everywhere.',
      web: 'Web App', webS: 'Opens right away in the browser, nothing to install. Works on computer, Android and iPhone.', webC: 'Open the Web App',
      apk: 'Android (APK)', apkS: 'Install the file on your Android phone. If Android asks, allow installs from the browser.', apkC: 'Download the APK',
      ios: 'iPhone (iOS)', iosS: 'Open the app in Safari, tap Share and then “Add to Home Screen”. It gets its own icon, like an app.', iosC: 'Open in Safari',
      rec: 'Recommended for you', fechar: 'Close'
    }
  };
  var ua = navigator.userAgent || '';
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var android = /Android/i.test(ua);
  var css = '' +
    '.mapp{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(5,4,3,.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}' +
    '.mapp.on{display:flex}' +
    '.mapp-c{width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:22px;padding:24px;background:#13100B;border:1px solid rgba(233,196,106,.45);box-shadow:0 40px 90px -30px rgba(0,0,0,.9);color:#F5EFE0;font:15px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;position:relative}' +
    '.mapp-c h2{margin:0 36px 6px 0;font:800 21px/1.25 Manrope,Inter,sans-serif;color:#E9C46A;text-transform:none;letter-spacing:normal;text-align:left}' +
    '.mapp-c>p{margin:0 0 18px;color:#B8AE96;font-size:14px}' +
    '.mapp-x{position:absolute;top:14px;right:14px;width:34px;height:34px;border-radius:50%;border:1px solid rgba(233,196,106,.45);background:transparent;color:#E9C46A;font-size:18px;cursor:pointer}' +
    '.mapp-o{display:grid;gap:12px}' +
    '.mapp-i{display:grid;grid-template-columns:44px 1fr;gap:6px 14px;align-items:start;padding:16px;border-radius:16px;border:1px solid rgba(210,166,60,.22);background:rgba(255,255,255,.02)}' +
    '.mapp-i.rec{border-color:#D2A63C;background:rgba(210,166,60,.08)}' +
    '.mapp-i svg{width:44px;height:44px;grid-row:span 3;padding:10px;border-radius:12px;background:rgba(210,166,60,.14);stroke:#E9C46A;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;box-sizing:border-box}' +
    '.mapp-i b{font:700 16px Manrope,Inter,sans-serif}' +
    '.mapp-i em{display:inline-block;white-space:nowrap;font-style:normal;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#140F05;background:#E9C46A;border-radius:999px;padding:2px 8px;margin-left:8px;vertical-align:2px}' +
    '.mapp-i span{color:#B8AE96;font-size:13.5px}' +
    '.mapp-i a{justify-self:start;margin-top:6px;display:inline-flex;align-items:center;gap:8px;text-decoration:none;font:700 14px Manrope,Inter,sans-serif;padding:11px 16px;border-radius:12px;color:#F5EFE0;border:1px solid rgba(233,196,106,.55)}' +
    '.mapp-i.rec a{color:#140F05;border:0;background:linear-gradient(180deg,#E9C46A,#D2A63C)}' +
    'body.mapp-preso{overflow:hidden}';
  var I = {
    web: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>',
    apk: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7v7M9 11.5l3 3 3-3M10 18.5h4"/></svg>',
    ios: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 15V7M9 9.5l3-3 3 3M10 18.5h4"/></svg>'
  };
  var raiz = null, ultimo = null;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function lingua(l) { l = (l || document.documentElement.lang || 'pt').slice(0, 2).toLowerCase(); return T[l] ? l : 'pt'; }
  function montar() {
    if (raiz) return;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    raiz = document.createElement('div'); raiz.className = 'mapp'; raiz.setAttribute('role', 'dialog'); raiz.setAttribute('aria-modal', 'true');
    raiz.addEventListener('click', function (e) { if (e.target === raiz || e.target.closest('.mapp-x')) fechar(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && raiz.classList.contains('on')) fechar(); });
    document.body.appendChild(raiz);
  }
  function opcao(k, D, href, extra, rec) {
    return '<div class="mapp-i' + (rec ? ' rec' : '') + '">' + I[k] +
      '<b>' + esc(D[k]) + (rec ? '<em>' + esc(D.rec) + '</em>' : '') + '</b>' +
      '<span>' + esc(D[k + 'S']) + '</span>' +
      '<a href="' + href + '"' + extra + ' data-mapp="' + k + '">' + esc(D[k + 'C']) + '</a></div>';
  }
  function abrir(l, origem) {
    montar();
    var D = T[lingua(l)];
    var web = WEB + (origem ? '?utm_source=' + encodeURIComponent(origem) : '');
    var ordem = ios ? ['ios', 'web', 'apk'] : android ? ['apk', 'web', 'ios'] : ['web', 'apk', 'ios'];
    var html = { web: opcao('web', D, web, '', !ios && !android), apk: opcao('apk', D, APK, ' download', android), ios: opcao('ios', D, web, '', ios) };
    raiz.setAttribute('aria-label', D.t);
    raiz.innerHTML = '<div class="mapp-c"><button class="mapp-x" type="button" aria-label="' + esc(D.fechar) + '">×</button>' +
      '<h2>' + esc(D.t) + '</h2><p>' + esc(D.s) + '</p><div class="mapp-o">' + ordem.map(function (k) { return html[k]; }).join('') + '</div></div>';
    ultimo = document.activeElement;
    raiz.classList.add('on'); document.body.classList.add('mapp-preso');
    var b = raiz.querySelector('.mapp-i.rec a') || raiz.querySelector('.mapp-i a'); if (b) b.focus();
  }
  function fechar() {
    if (!raiz) return;
    raiz.classList.remove('on'); document.body.classList.remove('mapp-preso');
    if (ultimo && ultimo.focus) ultimo.focus();
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-missao-app]');
    if (!a) return;
    e.preventDefault();
    abrir(a.getAttribute('data-missao-lang'), a.getAttribute('data-missao-app') || location.pathname.replace(/\//g, '') || 'site');
  });
  window.MissaoApp = { abrir: abrir, fechar: fechar };
})();
