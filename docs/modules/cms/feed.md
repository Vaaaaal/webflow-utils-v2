# cms/feed

> **Statut : v2.0.0-alpha — en test.** Page de test locale : `npm run serve` puis `/test/feed.html`.

Construit un **flux de contenus** à partir d'une ou plusieurs Collection Lists Webflow : chargement de **toutes** leurs pages, fusion, **tri**, **recherche**, puis affichage en **pagination numérotée**, **« load more »**, **défilement infini** ou en une fois. Tout est piloté par des **custom attributes** posés dans le Designer.

> Cas d'usage typique : une page « Ressources » qui mélange articles de blog, livres blancs et cas clients, avec une recherche et une pagination.
>
> Pour un simple bloc « 3 derniers contenus », utiliser [`cms/combine`](./combine.md), plus léger. Pour une liste issue d'une seule collection avec des filtres riches, Finsweet Attributes reste adapté.

---

## 🧠 Concepts

- **Flux** : identifié par un nom (`wu-feed="ressources"`). Tous les éléments qui portent ce nom (listes, recherche, pagination…) travaillent ensemble. Plusieurs flux peuvent cohabiter sur une page.
- **Liste cible** : la Collection List qui reste dans le DOM et affiche le flux.
- **Listes sources** : les autres Collection Lists du flux. Leurs items sont déplacés dans la cible, puis elles sont retirées du DOM. Chaque liste garde son propre modèle d'item : des cartes différentes par collection sont possibles.
- **Champs** : des noms posés sur les éléments d'une carte (`wu-feed-field="titre"`). Ils indiquent où se trouvent les données, quelle que soit la structure de chaque carte. La recherche et le tri s'appuient dessus — et les filtres d'une version future aussi.
- **Pipeline** : à chaque changement (recherche, page…), le flux repart de la liste complète en mémoire :

  **charger → fusionner → trier → rechercher → afficher**

---

## 📦 Installation

```html
<script async type="module" src="https://cdn.jsdelivr.net/npm/@vaaal/webflow-utils@next/dist/wu.js" wu-feed></script>
```

À coller dans **Project Settings → Custom Code → Footer Code** (ajouter `wu-feed` à côté des autres modules du loader). Script seul : `dist/standalone/cms/feed.js`. npm : `@vaaal/webflow-utils/cms/feed`.

---

## 🏷️ Attributs

### Sur la liste cible (Collection List Wrapper)

| Attribut | Valeurs | Défaut |
|---|---|---|
| `wu-feed` | nom du flux (obligatoire) | — |
| `wu-feed-label` | libellé de la collection (ex. `Blog`), exposé comme champ `source` | — |
| `wu-feed-load` | `all` : charger toutes les pages Webflow des listes paginées · `first` : seulement la page rendue | `all` |
| `wu-feed-sort-field` | nom du champ servant au tri | pas de tri (ordre cible puis sources) |
| `wu-feed-sort-type` | `date` / `number` / `string` | `string` |
| `wu-feed-sort-dir` | `asc` / `desc` | `asc` |
| `wu-feed-limit` | entier : nombre maximum d'items dans le flux, appliqué après le tri | pas de limite |
| `wu-feed-mode` | `pagination` / `more` / `infinite` / `all` | `pagination` si `per-page` est défini, sinon `all` |
| `wu-feed-per-page` | entier : items par page (`pagination`) ou par lot (`more`, `infinite`) | — |
| `wu-feed-page-siblings` | nombre de numéros affichés de chaque côté de la page courante | `1` |
| `wu-feed-page-boundary` | nombre de numéros toujours affichés au début et à la fin | `1` |
| `wu-feed-infinite-offset` | distance en px avant la fin de la liste à laquelle le lot suivant s'affiche | `400` |
| `wu-feed-url` | `false` : ne pas écrire la page ni la recherche dans l'URL | URL active |
| `wu-feed-scroll` | `false` : ne pas remonter en haut du flux au changement de page | remonte si le haut est sorti de l'écran (sous le header fixe éventuel, détecté automatiquement) |
| `wu-feed-scroll-offset` | marge en px au-dessus du point de remontée (remplace la détection du header) | hauteur du header fixe / sticky détecté |

Posé par le script : `wu-feed-state` = `loading` pendant le chargement, puis `ready`.

### Sur chaque liste source (Collection List Wrapper)

| Attribut | Valeurs |
|---|---|
| `wu-feed-source` | nom du flux (obligatoire) |
| `wu-feed-label` | libellé de la collection, exposé comme champ `source` (optionnel) |

### Dans les cartes (éléments d'un Collection Item)

| Attribut | Valeurs |
|---|---|
| `wu-feed-field` | nom du champ porté par l'élément (ex. `titre`, `extrait`, `date`) |
| `wu-feed-field-value` | valeur brute du champ, si elle diffère du texte affiché (ex. date ISO bindée depuis le CMS) |

- La **valeur** d'un champ est `wu-feed-field-value` si présent, sinon le texte de l'élément (espaces normalisés).
- **Éléments masqués** : le texte est lu dans le DOM (`textContent`), pas à l'écran. Un élément caché dans la carte (`display: none`, classe masquée, visibilité conditionnelle Webflow) est lu comme les autres. Pratique pour un champ « mots-clés » invisible, cherché sans être affiché. Le contenu des balises `<script>`, `<style>` et `<template>` (ex. Embed) est ignoré.
- Le même champ peut apparaître plusieurs fois dans une carte (ex. plusieurs tags) : toutes les valeurs sont gardées.
- `wu-feed-field` peut être posé sur le Collection Item lui-même (ex. une date en `wu-feed-field-value`, sans élément visible).
- Champ virtuel **`source`** : le `wu-feed-label` de la liste d'origine de la carte.
- Un champ absent d'une carte vaut « vide ». Pour le tri, les cartes sans valeur (ou avec une date / un nombre invalide) sont **toujours en fin de liste**, en `asc` comme en `desc`.

> 💡 Dates : binder le champ CMS en format ISO `YYYY-MM-DD` dans `wu-feed-field-value`, et afficher la date formatée à côté.

### Recherche

Sur le **champ texte** de recherche (`<input>`) :

| Attribut | Valeurs | Défaut |
|---|---|---|
| `wu-feed-search` | nom du flux (obligatoire) | — |
| `wu-feed-search-trigger` | `input` : pendant la frappe · `submit` : à la validation (Entrée, bouton) · `both` | `both` |
| `wu-feed-search-debounce` | délai en ms après la dernière frappe (modes `input` / `both`) | `300` |
| `wu-feed-search-min` | nombre minimum de caractères ; en dessous, pas de recherche (tout le flux) | `2` |
| `wu-feed-search-fields` | champs cherchés, séparés par des virgules (ex. `titre,extrait`) | tout le texte de la carte (éléments masqués compris) |
| `wu-feed-search-fuzzy` | tolérance aux fautes : `auto` (selon la longueur des mots) ou un entier (nombre max. d'erreurs par mot) | désactivée |

Autres éléments (valeur = nom du flux) :

| Attribut | Élément | Rôle |
|---|---|---|
| `wu-feed-search-submit` | bouton | Lance la recherche (utile hors formulaire ; dans un formulaire, le bouton submit suffit) |
| `wu-feed-search-clear` | n'importe quel élément (icône, bouton, lien) | Vide le champ, réaffiche tout le flux et redonne le focus au champ. Reçoit la classe `is-active` quand le champ contient du texte (pour ne l'afficher qu'à ce moment). Accessible au clavier : `role="button"` et `tabindex="0"` ajoutés si l'élément n'est ni un lien ni un bouton |

### Affichage et état (valeur = nom du flux, n'importe où dans la page)

| Attribut | Élément | Rôle |
|---|---|---|
| `wu-feed-results` | texte | Nombre de résultats (après recherche) |
| `wu-feed-total` | texte | Nombre total d'items du flux (sans recherche) |
| `wu-feed-shown` | texte | Nombre d'items affichés (utile en `more` / `infinite` : « 12 sur 38 ») |
| `wu-feed-query` | texte | Terme recherché (ex. « Résultats pour « daf » ») |
| `wu-feed-empty` | bloc | Affiché seulement quand il n'y a aucun résultat (classe `is-active`) |
| `wu-feed-loader` | bloc | Affiché seulement pendant le chargement initial (classe `is-active`) |
| `wu-feed-scroll-anchor` | élément | Point où remonte la page au changement de page (ex. la barre de recherche). Par défaut : le haut de la liste |

### Pagination (`wu-feed-mode="pagination"`)

| Attribut | Élément | Rôle |
|---|---|---|
| `wu-feed-prev` | lien / bouton | Page précédente. `is-disabled` + `aria-disabled` en page 1 |
| `wu-feed-next` | lien / bouton | Page suivante. `is-disabled` + `aria-disabled` en dernière page |
| `wu-feed-page-button` | lien / bouton **modèle** | Cloné pour chaque numéro. Page courante : `is-active` + `aria-current="page"` ; ellipses : `is-ellipsis` |
| `wu-feed-page-number` | texte dans le modèle | Optionnel : reçoit le numéro (sinon tout le texte du bouton) |
| `wu-feed-current` | texte | Numéro de la page courante |
| `wu-feed-pages` | texte | Nombre de pages |
| `wu-feed-pagination` | bloc parent des contrôles | Masqué (`display: none`, il ne prend plus de place) quand il n'y a qu'une page ou aucun résultat |

Numéros affichés, avec `siblings` = 1 et `boundary` = 1 sur 8 pages :

| Page courante | Affichage |
|---|---|
| 1 | `1 2 … 8` |
| 2 | `1 2 3 … 8` |
| 5 | `1 … 4 5 6 7 8` (7 seul n'est pas remplacé par une ellipse) |
| 8 | `1 … 7 8` |

Une ellipse ne remplace jamais un seul numéro : `1 … 3` devient `1 2 3`.

**Sans aucun contrôle posé** (`prev`, `next` ou `page-button`), le script reprend la pagination native de la liste cible (ou d'une source) avec son style Designer, comme dans Webflow : « Previous » masqué en page 1, « Next » en dernière page, page count `2 / 8`.

### Load more (`wu-feed-mode="more"`)

| Attribut | Élément | Rôle |
|---|---|---|
| `wu-feed-more` | lien / bouton | Affiche le lot suivant (`per-page` items de plus). Masqué quand tout est affiché |

### Défilement infini (`wu-feed-mode="infinite"`)

Le lot suivant s'affiche automatiquement quand la fin de la liste approche (`wu-feed-infinite-offset`). Un bouton `wu-feed-more` éventuel reste utilisable (accessibilité, clavier) et se masque de la même façon.

---

## ⚙️ Comportement

### Chargement des pages Webflow

- Si une liste (cible ou source) a la **pagination native** activée, ses autres pages sont chargées en arrière-plan (`fetch`, lecture du HTML) et tous ses items sont ajoutés au flux. Cela contourne aussi la limite de 100 items par liste.
- **« Show page count » activé** : le nombre de pages est connu, toutes les pages sont chargées **en parallèle**, avec **une requête par numéro de page pour toutes les listes** (`?a_page=2&b_page=2`). Si une liste n'a pas été rendue à la bonne page dans la requête groupée, elle est rechargée seule.
- **Sans page count** : le script suit les liens « Next » / « Previous » page après page, liste par liste (plus lent).
- Au plus **6 requêtes simultanées**, mises en cache (une URL = une requête).
- Arrivée sur une page native (`?a_page=3`) : les autres pages sont chargées, rien ne manque.
- Une page qui ne se charge pas : avertissement en console, le flux est rendu avec les items obtenus.
- Les listes sont retrouvées dans les pages chargées par leurs attributs `wu-feed` / `wu-feed-source` et leur rang dans la page.
- Après fusion, la pagination native des listes est retirée (ou reprise comme contrôles, voir plus haut).

### Recherche

- Insensible à la **casse** et aux **accents** (« equipe » trouve « Équipe »).
- Plusieurs mots : une carte doit contenir **tous** les mots, dans n'importe quel ordre et n'importe quels champs cherchés.
- Recherche par sous-chaîne (« fina » trouve « Financement »).
- **Tolérance aux fautes** (`wu-feed-search-fuzzy`, optionnelle) : chaque mot cherché peut différer d'un passage du texte par un nombre limité d'erreurs (lettre en trop, en moins, remplacée ou deux lettres inversées). « finacement » et « finnancement » trouvent « Financement ».
  - `auto` : 0 erreur pour les mots de 1 à 3 lettres, 1 erreur de 4 à 7 lettres, 2 erreurs à partir de 8 lettres.
  - un entier (ex. `1`) : ce nombre d'erreurs pour tous les mots de 4 lettres et plus ; les mots plus courts restent exacts (sinon « daf » trouverait « de », « le »…).
  - L'ordre d'affichage reste celui du tri : pas de classement par pertinence.
- Le texte cherché est indexé une fois au chargement : la recherche est instantanée, même sur plusieurs centaines d'items.
- Une nouvelle recherche ramène à la **page 1** (ou au premier lot).
- Le formulaire qui contient le champ est intercepté : la page ne se recharge pas, et un Form Block Webflow n'envoie **pas** de soumission de formulaire. Le champ peut être dans un Form Block, un élément Search de Webflow ou un simple `div`.
- `Échap` dans le champ vide la recherche.
- Moins de `wu-feed-search-min` caractères : le flux complet est affiché (pas de résultat vide).

### URL

En mode `pagination`, la page courante est écrite dans l'URL : `?{nom}_page=3`. La recherche aussi : `?{nom}_q=daf`. On peut partager le lien, recharger, et utiliser le bouton retour du navigateur. Une recherche tapée remplace l'entrée d'historique (pas une entrée par frappe) ; un changement de page en ajoute une. En `more` / `infinite`, seule la recherche est écrite. `wu-feed-url="false"` désactive tout.

### Cas limites

| Situation | Résultat |
|---|---|
| Liste cible vide (seulement `.w-dyn-empty`) | Un conteneur d'items est créé (classes reprises d'une source) ; l'empty state Webflow est masqué |
| Toutes les listes vides | Le flux est masqué ; `wu-feed-empty` est affiché |
| Recherche sans résultat | Conteneur vide, `wu-feed-empty` affiché ; pagination native masquée, contrôles perso désactivés et sans numéros |
| Une seule page de résultats | Pagination masquée (contrôles natifs) ou `prev` et `next` en `is-disabled` (contrôles perso) |
| Page ou recherche hors bornes dans l'URL | Page ramenée à la première / dernière |
| Valeurs de tri égales | Ordre d'origine conservé (cible, puis sources dans l'ordre du DOM, page après page) |
| `limit` + `per-page` | La limite s'applique d'abord, puis la pagination |
| Collections imbriquées dans une carte | Seuls les items de premier niveau forment le flux |

### Idempotence

`init()` traite les flux présents dans le DOM. Un flux déjà traité ou en cours de chargement est ignoré : seuls les **nouveaux** flux sont traités. `init()` renvoie une promesse résolue quand ils sont prêts.

---

## 🛠️ Mise en place dans Webflow

1. **Collections** : pour trier, prévoir dans chaque collection un champ commun (ex. une date de publication).
2. **Collection Lists** : une par collection, sur la même page. Sur chacune : **Paginate items** (jusqu'à 100 par page : moins de pages = moins de requêtes) et **Show page count**. Trier et limiter nativement n'est plus nécessaire : le flux charge tout.
3. **Attributs des listes** : `wu-feed="ressources"` sur la cible (+ réglages), `wu-feed-source="ressources"` sur les autres.
4. **Champs** : dans chaque carte, `wu-feed-field="titre"` sur le titre, `wu-feed-field="extrait"` sur l'extrait, `wu-feed-field="date"` + `wu-feed-field-value` (date ISO) pour le tri…
5. **Recherche** : `wu-feed-search="ressources"` sur l'input, avec ses réglages.
6. **Pagination** : poser les contrôles (`prev`, `next`, modèle de bouton) ou laisser la pagination native de la cible.
7. **État vide** : un bloc `wu-feed-empty="ressources"` (« Aucun résultat »).
8. **CSS anti-flash** : voir [ci-dessous](#-css-anti-flash-et-designer).
9. **Publier** : le custom code ne tourne que sur le site publié.

---

## 🎨 CSS anti-flash et Designer

Ces règles masquent, avant que le script ait tourné, ce qui ne doit pas apparaître (listes sources, état vide, loader, bouton d'effacement). Le script affiche ensuite chaque élément quand il le faut.

Les coller dans un **Embed** placé en haut de la page (ou dans un composant global). Le préfixe `html:not(.wf-design-mode)` les désactive dans le **Designer** — Webflow pose la classe `wf-design-mode` sur le canvas — : les éléments y restent visibles et stylables, et ne sont masqués que sur le site publié.

```html
<style>
  html:not(.wf-design-mode) [wu-feed-source] { display: none; }
  html:not(.wf-design-mode) [wu-feed][wu-feed-state="loading"] { opacity: 0; }
  html:not(.wf-design-mode) [wu-feed-empty]:not(.is-active),
  html:not(.wf-design-mode) [wu-feed-loader]:not(.is-active) { display: none; }
  html:not(.wf-design-mode) [wu-feed-search-clear]:not(.is-active) { display: none; }
</style>
```

> ⚠️ `wf-design-mode` est une classe interne de Webflow, utilisée par la communauté mais non documentée officiellement. Si un jour les éléments disparaissent du canvas, la solution de repli est de coller ces mêmes règles **sans le préfixe** dans **Project Settings → Custom Code → Head**, qui n'est pas appliqué dans le Designer.

Le script affiche ces éléments en leur ajoutant la classe `is-active` (état vide, loader, bouton d'effacement) ou un état (`wu-feed-state`). Sans ce CSS, il les masque lui-même en inline une fois chargé, mais ils sont visibles le temps que le script démarre.

> Les classes d'état posées par le script (`is-active`, `is-disabled`, `is-ellipsis`) se stylent en combo class dans le Designer, comme d'habitude.

---

## 📝 Exemple : page Ressources

```html
<!-- Recherche -->
<form>
  <input type="text" placeholder="Rechercher un article, un sujet, une expertise…"
         wu-feed-search="ressources"
         wu-feed-search-trigger="both"
         wu-feed-search-debounce="300"
         wu-feed-search-fields="titre,extrait,categorie">
  <button type="submit">🔍</button>
</form>

<!-- Liste cible : articles -->
<div class="w-dyn-list" wu-feed="ressources" wu-feed-label="Blog"
     wu-feed-sort-field="date" wu-feed-sort-type="date" wu-feed-sort-dir="desc"
     wu-feed-per-page="12" wu-feed-page-siblings="1">
  <div role="list" class="w-dyn-items">
    <div role="listitem" class="w-dyn-item">
      <span wu-feed-field="date" wu-feed-field-value="2026-11-14">Novembre 2026</span>
      <h3 wu-feed-field="titre">Financement : préparer son dossier bancaire avec un DAF</h3>
      <p wu-feed-field="extrait">Ce que les banques attendent…</p>
    </div>
  </div>
  <div class="w-pagination-wrapper">…</div>
</div>

<!-- Listes sources : livres blancs, cas clients -->
<div class="w-dyn-list" wu-feed-source="ressources" wu-feed-label="Livres blancs">…</div>
<div class="w-dyn-list" wu-feed-source="ressources" wu-feed-label="Cas clients">…</div>

<!-- État vide -->
<div wu-feed-empty="ressources">Aucune ressource ne correspond à « <span wu-feed-query="ressources"></span> ».</div>

<!-- Pagination -->
<div class="pagination">
  <a href="#" class="pagination_arrow" wu-feed-prev="ressources">←</a>
  <a href="#" class="pagination_number" wu-feed-page-button="ressources">1</a>
  <a href="#" class="pagination_arrow" wu-feed-next="ressources">→</a>
</div>
```

Le bloc « Parlons de votre besoin » inséré dans la grille se gère avec le module [`cms/insert`](./insert.md).

---

## 📡 Événements et API

```js
// Tous les flux présents au chargement sont prêts
await window.WU.feed.ready;

// Piloter un flux
const feed = window.WU.feed.get('ressources');
feed.search('daf');      // lance une recherche
feed.goTo(3);            // page 3 (mode pagination)
feed.more();             // lot suivant (modes more / infinite)
feed.state;              // { page, pages, perPage, shown, results, total, query }

// À chaque rendu (premier affichage, recherche, page, lot)
document.addEventListener('wu-feed:render', e => {
  const { name, page, pages, perPage, shown, results, total, query, items } = e.detail;
  // items : cartes ajoutées au DOM par ce rendu
});
```

L'événement part de la liste cible et remonte le DOM (`bubbles`). Les modules qui traitent les cartes au chargement de la page (ex. `localize-date`) ne voient que les cartes présentes à ce moment : traiter les autres dans un listener `wu-feed:render`.

---

## ⚠️ Limitations

- **SEO** : seuls les items rendus par Webflow (première page de chaque liste) sont dans le HTML initial ; le reste est chargé en JS.
- **Pages chargées** : seul leur HTML est lu ; leurs scripts et interactions ne sont pas exécutés.
- **Interactions IX2** : elles peuvent ne pas se déclencher sur les cartes déplacées ou chargées. Poser les triggers sur des éléments parents stables.
- **Pas de filtres en V1** : prévus dans une version future, sur les mêmes champs (`wu-feed-field`).
- **Recherche** : pas de classement par pertinence (l'ordre du tri est conservé), y compris avec la tolérance aux fautes.
- **Coût** : une requête par page Webflow supplémentaire (groupées si page count). Exemple : 3 collections de 250 items paginées par 100, avec page count = 2 requêtes.
- **Validation W3C** : les attributs `wu-` sans `data-` sont signalés par le validator, sans impact réel (même approche que Finsweet, Alpine.js, HTMX).

---

## 🐛 Debug

1. Les listes ont-elles le même nom dans `wu-feed` et `wu-feed-source` (sensible à la casse) ?
2. La cible passe-t-elle à `wu-feed-state="ready"` ? Sinon, voir la console.
3. Console (F12) : avertissements `[wu] feed` (page non chargée, liste introuvable, champ de tri absent).
4. Onglet **Network**, filtre `_page=` : les pages sont-elles chargées ? Le page count est-il activé sur chaque liste ?
5. Recherche sans effet : les noms de `wu-feed-search-fields` correspondent-ils aux `wu-feed-field` des cartes ?
6. Le site est-il publié ? Le custom code ne tourne pas en Preview.

---

## 📄 Changelog

- **v2.0.0-alpha.2** — Version initiale : chargement des pages Webflow (requêtes groupées), fusion, tri par champ, recherche (déclenchement, debounce, longueur minimale, champs, tolérance aux fautes), modes pagination / more / infinite / all, contrôles personnalisés (bloc `wu-feed-pagination` masqué s'il n'y a qu'une page), remontée en haut du flux sous le header fixe (ancre `wu-feed-scroll-anchor`, marge `wu-feed-scroll-offset`), état vide, réinitialisation, URL, API et événement `wu-feed:render`.
