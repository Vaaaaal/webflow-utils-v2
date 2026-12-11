/**
 * webflow-utils v2 / cms/insert
 * Insère un élément construit dans le Designer (CTA, bannière…) à une
 * position donnée dans une Collection List, et l'y maintient quand la liste
 * change (pagination, recherche, filtres), quel que soit le script qui la
 * modifie : un MutationObserver replace l'élément à chaque changement.
 *
 * Usage : voir docs/modules/cms/insert.md
 */
const ATTR_LIST = 'wu-insert-list';
const ATTR_INSERT = 'wu-insert';
const ATTR_POSITION = 'wu-insert-position';
const ATTR_REPEAT = 'wu-insert-repeat';
const ATTR_FALLBACK = 'wu-insert-fallback';
const ATTR_STATE = 'wu-insert-state';
const ATTR_CLONE = 'wu-insert-clone';
const TAG = '[wu] insert';

const managed = new WeakSet(); // éléments déjà pris en charge (idempotence)
const lists = new Map(); // nom → contrôleur

function init() {
  Array.from(document.querySelectorAll(`[${ATTR_INSERT}]`)).forEach(el => {
    if (managed.has(el)) return;
    managed.add(el);

    const name = el.getAttribute(ATTR_INSERT);
    const position = parseInt(el.getAttribute(ATTR_POSITION), 10);
    if (!name || !(position >= 0)) {
      console.warn(`${TAG} : ${ATTR_POSITION} absent ou invalide`, el);
      hide(el);
      return;
    }

    const ctrl = lists.get(name) || createList(name);
    if (!ctrl) {
      console.warn(`${TAG} : liste ${ATTR_LIST}="${name}" introuvable`);
      hide(el);
      return;
    }

    const repeatRaw = (el.getAttribute(ATTR_REPEAT) || '').trim().toLowerCase();
    let interval = 0;
    if (repeatRaw === 'true') interval = position;
    else if (parseInt(repeatRaw, 10) > 0) interval = parseInt(repeatRaw, 10);

    ctrl.inserts.push({
      el,
      position,
      interval,
      fallback: (el.getAttribute(ATTR_FALLBACK) || 'hide').toLowerCase() === 'end' ? 'end' : 'hide',
      clones: []
    });
    place(ctrl);
  });
}

function createList(name) {
  const found = document.querySelector(`[${ATTR_LIST}="${CSS.escape(name)}"]`);
  if (!found) return null;
  const list = found.classList.contains('w-dyn-items') && found.parentElement ? found.parentElement : found;
  const ctrl = { name, list, wrap: null, inserts: [] };
  // Le MutationObserver regroupe déjà les changements d'une même tâche :
  // un seul replacement, avant le prochain affichage.
  ctrl.observer = new MutationObserver(() => place(ctrl));
  lists.set(name, ctrl);
  return ctrl;
}

function isInserted(node) {
  return node.hasAttribute(ATTR_INSERT) || node.hasAttribute(ATTR_CLONE);
}

function isVisibleItem(node) {
  if (!node.classList.contains('w-dyn-item') || isInserted(node)) return false;
  return node.style.display !== 'none' && getComputedStyle(node).display !== 'none';
}

function place(ctrl) {
  ctrl.observer.disconnect();
  try {
    ctrl.wrap = ctrl.list.querySelector(':scope > .w-dyn-items');
    const wrap = ctrl.wrap;
    const items = wrap ? Array.from(wrap.children).filter(isVisibleItem) : [];
    const count = items.length;

    // Placements voulus : [nœud, n° de l'item après lequel le placer]
    const placements = [];
    ctrl.inserts.forEach(ins => {
      const slots = [];
      if (count > 0) {
        if (ins.position <= count) {
          slots.push(ins.position);
          if (ins.interval > 0) {
            for (let p = ins.position + ins.interval; p <= count; p += ins.interval) slots.push(p);
          }
        } else if (ins.fallback === 'end') {
          slots.push(count);
        }
      }

      // Répétitions : clones de l'élément (un nœud n'est qu'à un endroit)
      while (ins.clones.length < slots.length - 1) ins.clones.push(makeClone(ins.el));
      ins.clones.splice(slots.length - 1 < 0 ? 0 : slots.length - 1).forEach(c => c.remove());

      if (!slots.length) {
        hide(ins.el);
        return;
      }
      [ins.el, ...ins.clones].forEach((node, i) => placements.push({ node, after: slots[i] }));
    });

    if (wrap && placements.length) {
      // Ordre voulu : à position égale, ordre de déclaration (stable)
      placements.sort((a, b) => a.after - b.after);
      const desired = [];
      let p = 0;
      while (p < placements.length && placements[p].after === 0) desired.push(placements[p++].node);
      items.forEach((item, i) => {
        desired.push(item);
        while (p < placements.length && placements[p].after === i + 1) desired.push(placements[p++].node);
      });

      // Idempotent : rien à faire si la séquence actuelle est déjà la bonne
      const current = Array.from(wrap.children).filter(n => isVisibleItem(n) || isInserted(n));
      const same = current.length === desired.length && current.every((n, i) => n === desired[i]);
      if (!same) {
        let last = null;
        desired.forEach(node => {
          if (isVisibleItem(node)) {
            last = node;
            return;
          }
          if (last) {
            if (last.nextSibling !== node) last.after(node);
          } else if (wrap.firstChild !== node) {
            wrap.prepend(node);
          }
          last = node;
        });
      }
      placements.forEach(({ node }) => show(node));
    }
  } finally {
    if (ctrl.wrap) ctrl.observer.observe(ctrl.wrap, { childList: true });
    ctrl.observer.observe(ctrl.list, { childList: true });
    ctrl.observer.takeRecords();
  }
}

function makeClone(el) {
  const clone = el.cloneNode(true);
  clone.removeAttribute(ATTR_INSERT);
  clone.setAttribute(ATTR_CLONE, '');
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  return clone;
}

function show(node) {
  if (!node.hasAttribute('role')) node.setAttribute('role', 'listitem');
  node.setAttribute(ATTR_STATE, 'placed');
  node.style.removeProperty('display');
}

function hide(node) {
  node.setAttribute(ATTR_STATE, 'hidden');
  node.style.display = 'none';
}

function refresh(name) {
  const ctrl = lists.get(name);
  if (ctrl) place(ctrl);
}

export default {
  key: 'insert',
  api: { init, refresh },
  init
};
