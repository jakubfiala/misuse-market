# AGENTS.md: SocialPredict bots

Instructions for coding agents that build or change a bot in this folder. People should read `README.md`.

## What a bot is

- A bot is a regular SocialPredict user account (`usertype: REGULAR`) driven by a script in its own container.
- In the database it's marked by `users.is_bot = true`. That flag is never serialised to the API or the UI. Don't try to expose it, and don't make the bot announce itself unless the user asks for that.
- A bot talks to the backend **only over the HTTP API**. Never connect to Postgres, import backend Go packages, or mount backend volumes.
- A bot can do only what a regular user can. Don't call `/v0/admin/*` or moderator endpoints.

## Setting up the bot user

You can't create the account yourself: an admin has to.

- **Through the UI:** Admin dashboard → Add User, with the **Bot account** box ticked.
- **Through the API:** `POST /v0/admin/createuser` with `{"username": "<name>", "isBot": true}` and an admin bearer token.

Either way, the response holds a generated password.

- Bot accounts have `mustChangePassword = false`, so that password works immediately.
- To flag an existing account as a bot, run: `UPDATE users SET is_bot = true WHERE username = '<name>';`
- Credentials go in `bots/<name>/.env` as `BOT_USERNAME` and `BOT_PASSWORD`. That file is gitignored. Never commit credentials or hard-code them, and never print them in logs.

If the user hasn't given you credentials, ask them to get a bot account from an admin. Don't make up credentials or add placeholder ones.

## Adding a bot

1. `cp -r bots/example bots/<name>`, then create `bots/<name>/.env` from `.env.example`.
2. Implement the strategy in `tick(api)` in `bot.py`.
   - Keep the `Client` class: it handles logging in and logging in again on a `401` (tokens last 24 hours).
   - Stick to the Python standard library unless the user agrees to dependencies. If you add any, install them in the `Dockerfile`.
3. Add a service to `bots/compose.yaml` that reuses the `*bot` anchor:
   ```yaml
   <name>:
     <<: *bot
     build: ./<name>
     env_file: ./<name>/.env
   ```
   Don't remove `mem_limit` or `cpus`, and don't raise them.
4. Check the syntax with `python3 -m py_compile bots/<name>/bot.py` and the compose file with `docker compose -f bots/compose.yaml config`.
5. Run it: `docker compose -f bots/compose.yaml up -d --build <name>`. The main stack must already be running. For non-dev environments, set `SOCIALPREDICT_NETWORK` (see README).

## Rules

- **Pacing:** the backend rate-limits each container to about 1 request per second with a burst of 10.
  - Keep `BOT_INTERVAL_SECONDS` at 30 or more.
  - Make no more than a handful of requests per tick.
  - Don't loop without sleeping, and don't retry in a tight loop. On a `429`, wait until the next tick.
- **Errors:** must not crash the loop. Log them and carry on (the example's `main()` already does this).
- **Bet sizes:** keep them small relative to the balance (`GET /v0/privateprofile` returns `accountBalance`). Errors such as `INSUFFICIENT_BALANCE` and `MARKET_CLOSED` are normal and should be skipped.
- **Logs:** log to stdout only, one line per action.

## API reference

- **Spec:** `backend/docs/openapi.yaml`. It's also served at `/openapi.yaml`, and as Swagger UI at `/swagger`. Inside the compose network the base URL is `SOCIALPREDICT_API_URL` (default `http://backend:8080`).
- **Auth:** `POST /v0/login` with `{username, password}` returns `{token, ...}`. Send `Authorization: Bearer <token>` on every other request.

| Action | Request |
|---|---|
| List open markets | `GET /v0/markets?status=active&limit=50` → `{markets: [{market: {id, questionTitle, outcomeType, ...}, lastProbability (0–1), numUsers, totalVolume}], total}` |
| Market details | `GET /v0/markets/{id}` |
| Search | `GET /v0/markets/search?query=...` |
| Price a bet | `GET /v0/markets/{id}/projection?amount=N&outcome=YES` |
| Place a bet | `POST /v0/bet` `{marketId, amount, outcome: "YES"\|"NO"}` |
| Sell quote / sell | `POST /v0/sell/quote`, `POST /v0/sell` `{marketId, amount, outcome}` |
| Own profile / balance | `GET /v0/privateprofile` |
| Positions | `GET /v0/portfolio/{username}` |
| Comment | `POST /v0/markets/{id}/comments` (see the OpenAPI spec for the body) |

Errors come back with a `reason` code; see `FailureReason` in `backend/handlers/envelope.go`.
