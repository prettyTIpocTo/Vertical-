# «Вертикаль» — MVP клиентского приложения

Учебный проект мобильного web-приложения для записи клиентов на тренировки скалодрома.

## Структура

- `docs/requirements` — требования, user stories и сценарии;
- `docs/architecture` — архитектура и схема данных/API;
- `docs/tasks` — отчёты по четырём задачам;
- `docs/prompts` — отправленные ИИ промпты;
- `docs/bugs` — отдельные отчёты о найденных дефектах;
- `app` — клиентское приложение.

## Запуск

```powershell
cd app
npm.cmd install
npm.cmd run dev
```

Проверка: `npm.cmd test` и `npm.cmd run build`.

По умолчанию используется автономный in-memory API. Для подключения расширенного backend:

```powershell
$env:VITE_USE_MOCKS='false'
$env:VITE_API_URL='http://localhost:8080'
npm.cmd run dev
```

Учебный OTP в mock-режиме: `1234`.
