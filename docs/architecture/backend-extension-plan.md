# План адаптации технического backend под скалодром

Источник технической основы: ветка `feature/client` репозитория `surfstudio/summer-school-2026`, изучена 05.07.2026.

## Что переиспользуется без изменения подхода

- OTP: `POST /auth/request-code`, `POST /auth/verify-code`;
- Bearer-сессии и middleware авторизации;
- read-only расписание и фильтры `GET /slots`;
- атомарное `POST /bookings` с `Idempotency-Key`;
- получение и отмена броней клиента;
- PostgreSQL-транзакции, ограничения и единый error envelope.

## Изменения предметной модели

| SUP-основа | Контракт «Вертикали» | Причина |
|---|---|---|
| `route.type: novice/experienced` | `format: beginner/rope` | Форматы тренировок скалодрома |
| `meeting_point` | `zone_name` + `address` | Зона внутри скалодрома и адрес площадки |
| `free_rental_boards` | `shoes_available` + `harnesses_available` | Два независимых фонда проката |
| `rental_count` | `rent_shoes` + `rent_harness` | Один клиент выбирает каждый вид отдельно |
| `price`, `rental_price` в рублях | `training_minor`, `shoes_minor`, `harness_minor` | Три тарифа в минимальных единицах |
| `active/cancelled/late_cancel` | пять клиентских статусов | Завершение и отмена скалодромом не теряют историю |

## Новые серверные возможности

1. Добавить независимые остатки и тарифы скальников/страховочных систем в слот.
2. В транзакции бронирования проверять место и оба выбранных ресурса.
3. При своевременной отмене возвращать каждый фактически занятый ресурс.
4. Хранить `cancelled_by_gym` и обязательную причину; запрещать повторную бронь отменённого слота.
5. Добавить таблицу оценок с уникальностью по `booking_id` и проверкой завершённой тренировки.
6. Реализовать `POST /bookings/{id}/rating`.
7. Реализовать хранение web/iOS/Android push-токенов и операции `/auth/push-tokens`.
8. При отмене скалодромом создавать push-событие; клиент всё равно сверяет статус через `/bookings`.

## Рекомендуемые миграции

- `slots`: `shoes_total`, `shoes_available`, `harnesses_total`, `harnesses_available`, два тарифа, причина отмены;
- `bookings`: два boolean-флага проката, расширенный статус;
- `ratings`: `booking_id UNIQUE`, `instructor_id`, `score CHECK 1..5`, `comment`, timestamps;
- `push_tokens`: уникальный `(platform, token)`, владелец и timestamps.

Внутренняя реализация остаётся ответственностью существующего backend. Этот репозиторий фиксирует требуемую клиентом границу через [OpenAPI](openapi.yaml).
