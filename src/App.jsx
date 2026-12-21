import { useEffect, useReducer, useState } from 'react'
import { seed, START } from './data.js'
import * as L from './logic.js'

const fresh = () => ({ ...seed(), loadedAt: Date.now() })
const nowOf = (s) => START + (Date.now() - s.loadedAt) + s.clockOffset

function reducer(state, a) {
  if (a.type === 'reset') return fresh()
  const s = structuredClone(state)
  const now = nowOf(s)
  s.flash = null
  switch (a.type) {
    case 'clock': s.clockOffset += 2 * L.H; break
    case 'sellout': s.sellOutNext = !s.sellOutNext; break
    case 'report': L.report(s, a.resId, a.form, now); break
    case 'confirm':
      if (!L.confirm(s, a.caseId, a.hotelId, now).ok) s.flash = 'This option is no longer available. We refreshed the list.'
      break
    case 'cancel': L.cancelWithRefund(s, a.caseId, now); break
    case 'support': L.escalate(s, L.caseOf(s, a.caseId), now, 'traveler found no suitable alternative'); break
    case 'resolve': L.agentResolve(s, a.caseId, a.outcome, now); break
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
            <li><b>Traveler</b>: Olena sees the case, compares up to 10 options and confirms one.</li>
            <li><b>Result</b>: new booking, partner told the price difference, resolution time against 4.5 h.</li>
            <li><b>Exception</b>: Reset, repeat, tick <i>Sell out next room</i> before Confirm. The list refreshes.</li>
            <li><b>Agent</b>: press <i>Clock +2 h</i>; unsolved cases join the queue with priority.</li>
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
      {doneCase && <div className="ok">Case <b>{doneCase.id}</b> created. Status: <b>{doneCase.status}</b>{doneCase.status === 'Awaiting relocation' && <> · relocation deadline {fmtTime(doneCase.deadline)}</>}. The traveler has been notified.</div>}
      <div className="card">
        <table>
          <thead><tr><th>Reservation</th><th>Guest</th><th>Stay</th><th>Guests</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {list.map((r) => {
              const c = L.openCaseFor(s, r.id)
              return (
                <tr key={r.id}>
                  <td>{r.id}</td><td>{r.guest}</td><td>{fmtDay(r.checkIn)} – {fmtDay(r.checkOut)}</td><td>{r.guests}</td>
                  <td><span className={`badge ${r.status.replace(/\W/g, '')}`}>{r.status}</span></td>
                  <td>
                    {c ? <span className="muted">Case {c.id}: {c.status}{c.status === 'Awaiting relocation' && `, ${ago(now, c.deadline)} left`}</span>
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

function ReportForm({ s, r, onCancel, onSubmit }) {
  const day = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Europe/Kyiv' })
  const [f, setF] = useState({ type: '', from: day(r.checkIn), to: day(r.checkOut), relocation: '', proposedHotelId: '', comment: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const err = L.validateReport(s, r, f)
  const nearby = s.hotels.filter((h) => h.id !== r.hotelId).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <form className="card form" onSubmit={(e) => { e.preventDefault(); if (!Object.keys(err).length) onSubmit(f) }}>
      <h3>Report disruption · {r.id} · {r.guest}</h3>
      <label>Disruption type
        <select value={f.type} onChange={set('type')}><option value="">Choose…</option><option>Overbooking</option><option>Property closure</option></select>
        {err.type && f.type === '' && <em>{err.type}</em>}
      </label>
      <div className="row">
        <label>Affected from<input type="date" value={f.from} onChange={set('from')} /></label>
        <label>to<input type="date" value={f.to} onChange={set('to')} /></label>
      </div>
      {err.dates && <em>{err.dates}</em>}
      <fieldset>
        <legend>Relocation</legend>
        <label className="inline"><input type="radio" name="rel" checked={f.relocation === 'will'} onChange={() => setF({ ...f, relocation: 'will' })} /> I will relocate the guest</label>
        <label className="inline"><input type="radio" name="rel" checked={f.relocation === 'cannot'} onChange={() => setF({ ...f, relocation: 'cannot' })} /> I cannot relocate the guest</label>
      </fieldset>
      {f.relocation === 'will' && (
        <label>Proposed alternative property
          <select value={f.proposedHotelId} onChange={set('proposedHotelId')}>
            <option value="">Choose…</option>
            {nearby.map((h) => <option key={h.id} value={h.id}>{h.name} · {h.stars}★ · {h.score.toFixed(1)}</option>)}
          </select>
          {err.proposed && f.proposedHotelId && <em>{err.proposed}</em>}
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
  )
}

function Traveler({ s, now, dispatch }) {
  const r = s.reservations[0]
  const c = [...s.cases].reverse().find((x) => x.reservationId === r.id)
  const [sortBy, setSort] = useState('distance')
  const [pick, setPick] = useState(null)
  const orig = hotelOf(s, r.hotelId)
  return (
    <div className="phone">
      <div className="phone-head">Hi, Olena</div>
      <div className="trip">
        <b>{orig.name}</b> <Stars n={orig.stars} /><br />
        <span className="muted">{fmtDay(r.checkIn)} – {fmtDay(r.checkOut)} · {r.guests} guests · Booking {r.id}</span><br />
        <span className={`badge ${r.status.replace(/\W/g, '')}`}>{r.status}</span>
      </div>

      {!c && <p className="muted pad">Nothing needs your attention. If the property cannot host you, you will see it here within 5 minutes.</p>}

      {c && c.status !== 'Resolved' && (() => {
        const opts = L.alternatives(s, c.id, sortBy)
        return (
          <>
            <div className="warn">Your booking is affected: <b>{c.type}</b>. {c.status === 'Escalated to CS' ? 'Our support team is handling your case, but you can still choose below.' : 'Choose a new place to stay at no extra cost.'} <small>Case {c.id}</small></div>
            {s.flash && <div className="err" role="alert">{s.flash}</div>}
            {opts.length === 0 ? (
              <div className="pad">
                <p><b>We couldn't find a suitable alternative.</b></p>
                {c.status !== 'Escalated to CS' && <button className="primary" onClick={() => dispatch({ type: 'support', caseId: c.id })}>Contact support</button>}
              </div>
            ) : (
              <>
                <div className="sortbar">
                  <span>Choose an alternative ({opts.length})</span>
                  <select value={sortBy} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
                    <option value="distance">Distance</option><option value="score">Review score</option>
                  </select>
                </div>
                <details className="how"><summary>How is this list sorted?</summary>
                  Every property here is free on your dates, within 5 km, has at least {orig.stars} stars and a review score of at least {(orig.score - 0.5).toFixed(1)}.
                  We sort by distance or review score only. Commission and paid programmes are never used.
                </details>
                <ul className="opts">
                  {opts.map((o) => (
                    <li key={o.hotel.id}>
                      <label className={pick === o.hotel.id ? 'sel' : ''}>
                        <input type="radio" name="opt" checked={pick === o.hotel.id} onChange={() => setPick(o.hotel.id)} />
                        <span>
                          {o.proposed && <span className="tag">Proposed by {orig.name}</span>}
                          <b>{o.hotel.name}</b> <Stars n={o.hotel.stars} /><br />
                          <small>{o.km.toFixed(1)} km · {o.hotel.score.toFixed(1)} review score · {o.hotel.roomType}</small><br />
                          <small className="muted">{o.hotel.cancellation}</small>
                        </span>
                        <span className="free">No extra cost</span>
                      </label>
                    </li>
                  ))}
                </ul>
                <button className="primary wide" disabled={!pick} onClick={() => { dispatch({ type: 'confirm', caseId: c.id, hotelId: pick }); setPick(null) }}>Confirm</button>
              </>
            )}
            <button className="link" onClick={() => dispatch({ type: 'cancel', caseId: c.id })}>Cancel with full refund instead</button>
          </>
        )
      })()}

      {c && c.status === 'Resolved' && (
        <div className="done">
          {c.outcome === 'Relocated' && c.newHotelId ? (
            <>
              <div className="big">✓ You're booked at {hotelOf(s, c.newHotelId).name}</div>
              <p>Booking <b>{c.bookingRef}</b> · {fmtDay(r.checkIn)} – {fmtDay(r.checkOut)} · no extra cost for you.</p>
            </>
          ) : <div className="big">✓ {c.outcome}</div>}
          <div className="kpi">
            <span>Resolved in</span><b>{L.resolutionMin(c)} min</b>
            <small>Baseline 4.5 h · target ≤ 45 min (K1)</small>
          </div>
        </div>
      )}
    </div>
  )
}

function Agent({ s, now, dispatch }) {
  const q = L.queue(s, now)
  const [sel, setSel] = useState(null)
  const [outcome, setOutcome] = useState('')
  const c = sel && L.caseOf(s, sel)
  return (
    <div className="agent">
      <div className="card queue">
        <h3>Escalated cases ({q.length})</h3>
        {q.length === 0 && <p className="muted">Queue is empty.</p>}
        {q.map(({ c, r, p }) => (
          <button key={c.id} className={`qitem ${sel === c.id ? 'on' : ''}`} onClick={() => { setSel(c.id); setOutcome('') }}>
            <span className={`prio ${p}`}>{p}</span> <b>{c.id}</b> · {c.type}<br />
            <small>{r.id} · {hotelOf(s, r.hotelId).name} · check-in {fmtDay(r.checkIn)}</small><br />
            <small className="muted">{ago(c.createdAt, now)} since creation · partner relocation attempt: {c.relocation === 'will' ? 'Yes' : 'No'}</small>
          </button>
        ))}
      </div>
      {c ? <CaseView s={s} c={c} now={now} dispatch={dispatch} outcome={outcome} setOutcome={setOutcome} />
        : <div className="card muted">Open a case from the queue.</div>}
    </div>
  )
}

function CaseView({ s, c, now, dispatch, outcome, setOutcome }) {
  const r = s.reservations.find((x) => x.id === c.reservationId)
  const p = r.payment
  return (
    <div className="caseview">
      <div className="card"><h4>Reservation</h4>
        {r.id} · {hotelOf(s, r.hotelId).name}<br />{fmtDay(r.checkIn)} – {fmtDay(r.checkOut)} · {r.guests} guests · {r.guest}<br />
        <span className={`badge ${r.status.replace(/\W/g, '')}`}>{r.status}</span>
      </div>
      <div className="card"><h4>Payment</h4>
        {p.method} •••• {p.last4} · {p.currency} {p.amount} · <b>{p.status}</b><br />
        <small className="muted">Last updated: {fmt(p.updatedAt)} ({ago(p.updatedAt, now)} ago)</small>
        {L.stale(p, now) && <div className="warn sm">Status may be outdated <button className="sm" onClick={() => dispatch({ type: 'payment', resId: r.id })}>Request status update</button></div>}
      </div>
      <div className="card"><h4>Case</h4>
        {c.id} · {c.type} · <b>{c.status}</b>{c.outcome && ` (${c.outcome})`}<br />
        Priority {L.priority(r, now)} · relocation deadline {fmt(c.deadline)}
        {c.comment && <><br /><small>Partner comment: “{c.comment}”</small></>}
      </div>
      <div className="card"><h4>Timeline</h4>
        <ul className="timeline">{c.events.map((e, i) => <li key={i}><small>{fmt(e.at)} · {e.actor}</small><br />{e.text}</li>)}</ul>
      </div>
      {c.status === 'Escalated to CS' && (
        <div className="card resolve">
          <select value={outcome} onChange={(e) => setOutcome(e.target.value)} aria-label="Outcome">
            <option value="">Select outcome…</option><option>Relocated</option><option>Cancelled with refund</option><option>Payment received</option>
          </select>
          <button className="primary" disabled={!outcome} onClick={() => dispatch({ type: 'resolve', caseId: c.id, outcome })}>Resolve case</button>
          <small className="muted">Rebooking itself happens in the existing CS tools.</small>
        </div>
      )}
    </div>
  )
}

function Log({ s }) {
  return (
    <aside className="log">
      <h3>Simulated integrations</h3>
      <p className="muted">Messages the system would send: email/push, Extranet, B2B API, Payments, SAP.</p>
      {s.messages.length === 0 && <p className="muted">Nothing sent yet.</p>}
      <ul>{s.messages.map((m, i) => <li key={s.messages.length - i}><small>{fmtTime(m.at)} · {m.channel} → {m.to}</small><br />{m.text}</li>)}</ul>
    </aside>
  )
}
