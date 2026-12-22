import argparse
import sys
from pathlib import Path

from sqlalchemy import text

from app.core.database import engine

SCHEMA_FILE = Path(__file__).resolve().parents[1] / "docs" / "query_supabase.sql"

# Tabel lama (skema teleoperation_sessions) + tabel baru yang akan dibuat ulang
TELEMETRY_TABLES = [
    "teleoperation_sessions",
    "operation_sessions",
    "control_input_logs",
    "network_latency_logs",
    "power_usage_logs",
    "motor_status_logs",
    "esp32_nodes",
    "rover_node_connections",
]
# Satu-satunya tabel yang boleh berisi data seed sebelum drop
SEED_ONLY_TABLES = {"esp32_nodes"}


def run_migration(force: bool = False):
    if not SCHEMA_FILE.exists():
        print(f"File skema tidak ditemukan: {SCHEMA_FILE}", file=sys.stderr)
        sys.exit(1)

    with engine.connect() as conn:
        existing = {}
        for table in TELEMETRY_TABLES:
            if conn.execute(
                text(
                    "SELECT 1 FROM information_schema.tables "
                    "WHERE table_schema='public' AND table_name=:t"
                ),
                {"t": table},
            ).first():
                existing[table] = conn.execute(
                    text(f'SELECT count(*) FROM "{table}"')
                ).scalar()

    blocked = {
        t: c
        for t, c in existing.items()
        if c > 0 and t not in SEED_ONLY_TABLES
    }
    if blocked and not force:
        print("Migrasi dibatalkan: tabel berikut berisi data dan akan di-drop:", file=sys.stderr)
        for table, count in blocked.items():
            print(f"  - {table}: {count} baris", file=sys.stderr)
        print("Jalankan ulang dengan --force jika benar-benar ingin menghapus data tersebut.", file=sys.stderr)
        sys.exit(1)

    schema_sql = SCHEMA_FILE.read_text(encoding="utf-8")
    with engine.begin() as conn:
        for table in TELEMETRY_TABLES:
            if table in existing:
                print(f"Drop tabel lama: {table}")
                conn.execute(text(f'DROP TABLE IF EXISTS "{table}" CASCADE'))
        print(f"Menerapkan skema dari {SCHEMA_FILE} ...")
        statements = [
            s.strip()
            for s in schema_sql.split(";")
            if s.strip() and not all(
                not line.strip() or line.strip().startswith("--")
                for line in s.splitlines()
            )
        ]
        for statement in statements:
            conn.execute(text(statement))

    print("Migrasi selesai: 7 tabel telemetri siap dipakai (esp32_nodes terisi 5 node).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Terapkan skema telemetri Supabase (docs/query_supabase.sql)."
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Drop tabel telemetri meskipun sudah berisi data.",
    )
    args = parser.parse_args()
    run_migration(force=args.force)
