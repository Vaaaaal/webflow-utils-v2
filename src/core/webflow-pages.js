/**
 * webflow-utils v2 / core/webflow-pages
 *
 * Chargement des pages d'une Collection List paginée nativement par Webflow.
 * Chaque liste a son propre paramètre d'URL (?xxxx_page=N) ; on récupère le
 * HTML des autres pages et on en extrait les items de la même liste.
 *
 * Une liste est décrite par { el, sel, index } : l'élément dans la page, et
 * de quoi la retrouver dans une page chargée (sélecteur d'attribut + rang,
 * les custom attributes étant rendus côté serveur).
 */
const FETCH_CONCURRENCY = 6;
const MAX_WALK = 200; // garde-fou quand le nombre de pages est inconnu

/** Collection List Wrapper d'un élément (accepte aussi la Collection List). */
export function asList(el) {
  return el.classList.contains('w-dyn-items') && el.parentElement ? el.parentElement : el;
}

/** Items de premier niveau d'une liste (pas ceux des collections imbriquées). */
export function directItems(list) {
  const wrap = list.querySelector(':scope > .w-dyn-items');
  return wrap ? Array.from(wrap.querySelectorAll(':scope > .w-dyn-item')) : [];
}

/** Pagination native d'une liste : paramètre, page courante, nombre de pages. */
export function readPagination(list) {
  const nav = list.querySelector(':scope > .w-pagination-wrapper');
  if (!nav) return null;

  let param = null;
  for (const a of nav.querySelectorAll('a[href]')) {
    param = pageParamOf(a.getAttribute('href'));
    if (param) break;
  }
  if (!param) return null;

  const count = readPageCount(nav);
  const next = nav.querySelector('a.w-pagination-next[href]');
  const prev = nav.querySelector('a.w-pagination-previous[href]');
  return {
    param,
    current: positiveInt(new URL(location.href).searchParams.get(param)) || 1,
    total: count ? count.total : null,
    next: next ? absUrl(next.getAttribute('href')) : null,
    prev: prev ? absUrl(prev.getAttribute('href')) : null
  };
}

/**
 * Charge toutes les pages des listes paginées. Remplit d.pages (n° → items)
 * pour chaque descripteur ; la page déjà rendue n'y figure pas.
 */
export async function loadPages(lists, tag = '[wu]') {
  lists.forEach(d => {
    d.pag = d.pag === undefined ? readPagination(d.el) : d.pag;
    d.pages = d.pages || new Map();
  });
  const paged = lists.filter(d => d.pag);
  const known = paged.filter(d => d.pag.total);
  const unknown = paged.filter(d => !d.pag.total);
  const jobs = [];

  // Nombre de pages connu : une requête par n° de page, partagée par toutes
  // les listes (?a_page=2&b_page=2). On vérifie la page rendue via
  // .w-page-count ; si elle ne correspond pas, requête dédiée.
  const maxTotal = Math.max(0, ...known.map(d => d.pag.total));
  for (let n = 1; n <= maxTotal; n++) {
    const group = known.filter(d => n <= d.pag.total && n !== d.pag.current);
    if (!group.length) continue;
    jobs.push(
      fetchDoc(pageUrl(group.map(d => [d.pag.param, n])))
        .then(doc =>
          Promise.all(
            group.map(d => {
              const remote = findRemoteList(doc, d, tag);
              const count = remote && readPageCount(remote.querySelector(':scope > .w-pagination-wrapper'));
              if (remote && (!count || count.current === n)) {
                d.pages.set(n, directItems(remote));
                return null;
              }
              return fetchDoc(pageUrl([[d.pag.param, n]])).then(solo => {
                const r = findRemoteList(solo, d, tag);
                if (r) d.pages.set(n, directItems(r));
              });
            })
          )
        )
        .catch(err => console.warn(`${tag} : page ${n} non chargée`, err))
    );
  }

  // Nombre de pages inconnu : on suit les liens précédent / suivant
  unknown.forEach(d => {
    if (d.pag.next) jobs.push(walk(d, d.pag.next, 'a.w-pagination-next[href]', tag));
    if (d.pag.prev) jobs.push(walk(d, d.pag.prev, 'a.w-pagination-previous[href]', tag));
  });

  await Promise.all(jobs);
}

/** Items d'une liste dans l'ordre des pages (page rendue comprise). */
export function orderedItems(d) {
  const pages = new Map(d.pages || []);
  pages.set(d.pag ? d.pag.current : 1, directItems(d.el));
  return Array.from(pages.keys())
    .sort((a, b) => a - b)
    .flatMap(n => pages.get(n));
}

async function walk(d, href, linkSel, tag) {
  const seen = new Set();
  while (href && !seen.has(href) && seen.size < MAX_WALK) {
    seen.add(href);
    // Webflow peut lier la page 1 sans paramètre
    const n = positiveInt(new URL(href).searchParams.get(d.pag.param)) || 1;
    let remote;
    try {
      remote = findRemoteList(await fetchDoc(href), d, tag);
    } catch (err) {
      console.warn(`${tag} : page non chargée`, href, err);
      return;
    }
    if (!remote || d.pages.has(n) || n === d.pag.current) return;
    d.pages.set(n, directItems(remote));
    const link = remote.querySelector(`:scope > .w-pagination-wrapper ${linkSel}`);
    href = link ? absUrl(link.getAttribute('href')) : null;
  }
}

function findRemoteList(doc, d, tag) {
  const el = doc.querySelectorAll(d.sel)[d.index];
  if (!el) {
    console.warn(`${tag} : liste ${d.sel} introuvable dans la page chargée`);
    return null;
  }
  return asList(el);
}

// Requêtes limitées en parallèle et mises en cache (une URL = une requête)
const docCache = new Map();
let active = 0;
const queue = [];

function fetchDoc(url) {
  if (!docCache.has(url)) {
    const job = new Promise((resolve, reject) => {
      queue.push(() =>
        fetch(url, { credentials: 'same-origin' })
          .then(res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.text();
          })
          .then(html => resolve(new DOMParser().parseFromString(html, 'text/html')), reject)
      );
      pump();
    });
    job.catch(() => docCache.delete(url));
    docCache.set(url, job);
  }
  return docCache.get(url);
}

function pump() {
  while (active < FETCH_CONCURRENCY && queue.length) {
    active++;
    queue
      .shift()()
      .finally(() => {
        active--;
        pump();
      });
  }
}

function readPageCount(nav) {
  const el = nav && nav.querySelector('.w-page-count');
  const m = el && el.textContent.match(/(\d+)\s*\/\s*(\d+)/);
  return m ? { current: parseInt(m[1], 10), total: parseInt(m[2], 10) } : null;
}

function pageParamOf(href) {
  try {
    for (const key of new URL(href, location.href).searchParams.keys()) {
      if (/_page$/.test(key)) return key;
    }
  } catch (_) {
    /* href invalide */
  }
  return null;
}

function pageUrl(pairs) {
  const url = new URL(location.pathname, location.origin);
  pairs.forEach(([param, n]) => url.searchParams.set(param, n));
  return url.href;
}

function absUrl(href) {
  return new URL(href, location.href).href;
}

export function positiveInt(raw) {
  const n = parseInt(raw, 10);
  return n > 0 ? n : null;
}
