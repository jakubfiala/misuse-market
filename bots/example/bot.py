"""Example SocialPredict bot: a gentle contrarian.

Every tick it looks at open markets and bets a small amount against any market
whose probability is extreme. Copy this folder and replace `tick()` with your logic.
Only the Python standard library is used, so there is nothing to install.
"""

import json
import os
import random
import time
import urllib.error
import urllib.request

API_URL = os.environ.get("SOCIALPREDICT_API_URL", "http://backend:8080").rstrip("/")
USERNAME = os.environ["BOT_USERNAME"]
PASSWORD = os.environ["BOT_PASSWORD"]
INTERVAL = max(30, int(os.environ.get("BOT_INTERVAL_SECONDS", "300")))


class Client:
    """Minimal API client: logs in, re-logs in when the 24h token expires."""

    def __init__(self):
        self.token = None

    def login(self):
        data = self._send("POST", "/v0/login", {"username": USERNAME, "password": PASSWORD}, auth=False)
        self.token = data["token"]

    def get(self, path):
        return self.request("GET", path)

    def post(self, path, body):
        return self.request("POST", path, body)

    def request(self, method, path, body=None):
        if self.token is None:
            self.login()
        try:
            return self._send(method, path, body)
        except urllib.error.HTTPError as err:
            if err.code != 401:
                raise
            self.login()
            return self._send(method, path, body)

    def _send(self, method, path, body=None, auth=True):
        req = urllib.request.Request(API_URL + path, method=method)
        req.add_header("Content-Type", "application/json")
        if auth:
            req.add_header("Authorization", f"Bearer {self.token}")
        payload = json.dumps(body).encode() if body is not None else None
        with urllib.request.urlopen(req, payload, timeout=30) as resp:
            raw = resp.read()
            return json.loads(raw) if raw else None


def tick(api):
    """One round of bot behaviour. Replace this with your own strategy."""
    markets = api.get("/v0/markets?status=active&limit=50")["markets"]
    candidates = [m for m in markets if m["market"]["outcomeType"] == "BINARY"]
    if not candidates:
        print("no open binary markets")
        return

    m = random.choice(candidates)
    p = m["lastProbability"]
    if 0.2 <= p <= 0.8:
        print(f"market {m['market']['id']} at {p:.2f}, not extreme, skipping")
        return

    outcome = "NO" if p > 0.8 else "YES"
    bet = {"marketId": m["market"]["id"], "amount": 1, "outcome": outcome}
    api.post("/v0/bet", bet)
    print(f"bet 1 on {outcome} in market {bet['marketId']} ({p:.2f})")


def main():
    api = Client()
    while True:
        try:
            tick(api)
        except urllib.error.HTTPError as err:
            print(f"HTTP {err.code}: {err.read().decode(errors='replace')[:300]}")
        except Exception as err:  # keep the bot alive; restart policy covers hard crashes
            print(f"error: {err!r}")
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
