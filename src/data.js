// Sample data for the demo. Invented hotels and guests around Lviv; no real records.
// DMA (BR-4): hotels carry no commission or paid-visibility field, so ranking cannot use one.

export const START = Date.parse('2026-10-10T12:00:00+03:00') // demo "now" at page load
export const CENTER = { lat: 49.8419, lng: 24.0315 }

// Place a hotel `km` away from the city centre at `deg` bearing (good enough at city scale).
function at(km, deg) {
  const r = (deg * Math.PI) / 180
  return {
    lat: CENTER.lat + (km * Math.cos(r)) / 111.32,
    lng: CENTER.lng + (km * Math.sin(r)) / (111.32 * Math.cos((CENTER.lat * Math.PI) / 180)),
  }
}

const FREE = 'Free cancellation until 2 days before check-in'
const NONREF = 'Non-refundable after booking'

// [id, name, km from centre, bearing, stars, review score, price per night EUR, rooms left, cancellation]
const rows = [
  ['h-center', 'Hotel Lviv Center', 0, 0, 4, 8.4, 120, 0, FREE],
  ['h-ucu', 'UCU INN', 1.2, 40, 4, 8.6, 115, 3, FREE],
  ['h-rynok', 'Rynok Square Suites', 0.6, 300, 4, 8.9, 150, 2, FREE],
  ['h-opera', 'Opera Garden Hotel', 0.9, 330, 5, 9.1, 210, 1, FREE],
  ['h-ploshcha', 'Hotel Ploshcha', 1.8, 200, 4, 8.0, 105, 4, NONREF],
  ['h-citadel', 'Citadel Park Hotel', 2.3, 160, 4, 8.7, 130, 2, FREE],
  ['h-stryi', 'Stryiskyi Park Inn', 3.1, 190, 4, 8.2, 98, 5, FREE],
  ['h-leopolis', 'Leopolis Grand', 0.4, 90, 5, 9.3, 260, 1, FREE],
  ['h-zamok-res', 'Vysokyi Zamok Residence', 1.5, 20, 4, 8.4, 125, 2, FREE],
  ['h-shev', 'Shevchenko Avenue Hotel', 0.7, 170, 4, 7.9, 110, 3, FREE],
  ['h-lychakiv', 'Lychakiv Boutique', 2.7, 100, 4, 8.5, 120, 2, NONREF],
  ['h-pidzamche', 'Pidzamche Loft Hotel', 2.9, 10, 4, 8.1, 95, 3, FREE],
  ['h-sykhiv', 'Sykhiv Business Hotel', 4.8, 150, 4, 8.3, 90, 6, FREE],
  ['h-zamok', 'Hotel Zamok', 5.1, 60, 4, 8.8, 140, 2, FREE],
  ['h-kooperativ', 'Hostel Kooperativ', 0.5, 250, 2, 9.0, 35, 8, FREE],
  ['h-mytna', 'Apartments Mytna', 0.8, 80, 3, 8.7, 85, 2, FREE],
  ['h-railway', 'Grand Railway Hotel', 2.0, 270, 4, 7.6, 100, 4, FREE],
  ['h-bristol', 'Bristol Lviv', 1.1, 120, 4, 8.6, 140, 0, FREE],
  ['h-oldtown', 'Old Town Comfort', 1.3, 230, 3, 8.0, 80, 3, FREE],
  ['h-forest', 'Bryukhovychi Forest Resort', 9.5, 330, 5, 9.2, 230, 2, FREE],
  ['h-airport', 'Airport Hotel Lviv', 6.4, 225, 4, 8.1, 95, 5, FREE],
  ['h-halytska', 'Halytska Hotel', 1.6, 280, 4, 7.5, 92, 3, FREE],
  ['h-kopernika', 'Kopernika Rooms', 0.9, 210, 3, 8.9, 75, 2, FREE],
  ['h-ratusha', 'Ratusha View', 0.3, 350, 4, 8.0, 135, 0, FREE],
  ['h-svobody', 'Svobody Palace', 0.5, 190, 5, 8.8, 240, 0, FREE],
  ['h-zelena', 'Zelena Street Hotel', 3.6, 140, 3, 8.4, 70, 4, FREE],
  ['h-levandivka', 'Levandivka Inn', 5.6, 270, 4, 8.3, 80, 4, FREE],
  ['h-tsytadel', 'Tsytadel Hostel', 2.2, 175, 1, 9.4, 25, 9, FREE],
  ['h-pasternaka', 'Pasternaka Hotel', 3.9, 200, 4, 7.4, 85, 3, FREE],
  ['h-vynnyky', 'Vynnyky Lake Hotel', 7.8, 95, 4, 8.6, 110, 3, FREE],
]

export const hotels = rows.map(([id, name, km, deg, stars, score, price, roomsLeft, cancellation]) => ({
  id, name, ...at(km, deg), stars, score, price, roomsLeft, roomType: 'Double room', cancellation,
}))

const t = (iso) => Date.parse(iso)
const min = 60_000

export function seed() {
  return {
    clockOffset: 0,
    sellOutNext: false,
    nextCase: 104520,
    nextBooking: 5501,
    hotels: structuredClone(hotels),
    reservations: [
      {
        id: '4412 998', hotelId: 'h-center', guest: 'Olena Kovalenko', email: 'olena.k@example.com',
        checkIn: t('2026-10-12T14:00:00+03:00'), checkOut: t('2026-10-15T11:00:00+03:00'),
        nights: 3, guests: 2, rooms: 1, status: 'Confirmed', price: 360,
        payment: { method: 'Visa', last4: '4242', amount: 360, currency: 'EUR', status: 'Captured', updatedAt: START - 5 * min },
      },
      {
        id: '4412 851', hotelId: 'h-center', guest: 'Taras Melnyk', email: 'taras.m@example.com',
        checkIn: t('2026-10-10T16:00:00+03:00'), checkOut: t('2026-10-12T11:00:00+03:00'),
        nights: 2, guests: 1, rooms: 1, status: 'Confirmed', price: 220,
        payment: { method: 'Mastercard', last4: '5454', amount: 220, currency: 'EUR', status: 'Authorized', updatedAt: START - 45 * min },
      },
      {
        id: '4412 802', hotelId: 'h-center', guest: 'Anna Weber', email: 'anna.w@example.com',
        checkIn: t('2026-10-13T14:00:00+03:00'), checkOut: t('2026-10-14T11:00:00+03:00'),
        nights: 1, guests: 2, rooms: 1, status: 'Cancelled', price: 120,
        payment: { method: 'Visa', last4: '1881', amount: 120, currency: 'EUR', status: 'Refunded', updatedAt: START - 600 * min },
      },
      {
        id: '4412 731', hotelId: 'h-railway', guest: 'Marco Rossi', email: 'marco.r@example.com',
        checkIn: t('2026-10-11T14:00:00+03:00'), checkOut: t('2026-10-13T11:00:00+03:00'),
        nights: 2, guests: 2, rooms: 1, status: 'Confirmed', price: 200,
        payment: { method: 'Mastercard', last4: '7210', amount: 200, currency: 'EUR', status: 'Authorized', updatedAt: START - 50 * min },
      },
    ],
    cases: [
      {
        id: 'DC-104519', reservationId: '4412 731', type: 'Property closure', source: 'Partner',
        status: 'Escalated to CS', createdAt: START - 30 * min, deadline: START - 30 * min,
        relocation: 'cannot', proposedHotelId: null, comment: 'Water pipe burst on floors 2-4, building closed.',
        events: [
          { at: START - 30 * min, actor: 'Partner', text: 'Reported Property closure: "I cannot relocate the guest"' },
          { at: START - 30 * min, actor: 'System', text: 'Escalated to CS immediately (partner cannot relocate)' },
          { at: START - 29 * min, actor: 'System', text: 'Traveler notified by email + app push' },
        ],
      },
    ],
    messages: [],
  }
}
