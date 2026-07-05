import type { Booking, CreateBooking, TrainingSlot } from './types'
import { bookingTotal, isLateCancellation } from './domain'

export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message) }
}

export interface GymApi {
  listSlots(): Promise<TrainingSlot[]>
  listBookings(): Promise<Booking[]>
  createBooking(input: CreateBooking, idempotencyKey: string): Promise<Booking>
  cancelBooking(id: string): Promise<Booking>
  rateBooking(id: string, score: number, comment: string): Promise<Booking>
}

const inDays = (days: number, hour: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

const slotsSeed: TrainingSlot[] = [
  { id: 'slot-1', startAt: inDays(1, 19), durationMinutes: 90, format: 'beginner', zoneName: 'Боул', address: 'Промышленная, 12', instructor: { id: 'i-1', name: 'Анна Волкова' }, capacity: 8, availablePlaces: 3, shoesAvailable: 6, harnessesAvailable: 6, status: 'scheduled', prices: { trainingMinor: 160000, shoesMinor: 30000, harnessMinor: 25000, currency: 'RUB' } },
  { id: 'slot-2', startAt: inDays(2, 20), durationMinutes: 90, format: 'rope', zoneName: 'Высота', address: 'Промышленная, 12', instructor: { id: 'i-2', name: 'Максим Орлов' }, capacity: 16, availablePlaces: 9, shoesAvailable: 8, harnessesAvailable: 5, status: 'scheduled', prices: { trainingMinor: 190000, shoesMinor: 30000, harnessMinor: 25000, currency: 'RUB' } },
  { id: 'slot-3', startAt: inDays(5, 11), durationMinutes: 90, format: 'beginner', zoneName: 'Старт', address: 'Промышленная, 12', instructor: { id: 'i-3', name: 'Лера Соколова' }, capacity: 8, availablePlaces: 1, shoesAvailable: 2, harnessesAvailable: 2, status: 'scheduled', prices: { trainingMinor: 160000, shoesMinor: 30000, harnessMinor: 25000, currency: 'RUB' } },
]

const completedSlot: TrainingSlot = { ...slotsSeed[0], id: 'slot-past', startAt: inDays(-2, 18), availablePlaces: 0, status: 'completed' }

export class MemoryGymApi implements GymApi {
  private slots = structuredClone(slotsSeed)
  private bookings: Booking[] = [{ id: 'booking-past', slot: completedSlot, rentShoes: false, rentHarness: false, totalMinor: completedSlot.prices.trainingMinor, status: 'completed', createdAt: inDays(-5, 12) }]
  private requests = new Map<string, Booking>()

  async listSlots() { return structuredClone(this.slots) }
  async listBookings() { return structuredClone(this.bookings) }

  async createBooking(input: CreateBooking, key: string) {
    const existingRequest = this.requests.get(key)
    if (existingRequest) return structuredClone(existingRequest)
    const slot = this.slots.find(({ id }) => id === input.slotId)
    if (!slot || slot.status !== 'scheduled') throw new ApiError('NOT_FOUND', 'Тренировка недоступна')
    if (slot.availablePlaces < 1) throw new ApiError('SLOT_FULL', 'Свободные места закончились')
    if (input.rentShoes && slot.shoesAvailable < 1) throw new ApiError('EQUIPMENT_UNAVAILABLE', 'Скальники закончились')
    if (input.rentHarness && slot.harnessesAvailable < 1) throw new ApiError('EQUIPMENT_UNAVAILABLE', 'Страховочные системы закончились')
    if (this.bookings.some((b) => b.slot.id === slot.id && b.status === 'confirmed')) throw new ApiError('ALREADY_BOOKED', 'Вы уже записаны')
    slot.availablePlaces -= 1
    if (input.rentShoes) slot.shoesAvailable -= 1
    if (input.rentHarness) slot.harnessesAvailable -= 1
    const booking: Booking = { id: crypto.randomUUID(), slot: structuredClone(slot), rentShoes: input.rentShoes, rentHarness: input.rentHarness, totalMinor: bookingTotal(slot, input), status: 'confirmed', createdAt: new Date().toISOString() }
    this.bookings.unshift(booking)
    this.requests.set(key, booking)
    return structuredClone(booking)
  }

  async cancelBooking(id: string) {
    const booking = this.bookings.find((item) => item.id === id)
    if (!booking || booking.status !== 'confirmed') throw new ApiError('INVALID_STATUS', 'Эту запись уже нельзя отменить')
    booking.status = isLateCancellation(booking.slot.startAt) ? 'late_cancelled' : 'cancelled_by_client'
    if (booking.status === 'cancelled_by_client') {
      const slot = this.slots.find((item) => item.id === booking.slot.id)
      if (slot) {
        slot.availablePlaces += 1
        if (booking.rentShoes) slot.shoesAvailable += 1
        if (booking.rentHarness) slot.harnessesAvailable += 1
      }
    }
    return structuredClone(booking)
  }

  async rateBooking(id: string, score: number, comment: string) {
    const booking = this.bookings.find((item) => item.id === id)
    if (!booking || booking.status !== 'completed') throw new ApiError('INVALID_STATUS', 'Оценка пока недоступна')
    if (booking.rating) throw new ApiError('ALREADY_RATED', 'Оценка уже отправлена')
    if (!Number.isInteger(score) || score < 1 || score > 5) throw new ApiError('VALIDATION_ERROR', 'Выберите оценку от 1 до 5')
    booking.rating = { score, comment: comment.trim() || undefined }
    return structuredClone(booking)
  }
}

export const api = new MemoryGymApi()
