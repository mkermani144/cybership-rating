# Cybership UPS Rating Service

TypeScript carrier-integration module. Current scope: UPS Rating only.

## Stack

- Node 20+
- TypeScript 6.0.2
- Zod 4.3.6
- Vitest 4.1.2
- native `fetch`

## Architecture

- `src/domain`: models, ports, errors
- `src/service`: use-case service
- `src/adapters`: carrier/http/config/repo/clock adapters
- `src/index.ts`: bootstrap/composition

Rules:

- service uses only domain + ports
- adapters implement ports
- bootstrap injects adapters

Current choices:

- carrier config required; only `ups` valid now
- token storage: in-memory repo; swappable via token-repository port
- `serviceLevel` set => UPS `Rate`
- `serviceLevel` unset => UPS `Shop`

Extension:

- new carrier: add carrier adapters + config, implement carrier port, extend bootstrap switch
- new service: add service/use-case + domain port/model, then add carrier adapters for it

## Run

```bash
pnpm install
pnpm check
pnpm test
pnpm build
pnpm demo
```

## Env

See [`.env.example`](/Users/mohammad/Projects/personal/cybership-rating/.env.example).

Required:

- `CARRIER=ups`
- `UPS_CLIENT_ID`
- `UPS_CLIENT_SECRET`

Optional:

- `UPS_ACCOUNT_NUMBER`
- `UPS_BASE_URL`
- `UPS_OAUTH_URL`
- `UPS_RATE_VERSION`
- `UPS_TIMEOUT_MS`
- `UPS_TRANSACTION_SRC`
- `UPS_MERCHANT_ID`

## Tests

Stubbed integration tests cover:

- request payload build
- success normalization
- token acquire/reuse/refresh
- `401` retry
- `400`/`429`/`5xx`
- malformed JSON
- timeout

## Limits / Next

- extensive, detailed review of whole AI generated code
- make it a http service: expose via a http server, dockerize, etc.
- retries / resilience: current retry = once on rate `401`; richer retry policy + possible circuit breaker can be added
- parse-first everywhere: some boundary shapes still use TS types/interfaces instead of parse-first schemas
- multi-carrier same-instance support: current model is switchable, but one carrier per service instance
- proper database usage; current: in-memory token repo only
- real recorded sandbox payload tests can be added once credentials exist

## Process I taken

- read task carefully
- understand shipping carriers and how they work
- check UPS API, understand how it works, check if MCP supported for their API (didn't find any)
- use Codex extensively (gpt-5.4 high, 5-10 shots)
- pass Google Drive task pdf + UPS rating OpenAPI spec (from their GitHub) to Codex + detailed prompt (hexarch, boundaries, etc.)
- review key parts carefully, multiple times
