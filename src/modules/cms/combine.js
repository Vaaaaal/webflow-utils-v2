/**
 * webflow-utils v2 / cms/combine
 * Combine deux (ou plusieurs) collections Webflow en une seule liste,
 * avec tri, limite et pagination optionnels, via custom attributes.
 *
 * Pagination Webflow : si une liste (cible ou source) a la pagination native
 * activée, ses pages suivantes sont chargées (fetch) puis fusionnées. La liste
 * combinée peut ensuite être repaginée côté client (wu-combine-per-page).
 *
 * Usage : voir docs/modules/cms/combine.md
 */
const ATTR_TARGET = 'wu-combine';
const ATTR_SOURCE = 'wu-combine-source';
const ATTR_SORT_VALUE = 'wu-combine-sort-value';
const ATTR_SORT_TYPE = 'wu-combine-sort-type';
const ATTR_SORT_DIR = 'wu-combine-sort-dir';
const ATTR_LIMIT = 'wu-combine-limit';
const ATTR_LOAD = 'wu-combine-load'; // all (défaut) | first
const ATTR_PER_PAGE = 'wu-combine-per-page';
const ATTR_URL = 'wu-combine-url'; // "false" : la page n'est pas écrite dans l'URL
const ATTR_SCROLL = 'wu-combine-scroll'; // "false" : pas de remontée en haut de liste
const ATTR_STATE = 'wu-combine-state'; // posé par le script : loading | done

// Contrôles de pagination (valeur = nom du combo), placés n'importe où dans la page
const ATTR_PREV = 'wu-combine-prev';
const ATTR_NEXT = 'wu-combine-next';
const ATTR_PAGE_BTN = 'wu-combine-page-button';
const ATTR_PAGE_NUM = 'wu-combine-page-number';
const ATTR_CURRENT = 'wu-combine-current';
const ATTR_TOTAL = 'wu-combine-total';
const ATTR_COUNT = 'wu-combine-count';

const CLASS_DISABLED = 'is-disabled';
const CLASS_ACTIVE = 'is-active';
const CLASS_ELLIPSIS = 'is-ellipsis';
const FETCH_CONCURRENCY = 6;
const MAX_WALK = 200; // garde-fou quand le nombre de pages est inconnu

const pending = new WeakMap(); // cible → promesse de traitement (idempotence)
const combos = new Map(); // nom → contrôleur de pagination
let resolveReady;
const ready = new Promise(resolve => (resolveReady = resolve));
let popstateBound = false;

/**
 * Traite les combos présents dans le DOM. Idempotent : une cible déjà traitée
 * (ou en cours) n'est pas retraitée, seuls les nouveaux combos le sont.
 */
function init() {
  const runs = Array.from(document.querySelectorAll(`[${ATTR_TARGET}]`)).map(target => {
    if (!pending.has(target)) {
      pending.set(
        target,
        processCombo(target).catch(err => console.error('[wu] combine : erreur', err))
      );
    }
    return pending.get(target);
  });
  const done = Promise.all(runs).then(() => undefined);
  done.then(resolveReady);
  return done;
}

async function processCombo(target) {
  const name = target.getAttribute(ATTR_TARGET);
  if (!name) return;
  target.setAttribute(ATTR_STATE, 'loading');

  const sortType = target.getAttribute(ATTR_SORT_TYPE); // date | number | string | null
  const sortDir = (target.getAttribute(ATTR_SORT_DIR) || 'asc').toLowerCase();
  const limit = positiveInt(target.getAttribute(ATTR_LIMIT));
  const perPage = positiveInt(target.getAttribute(ATTR_PER_PAGE));
  const loadAll = (target.getAttribute(ATTR_LOAD) || 'all').toLowerCase() !== 'first';

  const esc = CSS.escape(name);
  const targetSel = `[${ATTR_TARGET}="${esc}"]`;
  const sourceSel = `[${ATTR_SOURCE}="${esc}"]`;
  const sources = Array.from(document.querySelectorAll(sourceSel));

  // Un descripteur par liste : de quoi la retrouver dans une page chargée
  // (sélecteur + rang, les custom attributes étant rendus côté serveur).
  const targetList = asList(target);
  const lists = [
    { el: targetList, sel: targetSel, index: 0 },
    ...sources.map((el, i) => ({ el: asList(el), sel: sourceSel, index: i }))
  ];
  lists.forEach(d => {
    d.pag = loadAll ? readPagination(d.el) : null;
    d.pages = new Map(); // n° de page → items
  });

  if (lists.some(d => d.pag)) await loadPages(lists);

  // Items dans l'ordre : cible puis sources, chacune page par page
  let items = [];
  lists.forEach(d => {
    d.pages.set(d.pag ? d.pag.current : 1, directItems(d.el));
    Array.from(d.pages.keys())
      .sort((a, b) => a - b)
      .forEach(n => (items = items.concat(d.pages.get(n))));
  });

  // Conteneur d'items de la cible, absent quand la collection cible est vide
  // (Webflow ne rend alors que .w-dyn-empty).
  let targetItemsWrap = targetList.querySelector(':scope > .w-dyn-items');

  if (items.length === 0) {
    sources.forEach(source => source.remove());
    targetList.style.display = 'none';
    target.setAttribute(ATTR_STATE, 'done');
    return;
  }

  if (!targetItemsWrap) targetItemsWrap = createItemsWrap(targetList, lists);

  // Tri : la direction est appliquée dans le comparateur, les valeurs vides
  // ou invalides restent en fin de liste dans les deux sens. Le tri est stable :
  // à valeurs égales, l'ordre cible → sources (et pages) est conservé.
  if (sortType) {
    const dir = sortDir === 'desc' ? -1 : 1;
    items = items
      .map(el => ({ el, key: sortKey(el.getAttribute(ATTR_SORT_VALUE), sortType) }))
      .sort((a, b) => {
        const ea = a.key === null;
        const eb = b.key === null;
        if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
        return dir * compare(a.key, b.key);
      })
      .map(entry => entry.el);
  }

  if (limit && items.length > limit) {
    items.slice(limit).forEach(el => el.remove());
    items = items.slice(0, limit);
  }

  // Pagination native de la cible : réutilisée (contrôles par défaut) ou retirée
  const nativeNav =
    targetList.querySelector(':scope > .w-pagination-wrapper') ||
    (perPage ? cloneSourceNav(lists) : null);
  const keepNative = perPage && !hasCustomControls(name);
  if (nativeNav && !keepNative && (perPage || lists[0].pag)) nativeNav.remove();

  const ctrl = {
    name,
    target: targetList,
    wrap: targetItemsWrap,
    items,
    perPage: perPage || items.length,
    page: 1,
    totalPages: perPage ? Math.ceil(items.length / perPage) : 1,
    url: perPage && target.getAttribute(ATTR_URL) !== 'false',
    scroll: target.getAttribute(ATTR_SCROLL) !== 'false'
  };
  combos.set(name, ctrl);
  ctrl.controls = perPage ? bindControls(ctrl, keepNative ? nativeNav : null) : null;
  if (ctrl.url) {
    ctrl.page = clampPage(ctrl, positiveInt(new URL(location.href).searchParams.get(urlParam(name))) || 1);
    bindPopstate();
  }

  render(ctrl, { push: false, scroll: false });

  // Les sources ne sont retirées qu'une fois leurs items réinjectés
  sources.forEach(source => source.remove());

  const empty = targetList.querySelector(':scope > .w-dyn-empty');
  if (empty) empty.style.display = 'none';

  target.setAttribute(ATTR_STATE, 'done');
}

/* ------------------------------------------------------------------------ */
/* Chargement des pages Webflow                                             */
/* ------------------------------------------------------------------------ */

// Lit la pagination native d'une liste : paramètre d'URL (?xxxx_page=N),
// page courante et nombre de pages (si "Show page count" est activé).
function readPagination(list) {
  const nav = list.querySelector(':scope > .w-pagination-wrapper');
  if (!nav) return null;

  let param = null;
  for (const a of nav.querySelectorAll('a[href]')) {
    param = pageParamOf(a.getAttribute('href'));
    if (param) break;
  }
  if (!param) return null;

  const current = positiveInt(new URL(location.href).searchParams.get(param)) || 1;
  const count = readPageCount(nav);
  const next = nav.querySelector('a.w-pagination-next[href]');
  const prev = nav.querySelector('a.w-pagination-previous[href]');
  return {
    param,
    current,
    total: count ? count.total : null,
    next: next ? absUrl(next.getAttribute('href')) : null,
    prev: prev ? absUrl(prev.getAttribute('href')) : null
  };
}

async function loadPages(lists) {
  const paged = lists.filter(d => d.pag);
  const known = paged.filter(d => d.pag.total);
  const unknown = paged.filter(d => !d.pag.total);
  const jobs = [];

  // Nombre de pages connu : une requête par n° de page, partagée par toutes
  // les listes (?a_page=2&b_page=2). Webflow rend chaque liste selon son
  // paramètre ; on vérifie quand même la page rendue via .w-page-count.
  const maxTotal = Math.max(0, ...known.map(d => d.pag.total));
  for (let n = 1; n <= maxTotal; n++) {
    const group = known.filter(d => n <= d.pag.total && n !== d.pag.current);
    if (!group.length) continue;
    const url = pageUrl(group.map(d => [d.pag.param, n]));
    jobs.push(
      fetchDoc(url)
        .then(doc =>
          Promise.all(
            group.map(d => {
              const remote = findRemoteList(doc, d);
              const count = remote && readPageCount(remote.querySelector(':scope > .w-pagination-wrapper'));
              if (remote && (!count || count.current === n)) {
                d.pages.set(n, directItems(remote));
                return null;
              }
              // Page non honorée dans la requête groupée : requête dédiée
              return fetchDoc(pageUrl([[d.pag.param, n]])).then(solo => {
                const r = findRemoteList(solo, d);
                if (r) d.pages.set(n, directItems(r));
              });
            })
          )
        )
        .catch(err => console.warn(`[wu] combine : page ${n} non chargée`, err))
    );
  }

  // Nombre de pages inconnu : on suit les liens précédent / suivant
  unknown.forEach(d => {
    if (d.pag.next) jobs.push(walk(d, d.pag.next, 'a.w-pagination-next[href]'));
    if (d.pag.prev) jobs.push(walk(d, d.pag.prev, 'a.w-pagination-previous[href]'));
  });

  await Promise.all(jobs);
}

async function walk(d, href, linkSel) {
  const seen = new Set();
  while (href && !seen.has(href) && seen.size < MAX_WALK) {
    seen.add(href);
    // Webflow peut lier la page 1 sans paramètre
    const n = positiveInt(new URL(href).searchParams.get(d.pag.param)) || 1;
    let remote;
    try {
      remote = findRemoteList(await fetchDoc(href), d);
    } catch (err) {
      console.warn('[wu] combine : page non chargée', href, err);
      return;
    }
    if (!remote || d.pages.has(n) || n === d.pag.current) return;
    d.pages.set(n, directItems(remote));
    const link = remote.querySelector(`:scope > .w-pagination-wrapper ${linkSel}`);
    href = link ? absUrl(link.getAttribute('href')) : null;
  }
}

function findRemoteList(doc, d) {
  const el = doc.querySelectorAll(d.sel)[d.index];
  if (!el) {
    console.warn(`[wu] combine : liste ${d.sel} introuvable dans la page chargée`);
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

/* ------------------------------------------------------------------------ */
/* Pagination côté client                                                   */
/* ------------------------------------------------------------------------ */

function hasCustomControls(name) {
  const esc = CSS.escape(name);
  return !!document.querySelector(
    [ATTR_PREV, ATTR_NEXT, ATTR_PAGE_BTN].map(a => `[${a}="${esc}"]`).join(',')
  );
}

function bindControls(ctrl, nativeNav) {
  const esc = CSS.escape(ctrl.name);
  const all = attr => Array.from(document.querySelectorAll(`[${attr}="${esc}"]`));
  const controls = {
    native: !!nativeNav,
    prev: all(ATTR_PREV),
    next: all(ATTR_NEXT),
    current: all(ATTR_CURRENT),
    total: all(ATTR_TOTAL),
    count: all(ATTR_COUNT),
    pageCount: [],
    buttons: []
  };

  // Pas de contrôles posés dans le Designer : on reprend la pagination native
  // de la cible (son style est conservé), complétée si besoin.
  if (nativeNav) {
    if (!nativeNav.isConnected) ctrl.wrap.after(nativeNav);
    controls.prev = [ensureNavLink(nativeNav, 'previous')];
    controls.next = [ensureNavLink(nativeNav, 'next')];
    controls.pageCount = Array.from(nativeNav.querySelectorAll('.w-page-count'));
  }

  controls.prev.forEach(el => onActivate(el, () => goTo(ctrl.name, ctrl.page - 1)));
  controls.next.forEach(el => onActivate(el, () => goTo(ctrl.name, ctrl.page + 1)));

  // Boutons de page : l'élément posé sert de modèle, cloné pour chaque page
  controls.buttons = all(ATTR_PAGE_BTN).map(tpl => {
    const marker = document.createComment('wu-combine-page-button');
    tpl.before(marker);
    tpl.remove();
    return { tpl, marker, clones: [] };
  });

  return controls;
}

function render(ctrl, { push = true, scroll = true } = {}) {
  const start = (ctrl.page - 1) * ctrl.perPage;
  const visible = ctrl.items.slice(start, start + ctrl.perPage);
  ctrl.wrap.replaceChildren(...visible);

  const c = ctrl.controls;
  if (c) {
    const first = ctrl.page <= 1;
    const last = ctrl.page >= ctrl.totalPages;
    c.prev.forEach(el => setNavState(ctrl, el, first, ctrl.page - 1, c.native));
    c.next.forEach(el => setNavState(ctrl, el, last, ctrl.page + 1, c.native));
    c.current.forEach(el => (el.textContent = ctrl.page));
    c.total.forEach(el => (el.textContent = ctrl.totalPages));
    c.pageCount.forEach(el => {
      el.textContent = `${ctrl.page} / ${ctrl.totalPages}`;
      el.setAttribute('aria-label', `Page ${ctrl.page} of ${ctrl.totalPages}`);
    });
    c.buttons.forEach(b => renderButtons(ctrl, b));
    if (c.native && c.prev[0]) c.prev[0].parentNode.style.display = ctrl.totalPages > 1 ? '' : 'none';
  }
  document
    .querySelectorAll(`[${ATTR_COUNT}="${CSS.escape(ctrl.name)}"]`)
    .forEach(el => (el.textContent = ctrl.items.length));

  if (push && ctrl.url) {
    const url = new URL(location.href);
    if (ctrl.page > 1) url.searchParams.set(urlParam(ctrl.name), ctrl.page);
    else url.searchParams.delete(urlParam(ctrl.name));
    history.pushState({ wuCombine: ctrl.name }, '', url);
  }

  if (scroll && ctrl.scroll && ctrl.target.getBoundingClientRect().top < 0) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ctrl.target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  ctrl.target.dispatchEvent(
    new CustomEvent('wu-combine:render', {
      bubbles: true,
      detail: {
        name: ctrl.name,
        page: ctrl.page,
        totalPages: ctrl.totalPages,
        perPage: ctrl.perPage,
        total: ctrl.items.length,
        items: visible
      }
    })
  );
}

function renderButtons(ctrl, b) {
  b.clones.forEach(el => el.remove());
  b.clones = pageRange(ctrl.page, ctrl.totalPages).map(n => {
    const el = b.tpl.cloneNode(true);
    el.removeAttribute(ATTR_PAGE_BTN);
    const label = el.querySelector(`[${ATTR_PAGE_NUM}]`) || el;
    if (n === null) {
      label.textContent = '…';
      el.classList.add(CLASS_ELLIPSIS);
      el.setAttribute('aria-hidden', 'true');
      el.removeAttribute('href');
      return el;
    }
    label.textContent = n;
    el.setAttribute('aria-label', `Page ${n}`);
    if (n === ctrl.page) {
      el.classList.add(CLASS_ACTIVE);
      el.setAttribute('aria-current', 'page');
    }
    if (el.tagName === 'A') {
      if (ctrl.url) el.setAttribute('href', pageHref(ctrl.name, n));
      else el.removeAttribute('href');
    }
    if (el.tagName !== 'A' && el.tagName !== 'BUTTON') {
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
    }
    onActivate(el, () => goTo(ctrl.name, n));
    return el;
  });
  b.marker.after(...b.clones);
}

// 1 … 4 5 6 … 12 : toujours la première, la dernière et les voisines
function pageRange(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  let from = Math.max(2, current - 1);
  let to = Math.min(total - 1, current + 1);
  if (current <= 4) {
    from = 2;
    to = 5;
  } else if (current >= total - 3) {
    from = total - 4;
    to = total - 1;
  }
  const out = [1];
  if (from > 2) out.push(null);
  for (let n = from; n <= to; n++) out.push(n);
  if (to < total - 1) out.push(null);
  out.push(total);
  return out;
}

function setNavState(ctrl, el, disabled, target, native) {
  if (native) {
    // Comme Webflow : le bouton absent sur la première / dernière page
    el.style.display = disabled ? 'none' : '';
  } else {
    el.classList.toggle(CLASS_DISABLED, disabled);
  }
  if (disabled) el.setAttribute('aria-disabled', 'true');
  else el.removeAttribute('aria-disabled');
  if (el.tagName === 'A') {
    if (!disabled && ctrl.url) el.setAttribute('href', pageHref(ctrl.name, target));
    else el.removeAttribute('href');
  }
}

function ensureNavLink(nav, kind) {
  const existing = nav.querySelector(`:scope > .w-pagination-${kind}`);
  if (existing) return existing;
  // Webflow ne rend pas "Previous" en page 1 (ni "Next" en dernière page)
  const a = document.createElement('a');
  a.className = `w-pagination-${kind}`;
  a.setAttribute('aria-label', kind === 'next' ? 'Next Page' : 'Previous Page');
  const label = document.createElement('div');
  label.className = 'w-inline-block';
  label.textContent = kind === 'next' ? 'Next' : 'Previous';
  a.appendChild(label);
  // Reprend les classes perso du bouton existant (style du Designer)
  const other = nav.querySelector(':scope > a[class*="w-pagination-"]');
  if (other) other.classList.forEach(cls => cls.startsWith('w-pagination-') || a.classList.add(cls));
  if (kind === 'next') nav.appendChild(a);
  else nav.prepend(a);
  return a;
}

function cloneSourceNav(lists) {
  for (const d of lists.slice(1)) {
    const nav = d.el.querySelector(':scope > .w-pagination-wrapper');
    if (nav) return nav.cloneNode(true);
  }
  const nav = document.createElement('div');
  nav.className = 'w-pagination-wrapper';
  nav.setAttribute('role', 'navigation');
  nav.setAttribute('aria-label', 'List');
  return nav;
}

function onActivate(el, fn) {
  el.addEventListener('click', e => {
    // Ctrl/Cmd + clic : laisser le navigateur ouvrir l'URL de page
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
    e.preventDefault();
    if (el.getAttribute('aria-disabled') !== 'true') fn();
  });
  if (el.tagName !== 'A' && el.tagName !== 'BUTTON') {
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (el.getAttribute('aria-disabled') !== 'true') fn();
      }
    });
  }
}

function goTo(name, page) {
  const ctrl = combos.get(name);
  if (!ctrl) return;
  const next = clampPage(ctrl, page);
  if (next === ctrl.page) return;
  ctrl.page = next;
  render(ctrl);
}

function bindPopstate() {
  if (popstateBound) return;
  popstateBound = true;
  window.addEventListener('popstate', () => {
    const params = new URL(location.href).searchParams;
    combos.forEach(ctrl => {
      if (!ctrl.url) return;
      const page = clampPage(ctrl, positiveInt(params.get(urlParam(ctrl.name))) || 1);
      if (page === ctrl.page) return;
      ctrl.page = page;
      render(ctrl, { push: false, scroll: false });
    });
  });
}

function clampPage(ctrl, page) {
  return Math.min(Math.max(1, page), Math.max(1, ctrl.totalPages));
}

function urlParam(name) {
  return `${name}_page`;
}

function pageHref(name, page) {
  const url = new URL(location.href);
  if (page > 1) url.searchParams.set(urlParam(name), page);
  else url.searchParams.delete(urlParam(name));
  return url.pathname + url.search + url.hash;
}

/* ------------------------------------------------------------------------ */
/* Utilitaires                                                              */
/* ------------------------------------------------------------------------ */

// L'attribut est normalement sur le Collection List Wrapper (.w-dyn-list),
// mais on accepte aussi la Collection List (.w-dyn-items).
function asList(el) {
  return el.classList.contains('w-dyn-items') && el.parentElement ? el.parentElement : el;
}

// Items de premier niveau uniquement (pas ceux des collections imbriquées)
function directItems(list) {
  const wrap = list.querySelector(':scope > .w-dyn-items');
  return wrap ? Array.from(wrap.querySelectorAll(':scope > .w-dyn-item')) : [];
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

function positiveInt(raw) {
  const n = parseInt(raw, 10);
  return n > 0 ? n : null;
}

function createItemsWrap(targetList, lists) {
  let model = null;
  for (const d of lists.slice(1)) {
    model = d.el.querySelector(':scope > .w-dyn-items');
    if (model) break;
  }

  const wrap = document.createElement('div');
  wrap.setAttribute('role', 'list');
  wrap.className = model ? model.className : 'w-dyn-items';

  const empty = targetList.querySelector(':scope > .w-dyn-empty');
  if (empty) empty.before(wrap);
  else targetList.prepend(wrap);
  return wrap;
}

// Valeur de tri normalisée, ou null si vide / invalide (classée en fin de liste)
function sortKey(raw, type) {
  if (raw == null) return null;
  const value = raw.trim();
  if (value === '') return null;

  if (type === 'date') {
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : time;
  }
  if (type === 'number') {
    const num = parseFloat(value);
    return Number.isNaN(num) ? null : num;
  }
  return value; // string (par défaut)
}

function compare(a, b) {
  if (typeof a === 'number') return a - b;
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

export default {
  key: 'combine',
  api: { init, ready, goTo },
  init
};
