import { useEffect, useReducer, useRef, useState } from 'react'
import { seed, START } from './data.js'
import * as L from './logic.js'

const fresh = () => ({ ...seed(), loadedAt: Date.now() })
const nowOf = (s) => START + (Date.now() - s.loadedAt) + s.clockOffset

function reducer(state, a) {
  if (a.type === 'reset') return fresh()
  const s = structuredClone(state)
  const now = nowOf(s)
  if (a.type !== 'tick') s.flash = null // keep "no longer available" visible while the presenter talks
  switch (a.type) {
    case 'clock': s.clockOffset += 2 * L.H; break
    case 'sellout': s.sellOutNext = !s.sellOutNext; break
    case 'report': L.report(s, a.resId, a.form, now); break
    case 'confirm':
      if (!L.confirm(s, a.caseId, a.hotelId, now).ok) s.flash = { view: 'traveler', caseId: a.caseId, text: `${s.hotels.find((h) => h.id === a.hotelId).name} was just booked by someone else. We refreshed the list; please pick another.` }
      break
    case 'cancel': L.cancelWithRefund(s, a.caseId, now); break
    case 'support': L.requestSupport(s, a.caseId, now); break
    case 'resolve':
      if (!L.agentResolve(s, a.caseId, a.outcome, now, { hotelId: a.hotelId, note: a.note })) s.flash = { view: 'agent', caseId: a.caseId, text: 'Booking failed: that room is no longer available. The case stays escalated; pick another hotel and check that your note still fits.' }
      break
    case 'payment': L.refreshPayment(s, a.resId, now); break
  }
  L.escalateDue(s, nowOf(s))
  return s
}

const fmt = (ms, o = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) =>
  new Date(ms).toLocaleString('en-GB', { timeZone: 'Europe/Kyiv', ...o })
const fmtDay = (ms) => fmt(ms, { day: 'numeric', month: 'short' })
const fmtTime = (ms) => fmt(ms, { hour: '2-digit', minute: '2-digit' })
const ago = (ms, now) => { const m = Math.round((now - ms) / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
const guests = (n) => `${n} guest${n === 1 ? '' : 's'}`
const hotelOf = (s, id) => s.hotels.find((h) => h.id === id)
const Stars = ({ n }) => <span className="stars" aria-label={`${n} stars`}>{'★'.repeat(n)}</span>

export default function App() {
  const [s, dispatch] = useReducer(reducer, null, fresh)
  const [role, setRole] = useState(null)
  const [, tick] = useState(0)
  useEffect(() => { // keep the clock and 2 h escalation moving in real time
    const t = setInterval(() => { tick((n) => n + 1); dispatch({ type: 'tick' }) }, 15000)
    return () => clearInterval(t)
  }, [])
  const now = nowOf(s)
  const roles = { traveler: 'Traveler', partner: 'Property partner', agent: 'Support agent' }

  return (
    <div className="app">
      <header className="top">
        <button className="brand" onClick={() => setRole(null)}>Booking<span>.com</span> <b>Disruption Recovery</b></button>
        {role && (
          <nav className="tabs" aria-label="Role">
            {Object.entries(roles).map(([k, v]) => (
              <button key={k} className={role === k ? 'on' : ''} onClick={() => setRole(k)}>{v}</button>
            ))}
          </nav>
        )}
        <div className="sim">
          <span className="clock" title="Simulated time">🕑 {fmt(now)}</span>
          <button onClick={() => dispatch({ type: 'clock' })} title="Skip ahead to test the 2 h deadline">Clock +2 h</button>
          <label className={s.sellOutNext ? 'armed' : ''} title="The next Confirm finds the room taken by another guest">
            <input type="checkbox" checked={s.sellOutNext} onChange={() => dispatch({ type: 'sellout' })} /> Sell out next room
          </label>
          <button onClick={() => dispatch({ type: 'reset' })}>Reset</button>
        </div>
      </header>

      {!role ? <Landing setRole={setRole} /> : (
        <div className="layout">
          <main>
            {role === 'partner' && <Partner s={s} now={now} dispatch={dispatch} />}
            {role === 'traveler' && <Traveler s={s} now={now} dispatch={dispatch} />}
            {role === 'agent' && <Agent s={s} now={now} dispatch={dispatch} />}
          </main>
          <Log s={s} />
        </div>
      )}
      <footer className="foot">
        UCU System Analysis course prototype. Not a Booking.com product. Invented data. ·{' '}
        <a href="https://github.com/vivtrea/ucu-sa-course-booking-demo">Source on GitHub</a>
      </footer>
    </div>
  )
}

function Landing({ setRole }) {
  const cards = [
    ['partner', 'Property partner', 'Report that you cannot host a guest (Extranet)', '1'],
    ['traveler', 'Traveler', 'Your booking has a problem: pick a new place to stay', '2'],
    ['agent', 'Support agent', 'Handle escalated cases in one view', '3'],
  ]
  return (
    <>
      <section className="hero">
        <h1>When a booking falls through</h1>
        <p>We find the guest a new place to stay at no extra cost. Fast, and without phone calls.</p>
        <ul className="kpis" aria-label="Baseline and target">
          <li><b>4.5 h → 45 min</b><span>Overbooking resolution time (K1)</span></li>
          <li><b>2.8 → 1.0</b><span>Repeat contacts per case (K2)</span></li>
          <li><b>32% → 65%+</b><span>Post-disruption CSAT (K3)</span></li>
        </ul>
        <small className="kpinote">Baselines from the discovery workshop; confirmed with real data in phase P0.</small>
      </section>
      <section className="landing">
        <div className="card try">
          <h2>Try the demo</h2>
          <p className="muted">Choose who you want to be. Invented data; everything stays in your browser.</p>
          {cards.map(([k, t, d, n]) => (
            <button key={k} className="rolecard" onClick={() => setRole(k)}>
              <span className="num">{n}</span><span><b>{t}</b><small>{d}</small></span><span aria-hidden>›</span>
            </button>
          ))}
        </div>
        <div className="card">
          <h2>Demo script</h2>
          <ol className="script">
            <li><b>Partner</b>: Hotel Lviv Center is overbooked. Report reservation 4412 998, propose UCU INN.</li>
            <li><b>Traveler</b>: Olena compares up to 10 options, picks Rynok Square Suites and confirms.</li>
            <li><b>Result</b>: new booking, partner told the EUR 90 difference, resolution time against 4.5 h.</li>
            <li><b>Exception</b>: Reset, repeat, tick <i>Sell out next room</i> before confirming. The list refreshes; pick another.</li>
            <li><b>Escalation</b>: report 4412 851 with "I will relocate", press <i>Clock +2 h</i>, resolve it as the agent.</li>
          </ol>
        </div>
      </section>
    </>
  )
}

function Partner({ s, now, dispatch }) {
  const [open, setOpen] = useState(null)
  const [done, setDone] = useState(null)
  const list = s.reservations.filter((r) => r.hotelId === 'h-center')
  const doneCase = done && [...s.cases].reverse().find((x) => x.reservationId === done)
  return (
    <>
      <h2 className="view">Extranet · Hotel Lviv Center <Stars n={4} /></h2>
      {doneCase && <div className="ok" role="status">Case <b>{doneCase.id}</b> created. Current status: <b>{doneCase.status}</b>{doneCase.status === 'Awaiting relocation' && <> · relocation deadline {fmtTime(doneCase.deadline)}</>}. The traveler has been notified.</div>}
      <div className="card tablewrap">
        <table>
          <thead><tr><th>Reservation</th><th>Guest</th><th>Stay</th><th>Guests</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {list.map((r) => {
              const c = L.openCaseFor(s, r.id)
              const last = [...s.cases].reverse().find((x) => x.reservationId === r.id && x.status === 'Resolved')
              return (
                <tr key={r.id}>
                  <td>{r.id}</td><td>{r.guest}</td><td>{fmtDay(r.checkIn)} – {fmtDay(r.checkOut)}</td><td>{r.guests}</td>
                  <td><span className={`badge ${r.status.replace(/\W/g, '')}`}>{r.status}</span></td>
                  <td>
                    {c ? <span className="muted">Case {c.id}: {c.status}{c.status === 'Awaiting relocation' && `, ${ago(now, c.deadline)} left`}</span>
                      : last ? <span className="muted">Case {last.id}: {last.outcome}{last.newHotelId && ` to ${hotelOf(s, last.newHotelId).name} · you cover EUR ${last.priceDiff}`}</span>
                      : L.canReport(r, now) ? <button className="primary sm" onClick={() => { setOpen(r.id); setDone(null) }}>Report disruption</button>
                        : <span className="muted">—</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {open && <ReportForm s={s} r={list.find((r) => r.id === open)} onCancel={() => setOpen(null)}
        onSubmit={(form) => {
          dispatch({ type: 'report', resId: open, form })
          setOpen(null)
          setDone(open)
        }} />}
    </>
  )
}

// Modal dialog: native <dialog> gives Esc to close and keeps keyboard focus inside.
function ReportForm({ s, r, onCancel, onSubmit }) {
  const ref = useRef(null)
  useEffect(() => { ref.current.showModal() }, [])
  const day = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Europe/Kyiv' })
  const [f, setF] = useState({ type: '', from: day(r.checkIn), to: day(r.checkOut), relocation: '', proposedHotelId: '', comment: '' })
  const [seen, setSeen] = useState({}) // fields the user has touched: show their errors only then
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setSeen({ ...seen, [k]: true }) }
  const touch = (k) => () => setSeen({ ...seen, [k]: true })
  const err = L.validateReport(s, r, f)
  const orig = s.hotels.find((h) => h.id === r.hotelId)
  const options = s.hotels.filter((h) => h.id !== r.hotelId)
    .map((h) => ({ h, why: L.ineligibleReason(orig, h, r) }))
    .sort((a, b) => !!a.why - !!b.why || a.h.name.localeCompare(b.h.name)) // eligible first
  return (
    <dialog ref={ref} className="modal" onCancel={onCancel} aria-labelledby="report-title">
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (!Object.keys(err).length) onSubmit(f) }}>
        <h3 id="report-title">Report disruption · {r.id} · {r.guest}</h3>
        <label>Disruption type
          <select value={f.type} onChange={set('type')} onBlur={touch('type')}><option value="">Choose…</option><option>Overbooking</option><option>Property closure</option></select>
          {err.type && seen.type && <em>{err.type}</em>}
        </label>
        <div className="row">
          <label>Affected from<input type="date" value={f.from} onChange={set('from')} /></label>
          <label>to<input type="date" value={f.to} onChange={set('to')} /></label>
        </div>
        {err.dates && (seen.from || seen.to) && <em>{err.dates}</em>}
        <fieldset>
          <legend>Relocation</legend>
          <label className="inline"><input type="radio" name="rel" checked={f.relocation === 'will'} onChange={() => setF({ ...f, relocation: 'will' })} /> I will relocate the guest</label>
          <label className="inline"><input type="radio" name="rel" checked={f.relocation === 'cannot'} onChange={() => setF({ ...f, relocation: 'cannot' })} /> I cannot relocate the guest</label>
          {err.relocation && seen.type && <em>{err.relocation}</em>}
        </fieldset>
        {f.relocation === 'will' && (
          <label>Proposed alternative property
            <select value={f.proposedHotelId} onChange={set('proposedHotelId')} onBlur={touch('proposedHotelId')}>
              <option value="">Choose…</option>
              {options.map(({ h, why }) => (
                <option key={h.id} value={h.id} disabled={!!why}>{h.name} · {h.stars}★ · {h.score.toFixed(1)}{why ? ` — not eligible: ${why}` : ` · you cover EUR ${L.priceDiffFor(r, h)}`}</option>
              ))}
            </select>
            {err.proposed && seen.proposedHotelId && <em>{err.proposed}</em>}
          </label>
        )}
        <label>Comment (optional)
          <textarea rows="2" value={f.comment} onChange={set('comment')} placeholder="e.g. Guest informed by phone" />
          <small className="muted">{f.comment.length}/1000</small>{err.comment && <em>{err.comment}</em>}
        </label>
        <div className="actions">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button className="primary" disabled={Object.keys(err).length > 0}>Submit</button>
        </div>
      </form>
    </dialog>
  )
}

function Traveler({ s, now, dispatch }) {
  const r = s.reservations[0]
  const c = [...s.cases].reverse().find((x) => x.reservationId === r.id)
  const [sortBy, setSort] = useState('distance')
  const [pick, setPick] = useState(null)
  const [review, setReview] = useState(false)
  const [askCancel, setAskCancel] = useState(false)
  const orig = hotelOf(s, r.hotelId)
  const open = c && c.status !== 'Resolved'
  const awaiting = open && c.status === 'Awaiting relocation'
  const label = !open ? r.status : awaiting ? 'Action needed' : 'Being handled by support'
  const Option = ({ o }) => (
    <li>
      <label className={pick === o.hotel.id ? 'sel' : ''}>
        <input type="radio" name="opt" checked={pick === o.hotel.id} onChange={() => setPick(o.hotel.id)} />
        <span>
          <b>{o.hotel.name}</b> <Stars n={o.hotel.stars} /><br />
          <small>{o.km.toFixed(1)} km · {o.hotel.score.toFixed(1)} review score · {o.hotel.roomType}</small><br />
          <small className="muted">{o.hotel.cancellation}</small>
        </span>
        <span className="free">No extra cost</span>
      </label>
    </li>
  )
  return (
    <div className="phone">
      <div className="phone-head">Hi, Olena</div>

      {c && c.status === 'Resolved' && (
        <div className="done">
          {c.outcome === 'Relocated' && c.newHotelId ? (
            <>
              <div className="big">✓ You're booked at {hotelOf(s, c.newHotelId).name}</div>
              <p>Booking <b>{c.bookingRef}</b> · {fmtDay(r.checkIn)} – {fmtDay(r.checkOut)} · {guests(r.guests)} · no extra cost for you. Confirmation sent by email and app push.</p>
              <div className="kpi">
                <span>Resolved in</span><b>{L.resolutionMin(c)} min</b>
                <small>Baseline 4.5 h · target ≤ 45 min (K1). Shown for the demo; travelers would not see this.</small>
              </div>
            </>
          ) : (
            <>
              <div className="big">✓ {c.outcome}</div>
              <p>Refund of EUR {r.price} to your {r.payment.method} •••• {r.payment.last4} started through the usual refund process. Confirmation sent by email.</p>
            </>
          )}
        </div>
      )}

      <div className="trip">
        {c?.outcome === 'Relocated' && <small className="muted">Original booking</small>}
        <div><b>{orig.name}</b> <Stars n={orig.stars} /></div>
        <span className="muted">{fmtDay(r.checkIn)} – {fmtDay(r.checkOut)} · {guests(r.guests)} · Booking {r.id}</span><br />
        <span className={`badge ${open ? 'action' : r.status.replace(/\W/g, '')}`}>{label}</span>
      </div>

      {!c && <p className="muted pad">Nothing needs your attention. If the property cannot host you, you will see it here within 5 minutes.</p>}

      {open && (() => {
        const opts = L.alternatives(s, c.id, sortBy)
        const proposed = opts.find((o) => o.proposed)
        const rest = opts.filter((o) => !o.proposed)
        const chosen = pick && opts.find((o) => o.hotel.id === pick)
        return (
          <>
            <div className="warn">
              Your booking is affected: <b>{c.type}</b>. <small><span className="nowrap">Case {c.id}</span> · notified {fmtTime(c.createdAt)} by email + app push</small>
              {awaiting && <div><b>Decision by {fmt(c.deadline)}</b> · {ago(now, c.deadline)} left</div>}
            </div>
            <p className="next">
              {awaiting
                ? <>What happens next: choose a hotel at no extra cost, or cancel for a full refund. If you don't choose by {fmtTime(c.deadline)}, our support team will contact you.</>
                : <>Our support team is handling your case and will contact you by email or phone.{opts.length > 0 && ' You can still choose below.'}</>}
            </p>
            <div className="choices">
              {awaiting
                ? <button onClick={() => dispatch({ type: 'support', caseId: c.id })}>Contact support</button>
                : <span className="muted">✓ Support notified</span>}
              {!askCancel && <button className="link" onClick={() => setAskCancel(true)}>Cancel with full refund</button>}
            </div>
            {askCancel && (
              <div className="card confirm-cancel" role="group" aria-label="Confirm cancellation">
                Cancel booking {r.id} and get a full refund of <b>EUR {r.price}</b>?
                <div className="actions">
                  <button onClick={() => setAskCancel(false)}>Keep my booking</button>
                  <button className="primary" onClick={() => { dispatch({ type: 'cancel', caseId: c.id }); setAskCancel(false) }}>Yes, cancel and refund</button>
                </div>
              </div>
            )}
            {s.flash?.view === 'traveler' && s.flash.caseId === c.id && <div className="err" role="alert">{s.flash.text}</div>}

            {opts.length === 0 ? (
              <p className="pad"><b>We couldn't find a suitable alternative.</b> Our support team will contact you.</p>
            ) : review && chosen ? (
              <div className="card summary">
                <h4>Your new hotel</h4>
                <b>{chosen.hotel.name}</b> <Stars n={chosen.hotel.stars} /><br />
                {fmtDay(r.checkIn)} – {fmtDay(r.checkOut)} · {guests(r.guests)} · {chosen.hotel.roomType}<br />
                <small className="muted">{chosen.km.toFixed(1)} km from {orig.name} · {chosen.hotel.cancellation}</small>
                <div className="free big-free">No extra cost</div>
                <div className="actions">
                  <button onClick={() => setReview(false)}>Back</button>
                  <button className="primary" onClick={() => { dispatch({ type: 'confirm', caseId: c.id, hotelId: pick }); setPick(null); setReview(false) }}>Confirm new hotel</button>
                </div>
              </div>
            ) : (
              <>
                {proposed && (
                  <>
                    <h4 className="listhead">Suggested by {orig.name}</h4>
                    <ul className="opts"><Option o={proposed} /></ul>
                  </>
                )}
                <div className="sortbar">
                  <h4 className="listhead">All options by {sortBy === 'score' ? 'review score' : 'distance'} ({rest.length})</h4>
                  <select value={sortBy} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
                    <option value="distance">Distance</option><option value="score">Review score</option>
                  </select>
                </div>
                <details className="how"><summary>How is this list sorted?</summary>
                  Every property here is free on your dates, within 5 km, has at least {orig.stars} stars and a review score of at least {(orig.score - 0.5).toFixed(1)}.
                  We sort by distance or review score only. Commission and paid programmes are never used.
                  {proposed && ' Your hotel’s own suggestion meets the same criteria and is shown separately above.'}
                </details>
                <ul className="opts">{rest.map((o) => <Option key={o.hotel.id} o={o} />)}</ul>
                <div className="stickybar">
                  <button className="primary wide" disabled={!chosen} onClick={() => setReview(true)}>
                    {chosen ? `Continue with ${chosen.hotel.name}` : 'Choose a hotel to continue'}
                  </button>
                </div>
              </>
            )}
          </>
        )
      })()}
    </div>
  )
}

function Agent({ s, now, dispatch }) {
  const q = L.queue(s, now)
  const [sel, setSel] = useState(null)
  const c = sel && L.caseOf(s, sel)
  return (
    <div className="agent">
      <div className="card queue">
        <h3>Escalated cases ({q.length})</h3>
        {q.length === 0 && <p className="muted">Queue is empty.</p>}
        {q.map(({ c, r, p }) => (
          <button key={c.id} className={`qitem ${sel === c.id ? 'on' : ''}`} onClick={() => setSel(c.id)}>
            <span className={`prio ${p}`}>{p}</span> <b>{c.id}</b> · {c.type}<br />
            <small>{r.id} · {hotelOf(s, r.hotelId).name} · check-in {fmt(r.checkIn)} (in {ago(now, r.checkIn)})</small><br />
            {c.comment && <><small>“{c.comment.slice(0, 60)}{c.comment.length > 60 ? '…' : ''}”</small><br /></>}
            <small className="muted">{ago(c.createdAt, now)} since creation · partner relocation attempt: {c.relocation === 'will' ? 'Yes' : 'No'}</small>
          </button>
        ))}
      </div>
      {c ? <CaseView key={c.id} s={s} c={c} now={now} dispatch={dispatch} />
        : <div className="card muted">Open a case from the queue.</div>}
    </div>
  )
}

function CaseView({ s, c, now, dispatch }) {
  const r = s.reservations.find((x) => x.id === c.reservationId)
  const p = r.payment
  const [outcome, setOutcome] = useState('')
  const [hotelId, setHotel] = useState('')
  const [note, setNote] = useState('')
  const orig = hotelOf(s, r.hotelId)
  const opts = c.status === 'Escalated to CS'
    ? s.hotels
        .filter((h) => !L.ineligibleReason(orig, h, r))
        .map((h) => ({ hotel: h, km: L.distanceKm(orig, h), priceDiff: L.priceDiffFor(r, h), proposed: h.id === c.proposedHotelId }))
        .sort((a, b) => b.proposed - a.proposed || a.km - b.km)
    : []
  const ready = outcome && (outcome !== 'Relocated' || opts.some((o) => o.hotel.id === hotelId))
  return (
    <div className="caseview">
      <div className="card"><h4>Reservation</h4>
        {r.id} · {hotelOf(s, r.hotelId).name}<br />{fmtDay(r.checkIn)} – {fmtDay(r.checkOut)} · {guests(r.guests)} · {r.guest}<br />
        <span className={`badge ${r.status.replace(/\W/g, '')}`}>{r.status}</span>
      </div>
      <div className="card"><h4>Payment</h4>
        {p.method} •••• {p.last4} · {p.currency} {p.amount} · <b>{p.status}</b><br />
        <small className="muted">Last updated: {fmt(p.updatedAt)} ({ago(p.updatedAt, now)} ago)</small>
        {L.stale(p, now) && <div className="warn sm">Status may be outdated <button className="sm" onClick={() => dispatch({ type: 'payment', resId: r.id })}>Request status update</button></div>}
      </div>
      <div className="card"><h4>Case</h4>
        {c.id} · {c.type} · <b>{c.status}</b>{c.outcome && ` (${c.outcome})`}<br />
        Priority {L.priority(r, now)} · relocation deadline {c.relocation === 'cannot' ? 'n/a (partner could not relocate)' : fmt(c.deadline)}
        {c.proposedHotelId && <><br /><small>Partner proposed: <b>{hotelOf(s, c.proposedHotelId).name}</b></small></>}{c.affectedFrom && <><br /><small>Affected dates: {fmtDay(Date.parse(c.affectedFrom))} – {fmtDay(Date.parse(c.affectedTo))}</small></>}{c.affectedFrom && <><br /><small>Affected dates: {c.affectedFrom} – {c.affectedTo}</small></>}
        {c.comment && <><br /><small>Partner comment: “{c.comment}”</small></>}
        {c.bookingRef && <><br /><small>New booking {c.bookingRef} at {hotelOf(s, c.newHotelId).name}</small></>}
      </div>
      <div className="card"><h4>Timeline</h4>
        <ul className="timeline">{c.events.map((e, i) => <li key={i}><small>{fmt(e.at)} · {e.actor}</small><br />{e.text}</li>)}</ul>
      </div>
      {c.status === 'Escalated to CS' && (
        <div className="card resolve">
          {s.flash?.view === 'agent' && s.flash.caseId === c.id && <div className="err" role="alert">{s.flash.text}</div>}
          <div className="row">
            <select value={outcome} onChange={(e) => setOutcome(e.target.value)} aria-label="Outcome">
              <option value="">Select outcome…</option>
              {L.AGENT_OUTCOMES.map((o) => <option key={o}>{o}</option>)}
            </select>
            {outcome === 'Relocated' && (
              <select value={hotelId} onChange={(e) => setHotel(e.target.value)} aria-label="New hotel">
                <option value="">Choose a hotel…</option>
                {opts.map((o) => <option key={o.hotel.id} value={o.hotel.id}>{o.proposed ? '★ Partner proposal: ' : ''}{o.hotel.name} · {o.km.toFixed(1)} km · {o.hotel.score.toFixed(1)} · partner covers EUR {o.priceDiff}</option>)}
              </select>
            )}
          </div>
          <label className="note">Internal note (visible to support only)
            <textarea rows="2" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called guest, agreed on Opera Garden Hotel" />
          </label>
          <div className="actions">
            <small className="muted">Simulated CS tool: books the room through the B2B API, or starts the refund, before the case is closed.</small>
            <button className="primary" disabled={!ready} onClick={() => dispatch({ type: 'resolve', caseId: c.id, outcome, hotelId, note })}>
              {outcome === 'Cancelled with refund' ? `Cancel and refund EUR ${r.price}` : outcome === 'Relocated' && hotelId ? `Relocate to ${hotelOf(s, hotelId).name}` : 'Resolve case'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Log({ s }) {
  return (
    <aside className="log">
      <h3>Simulated integrations</h3>
      <p className="muted">Messages the system would send: email/push, Extranet, B2B API, Payments, SAP, CS tool.</p>
      {s.messages.length === 0 && <p className="muted">Nothing sent yet.</p>}
      <ul aria-live="polite">{s.messages.map((m, i) => <li key={s.messages.length - i} className={m.tone ? `tone-${m.tone}` : ''}><small>{fmtTime(m.at)} · {m.channel} → {m.to}</small><br />{m.text}</li>)}</ul>
    </aside>
  )
}
