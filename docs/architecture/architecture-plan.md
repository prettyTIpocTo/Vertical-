# Архитектурный план MVP «Вертикаль»

## Контекст и границы

```mermaid
flowchart LR
  Client["Клиент / смартфон"] --> PWA["React mobile-first PWA"]
  PWA -->|"HTTPS JSON REST"| API["Существующий API / black box"]
  API --> DB[("Существующее хранилище")]
  API --> Push["Push provider"]
  Push --> PWA
  Admin["Существующая админка"] --> API
  Coach["Существующий UI инструктора"] --> API
```

В репозитории реализуется только PWA и документируется контракт. Админка, UI инструктора, backend, транзакции и БД показаны как внешние системы.

## Клиентские модули

```mermaid
flowchart TB
  UI["React UI + маршруты"] --> Schedule["Расписание / фильтры"]
  UI --> Booking["Бронирование / отмена"]
  UI --> Rating["Оценка"]
  Schedule --> Domain["Доменные функции"]
  Booking --> Domain
  Rating --> Domain
  Domain --> Port["GymApi interface"]
  Port --> Rest["REST adapter"]
  Port --> Mock["In-memory adapter"]
  UI --> Session["Session storage"]
```

| Слой | Ответственность |
|---|---|
| UI | mobile-first экраны, доступность, загрузка, ошибки и подтверждения |
| Domain | фильтр 7 дней, цена проката, правило поздней отмены, валидация оценки |
| API port | типизированные операции без привязки к transport/mock |
| REST adapter | Bearer token, JSON, коды ошибок, `Idempotency-Key`, DTO mapping |
| Backend | источник истины, атомарность мест/проката, статусы и push-события |

## Стек

- React + TypeScript + Vite — адаптивный клиент;
- Vitest + Testing Library — доменные и компонентные проверки;
- REST/OpenAPI 3.1 — контракт интеграции;
- in-memory adapter — воспроизводимая демонстрация без backend.

## API-операции

| Метод | Маршрут | Результат |
|---|---|---|
| POST | `/auth/otp/request` | challenge для телефона |
| POST | `/auth/otp/verify` | Bearer token и профиль |
| GET | `/slots?from=&to=&format=` | список слотов и остатки |
| GET | `/slots/{id}` | актуальная карточка слота |
| POST | `/bookings` | атомарная бронь; заголовок `Idempotency-Key` |
| GET | `/bookings/mine` | записи текущего клиента |
| POST | `/bookings/{id}/cancel` | новый статус отмены |
| POST | `/bookings/{id}/rating` | однократная оценка |

## Критический сценарий

```mermaid
sequenceDiagram
  actor C as Клиент
  participant W as PWA
  participant A as Existing API
  C->>W: Подтверждает слот и прокат
  W->>A: POST /bookings + Idempotency-Key
  A->>A: Атомарно проверяет место и прокат
  alt Доступно
    A-->>W: 201 Booking
    W-->>C: Подтверждение
  else Конфликт
    A-->>W: 409 SLOT_FULL / EQUIPMENT_UNAVAILABLE
    W->>A: GET /slots/{id}
    W-->>C: Понятная причина и новый остаток
  else Неизвестен результат из-за сети
    W->>A: Повтор с тем же Idempotency-Key
    A-->>W: Тот же результат операции
  end
```

## Решения и риски

- Клиентская проверка улучшает UX, но не заменяет серверные ограничения.
- Время передаётся ISO 8601 с offset; отображается в локальной зоне пользователя.
- Денежные значения — целое число минимальных единиц (`price_minor`, RUB), без float.
- Токен не логируется; production transport только HTTPS. Для учебного mock сессия хранится в памяти.
- Push не является единственным источником статуса: «Мои записи» всегда синхронизируются с API.
- Повтор изменяющего запроса безопасен только с тем же ключом идемпотентности.
- SUP-backend используется как техническая основа, а не как готовая предметная модель; необходимые расширения перечислены в [плане адаптации](backend-extension-plan.md).

Связано: R-001–R-004, R-008–R-018, R-021.
