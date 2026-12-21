<p align="center">
  <a href="https://vivtrea.github.io/ucu-sa-course-booking-demo/"><img src="assets/readme_banner.svg" alt="Booking.com Disruption Recovery: overbooked guest relocated in minutes, not 4.5 hours" width="100%"></a>
</p>

<p align="center">
  <a href="https://vivtrea.github.io/ucu-sa-course-booking-demo/"><img src="https://img.shields.io/badge/demo-GitHub%20Pages-006ce4?style=flat-square&labelColor=0b1f4d" alt="Live demo on GitHub Pages"></a>
  <a href="#business-rules-and-tests"><img src="https://img.shields.io/badge/tests-16%20rule%20tests-0f7b3e?style=flat-square&labelColor=0b1f4d" alt="16 rule tests"></a>
  <a href="#what-is-simulated"><img src="https://img.shields.io/badge/stack-React%20%2B%20Vite-febb02?style=flat-square&labelColor=0b1f4d" alt="React + Vite"></a>
  <img src="https://img.shields.io/badge/UCU-System%20Analysis%202026-8e4ec6?style=flat-square&labelColor=0b1f4d" alt="UCU System Analysis 2026">
</p>

# Booking.com Disruption Recovery: relocation prototype

UCU System Analysis course project, 2026, final module. When a property is overbooked or closes, today it takes
**4.5 hours** and **2.8 contacts** to get the guest into a new room, and post-disruption CSAT is **32%**
(figures from our discovery workshop with the sponsors). Partners search blind, agents juggle three tools,
travelers wait without a status.

This prototype runs the critical user flow we designed in Modules 1 to 3: **one shared case** that the partner
opens, the traveler resolves by choosing a new hotel, and support picks up only when nobody else did.

| | Role | What they do in the demo | Requirements |
|---|---|---|---|
| ![1](https://img.shields.io/badge/-1-006ce4?style=flat-square) | Property partner | Reports the overbooking in one Extranet form and gets a Case ID | US1, BR-1 |
| ![2](https://img.shields.io/badge/-2-0f7b3e?style=flat-square) | Traveler | Picks one of up to 10 DMA-neutral alternatives at no extra cost | US2, BR-2, BR-3, BR-4 |
| ![3](https://img.shields.io/badge/-3-c4161c?style=flat-square) | Support agent | Gets cases nobody solved in 2 h, sees everything in one Case view | US3, US4, BR-5 |

## Try the demo

<table>
  <tr>
    <td width="200" align="center">
      <a href="https://vivtrea.github.io/ucu-sa-course-booking-demo/"><img src="assets/qrcode_demo.png" width="180" alt="QR code linking to the demo"></a>
    </td>
    <td>
      <b><a href="https://vivtrea.github.io/ucu-sa-course-booking-demo/">vivtrea.github.io/ucu-sa-course-booking-demo</a></b>
      <br><br>
      Pick a role on the start page and switch roles with the tabs at the top. The right-hand panel shows every
      message the system would send (email and push, Extranet, B2B API, Payments, SAP), so each action has a visible result.
      The header has three demo controls: <b>Clock +2 h</b> skips to the relocation deadline,
      <b>Sell out next room</b> makes the next booking call fail, and <b>Reset</b> restores the sample data.
      <br><br>
      Everything runs in the browser with invented data. Nothing is sent anywhere.
      <br><br>
      <b>Before presenting, press Reset (or reload the page).</b> The simulated clock runs in real time,
      so a tab left open for 2 hours reaches the relocation deadline and step 5 escalates at once.
    </td>
  </tr>
</table>

### Demo script (about 4 minutes)

| Step | Who | Do | You should see |
|---|---|---|---|
| 1 | Partner | *Report disruption* on **4412 998** (dialog): Overbooking, "I will relocate", propose **UCU INN** (the list shows what you would cover per hotel) | Case **DC-104520**, Awaiting relocation, deadline +2 h; red log entry "Your booking … is affected" |
| 2 | Traveler | Point at the countdown, *Contact support*, the "Suggested by Hotel Lviv Center" block, then open *How is this list sorted?* | Action needed badge; UCU INN shown separately; up to 9 more options sorted by distance or score, all "No extra cost" |
| 3 | Traveler | Pick **Rynok Square Suites** (visible without scrolling), *Continue with …* (sticky bar), check the summary, *Confirm new hotel* | "You're booked", booking reference, **resolution time vs the 4.5 h baseline**; green log entries: booking OK, partner told EUR 90, SAP posting |
| 4 | Exception | *Reset*, repeat step 1, tick **Sell out next room**, pick **Leopolis Grand**, *Continue*, *Confirm new hotel* | "Leopolis Grand was just booked by someone else…", list refreshed without it, red "Check-and-book FAILED", badge still Action needed; pick Rynok and confirm |
| 5 | Escalation | As partner, report **4412 851** with "I will relocate" and **UCU INN**; press **Clock +2 h**; open *Support agent* | DC-104521 escalates at the deadline and tops the queue as **High**; Case view shows the partner proposal and stale payment warning; choose *Relocated* (★ partner proposal), add a note, *Relocate to …* |

Short on time? Do step 4 inside step 3 (tick *Sell out next room* before the first confirm, then recover with Rynok), and in step 5
choose "I cannot relocate" so the case escalates at once without the clock.

<p align="center">
  <img src="assets/screen_partner.png" width="49%" alt="Partner Extranet after reporting the disruption">
  <img src="assets/screen_result.png" width="49%" alt="Traveler result with resolution time">
  <img src="assets/screen_exception.png" width="49%" alt="Exception: room sold during confirmation, list refreshed">
  <img src="assets/screen_agent.png" width="49%" alt="Agent queue and Case view">
</p>

## How success is measured

| ID | Indicator | Baseline | Target | How the prototype shows it |
|---|---|---|---|---|
| K1 | Overbooking resolution time (case created to Relocated) | 4.5 h | ≤ 45 min (−83%) | Result screen: minutes from the case timeline |
| K2 | Repeat contacts per disrupted booking | 2.8 | 1.0 | Traveler self-serves from one notification |
| K3 | Post-disruption CSAT | 32% | ≥ 65% | Not measurable in a prototype |
| M-01 to M-03 | Double bookings, relocations without partner notice, "Relocated" with a failed booking | — | 0 (hard stop) | Atomic check-and-book; partner notice and SAP posting logged on every relocation |

Baselines come from the discovery workshop (team role-play with sponsors) and are confirmed with real data in phase P0.

## What is simulated

| Real system | In the prototype |
|---|---|
| B2B Connectivity API, atomic check-and-book (INT-04) | `checkAndBook()` on 30 sample hotels around Lviv; *Sell out next room* forces a failure |
| Notification service (email + app push) | Entries in the *Simulated integrations* panel |
| Payments by Booking.com, async webhooks | Payment block with *Last updated* and an on-demand status query |
| SAP ERP cost posting (INT-09) | A log entry with the amount the partner owes |
| Workflow orchestrator timers (architecture C) | A simulated clock that runs in real time, plus *Clock +2 h* |
| Existing CS tools for rebooking and refunds (US3 AC6.2) | Two buttons in the Case view: book through the simulated B2B API, or start the refund. "Relocated" still needs a booking reference (M-03) |
| Sign-in and roles | Role tabs; no accounts |

**What "I will relocate" means here.** The partner commits to cover the price difference and proposes an eligible hotel, which the
traveler sees first; the 2 h window is the traveler's time to choose. "I cannot relocate" sends the case to support at once.
A partner-side booking action (US3 AC2, AC5) is not in this prototype. The partner sees the cost per hotel before proposing,
and is notified of the final amount before it is posted to SAP (a simplification of the partner cost confirmation in the BPMN and INT-09).

**Main trade-off.** The B2B API has no temporary room hold, so we book in one atomic call at confirmation instead of
holding the room while the traveler decides. The cost is the exception shown in step 4. If the CTO cannot confirm
atomicity, the pilot runs in assisted mode: an agent confirms the room before the traveler is told "Relocated".

## Business rules and tests

All rules live in one file of pure functions, [`src/logic.js`](src/logic.js); the UI only calls them.

| Rule | Where |
|---|---|
| BR-1: 2 h relocation deadline; immediate escalation if the partner cannot relocate or check-in is < 2 h away | `report()`, `escalateDue()` |
| BR-2 / BR-3: partner pays the price difference, traveler never pays more | `alternatives()`, `confirm()` |
| BR-4: ranking by distance or review score only; hotels have no commission field at all | `alternatives()`, `src/data.js` |
| BR-5: escalation keeps the partner's GDT obligation | `escalate()` |
| US1 AC1/AC7: report only Confirmed reservations from today on, one open case per reservation; affected dates kept on the case | `canReport()`, `report()` |
| No relocation once the stay is over | `relocate()` |
| US2 AC8: no suitable alternative, or the traveler presses *Contact support* → escalate to CS | `escalateDue()`, `confirm()`, `requestSupport()` |
| US2 AC10 / US3 AC6: cancel with full refund (traveler or agent): reservation Cancelled, refund started, partner told | `cancelWithRefund()`, `agentResolve()` |
| US3 AC6.4: agent "Relocated" only with an eligible hotel and a confirmed booking (guardrail M-03) | `agentResolve()` |
| US4 AC5: internal note on the case and in the timeline (captured when the agent resolves the case) | `agentResolve()` |
| US2 AC2: ≤ 5 km, ≥ original stars, review score ≥ original − 0.5, available | `ineligibleReason()` |
| US3 AC3: High priority within 24 h of check-in, recalculated on every read | `priority()`, `queue()` |
| US4 AC2.3: "Status may be outdated" after 30 min for Authorized / Refund pending | `stale()` |

The Module 2 proof of concept had 16 tests on BR-1…BR-4; this prototype replaces it, and its 16 tests cover US1–US4,
BR-1…BR-5 and the R-01 exception. The team's documented test cases (file 20b) were run against it: 32 of 38 pass,
the rest are partial or out of scope (photos, Contact support wording, connection-loss handling).

```bash
npm install
npm test        # 16 tests with node:test, including the sold-out exception (R-01; tests T-01, T-05)
npm run dev     # http://localhost:5173
npm run build   # static site in dist/
```

Every push to `main` runs the tests, builds, and deploys to GitHub Pages ([workflow](.github/workflows/pages.yml)).

## Repository structure

```
src/
  data.js            sample hotels, reservations and one pre-escalated case
  logic.js           business rules (US1-US4, BR-1..BR-5) as pure functions
  logic.test.js      rule tests, run with node --test
  App.jsx            landing page and the three role views
  styles.css         Booking.com-like styling
assets/              images for this README
.github/workflows/   test, build and deploy to GitHub Pages
```

## Out of scope for this prototype

Payment failure and retry (US5, so no "Payment received" outcome), AI personalization (deferred to Release 2), real sign-in,
persistence between page loads, the Mass disruption flag, agent search (US4 AC1), "Payment status unavailable" (US4 AC3),
the partner recording a relocation after reporting (US3 AC2, AC5), agent relocation outside the eligibility criteria, notes outside case resolution, hotel photos,
and date-based availability (one room count per hotel). Project documents (requirements, risk register, test plan,
rollout plan) are in the team's shared Drive folder.

## Team

<table>
  <tr>
    <td align="center"><b>Mariia Hamaniuk</b></td>
    <td align="center"><b>Daryna Antoniuk</b></td>
    <td align="center"><b>Daryna Horetska</b></td>
    <td align="center"><b>Anastasiia Shopska</b></td>
    <td align="center"><b>Andrii Hovorov</b></td>
    <td align="center"><b>Yaryna Pechenenko</b></td>
  </tr>
</table>
