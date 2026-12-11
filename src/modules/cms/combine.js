/**
 * webflow-utils v2 / cms/combine
 * Combine deux (ou plusieurs) collections Webflow en une seule liste,
 * avec tri et limite optionnels, via custom attributes.
 *
 * Usage : voir README.md
 */
const ATTR_TARGET = 'wu-combine';
const ATTR_SOURCE = 'wu-combine-source';
const ATTR_SORT_VALUE = 'wu-combine-sort-value';
const ATTR_SORT_TYPE = 'wu-combine-sort-type';
const ATTR_SORT_DIR = 'wu-combine-sort-dir';
const ATTR_LIMIT = 'wu-combine-limit';

function init() {
  const targets = document.querySelectorAll(`[${ATTR_TARGET}]`);
  if (!targets.length) return;

  targets.forEach(processCombo);
}

function processCombo(target) {
  const name = target.getAttribute(ATTR_TARGET);
  if (!name) return;

  const sortType = target.getAttribute(ATTR_SORT_TYPE); // date | number | string | null
  const sortDir = (target.getAttribute(ATTR_SORT_DIR) || 'asc').toLowerCase();
  const limitRaw = target.getAttribute(ATTR_LIMIT);
  const limit = limitRaw ? parseInt(limitRaw, 10) : null;

  // Conteneur d'items dans la cible (Webflow utilise .w-dyn-items).
  // Absent quand la collection cible est vide : Webflow ne rend alors que .w-dyn-empty.
  let targetItemsWrap = target.querySelector('.w-dyn-items');

  // Récupérer toutes les sources qui partagent le même nom
  const sources = Array.from(document.querySelectorAll(`[${ATTR_SOURCE}="${name}"]`));

  // Items de la cible (s'il y en a), puis ceux des sources
  let items = targetItemsWrap
    ? Array.from(targetItemsWrap.querySelectorAll(':scope > .w-dyn-item'))
    : [];
  sources.forEach(source => {
    items = items.concat(Array.from(source.querySelectorAll('.w-dyn-item')));
  });

  // Cas : tout est vide → on retire les sources et on cache la cible
  if (items.length === 0) {
    sources.forEach(source => source.remove());
    target.style.display = 'none';
    return;
  }

  // Cible vide : on lui crée un conteneur d'items (classes reprises d'une source)
  if (!targetItemsWrap) targetItemsWrap = createItemsWrap(target, sources);

  // Tri : la direction est appliquée dans le comparateur, les valeurs vides
  // ou invalides restent en fin de liste dans les deux sens. Le tri est stable :
  // à valeurs égales, l'ordre cible → sources est conservé.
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

  // Limite (suppression du DOM des items en trop)
  if (limit && items.length > limit) {
    items.slice(limit).forEach(el => el.remove());
    items = items.slice(0, limit);
  }

  // Vider le conteneur cible et réinjecter dans l'ordre
  const frag = document.createDocumentFragment();
  items.forEach(item => frag.appendChild(item));
  targetItemsWrap.innerHTML = '';
  targetItemsWrap.appendChild(frag);

  // Les sources ne sont retirées qu'une fois leurs items réinjectés
  sources.forEach(source => source.remove());

  // Masquer le "empty state" de Webflow si présent
  const empty = target.querySelector('.w-dyn-empty');
  if (empty) empty.style.display = 'none';
}

function createItemsWrap(target, sources) {
  let model = null;
  for (const source of sources) {
    model = source.querySelector('.w-dyn-items');
    if (model) break;
  }

  const wrap = document.createElement('div');
  wrap.setAttribute('role', 'list');
  wrap.className = model ? model.className : 'w-dyn-items';

  const empty = target.querySelector('.w-dyn-empty');
  if (empty) empty.parentNode.insertBefore(wrap, empty);
  else target.appendChild(wrap);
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
  api: { init },
  init
};
