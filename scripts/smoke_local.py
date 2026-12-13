"""Run the local API over HTTP with an isolated database."""

import json
import os
import socket
import sys
import threading
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))


def run():
    with (
        TemporaryDirectory(prefix="postula-smoke-") as directory,
        socket.socket() as listener,
    ):
        os.environ["APP_ENV"] = "local"
        os.environ["LOCAL_DB"] = str(Path(directory) / "smoke.sqlite3")
        from app.main import app

        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = threading.Thread(
            target=server.run, kwargs={"sockets": [listener]}, daemon=True
        )
        thread.start()
        try:
            for _ in range(50):
                if server.started:
                    break
                time.sleep(0.1)
            assert server.started, "El servidor local no inició"

            def request(path, method="GET", data=None, token=None):
                headers = {"Content-Type": "application/json"}
                if token:
                    headers["Authorization"] = f"Bearer {token}"
                body = json.dumps(data).encode() if data is not None else None
                url = f"http://127.0.0.1:{port}/api/v1{path}"
                with urlopen(
                    Request(url, data=body, headers=headers, method=method), timeout=3
                ) as response:
                    return json.load(response) if response.status != 204 else None

            assert request("/health")["mode"] == "local"
            assert len(request("/procedures")["items"]) == 1
            session = request(
                "/sessions", "POST", {"procedure_id": "beca-horizonte", "version": "v1"}
            )
            path = "/sessions/" + session["session_id"]
            updated = request(
                path + "/answers",
                "PUT",
                {"revision": 0, "answers": {"academic_status": "ENROLLED"}},
                session["token"],
            )
            assert updated["progress"]["applicable"] == 2
            request(path, "DELETE", token=session["token"])
            print("HTTP local verificado: salud, catálogo, creación, perfil y borrado.")
        finally:
            server.should_exit = True
            thread.join(5)


if __name__ == "__main__":
    run()
