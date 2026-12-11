// Page de test de cms/combine avec pagination, rendue par scripts/serve.mjs.
// Émule le rendu serveur de Webflow : chaque Collection List lit son propre
// paramètre ?xxxx_page=N et rend sa page + sa pagination native.
//   npm run serve  →  http://localhost:4173/test/combine-pagination.html

const DAY = 86400000;
const BASE = Date.UTC(2026, 0, 1);
const iso = k => new Date(BASE + k * DAY).toISOString().slice(0, 10);
const range = n => Array.from({ length: n }, (_, i) => i + 1);

// Collections (date = clé de tri)
const A = range(23).map(i => ({ name: `A${i}`, date: iso(2 * i) }));
const B = range(12).map(i => ({ name: `B${i}`, date: iso(2 * i + 1) }));
const C = [
  { name: 'C1', date: iso(100) },
  { name: 'C2', date: iso(0) },
  { name: 'C3', date: '' }
];
const D = range(4).map(i => ({ name: `D${i}` }));
const E = range(7).map(i => ({ name: `E${i}` }));
const F = range(5).map(i => ({ name: `F${i}` }));
const G = range(2).map(i => ({ name: `G${i}` }));

function list(url, { id, attrs, items, perPage, param, showCount }) {
  const total = perPage ? Math.ceil(items.length / perPage) : 1;
  const page = perPage ? Math.min(Math.max(1, parseInt(url.searchParams.get(param), 10) || 1), total) : 1;
  const shown = perPage ? items.slice((page - 1) * perPage, page * perPage) : items;
  const html = shown
    .map(
      it =>
        `<div role="listitem" class="w-dyn-item card"${'date' in it ? ` wu-combine-sort-value="${it.date}"` : ''}>${it.name}</div>`
    )
    .join('');
  let nav = '';
  if (perPage && total > 1) {
    nav = `<div role="navigation" aria-label="List" class="w-pagination-wrapper pagination">`;
    if (page > 1) nav += `<a href="?${param}=${page - 1}" aria-label="Previous Page" class="w-pagination-previous pagination-btn"><div class="w-inline-block">Previous</div></a>`;
    if (showCount) nav += `<div aria-label="Page ${page} of ${total}" role="heading" class="w-page-count">${page} / ${total}</div>`;
    if (page < total) nav += `<a href="?${param}=${page + 1}" aria-label="Next Page" class="w-pagination-next pagination-btn"><div class="w-inline-block">Next</div></a>`;
    nav += `</div>`;
  }
  return `<div class="w-dyn-list" id="${id}" ${attrs}><div role="list" class="w-dyn-items grid">${html}</div>${nav}</div>`;
}

export default function render(url) {
  const expectedNews = [...A, ...B, ...C]
    .map((it, i) => ({ ...it, i }))
    .sort((a, b) => {
      if (!a.date || !b.date) return !a.date === !b.date ? a.i - b.i : !a.date ? 1 : -1;
      return b.date.localeCompare(a.date) || a.i - b.i;
    })
    .map(it => it.name);

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>webflow-utils v2 — test cms/combine + pagination</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 760px; margin: 2rem auto; padding: 0 16px; line-height: 1.5; }
    section { border: 1px solid #ddd; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
    h2 { font-size: 1rem; margin: 0 0 .5rem; }
    .grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
    .card { border: 1px solid #ccc; padding: 4px 8px; border-radius: 4px; text-align: center; }
    .pagination { display: flex; gap: 8px; align-items: center; margin-top: 8px; }
    .pagination-btn, .btn { border: 1px solid #888; padding: 2px 10px; border-radius: 4px; cursor: pointer; background: #f6f6f6; color: inherit; text-decoration: none; }
    .btn.is-active { background: #222; color: #fff; }
    .btn.is-disabled { opacity: .3; pointer-events: none; }
    .btn.is-ellipsis { border-color: transparent; background: none; }
    .controls { display: flex; gap: 6px; align-items: center; margin-top: 8px; flex-wrap: wrap; }
    [wu-combine-source] { display: none; }
    #results li.ok::marker { content: '✅ '; } #results li.ko::marker { content: '❌ '; }
  </style>
</head>
<body>
  <h1>cms/combine — pagination</h1>
  <ol id="results"></ol>

  <section>
    <h2>1. news : A (23, 5/page, page count) + B (12, 5/page, sans page count) + C (3) — tri date desc, 6/page, contrôles perso</h2>
    ${list(url, { id: 'a', attrs: 'wu-combine="news" wu-combine-sort-type="date" wu-combine-sort-dir="desc" wu-combine-per-page="6"', items: A, perPage: 5, param: 'a1b2_page', showCount: true })}
    ${list(url, { id: 'b', attrs: 'wu-combine-source="news"', items: B, perPage: 5, param: 'c3d4_page', showCount: false })}
    ${list(url, { id: 'c', attrs: 'wu-combine-source="news"', items: C })}
    <div class="controls">
      <a href="#" class="btn" wu-combine-prev="news">←</a>
      <a href="#" class="btn" wu-combine-page-button="news">1</a>
      <a href="#" class="btn" wu-combine-next="news">→</a>
      <span>Page <span wu-combine-current="news">–</span> / <span wu-combine-total="news">–</span> · <span wu-combine-count="news">–</span> items</span>
    </div>
  </section>

  <section>
    <h2>2. feed : D (4, 3/page) + E (7) — sans tri, 4/page, pagination native de la cible reprise</h2>
    ${list(url, { id: 'd', attrs: 'wu-combine="feed" wu-combine-per-page="4"', items: D, perPage: 3, param: 'e5f6_page', showCount: true })}
    ${list(url, { id: 'e', attrs: 'wu-combine-source="feed"', items: E })}
  </section>

  <section>
    <h2>3. first : F (5, 2/page) + G (2) — wu-combine-load="first", pas de repagination</h2>
    ${list(url, { id: 'f', attrs: 'wu-combine="first" wu-combine-load="first"', items: F, perPage: 2, param: 'g7h8_page', showCount: true })}
    ${list(url, { id: 'g', attrs: 'wu-combine-source="first"', items: G })}
  </section>

  <script>window.EXPECTED_NEWS = ${JSON.stringify(expectedNews)};</script>
  <script async type="module" src="/dist/wu.js" wu-combine></script>
  <script>
    var renders = [];
    document.addEventListener('wu-combine:render', function (e) { renders.push(e.detail.name + ':' + e.detail.page); });
    document.addEventListener('wu:ready', function (e) {
      if (e.detail.key === 'combine') check().catch(function (err) { report('exception : ' + err, false); done(); });
    });
    function report(label, ok) {
      var li = document.createElement('li'); li.className = ok ? 'ok' : 'ko'; li.textContent = label;
      document.getElementById('results').appendChild(li);
    }
    function done() { document.title = 'DONE ' + document.querySelectorAll('#results .ko').length + ' KO'; }
    function names(id) { return Array.from(document.querySelectorAll('#' + id + ' .w-dyn-item')).map(function (e) { return e.textContent; }); }
    function fetches() { return performance.getEntriesByType('resource').filter(function (r) { return r.name.indexOf('combine-pagination.html?') > -1; }).length; }
    function tick() { return new Promise(function (r) { setTimeout(r, 30); }); }
    function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
    var $ = function (s) { return document.querySelector(s); };
    var startPage = parseInt(new URL(location.href).searchParams.get('news_page'), 10) || 1;

    async function check() {
      var X = window.EXPECTED_NEWS, got;
      var reqs = fetches();
      report('requêtes de pages : ' + reqs + ' (attendu 7 : A 2→5 groupées, B 2→3 en suivant les liens, D 2)', reqs === 7);

      got = names('a');
      var from = (startPage - 1) * 6;
      report('news : page ' + startPage + ' = ' + X.slice(from, from + 6).join(',') + ' (obtenu ' + got.join(',') + ')', eq(got, X.slice(from, from + 6)));
      report('news : compteurs page ' + startPage + ' / 7 · 38 items', $('[wu-combine-current="news"]').textContent == startPage && $('[wu-combine-total="news"]').textContent === '7' && $('[wu-combine-count="news"]').textContent === '38');
      report('news : pagination native de A retirée', !$('#a .w-pagination-wrapper'));
      report('sources retirées du DOM', !$('[wu-combine-source]'));
      report('état wu-combine-state="done"', $('#a').getAttribute('wu-combine-state') === 'done');

      if (startPage === 1) {
        var buttons = Array.from(document.querySelectorAll('.controls .btn:not([wu-combine-prev]):not([wu-combine-next])')).map(function (b) { return b.textContent; });
        report('boutons de page 1 → 1 2 3 4 5 6 7, 7 pages, sans ellipse (obtenu ' + buttons.join(' ') + ')', buttons.join(' ') === '1 2 3 4 5 6 7');
        report('précédent désactivé en page 1', $('[wu-combine-prev="news"]').classList.contains('is-disabled'));

        $('[wu-combine-next="news"]').click(); await tick();
        report('suivant → page 2 (obtenu ' + names('a').join(',') + ')', eq(names('a'), X.slice(6, 12)));
        report('URL ?news_page=2', new URL(location.href).searchParams.get('news_page') === '2');

        Array.from(document.querySelectorAll('.controls .btn')).filter(function (b) { return b.textContent === '7'; })[0].click(); await tick();
        got = names('a');
        report('bouton 7 → 2 derniers items, C3 (date vide) en dernier (obtenu ' + got.join(',') + ')', eq(got, X.slice(36)) && got[got.length - 1] === 'C3');
        report('suivant désactivé en dernière page', $('[wu-combine-next="news"]').classList.contains('is-disabled'));
        var active = $('.controls .btn.is-active');
        report('bouton actif = 7 avec aria-current', !!active && active.textContent === '7' && active.getAttribute('aria-current') === 'page');

        history.back(); await new Promise(function (r) { setTimeout(r, 150); });
        report('retour navigateur → page 2 (obtenu ' + names('a').join(',') + ')', eq(names('a'), X.slice(6, 12)));
      }

      // feed : pagination native reprise
      var nav = $('#d .w-pagination-wrapper');
      report('feed : 4 items en page 1 (obtenu ' + names('d').join(',') + ')', eq(names('d'), ['D1', 'D2', 'D3', 'D4']));
      report('feed : nav native reprise, compteur 1 / 3, précédent masqué', !!nav && nav.querySelector('.w-page-count').textContent === '1 / 3' && nav.querySelector('.w-pagination-previous').style.display === 'none');
      nav.querySelector('.w-pagination-next').click(); await tick();
      report('feed : suivant → E1..E4 (obtenu ' + names('d').join(',') + ')', eq(names('d'), ['E1', 'E2', 'E3', 'E4']));
      report('feed : précédent affiché, classes perso reprises', nav.querySelector('.w-pagination-previous').style.display === '' && nav.querySelector('.w-pagination-previous').classList.contains('pagination-btn'));

      // first : pas de chargement, pagination native conservée
      report('first : F1 F2 G1 G2 (obtenu ' + names('f').join(',') + ')', eq(names('f'), ['F1', 'F2', 'G1', 'G2']));
      report('first : pagination native conservée', $('#f .w-pagination-next').getAttribute('href') === '?g7h8_page=2');

      // idempotence
      var before = fetches(), count = document.querySelectorAll('.w-dyn-item').length;
      await window.WU.combine.init();
      report('init() relancé : aucun item ni requête en plus', fetches() === before && document.querySelectorAll('.w-dyn-item').length === count);
      report('WU.combine.ready résolu', await Promise.race([window.WU.combine.ready.then(function () { return true; }), tick().then(function () { return false; })]));
      done();
    }
  </script>
</body>
</html>`;
}
