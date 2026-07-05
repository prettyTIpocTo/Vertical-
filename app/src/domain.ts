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

export function filterSlots(slots: TrainingSlot[], format: 'all' | TrainingSlot['format'], date: string): TrainingSlot[] {
  return slots.filter((slot) => slot.status === 'scheduled'
    && (format === 'all' || slot.format === format)
    && (!date || localDateKey(slot.startAt) === date))
}

export function localDateKey(iso: string): string {
  const date = new Date(iso)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

export const canRate = (booking: Booking) => booking.status === 'completed' && !booking.rating
