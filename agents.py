"""Loopback-only companion. No external Python packages required."""
import json
import http.client
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 18764
ORIGIN = f"http://{HOST}:{PORT}"
PAGE = Path(__file__).with_name("index.html").read_bytes()


def ollama(path, payload=None):
    conn = http.client.HTTPConnection(HOST, 11434, timeout=120)
    try:
        body = json.dumps(payload) if payload else None
        conn.request("POST" if body else "GET", path, body, {"Content-Type":"application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError("Model service unavailable")
        return json.loads(response.read(8_000_000))
    finally:
        conn.close()


class Agents(BaseHTTPRequestHandler):
    def respond(self, data, kind):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path != "/" or self.headers.get("Host") != ORIGIN[7:]:
            return self.send_error(404)
        self.respond(PAGE, "text/html; charset=utf-8")

    def do_POST(self):
        if (self.path != "/api" or self.headers.get("Host") != ORIGIN[7:]
                or self.headers.get("Origin") != ORIGIN
                or self.headers.get("X-Lumo") != "local"):
            return self.send_error(403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 500000:
                return self.send_error(413)
            req = json.loads(self.rfile.read(length))
        except (ValueError, OSError):
            return self.send_error(400)
        if not isinstance(req, dict):
            return self.send_error(400)
        if req:
            model, messages = req.get("model"), req.get("messages")
            if not isinstance(model, str) or not model or not isinstance(messages, list):
                return self.send_error(400)
            for message in messages:
                if (not isinstance(message, dict)
                        or message.get("role") not in ("system", "user", "assistant")
                        or not isinstance(message.get("content"), str)):
                    return self.send_error(400)
                if message["role"] == "user" and len(message["content"]) > 24000:
                    return self.send_error(413)
            # Forward only the text fields this application supports.
            messages = [{"role": m["role"], "content": m["content"]} for m in messages]
        try:
            names = [m["name"] for m in ollama("/api/tags")["models"]
                     if not m.get("remote_host") and not m["name"].endswith("-cloud")]
            if not req:
                result = {"models": names}
            else:
                if model not in names:
                    return self.send_error(400)
                reply = ollama("/api/chat", {"model": model, "messages": messages,
                                            "stream": False, "options": {"num_predict": 1024}})
                result = {"reply": reply["message"]["content"], "tokens": reply.get("prompt_eval_count",0)+reply.get("eval_count",0)}
        except (ValueError, KeyError, OSError, TypeError, http.client.HTTPException):
            return self.send_error(502)
        self.respond(json.dumps(result).encode(), "application/json")


if __name__ == "__main__":
    with ThreadingHTTPServer((HOST, PORT), Agents) as server:
        print("Lumo Agents at", ORIGIN, "  Press Ctrl+C to close.")
        webbrowser.open(ORIGIN)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
