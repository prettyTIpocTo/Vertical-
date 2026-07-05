import type { Booking, ClientSession, CreateBooking, RequestCodeResult, TrainingSlot } from './types'
import { bookingTotal, isLateCancellation, validateOtp, validatePhone, validateRating } from './domain'

export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message) }
}

export interface GymApi {
  getSession(): ClientSession | null
  requestCode(phone: string): Promise<RequestCodeResult>
  verifyCode(phone: string, code: string): Promise<ClientSession>
  logout(): Promise<void>
  registerPushToken(token: string, platform: 'web' | 'ios' | 'android'): Promise<void>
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
  private session: ClientSession | null = null

  getSession() { return this.session ? structuredClone(this.session) : null }

  async requestCode(phone: string) {
    const validationError = validatePhone(phone)
    if (validationError) throw new ApiError('VALIDATION_ERROR', validationError)
    return { ttlSeconds: 300, resendAfterSeconds: 60, demoCode: '1234' }
  }

  async verifyCode(phone: string, code: string) {
    const validationError = validatePhone(phone) ?? validateOtp(code)
    if (validationError) throw new ApiError('VALIDATION_ERROR', validationError)
    if (code !== '1234') throw new ApiError('INVALID_CODE', 'Неверный или просроченный код')
    this.session = { accessToken: 'demo-token', client: { id: 'demo-client', phone, name: 'Алексей' } }
    return structuredClone(this.session)
  }

  async logout() { this.session = null }
  async registerPushToken() { /* demo adapter has no external push provider */ }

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
    const validationError = validateRating(score, comment)
    if (validationError) throw new ApiError('VALIDATION_ERROR', validationError)
    booking.rating = { score, comment: comment.trim() || undefined }
    return structuredClone(booking)
  }
}

interface SlotDto {
  id: string; start_at: string; duration_minutes: number; format: TrainingSlot['format']; zone_name: string; address: string
  instructor: TrainingSlot['instructor']; capacity: number; available_places: number; shoes_available: number; harnesses_available: number
  status: TrainingSlot['status']; cancellation_reason?: string; prices: { training_minor: number; shoes_minor: number; harness_minor: number; currency: 'RUB' }
}

interface BookingDto {
  id: string; slot: SlotDto; rent_shoes: boolean; rent_harness: boolean; total_minor: number; status: Booking['status']; created_at: string
  cancellation_reason?: string; rating?: Booking['rating']
}

const mapSlot = (dto: SlotDto): TrainingSlot => ({
  id: dto.id, startAt: dto.start_at, durationMinutes: dto.duration_minutes, format: dto.format, zoneName: dto.zone_name,
  address: dto.address, instructor: dto.instructor, capacity: dto.capacity, availablePlaces: dto.available_places,
  shoesAvailable: dto.shoes_available, harnessesAvailable: dto.harnesses_available, status: dto.status,
  cancellationReason: dto.cancellation_reason, prices: { trainingMinor: dto.prices.training_minor, shoesMinor: dto.prices.shoes_minor, harnessMinor: dto.prices.harness_minor, currency: dto.prices.currency },
})

const mapBooking = (dto: BookingDto): Booking => ({
  id: dto.id, slot: mapSlot(dto.slot), rentShoes: dto.rent_shoes, rentHarness: dto.rent_harness, totalMinor: dto.total_minor,
  status: dto.status, createdAt: dto.created_at, cancellationReason: dto.cancellation_reason, rating: dto.rating,
})

export class RestGymApi implements GymApi {
  private session: ClientSession | null
  constructor(private baseUrl = import.meta.env.VITE_API_URL ?? '/api') {
    try { this.session = JSON.parse(sessionStorage.getItem('vertical.session') ?? 'null') }
    catch { this.session = null }
  }

  getSession() { return this.session }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(this.session ? { Authorization: `Bearer ${this.session.accessToken}` } : {}), ...init.headers },
    })
    if (!response.ok) {
      const error = await response.json().catch(() => null) as { code?: string; message?: string } | null
      throw new ApiError(error?.code ?? `HTTP_${response.status}`, error?.message ?? 'Не удалось выполнить запрос')
    }
    if (response.status === 204) return undefined as T
    return response.json() as Promise<T>
  }

  async requestCode(phone: string) {
    const validationError = validatePhone(phone)
    if (validationError) throw new ApiError('VALIDATION_ERROR', validationError)
    const dto = await this.request<{ ttl_seconds: number; resend_after_seconds: number; code?: string }>('/auth/request-code', { method: 'POST', body: JSON.stringify({ phone }) })
    return { ttlSeconds: dto.ttl_seconds, resendAfterSeconds: dto.resend_after_seconds, demoCode: dto.code }
  }

  async verifyCode(phone: string, code: string) {
    const validationError = validatePhone(phone) ?? validateOtp(code)
    if (validationError) throw new ApiError('VALIDATION_ERROR', validationError)
    const dto = await this.request<{ access_token?: string; tokens?: { access_token: string }; client: ClientSession['client'] }>('/auth/verify-code', { method: 'POST', body: JSON.stringify({ phone, code }) })
    this.session = { accessToken: dto.access_token ?? dto.tokens?.access_token ?? '', client: dto.client }
    if (!this.session.accessToken) throw new ApiError('INVALID_RESPONSE', 'Backend не вернул access token')
    sessionStorage.setItem('vertical.session', JSON.stringify(this.session))
    return this.session
  }

  async logout() {
    if (this.session) await this.request<void>('/auth/logout', { method: 'POST' })
    this.session = null
    sessionStorage.removeItem('vertical.session')
  }

  async registerPushToken(token: string, platform: 'web' | 'ios' | 'android') {
    await this.request<void>('/auth/push-tokens', { method: 'POST', body: JSON.stringify({ token, platform }) })
  }

  async listSlots() {
    const dto = await this.request<{ items: SlotDto[] }>('/slots?only_available=true&limit=50&offset=0')
    return dto.items.map(mapSlot)
  }
  async listBookings() { return (await this.request<{ items: BookingDto[] }>('/bookings')).items.map(mapBooking) }
  async createBooking(input: CreateBooking, key: string) {
    return mapBooking(await this.request<BookingDto>('/bookings', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ slot_id: input.slotId, rent_shoes: input.rentShoes, rent_harness: input.rentHarness }) }))
  }
  async cancelBooking(id: string) { return mapBooking(await this.request<BookingDto>(`/bookings/${id}/cancel`, { method: 'POST' })) }
  async rateBooking(id: string, score: number, comment: string) {
    const validationError = validateRating(score, comment)
    if (validationError) throw new ApiError('VALIDATION_ERROR', validationError)
    await this.request(`/bookings/${id}/rating`, { method: 'POST', body: JSON.stringify({ score, comment: comment.trim() || undefined }) })
    return (await this.listBookings()).find((booking) => booking.id === id) ?? Promise.reject(new ApiError('NOT_FOUND', 'Бронь не найдена'))
  }
}

export const api: GymApi = import.meta.env.VITE_USE_MOCKS === 'false' ? new RestGymApi() : new MemoryGymApi()
