# Hotel Rate Comparator using Temporal Workflows

A full-stack hotel search demo. React + TypeScript frontend, Express + TypeScript API, Temporal workflows, and two configurable mock hotel suppliers.

## Architecture

```text
React (Vite)
   |
   | POST /api/search-hotels
   v
Express API ---- starts ----> Temporal Workflow
   |                              |
   |                              +---- Supplier A Activity
   |                              |
   |                              +---- Supplier B Activity
   |                                       (parallel)
   |                              |
   |                              v
   |                        Cheapest available hotel
   v
JSON response
```

The API and mock suppliers run in the backend process. The Temporal Worker is a separate process and executes workflow activities.

## Requirements

- Node.js 20+
- npm 9+
- Temporal Server running locally

## Setup

### 1. Install dependencies

From the repository root:

```bash
npm install
```

### 2. Start Temporal

For local development, the easiest option is Temporal CLI:

```bash
temporal server start-dev
```

The default Temporal address is `localhost:7233`. Keep this terminal open.

### 3. Start the backend API

```bash
npm run dev:backend
```

API: `http://localhost:4000`

### 4. Start the Temporal Worker

In a second terminal:

```bash
npm run dev:worker
```

The worker connects to the Temporal server and polls the `hotel-search-queue` task queue.

### 5. Start the frontend

In a third terminal:

```bash
npm run dev:frontend
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

## Run tests

```bash
npm test
```

Tests use Jest and Temporal's time-skipping test environment. The workflow tests mock supplier activities so they do not need real external APIs.

## API

### `POST /api/search-hotels`

Request:

```json
{
  "city": "Singapore",
  "checkIn": "2027-01-10",
  "checkOut": "2027-01-13"
}
```

Response:

```json
{
  "searchId": "workflow-id",
  "status": "completed",
  "bestRate": {
    "hotelId": "SG-101",
    "name": "Harbour View Hotel",
    "price": 420,
    "supplier": "Supplier A"
  },
  "results": []
}
```

The `price` is a total stay price in the mock data's currency (USD). This is demo data, not a live hotel quote.

### `DELETE /api/search-hotels/:searchId`

Cancels a running Temporal workflow. The client can use the `searchId` returned by the search endpoint.

### Mock supplier endpoints

- `GET /supplierA/hotels?city=Singapore&checkIn=2027-01-10&checkOut=2027-01-13`
- `GET /supplierB/hotels?city=Singapore&checkIn=2027-01-10&checkOut=2027-01-13`

Use `?scenario=delay` / `?scenario=timeout` / `?scenario=empty` / `?scenario=error` to exercise mock behavior. You can also set `SUPPLIER_A_SCENARIO` and `SUPPLIER_B_SCENARIO` environment variables.

Supported scenarios: `normal`, `delay`, `timeout`, `empty`, `error`, and `fail-twice`. `fail-twice` is useful for observing Temporal activity retries.

## Reliability behavior

- Both supplier activities are scheduled concurrently by the workflow.
- Each supplier activity has a 5-second `scheduleToCloseTimeout`, so a slow or unavailable supplier cannot block the whole search indefinitely.
- Activities use a retry policy with up to 3 attempts. Quick transient failures can recover; the overall 5-second deadline still bounds an individual supplier call.
- `Promise.allSettled` allows one supplier to fail while the other returns a valid result.
- If both suppliers return no hotels, the workflow returns `NO_HOTELS_FOUND`.
- If both suppliers fail, the workflow returns `SUPPLIERS_UNAVAILABLE`.
- Equal prices are resolved deterministically in favor of Supplier A.
- A workflow cancellation is propagated by Temporal. The API exposes a cancellation endpoint.

> Note on the two advanced requirements: retries and a strict five-second end-to-end supplier deadline compete with one another. This implementation prioritizes the five-second overall deadline per supplier; transient failures can retry inside that deadline. A slow attempt is timed out by Temporal and the other supplier's result can still be used.

## Configuration

Optional backend environment variables:

```env
PORT=4000
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=hotel-search-queue
SUPPLIER_A_SCENARIO=normal
SUPPLIER_B_SCENARIO=normal
```

## Project structure

```text
hotel-rate-comparator/
├── backend/
│   ├── src/
│   │   ├── activities/supplierActivities.ts
│   │   ├── workflows/hotelSearchWorkflow.ts
│   │   ├── worker.ts
│   │   ├── temporalClient.ts
│   │   ├── server.ts
│   │   ├── suppliers/mockSupplier.ts
│   │   └── types.ts
│   ├── test/
│   │   └── hotelSearchWorkflow.test.ts
│   └── package.json
├── frontend/
│   ├── src/App.tsx
│   ├── src/main.tsx
│   ├── src/styles.css
│   └── package.json
└── README.md
```

## Assumptions and limitations

- Supplier APIs are simulated locally; no real hotel inventory or payment data is used.
- Both suppliers return comparable total-stay prices in the same currency.
- The first cheapest hotel is returned. The full supplier results are also included in the response.
- This is a demonstration app. Production use should add authentication, rate limiting, input validation, observability, secrets management, and supplier-specific schemas/currency conversion.
- The frontend uses a Vite React app rather than Next.js; both were permitted by the assignment.
