# cms/insert

> **Statut : v2.0.0-alpha — en test.** Page de test locale : `npm run serve` puis `/test/feed.html`.

Insère un élément construit dans le Designer (bloc CTA, bannière, encart…) **à une position donnée dans une Collection List** : après le 6e item, tous les 6 items… L'élément reste à sa place quand la liste change (pagination, recherche, filtres), quel que soit le script qui la modifie.

> Cas d'usage typique : le bloc « Parlons de votre besoin » au milieu de la grille d'une page Ressources.

Fonctionne avec une Collection List Webflow classique (y compris paginée nativement), [`cms/feed`](./feed.md), [`cms/combine`](./combine.md), et les listes pilotées par d'autres scripts (Finsweet Attributes : à valider en test).

---

## 🧠 Concepts

- **Liste** : une Collection List, identifiée par un nom (`wu-insert-list="ressources"`).
- **Élément inséré** : n'importe quel élément de la page, identifié par le nom de sa liste (`wu-insert="ressources"`). Dans le Designer, il est construit **hors** de la Collection List (on ne peut rien ajouter entre les items) ; le script le déplace dans la liste.
- **Position** : comptée sur les **items visibles** de la liste à l'instant T — donc par page en pagination, et sur les résultats après une recherche.

---

## 📦 Installation

```html
<script async type="module" src="https://cdn.jsdelivr.net/npm/@vaaal/webflow-utils@next/dist/wu.js" wu-insert></script>
```

À coller dans **Project Settings → Custom Code → Footer Code**. Avec `cms/feed` : `… wu-feed wu-insert></script>`. Script seul : `dist/standalone/cms/insert.js`. npm : `@vaaal/webflow-utils/cms/insert`.

---

## 🏷️ Attributs

### Sur la liste (Collection List Wrapper)

| Attribut | Valeurs |
|---|---|
| `wu-insert-list` | nom de la liste (obligatoire) |

> Avec `cms/feed`, poser `wu-insert-list` sur la liste **cible** du flux (celle qui reste dans le DOM).

### Sur l'élément à insérer

| Attribut | Valeurs | Défaut |
|---|---|---|
| `wu-insert` | nom de la liste visée (obligatoire) | — |
| `wu-insert-position` | entier : l'élément se place **après** le N-ième item visible. `0` = avant le premier | — (obligatoire) |
| `wu-insert-repeat` | `true` : répète l'élément tous les `position` items (6, 12, 18… avec `position="6"`) · un entier : intervalle personnalisé après la première position (`position="3"` + `repeat="6"` → 3, 9, 15…) · `false` ou absent : une seule fois | désactivée |
| `wu-insert-fallback` | `hide` : masqué si la liste a moins d'items que la position · `end` : placé en fin de liste | `hide` |

Posé par le script : `wu-insert-state` = `placed` (dans la liste) ou `hidden` (pas assez d'items, liste vide).

---

## ⚙️ Comportement

### Placement

- L'élément est déplacé (pas copié) dans le conteneur d'items de la liste (`.w-dyn-items`), juste après le N-ième item visible.
- **Items comptés** : les Collection Items (`.w-dyn-item`) enfants directs du conteneur, sauf ceux masqués (`display: none`) et sauf les éléments insérés eux-mêmes.
- **Plusieurs éléments sur la même liste** : chacun à sa position, toutes calculées sur les items seuls (un élément inséré ne décale pas les autres). À position égale, l'ordre du DOM d'origine est conservé.
- **Répétition** : un nœud du DOM ne peut être qu'à un endroit ; les répétitions sont des **clones** de l'élément (voir Limitations). Les clones en trop sont retirés quand la liste raccourcit.
- **Modes d'affichage** : la position se compte toujours sur les items visibles de la liste à l'instant T, ce qui donne :

  | Mode | Sans répétition (`position="6"`) | Avec répétition (`position="6"`, `repeat="true"`) |
  |---|---|---|
  | Liste complète, sans pagination | une fois, après le 6e item | après le 6e, 12e, 18e… item |
  | Pagination (`cms/feed` ou native Webflow) | une fois **par page**, après le 6e item de la page | après le 6e, 12e… item **de chaque page** |
  | Load more / infinite (`cms/feed`) | une fois, après le 6e item du flux (les lots suivants n'en ajoutent pas) | à chaque nouveau lot, tous les 6 items, sur toute la liste affichée |
- **Moins d'items que la position** : `hide` masque l'élément (`display: none`), `end` le place après le dernier item. Liste vide (aucun item visible) : masqué dans les deux cas.
- **Accessibilité** : le conteneur d'items a `role="list"` ; l'élément inséré reçoit `role="listitem"` s'il n'a pas déjà de rôle.

### Suivi des changements

- Le module observe le conteneur d'items de chaque liste (`MutationObserver`) : à chaque changement (page, recherche, filtre, chargement), les éléments sont replacés.
- Il observe aussi la liste elle-même, pour le cas où son conteneur d'items est créé ou remplacé après coup (ex. liste cible vide qui reçoit des items).
- Le placement est **idempotent** : si tout est déjà en place, rien n'est modifié. Le module ignore les mutations qu'il provoque lui-même : pas de boucle.
- Les replacements sont regroupés : tous les changements faits par un script dans une même tâche n'entraînent qu'un recalcul, effectué avant le prochain affichage (pas de clignotement).
- Aucun lien direct avec les autres modules : `cms/feed`, `cms/combine` ou Finsweet n'ont rien à appeler.

### Cas limites

| Situation | Résultat |
|---|---|
| `wu-insert-list` introuvable | Avertissement en console, élément laissé masqué |
| `wu-insert-position` absent ou invalide | Avertissement en console, élément laissé masqué |
| Liste vide (seulement `.w-dyn-empty`) | Élément masqué ; replacé si des items arrivent |
| Pagination native Webflow | Chaque page étant rendue côté serveur, la position s'applique à chaque page |
| Recherche avec 3 résultats, `position="6"` | `hide` : masqué · `end` : après le 3e résultat |
| Liste en grille | L'élément occupe une cellule ; pour qu'il prenne toute la largeur, voir ci-dessous |

### Idempotence

`init()` traite les éléments `wu-insert` présents dans le DOM. Un élément déjà pris en charge est ignoré : seuls les **nouveaux** sont traités.

---

## 🛠️ Mise en place dans Webflow

1. Sur le **Collection List Wrapper** : `wu-insert-list="ressources"`.
2. Construire l'élément à insérer **en dehors** de la Collection List (ex. juste en dessous), avec :
   - `wu-insert="ressources"`
   - `wu-insert-position="6"`
   - (optionnel) `wu-insert-repeat`, `wu-insert-fallback`
3. **Pleine largeur dans une grille** : sur la classe de l'élément, `grid-column: 1 / -1` (Webflow : réglage de cellule « Span » sur toute la largeur, ou custom property `grid-column` = `1 / -1`).
4. **CSS anti-flash**, pour que l'élément n'apparaisse pas à sa place d'origine avant d'être déplacé. Dans un **Embed** en haut de la page ; le préfixe `html:not(.wf-design-mode)` désactive la règle dans le Designer, où l'élément reste visible et stylable :

   ```html
   <style>
     html:not(.wf-design-mode) [wu-insert]:not([wu-insert-state="placed"]) { display: none; }
   </style>
   ```

   `wf-design-mode` est une classe interne de Webflow, non documentée officiellement. Solution de repli : la même règle sans le préfixe dans **Project Settings → Custom Code → Head**, qui n'est pas appliqué dans le Designer.

5. **Publier** : le custom code ne tourne que sur le site publié.

---

## 📝 Exemple

```html
<div class="w-dyn-list" wu-feed="ressources" wu-feed-per-page="12" wu-insert-list="ressources">
  <div role="list" class="w-dyn-items grid">
    <div role="listitem" class="w-dyn-item">…</div>
    <!-- … -->
  </div>
</div>

<section class="cta-besoin" wu-insert="ressources" wu-insert-position="6" wu-insert-fallback="end">
  <h2>Parlons de votre besoin</h2>
  <a href="/contact">Parler à un expert</a>
</section>
```

Résultat : sur chaque page de 12 cartes, le bloc apparaît après la 6e. Après une recherche qui donne 4 résultats, il apparaît après le 4e (`end`).

---

## 📡 API

```js
window.WU.insert.init();             // prend en charge les nouveaux éléments wu-insert
window.WU.insert.refresh('ressources'); // force le replacement sur une liste
```

---

## ⚠️ Limitations

- **Clones (`wu-insert-repeat`)** : les interactions IX2 ne s'appliquent pas aux clones, et les `id` y sont retirés pour éviter les doublons. Formulaires dans un élément répété : à éviter.
- **Interactions IX2** sur l'élément d'origine : il est déplacé dans le DOM, ce qui peut gêner certains triggers. Préférer des triggers posés sur l'élément lui-même.
- **Collections imbriquées** : seuls les items de premier niveau sont comptés.
- **Scripts tiers** : fonctionne avec tout script qui modifie le conteneur d'items ; un script qui remplace le conteneur entier est suivi via l'observation de la liste. Compatibilité Finsweet à confirmer en test.

---

## 🐛 Debug

1. `wu-insert` et `wu-insert-list` ont-ils exactement le même nom (sensible à la casse) ?
2. L'élément a-t-il `wu-insert-state` ? `hidden` = pas assez d'items visibles pour la position.
3. Console (F12) : avertissements `[wu] insert`.
4. Le site est-il publié ? Le custom code ne tourne pas en Preview.

---

## 📄 Changelog

- **v2.0.0-alpha.2** — Version initiale : position, répétition (`true` ou intervalle), fallback `hide` / `end`, suivi des changements par `MutationObserver`, clones sans `id`.
