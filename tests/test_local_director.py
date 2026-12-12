import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from backend import local_director


@pytest.fixture
def ollama_protocol(monkeypatch):
    calls = []
    model = {"name": "studio-test:local", "details": {"format": "gguf"}}
    responses = {
        "/api/tags": {"models": [model, {**model, "name": "remote:cloud"}]},
        "/api/show": {"model_info": {"general.architecture": "test"}},
        "/api/chat": {
            "done": True,
            "message": {
                "content": json.dumps(
                    {"shots": [{"title": "Một nhịp", "duration": 2, "asset_ids": ["invented"]}]}
                )
            },
        },
    }

    class ProtocolFixture(BaseHTTPRequestHandler):
        def handle_request(self):
            payload = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            calls.append((self.path, json.loads(payload) if payload else None))
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(responses[self.path]).encode())

        do_GET = handle_request
        do_POST = handle_request

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), ProtocolFixture)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    monkeypatch.setattr(local_director, "OLLAMA", f"http://127.0.0.1:{server.server_port}")
    try:
        yield calls, responses
    finally:
        server.shutdown()
        thread.join()
        server.server_close()


def test_local_director_protocol_requires_local_weights_and_previews_validated_shots(
    client, ollama_protocol, project
):
    calls, responses = ollama_protocol
    url = "/api/director/ollama"
    assert client.get(url + "/models").json() == {"models": ["studio-test:local"]}
    req = {"model": "studio-test:local", "text": "Chiếc cổng mở."}
    result = client.post(url + "/draft", json=req)
    assert result.status_code == 200, result.text
    shot = result.json()["shots"][0]
    assert shot["title"] == "Một nhịp" and shot["asset_ids"] == [] and shot["status"] == "draft"
    assert calls[-1][1]["stream"] is False and calls[-1][1]["format"]["properties"]["shots"]
    assert len(client.get("/api/projects/" + project["project"]["id"]).json()["project"]["shots"]) == 60
    responses["/api/chat"]["message"]["content"] = '{"shots":[4]}'
    assert client.post(url + "/draft", json=req).status_code == 422
    responses["/api/show"]["remote_model"] = "remote:cloud"
    assert client.post(url + "/draft", json=req).status_code == 422 and calls[-1][0] == "/api/show"
    assert client.post(url + "/draft", json={**req, "model": "remote:cloud"}).status_code == 422
