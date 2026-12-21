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
