# ELITE PULL-UP COACH

Système personnel de coaching de force et d'endurance de force en tractions lestées (objectif **+80 kg** strict & records à **+40 / +30 / +20 kg / PDC**).

Application web mobile-first (**PWA iPhone hors-ligne**), 100 % déterministe, sans serveur requis et sans dépendance externe.

---

## Installer sur ton iPhone (méthode recommandée — 1 minute)

Pour profiter de l'icône sur l'écran d'accueil en plein écran et du mode **100 % hors-ligne à la salle** (HTTPS requis par iOS pour le Service Worker) :

1. **Déploiement gratuit en 10 secondes (Netlify Drop ou GitHub Pages) :**
   - Ouvre [app.netlify.com/drop](https://app.netlify.com/drop) depuis ton Mac et glisse-dépose directement le dossier `elite-pullup-coach`.
   - Tu obtiens immédiatement une URL `https://...netlify.app` personnelle.
2. **Sur ton iPhone (Safari) :**
   - Ouvre ton URL dans **Safari**.
   - Touche **Partager** → **« Sur l'écran d'accueil »** → **Ajouter**.
   - Lance l'icône **Pull-Up Coach** : l'app fonctionne désormais en plein écran et **sans connexion réseau** à la salle.

---

## Tester immédiatement en local (Mac + iPhone sur le même Wi-Fi)

Depuis le dossier `elite-pullup-coach` :

```bash
python3 -m http.server 8080 --bind 0.0.0.0
```

- **Sur Mac :** ouvre `http://localhost:8080`
- **Sur iPhone (même Wi-Fi) :** ouvre `http://<IP-de-ton-Mac>:8080`

---

## Architecture

- `js/engine/curve.js` : Modèle mathématique en **Charge Système Totale** (`PDC + Lest`), courbe individuelle calibrée sur 78,5 kg PDC, arrondi strict à **1,25 kg**.
- `js/engine/program.js` : **Moteur de Programmation** générant le Macrocycle complet (4 Blocs, 18 Cycles, 54 séances séquentielles sans calendrier rigide).
- `js/engine/autoregulation.js` : **Moteur d'Autorégulation à 3 niveaux** (ΔRPE intra-séance + back-offs système dynamiques, hystérésis glissante sur 3 séances, garde-fou articulaire, journal d'audit).
- `js/store.js` : Persistance locale immédiate à chaque série + export/import JSON.
- `js/timer.js` : Chronomètre de récupération, pause intra-cluster (20 s) et EMOM basés sur l'horloge système (résistants au verrouillage d'écran iOS) avec bip Web Audio.
- `tests/run-tests.mjs` : Suite de tests automatisés exécutable avec Apple JavaScriptCore (`jsc`).
