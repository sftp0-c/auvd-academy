# Академия УВД · Таганский округ

Учебная платформа: лекции, экзамены, база знаний правил, материалы, заявки на курсы, отчёты о лекциях, обзвоны и Атлас AI.

Дизайн — современный светлый интерфейс: тёмный сайдбар, белые карточки, синий акцент.

## Запуск

```bash
npm install
npm run dev        # http://localhost:3000
```

Прод-сборка:

```bash
npm run build
npm start
```

## Стек

- Next.js 15 (App Router) + React 19
- Данные: `data/seed.json` → `data/db.json` (пользователи, сессии, результаты, заявки, закладки, отчёты)
- База знаний: `data/knowledge.json` (21 документ, 844 пункта) — собрана с форума RMRP
- Шпаргалка RMRP: `data/cheatsheet.json` (30 НПА, 1410 записей, снимок от 27.11.2026) — база из «Памятка RMRP by Ися»
- Пароли: scrypt с солью, сессии — httpOnly cookie (`auvd_session`, 14 дней)
- Иконки: lucide-react

## Разделы

- **Главная** — хиро-блок, статистика, быстрые переходы, новости, объявление
- **Лекции** — видеолекции (встроенный YouTube-плеер + текст)
- **Экзамены** — 3 теста (30/40/50 вопросов), порог 90%, 3 попытки, повтор через час, **режим тренировки** (10 случайных вопросов), вопросы и варианты перемешиваются для каждого пользователя
- **База знаний** — полные тексты правил проекта и УВД по ЦАО, разбитые на главы и пункты, с поиском и подсветкой
- **Шпаргалка** — база законодательства RMRP: «Основные» статьи УК/КоАП/Процедур, 30 НПА, поиск по 1410 записям, подборка статей с подсчётом сроков и штрафов, личные заметки
- **Материалы** — документы и памятки (доступ проверяется на сервере)
- **Заявки на курсы** — форма заявки, ответ сотрудника и **назначение времени** (для инструкторов — одобрение/отклонение)
- **Отчёты о лекциях** — курсант оставляет запрос (кто, что пройти, когда), инструктор ведёт отчёт: 1) что провёл, 2) кто провёл, 3) кому провёл, 4) дата, 5) фото/видео
- **Обзвоны** — только для инструкторов и выше: контрольные вопросы, оценочный лист, архив протоколов
- **Атлас AI** — помощник по правилам и терминам: точные пункты, цитаты и ссылки на источник
- **Мой профиль** — прогресс обучения, результаты, закладки
- **Администрирование** — новости, вопросы обзвонов, экзамены, глоссарий, материалы, пользователи, права, настройки, резервные копии, журнал действий, аналитика

## Аккаунты

Вход по **нику** и паролю (без почты). Регистрация: ник, статик (формат 478-975), пароль.

## Первый вход

Первый зарегистрированный аккаунт автоматически получает роль **администратора**.
Остальные регистрируются как курсанты; роль меняется в админ-панели.

## Структура

```
app/
  page.js            — основное SPA-приложение (все разделы)
  login/page.js      — вход и регистрация
  api/auth/route.js  — регистрация, вход, выход
  api/portal/route.js — данные портала и действия (профиль, заявки, обзвоны, закладки, уведомления)
  api/exams/route.js — выдача и проверка экзаменов (в т.ч. тренировка)
  api/exams-admin/route.js — экзамены для админки
  api/atlas/route.js — Атлас AI (база знаний + глоссарий)
  api/kb/route.js    — база знаний (документы, пункты, поиск)
  api/search/route.js — глобальный поиск
  api/admin/route.js — CRUD админки, права, настройки, бэкап, аудит, аналитика
  api/reports/route.js — отчёты о проведении лекций
  api/upload/route.js — загрузка фото и видео (в AUVD_UPLOADS_DIR)
  uploads/[name]/route.js — выдача загруженных файлов с поддержкой Range
  api/cheatsheet/route.js — шпаргалка (разделы, поиск, статьи)
  api/health/route.js — health-check для хостинга
  api/glossary/route.js — глоссарий для админки
  globals.css        — дизайн-система
components/
  KnowledgeBase.js   — раздел «База знаний»
  AtlasChat.js       — чат с Атласом
  GlobalSearch.js    — глобальный поиск
  RequestsTab.js     — заявки на курсы с ответами и временем
  LectureReports.js  — отчёты о лекциях с загрузкой медиа
  AdminCenter.js     — админ-панель с вкладками
  CheatSheet.js      — шпаргалка RMRP (поиск, подборка, заметки)
lib/
  paths.js           — пути данных/загрузок с учётом AUVD_DATA_DIR
  store.js           — JSON-хранилище и миграции
  cheatsheet.js      — поиск и выборка по базе шпаргалки
  kb.js              — поиск по базе знаний (BM25, пункты, главы)
  auth.js            — пароли и сессии
  access.js          — роли и уровни доступа
  permissions.js     — гибкие права по ролям
  audit.js           — журнал действий и уведомления
data/
  seed.json          — контент, экзамены, вопросы обзвонов
  knowledge.json     — база знаний (правила + устав УВД)
  glossary.json      — термины Атласа
  cheatsheet.json    — база шпаргалки (30 НПА, 1410 записей)
public/              — обложки лекций, фото здания, загруженные файлы
Dockerfile           — образ для хостинга (standalone)
docker-compose.yml   — запуск с постоянным томом /app/data-runtime
ecosystem.config.cjs — запуск через PM2 на VPS
.env.example         — переменные окружения
```

## Деплой на хостинг

Приложению нужен **Node.js 20+** и **постоянный диск** для изменяемых данных
(`db.json` с пользователями, контентом, отчётами и папка `uploads` с фото/видео).
Подойдёт любой VPS или хостинг с Docker/Node (Timeweb, Beget, Selectel, Reg.ru, Hetzner и т.п.).

> **Vercel / serverless не подойдёт без внешней БД:** файловая система там только для чтения
> и не сохраняется между запросами. Для Vercel нужно подключать Postgres/S3-хранилище.

### Переменные окружения

| Переменная | Назначение | По умолчанию |
|---|---|---|
| `PORT` | порт HTTP-сервера | `3000` |
| `AUVD_DATA_DIR` | постоянный каталог для `db.json` и `uploads/` | `./data` |
| `AUVD_UPLOADS_DIR` | отдельный каталог для загрузок (необязательно) | `<AUVD_DATA_DIR>/uploads` |

Встроенные справочники (`data/seed.json`, `knowledge.json`, `glossary.json`, `cheatsheet.json`)
остаются внутри образа/проекта и читаются оттуда автоматически. При первом запуске
на пустом `AUVD_DATA_DIR` создаётся новый `db.json`; **первый зарегистрированный аккаунт становится администратором**.
Чтобы перенести текущие данные с локальной машины, скопируйте `data/db.json` в `AUVD_DATA_DIR` до запуска.

### Вариант 1 — Docker Compose (рекомендуется)

```bash
docker compose up -d --build
docker compose logs -f auvd
```

Сайт: `http://SERVER_IP:3000`. Данные лежат в именованном томе `auvd_data` (каталог `/app/data-runtime` внутри контейнера) и переживают перезапуск и пересборку. Проверка: `curl http://127.0.0.1:3000/api/health`.

Бэкап тома:

```bash
docker run --rm -v auvd-academy_auvd_data:/data -v "$PWD/backups:/backup" alpine tar czf /backup/auvd-$(date +%F).tar.gz -C /data .
```

### Вариант 2 — VPS с Node.js (без Docker)

```bash
# 1. Установить Node.js 20+ и зависимости
npm ci
npm run build

# 2. Создать постоянный каталог данных
sudo mkdir -p /var/lib/auvd && sudo chown "$USER" /var/lib/auvd
# (опционально) перенести локальную базу: cp data/db.json /var/lib/auvd/

# 3. Запуск через PM2
npm install -g pm2
AUVD_DATA_DIR=/var/lib/auvd pm2 start ecosystem.config.cjs
pm2 save && pm2 startup
```

Или systemd-юнит (`/etc/systemd/system/auvd.service`):

```ini
[Unit]
Description=Academy AVD
After=network.target

[Service]
WorkingDirectory=/opt/auvd-academy
ExecStart=/usr/bin/node server.js
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=AUVD_DATA_DIR=/var/lib/auvd
Restart=always
User=auvd

[Install]
WantedBy=multi-user.target
```

Для standalone-сборки в `/opt/auvd-academy` скопируйте из проекта:
- `.next/standalone/*` → `/opt/auvd-academy/` (включая `server.js` и `node_modules`);
- `.next/static` → `/opt/auvd-academy/.next/static`;
- `public/` → `/opt/auvd-academy/public/`;
- `data/seed.json`, `data/knowledge.json`, `data/glossary.json`, `data/cheatsheet.json` → `/opt/auvd-academy/data/` (без `db.json`).
Затем `sudo systemctl enable --now auvd`.

### HTTPS и домен (Nginx)

```nginx
server {
    listen 80;
    server_name example.com;

    client_max_body_size 45m;   # видео до 40 МБ

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Затем HTTPS: `sudo certbot --nginx -d example.com` (или Caddy с автоматическим сертификатом).

### Что проверить после деплоя

1. `GET /api/health` возвращает `{"ok":true,...}`.
2. Регистрация/вход работают, первый аккаунт — администратор.
3. Загрузка фото в отчёте сохраняется и открывается по ссылке `/uploads/...` (значит, том подключён верно).
4. Шпаргалка открывается, поиск и подборка работают.
5. В админке → «Резервные копии» можно скачать `db.json`; дополнительно делайте бэкап всего `AUVD_DATA_DIR`.

