# animation/page-transition

Transitions de page **sans Barba** : le module intercepte les clics sur les liens internes, joue une animation de sortie (un overlay animé avec GSAP), puis laisse le navigateur charger la page suivante normalement. La page d'arrivée joue l'animation d'entrée. Tout est piloté par des **custom attributes**, aucune config JS à modifier.

> Pourquoi pas Barba ? Barba remplace le contenu de la page sans la recharger : IX2, Finsweet, les formulaires Webflow et les scripts propres à chaque page ne se relancent pas, et il faut tout ré-initialiser à la main. Ici, chaque page est un **vrai chargement** : tout se relance tout seul, comme sans transition.

---

## 📦 Installation

Il faut **deux morceaux** : un snippet dans le `<head>` et le script en footer.

### 1. Snippet `<head>` (obligatoire, à coller inline)

À coller dans **Project Settings → Custom Code → Head Code**. Il doit rester **inline** (pas de `<script src>`) : il s'exécute avant le premier rendu pour que la page d'arrivée soit couverte sans flash. Le contenu est aussi dispo dans [`head.html`](../../../snippets/page-transition/head.html).

```html
<style>
  [wu-transition="overlay"] { position: fixed; inset: 0; visibility: hidden; pointer-events: none; }
  html.wu-transition-pending [wu-transition="overlay"] { visibility: visible; pointer-events: auto; }
</style>
<script>
  (function () {
    var d = document.documentElement, s = document.currentScript, k = 'wu-transition', t = 0;
    window.WU = window.WU || {};
    WU._transitionHead = true;
    try { t = +sessionStorage.getItem(k) || 0; sessionStorage.removeItem(k); } catch (e) {}
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var arrival = Date.now() - t < 10000;
    var first = s && s.hasAttribute('wu-transition-first-load') && s.getAttribute('wu-transition-first-load') !== 'false';
    if (arrival) { d.classList.add('wu-transition-arrival'); WU._transitionArrival = true; }
    // Retient les apparitions wu-animate (animate.js) jusqu'au retrait de l'overlay
    WU._transitionRelease = function () {
      if (WU._transitionReleased) return;
      WU._transitionReleased = true;
      var h = document.querySelectorAll('[wu-animate-applied="wu-transition"]');
      for (var i = 0; i < h.length; i++) h[i].removeAttribute('wu-animate-applied');
      if (h.length && WU.animate && WU.animate.init) WU.animate.init();
    };
    if ((arrival || first) && !(s && s.getAttribute('wu-transition-hold-animate') === 'false')) {
      document.addEventListener('DOMContentLoaded', function () {
        if (WU._transitionReleased) return;
        var a = document.querySelectorAll('[wu-animate]:not(script), [wu-animate-group]');
        for (var i = 0; i < a.length; i++) if (!a[i].hasAttribute('wu-animate-applied')) a[i].setAttribute('wu-animate-applied', 'wu-transition');
      }, { once: true });
    }
    if (arrival || first) {
      d.classList.add('wu-transition-pending');
      WU._transitionFallback = setTimeout(function () { d.classList.remove('wu-transition-pending'); WU._transitionRelease(); }, 4000);
    }
  })();
</script>
```

### 2. Script en footer

> **v2** — les custom attributes du module sont identiques à la v1. Seule l'installation change.

### Via le loader (recommandé)

Une seule balise pour tous les modules : ajouter `wu-transition` à la balise du loader (à côté des autres modules utilisés sur le site).

```html
<script async type="module" src="https://cdn.jsdelivr.net/npm/@vaaal/webflow-utils@next/dist/wu.js" wu-transition></script>
```

À coller dans **Project Settings → Custom Code → Footer Code**.

> GSAP : utilisé s'il est déjà sur la page, sinon chargé automatiquement — et seulement si la page contient un overlay `wu-transition="overlay"`.

### Script seul (comme en v1)

```html
<script src="https://cdn.jsdelivr.net/npm/@vaaal/webflow-utils@next/dist/standalone/animation/page-transition.js"></script>
```

### Via npm

```js
import { start } from '@vaaal/webflow-utils';
import mod from '@vaaal/webflow-utils/animation/page-transition';
start(mod);
```

---

## 🧠 Concepts

- **Overlay** : l'élément qui couvre l'écran pendant la transition (`wu-transition="overlay"`). Tu le styles librement dans Webflow (couleur, logo, texte…). Son état « couvrant » = l'overlay tel que stylé (plein écran, sans transform) ; le module gère sa position, son opacité et son clip-path selon le preset.
- **Sortie (leave)** : au clic sur un lien interne, l'overlay passe de caché à couvrant, puis le navigateur charge la page suivante.
- **Entrée (enter)** : la page d'arrivée s'affiche **déjà couverte** (grâce au snippet `<head>`), puis l'overlay se retire.
- **Page** (optionnel) : un wrapper `wu-transition="page"` qui bouge légèrement en même temps que l'overlay (presets `slide-*` et `wipe-*`).

Comment la page d'arrivée sait qu'elle doit arriver couverte : juste avant de naviguer, le module écrit un horodatage dans `sessionStorage`. Le snippet `<head>` de la page suivante le lit (et l'efface) : s'il date de moins de 10 s, la page arrive couverte. Une arrivée directe (URL tapée, lien externe, refresh) n'est donc **pas** couverte, sauf avec `wu-transition-first-load` (voir plus bas).

---

## 🏷️ Attributs

### Sur l'overlay

| Attribut | Valeurs | Obligatoire | Défaut |
|---|---|---|---|
| `wu-transition` | `overlay` | ✅ | — |
| `wu-transition-preset` | nom du preset (voir ci-dessous) | ❌ | `fade` |
| `wu-transition-duration` | secondes (ex. `1`) | ❌ | celle du preset, sinon `0.8` |
| `wu-transition-ease` | ease GSAP (ex. `expo.inOut`) | ❌ | celle du preset, sinon `power3.inOut` |
| `wu-transition-enter-delay` | secondes pendant lesquelles l'overlay reste affiché avant de se retirer (pour laisser voir un logo par ex.) | ❌ | `0` |
| `wu-transition-wait` | `dom` / `load` : à l'arrivée, attendre le HTML (`dom`) ou aussi les images et polices (`load`, 5 s maximum) | ❌ | `dom` |
| `wu-transition-prefetch` | `true` / `false` : précharge la page au survol d'un lien | ❌ | `true` |

### Sur un wrapper de contenu (optionnel)

| Attribut | Valeurs | Défaut |
|---|---|---|
| `wu-transition` | `page` | — |

### Sur un lien (ou un de ses parents)

| Attribut | Valeurs | Défaut |
|---|---|---|
| `wu-transition-ignore` | présence seule : ce lien (ou tous les liens du bloc) navigue sans transition | — |

### Sur la balise `<script>` du snippet `<head>`

| Attribut | Valeurs | Défaut |
|---|---|---|
| `wu-transition-first-load` | présence seule : couvre aussi les arrivées directes (effet « loader » à chaque chargement) | absent |
| `wu-transition-hold-animate` | `false` : ne pas retenir les apparitions `wu-animate` pendant l'entrée (voir « Avec les autres modules ») | retenues |

```html
<script wu-transition-first-load>
  (function () { … })();
</script>
```

### Presets disponibles

| Preset | Sortie | Entrée |
|---|---|---|
| `fade` | fondu de l'overlay | fondu inverse |
| `slide-up` | monte depuis le bas | part vers le haut |
| `slide-down` | descend depuis le haut | part vers le bas |
| `slide-left` | arrive depuis la droite | part vers la gauche |
| `slide-right` | arrive depuis la gauche | part vers la droite |
| `wipe-up` | se dévoile de bas en haut (clip-path, l'overlay ne bouge pas) | se replie vers le haut |
| `wipe-down` | se dévoile de haut en bas | se replie vers le bas |
| `circle` | cercle qui s'ouvre **depuis le point cliqué** | cercle qui se referme au centre |

---

## 🛠️ Mise en place dans Webflow

### 1. Créer l'overlay

1. Ajouter un **Div Block** (idéalement dans un **composant** posé sur toutes les pages, ou dans un composant global type navbar/footer).
2. Le styler comme l'écran de transition : couleur de fond, logo centré, etc. Il n'est pas nécessaire de le passer en `position: fixed`, le snippet `<head>` s'en charge.
3. Lui donner un **z-index élevé** (ex. `9999`) pour qu'il passe au-dessus de la navbar.
4. **Settings (D) → Custom Attributes** :
   - `wu-transition` = `overlay`
   - `wu-transition-preset` = `slide-up` *(optionnel)*

> 💡 Pour qu'il ne te cache pas la page dans le Designer, ajoute l'**aperçu Designer** (voir [la section dédiée](#-aperçu-dans-le-designer)) : l'overlay devient une petite vignette dans un coin du canvas. Alternative sans code : passer sa **classe** en **Visibility: Hidden** dans le **Style panel** (Effects) ; le module gère la visibilité lui-même sur le site publié.
>
> ⚠️ **Ne pas utiliser** :
> - le réglage **Visibility** de l'onglet **Settings (D)** (l'icône œil « Hidden » des conditions de visibilité) : Webflow **retire alors l'élément du HTML publié**, le module ne le trouve pas et aucune transition ne se joue ;
> - `display: none` sur la classe : l'overlay ne pourrait pas s'afficher.

### 2. (Recommandé) Ajouter l'aperçu Designer

Voir [Aperçu dans le Designer](#-aperçu-dans-le-designer) : un Embed à glisser dans l'overlay.

### 3. (Optionnel) Marquer le wrapper de contenu

Sur le wrapper principal de la page (ex. `main` ou `.page-wrapper`) :

- `wu-transition` = `page`

### 4. Coller les deux snippets, publier et tester

Le custom code ne s'exécute que sur le site **publié** (pas en Preview, ni dans le Designer ou l'Editor).

---

## 📝 Exemple HTML complet

```html
<div class="transition-overlay" wu-transition="overlay" wu-transition-preset="slide-up" wu-transition-enter-delay="0.2">
  <img src="logo.svg" alt="">
</div>

<main wu-transition="page">
  <a href="/about">À propos</a>                       <!-- transition -->
  <a href="/contact#form">Contact</a>                 <!-- transition, puis scroll vers #form -->
  <a href="#faq">FAQ</a>                              <!-- ancre de la page : pas de transition -->
  <a href="https://exemple.com">Externe</a>           <!-- autre domaine : pas de transition -->
  <a href="/brochure.pdf" wu-transition-ignore>PDF</a> <!-- exclu manuellement -->
</main>
```

---

## 🎨 Aperçu dans le Designer

Sur le site publié, l'overlay est invisible au repos. Mais dans le Designer le module ne tourne pas : l'overlay apparaît tel que stylé, c'est-à-dire un bloc plein écran qui cache toute la page. Ce CSS le transforme, **dans le Designer uniquement**, en vignette en bas à droite du canvas : l'écran de transition entier réduit, aux bonnes proportions, entouré de pointillés et avec une étiquette « Page transition · overlay ».

**Mise en place**

1. Dans le composant, glisser un élément **Embed** **à l'intérieur** de l'overlay (`wu-transition="overlay"`).
2. Y coller le contenu de [`designer.html`](../../../snippets/page-transition/designer.html) (aussi ci-dessous).

C'est un Embed et non le Head Code parce que le Designer n'affiche que le CSS des Embeds. Tout est préfixé par `html.wf-design-mode`, une classe que Webflow pose sur `<html>` uniquement dans le Designer : **aucun effet sur le site publié**. Placé dans le composant, l'Embed suit l'overlay sur toutes les pages.

```html
<style>
  html.wf-design-mode [wu-transition="overlay"] {
    --wu-preview-scale: 0.22;
    position: fixed;
    inset: auto 0 0 auto;
    width: 100vw;
    height: 100vh;
    visibility: visible;
    opacity: 1;
    clip-path: none;
    transform: translate(-1.5rem, -1.5rem) scale(var(--wu-preview-scale));
    transform-origin: 100% 100%;
    outline: calc(2px / var(--wu-preview-scale)) dashed #4353ff;
    box-shadow: 0 0 0 calc(1px / var(--wu-preview-scale)) rgba(0, 0, 0, 0.08),
      0 calc(12px / var(--wu-preview-scale)) calc(32px / var(--wu-preview-scale)) rgba(0, 0, 0, 0.25);
    border-radius: calc(8px / var(--wu-preview-scale));
    overflow: hidden;
    z-index: 2147483000;
  }
  html.wf-design-mode [wu-transition="overlay"]::before {
    content: "Page transition · overlay";
    position: absolute;
    top: 0;
    left: 0;
    z-index: 2147483001;
    padding: calc(4px / var(--wu-preview-scale)) calc(8px / var(--wu-preview-scale));
    font: 600 calc(11px / var(--wu-preview-scale)) / 1.2 system-ui, -apple-system, sans-serif;
    letter-spacing: 0.02em;
    color: #fff;
    background: #4353ff;
    border-bottom-right-radius: calc(6px / var(--wu-preview-scale));
    pointer-events: none;
  }
  html.wf-design-mode [wu-transition="overlay"][wu-transition-preview="full"] {
    --wu-preview-scale: 1;
    inset: 0;
    transform: none;
    border-radius: 0;
    box-shadow: none;
    outline-offset: -2px;
  }
  html.wf-design-mode [wu-transition="overlay"][wu-transition-preview="hidden"] {
    display: none;
  }
</style>
```

**Changer d'aperçu** : attribut optionnel `wu-transition-preview` sur l'overlay.

| Valeur | Dans le Designer |
|---|---|
| *(absent)* | vignette en bas à droite |
| `full` | plein écran, pour éditer le contenu de l'overlay (logo, texte…) à taille réelle |
| `hidden` | masqué |

Pour une vignette plus grande ou plus petite, change `--wu-preview-scale` (par défaut `0.22`).

> ℹ️ `wf-design-mode` est une classe observée et utilisée par la communauté Webflow, pas documentée officiellement. Si Webflow la changeait un jour, l'aperçu disparaîtrait simplement, sans effet sur le site publié.

---

## 🔗 Quels liens déclenchent une transition ?

Un clic déclenche la transition seulement si **toutes** ces conditions sont remplies :

- lien interne (même domaine), en `http`/`https` ;
- pas une ancre vers la page courante (`#section`, lightbox, tabs Webflow…) ;
- pas de `target="_blank"` (ni autre target que `_self`), pas d'attribut `download` ;
- pas de Cmd / Ctrl / Shift / Alt enfoncé, clic gauche uniquement (le clic molette et Cmd+clic ouvrent toujours un nouvel onglet normalement) ;
- pas de `wu-transition-ignore` sur le lien ou un parent ;
- aucun autre script n'a déjà annulé le clic (`preventDefault`) : un lightbox, un slider ou Finsweet gardent la main ;
- on n'est pas dans l'Editor Webflow.

---

## 🧩 API JavaScript

```js
WU.transition.go('/contact');   // navigation avec transition (ex. depuis un bouton, un formulaire)
WU.transition.ready;            // Promise résolue quand l'entrée est terminée (ou immédiatement s'il n'y en a pas)
WU.transition.isTransitioning;  // true pendant une sortie ou une entrée
WU.transition.arrival;          // true si cette page a été atteinte via une transition
WU.transition.init();           // relit l'overlay et ses attributs (utile si tu le modifies dynamiquement)
WU.transition.presets;          // presets, extensibles (voir plus bas)
```

`go()` reste utilisable même sans GSAP ni overlay : il navigue alors normalement, sans animation.

### Événements

Émis sur `document` :

| Événement | Quand | `event.detail` |
|---|---|---|
| `wu:transition:leave` | au début de la sortie | `{ timeline, url, overlay, page }` |
| `wu:transition:enter` | au début de l'entrée | `{ timeline, overlay, page }` |
| `wu:transition:enter-complete` | overlay retiré, page utilisable | `{ overlay, page }` |

`timeline` est une timeline GSAP **en pause au moment de l'événement** : tu peux y ajouter tes propres tweens avant qu'elle démarre. À la sortie, la navigation part à la fin de la timeline **complète**, tweens ajoutés compris.

```html
<script>
  // Fait apparaître le logo de l'overlay une fois qu'il couvre l'écran
  document.addEventListener('wu:transition:leave', function (e) {
    e.detail.timeline.from(e.detail.overlay.querySelector('img'), { opacity: 0, y: 20, duration: 0.3 }, '>');
  });
</script>
```

### Classes sur `<html>` (pour du CSS)

| Classe | Présente |
|---|---|
| `wu-transition-pending` | entre le premier rendu et la prise en main du script (posée par le snippet `<head>`) |
| `wu-transition-arrival` | **toute la vie de la page**, si elle a été atteinte via une transition (posée par le snippet `<head>`, avant le premier rendu) |
| `wu-transition-leaving` | pendant la sortie |
| `wu-transition-entering` | pendant l'entrée |

---

## ✨ Presets personnalisés

Même principe que `animate` : `WU.transition.presets` est exposé, on y ajoute des presets propres à un site.

> **v2 — avec le loader, passer par `WebflowUtils.push`.** Le loader est un module asynchrone : un `<script>` posé « juste après » s'exécute *avant* lui, quand `WU.transition` n'existe pas encore. La file `window.WebflowUtils` règle ça : le callback reçoit l'API du module et s'exécute **avant son premier `init()`**, quel que soit l'ordre de chargement. (Avec le script standalone, l'ancienne façon `WU.transition.presets[…] = …` juste après le script marche toujours.)


Un preset est une fonction `(o) => ({ leave, enter, page?, ease?, duration? })` :

- `leave: { from, to }` : de caché à couvrant ;
- `enter: { from, to }` : de couvrant à caché ;
- `page: { leave, enter }` *(optionnel)* : `leave` = état d'arrivée du wrapper `page` à la sortie, `enter` = son état de départ à l'entrée ;
- `o` contient `{ x, y, width, height }` : la position du clic (centre de l'écran à l'entrée) et la taille du viewport.

```html
<script>
  window.WebflowUtils = window.WebflowUtils || [];
  window.WebflowUtils.push(['transition', (transition) => {
    transition.presets['iskera-skew'] = o => ({
      leave: { from: { yPercent: 100, skewY: 6 }, to: { yPercent: 0, skewY: 0 } },
      enter: { from: { yPercent: 0 }, to: { yPercent: -100 } },
      page: { leave: { y: -100, opacity: 0.4 }, enter: { y: 100 } },
      ease: 'expo.inOut',
      duration: 1
    });
  }]);
</script>
```

Priorité : attribut `wu-transition-ease` / `wu-transition-duration` > valeur du preset > défaut du module. `ease` doit être une **string**. Un preset inconnu ou qui plante retombe sur `fade` (avec un `console.warn`) : la navigation n'est jamais bloquée.

---

## ⚙️ Comportement

| Situation | Résultat |
|---|---|
| `prefers-reduced-motion: reduce` | Aucun clic intercepté, aucune page couverte : navigation normale. Le prefetch reste actif. |
| GSAP absent | `console.warn`, rien n'est intercepté, la page n'est jamais laissée couverte |
| Pas d'overlay sur la page | Le module ne fait rien sur cette page (les liens naviguent normalement) |
| `page-transition.js` ne charge pas | Le snippet `<head>` découvre la page tout seul au bout de 4 s |
| Snippet `<head>` absent | La sortie fonctionne, mais la page d'arrivée n'est pas couverte au premier rendu (`console.info`) |
| Bouton retour (bfcache Safari/Chrome) | La page revient figée en fin de sortie : le module rejoue l'entrée au lieu de laisser l'écran couvert |
| Onglet passé en arrière-plan pendant la sortie | Filet de sécurité : la navigation part quand même à la fin de la durée prévue |
| Plusieurs clics pendant une transition | Ignorés, seul le premier compte |
| Serveur lent | L'overlay reste couvrant jusqu'à l'arrivée de la page suivante (il sert d'écran de chargement) |
| Page avec des `wu-animate` atteinte via une transition | Apparitions retenues, puis lancées quand l'overlay commence à se retirer |

---

## ⏳ Cohabiter avec un loader

Un loader (écran de chargement au premier affichage) et une transition couvrent tous les deux la page à l'arrivée. Sans précaution, on peut voir les deux à la suite : l'overlay de transition se retire, puis le loader se joue.

La règle simple : **quand on arrive via une transition, le loader ne joue pas**. L'overlay fait déjà office d'écran de chargement. Le module ne touche jamais au loader lui-même : c'est le loader qui lit un signal, ce qui reste optionnel et n'a aucun effet sur les sites sans loader.

Le signal est la classe **`wu-transition-arrival`** sur `<html>`. Elle est posée par le snippet `<head>`, donc **avant** que le moindre script du `<body>` ne s'exécute (même un script inline placé en tout premier dans la page), et elle reste en place tant qu'on est sur la page.

### Loader en JavaScript

Au début du script du loader, avant qu'il ne s'affiche :

```js
if (document.documentElement.classList.contains('wu-transition-arrival')) {
  loaderElement.remove(); // ou : ne rien lancer
  return;
}
```

### Loader en CSS / IX2 (sans code)

Dans le Head Code, juste après le snippet du module :

```html
<style>
  html.wu-transition-arrival .loader_wrap { display: none !important; }
</style>
```

Pour une interaction IX2 « Page load » qui anime le loader, masquer l'élément suffit : l'animation se joue sur un élément invisible.

### Bon à savoir

- **Loader « une fois par session »** (mémorisé dans `sessionStorage`) : il cohabite déjà dans la plupart des cas, puisqu'une transition n'arrive jamais sur la toute première page de la session. Le signal reste utile pour les cas limites (loader forcé via un paramètre d'URL, nouvel onglet qui hérite de la session…).
- **`wu-transition-first-load` + loader** : n'active pas les deux. Les deux couvriraient la première page ; garde le loader et laisse `wu-transition-first-load` de côté.
- **Loader qui retient lui aussi les `wu-animate`** (même principe, avec une autre valeur, par ex. `wu-animate-applied="hold"`) : aucun conflit. Le module ne libère que les éléments qu'il a lui-même marqués (`wu-animate-applied="wu-transition"`) et ne touche jamais à ceux du loader.
- **Clic pendant le loader** : la sortie se joue normalement par-dessus. Donne à l'overlay un z-index supérieur ou égal à celui du loader.

---

## 🤝 Avec les autres modules

- **`animation/animate`** : rien à faire, c'est automatique. Quand une page arrive couverte, les apparitions `wu-animate` (hero, éléments déjà visibles) sont **retenues** puis lancées quand l'overlay commence à se retirer, au lieu de se jouer en dessous sans qu'on les voie. Concrètement, le snippet `<head>` marque les éléments `wu-animate-applied="wu-transition"` avant qu'`animate.js` ne s'initialise, puis le module les libère et appelle `WU.animate.init()` au début de l'entrée (après `wu-transition-enter-delay`). Sécurités : si `page-transition.js` ne charge pas, tout est libéré au bout de 4 s ; sur une arrivée directe, rien n'est retenu. Pour désactiver : `wu-transition-hold-animate="false"` sur la balise `<script>` du snippet `<head>`. Le CSS anti-flash d'`animate` (`[wu-animate] { opacity: 0 }` dans le `<head>`) reste recommandé : c'est lui qui garde les éléments masqués pendant qu'ils sont retenus.
- **Interactions IX2 « Page load »** : elles démarrent sous l'overlay, le module ne peut pas les retenir. Utilise plutôt `wu-animate`, ou ajoute un délai à l'interaction.
- **`links/anchor`** : compatible. Le lien pointe vers une autre page avec une ancre : la transition se joue, puis le navigateur scrolle vers l'ancre.
- **`links/obfuscate-onclick`** : ces éléments naviguent via `window.location` et ne passent donc pas par la transition. Pour l'avoir, ils peuvent appeler `WU.transition.go(url)`.

---

## ⚠️ Limitations

- **Transform sur le wrapper `page`** : pendant l'animation, un `transform` est appliqué au wrapper `wu-transition="page"`. Les éléments en `position: fixed` **à l'intérieur** (navbar fixe, bouton flottant) se calent alors sur le wrapper au lieu de l'écran le temps de la transition. Place ces éléments en dehors du wrapper, ou n'utilise pas `wu-transition="page"`.
- **Le bouton retour du navigateur** ne joue pas de sortie (impossible d'intercepter cette navigation). La page précédente s'affiche directement.
- **Prefetch** : `<link rel="prefetch">` n'est pas pris en charge par Safari. Ce n'est pas bloquant, la page se charge simplement sans préchargement. Le prefetch est désactivé en mode « économie de données » et en 2G.
- **Validation HTML W3C** : les attributs `wu-` sans `data-` sont signalés comme invalides, sans impact réel (même approche que Finsweet, Alpine.js, HTMX).

---

## 🐛 Debug

1. GSAP est-il chargé **avant** `page-transition.js` ? `window.gsap` doit être défini dans la console.
2. Le snippet `<head>` est-il bien collé **inline** dans le Head Code ? `WU._transitionHead` doit valoir `true` dans la console.
3. L'overlay est-il bien présent dans le HTML publié ? `document.querySelector('[wu-transition="overlay"]')` ne doit pas renvoyer `null`. Si c'est le cas, vérifie qu'il n'est pas masqué via **Settings → Visibility** (ce réglage le retire du HTML) et qu'il n'a pas de `display: none`.
4. L'overlay passe sous la navbar ? Augmente son z-index.
5. Un lien ne déclenche rien ? Vérifie la liste « Quels liens déclenchent une transition ? » : un autre script annule peut-être déjà le clic.
6. Le site est-il publié ? Le custom code ne tourne pas en Preview.

---

## 📄 Changelog

- **Docs** : aperçu Designer ([`designer.html`](../../../snippets/page-transition/designer.html)), un Embed qui réduit l'overlay en vignette dans le canvas, avec l'attribut optionnel `wu-transition-preview` (`full` / `hidden`). Aucun changement du script.
- **v1.2.1** (tag `page-transition-1.2.1`) : Fix : le module libérait aussi les `wu-animate` retenus par un loader (valeur `hold`), qui s'animaient alors sous le loader. Il ne libère plus que ses propres éléments, marqués `wu-animate-applied="wu-transition"`. ⚠️ Mettre à jour le snippet `<head>`.
- **v1.2.0** : Les apparitions `wu-animate` sont retenues pendant l'entrée et lancées quand l'overlay commence à se retirer (désactivable avec `wu-transition-hold-animate="false"` sur le snippet `<head>`). Sécurité de 4 s si le script ne charge pas. ⚠️ Mettre à jour le snippet `<head>` déjà collé sur les sites.
- **v1.1.0** : Signal d'arrivée pour cohabiter avec un loader : classe `wu-transition-arrival` sur `<html>` (posée par le snippet `<head>`, présente toute la vie de la page) et `WU.transition.arrival`. Nouvelle section « Cohabiter avec un loader ». ⚠️ Mettre à jour le snippet `<head>` déjà collé sur les sites pour en profiter.
- **v1.0.0** : Version initiale. Interception des liens internes, 8 presets (`fade`, `slide-*`, `wipe-*`, `circle`), snippet `<head>` anti-flash avec sécurité de 4 s, gestion du bfcache, prefetch au survol, timelines extensibles via événements, API `WU.transition`, support `prefers-reduced-motion`.
