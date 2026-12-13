# DonateForTree — лабораторна №7: бекенд

Продовження лабораторної №6: React 19, Vite, React Router, fetch, React Context,
власні хуки, Leaflet/OpenStreetMap. Власний бекенд: Node.js, Express 5,
`express.json()`, bcryptjs та MySQL через пул `mysql2/promise`.

## Запуск

Потрібні Node.js 22.12+, npm і запущений MySQL Server 8.0.
Скопіюйте `.env.example` у `.env.local` і вкажіть свій `MYSQL_USER` та
`MYSQL_PASSWORD`. Пароль із пробілами чи символом `#` візьміть у лапки.
Змінні з термінала мають пріоритет над файлом. Локальний файл із паролем
виключений із Git.

Встановіть залежності та запустіть кожну частину в окремому терміналі з кореня репозиторію.
Express API за замовчуванням слухає `http://127.0.0.1:3001`.

```sh
npm --prefix server ci
npm --prefix server run db:setup
npm --prefix server start
```

Фронтенд за замовчуванням доступний за адресою `http://localhost:5173`.

```sh
npm ci
npm run dev
```

`npm run dev` використовує стандартний порт Vite (зазвичай 5173).
Якщо змінюєте `API_PORT`, вкажіть відповідну адресу у `VITE_API_URL`.

`db:setup` створює `donatefortree` та виконує [server/schema.sql](server/schema.sql).
Для цієї команди потрібні права `CREATE`, `REFERENCES`, `INSERT`, `UPDATE`
і `SELECT` у цільовій схемі. У MySQL Workbench адміністратор може виконати
`CREATE DATABASE IF NOT EXISTS donatefortree;`, вибрати схему через
`USE donatefortree;` і виконати той самий SQL-файл. Для щоденної роботи API
достатньо прав `SELECT` та `INSERT` на робочу схему.

### Якщо база MySQL уже існує

Попередня схема MySQL підходить для запуску. Користувачі з bcrypt-паролями
можуть увійти зі своїми паролями. Для користувача зі старим хешем scrypt
адміністратор має встановити новий пароль і записати його bcrypt-хеш у
`users.password_hash`. Так збережуться ID користувача та його посадки.

За бажанням приберіть службові залишки після резервної копії та заміни
старих хешів. Виконайте ці запити в MySQL Workbench лише для попередньої схеми.
Якщо `MYSQL_DATABASE` має інше значення, підставте його в `USE`.

```sql
USE donatefortree;
ALTER TABLE users DROP COLUMN salt;
DROP TABLE IF EXISTS json_imports;
```

Для нової бази достатньо `npm --prefix server run db:setup`. Локальний JSON із попередньої
версії можна зберегти як резервну копію поза Git.

## API

Відповіді — JSON; помилка має вигляд `{ "message": "..." }`.

| Метод | Маршрут          | Призначення                                      | Авторизація |
| ----- | ---------------- | ------------------------------------------------ | ----------- |
| POST  | `/auth/register` | `{name, email, password}` → `{user, token}`, 201 | Ні          |
| POST  | `/auth/login`    | `{email, password}` → `{user, token}`, 200       | Ні          |
| GET   | `/auth/me`       | `{id, name, email}` поточного користувача        | Bearer      |
| POST  | `/auth/logout`   | Відкликання токена, `{success: true}`            | Bearer      |
| GET   | `/trees`         | Масив усіх посадок для карти                     | Ні          |
| GET   | `/trees/:id`     | Одна посадка або 404                             | Ні          |
| GET   | `/my-trees`      | Масив посадок поточного користувача              | Bearer      |
| POST  | `/trees`         | Створення посадки, 201; повтор запиту — 200      | Bearer      |

Приклад тіла POST `/trees`:

```json
{ "quantity": 5, "species": "Maple", "region": "lviv" }
```

Заголовки: `Content-Type: application/json`, `Authorization: Bearer <token>` та
`Idempotency-Key: <унікальний ключ 8–100 символів>`.
Сервер перевіряє ціле `quantity` від 1 до 100, породу (Oak/Maple/Pine/Other)
і область (zakarpattia/lviv/kyiv/ivano-frankivsk), обчислює суму `quantity × 150 грн`,
визначає власника за токеном, дату та координати. Поля `total` і `userId` клієнта
не впливають на результат. Ключ зберігається з посадкою окремо для кожного власника.
Повтор із тими самими параметрами повертає наявний запис; зміна параметрів — 409.
Ключі не повертаються в HTTP-відповідях. Новий користувач отримує порожню колекцію.
Оплати та фізичної посадки немає.

## Авторизація та дані

`server/index.js` містить Express-маршрути, middleware авторизації та бізнес-правила.
`server/database.js` налаштовує пул з'єднань. Параметри запитів передаються через
`execute` із плейсхолдерами `?`. Схема задає первинні та зовнішні ключі, унікальні
обмеження й індекси. Створення посадки та перевірка ключа виконуються в одній
транзакції, а унікальний індекс захищає від дублікатів.

Email нормалізується і має бути унікальним. Реєстрація зберігає результат
`bcrypt.hash(password, BCRYPT_ROUNDS)`, де `BCRYPT_ROUNDS = 10`. Вхід знаходить
користувача за email і перевіряє пароль через `bcrypt.compare()`. Пароль має
містити від 8 символів і вкладатися в 72 байти UTF-8. Сервер перевіряє межу
в байтах під час реєстрації та входу.

Токени — 32 криптографічно випадкові байти (`randomBytes`), строк дії — 24 години.
Сесії зберігаються в пам'яті; після logout або перезапуску сервера потрібен новий вхід.
Браузер зберігає токен у localStorage. Middleware перевіряє Bearer-токен для приватних
маршрутів; без нього відповідь 401. CORS дозволяє локальні HTTP-адреси localhost/127.0.0.1.
JSON обмежений 16 КіБ. Некоректні запити — 400, конфлікти — 409, невідомі адреси — 404,
помилки збереження — 500, завеликий JSON — 413, сторонній Origin — 403.

При першому запуску API створює навчальний акаунт `demo@example.com` /
`DemoTree2026!`, якщо такого ще немає.

## Тести

```sh
npm run lint
npm run build
npm run format:check
npm run test:unit
npm --prefix server run db:setup -- --test
npm --prefix server test
npm run test:e2e
git diff --check
```

Vitest перевіряє Express через справжні HTTP-запити `fetch`: реєстрацію, вхід,
вихід, помилки, розділення власників, ідемпотентність, перезапуск і збій запису.
Серверні тести Vitest використовують виділену схему `donatefortree_test` та
очищають її тестові таблиці. Для цього їм потрібне також право `DELETE`.
Cypress E2E потребує залежностей обох частин і самостійно запускає Vite на порту 5175
та Express на 3002. Тестові акаунти й посадки Cypress зберігаються в `donatefortree_e2e`. Схеми тестів
задаються фіксованими іменами. Leaflet завантажується з unpkg, а тайли карти
з OpenStreetMap.

Для збереження скриншотів адаптивних сторінок задайте `CAPTURE_LAYOUT_SCREENSHOTS=1`
перед запуском Cypress. Перевірки розмітки виконуються в кожному запуску.

SQL-запити для MySQL Workbench і результати перевірок наведені у
[звіті лабораторної №7](docs/lab7-report.md).

### Компонентні тести та покриття

Лабораторна №8 використовує Cypress Component Testing із React і Vite.
Компоненти монтуються окремо, API-відповіді підставляються в Cypress.
Для компонентних тестів достатньо встановити залежності через `npm ci`.

```sh
npm run test:component       # Усі компонентні тести
npm run test:component:open  # Інтерактивний Cypress
npm run test:coverage        # Компонентні тести зі звітом Istanbul
```

Відкрийте `coverage/index.html` у браузері. У PowerShell це можна зробити
командою `Start-Process .\coverage\index.html`. Звіт показує Statements,
Branches, Functions і Lines для `App`, `AuthProvider`, компонентів із
`src/components/` та сторінок із `src/pages/`. Його також можна переглядати
по окремих файлах. Згенеровані HTML та JSON зберігаються локально в `coverage/`.
