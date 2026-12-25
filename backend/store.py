"""作品读写。数据保存在本地 SQLite，进程重启后仍在。"""

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent / "data"
DB_PATH = DATA_DIR / "works.db"

_lock = threading.Lock()


def _now():
    return datetime.now(timezone.utc).isoformat()


def _connect():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with _lock:
        conn = _connect()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS works (
                    id TEXT PRIMARY KEY,
                    data TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def _row_to_work(row):
    work = json.loads(row["data"])
    if not isinstance(work, dict):
        return None
    work["id"] = work.get("id") or row["id"]
    work["updatedAt"] = work.get("updatedAt") or row["updated_at"]
    return work


def list_works():
    with _lock:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT id, data, updated_at FROM works ORDER BY updated_at DESC"
            ).fetchall()
        finally:
            conn.close()
    works = []
    for row in rows:
        work = _row_to_work(row)
        if work and work.get("id"):
            works.append(work)
    return works


def get_work(work_id):
    with _lock:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT id, data, updated_at FROM works WHERE id = ?",
                (work_id,),
            ).fetchone()
        finally:
            conn.close()
    if not row:
        return None
    return _row_to_work(row)


def save_work(payload):
    if not isinstance(payload, dict):
        raise ValueError("作品数据必须是对象。")
    work_id = str(payload.get("id") or "").strip()
    if not work_id:
        raise ValueError("缺少作品编号。")

    existing = get_work(work_id)
    now = _now()
    work = {
        **payload,
        "id": work_id,
        "createdAt": (existing or {}).get("createdAt") or payload.get("createdAt") or now,
        "updatedAt": now,
    }
    encoded = json.dumps(work, ensure_ascii=False)

    with _lock:
        conn = _connect()
        try:
            conn.execute(
                """
                INSERT INTO works (id, data, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    data = excluded.data,
                    updated_at = excluded.updated_at
                """,
                (work_id, encoded, now),
            )
            conn.commit()
        finally:
            conn.close()
    return work


def delete_work(work_id):
    with _lock:
        conn = _connect()
        try:
            cursor = conn.execute("DELETE FROM works WHERE id = ?", (work_id,))
            conn.commit()
            deleted = cursor.rowcount > 0
        finally:
            conn.close()
    return deleted
