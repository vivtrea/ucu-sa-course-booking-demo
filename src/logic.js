// Business rules of the relocation flow (US1-US4, BR-1..BR-5). Pure functions on a state draft:
// the reducer clones state, these mutate the clone. `now` is the simulated clock in ms.

export const H = 3_600_000
export const DEADLINE_H = 2 // BR-1
export const MAX_KM = 5
export const MAX_OPTIONS = 10
export const BASELINE_MIN = 270 // K1 baseline: 4.5 h
const OPEN = ['Awaiting relocation', 'Escalated to CS']

export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(x))
}

const hotel = (s, id) => s.hotels.find((h) => h.id === id)
const res = (s, id) => s.reservations.find((r) => r.id === id)
export const caseOf = (s, id) => s.cases.find((c) => c.id === id)
export const openCaseFor = (s, resId) => s.cases.find((c) => c.reservationId === resId && OPEN.includes(c.status))

// US2 AC2: why a hotel is not a suitable alternative, or null if it is.
export function ineligibleReason(orig, h, r) {
  if (h.id === orig.id) return 'same property'
  if (h.roomsLeft < r.rooms) return 'no availability for these dates'
  if (distanceKm(orig, h) > MAX_KM) return `more than ${MAX_KM} km away`
  if (h.stars < orig.stars) return 'lower star rating'
  if (h.score < orig.score - 0.5 - 1e-9) return 'review score too low'
  return null
}

// US2 AC2-AC5: up to 10 options, partner proposal first, then by distance or score. No commercial input.
export function alternatives(s, caseId, sortBy = 'distance') {
  const c = caseOf(s, caseId), r = res(s, c.reservationId), orig = hotel(s, r.hotelId)
  const list = s.hotels
    .filter((h) => !ineligibleReason(orig, h, r))
    .map((h) => ({
      hotel: h,
      km: distanceKm(orig, h),
      priceDiff: priceDiffFor(r, h),
      proposed: h.id === c.proposedHotelId,
    }))
    .sort((a, b) => (sortBy === 'score' ? b.hotel.score - a.hotel.score || a.km - b.km : a.km - b.km))
  const top = list.filter((o) => !o.proposed).slice(0, MAX_OPTIONS)
  const proposed = list.find((o) => o.proposed)
  return proposed ? [proposed, ...top.slice(0, MAX_OPTIONS - 1)] : top
}

// US3 AC3: High if check-in within 24 h, recalculated on every read.
export const priority = (r, now) => (r.checkIn - now <= 24 * H ? 'High' : 'Normal')

export function queue(s, now) {
  const rank = { High: 0, Normal: 1 }
  return s.cases
    .filter((c) => c.status === 'Escalated to CS')
    .map((c) => ({ c, r: res(s, c.reservationId), p: priority(res(s, c.reservationId), now) }))
    .sort((a, b) => rank[a.p] - rank[b.p] || a.r.checkIn - b.r.checkIn)
}

// US1 AC1: button only for Confirmed reservations with check-in today or later.
export function canReport(r, now) {
  const today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'Europe/Kyiv' })
  const checkInDay = new Date(r.checkIn).toLocaleDateString('en-CA', { timeZone: 'Europe/Kyiv' })
  return r.status === 'Confirmed' && checkInDay >= today
}

// US1 AC3: inline errors; an empty object means the form can be submitted.
export function validateReport(s, r, f) {
  const e = {}
  if (!f.type) e.type = 'Choose a disruption type'
  const inStay = (d) => d && Date.parse(d) >= dayStart(r.checkIn) && Date.parse(d) <= dayStart(r.checkOut)
  if (!f.from || !f.to) e.dates = 'Choose the affected dates'
  else if (!inStay(f.from) || !inStay(f.to) || f.from > f.to) e.dates = 'Dates must be within the stay'
  if (!f.relocation) e.relocation = 'Choose a relocation option'
  if (f.relocation === 'will') {
    if (!f.proposedHotelId) e.proposed = 'Propose an alternative property'
    else {
      const why = ineligibleReason(hotel(s, r.hotelId), hotel(s, f.proposedHotelId), r)
      if (why) e.proposed = `Not eligible: ${why}`
    }
  }
  if ((f.comment || '').length > 1000) e.comment = 'Comment must be 1000 characters or fewer'
  return e
}
const dayStart = (ms) => Date.parse(new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Europe/Kyiv' }))

function log(s, c, actor, text, now) {
  c.events.push({ at: now, actor, text })
}
// tone colours the integrations log: ok = resolved, bad = affected or failed, warn = escalated
function send(s, channel, to, text, now, tone) {
  s.messages.unshift({ at: now, channel, to, text, tone })
}

// US1 AC4-AC7. Returns the case id, or null if the reservation cannot be reported.
export function report(s, resId, f, now) {
  const r = res(s, resId)
  if (openCaseFor(s, resId)) return openCaseFor(s, resId).id // AC7: no duplicate case
  if (!canReport(r, now)) return null // AC1
  const c = {
    id: `DC-${s.nextCase++}`, reservationId: resId, type: f.type, source: 'Partner',
    status: 'Awaiting relocation', createdAt: now, deadline: now + DEADLINE_H * H,
    relocation: f.relocation, proposedHotelId: f.relocation === 'will' ? f.proposedHotelId : null,
    affectedFrom: f.from, affectedTo: f.to, comment: f.comment || '', events: [],
  }
  s.cases.push(c)
  log(s, c, 'Partner', `Reported ${f.type}: "${f.relocation === 'will' ? 'I will relocate the guest' : 'I cannot relocate the guest'}"`, now)
  send(s, 'Email + app push', r.guest, `Your booking at ${hotel(s, r.hotelId).name} is affected (${c.id}). Choose a new place to stay at no extra cost.`, now, 'bad')
  log(s, c, 'System', 'Traveler notified by email + app push', now)
  const soon = r.checkIn - now < DEADLINE_H * H
  if (f.relocation === 'cannot' || soon) escalate(s, c, now, soon ? 'check-in is less than 2 h away' : 'partner cannot relocate')
  return c.id
}

export function escalate(s, c, now, why) {
  const r = res(s, c.reservationId)
  c.status = 'Escalated to CS'
  log(s, c, 'System', `Escalated to CS (${why})`, now)
  send(s, 'Extranet + email', hotel(s, r.hotelId).name, `Case ${c.id} was escalated to Booking.com support. You still cover the price difference for the new hotel; we will tell you the amount.`, now, 'warn')
  send(s, 'Email + app push', r.guest, 'Our support team is now handling your case.', now, 'warn')
}

// US3 AC1-AC2: escalate open cases whose 2 h deadline has passed; US2 AC8: or that have no alternative at all.
export function escalateDue(s, now) {
  for (const c of s.cases) {
    if (c.status !== 'Awaiting relocation') continue
    if (now >= c.deadline) escalate(s, c, now, '2 h deadline passed')
    else if (alternatives(s, c.id).length === 0) escalate(s, c, now, 'no suitable alternative')
  }
}

// US2 AC8: the traveler asks for help; an open case goes to the CS queue at once.
export function requestSupport(s, caseId, now) {
  const c = caseOf(s, caseId)
  if (c.status !== 'Awaiting relocation') return false
  log(s, c, 'Traveler', 'Asked for support', now)
  escalate(s, c, now, 'traveler asked for support')
  return true
}

// Price difference the partner covers if the guest moves to hotel h (BR-2); never negative, never paid by the guest (BR-3).
export const priceDiffFor = (r, h) => Math.max(0, h.price * r.nights * r.rooms - r.price)

// Simulated B2B Connectivity API: check availability and book in one atomic call (INT-04, decision C-06).
export function checkAndBook(s, hotelId, rooms) {
  const h = hotel(s, hotelId)
  if (s.sellOutNext) { // demo switch: another guest takes the last room just before our call
    s.sellOutNext = false
    h.roomsLeft = 0
  }
  if (h.roomsLeft < rooms) return { ok: false }
  h.roomsLeft -= rooms
  return { ok: true, ref: `BK-${s.nextBooking++}` }
}

// Shared by traveler (US2 AC6) and agent (US3 AC6.4): book atomically, then Relocated, partner notice, SAP posting.
// "Relocated" is set only after a booking reference exists (guardrail M-03).
function relocate(s, c, hotelId, now, actor) {
  const r = res(s, c.reservationId), orig = hotel(s, r.hotelId), h = hotel(s, hotelId)
  const why = now >= r.checkOut ? 'the stay is already over' : ineligibleReason(orig, h, r)
  const call = why && why !== 'no availability for these dates' ? { ok: false, why } : checkAndBook(s, hotelId, r.rooms)
  send(s, 'B2B Connectivity API', h.name, call.ok ? `Check-and-book OK, booking ${call.ref}` : `Check-and-book FAILED: ${call.why || 'no room left'}`, now, call.ok ? 'ok' : 'bad')
  if (!call.ok) {
    log(s, c, 'System', `${h.name} no longer available at confirmation; list refreshed`, now)
    return false
  }
  const priceDiff = priceDiffFor(r, h)
  Object.assign(c, { status: 'Resolved', outcome: 'Relocated', resolvedAt: now, newHotelId: hotelId, bookingRef: call.ref, priceDiff })
  r.status = 'Relocated'
  log(s, c, actor, `Relocated to ${h.name}; new booking ${call.ref} at no extra cost`, now)
  send(s, 'Email + app push', r.guest, `You're booked at ${h.name} (${call.ref}). Same dates, no extra cost.`, now, 'ok')
  send(s, 'Extranet + email', orig.name, `Guest relocated to ${h.name}. Price difference to cover under GDT: EUR ${priceDiff}.`, now, 'ok')
  send(s, 'SAP ERP', 'Finance', `Cost allocation posted: ${orig.name} owes EUR ${priceDiff} for ${c.id}`, now, 'ok')
  log(s, c, 'System', `Partner notified of price difference EUR ${priceDiff} (BR-2); cost posted to SAP`, now)
  return true
}

// Shared by traveler (US2 AC10) and agent (US3 AC6): cancel, start the refund, tell the partner.
function cancel(s, c, now, actor) {
  const r = res(s, c.reservationId)
  Object.assign(c, { status: 'Resolved', outcome: 'Cancelled with refund', resolvedAt: now })
  r.status = 'Cancelled'
  r.payment = { ...r.payment, status: 'Refund pending', updatedAt: now }
  log(s, c, actor, 'Cancelled with full refund', now)
  send(s, 'Payments', r.guest, `Refund of EUR ${r.price} started`, now, 'ok')
  send(s, 'Extranet + email', hotel(s, r.hotelId).name, `Reservation ${r.id} cancelled with full refund; case ${c.id} closed.`, now)
}

// US2 AC6-AC8. Returns { ok } so the UI can show "no longer available" and refresh.
export function confirm(s, caseId, hotelId, now) {
  const c = caseOf(s, caseId), r = res(s, c.reservationId)
  if (c.status === 'Resolved') return { ok: false }
  const wasEscalated = c.status === 'Escalated to CS'
  if (!relocate(s, c, hotelId, now, 'Traveler')) {
    if (alternatives(s, caseId).length === 0 && !wasEscalated) escalate(s, c, now, 'no suitable alternative left')
    return { ok: false }
  }
  if (wasEscalated) send(s, 'CS tool', 'Assigned agent', `Traveler resolved ${c.id} themselves`, now, 'ok')
  return { ok: true }
}

// US2 AC10
export function cancelWithRefund(s, caseId, now) {
  const c = caseOf(s, caseId)
  if (c.status !== 'Resolved') cancel(s, c, now, 'Traveler')
}

export const AGENT_OUTCOMES = ['Relocated', 'Cancelled with refund'] // "Payment received" belongs to US5, out of scope

// US3 AC6 + US4 AC5. Outcome required; "Relocated" needs an eligible hotel and a successful booking.
export function agentResolve(s, caseId, outcome, now, { hotelId, note } = {}) {
  const c = caseOf(s, caseId), r = res(s, c.reservationId)
  if (c.status !== 'Escalated to CS' || !AGENT_OUTCOMES.includes(outcome)) return false
  if ((note || '').length > 2000) return false
  if (outcome === 'Relocated' && (!hotelId || ineligibleReason(hotel(s, r.hotelId), hotel(s, hotelId), r))) return false
  const ok = outcome === 'Relocated' ? relocate(s, c, hotelId, now, 'Agent') : (cancel(s, c, now, 'Agent'), true)
  if (ok) {
    if (note) { c.note = note; log(s, c, 'Agent', `Agent note: ${note}`, now) }
    log(s, c, 'Agent', `Resolved with outcome "${outcome}"`, now)
    send(s, 'Email + app push', r.guest, `Your case ${c.id} is resolved: ${outcome}.`, now, 'ok')
  }
  return ok
}

// US4 AC2.4: on-demand status query to Payments (simulated: returns the settled status).
export function refreshPayment(s, resId, now) {
  const r = res(s, resId)
  if (r.payment.status === 'Authorized') r.payment.status = 'Captured'
  r.payment.updatedAt = now
  const c = openCaseFor(s, resId)
  if (c) log(s, c, 'Agent', `Requested payment status: ${r.payment.status}`, now) // US4: every case event in the timeline
  send(s, 'Payments', 'CS agent', `Status for ${resId}: ${r.payment.status}`, now)
}

export const stale = (p, now) => ['Authorized', 'Refund pending'].includes(p.status) && now - p.updatedAt > 30 * 60_000
export const resolutionMin = (c) => Math.max(1, Math.round((c.resolvedAt - c.createdAt) / 60_000))
