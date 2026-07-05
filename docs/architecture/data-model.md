# Каноническая схема данных API

Это не внутренняя схема существующей БД, а клиентский контракт (R-015).

```mermaid
erDiagram
  CLIENT ||--o{ BOOKING : creates
  INSTRUCTOR ||--o{ TRAINING_SLOT : leads
  TRAINING_FORMAT ||--o{ TRAINING_SLOT : classifies
  TRAINING_SLOT ||--o{ BOOKING : receives
  BOOKING ||--o| RATING : has
  CLIENT ||--o{ NOTIFICATION : receives
  TRAINING_SLOT ||--o{ NOTIFICATION : causes

  CLIENT {
    uuid id PK
    string phone UK
    string name
  }
  INSTRUCTOR {
    uuid id PK
    string name
    string avatar_url
  }
  TRAINING_FORMAT {
    string id PK
    string name
    enum level
    int capacity_limit
    int duration_minutes
  }
  TRAINING_SLOT {
    uuid id PK
    string format_id FK
    uuid instructor_id FK
    datetime start_at
    string zone_name
    string address
    int capacity
    int available_places
    int shoes_available
    int harnesses_available
    int price_minor
    int shoes_price_minor
    int harness_price_minor
    enum status
    string cancellation_reason
  }
  BOOKING {
    uuid id PK
    uuid client_id FK
    uuid slot_id FK
    boolean rent_shoes
    boolean rent_harness
    int total_minor
    enum status
    datetime created_at
    datetime cancelled_at
  }
  RATING {
    uuid id PK
    uuid booking_id FK,UK
    int score
    string comment
    datetime created_at
  }
  NOTIFICATION {
    uuid id PK
    uuid client_id FK
    uuid slot_id FK
    enum type
    string title
    string body
    datetime created_at
    datetime read_at
  }
```

## Инварианты контракта

- `capacity` — 1…8 для `beginner`, 1…16 для остальных; `available_places` — 0…`capacity`.
- Активная бронь клиента на слот уникальна.
- Наличие места и выбранного проката проверяется backend в одной атомарной операции.
- `price_minor` и тарифы неотрицательны; `total_minor` фиксируется в брони.
- Статусы слота: `scheduled`, `cancelled`, `completed`.
- Статусы брони: `confirmed`, `cancelled_by_client`, `late_cancelled`, `cancelled_by_gym`, `completed`.
- При `cancelled_by_gym` обязательна причина; запись не удаляется.
- `score` — целое 1…5; одна оценка на завершённую бронь.
- Даты — RFC 3339/ISO 8601 с offset; телефон — E.164.

## Ошибки API

Единый envelope: `{ "code": "SLOT_FULL", "message": "...", "details": {} }`.

Ключевые коды: `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `SLOT_FULL`, `EQUIPMENT_UNAVAILABLE`, `ALREADY_BOOKED`, `ALREADY_RATED` (409), `VALIDATION_ERROR` (422).
