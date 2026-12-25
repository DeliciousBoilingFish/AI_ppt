#!/usr/bin/env python3
"""本地 Python 服务：作品读写和 mock 生成。不调用外部模型，不消耗平台额度。"""

import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))

from mock import generate_deck, generate_outline
from store import delete_work, get_work, init_db, list_works, save_work

HOST = os.environ.get("AI_PPT_API_HOST", "0.0.0.0")
PORT = int(os.environ.get("AI_PPT_API_PORT", "8765"))


def json_bytes(payload, status=200):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    return status, body


class ApiHandler(BaseHTTPRequestHandler):
    server_version = "AIPptLocalApi/0.1"

    def log_message(self, format, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), format % args))

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _send(self, status, body, content_type="application/json; charset=utf-8"):
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        if not raw:
            return {}
        try:
            data = json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError as error:
            raise ValueError("请求体不是合法 JSON。") from error
        if data is None:
            return {}
        if not isinstance(data, dict):
            raise ValueError("请求体必须是 JSON 对象。")
        return data

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        self._dispatch("GET")

    def do_POST(self):
        self._dispatch("POST")

    def do_PUT(self):
        self._dispatch("PUT")

    def do_DELETE(self):
        self._dispatch("DELETE")

    def _dispatch(self, method):
        parsed = urlparse(self.path)
        path = unquote(parsed.path).rstrip("/") or "/"
        try:
            status, body = self._route(method, path)
        except ValueError as error:
            status, body = json_bytes({"error": str(error)}, 400)
        except Exception as error:
            status, body = json_bytes({"error": str(error) or "服务出错。"}, 500)
        self._send(status, body)

    def _route(self, method, path):
        if path == "/api/health" and method == "GET":
            return json_bytes({"ok": True, "mode": "local-mock"})

        if path == "/api/works" and method == "GET":
            return json_bytes({"works": list_works()})

        if path == "/api/works" and method == "POST":
            work = save_work(self._read_json())
            return json_bytes({"work": work, "works": list_works()})

        if path.startswith("/api/works/") and method in {"GET", "PUT", "DELETE"}:
            work_id = path[len("/api/works/") :].strip()
            if not work_id or "/" in work_id:
                return json_bytes({"error": "作品编号无效。"}, 400)
            if method == "GET":
                work = get_work(work_id)
                if not work:
                    return json_bytes({"error": "作品不存在。"}, 404)
                return json_bytes({"work": work})
            if method == "PUT":
                payload = self._read_json()
                payload["id"] = work_id
                work = save_work(payload)
                return json_bytes({"work": work, "works": list_works()})
            deleted = delete_work(work_id)
            if not deleted:
                return json_bytes({"error": "作品不存在。", "works": list_works()}, 404)
            return json_bytes({"ok": True, "works": list_works()})

        if path == "/api/outline" and method == "POST":
            return json_bytes(generate_outline(self._read_json()))

        if path == "/api/deck" and method == "POST":
            return json_bytes(generate_deck(self._read_json()))

        return json_bytes({"error": "接口不存在。"}, 404)


def bind_error_message(error):
    return (
        f"无法启动本地接口：{HOST}:{PORT} 已被占用或无法绑定（{error}）。"
        f"默认端口是 8765。如果该端口也被占用，请设置环境变量 AI_PPT_API_PORT 后重试。"
        "不要停止占用该端口的其他进程。"
    )


def main():
    init_db()
    try:
        server = ThreadingHTTPServer((HOST, PORT), ApiHandler)
    except OSError as error:
        print(bind_error_message(error), file=sys.stderr, flush=True)
        sys.exit(1)
    print(f"本地接口已启动：http://127.0.0.1:{PORT}", flush=True)
    print("作品保存在 backend/data/works.db。生成走本地 mock，不消耗平台额度。", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n本地接口已停止。", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
