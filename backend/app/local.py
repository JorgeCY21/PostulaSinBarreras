import json
import os
import sqlite3
import time
from contextlib import closing
from pathlib import Path

from app.compiler import compile_procedure, extract_pages

FIXTURES = Path(__file__).resolve().parents[2] / "contracts" / "fixtures"
DEMO_ID = "beca-horizonte"


class LocalStore:
    mode = "local"

    def __init__(self):
        self.path = os.getenv("LOCAL_DB", "postula.sqlite3")

    def connect(self):
        connection = sqlite3.connect(self.path)
        connection.execute(
            "CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, revision INTEGER, body TEXT)"
        )
        connection.execute(
            "CREATE TABLE IF NOT EXISTS attachments (key TEXT PRIMARY KEY, pdf BLOB, expires_at INTEGER)"
        )
        return closing(connection)

    def catalog(self, limit, cursor):
        if cursor:
            return [], None
        procedure, status = self.procedure(DEMO_ID, "v1")
        return [
            {
                "procedure_id": DEMO_ID,
                "version": "v1",
                "status": status,
                "title": procedure.title,
                "institution": procedure.institution,
                "description": procedure.description,
            }
        ], None

    def procedure(self, procedure_id, version):
        if (procedure_id, version) != (DEMO_ID, "v1"):
            return None
        return compile_procedure(
            extract_pages((FIXTURES / "bases-horizonte.pdf").read_bytes()),
            (FIXTURES / "procedure.json").read_text(encoding="utf-8"),
        ), "READY"

    def source(self, procedure_id, version):
        return f"/api/v1/procedures/{procedure_id}/versions/{version}/source/file"

    def source_pdf(self, procedure_id, version, private=False):
        return (FIXTURES / "bases-horizonte.pdf").read_bytes()

    def get(self, session_id):
        with self.connect() as db:
            row = db.execute(
                "SELECT body FROM sessions WHERE id = ?", (session_id,)
            ).fetchone()
        return json.loads(row[0]) if row else None

    def save(self, session_id, data, revision=None):
        with self.connect() as db, db:
            if revision is None:
                db.execute(
                    "INSERT INTO sessions VALUES (?, ?, ?)",
                    (session_id, data["revision"], json.dumps(data)),
                )
                return True
            result = db.execute(
                "UPDATE sessions SET body = ?, revision = ? WHERE id = ? AND revision = ?",
                (json.dumps(data), data["revision"], session_id, revision),
            )
            return result.rowcount == 1

    def delete(self, session_id):
        with self.connect() as db, db:
            row = db.execute(
                "DELETE FROM sessions WHERE id = ? RETURNING body", (session_id,)
            ).fetchone()
        return json.loads(row[0]) if row else None

    def put_attachment(self, key, pdf, expires_at):
        with self.connect() as db, db:
            db.execute(
                "DELETE FROM attachments WHERE expires_at <= ?", (int(time.time()),)
            )
            db.execute(
                "INSERT INTO attachments VALUES (?, ?, ?)", (key, pdf, expires_at)
            )

    def get_attachment(self, key):
        with self.connect() as db, db:
            db.execute(
                "DELETE FROM attachments WHERE expires_at <= ?", (int(time.time()),)
            )
            row = db.execute(
                "SELECT pdf FROM attachments WHERE key = ?", (key,)
            ).fetchone()
        return row[0] if row else None

    def delete_attachment(self, key):
        with self.connect() as db, db:
            db.execute("DELETE FROM attachments WHERE key = ?", (key,))
