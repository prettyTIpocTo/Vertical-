import type { Booking, CreateBooking, TrainingSlot } from './types'

export const formatMoney = (minor: number) => new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
}).format(minor / 100)

export function bookingTotal(slot: TrainingSlot, choice: Omit<CreateBooking, 'slotId'>): number {
  return slot.prices.trainingMinor
    + (choice.rentShoes ? slot.prices.shoesMinor : 0)
    + (choice.rentHarness ? slot.prices.harnessMinor : 0)
}

export function isLateCancellation(startAt: string, now = new Date()): boolean {
  const minutes = (new Date(startAt).getTime() - now.getTime()) / 60_000
  return minutes >= 0 && minutes < 10
}

export function filterSlots(
  slots: TrainingSlot[],
  format: 'all' | TrainingSlot['format'],
  date: string,
  now = new Date(),
): TrainingSlot[] {
  const horizonEnd = new Date(now)
  horizonEnd.setDate(horizonEnd.getDate() + 7)

  return slots.filter((slot) => {
    const startsAt = new Date(slot.startAt)
    const matchesPeriod = date
      ? localDateKey(slot.startAt) === date
      : startsAt >= now && startsAt <= horizonEnd

    return slot.status === 'scheduled'
      && (format === 'all' || slot.format === format)
      && matchesPeriod
  })
}

export function localDateKey(iso: string): string {
  const date = new Date(iso)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

export const canRate = (booking: Booking) => booking.status === 'completed' && !booking.rating

export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  return `+${digits}`
}

export function validatePhone(value: string): string | null {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 11) return 'Номер телефона должен содержать ровно 11 цифр'
  if (!digits.startsWith('7')) return 'Номер телефона должен начинаться с 7'
  return null
}

export function validateOtp(value: string): string | null {
  if (!/^\d{4,6}$/.test(value)) return 'Код должен содержать от 4 до 6 цифр'
  return null
}

export function validateRating(score: number, comment: string): string | null {
  if (!Number.isInteger(score) || score < 1 || score > 5) return 'Выберите оценку от 1 до 5'
  if (comment.length > 500) return 'Комментарий не должен превышать 500 символов'
  return null
}
