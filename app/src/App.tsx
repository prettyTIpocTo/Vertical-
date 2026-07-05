import { useEffect, useMemo, useState } from 'react'
import { api, ApiError, type GymApi } from './api'
import { bookingTotal, canRate, filterSlots, formatMoney, isLateCancellation, normalizePhone, validateOtp, validatePhone, validateRating } from './domain'
import type { Booking, ClientSession, TrainingSlot } from './types'
import './styles.css'

const formatNames = { beginner: 'Для новичков', rope: 'С верёвкой' }
const statusNames = { confirmed: 'Подтверждена', cancelled_by_client: 'Отменена вами', late_cancelled: 'Поздняя отмена', cancelled_by_gym: 'Отменена скалодромом', completed: 'Завершена' }
const dateTime = (value: string) => new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value))

export default function App({ service = api }: { service?: GymApi }) {
  const [session, setSession] = useState<ClientSession | null>(() => service.getSession())
  const [tab, setTab] = useState<'schedule' | 'bookings'>('schedule')
  const [slots, setSlots] = useState<TrainingSlot[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [selected, setSelected] = useState<TrainingSlot | null>(null)
  const [format, setFormat] = useState<'all' | TrainingSlot['format']>('all')
  const [date, setDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true); setError('')
    try { const [nextSlots, nextBookings] = await Promise.all([service.listSlots(), service.listBookings()]); setSlots(nextSlots); setBookings(nextBookings) }
    catch { setError('Не удалось загрузить данные. Проверьте соединение.') }
    finally { setLoading(false) }
  }
  useEffect(() => { if (session) void load(); else setLoading(false) }, [service, session])
  const visible = useMemo(() => filterSlots(slots, format, date), [slots, format, date])

  const replaceBooking = (value: Booking) => setBookings((items) => items.map((item) => item.id === value.id ? value : item))
  const cancel = async (booking: Booking) => {
    const late = isLateCancellation(booking.slot.startAt)
    if (!confirm(late ? 'До начала меньше 10 минут. Подтвердить позднюю отмену?' : 'Отменить запись и освободить место?')) return
    try { replaceBooking(await service.cancelBooking(booking.id)); await load() } catch (e) { alert(e instanceof Error ? e.message : 'Не удалось отменить запись') }
  }

  if (!session) return <AuthScreen service={service} onSuccess={setSession} />

  return <main>
    <header className="hero"><div><span className="eyebrow">скалодром</span><h1>Вертикаль</h1></div><button className="avatar" aria-label="Выйти из профиля" title="Выйти" onClick={async () => { await service.logout(); setSession(null) }}>{(session.client.name ?? session.client.phone).slice(0, 2).toUpperCase()}</button></header>
    <nav aria-label="Основная навигация"><button className={tab === 'schedule' ? 'active' : ''} onClick={() => setTab('schedule')}>Тренировки</button><button className={tab === 'bookings' ? 'active' : ''} onClick={() => setTab('bookings')}>Мои записи <b>{bookings.filter((b) => b.status === 'confirmed').length || ''}</b></button></nav>

    {loading && <section className="state" role="status">Загружаем зацепы и расписание…</section>}
    {error && <section className="state error" role="alert">{error}<button onClick={load}>Повторить</button></section>}
    {!loading && !error && tab === 'schedule' && <>
      <section className="intro"><span className="eyebrow">ближайшие 7 дней</span><h2>Выберите свою высоту</h2><p>Маленькая группа, внимательный инструктор и всё снаряжение на месте.</p></section>
      <section className="filters" aria-label="Фильтры"><label>Формат<select value={format} onChange={(e) => setFormat(e.target.value as typeof format)}><option value="all">Все тренировки</option><option value="beginner">Для новичков</option><option value="rope">С верёвкой</option></select></label><label>Дата<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>{date && <button className="clear" onClick={() => setDate('')}>Сбросить дату</button>}</section>
      <section className="cards" aria-live="polite">{visible.map((slot) => <article className="slot" key={slot.id}><div className="slot-top"><span className={`tag ${slot.format}`}>{formatNames[slot.format]}</span><span className={slot.availablePlaces <= 3 ? 'scarce' : ''}>{slot.availablePlaces} мест</span></div><h3>{dateTime(slot.startAt)}</h3><p>{slot.zoneName} · {slot.durationMinutes} мин</p><div className="coach"><span>{slot.instructor.name.slice(0, 1)}</span><div><small>Инструктор</small><strong>{slot.instructor.name}</strong></div></div><footer><strong>от {formatMoney(slot.prices.trainingMinor)}</strong><button onClick={() => setSelected(slot)} disabled={!slot.availablePlaces}>Выбрать</button></footer></article>)}</section>
      {!visible.length && <section className="state"><h3>Пока нет доступных тренировок</h3><p>Попробуйте изменить дату или формат.</p><button onClick={() => { setDate(''); setFormat('all') }}>Сбросить фильтры</button></section>}
    </>}
    {!loading && !error && tab === 'bookings' && <Bookings bookings={bookings} onCancel={cancel} onRate={async (id, score, comment) => replaceBooking(await service.rateBooking(id, score, comment))} />}
    {selected && <BookingDialog slot={selected} onClose={() => setSelected(null)} onBook={async (shoes, harness) => {
      try { const value = await service.createBooking({ slotId: selected.id, rentShoes: shoes, rentHarness: harness }, crypto.randomUUID()); setBookings((items) => [value, ...items]); setSelected(null); await load(); setTab('bookings') }
      catch (e) { throw new Error(e instanceof ApiError ? e.message : 'Не удалось создать запись') }
    }} />}
  </main>
}

function BookingDialog({ slot, onClose, onBook }: { slot: TrainingSlot; onClose: () => void; onBook: (shoes: boolean, harness: boolean) => Promise<void> }) {
  const [shoes, setShoes] = useState(false), [harness, setHarness] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const submit = async () => { setBusy(true); setError(''); try { await onBook(shoes, harness) } catch (e) { setError(e instanceof Error ? e.message : 'Ошибка') } finally { setBusy(false) } }
  return <div className="backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="booking-title"><button className="close" aria-label="Закрыть" onClick={onClose}>×</button><span className="eyebrow">ваша тренировка</span><h2 id="booking-title">{dateTime(slot.startAt)}</h2><p>{formatNames[slot.format]} · {slot.zoneName}<br />{slot.address}<br />Инструктор {slot.instructor.name}</p><fieldset><legend>Что подготовить?</legend><label><input type="checkbox" checked={shoes} disabled={!slot.shoesAvailable} onChange={(e) => setShoes(e.target.checked)} /> Скальники <span>+{formatMoney(slot.prices.shoesMinor)}</span></label><label><input type="checkbox" checked={harness} disabled={!slot.harnessesAvailable} onChange={(e) => setHarness(e.target.checked)} /> Страховочная система <span>+{formatMoney(slot.prices.harnessMinor)}</span></label></fieldset>{error && <p className="inline-error" role="alert">{error}</p>}<div className="total"><span>Итого</span><strong>{formatMoney(bookingTotal(slot, { rentShoes: shoes, rentHarness: harness }))}</strong></div><button className="primary" disabled={busy} onClick={submit}>{busy ? 'Бронируем…' : 'Подтвердить запись'}</button><small className="fineprint">Оплата на месте · отмена без предупреждения до 10 минут</small></section></div>
}

function AuthScreen({ service, onSuccess }: { service: GymApi; onSuccess: (session: ClientSession) => void }) {
  const [phone, setPhone] = useState('+7')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [demoCode, setDemoCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const normalizedPhone = normalizePhone(phone)
  const phoneError = validatePhone(normalizedPhone)
  const codeError = validateOtp(code)

  const requestCode = async () => {
    setBusy(true); setError('')
    if (phoneError) return setError(phoneError)
    try { const result = await service.requestCode(normalizedPhone); setDemoCode(result.demoCode ?? ''); setStep('code') }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось отправить код') }
    finally { setBusy(false) }
  }
  const verify = async () => {
    setBusy(true); setError('')
    if (codeError) return setError(codeError)
    try { onSuccess(await service.verifyCode(normalizedPhone, code)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось войти') }
    finally { setBusy(false) }
  }

  return <main className="auth-page"><section className="auth-card"><span className="eyebrow">скалодром «Вертикаль»</span><h1>{step === 'phone' ? 'Вход по телефону' : 'Введите код'}</h1><p>{step === 'phone' ? 'Записи и снаряжение будут привязаны к вашему профилю.' : `Код отправлен на ${normalizedPhone}`}</p>{step === 'phone' ? <label>Номер телефона<input aria-label="Номер телефона" aria-describedby="phone-hint" inputMode="tel" autoComplete="tel" value={phone} maxLength={12} onChange={(e) => { setPhone(normalizePhone(e.target.value)); setError('') }} placeholder="+79991234567" /><small id="phone-hint" className={phoneError ? 'field-error' : 'field-ok'}>{phoneError ?? 'Номер заполнен верно'}</small></label> : <label>Код из SMS<input aria-label="Код из SMS" aria-describedby="code-hint" inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError('') }} placeholder="1234" /><small id="code-hint" className={codeError ? 'field-error' : 'field-ok'}>{codeError ?? 'Код заполнен верно'}</small></label>}{demoCode && <p className="demo-code">Учебный код: <strong>{demoCode}</strong></p>}{error && <p className="inline-error" role="alert">{error}</p>}<button className="primary" disabled={busy || (step === 'phone' ? Boolean(phoneError) : Boolean(codeError))} onClick={step === 'phone' ? requestCode : verify}>{busy ? 'Подождите…' : step === 'phone' ? 'Получить код' : 'Войти'}</button>{step === 'code' && <button className="clear" onClick={() => { setStep('phone'); setCode(''); setError('') }}>Изменить номер</button>}</section></main>
}

function Bookings({ bookings, onCancel, onRate }: { bookings: Booking[]; onCancel: (b: Booking) => void; onRate: (id: string, score: number, comment: string) => Promise<void> }) {
  return <section className="bookings"><span className="eyebrow">личный кабинет</span><h2>Мои записи</h2>{!bookings.length && <div className="state">У вас пока нет записей.</div>}{bookings.map((booking) => <article className="booking" key={booking.id}><div><span className={`status ${booking.status}`}>{statusNames[booking.status]}</span><h3>{dateTime(booking.slot.startAt)}</h3><p>{formatNames[booking.slot.format]} · {booking.slot.instructor.name}</p>{booking.cancellationReason && <p className="inline-error">Причина: {booking.cancellationReason}</p>}<small>{[booking.rentShoes && 'скальники', booking.rentHarness && 'система'].filter(Boolean).join(', ') || 'своё снаряжение'} · {formatMoney(booking.totalMinor)}</small></div>{booking.status === 'confirmed' && <button className="secondary" onClick={() => onCancel(booking)}>Отменить</button>}{canRate(booking) && <RatingForm booking={booking} onRate={onRate} />}{booking.rating && <strong className="rated">Ваша оценка: {'★'.repeat(booking.rating.score)}</strong>}</article>)}</section>
}

function RatingForm({ booking, onRate }: { booking: Booking; onRate: (id: string, score: number, comment: string) => Promise<void> }) {
  const [score, setScore] = useState(0), [comment, setComment] = useState(''), [error, setError] = useState('')
  const submit = async () => { const validationError = validateRating(score, comment); if (validationError) return setError(validationError); try { await onRate(booking.id, score, comment) } catch (e) { setError(e instanceof Error ? e.message : 'Ошибка отправки') } }
  return <div className="rating"><span>Как прошла тренировка?</span><div aria-label="Оценка">{[1,2,3,4,5].map((value) => <button aria-label={`${value} из 5`} className={value <= score ? 'chosen' : ''} key={value} onClick={() => setScore(value)}>★</button>)}</div><textarea maxLength={500} placeholder="Комментарий (необязательно)" value={comment} onChange={(e) => setComment(e.target.value)} />{error && <small className="inline-error">{error}</small>}<button className="secondary" onClick={submit}>Отправить оценку</button></div>
}
