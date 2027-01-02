"""Pull work from Flowt over HTTPS. No listening socket is needed."""

import base64
import json
import os
import time
from pathlib import Path
from urllib.request import HTTPRedirectHandler, Request, build_opener

from serve import analyse, load_models


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def run():
    endpoint = os.environ["FLOWT_RELAY_URL"].rstrip("/")
    if not endpoint.startswith("https://"):
        raise ValueError("The relay requires HTTPS")
    token = Path(os.environ["FLOWT_RELAY_TOKEN_FILE"]).read_text().strip()
    if len(token) < 32:
        raise ValueError("The relay token is missing")
    opener = build_opener(NoRedirect())
    models = load_models()

    def call(path, payload):
        req = Request(
            endpoint + "/" + path,
            data=json.dumps(payload).encode(),
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
        )
        with opener.open(req, timeout=15) as response:
            return json.load(response)

    while True:
        try:
            job = call("claim", {})
            if job is None:
                time.sleep(4)
                continue
            try:
                result = analyse(base64.b64decode(job["audio"], validate=True), *models)
            except Exception:
                result = {"error": "analysis failed"}
            for attempt in range(3):
                try:
                    call("result", {"id": job["id"], "result": result})
                    break
                except OSError:
                    time.sleep(2 ** attempt)
        except (OSError, ValueError):
            time.sleep(4)


if __name__ == "__main__":
    run()
