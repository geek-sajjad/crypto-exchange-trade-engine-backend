# Core Exchange Backend

A **crypto exchange core backend** that handles order submission, matching, and trade execution. It is built with **NestJS**, **PostgreSQL**, and **Redis Streams** to provide an event-driven order lifecycle with a matching engine and persistent order/trade storage.

## What It Does

- **Accepts orders** (limit and market) via REST, persists them in Postgres, and publishes **order-created** events to Redis Streams.
- **Consumes order events** in the background, runs the **matching engine** for orders marked as `local`, and updates the **order book** held in Redis (sorted sets for price–time priority).
- **Executes trades** when buy and sell orders match; publishes **trade-executed** events and consumes them to **persist trades** and **update order fill state** (filled/partially filled) in Postgres.
- **Order book operations**: add/remove/update orders by trading pair and side, get matching orders, order book snapshot, and market depth (best bid/ask, spread, volumes).

## Tech Stack

- **Runtime / framework**: Node.js, NestJS 11
- **Database**: PostgreSQL (TypeORM) for orders and trades
- **Event bus / order book**: Redis (ioredis) — Streams for events, Sorted Sets + Hashes for order book data

## Architecture (Event-Driven)

1. **Order creation**  
   `OrderService` saves the order in Postgres and publishes an `ORDER_CREATED` event to the `orders` Redis stream.

2. **Event consumption**  
   `EventConsumerService` runs consumer groups on the `orders` and `trades` streams. It routes messages to:
   - **OrderCreatedHandler** → calls `MatchingEngineService.processOrder()`
   - **TradeExecutedHandler** → calls `OrderService.handleTradeExecution()`

3. **Matching engine**  
   - **Limit orders**: try to match against the opposite side; any remainder is added to the order book (via `OrderBookService` → Redis).
   - **Market orders**: match repeatedly against the book until quantity is filled or no liquidity.
   - On match, the engine publishes a `TRADE_EXECUTED` event to the `trades` stream (with price, quantity, fees).

4. **Trade persistence**  
   When a `TRADE_EXECUTED` event is consumed, `OrderService.handleTradeExecution()` runs in a transaction: insert the trade, update buy/sell order `filledQuantity` and `status` (e.g. FILLED, PARTIALLY_FILLED). Idempotency is ensured by checking for an existing trade by ID.

5. **Order book**  
   Stored in Redis: sorted sets per trading pair and side (bids/asks), with hashes for order details. `OrderBookService` and `RedisOrderBookDataService` handle add/remove/update and queries (matching orders, order book depth, market depth).

## Main Modules

| Module | Role |
|--------|------|
| **Order** | REST API for creating orders, persistence in Postgres, publishing order-created events, handling trade execution (persist trade + update order fills). |
| **Matching Engine** | Processes incoming orders (limit/market), matches against the book, executes trades (publishes trade-executed), and manages order book state in Redis (add/remove/update, cancel, get order book / market depth). |
| **Event Consumer** | Registers handlers and consumes Redis streams (orders, trades); dispatches to `OrderCreatedHandler` and `TradeExecutedHandler`. |
| **Trade** | Entity and repository for trades (e.g. buy/sell order IDs, price, quantity, fees). |
| **Redis** | Stream producer/consumer, order book data service (sorted sets + hashes), and shared Redis client setup. See [Redis module documentation](docs/redis-module-architecture-document.md). |
| **Database** | TypeORM + Postgres configuration and connection. |

Reconciliation is present in the codebase but currently excluded from the app module.

## Documentation

- **[Redis module architecture](docs/redis-module-architecture-document.md)** — Describes the Redis module design using SOLID and OOP principles: base event handlers, strategy-style handlers, single responsibility, and extensibility for streams and order book.

## Order Model (Summary)

- **Order**: id, tradingPairId, side (buy/sell), type (limit/market), price (optional), quantity, filledQuantity, status (open, partially_filled, filled, canceled, rejected), timestamps.
- **Trade**: id, tradingPairId, buyOrderId, sellOrderId, price, quantity, buyerFee, sellerFee, executedAt.

## How to Run

- **Install**: `pnpm install` (or npm/yarn as per your setup).
- **Environment**: Use a `.env` with Postgres and Redis connection settings (see `ConfigModule` and config under `src/config`).
- **Start**:
  - `pnpm run start` — standard start
  - `pnpm run start:dev` — watch mode
  - `pnpm run start:prod` — production build run via `node dist/main`
- **DB**: TypeORM runs migrations/sync from config. Optional: `pnpm run db:drop` for dropping the DB (see `src/database/drop-database.ts`).

The app listens on `PORT` or `3000` by default. A test order can be created via `GET /orders/create-test`.

## E2E Tests

E2E tests cover the matching engine (basic and advanced), order lifecycle, and app setup; run with `pnpm run test:e2e` (see `test/` and `jest-e2e.json`).
