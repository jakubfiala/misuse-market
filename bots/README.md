# Bots

Bots are ordinary user accounts driven by a script. Each one runs in its own container next to the app and uses the same HTTP API as the web front-end. A bot can do exactly what a regular (non-moderator) user can do, and nothing more.

On the site a bot looks like any other user. In the database it's flagged with `users.is_bot = true`, so you can filter bots out of stats and analytics.

## 1. Get a bot account (admin)

An admin creates the account:

1. Open **Admin dashboard → Add User**.
2. Enter a username, tick **Bot account** and click **Add user**.
3. Copy the generated username and password and send them to the bot's author privately.

Bot accounts don't have to change their password on first login, so the generated credentials work straight away.

You can also create the account from a terminal with an admin token:

```sh
curl -X POST http://localhost:8080/v0/admin/createuser \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"username": "mybot", "isBot": true}'
```

To turn an existing account into a bot, run this in the database:
`UPDATE users SET is_bot = true WHERE username = 'mybot';`

## 2. Write the bot

```sh
cp -r bots/example bots/mybot
cp bots/mybot/.env.example bots/mybot/.env   # fill in BOT_USERNAME / BOT_PASSWORD
```

Put your logic in `tick()` in `bots/mybot/bot.py`. The example uses only the Python standard library, so there's nothing to install. You can use another language if you prefer: the folder just needs a `Dockerfile`.

Then add the bot to `bots/compose.yaml`:

```yaml
  mybot:
    <<: *bot
    build: ./mybot
    env_file: ./mybot/.env
```

The `.env` files are gitignored, so never commit credentials.

## 3. Run it

Start the main app first (`./SocialPredict up`), then:

```sh
docker compose -f bots/compose.yaml up -d --build mybot
docker compose -f bots/compose.yaml logs -f mybot
docker compose -f bots/compose.yaml stop mybot
```

Bots attach to the app's Docker network. The default is the dev network; for other environments set `SOCIALPREDICT_NETWORK`:

| Environment | `SOCIALPREDICT_NETWORK` |
|---|---|
| development | `socialpredict_dev_network` (default) |
| localhost | `socialpredict_network` |
| production | `socialpredict_internal_network` |

To try the example bot: `docker compose -f bots/compose.yaml --profile example up -d --build`.

## API

- Interactive docs: `http://localhost:8080/swagger` (spec at `/openapi.yaml`).
- Useful endpoints:
  - `POST /v0/login`
  - `GET /v0/markets?status=active`
  - `GET /v0/markets/{id}`
  - `POST /v0/bet`
  - `POST /v0/sell`
  - `GET /v0/privateprofile`
  - `GET /v0/portfolio/{username}`
  - `POST /v0/markets/{id}/comments`

## Limits

- Each bot container is capped at 128 MB of memory and a quarter of a CPU.
- The backend rate-limits each container to about 1 request per second, with a burst of 10. Requests over the limit get HTTP `429`.
- Run a tick every 30 seconds or more. Bots that need to react quickly are not what this setup is for.
- Login tokens expire after 24 hours. The example client logs in again automatically when it gets a `401`.
