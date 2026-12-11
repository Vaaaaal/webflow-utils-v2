/**
 * webflow-utils v2 / cms/feed
 * Flux de contenus à partir d'une ou plusieurs Collection Lists : chargement
 * de toutes leurs pages Webflow, fusion, tri, recherche, puis affichage en
 * pagination, load more, défilement infini ou en une fois.
 *
 * Pipeline : charger → fusionner → trier → rechercher → afficher
 *
 * Usage : voir docs/modules/cms/feed.md
 */
import { asList, loadPages, orderedItems, positiveInt } from '../../core/webflow-pages.js';

const P = 'wu-feed';
const ATTR = {
  target: P,
  source: `${P}-source`,
  label: `${P}-label`,
  load: `${P}-load`,
  sortField: `${P}-sort-field`,
  sortType: `${P}-sort-type`,
  sortDir: `${P}-sort-dir`,
  limit: `${P}-limit`,
  mode: `${P}-mode`,
  perPage: `${P}-per-page`,
  siblings: `${P}-page-siblings`,
  boundary: `${P}-page-boundary`,
  infiniteOffset: `${P}-infinite-offset`,
  url: `${P}-url`,
  scroll: `${P}-scroll`,
  scrollAnchor: `${P}-scroll-anchor`,
  scrollOffset: `${P}-scroll-offset`,
  state: `${P}-state`,
  field: `${P}-field`,
  fieldValue: `${P}-field-value`,
  search: `${P}-search`,
  searchTrigger: `${P}-search-trigger`,
  searchDebounce: `${P}-search-debounce`,
  searchMin: `${P}-search-min`,
  searchFields: `${P}-search-fields`,
  searchFuzzy: `${P}-search-fuzzy`,
  searchSubmit: `${P}-search-submit`,
  searchClear: `${P}-search-clear`,
  results: `${P}-results`,
  total: `${P}-total`,
  shown: `${P}-shown`,
  query: `${P}-query`,
  empty: `${P}-empty`,
  loader: `${P}-loader`,
  prev: `${P}-prev`,
  next: `${P}-next`,
  pageButton: `${P}-page-button`,
  pageNumber: `${P}-page-number`,
  current: `${P}-current`,
  pages: `${P}-pages`,
  pagination: `${P}-pagination`,
  more: `${P}-more`
};
const CLASS_ACTIVE = 'is-active';
const CLASS_DISABLED = 'is-disabled';
const CLASS_ELLIPSIS = 'is-ellipsis';
const TAG = '[wu] feed';

const pending = new WeakMap(); // cible → promesse de traitement (idempotence)
const feeds = new Map(); // nom → contrôleur
let resolveReady;
const ready = new Promise(resolve => (resolveReady = resolve));
let globalsBound = false;

/* ------------------------------------------------------------------------ */
/* Démarrage                                                                */
/* ------------------------------------------------------------------------ */

function init() {
  bindGlobals();
  const runs = Array.from(document.querySelectorAll(`[${ATTR.target}]`)).map(target => {
    if (!pending.has(target)) {
      pending.set(target, setup(target).catch(err => console.error(`${TAG} : erreur`, err)));
    }
    return pending.get(target);
  });
  const done = Promise.all(runs).then(() => undefined);
  done.then(resolveReady);
  return done;
}

async function setup(target) {
  const name = target.getAttribute(ATTR.target);
  if (!name) return;
  const sel = attrSel(name);
  const list = asList(target);
  target.setAttribute(ATTR.state, 'loading');
  toggleActive(all(ATTR.loader, name), true);

  // 1. Charger
  const sources = Array.from(document.querySelectorAll(sel(ATTR.source)));
  const lists = [
    { el: list, sel: sel(ATTR.target), index: 0, label: target.getAttribute(ATTR.label) },
    ...sources.map((el, i) => ({ el: asList(el), sel: sel(ATTR.source), index: i, label: el.getAttribute(ATTR.label) }))
  ];
  const loadAll = (target.getAttribute(ATTR.load) || 'all').toLowerCase() !== 'first';
  if (!loadAll) lists.forEach(d => (d.pag = null));
  await loadPages(lists, TAG);

  // 2. Fusionner
  let entries = [];
  lists.forEach(d => {
    orderedItems(d).forEach(el => entries.push(makeEntry(el, d.label)));
  });

  // 3. Trier (stable ; valeurs vides / invalides toujours en fin de liste)
  const sortField = target.getAttribute(ATTR.sortField);
  if (sortField) {
    const type = (target.getAttribute(ATTR.sortType) || 'string').toLowerCase();
    const dir = (target.getAttribute(ATTR.sortDir) || 'asc').toLowerCase() === 'desc' ? -1 : 1;
    let missing = 0;
    entries = entries
      .map(e => {
        const values = e.fields.get(sortField);
        if (!values) missing++;
        return { e, key: sortKey(values && values[0], type) };
      })
      .sort((a, b) => {
        const ea = a.key === null;
        const eb = b.key === null;
        if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
        return dir * compare(a.key, b.key);
      })
      .map(x => x.e);
    if (missing === entries.length && entries.length) {
      console.warn(`${TAG} : champ de tri "${sortField}" absent de toutes les cartes`);
    }
  }

  const limit = positiveInt(target.getAttribute(ATTR.limit));
  if (limit && entries.length > limit) {
    entries.slice(limit).forEach(e => e.el.remove());
    entries = entries.slice(0, limit);
  }

  // Conteneur d'items de la cible (créé si la cible est vide)
  let wrap = list.querySelector(':scope > .w-dyn-items');
  if (!wrap) wrap = createItemsWrap(list, lists);
  const webflowEmpty = list.querySelector(':scope > .w-dyn-empty');
  if (webflowEmpty) webflowEmpty.style.display = 'none';

  // Réglages d'affichage
  const perPage = positiveInt(target.getAttribute(ATTR.perPage));
  let mode = (target.getAttribute(ATTR.mode) || (perPage ? 'pagination' : 'all')).toLowerCase();
  if (!['pagination', 'more', 'infinite', 'all'].includes(mode)) mode = perPage ? 'pagination' : 'all';
  if (mode !== 'all' && !perPage) {
    console.warn(`${TAG} : mode "${mode}" sans ${ATTR.perPage} — tout est affiché`);
    mode = 'all';
  }

  const ctrl = {
    name,
    target,
    list,
    wrap,
    entries,
    filtered: entries,
    mode,
    perPage: perPage || entries.length || 1,
    siblings: nonNegInt(target.getAttribute(ATTR.siblings), 1),
    boundary: nonNegInt(target.getAttribute(ATTR.boundary), 1),
    infiniteOffset: nonNegInt(target.getAttribute(ATTR.infiniteOffset), 400),
    url: target.getAttribute(ATTR.url) !== 'false',
    scroll: target.getAttribute(ATTR.scroll) !== 'false',
    page: 1,
    shown: 0,
    query: '',
    searchCfg: null,
    rendered: []
  };
  feeds.set(name, ctrl);

  // Pagination native : reprise comme contrôles, ou retirée
  const nativeNav =
    list.querySelector(':scope > .w-pagination-wrapper') || (mode === 'pagination' ? cloneSourceNav(lists) : null);
  const keepNative = mode === 'pagination' && !hasCustomControls(name);
  if (nativeNav && !keepNative) nativeNav.remove();
  ctrl.controls = bindControls(ctrl, keepNative ? nativeNav : null);
  bindSearch(ctrl);
  if (mode === 'infinite') bindInfinite(ctrl);

  // État initial depuis l'URL
  readUrlState(ctrl);
  applyQuery(ctrl, ctrl.query, { force: true, keepPage: true });
  render(ctrl, { scroll: false });

  sources.forEach(source => source.remove());
  if (!entries.length) list.style.display = 'none';

  toggleActive(all(ATTR.loader, name), false);
  target.setAttribute(ATTR.state, 'ready');
}

/* ------------------------------------------------------------------------ */
/* Cartes : champs et texte                                                 */
/* ------------------------------------------------------------------------ */

function makeEntry(el, label) {
  const fields = new Map();
  const nodes = el.matches(`[${ATTR.field}]`) ? [el] : [];
  el.querySelectorAll(`[${ATTR.field}]`).forEach(n => nodes.push(n));
  nodes.forEach(n => {
    const key = n.getAttribute(ATTR.field).trim();
    if (!key) return;
    const raw = n.hasAttribute(ATTR.fieldValue) ? n.getAttribute(ATTR.fieldValue) : textOf(n);
    const value = raw.replace(/\s+/g, ' ').trim();
    if (!fields.has(key)) fields.set(key, []);
    fields.get(key).push(value);
  });
  if (label) fields.set('source', [label]);
  return { el, fields, index: new Map() };
}

// Texte lu dans le DOM (éléments masqués compris), sans script / style
function textOf(root) {
  let out = '';
  const walker = (root.ownerDocument || document).createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentNode && node.parentNode.nodeName;
    if (parent === 'SCRIPT' || parent === 'STYLE' || parent === 'NOSCRIPT') continue;
    out += node.data + ' ';
  }
  return out;
}

// Texte normalisé d'une carte pour une liste de champs (mis en cache)
function searchText(entry, fields) {
  const key = fields ? fields.join(',') : '*';
  if (!entry.index.has(key)) {
    const text = fields
      ? fields.flatMap(f => entry.fields.get(f) || []).join(' ')
      : textOf(entry.el);
    entry.index.set(key, normalize(text));
  }
  return entry.index.get(key);
}

function normalize(str) {
  return String(str)
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/* ------------------------------------------------------------------------ */
/* Recherche                                                                */
/* ------------------------------------------------------------------------ */

function readSearchCfg(input) {
  const fields = (input.getAttribute(ATTR.searchFields) || '')
    .split(',')
    .map(f => f.trim())
    .filter(Boolean);
  const fuzzyRaw = (input.getAttribute(ATTR.searchFuzzy) || '').trim().toLowerCase();
  let fuzzy = null;
  if (fuzzyRaw === 'auto' || fuzzyRaw === 'true') fuzzy = 'auto';
  else if (positiveInt(fuzzyRaw)) fuzzy = positiveInt(fuzzyRaw);
  const trigger = (input.getAttribute(ATTR.searchTrigger) || 'both').toLowerCase();
  return {
    trigger: ['input', 'submit', 'both'].includes(trigger) ? trigger : 'both',
    debounce: nonNegInt(input.getAttribute(ATTR.searchDebounce), 300),
    min: nonNegInt(input.getAttribute(ATTR.searchMin), 2),
    fields: fields.length ? fields : null,
    fuzzy
  };
}

function bindSearch(ctrl) {
  const inputs = all(ATTR.search, ctrl.name);
  ctrl.inputs = inputs;
  if (inputs.length) ctrl.searchCfg = readSearchCfg(inputs[0]);

  inputs.forEach(input => {
    const cfg = readSearchCfg(input);
    let timer = null;
    input.addEventListener('input', () => {
      syncInputs(ctrl, input.value, input);
      updateClear(ctrl);
      if (cfg.trigger === 'submit') return;
      clearTimeout(timer);
      timer = setTimeout(() => runSearch(ctrl, input.value, cfg), cfg.debounce);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        // Hors formulaire : Entrée valide la recherche (dans un formulaire,
        // c'est l'écouteur submit global qui s'en charge)
        if (!input.form) {
          e.preventDefault();
          clearTimeout(timer);
          runSearch(ctrl, input.value, cfg);
        }
      } else if (e.key === 'Escape' && input.value) {
        e.preventDefault();
        clearTimeout(timer);
        clearSearch(ctrl, input);
      }
    });
    input._wuFeed = { ctrl, cfg, cancel: () => clearTimeout(timer) };
  });

  all(ATTR.searchSubmit, ctrl.name).forEach(btn => {
    makeActivatable(btn, () => {
      const input = inputs[0];
      if (!input) return;
      input._wuFeed.cancel();
      runSearch(ctrl, input.value, input._wuFeed.cfg);
    });
  });

  all(ATTR.searchClear, ctrl.name).forEach(btn => {
    makeActivatable(btn, () => clearSearch(ctrl, inputs[0]));
  });
}

// Formulaires : on intercepte la soumission avant Webflow (phase de capture)
function bindGlobals() {
  if (globalsBound) return;
  globalsBound = true;

  document.addEventListener(
    'submit',
    e => {
      const input = e.target.querySelector && e.target.querySelector(`[${ATTR.search}]`);
      if (!input || !input._wuFeed) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const { ctrl, cfg, cancel } = input._wuFeed;
      cancel();
      runSearch(ctrl, input.value, cfg);
    },
    true
  );

  window.addEventListener('popstate', () => {
    feeds.forEach(ctrl => {
      if (!ctrl.url) return;
      const prevQuery = ctrl.query;
      const prevPage = ctrl.page;
      readUrlState(ctrl);
      syncInputs(ctrl, ctrl.query);
      updateClear(ctrl);
      if (ctrl.query !== prevQuery) applyQuery(ctrl, ctrl.query, { force: true, keepPage: true });
      if (ctrl.query !== prevQuery || ctrl.page !== prevPage) render(ctrl, { scroll: false });
    });
  });
}

function runSearch(ctrl, raw, cfg) {
  ctrl.searchCfg = cfg || ctrl.searchCfg;
  const changed = applyQuery(ctrl, raw);
  if (!changed) return;
  writeUrl(ctrl, { replace: true });
  render(ctrl);
}

function clearSearch(ctrl, input) {
  syncInputs(ctrl, '');
  updateClear(ctrl);
  runSearch(ctrl, '', input && input._wuFeed ? input._wuFeed.cfg : ctrl.searchCfg);
  if (input) input.focus();
}

/** Applique une recherche ; renvoie true si les résultats ont changé. */
function applyQuery(ctrl, raw, { force = false, keepPage = false } = {}) {
  const cfg = ctrl.searchCfg || { min: 2, fields: null, fuzzy: null };
  const typed = String(raw || '').replace(/\s+/g, ' ').trim();
  const effective = typed.length >= cfg.min ? typed : '';
  if (!force && effective === ctrl.query) return false;

  ctrl.query = effective;
  const words = normalize(effective).split(' ').filter(Boolean);
  ctrl.filtered = words.length
    ? ctrl.entries.filter(e => {
        const text = searchText(e, cfg.fields);
        return words.every(w => matches(text, w, cfg.fuzzy));
      })
    : ctrl.entries;

  if (!keepPage) ctrl.page = 1;
  ctrl.shown = 0;
  return true;
}

function matches(text, word, fuzzy) {
  if (text.includes(word)) return true;
  if (!fuzzy) return false;
  const k = maxErrors(word.length, fuzzy);
  return k > 0 && approxIncludes(text, word, k);
}

function maxErrors(len, fuzzy) {
  if (len < 4) return 0;
  if (fuzzy === 'auto') return len >= 8 ? 2 : 1;
  return fuzzy;
}

// Le mot apparaît-il dans le texte à k erreurs près ? (distance d'édition
// avec transpositions, le mot pouvant commencer n'importe où dans le texte)
function approxIncludes(text, word, k) {
  const m = word.length;
  let prev2 = null;
  let prev = new Array(m + 1);
  for (let i = 0; i <= m; i++) prev[i] = i;
  for (let j = 1; j <= text.length; j++) {
    const cur = new Array(m + 1);
    cur[0] = 0;
    const tc = text[j - 1];
    for (let i = 1; i <= m; i++) {
      let v = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (word[i - 1] === tc ? 0 : 1));
      if (prev2 && i > 1 && word[i - 1] === text[j - 2] && word[i - 2] === tc) v = Math.min(v, prev2[i - 2] + 1);
      cur[i] = v;
    }
    if (cur[m] <= k) return true;
    prev2 = prev;
    prev = cur;
  }
  return false;
}

function syncInputs(ctrl, value, except) {
  (ctrl.inputs || []).forEach(input => {
    if (input !== except && input.value !== value) input.value = value;
  });
}

function updateClear(ctrl) {
  const hasText = (ctrl.inputs || []).some(input => input.value.trim() !== '');
  all(ATTR.searchClear, ctrl.name).forEach(el => el.classList.toggle(CLASS_ACTIVE, hasText));
}

/* ------------------------------------------------------------------------ */
/* Affichage                                                                */
/* ------------------------------------------------------------------------ */

function pageCount(ctrl) {
  return Math.ceil(ctrl.filtered.length / ctrl.perPage);
}

function render(ctrl, { scroll = true, append = false } = {}) {
  const total = ctrl.filtered.length;
  let visible;
  let added;

  if (ctrl.mode === 'pagination') {
    ctrl.page = clamp(ctrl.page, 1, Math.max(1, pageCount(ctrl)));
    const start = (ctrl.page - 1) * ctrl.perPage;
    visible = ctrl.filtered.slice(start, start + ctrl.perPage);
  } else if (ctrl.mode === 'more' || ctrl.mode === 'infinite') {
    if (!ctrl.shown) ctrl.shown = ctrl.perPage;
    ctrl.shown = Math.min(ctrl.shown, Math.max(total, ctrl.perPage));
    visible = ctrl.filtered.slice(0, ctrl.shown);
  } else {
    visible = ctrl.filtered;
  }

  const nodes = visible.map(e => e.el);
  if (append) {
    added = nodes.filter(n => n.parentNode !== ctrl.wrap);
    ctrl.wrap.append(...added);
  } else {
    added = nodes;
    ctrl.wrap.replaceChildren(...nodes);
  }
  ctrl.rendered = nodes;

  updateUi(ctrl, visible.length);

  if (scroll && ctrl.scroll && ctrl.mode === 'pagination') scrollToTop(ctrl);

  ctrl.list.dispatchEvent(
    new CustomEvent('wu-feed:render', {
      bubbles: true,
      detail: { name: ctrl.name, ...stateOf(ctrl), items: added }
    })
  );

  if (ctrl.mode === 'infinite') checkInfinite(ctrl);
}

function stateOf(ctrl) {
  return {
    page: ctrl.mode === 'pagination' ? ctrl.page : 1,
    pages: ctrl.mode === 'pagination' ? pageCount(ctrl) : ctrl.filtered.length ? 1 : 0,
    perPage: ctrl.perPage,
    shown: ctrl.rendered.length,
    results: ctrl.filtered.length,
    total: ctrl.entries.length,
    query: ctrl.query
  };
}

function updateUi(ctrl, shownCount) {
  const name = ctrl.name;
  const results = ctrl.filtered.length;
  setText(all(ATTR.results, name), results);
  setText(all(ATTR.total, name), ctrl.entries.length);
  setText(all(ATTR.shown, name), shownCount);
  setText(all(ATTR.query, name), ctrl.query);
  toggleActive(all(ATTR.empty, name), results === 0);

  const more = ctrl.mode === 'more' || ctrl.mode === 'infinite';
  all(ATTR.more, name).forEach(el => showEl(el, more && shownCount < results));

  const c = ctrl.controls;
  if (ctrl.mode === 'pagination' && c) {
    const pages = pageCount(ctrl);
    const first = ctrl.page <= 1;
    const last = ctrl.page >= pages;
    c.prev.forEach(el => setNavState(ctrl, el, first, ctrl.page - 1));
    c.next.forEach(el => setNavState(ctrl, el, last, ctrl.page + 1));
    setText(c.current, pages ? ctrl.page : 0);
    setText(c.pages, pages);
    c.pageCount.forEach(el => {
      el.textContent = `${ctrl.page} / ${pages}`;
      el.setAttribute('aria-label', `Page ${ctrl.page} of ${pages}`);
    });
    c.buttons.forEach(b => renderButtons(ctrl, b, pages));
    if (c.nav) showEl(c.nav, pages > 1);
  }

  // Bloc des contrôles : masqué (sans décaler la mise en page) s'il n'y a
  // qu'une page ou aucun résultat
  const single = ctrl.mode !== 'pagination' || pageCount(ctrl) <= 1;
  all(ATTR.pagination, name).forEach(el => {
    el.style.visibility = single ? 'hidden' : '';
    if (single) el.setAttribute('aria-hidden', 'true');
    else el.removeAttribute('aria-hidden');
  });
}

/* ------------------------------------------------------------------------ */
/* Pagination                                                               */
/* ------------------------------------------------------------------------ */

function hasCustomControls(name) {
  return [ATTR.prev, ATTR.next, ATTR.pageButton].some(a => all(a, name).length);
}

function bindControls(ctrl, nativeNav) {
  const name = ctrl.name;
  const c = {
    native: !!nativeNav,
    nav: nativeNav,
    prev: all(ATTR.prev, name),
    next: all(ATTR.next, name),
    current: all(ATTR.current, name),
    pages: all(ATTR.pages, name),
    pageCount: [],
    buttons: []
  };

  if (nativeNav) {
    if (!nativeNav.isConnected) ctrl.wrap.after(nativeNav);
    c.prev = [ensureNavLink(nativeNav, 'previous')];
    c.next = [ensureNavLink(nativeNav, 'next')];
    c.pageCount = Array.from(nativeNav.querySelectorAll('.w-page-count'));
  }

  c.prev.forEach(el => makeActivatable(el, () => goTo(ctrl, ctrl.page - 1)));
  c.next.forEach(el => makeActivatable(el, () => goTo(ctrl, ctrl.page + 1)));

  // Boutons de page : l'élément posé sert de modèle, cloné pour chaque page
  c.buttons = all(ATTR.pageButton, name).map(tpl => {
    const marker = document.createComment(ATTR.pageButton);
    tpl.before(marker);
    tpl.remove();
    return { tpl, marker, clones: [] };
  });

  all(ATTR.more, name).forEach(el => makeActivatable(el, () => more(ctrl)));
  return c;
}

function renderButtons(ctrl, b, pages) {
  b.clones.forEach(el => el.remove());
  b.clones = pageRange(ctrl.page, pages, ctrl.siblings, ctrl.boundary).map(n => {
    const el = b.tpl.cloneNode(true);
    el.removeAttribute(ATTR.pageButton);
    el.removeAttribute('id');
    const label = el.querySelector(`[${ATTR.pageNumber}]`) || el;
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
      if (ctrl.url) el.setAttribute('href', pageHref(ctrl, n));
      else el.removeAttribute('href');
    }
    makeActivatable(el, () => goTo(ctrl, n));
    return el;
  });
  b.marker.after(...b.clones);
}

// Remonte en haut du flux (ou de l'ancre wu-feed-scroll-anchor) si son haut
// est sorti de l'écran ou caché sous un header fixe. Un élément en
// display: contents n'a pas de boîte : on prend le premier ancêtre qui en a.
function scrollToTop(ctrl) {
  let box = all(ATTR.scrollAnchor, ctrl.name)[0] || ctrl.list;
  while (box && box !== document.body && !box.getClientRects().length) box = box.parentElement;
  if (!box) return;
  const fixed = parseFloat(ctrl.list.getAttribute(ATTR.scrollOffset));
  const offset = Number.isFinite(fixed) ? fixed : topOverlay();
  const top = box.getBoundingClientRect().top;
  if (top >= offset) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: window.scrollY + top - offset, behavior: reduce ? 'auto' : 'smooth' });
}

// Hauteur occupée en haut de l'écran par un élément fixe ou sticky (header)
function topOverlay() {
  let bottom = 0;
  document.elementsFromPoint(window.innerWidth / 2, 1).forEach(el => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const pos = getComputedStyle(n).position;
      if (pos === 'fixed' || pos === 'sticky') {
        const r = n.getBoundingClientRect();
        if (r.top <= 1 && r.height < window.innerHeight / 2) bottom = Math.max(bottom, r.bottom);
        break;
      }
    }
  });
  return bottom;
}

// Pages affichées : bords + voisines de la page courante ; une ellipse ne
// remplace jamais un seul numéro.
export function pageRange(current, total, siblings = 1, boundary = 1) {
  if (total < 1) return [];
  const set = new Set();
  for (let n = 1; n <= Math.min(boundary, total); n++) set.add(n);
  for (let n = Math.max(1, total - boundary + 1); n <= total; n++) set.add(n);
  for (let n = current - siblings; n <= current + siblings; n++) if (n >= 1 && n <= total) set.add(n);
  const out = [];
  let prev = 0;
  Array.from(set)
    .sort((a, b) => a - b)
    .forEach(n => {
      if (n - prev === 2) out.push(prev + 1);
      else if (n - prev > 2) out.push(null);
      out.push(n);
      prev = n;
    });
  if (total - prev === 1) out.push(total);
  else if (total - prev > 1) out.push(null);
  return out;
}

function setNavState(ctrl, el, disabled, target) {
  if (ctrl.controls && ctrl.controls.native) el.style.display = disabled ? 'none' : '';
  else el.classList.toggle(CLASS_DISABLED, disabled);
  if (disabled) el.setAttribute('aria-disabled', 'true');
  else el.removeAttribute('aria-disabled');
  if (el.tagName === 'A') {
    if (!disabled && ctrl.url) el.setAttribute('href', pageHref(ctrl, target));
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

function goTo(ctrl, page) {
  if (ctrl.mode !== 'pagination') return;
  const next = clamp(page, 1, Math.max(1, pageCount(ctrl)));
  if (next === ctrl.page) return;
  ctrl.page = next;
  writeUrl(ctrl, { replace: false });
  render(ctrl);
}

/* ------------------------------------------------------------------------ */
/* Load more / infinite                                                     */
/* ------------------------------------------------------------------------ */

function more(ctrl) {
  if (ctrl.mode !== 'more' && ctrl.mode !== 'infinite') return;
  if (ctrl.shown >= ctrl.filtered.length) return;
  ctrl.shown += ctrl.perPage;
  render(ctrl, { scroll: false, append: true });
}

function bindInfinite(ctrl) {
  const sentinel = document.createElement('div');
  sentinel.setAttribute('aria-hidden', 'true');
  sentinel.style.cssText = 'height:1px;margin-top:-1px;pointer-events:none;';
  ctrl.wrap.after(sentinel);
  ctrl.sentinel = sentinel;
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(
    entries => {
      if (entries.some(e => e.isIntersecting)) more(ctrl);
    },
    { rootMargin: `0px 0px ${ctrl.infiniteOffset}px 0px` }
  );
  io.observe(sentinel);
}

// Contenu trop court pour faire défiler : on enchaîne les lots
// (lecture synchrone de la position : pas d'attente d'une frame par lot)
function checkInfinite(ctrl) {
  if (!ctrl.sentinel || !ctrl.sentinel.isConnected || ctrl.shown >= ctrl.filtered.length) return;
  const top = ctrl.sentinel.getBoundingClientRect().top;
  if (top <= window.innerHeight + ctrl.infiniteOffset) more(ctrl);
}

/* ------------------------------------------------------------------------ */
/* URL                                                                      */
/* ------------------------------------------------------------------------ */

function pageKey(ctrl) {
  return `${ctrl.name}_page`;
}
function queryKey(ctrl) {
  return `${ctrl.name}_q`;
}

function readUrlState(ctrl) {
  if (!ctrl.url) return;
  const params = new URL(location.href).searchParams;
  const q = params.get(queryKey(ctrl)) || '';
  ctrl.query = q;
  if (q) syncInputs(ctrl, q);
  updateClear(ctrl);
  if (ctrl.mode === 'pagination') ctrl.page = positiveInt(params.get(pageKey(ctrl))) || 1;
}

function writeUrl(ctrl, { replace }) {
  if (!ctrl.url) return;
  const url = new URL(location.href);
  if (ctrl.query) url.searchParams.set(queryKey(ctrl), ctrl.query);
  else url.searchParams.delete(queryKey(ctrl));
  if (ctrl.mode === 'pagination' && ctrl.page > 1) url.searchParams.set(pageKey(ctrl), ctrl.page);
  else url.searchParams.delete(pageKey(ctrl));
  if (url.href === location.href) return;
  history[replace ? 'replaceState' : 'pushState']({ wuFeed: ctrl.name }, '', url);
}

function pageHref(ctrl, page) {
  const url = new URL(location.href);
  if (page > 1) url.searchParams.set(pageKey(ctrl), page);
  else url.searchParams.delete(pageKey(ctrl));
  return url.pathname + url.search + url.hash;
}

/* ------------------------------------------------------------------------ */
/* Utilitaires                                                              */
/* ------------------------------------------------------------------------ */

function attrSel(name) {
  const esc = CSS.escape(name);
  return attr => `[${attr}="${esc}"]`;
}

function all(attr, name) {
  return Array.from(document.querySelectorAll(`[${attr}="${CSS.escape(name)}"]`));
}

function setText(els, value) {
  els.forEach(el => (el.textContent = value));
}

// Affiché via la classe is-active (le CSS anti-flash masque les autres) ;
// sans ce CSS, l'élément inactif est masqué en inline.
function toggleActive(els, active) {
  els.forEach(el => {
    el.classList.toggle(CLASS_ACTIVE, active);
    if (active) el.style.removeProperty('display');
    else el.style.display = 'none';
  });
}

function showEl(el, visible) {
  if (visible) el.style.removeProperty('display');
  else el.style.display = 'none';
}

function makeActivatable(el, fn) {
  const isNative = el.tagName === 'A' || el.tagName === 'BUTTON';
  if (!isNative) {
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
  }
  el.addEventListener('click', e => {
    // Ctrl/Cmd + clic sur un lien : laisser le navigateur ouvrir l'URL
    if (el.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0)) return;
    e.preventDefault();
    if (el.getAttribute('aria-disabled') !== 'true') fn();
  });
  if (!isNative) {
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (el.getAttribute('aria-disabled') !== 'true') fn();
      }
    });
  }
}

function createItemsWrap(list, lists) {
  let model = null;
  for (const d of lists.slice(1)) {
    model = d.el.querySelector(':scope > .w-dyn-items');
    if (model) break;
  }
  const wrap = document.createElement('div');
  wrap.setAttribute('role', 'list');
  wrap.className = model ? model.className : 'w-dyn-items';
  const empty = list.querySelector(':scope > .w-dyn-empty');
  if (empty) empty.before(wrap);
  else list.prepend(wrap);
  return wrap;
}

function sortKey(raw, type) {
  if (raw == null) return null;
  const value = String(raw).trim();
  if (value === '') return null;
  if (type === 'date') {
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : time;
  }
  if (type === 'number') {
    const num = parseFloat(value.replace(',', '.'));
    return Number.isNaN(num) ? null : num;
  }
  return value;
}

function compare(a, b) {
  if (typeof a === 'number') return a - b;
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

function nonNegInt(raw, fallback) {
  const n = parseInt(raw, 10);
  return n >= 0 ? n : fallback;
}

function clamp(n, min, max) {
  return Math.min(Math.max(min, n), max);
}

/* ------------------------------------------------------------------------ */
/* API                                                                      */
/* ------------------------------------------------------------------------ */

function get(name) {
  const ctrl = feeds.get(name);
  if (!ctrl) return null;
  return {
    search(q) {
      syncInputs(ctrl, q);
      updateClear(ctrl);
      runSearch(ctrl, q, ctrl.searchCfg);
    },
    goTo: page => goTo(ctrl, page),
    more: () => more(ctrl),
    get state() {
      return stateOf(ctrl);
    }
  };
}

export default {
  key: 'feed',
  api: { init, ready, get },
  init
};
