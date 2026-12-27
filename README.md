# Inventory Management System API

Backend API for inventory, point-of-sale billing, stock movements, and customer credit. The project uses Node.js, TypeScript, Express 5, Prisma ORM 7, and PostgreSQL.

## Requirements

- Node.js 20.19+ (or a version supported by Prisma 7)
- npm
- PostgreSQL

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local `.env` file from the example:

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell, use `Copy-Item .env.example .env`.

3. Set `DATABASE_URL` to your PostgreSQL connection string and replace `JWT_SECRET` with a private random value of at least 32 characters. Keep `.env` out of version control.

4. Create the database schema and Prisma Client:

   ```bash
   npx prisma migrate dev --name init
   npx prisma generate
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

The default port is `5000`. Override it with `PORT` in `.env`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API with automatic reload |
| `npm run build` | Compile TypeScript |
| `npm start` | Start the API with `tsx` |
| `npm run seed:admin` | Create the initial Admin from `SEED_ADMIN_*` values in `.env` |
| `npx prisma validate` | Validate all Prisma files in the schema folder |
| `npx prisma generate` | Generate Prisma Client |
| `npx prisma migrate dev --name <name>` | Create and apply a development migration |

## Project structure

```text
src/
  controllers/   HTTP request validation and responses
  middleware/    JWT authentication and role checks
  routes/        Feature routes and central route registration
  services/      Authentication, user, catalog, and health business logic
  types/         Express request type extensions
prisma/
  schema.prisma  Prisma generator and PostgreSQL datasource
  enums.prisma   Role, MovementType, and PaymentMode
  user.prisma
  category.prisma
  product.prisma
  stockMovement.prisma
  customer.prisma
  invoice.prisma
  invoiceItem.prisma
```

Feature request flow is `route → controller → service`. `src/routes/index.ts` mounts feature route modules.

## Authentication and staff API

### Login

`POST /api/auth/login`

Request:

```json
{
  "email": "admin@example.com",
  "password": "your-password"
}
```

Successful response includes an 8-hour JWT:

```json
{
  "token": "<jwt>",
  "tokenType": "Bearer",
  "expiresIn": 28800,
  "user": {
    "id": 1,
    "name": "Admin",
    "email": "admin@example.com",
    "role": "ADMIN"
  }
}
```

### Create a staff account (Admin only)

`POST /api/users`

Send the JWT in `Authorization: Bearer <jwt>`.

```json
{
  "name": "Cashier One",
  "email": "cashier@example.com",
  "password": "a-long-password",
  "role": "CASHIER"
}
```

`role` can be `ADMIN` or `CASHIER`; if omitted, it defaults to `CASHIER`. Passwords are stored as bcrypt hashes.

### List staff (Admin only)

`GET /api/users`

Send the JWT in `Authorization: Bearer <jwt>`. The response omits password hashes.

### Authorization behavior

- Missing, invalid, or expired token: `401 Unauthorized`
- Valid token without the required role: `403 Forbidden`
- Inactive account: login and authenticated requests are rejected
- Admin-only operations use the user's current database role, so role changes take effect for existing tokens

### Create the initial Admin

Set `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD` in `.env`. The seed password must be at least 12 characters. Then run:

```bash
npm run seed:admin
```

The script creates an `ADMIN` account and stores a bcrypt hash. If that email already belongs to an Admin, the script leaves the existing password unchanged. Use the configured email and password with `POST /api/auth/login`; keep the `.env` file private. There is no public endpoint for creating the initial Admin.

## Catalog API

### Categories

- `POST /api/categories` — create a category with JSON `{ "name": "Beverages" }`.
- `GET /api/categories` — list categories with product counts.

### Products

- `GET /api/products` — list products. Optional query parameters: `search` searches name, barcode, and SKU; `categoryId` filters by category.
- `GET /api/products/barcode/:code` — exact barcode lookup; requires an Admin or Cashier Bearer token.
- `POST /api/products` — Admin only. Send `multipart/form-data` with `name`, `barcode`, `purchaseCost`, `sellingPrice`, `categoryId`, and optional `sku`, `minThreshold`, and `image` file. New products start at zero stock; use the stock-in endpoint to add inventory. Images may be JPEG, PNG, or WebP up to 5 MB. Uploaded image URLs are returned as `/uploads/products/<file>`.
- `PUT /api/products/:id` — Admin only. Send a JSON object with one or more product fields to update: `name`, `barcode`, `sku`, `purchaseCost`, `sellingPrice`, `minThreshold`, or `categoryId`.
- `DELETE /api/products/:id` — Admin only. Products with stock or sales history cannot be deleted and return `409 Conflict`.

## Stock API

All stock routes require an Admin Bearer token.

- `POST /api/stock/in` — Increase stock and add an `IN` audit entry in one transaction. Send JSON or `multipart/form-data` with `productId`, positive integer `quantity`, optional `note`, and optional `billImage` file. Bill images may be JPEG, PNG, or WebP up to 5 MB.
- `POST /api/stock/adjust` — Decrease stock and add an `ADJUSTMENT` audit entry in one transaction. Send JSON with `productId`, positive integer `quantity`, and a required `note` (for example, `Damaged` or `Expired`). It returns `409 Conflict` if the requested quantity is greater than current stock.
- `GET /api/stock/movements` — Return the stock audit log, including movement type, quantity, timestamp, bill image URL, user, and product. Optional filters: `productId` and `type` (`IN`, `OUT`, or `ADJUSTMENT`).

## POS and customer credit API

Invoice and customer routes require an Admin or Cashier Bearer token, except credit repayment, which is Admin only.

- `POST /api/invoices` — Create a bill with `paymentMode` (`CASH`, `ONLINE`, or `CREDIT`), optional `customerId`, and `items` containing `productId` and positive integer `quantity`. The API reads prices and costs from the product catalog, calculates the total, snapshots both prices, decrements stock, and writes `OUT` movements in one transaction. Credit invoices require a customer and increase that customer's `creditBalance` by the invoice total.
- `GET /api/invoices` — List invoice history with cashier, customer, items, and product details.
- `GET /api/invoices/:id` — Return one receipt with its item price and cost snapshots.
- `GET /api/customers` — List customers and their current credit balances.
- `POST /api/customers` — Create a customer with JSON `{ "name": "Customer Name", "phone": "+123456789" }`; phone is optional and unique when supplied.
- `POST /api/customers/:id/pay-credit` — Admin only. Send JSON `{ "amount": 5.00 }` to reduce the outstanding balance. Amount must be positive and cannot exceed the balance.

Invoice creation and repayment use transactions and guard against overselling or reducing a customer's balance below zero.

## Dashboard API

Both dashboard routes require an Admin Bearer token.

- `GET /api/dashboard/low-stock` — Return products whose `currentStock` is less than or equal to `minThreshold`, including category details.
- `GET /api/dashboard/daily-summary` — Return today's invoice count and revenue, estimated profit from saved sale-time price/cost snapshots, top five products by quantity sold, and the current total outstanding customer credit. The report's business day uses `Asia/Karachi`; credit is the current outstanding balance across customers.

## Health endpoints

- `GET /` — API status message
- `GET /health` — process health
- `GET /health/db` — database connectivity
