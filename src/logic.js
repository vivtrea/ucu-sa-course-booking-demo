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
      priceDiff: h.price * r.nights - r.price, // paid by the partner under GDT (BR-2), never by the traveler (BR-3)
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
function send(s, channel, to, text, now) {
  s.messages.unshift({ at: now, channel, to, text })
}

// US1 AC4-AC7
export function report(s, resId, f, now) {
  const r = res(s, resId)
  if (openCaseFor(s, resId)) return openCaseFor(s, resId).id // AC7: no duplicate case
  const c = {
    id: `DC-${s.nextCase++}`, reservationId: resId, type: f.type, source: 'Partner',
    status: 'Awaiting relocation', createdAt: now, deadline: now + DEADLINE_H * H,
    relocation: f.relocation, proposedHotelId: f.relocation === 'will' ? f.proposedHotelId : null,
    comment: f.comment || '', events: [],
  }
  s.cases.push(c)
  log(s, c, 'Partner', `Reported ${f.type}: "${f.relocation === 'will' ? 'I will relocate the guest' : 'I cannot relocate the guest'}"`, now)
  send(s, 'Email + app push', r.guest, `Your booking at ${hotel(s, r.hotelId).name} is affected (${c.id}). Choose a new place to stay at no extra cost.`, now)
  log(s, c, 'System', 'Traveler notified by email + app push', now)
  const soon = r.checkIn - now < DEADLINE_H * H
  if (f.relocation === 'cannot' || soon) escalate(s, c, now, soon ? 'check-in is less than 2 h away' : 'partner cannot relocate')
  return c.id
}

export function escalate(s, c, now, why) {
  const r = res(s, c.reservationId)
  c.status = 'Escalated to CS'
  log(s, c, 'System', `Escalated to CS (${why})`, now)
  send(s, 'Extranet + email', hotel(s, r.hotelId).name, `Case ${c.id} was escalated to Booking.com support. Your GDT obligation stays (BR-5).`, now)
  send(s, 'Email + app push', r.guest, 'Our support team is now handling your case.', now)
}

// US3 AC1-AC2: escalate open cases whose 2 h deadline has passed.
export function escalateDue(s, now) {
  for (const c of s.cases) if (c.status === 'Awaiting relocation' && now >= c.deadline) escalate(s, c, now, '2 h deadline passed')
}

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

// US2 AC6-AC8. Returns { ok } so the UI can show "no longer available" and refresh.
export function confirm(s, caseId, hotelId, now) {
  const c = caseOf(s, caseId), r = res(s, c.reservationId), orig = hotel(s, r.hotelId), h = hotel(s, hotelId)
  const opt = alternatives(s, caseId).find((o) => o.hotel.id === hotelId)
  const call = opt ? checkAndBook(s, hotelId, r.rooms) : { ok: false }
  send(s, 'B2B Connectivity API', h.name, call.ok ? `Check-and-book OK, booking ${call.ref}` : 'Check-and-book FAILED: no room left', now)
  if (!call.ok) {
    log(s, c, 'System', `${h.name} no longer available at confirmation; list refreshed`, now)
    if (alternatives(s, caseId).length === 0 && c.status !== 'Escalated to CS') escalate(s, c, now, 'no suitable alternative left')
    return { ok: false }
  }
  const wasEscalated = c.status === 'Escalated to CS'
  Object.assign(c, { status: 'Resolved', outcome: 'Relocated', resolvedAt: now, newHotelId: hotelId, bookingRef: call.ref, priceDiff: Math.max(0, opt.priceDiff) })
  r.status = 'Relocated'
  log(s, c, 'Traveler', `Chose ${h.name}; new booking ${call.ref} at no extra cost`, now)
  send(s, 'Email + app push', r.guest, `You're booked at ${h.name} (${call.ref}). Same dates, no extra cost.`, now)
  send(s, 'Extranet + email', orig.name, `Guest relocated to ${h.name}. Price difference to cover under GDT: EUR ${c.priceDiff}.`, now)
  send(s, 'SAP ERP', 'Finance', `Cost allocation posted: ${orig.name} owes EUR ${c.priceDiff} for ${c.id}`, now)
  log(s, c, 'System', `Partner notified of price difference EUR ${c.priceDiff} (BR-2); cost posted to SAP`, now)
  if (wasEscalated) send(s, 'CS tool', 'Assigned agent', `Traveler resolved ${c.id} themselves`, now)
  return { ok: true }
}

// US2 AC10
export function cancelWithRefund(s, caseId, now) {
  const c = caseOf(s, caseId), r = res(s, c.reservationId)
  Object.assign(c, { status: 'Resolved', outcome: 'Cancelled with refund', resolvedAt: now })
  r.status = 'Cancelled'
  r.payment = { ...r.payment, status: 'Refund pending', updatedAt: now }
  log(s, c, 'Traveler', 'Cancelled with full refund', now)
  send(s, 'Payments', r.guest, `Refund of EUR ${r.price} started`, now)
}

// US3 AC6: agent must pick an outcome; the action itself happens in existing CS tools.
export function agentResolve(s, caseId, outcome, now) {
  if (!outcome) return false
  const c = caseOf(s, caseId), r = res(s, c.reservationId)
  Object.assign(c, { status: 'Resolved', outcome, resolvedAt: now })
  if (outcome === 'Relocated') {
    r.status = 'Relocated'
    send(s, 'Extranet + email', hotel(s, r.hotelId).name, `Case ${c.id} resolved by support: guest relocated. Price difference applies under GDT (BR-2, BR-5).`, now)
  }
  log(s, c, 'Agent', `Resolved with outcome "${outcome}"`, now)
  send(s, 'Email + app push', r.guest, `Your case ${c.id} is resolved: ${outcome}.`, now)
  return true
}

// US4 AC2.4: on-demand status query to Payments (simulated: returns the settled status).
export function refreshPayment(s, resId, now) {
  const r = res(s, resId)
  if (r.payment.status === 'Authorized') r.payment.status = 'Captured'
  r.payment.updatedAt = now
  send(s, 'Payments', 'CS agent', `Status for ${resId}: ${r.payment.status}`, now)
}

export const stale = (p, now) => ['Authorized', 'Refund pending'].includes(p.status) && now - p.updatedAt > 30 * 60_000
export const resolutionMin = (c) => Math.max(1, Math.round((c.resolvedAt - c.createdAt) / 60_000))
