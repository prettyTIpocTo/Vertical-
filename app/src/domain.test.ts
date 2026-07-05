import { describe, expect, it } from 'vitest'
import { bookingTotal, canRate, filterSlots, isLateCancellation, localDateKey, normalizePhone, validateOtp, validatePhone, validateRating } from './domain'
import type { Booking, TrainingSlot } from './types'

const slot: TrainingSlot = { id: 's', startAt: '2026-07-06T21:00:00+03:00', durationMinutes: 90, format: 'beginner', zoneName: 'Боул', address: 'Адрес', instructor: { id: 'i', name: 'Анна' }, capacity: 8, availablePlaces: 2, shoesAvailable: 1, harnessesAvailable: 1, status: 'scheduled', prices: { trainingMinor: 160000, shoesMinor: 30000, harnessMinor: 25000, currency: 'RUB' } }

describe('domain rules', () => {
  it('adds selected rentals to booking total', () => expect(bookingTotal(slot, { rentShoes: true, rentHarness: true })).toBe(215000))
  it('treats cancellation inside ten minutes as late', () => expect(isLateCancellation('2026-07-05T10:09:59Z', new Date('2026-07-05T10:00:00Z'))).toBe(true))
  it('does not treat exactly ten minutes as late', () => expect(isLateCancellation('2026-07-05T10:10:00Z', new Date('2026-07-05T10:00:00Z'))).toBe(false))
  it('uses local calendar date instead of UTC slice', () => expect(localDateKey('2026-07-05T23:30:00-03:00')).toBe(new Date('2026-07-05T23:30:00-03:00').toLocaleDateString('sv-SE')))
  it('filters cancelled slots out', () => expect(filterSlots([{ ...slot, status: 'cancelled' }], 'all', '')).toEqual([]))
  it('shows only the next seven days when no date is selected', () => {
    const now = new Date('2026-07-05T10:00:00+03:00')
    const inside = { ...slot, id: 'inside', startAt: '2026-07-12T09:59:59+03:00' }
    const outside = { ...slot, id: 'outside', startAt: '2026-07-12T10:00:01+03:00' }
    expect(filterSlots([inside, outside], 'all', '', now).map(({ id }) => id)).toEqual(['inside'])
  })
  it('allows an explicitly selected date beyond the default horizon', () => {
    const now = new Date('2026-07-05T10:00:00+03:00')
    const later = { ...slot, id: 'later', startAt: '2026-07-20T19:00:00+03:00' }
    expect(filterSlots([later], 'all', '2026-07-20', now)).toEqual([later])
  })
  it('rates only completed booking without prior rating', () => {
    const booking = { id: 'b', slot, status: 'completed', createdAt: '', rentShoes: false, rentHarness: false, totalMinor: 0 } as Booking
    expect(canRate(booking)).toBe(true)
    expect(canRate({ ...booking, rating: { score: 5 } })).toBe(false)
  })
  it('accepts only an eleven-digit Russian phone', () => {
    expect(normalizePhone('+7 (999) 123-45-67')).toBe('+79991234567')
    expect(validatePhone('+79991234567')).toBeNull()
    expect(validatePhone('+7999123456')).toContain('11 цифр')
    expect(validatePhone('+89991234567')).toContain('начинаться с 7')
  })
  it('validates OTP and rating payloads', () => {
    expect(validateOtp('1234')).toBeNull()
    expect(validateOtp('12ab')).not.toBeNull()
    expect(validateRating(5, 'Хорошо')).toBeNull()
    expect(validateRating(0, '')).not.toBeNull()
    expect(validateRating(5, 'а'.repeat(501))).toContain('500')
  })
})
