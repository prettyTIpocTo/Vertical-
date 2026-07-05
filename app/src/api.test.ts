import { describe, expect, it } from 'vitest'
import { MemoryGymApi } from './api'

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
