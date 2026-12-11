# cms/combine

Fusionne deux (ou plusieurs) Collection Lists Webflow en une seule liste, avec **tri**, **limite** et **pagination** optionnels. Tout est piloté par des **custom attributes** posés dans le Designer — aucune config JS à modifier.

> Cas d'usage typiques : combiner une collection "featured" avec une collection "standard" sur une homepage, mixer deux types de contenu (articles + études de cas) dans un même flux, fusionner deux sources de produits, ou afficher côte à côte des éléments issus de plusieurs collections tout en gardant un tri chronologique global.

---

## 📦 Installation

> **v2** — les custom attributes du module sont identiques à la v1. Seule l'installation change.

### Via le loader (recommandé)

Une seule balise pour tous les modules : ajouter `wu-combine` à la balise du loader (à côté des autres modules utilisés sur le site).

```html
<script async type="module" src="https://cdn.jsdelivr.net/npm/@vaaal/webflow-utils@next/dist/wu.js" wu-combine></script>
```

À coller dans **Project Settings → Custom Code → Footer Code**.

### Script seul (comme en v1)

```html
<script src="https://cdn.jsdelivr.net/npm/@vaaal/webflow-utils@next/dist/standalone/cms/combine.js"></script>
```

### Via npm

```js
import { start } from '@vaaal/webflow-utils';
import mod from '@vaaal/webflow-utils/cms/combine';
start(mod);
```

---

## 🧠 Concepts

- **Liste cible** : la première Collection List, celle qui restera dans le DOM et qui recevra les items des sources.
- **Liste source** : la seconde Collection List (ou les suivantes). Ses items sont déplacés dans la cible, puis son wrapper est supprimé du DOM.
- **Nom de combo** : identifiant arbitraire qui apparie une cible à ses sources. Permet d'avoir plusieurs combos sur la même page sans qu'ils se mélangent.

---

## 🏷️ Attributs

Tous les attributs du module sont préfixés par `wu-combine-` pour éviter les collisions avec les autres modules `webflow-utils` ou avec les `data-*` natifs de Webflow.

### Sur la liste cible (Collection List Wrapper #1)

| Attribut | Valeurs | Obligatoire | Défaut |
|---|---|---|---|
| `wu-combine` | nom du combo (string libre, ex. `articles`) | ✅ | — |
| `wu-combine-sort-type` | `date` / `number` / `string` | ❌ | pas de tri |
| `wu-combine-sort-dir` | `asc` / `desc` | ❌ | `asc` |
| `wu-combine-limit` | entier (ex. `6`) | ❌ | pas de limite |
| `wu-combine-per-page` | entier (ex. `9`) : active la pagination de la liste combinée | ❌ | pas de pagination |
| `wu-combine-load` | `all` / `first` : charger toutes les pages Webflow des listes paginées, ou seulement celle rendue | ❌ | `all` |
| `wu-combine-url` | `false` : ne pas écrire la page courante dans l'URL | ❌ | `?{nom}_page=N` |
| `wu-combine-scroll` | `false` : ne pas remonter en haut de la liste au changement de page | ❌ | remonte si le haut est sorti de l'écran |

### Sur la liste source (Collection List Wrapper #2)

| Attribut | Valeurs | Obligatoire |
|---|---|---|
| `wu-combine-source` | même nom que `wu-combine` de la cible | ✅ |

### Sur chaque item (dans les deux collections)

| Attribut | Valeurs | Obligatoire |
|---|---|---|
| `wu-combine-sort-value` | valeur à utiliser pour le tri, bindée depuis un champ CMS | ✅ si tri activé |

> 💡 Format recommandé pour les dates : `YYYY-MM-DD` (ISO). Compatible avec `new Date()`.

> ⚠️ Si le champ CMS lié est vide sur un item, Webflow rend `wu-combine-sort-value=""` : l'item est alors classé **en fin de liste** (et c'est lui qui saute en premier avec `wu-combine-limit`). Remplir le champ dans **toutes** les collections combinées.

---

## 🛠️ Mise en place dans Webflow

### 1. Préparer les champs CMS

Dans chacune des **deux collections** à combiner, assure-toi d'avoir un champ commun pour le tri (généralement une Date).

### 2. Poser les attributs sur la liste cible

Sélectionner le **Collection List Wrapper** de la première collection → **Settings (D)** → **Custom Attributes** :

- `wu-combine` = `articles`
- `wu-combine-sort-type` = `date`
- `wu-combine-sort-dir` = `desc`
- `wu-combine-limit` = `6`

### 3. Poser l'attribut sur la liste source

Sélectionner le **Collection List Wrapper** de la seconde collection → Custom Attributes :

- `wu-combine-source` = `articles` *(exactement le même nom)*

### 4. Poser `wu-combine-sort-value` sur les items des deux collections

Sélectionner le **Collection Item** → Custom Attributes → **+** :

- Name : `wu-combine-sort-value`
- Value : cliquer sur l'icône violette → **Get value from** → champ Date → format ISO `YYYY-MM-DD`

Répéter dans la seconde collection.

### 5. Trier et limiter chaque liste dans Webflow

Le script ne voit que les items que Webflow a rendus. Pour obtenir « les N plus récents toutes collections confondues », chaque Collection List doit être **triée nativement par date décroissante** et **limitée à N items** dans ses réglages Webflow. Sinon, une liste peut rendre ses items les plus anciens et omettre les plus récents avant même que le script ne tourne.

### 6. Publier et tester

Le custom code ne s'exécute que sur le site **publié** (pas en Preview).

---

## 📝 Exemple HTML complet

```html
<!-- Liste cible : première collection -->
<div class="w-dyn-list"
     wu-combine="articles"
     wu-combine-sort-type="date"
     wu-combine-sort-dir="desc"
     wu-combine-limit="6">
  <div role="list" class="w-dyn-items">
    <div role="listitem" class="w-dyn-item" wu-combine-sort-value="2025-03-15">
      <!-- contenu de l'item -->
    </div>
  </div>
</div>

<!-- Liste source : seconde collection -->
<div class="w-dyn-list" wu-combine-source="articles">
  <div role="list" class="w-dyn-items">
    <div role="listitem" class="w-dyn-item" wu-combine-sort-value="2025-04-02">
      <!-- contenu de l'item -->
    </div>
  </div>
</div>
```

Résultat après exécution :
- Les items des deux listes fusionnés dans la cible.
- Tri par date décroissante.
- Maximum 6 items, surplus supprimé du DOM.
- Liste source retirée du DOM.

---

## 📄 Pagination

Deux mécanismes, indépendants :

1. **Chargement des pages Webflow.** Si une liste (cible ou source) a la pagination native activée, le script charge ses pages suivantes en arrière-plan (`fetch` de `?xxxx_page=2`, `3`…) et fusionne **tous** ses items. Cela contourne aussi la limite de 100 items par liste.
2. **Pagination de la liste combinée** (`wu-combine-per-page`). Une fois fusionnée et triée, la liste est découpée côté client : N items par page, avec boutons précédent / suivant / numéros.

> Pourquoi les deux ? La pagination native de Webflow découpe chaque collection séparément : la page 2 d'une liste fusionnée et triée n'existe pas côté serveur. Il faut donc tout charger, trier, puis repaginer.

### Mise en place dans Webflow

1. Sur chaque Collection List à combiner : **Settings → Paginate items** activé, avec le nombre d'items par page voulu (jusqu'à 100 : moins de pages = moins de requêtes).
2. Activer **Show page count** : le script connaît alors le nombre de pages et charge toutes les pages **en parallèle**, une requête par numéro de page pour toutes les listes à la fois (`?a_page=2&b_page=2`). Sans page count, il suit les liens « Next » page après page, liste par liste (plus lent).
3. Sur la liste cible : `wu-combine-per-page` = nombre d'items par page de la liste combinée.
4. Ajouter les contrôles (ci-dessous) ou laisser le script reprendre la pagination native de la cible.

### Contrôles

Tous les contrôles prennent pour valeur le **nom du combo** et peuvent être placés n'importe où dans la page.

| Attribut | Élément | Rôle |
|---|---|---|
| `wu-combine-prev` | lien / bouton | Page précédente. Classe `is-disabled` + `aria-disabled` en page 1 |
| `wu-combine-next` | lien / bouton | Page suivante. Classe `is-disabled` + `aria-disabled` en dernière page |
| `wu-combine-page-button` | lien / bouton **modèle** | Cloné pour chaque numéro de page. Le bouton actif reçoit `is-active` + `aria-current="page"`, les ellipses `is-ellipsis` (affichage `1 … 4 5 6 … 12` au-delà de 7 pages) |
| `wu-combine-page-number` | texte dans le modèle | Optionnel : élément qui reçoit le numéro. Sinon c'est tout le texte du bouton |
| `wu-combine-current` | texte | Numéro de la page courante |
| `wu-combine-total` | texte | Nombre de pages |
| `wu-combine-count` | texte | Nombre total d'items de la liste combinée (fonctionne aussi sans pagination) |

Styliser les états `is-disabled`, `is-active` et `is-ellipsis` en combo class dans le Designer.

**Sans aucun contrôle posé** (`prev`, `next` ou `page-button`) : le script reprend la **pagination native de la liste cible** (ou à défaut celle d'une source, ou en crée une) avec son style Designer. Comme dans Webflow, « Previous » est masqué en page 1 et « Next » en dernière page ; le page count affiche `2 / 7`. Si un bouton manque (Webflow ne rend pas « Previous » en page 1), il est créé avec le libellé anglais par défaut : poser des contrôles perso pour maîtriser les libellés.

### Exemple

```html
<div class="w-dyn-list" wu-combine="news" wu-combine-sort-type="date" wu-combine-sort-dir="desc" wu-combine-per-page="9">…</div>
<div class="w-dyn-list" wu-combine-source="news">…</div>

<div class="pagination">
  <a href="#" class="pagination_button" wu-combine-prev="news">Précédent</a>
  <a href="#" class="pagination_button" wu-combine-page-button="news">1</a>
  <a href="#" class="pagination_button" wu-combine-next="news">Suivant</a>
  <div>Page <span wu-combine-current="news">1</span> / <span wu-combine-total="news">1</span></div>
</div>
```

### Éviter le flash au chargement

Pendant le chargement des pages, la cible porte `wu-combine-state="loading"` (puis `done`). Les sources restent visibles jusqu'à leur retrait. Pour un affichage propre, masquer les sources dès le départ (elles sont lues même cachées) et, si besoin, la cible pendant le chargement — dans **Project Settings → Custom Code → Head** :

```html
<style>
  [wu-combine-source] { display: none; }
  [wu-combine-state="loading"] { opacity: 0; }
</style>
```

> Garder `opacity` plutôt que `display: none` sur la cible pour qu'elle conserve sa hauteur.

### URL et navigation

La page courante est écrite dans l'URL (`?news_page=3`) : on peut partager le lien, recharger la page ou utiliser le bouton retour du navigateur. Les liens de pagination ont un vrai `href` (Ctrl/Cmd + clic ouvre la page dans un nouvel onglet). Désactivable avec `wu-combine-url="false"`.

Pour compenser un header fixe lors de la remontée en haut de liste, poser un `scroll-margin-top` sur la liste cible.

### Coût

Chaque page Webflow supplémentaire est une requête (au plus 6 en parallèle, mises en cache). Exemple : 3 collections de 250 items paginées par 100 avec page count = 2 requêtes. Pour un simple bloc « 6 derniers items » sur une page d'accueil, ne pas paginer les listes Webflow (ou utiliser `wu-combine-load="first"`) : aucune requête.

---

## 📡 Événements et API

```js
// La liste combinée est prête (pages chargées, triée, première page rendue)
await window.WU.combine.ready;

// À chaque rendu (premier affichage et changement de page)
document.addEventListener('wu-combine:render', e => {
  const { name, page, totalPages, perPage, total, items } = e.detail;
});

// Navigation programmatique
window.WU.combine.goTo('news', 3);
```

Les autres modules qui traitent les items au chargement (ex. `localize-date`) ne voient que les items présents dans le DOM à ce moment : les items chargés depuis les pages suivantes doivent être traités dans un listener `wu-combine:render`.

---

## 🔁 Plusieurs combos sur une même page

Utiliser un nom différent pour chaque combo :

```html
<div class="w-dyn-list" wu-combine="featured">…</div>
<div class="w-dyn-list" wu-combine-source="featured">…</div>

<div class="w-dyn-list" wu-combine="latest">…</div>
<div class="w-dyn-list" wu-combine-source="latest">…</div>
```

Le script traite chaque combo indépendamment, sans interférence.

---

## 🔄 Contenu injecté dynamiquement (CMS Load, modals, AJAX)

Le script tourne à `DOMContentLoaded` et traite tout ce qui est présent dans le DOM à ce moment-là. Pour des combos injectés après coup (modal AJAX, contenu lazy-loadé), relance le script :

```js
window.WU.combine.init();
```

`init()` est **idempotent** : une cible déjà traitée (ou en cours de chargement) est ignorée, seuls les **nouveaux** combos (cibles + sources) sont traités. `init()` renvoie une promesse résolue quand ils sont prêts.

---

## ⚙️ Comportement

| Situation | Résultat |
|---|---|
| Liste cible vide (Webflow ne rend que `.w-dyn-empty`) | Un conteneur `.w-dyn-items` est créé dans la cible (classes reprises de la source) et reçoit les items des sources ; l'empty state est masqué |
| Liste source vide | Les items de la cible s'affichent normalement |
| Les deux listes vides | La liste cible est masquée (`display: none`) |
| `wu-combine-sort-type` absent | Pas de tri, concaténation simple (cible d'abord, puis source) |
| `wu-combine-limit` absent | Tous les items sont conservés |
| Item sans `wu-combine-sort-value`, ou valeur vide (avec tri activé) | Renvoyé en fin de liste, en `asc` comme en `desc` |
| Date ou nombre invalide (`wu-combine-sort-type="date"` / `"number"`) | Traité comme une valeur vide : fin de liste |
| Valeurs de tri égales | L'ordre d'origine est conservé (cible, puis sources dans l'ordre du DOM, page après page) |
| Liste avec pagination Webflow | Toutes ses pages sont chargées puis fusionnées ; sa pagination native est retirée (ou reprise comme contrôles) |
| Arrivée sur une page native (`?xxxx_page=3`) | Les autres pages sont chargées, rien ne manque |
| Une page ne se charge pas | Avertissement en console, la liste est rendue avec les items obtenus |
| `wu-combine-limit` + `wu-combine-per-page` | La limite s'applique d'abord, puis la pagination |
| `wu-combine-per-page` + page hors bornes dans l'URL | Ramenée à la première / dernière page |

---

## ⚠️ Limitations

- **Filtres / tri natif Webflow** : appliqués **avant** le script. Le script reçoit déjà les items filtrés. Utiliser le tri Webflow par défaut pour préfiltrer, et le script pour fusionner.
- **SEO** : seuls les items rendus par Webflow sur la page (première page de chaque liste) sont dans le HTML initial ; les pages suivantes sont chargées en JS.
- **Custom code et pages chargées** : seul le HTML des pages suivantes est récupéré ; les scripts et interactions de ces pages ne sont pas exécutés.
- **Interactions IX2** : les interactions sur les items réinjectés peuvent ne pas se déclencher. Solution : poser les triggers sur des éléments parents stables.
- **Listes imbriquées (nested collections)** : seuls les items de premier niveau de chaque liste (cible et sources) sont combinés, ceux des collections imbriquées restent dans leur item.
- **CMS limit** : Webflow limite chaque Collection List à 100 items par page. Activer la pagination Webflow pour aller au-delà : toutes les pages sont chargées.
- **Validation HTML W3C** : les attributs préfixés `wu-` (sans `data-`) sont signalés comme invalides par le validator W3C. Aucun impact réel sur les navigateurs, le SEO, le rendu ou l'accessibilité — c'est la même approche que Finsweet, Alpine.js, HTMX et Vue.

---

## 🐛 Debug

1. Le wrapper cible a-t-il bien `wu-combine="…"` ?
2. Le wrapper source a-t-il bien `wu-combine-source="…"` avec le **même** nom (sensible à la casse) ?
3. Chaque item a-t-il un `wu-combine-sort-value` non vide (si tri activé) ? Inspecter dans la console.
4. Le site est-il publié ? Le custom code ne tourne pas en Preview.
5. La liste source disparaît-elle du DOM après chargement ? Si oui, le script s'exécute bien.
6. Console (F12) : une erreur JavaScript, ou un avertissement `[wu] combine` (page non chargée, liste introuvable) ?
7. Pagination : onglet **Network**, filtrer sur `_page=` pour voir les pages chargées. Le page count est-il bien activé sur chaque liste ?

---

## 📄 Changelog

- **v1.0.0** — Version initiale : fusion, tri (date/number/string), limite, support multi-combos. Attributs préfixés `wu-combine-`.
- **v1.1.0** — Expose `init()` sur `window.WU.combine` pour ré-init après injection dynamique.
- **v2.0.0-alpha.1** — Corrections : en `desc`, les items sans valeur de tri passaient en tête (et restaient avec `limit`) ; ils sont désormais en fin de liste dans les deux sens. Comparateur cohérent pour les valeurs vides et les dates / nombres invalides. Si la liste cible est vide, les items des sources sont réinjectés dans un conteneur créé pour l'occasion au lieu d'être perdus. Les sources ne sont retirées qu'après réinjection.
- **v2.0.0-alpha.2** — Pagination : les pages Webflow des listes paginées sont chargées et fusionnées (`wu-combine-load`), la liste combinée peut être repaginée côté client (`wu-combine-per-page`, contrôles `wu-combine-prev` / `-next` / `-page-button` / `-current` / `-total` / `-count`, ou reprise de la pagination native), page dans l'URL (`wu-combine-url`), remontée en haut de liste (`wu-combine-scroll`). `init()` devient idempotent et renvoie une promesse ; ajout de `WU.combine.ready`, `WU.combine.goTo()` et de l'événement `wu-combine:render`. Les sources ne combinent plus les items des collections imbriquées.
