export type Format = 'beginner' | 'rope'
export type SlotStatus = 'scheduled' | 'cancelled' | 'completed'
export type BookingStatus = 'confirmed' | 'cancelled_by_client' | 'late_cancelled' | 'cancelled_by_gym' | 'completed'

export interface TrainingSlot {
  id: string
  startAt: string
  durationMinutes: number
  format: Format
  zoneName: string
  address: string
  instructor: { id: string; name: string }
  capacity: number
  availablePlaces: number
  shoesAvailable: number
  harnessesAvailable: number
  status: SlotStatus
  cancellationReason?: string
  prices: { trainingMinor: number; shoesMinor: number; harnessMinor: number; currency: 'RUB' }
}

export interface Booking {
  id: string
  slot: TrainingSlot
  rentShoes: boolean
  rentHarness: boolean
  totalMinor: number
  status: BookingStatus
  createdAt: string
  cancellationReason?: string
  rating?: { score: number; comment?: string }
}

export interface CreateBooking { slotId: string; rentShoes: boolean; rentHarness: boolean }

export interface ClientSession {
  accessToken: string
  client: { id: string; phone: string; name?: string }
}

export interface RequestCodeResult {
  ttlSeconds: number
  resendAfterSeconds: number
  demoCode?: string
}
