import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryGymApi, RestGymApi } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

describe('authentication contract', () => {
  it('opens a demo session only with a valid OTP', async () => {
    const api = new MemoryGymApi()
    const result = await api.requestCode('+79991234567')
    expect(result.demoCode).toBe('1234')
    await expect(api.verifyCode('+79991234567', '0000')).rejects.toMatchObject({ code: 'INVALID_CODE' })
    expect((await api.verifyCode('+79991234567', '1234')).client.phone).toBe('+79991234567')
  })

  it('maps snake_case slot DTO from the extended backend', async () => {
    const response = { items: [{ id: 'slot', start_at: '2026-07-06T19:00:00+03:00', duration_minutes: 90, format: 'beginner', zone_name: 'Боул', address: 'Промышленная, 12', instructor: { id: 'coach', name: 'Анна' }, capacity: 8, available_places: 3, shoes_available: 4, harnesses_available: 5, status: 'scheduled', prices: { training_minor: 160000, shoes_minor: 30000, harness_minor: 25000, currency: 'RUB' } }] }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(response), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    const slots = await new RestGymApi('/v1').listSlots()
    expect(slots[0]).toMatchObject({ startAt: response.items[0].start_at, shoesAvailable: 4, harnessesAvailable: 5 })
  })
})

describe('MemoryGymApi booking contract', () => {
  it('returns the same booking for a repeated idempotency key', async () => {
    const api = new MemoryGymApi()
    const request = { slotId: 'slot-1', rentShoes: true, rentHarness: false }
    const first = await api.createBooking(request, 'same-key')
    const repeated = await api.createBooking(request, 'same-key')
    expect(repeated.id).toBe(first.id)
    expect((await api.listBookings()).filter((item) => item.id === first.id)).toHaveLength(1)
  })

  it('restores the place and rental inventory after timely cancellation', async () => {
    const api = new MemoryGymApi()
    const before = (await api.listSlots()).find((slot) => slot.id === 'slot-1')!
    const booking = await api.createBooking({ slotId: 'slot-1', rentShoes: true, rentHarness: true }, 'cancel-key')
    await api.cancelBooking(booking.id)
    const after = (await api.listSlots()).find((slot) => slot.id === 'slot-1')!
    expect(after.availablePlaces).toBe(before.availablePlaces)
    expect(after.shoesAvailable).toBe(before.shoesAvailable)
    expect(after.harnessesAvailable).toBe(before.harnessesAvailable)
  })

  it('rejects a second active booking for one client and slot', async () => {
    const api = new MemoryGymApi()
    await api.createBooking({ slotId: 'slot-1', rentShoes: false, rentHarness: false }, 'one')
    await expect(api.createBooking({ slotId: 'slot-1', rentShoes: false, rentHarness: false }, 'two')).rejects.toMatchObject({ code: 'ALREADY_BOOKED' })
  })
})
