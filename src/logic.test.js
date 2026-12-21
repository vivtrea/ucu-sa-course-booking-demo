// Run with: npm test (node's built-in test runner, no extra dependencies)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seed, START } from './data.js'
import * as L from './logic.js'

const H = L.H
const form = { type: 'Overbooking', from: '2026-10-12', to: '2026-10-15', relocation: 'will', proposedHotelId: 'h-ucu', comment: '' }

test('US1: report creates one case with a 2 h deadline and notifies the traveler', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  const c = L.caseOf(s, id)
  assert.equal(c.status, 'Awaiting relocation')
  assert.equal(c.deadline, START + 2 * H)
  assert.match(s.messages[0].text, /no extra cost/)
  assert.equal(L.report(s, '4412 998', form, START), id, 'second report returns the existing case')
  assert.equal(s.cases.length, 2)
})

test('US1: validation rejects dates outside the stay and an ineligible proposal', () => {
  const s = seed(), r = s.reservations[0]
  assert.deepEqual(L.validateReport(s, r, form), {})
  assert.ok(L.validateReport(s, r, { ...form, to: '2026-10-16' }).dates)
  assert.match(L.validateReport(s, r, { ...form, proposedHotelId: 'h-zamok' }).proposed, /5 km/)
  assert.ok(L.validateReport(s, r, { ...form, comment: 'x'.repeat(1001) }).comment)
})

test('US1/US3: "cannot relocate" or check-in < 2 h escalates at once', () => {
  const s = seed()
  const a = L.report(s, '4412 998', { ...form, relocation: 'cannot' }, START)
  assert.equal(L.caseOf(s, a).status, 'Escalated to CS')
  const b = L.report(s, '4412 851', { ...form, from: '2026-10-10', to: '2026-10-12' }, Date.parse('2026-10-10T14:30:00+03:00'))
  assert.equal(L.caseOf(s, b).status, 'Escalated to CS')
})

test('US2: alternatives respect the 4 criteria, cap at 10, partner proposal first', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  const opts = L.alternatives(s, id)
  assert.equal(opts.length, 10)
  assert.equal(opts[0].hotel.id, 'h-ucu')
  for (const o of opts) {
    assert.ok(o.km <= 5 && o.hotel.stars >= 4 && o.hotel.score >= 7.9 && o.hotel.roomsLeft > 0)
    assert.ok(!('commission' in o.hotel), 'no commercial field reaches ranking (BR-4)')
  }
  assert.ok(opts.some((o) => o.hotel.id === 'h-shev'), 'score exactly original - 0.5 is eligible')
})

test('US2: confirm books atomically, relocates, notifies partner and posts cost', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  assert.ok(L.confirm(s, id, 'h-rynok', START + 3 * 60_000).ok)
  const c = L.caseOf(s, id)
  assert.equal(c.outcome, 'Relocated')
  assert.equal(c.priceDiff, 150 * 3 - 360)
  assert.equal(s.reservations[0].status, 'Relocated')
  assert.ok(s.messages.some((m) => m.channel === 'SAP ERP'))
  assert.equal(L.resolutionMin(c), 3)
})

test('Exception R-01: room sold during confirm -> no Relocated, list refreshes, retry works', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  s.sellOutNext = true
  assert.equal(L.confirm(s, id, 'h-ucu', START).ok, false)
  assert.equal(L.caseOf(s, id).status, 'Awaiting relocation')
  assert.equal(s.reservations[0].status, 'Confirmed')
  assert.ok(!L.alternatives(s, id).some((o) => o.hotel.id === 'h-ucu'))
  assert.ok(L.confirm(s, id, 'h-rynok', START).ok)
})

test('US3: deadline escalation, priority recalculated, queue order', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  L.escalateDue(s, START + 2 * H - 1)
  assert.equal(L.caseOf(s, id).status, 'Awaiting relocation')
  L.escalateDue(s, START + 2 * H)
  assert.equal(L.caseOf(s, id).status, 'Escalated to CS')
  const r731 = s.reservations.find((r) => r.id === '4412 731')
  assert.equal(L.priority(r731, START), 'Normal')
  assert.equal(L.priority(r731, START + 2 * H), 'High')
  assert.deepEqual(L.queue(s, START + 2 * H).map((q) => q.c.id), ['DC-104519', id])
  assert.equal(L.agentResolve(s, id, '', START), false, 'outcome is required')
})

test('US4: stale payment warning after 30 min for Authorized', () => {
  const s = seed()
  const p = s.reservations.find((r) => r.id === '4412 731').payment
  assert.ok(L.stale(p, START))
  L.refreshPayment(s, '4412 731', START)
  assert.ok(!L.stale(p, START))
})

test('US2: confirm works for any eligible hotel, also outside the distance top 10 (score sort)', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  assert.ok(L.alternatives(s, id, 'score').some((o) => o.hotel.id === 'h-sykhiv'))
  assert.ok(L.confirm(s, id, 'h-sykhiv', START).ok)
})

test('Guards: no confirm on a resolved case, no report on a non-Confirmed reservation', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  L.cancelWithRefund(s, id, START)
  assert.equal(L.confirm(s, id, 'h-rynok', START).ok, false)
  assert.equal(L.caseOf(s, id).outcome, 'Cancelled with refund')
  assert.equal(L.report(s, '4412 802', form, START), null)
})

test('US3 AC6: agent "Cancelled with refund" cancels, starts refund, tells partner, clears stale warning', () => {
  const s = seed()
  const r = s.reservations.find((x) => x.id === '4412 731')
  assert.ok(L.agentResolve(s, 'DC-104519', 'Cancelled with refund', START, { note: 'Guest prefers refund' }))
  assert.equal(r.status, 'Cancelled')
  assert.equal(r.payment.status, 'Refund pending')
  assert.ok(!L.stale(r.payment, START))
  assert.ok(s.messages.some((m) => m.channel === 'Payments' && /Refund of EUR 200/.test(m.text)))
  assert.ok(s.messages.some((m) => m.channel === 'Extranet + email' && /cancelled/.test(m.text)))
  const c = L.caseOf(s, 'DC-104519')
  assert.equal(c.note, 'Guest prefers refund')
  assert.ok(c.events.some((e) => e.text === 'Agent note: Guest prefers refund'))
  assert.equal(L.agentResolve(s, 'DC-104519', 'Payment received', START), false, 'US5 outcome not offered')
})

test('US3 AC6.4: agent "Relocated" needs an eligible hotel and a booking; failed booking keeps the case open (M-03)', () => {
  const s = seed()
  const r = s.reservations.find((x) => x.id === '4412 731')
  assert.equal(L.agentResolve(s, 'DC-104519', 'Relocated', START), false, 'hotel required')
  assert.equal(L.agentResolve(s, 'DC-104519', 'Relocated', START, { hotelId: 'h-forest' }), false, 'ineligible hotel')
  s.sellOutNext = true
  const pick = L.alternatives(s, 'DC-104519')[0].hotel.id
  assert.equal(L.agentResolve(s, 'DC-104519', 'Relocated', START, { hotelId: pick }), false)
  assert.equal(L.caseOf(s, 'DC-104519').status, 'Escalated to CS')
  assert.equal(r.status, 'Confirmed')
  const next = L.alternatives(s, 'DC-104519')[0].hotel.id
  assert.ok(L.agentResolve(s, 'DC-104519', 'Relocated', START, { hotelId: next }))
  const c = L.caseOf(s, 'DC-104519')
  assert.match(c.bookingRef, /^BK-/)
  assert.equal(r.status, 'Relocated')
  assert.ok(s.messages.some((m) => m.channel === 'SAP ERP'))
})

test('US2 AC8: a case with no suitable alternative escalates', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  for (const h of s.hotels) h.roomsLeft = 0
  L.escalateDue(s, START)
  assert.equal(L.caseOf(s, id).status, 'Escalated to CS')
})

test('US1 AC2 / US2 AC8: case keeps affected dates; traveler can ask for support', () => {
  const s = seed()
  const id = L.report(s, '4412 998', { ...form, from: '2026-10-13', to: '2026-10-14' }, START)
  const c = L.caseOf(s, id)
  assert.equal(c.affectedFrom, '2026-10-13')
  assert.equal(c.affectedTo, '2026-10-14')
  assert.ok(L.requestSupport(s, id, START))
  assert.equal(c.status, 'Escalated to CS')
  assert.equal(L.requestSupport(s, id, START), false, 'only once, from Awaiting relocation')
  assert.equal(L.priceDiffFor(s.reservations[0], s.hotels.find((h) => h.id === 'h-ucu')), 0, 'cheaper hotel: partner pays nothing, guest pays nothing')
})

test('No relocation once the stay is over', () => {
  const s = seed()
  const id = L.report(s, '4412 998', form, START)
  assert.equal(L.confirm(s, id, 'h-rynok', s.reservations[0].checkOut).ok, false)
})

test('BR-2: price difference counts rooms, never negative', () => {
  const h = { price: 150 }
  assert.equal(L.priceDiffFor({ nights: 3, rooms: 2, price: 720 }, h), 2 * 3 * 150 - 720)
  assert.equal(L.priceDiffFor({ nights: 3, rooms: 1, price: 360 }, { price: 100 }), 0)
})
