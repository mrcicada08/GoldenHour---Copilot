# GoldenHour Copilot

**When a crash happens, the bystander is the first responder and the nearest clinic is often the wrong hospital.**
GoldenHour Copilot is an offline-first web app that gives bystanders a 5-question triage, safe first-aid steps, a capable hospital (not just the closest one) and a ready-to-send 108 pre-alert in under a minute, even with no mobile data.

> Prototype built for the IITM Road Safety Hackathon 2026 · Theme: **Emergency Care that Saves Crash Victims**
> Not a medical device. In a real emergency, call **108 / 112** first.

| For reviewers | |
|---|---|
| Live app | `https://<your-render-url>.onrender.com` ← *add after deploying* |
| Run locally | `npm install && npm run dev` → <http://localhost:3000> (Node 20+) |
| Prove the logic | `npm test` (52 tests) · `npm run audit` (prints the scenario results table) |
| 90-second tour | Triage tab → tap 5 answers → **Route** tab (see the clinic it skipped) → **Pre-Alert** tab (SMS + QR) → toggle **Dead-zone sim** and watch it keep working |
| Demo video · Pitch deck | see [section 7](#7-demo-and-pitch-links) |

---

## 1. Theme and problem

**Theme:** Emergency Care that Saves Crash Victims: first-responder tools, emergency alerts, ambulance routing and trauma-care readiness.

India's road crashes are getting deadlier: severity rose from 21.6 deaths per 100 crashes in 2005 to 36.3 in 2024 (figure from the hackathon theme brief). Two things go wrong in the first hour:

1. **The bystander freezes or does harm.** People on the scene don't know whether to remove a helmet, move the victim or how to stop bleeding, and their call to 108 gives the paramedics no structured information.
2. **The ambulance goes to the nearest building with a red cross.** A victim with a head injury who is taken to a clinic with no CT scanner, blood bank or ICU has to be transferred again, and loses the time that mattered most.

**Problem in one line:** crash victims on Indian highways lose Golden-Hour minutes because bystanders get no safe, structured guidance and transport defaults to the *nearest* facility instead of the nearest *capable* one.

## 2. Solution overview

One phone screen, three jobs, no login and no data connection required.

| Step | What the user does | What the app gives back |
|---|---|---|
| **Triage** | Answers 5 yes/no questions: conscious? breathing normally? severe bleeding? head/neck injury? trapped? | A Red / Yellow / Green tier (START-based), 2–4 safe first-aid actions, and a "do NOT" list (don't remove the helmet, don't give water…) |
| **Route** | Uses GPS, taps the map or picks a highway kilometre marker | Hospitals ranked by *time to definitive care*. Closer clinics missing CT / blood bank / ICU / neuro-ortho are pushed down and shown as "skipped" |
| **Pre-alert** | Taps once | A compact SMS / WhatsApp message for 108 or the ER (tier, injury flags, GPS link, destination, ETA) plus a QR code the ER desk can scan |

**Who uses it**

- **Bystanders** (truck drivers, shopkeepers, passing riders): big buttons, plain words, works at night.
- **108 crews**: get a structured message before they arrive and a second opinion on the destination.
- **ER intake**: advance notice to prepare blood, CT or a trauma bay.
- **District health office**: maintains the hospital capability list (one JSON file).

## 3. How it works

```
 Phone browser (installable PWA, cached for offline)
 │
 ├─ Triage engine ── src/engine/triageEngine.ts
 │    5 answers ──► tier + required capabilities {CT, blood bank, ICU, neuro/ortho, 24x7}
 │                 + first-aid steps (rules, no AI, runs in <1 ms)
 │
 ├─ Routing engine ── src/engine/routingEngine.ts
 │    score = travel minutes + capability-mismatch penalty minutes
 │    online : OSRM table API (real road times)
 │    offline: straight-line km × 1.35 road factor ÷ 48 km/h   (automatic, 3.5 s timeout)
 │
 ├─ Pre-alert ── src/engine/preAlertEngine.ts
 │    sms:108 · sms:112 · wa.me · tel:108 · QR (JSON)
 │
 └─ Audit ── src/engine/auditEngine.ts
      16 scripted crash scenarios + live OSRM comparison + timed drill log
```

**Penalties (minutes added to travel time)**: no blood bank +50 · no CT +45 · no ICU +35 · no neuro/ortho +30 · not 24×7 +60 · Level-3 clinic for a Red case +25. A clinic 2 minutes away that is missing a CT scanner therefore scores worse than a trauma centre 30 minutes away for a head injury, but is still the right choice for a Green case. Values are in `CAPABILITY_PENALTIES` and are meant to be tuned with clinicians.

**Why rules and not an AI model?** In an emergency the output has to be predictable, explainable and available with zero signal. Every decision can be traced to a line of code and is covered by a test.

**Stack:** React 19 + TypeScript + Vite, Tailwind CSS, Leaflet + OpenStreetMap, OSRM, `vite-plugin-pwa` (Workbox), `qrcode.react`, Vitest. No backend, database or paid API.

```
src/
  engine/      triage, routing, pre-alert, audit (pure TypeScript, unit-tested)
  components/  TriageView, RoutingView, PreAlertView, AuditView, CorridorMap
  data/        hospitals.json (registry) · scenarios.ts (16 test crashes)
tests/         Vitest suites for every engine + data integrity
scripts/       audit.ts → results/offline-audit.md
```

## 4. Setup and run

**Requirements:** Node.js 20 or newer. Nothing else: no API keys, no `.env`.

```bash
npm install          # install dependencies
npm run dev          # http://localhost:3000 (also reachable from a phone on the same Wi-Fi)
npm test             # 52 unit tests
npm run audit        # scenario results table → results/offline-audit.md
npm run build        # production build in dist/
npm run preview      # serve the build on http://localhost:4173 (needed to test offline mode)
```

**Try offline mode properly:** run `npm run build && npm run preview`, open the page once, then set Chrome DevTools → Network → *Offline* (or switch the phone to airplane mode) and reload. Triage, ranking, pre-alert text and QR all keep working; only the map tiles you never viewed and the live road line disappear.

**Deploy:** static site. `render.yaml` is included (build `npm ci && npm run build`, publish `dist`). Any static host works.

## 5. Data or components

Software only, so there is no hardware bill of materials.

| Item | What it is | Cost |
|---|---|---|
| `src/data/hospitals.json` | 18-facility registry for the NH-32 (GST Road) corridor, Chennai → Chengalpattu → Melmaruvathur (~80 km): coordinates, trauma level, CT, blood bank, ICU, neuro/ortho, 24×7 | ₹0. Verification status for each record is tracked in [`DATA_SOURCES.md`](DATA_SOURCES.md) |
| `src/data/scenarios.ts` | 16 hand-written crash scenarios across day/night, online/dead-zone and all three tiers | ₹0 |
| OpenStreetMap tiles | Base map © OpenStreetMap contributors (ODbL) | ₹0 |
| OSRM public demo server | Road travel times (router.project-osrm.org), fair use ≤ 1 req/s | ₹0 |
| Hosting | Render static site, free tier | ₹0 |

**Pilot running cost (estimate):** ₹15,000–25,000 per month per state corridor for hosting, an SMS gateway for automated pre-alerts, and a part-time registry maintainer.

**Credits:** START triage concept (Newport Beach Fire Dept. & Hoag Hospital, 1983), used here as a simplified bystander adaptation. Libraries: React, Vite, Tailwind CSS, Leaflet, OSRM, Workbox / vite-plugin-pwa, qrcode.react, lucide-react, Vitest. The first UI scaffold was generated with Google AI Studio from my own written plan. The logic, data and tests were reviewed and changed by hand.

## 6. Results

All numbers come from code you can re-run. Nothing is typed in by hand.

**6.1 Offline scenario audit** (`npm run audit`, 13 Dec 2026, 18 hospitals, 0 verified yet)

- Triage rule regression: **16/16** scenarios produce the expected tier. *This checks that the rules behave as designed. It is **not** a measure of clinical accuracy.*
- Of **13** Red/Yellow cases, the nearest facility was missing a required capability in **10**, and the app redirected all **10** to a capable hospital (simulated secondary transfers avoided).
- In the other 3 severe cases the nearest facility was already capable and the app kept it, so it didn't add detours where none were needed.
- Green cases (3/3) stayed at the nearest facility, keeping trauma beds free.

Full per-scenario table: `results/offline-audit.md`.

**6.2 Offline fallback vs live road routing** (Audit tab → *Run live OSRM baseline* → *Copy results*)

> _TODO: paste the copied table here. It reports top-hospital agreement (x/16), mean and max ETA error in minutes, and mean road-km error._

**6.3 Triage completion time** (Audit tab → drill log → *Copy*)

> _TODO: run at least 10 timed drills (different people if possible, some at night or one-handed) and paste the table. Target: ≤ 30 s. Quick-fill demo buttons are deliberately not logged._

**6.4 Where it fails or is weak**

| Condition | What goes wrong | Current mitigation |
|---|---|---|
| **Hospital data is unverified** | Capability flags and phone numbers are demo data until checked. Wrong data means wrong routing | Unverified records are labelled in the UI and their "Call ER" buttons are disabled. See `DATA_SOURCES.md` |
| **Capability ≠ availability** | The registry says a CT exists, not that it is working or that the ICU has a bed at 2 AM | Backup hospitals are always listed. The pre-alert lets 108 confirm acceptance en route |
| **Internal bleeding** | Bystanders can't see abdominal or chest bleeding, so "no severe bleeding" may be wrong | Unconscious or abnormal breathing → Red regardless. Entrapment always asks for blood bank + ICU. Still a real gap |
| **Night / rain** | Shaky hands, wet screen, glare | 56 px buttons, dark high-contrast theme. *Not yet tested in actual rain* |
| **Rural GPS** | Fix can drift or time out under flyovers or in dead zones | 6 s timeout, then manual map pin or kilometre-marker presets |
| **Zero signal** | The SMS can't leave the phone until any signal returns | Everything else works offline. The SMS queues on the phone. The QR needs no network |
| **Offline ETA model** | Straight-line × 1.35 at 48 km/h ignores rivers, one-ways and traffic | Used only when OSRM is unreachable. Its error is measured in 6.2 |
| **Map tiles offline** | Only tiles viewed earlier are cached (up to 300). An unseen area shows blank | Ranking and the hospital list don't need the map |
| **One corridor** | The registry covers about 80 km of NH-32 only | Data format is corridor-agnostic. Adding a corridor means adding JSON rows |
| **Triage scope** | 5 questions is less than full START (no walking test, breathing rate or perfusion check) | Framed as "START-based bystander triage". Paramedics re-triage on arrival |
| **Language** | English only | Rule strings are centralised, ready for Tamil and Hindi |

## 7. Demo and pitch links

- Demo video (≤ 2 min): _add Google Drive link_
- Pitch deck: _add link or file name_
- Live app: _add Render URL_

## 8. Team

| Who | Built |
|---|---|
| _Your name_ (solo) | Problem research, corridor dataset, triage and routing rules, testing and failure audit, README, video, pitch |

---

<sub>Licence: MIT for the code. Map data © OpenStreetMap contributors. Hospital information is for demonstration and must be verified before any real-world use.</sub>
