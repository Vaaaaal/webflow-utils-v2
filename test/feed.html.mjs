// Page de test de cms/feed + cms/insert, rendue par scripts/serve.mjs.
// Émule le rendu serveur de Webflow : chaque Collection List lit son propre
// paramètre ?xxxx_page=N et rend sa page + sa pagination native.
//   npm run serve  →  http://localhost:4173/test/feed.html

const DAY = 86400000;
const BASE = Date.UTC(2026, 0, 1);
const iso = k => new Date(BASE + k * DAY).toISOString().slice(0, 10);
const range = n => Array.from({ length: n }, (_, i) => i + 1);
const TOPICS = ['Financement bancaire', 'Équipe dirigeante', 'Pilotage', 'Croissance externe'];
const CATS = ['Trésorerie', 'Gouvernance', 'Stratégie'];

const BLOG = range(23).map(i => ({
  name: `B${i}`, titre: `Article ${i} : ${TOPICS[i % 4]}`, extrait: `Extrait de l'article ${i}`,
  date: iso(2 * i), cat: CATS[i % 3]
}));
const LIVRES = range(12).map(i => ({
  name: `L${i}`, titre: `Livre blanc ${i} : ${TOPICS[(i + 1) % 4]}`, extrait: `Guide ${i}`, date: iso(2 * i + 1), cat: CATS[(i + 1) % 3]
}));
const CAS = [
  { name: 'C1', titre: 'Cas client 1 : PME industrielle', extrait: 'Mission DAF', date: iso(60), cat: 'Stratégie' },
  { name: 'C2', titre: 'Cas client 2 : ETI', extrait: 'Mission', date: iso(0), cat: 'Trésorerie' },
  { name: 'C3', titre: 'Cas client 3 : start-up', extrait: 'Mission', date: '', cat: '' },
  { name: 'C4', titre: 'Cas client 4 : groupe', extrait: 'Mission', date: iso(30), cat: 'Gouvernance' }
];
const M = range(7).map(i => ({ name: `M${i}`, titre: `M${i}` }));
const N = range(5).map(i => ({ name: `N${i}`, titre: `N${i}` }));
const I = range(10).map(i => ({ name: `I${i}`, titre: `I${i}` }));

const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function card(it) {
  return `<div role="listitem" class="w-dyn-item card">
    ${it.date !== undefined ? `<span wu-feed-field="date" wu-feed-field-value="${it.date}"></span>` : ''}
    <h3 wu-feed-field="titre">${it.titre}</h3>
    ${it.extrait ? `<p wu-feed-field="extrait">${it.extrait}</p>` : ''}
    ${it.cat !== undefined ? `<span wu-feed-field="categorie" style="display:none">${it.cat}</span>` : ''}
    <script>var notSearched = "pilotage-dans-un-script";</script>
    <b class="name">${it.name}</b>
  </div>`;
}

function list(url, { id, attrs, items, perPage, param, showCount }) {
  const total = perPage ? Math.ceil(items.length / perPage) : 1;
  const page = perPage ? Math.min(Math.max(1, parseInt(url.searchParams.get(param), 10) || 1), total) : 1;
  const shown = perPage ? items.slice((page - 1) * perPage, page * perPage) : items;
  let nav = '';
  if (perPage && total > 1) {
    nav = `<div role="navigation" aria-label="List" class="w-pagination-wrapper">`;
    if (page > 1) nav += `<a href="?${param}=${page - 1}" class="w-pagination-previous"><div class="w-inline-block">Previous</div></a>`;
    if (showCount) nav += `<div class="w-page-count">${page} / ${total}</div>`;
    if (page < total) nav += `<a href="?${param}=${page + 1}" class="w-pagination-next"><div class="w-inline-block">Next</div></a>`;
    nav += `</div>`;
  }
  return `<div class="w-dyn-list" id="${id}" ${attrs}><div role="list" class="w-dyn-items grid">${shown.map(card).join('')}</div>${nav}</div>`;
}

export default function render(url) {
  const all = [...BLOG, ...LIVRES, ...CAS].map((it, i) => ({ ...it, i }));
  const order = all
    .slice()
    .sort((a, b) => {
      if (!a.date || !b.date) return !a.date === !b.date ? a.i - b.i : !a.date ? 1 : -1;
      return b.date.localeCompare(a.date) || a.i - b.i;
    })
    .map(it => it.name);
  const searchable = it => norm([it.titre, it.extrait, it.cat].join(' '));
  const expected = {
    order,
    tresorerie: order.filter(n => searchable(all.find(it => it.name === n)).includes('tresorerie')),
    financement: order.filter(n => searchable(all.find(it => it.name === n)).includes('financement')),
    ticket: ['C1', 'C2']
  };

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>webflow-utils v2 — test cms/feed + cms/insert</title>
  <style>
    html:not(.wf-design-mode) [wu-feed-source] { display: none; }
    html:not(.wf-design-mode) [wu-feed][wu-feed-state="loading"] { opacity: 0; }
    html:not(.wf-design-mode) [wu-feed-empty]:not(.is-active),
    html:not(.wf-design-mode) [wu-feed-loader]:not(.is-active) { display: none; }
    html:not(.wf-design-mode) [wu-feed-search-clear]:not(.is-active) { display: none; }
    html:not(.wf-design-mode) [wu-insert]:not([wu-insert-state="placed"]) { display: none; }
    body { font-family: system-ui, sans-serif; max-width: 860px; margin: 2rem auto; padding: 0 16px; line-height: 1.4; }
    section { border: 1px solid #ddd; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
    h2 { font-size: 1rem; margin: 0 0 .5rem; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .card { border: 1px solid #ccc; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
    .card h3 { font-size: 12px; margin: 0; font-weight: 500; }
    .card p { margin: 0; color: #777; }
    .cta { grid-column: 1 / -1; background: #0b2a5b; color: #fff; padding: 8px; border-radius: 4px; }
    .btn { border: 1px solid #888; padding: 2px 10px; border-radius: 4px; cursor: pointer; background: #f6f6f6; color: inherit; text-decoration: none; }
    .btn.is-active { background: #222; color: #fff; }
    .btn.is-disabled { opacity: .3; pointer-events: none; }
    .btn.is-ellipsis { border-color: transparent; background: none; }
    .row { display: flex; gap: 6px; align-items: center; margin: 8px 0; flex-wrap: wrap; }
    #results li.ok::marker { content: '✅ '; } #results li.ko::marker { content: '❌ '; }
    #results { font-size: 13px; }
  </style>
</head>
<body>
  <header id="hdr" style="position:fixed;top:0;left:0;right:0;height:60px;background:#fffd;z-index:9">header</header>
  <h1 style="margin-top:80px">cms/feed + cms/insert</h1>
  <ol id="results"></ol>

  <section>
    <h2>1. res : blog (23, 10/page, page count) + livres (12, 5/page, sans page count) + cas (4) — tri date desc, 6/page, recherche, CTA après 3</h2>
    <div class="w-form" id="anchor" wu-feed-scroll-anchor="res">
      <form id="search-form" class="row">
        <input id="q" type="text" placeholder="Rechercher…"
               wu-feed-search="res" wu-feed-search-debounce="80" wu-feed-search-fields="titre,extrait,categorie" wu-feed-search-fuzzy="auto">
        <span id="clear" wu-feed-search-clear="res">✕</span>
        <input type="submit" value="OK" class="btn">
      </form>
    </div>
    <div class="row"><span wu-feed-results="res">–</span> résultats sur <span wu-feed-total="res">–</span></div>
    ${list(url, { id: 'res', attrs: 'wu-feed="res" wu-feed-label="Blog" wu-feed-sort-field="date" wu-feed-sort-type="date" wu-feed-sort-dir="desc" wu-feed-per-page="6" wu-insert-list="res"', items: BLOG, perPage: 10, param: 'b10g_page', showCount: true })}
    ${list(url, { id: 'liv', attrs: 'wu-feed-source="res" wu-feed-label="Livres blancs"', items: LIVRES, perPage: 5, param: 'l1v_page', showCount: false })}
    ${list(url, { id: 'cas', attrs: 'wu-feed-source="res" wu-feed-label="Cas clients"', items: CAS })}
    <div id="empty" wu-feed-empty="res">Aucun résultat pour « <span wu-feed-query="res"></span> »</div>
    <div class="row" id="pagin" wu-feed-pagination="res">
      <a href="#" class="btn" wu-feed-prev="res">←</a>
      <a href="#" class="btn" wu-feed-page-button="res">1</a>
      <a href="#" class="btn" wu-feed-next="res">→</a>
      <span>Page <span wu-feed-current="res"></span> / <span wu-feed-pages="res"></span></span>
    </div>
    <div class="cta" id="cta" wu-insert="res" wu-insert-position="3" wu-insert-fallback="end">Parlons de votre besoin</div>
  </section>

  <section>
    <h2>2. mor : M (7) + N (5) — load more par 4, CTA répété tous les 2</h2>
    ${list(url, { id: 'mor', attrs: 'wu-feed="mor" wu-feed-mode="more" wu-feed-per-page="4" wu-insert-list="mor"', items: M })}
    ${list(url, { id: 'n', attrs: 'wu-feed-source="mor"', items: N })}
    <div class="row"><a href="#" id="more" class="btn" wu-feed-more="mor">Voir plus</a> <span wu-feed-shown="mor"></span> / <span wu-feed-results="mor"></span></div>
    <div class="cta" wu-insert="mor" wu-insert-position="2" wu-insert-repeat="true">Pub</div>
  </section>

  <div style="height: 1500px"></div>
  <section>
    <h2>3. inf : I (10) — défilement infini par 3</h2>
    ${list(url, { id: 'inf', attrs: 'wu-feed="inf" wu-feed-mode="infinite" wu-feed-per-page="3" wu-feed-infinite-offset="0"', items: I })}
  </section>
  <div style="height: 300px"></div>

  <script>window.EXPECTED = ${JSON.stringify(expected)};</script>
  <script async type="module" src="/dist/wu.js" wu-feed wu-insert></script>
  <script>
    // Simule le gestionnaire de formulaires de Webflow : ne doit jamais recevoir le submit
    window.WF_SUBMITTED = false;
    document.addEventListener('submit', function () { window.WF_SUBMITTED = true; });
    var booted = {};
    document.addEventListener('wu:ready', function (e) {
      booted[e.detail.key] = true;
      if (booted.feed && booted.insert) check().catch(function (err) { report('exception : ' + err.stack, false); done(); });
    });
    function report(label, ok) {
      var li = document.createElement('li'); li.className = ok ? 'ok' : 'ko'; li.textContent = label;
      document.getElementById('results').appendChild(li);
    }
    function done() { document.title = 'DONE ' + document.querySelectorAll('#results .ko').length + ' KO'; }
    var $ = function (s) { return document.querySelector(s); };
    function wrap(id) { return $('#' + id + ' > .w-dyn-items'); }
    function names(id) { return Array.from(wrap(id).querySelectorAll(':scope > .w-dyn-item .name')).map(function (e) { return e.textContent; }); }
    function seq(id) { return Array.from(wrap(id).children).map(function (c) { return c.classList.contains('cta') ? '[CTA]' : c.querySelector('.name').textContent; }); }
    function wait(ms) { return new Promise(function (r) { setTimeout(r, ms || 40); }); }
    function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
    function fetches() { return performance.getEntriesByType('resource').filter(function (r) { return r.name.indexOf('feed.html?') > -1; }).length; }
    function type(v) { var q = $('#q'); q.value = v; q.dispatchEvent(new Event('input', { bubbles: true })); return wait(160); }
    var X = window.EXPECTED;
    var CTA = null;
    var startPage = parseInt(new URL(location.href).searchParams.get('res_page'), 10) || 1;

    async function check() {
      await wait(60);
      var got;
      CTA = $('#cta');
      report('requêtes : ' + fetches() + ' (attendu 4 : blog 2→3 groupées, livres 2→3 par liens)', fetches() === 4);
      report('total 39 (obtenu ' + $('[wu-feed-total="res"]').textContent + ')', $('[wu-feed-total="res"]').textContent === '39');
      var from = (startPage - 1) * 6;
      got = names('res');
      if (!new URL(location.href).searchParams.get('res_q')) report('page ' + startPage + ' = ' + X.order.slice(from, from + 6).join(',') + ' (obtenu ' + got.join(',') + ')', eq(got, X.order.slice(from, from + 6)));
      report('sources retirées, état ready', !$('[wu-feed-source]') && $('#res').getAttribute('wu-feed-state') === 'ready');
      got = seq('res');
      report('CTA après le 3e item (obtenu ' + got.join(',') + ')', got[3] === '[CTA]');
      report('CTA placed + role listitem', CTA.getAttribute('wu-insert-state') === 'placed' && CTA.getAttribute('role') === 'listitem');
      if (!new URL(location.href).searchParams.get('res_q')) report('empty masqué, clear masqué', !$('#empty').classList.contains('is-active') && getComputedStyle($('#empty')).display === 'none' && getComputedStyle($('#clear')).display === 'none');
      var startQ = new URL(location.href).searchParams.get('res_q');
      if (startQ) {
        report('arrivée avec res_q=' + startQ + ' : champ rempli, ' + $('[wu-feed-results="res"]').textContent + ' résultats, clear actif', $('#q').value === startQ && $('[wu-feed-results="res"]').textContent === '4' && $('#clear').classList.contains('is-active'));
        done(); return;
      }
      if (startPage !== 1) { done(); return; }

      var buttons = Array.from(document.querySelectorAll('.row .btn[aria-label^="Page"], .row .btn.is-ellipsis')).map(function (b) { return b.textContent; });
      report('plusieurs pages → bloc pagination visible', getComputedStyle($('#pagin')).display !== 'none');
      report('numéros page 1/7 → 1 2 … 7 (obtenu ' + buttons.join(' ') + ')', buttons.join(' ') === '1 2 … 7');
      $('[wu-feed-next="res"]').click(); await wait();
      got = names('res');
      report('suivant → page 2 (obtenu ' + got.join(',') + ')', eq(got, X.order.slice(6, 12)));
      report('CTA toujours après le 3e item en page 2', seq('res')[3] === '[CTA]');
      report('URL res_page=2', new URL(location.href).searchParams.get('res_page') === '2');
      $('#res').style.display = 'contents';
      window.scrollTo(0, window.scrollY + $('#res').parentElement.getBoundingClientRect().bottom); await wait(50);
      // défilement doux forcé en immédiat : une fenêtre en arrière-plan ne joue pas les animations
      var nativeScrollTo = window.scrollTo;
      window.scrollTo = function (o) { return nativeScrollTo.call(window, typeof o === 'object' ? Object.assign({}, o, { behavior: 'auto' }) : o); };
      $('[wu-feed-prev="res"]').click(); await wait(100);
      window.scrollTo = nativeScrollTo;
      var top = $('#anchor').getBoundingClientRect().top;
      report('remonte à l’ancre wu-feed-scroll-anchor, sous le header fixe (top ' + Math.round(top) + ')', top >= 55 && top <= 65);
      $('#res').style.display = '';
      $('[wu-feed-next="res"]').click(); await wait();

      await type('tresorerie');
      got = names('res');
      report('recherche "tresorerie" (champ masqué, sans accent) → ' + X.tresorerie.length + ' résultats, page 1 (obtenu ' + $('[wu-feed-results="res"]').textContent + ')', $('[wu-feed-results="res"]').textContent == X.tresorerie.length && eq(got, X.tresorerie.slice(0, 6)));
      report('URL res_q=tresorerie, page retirée', new URL(location.href).searchParams.get('res_q') === 'tresorerie' && !new URL(location.href).searchParams.get('res_page'));
      report('clear visible (is-active)', $('#clear').classList.contains('is-active') && getComputedStyle($('#clear')).display !== 'none');

      await type('FINANCEMENT');
      var exact = $('[wu-feed-results="res"]').textContent;
      await type('finacement');
      report('fuzzy "finacement" = "FINANCEMENT" (' + X.financement.length + ' ; obtenu ' + exact + ' / ' + $('[wu-feed-results="res"]').textContent + ')', exact == X.financement.length && $('[wu-feed-results="res"]').textContent == exact);

      await type('pilotage-dans');
      report('texte des <script> ignoré', $('[wu-feed-results="res"]').textContent === '0');

      await type('zzqqww');
      report('aucun résultat → bloc pagination masqué (display none)', getComputedStyle($('#pagin')).display === 'none');
      report('aucun résultat → empty actif, liste vide, CTA masqué', $('#empty').classList.contains('is-active') && getComputedStyle($('#empty')).display !== 'none' && names('res').length === 0 && CTA.getAttribute('wu-insert-state') === 'hidden');
      report('wu-feed-query = zzqqww', $('[wu-feed-query="res"]').textContent === 'zzqqww');

      await type('cas client');
      got = seq('res');
      report('1 page de résultats → bloc pagination masqué', getComputedStyle($('#pagin')).display === 'none');
      report('"cas client" → 4 résultats, CTA après le 3e (obtenu ' + got.join(',') + ')', names('res').length === 4 && got[3] === '[CTA]');
      await type('mission daf');
      got = seq('res');
      report('"mission daf" → C1 seul, CTA en fin (fallback end) (obtenu ' + got.join(',') + ')', eq(got, ['C1', '[CTA]']));

      await type('a');
      report('1 caractère (< min 2) → tout le flux', $('[wu-feed-results="res"]').textContent === '39');

      $('#q').value = 'ETI';
      $('#search-form').requestSubmit(); await wait();
      report('submit du formulaire : recherche lancée, Webflow non prévenu', names('res').join() === 'C2' && window.WF_SUBMITTED === false);

      $('#clear').click(); await wait();
      report('clear : champ vidé, 39 résultats, focus sur le champ', $('#q').value === '' && $('[wu-feed-results="res"]').textContent === '39' && document.activeElement === $('#q'));

      await type('livre');
      $('#q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait();
      report('Échap vide la recherche', $('#q').value === '' && $('[wu-feed-results="res"]').textContent === '39');

      // load more + CTA répété
      got = seq('mor');
      report('more : 4 items, CTA après 2 et 4 (obtenu ' + got.join(',') + ')', eq(got, ['M1', 'M2', '[CTA]', 'M3', 'M4', '[CTA]']));
      $('#more').click(); await wait();
      got = seq('mor');
      report('more → 8 items, 4 CTA (obtenu ' + got.join(',') + ')', names('mor').length === 8 && got.filter(function (x) { return x === '[CTA]'; }).length === 4 && $('[wu-feed-shown="mor"]').textContent === '8');
      $('#more').click(); await wait();
      report('more → 12 items, bouton masqué', names('mor').length === 12 && getComputedStyle($('#more')).display === 'none');

      // infinite
      report('infinite : 3 items au départ (hors écran)', names('inf').length === 3);
      window.scrollTo(0, document.body.scrollHeight);
      for (var t = 0; t < 30 && names('inf').length < 10; t++) await wait(100);
      report('infinite : 10 items après défilement (obtenu ' + names('inf').length + ')', names('inf').length === 10);

      // idempotence
      var before = document.querySelectorAll('.w-dyn-item, .cta').length, req = fetches();
      await window.WU.feed.init(); window.WU.insert.init(); await wait();
      report('init() relancés : rien en double', document.querySelectorAll('.w-dyn-item, .cta').length === before && fetches() === req);
      report('API get().state', window.WU.feed.get('res').state.total === 39);
      done();
    }
  </script>
</body>
</html>`;
}
