import logging
import queue
import threading
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Optional

from app.core.database import (
    ControlInputLogModel,
    MotorStatusLogModel,
    NetworkLatencyLogModel,
    OperationSessionModel,
    PowerUsageLogModel,
    RoverNodeConnectionModel,
    SessionLocal,
)

logger = logging.getLogger("telemetry_service")
logger.setLevel(logging.INFO)


def _now_wib() -> datetime:
    """Waktu lokal WIB (UTC+7 tetap) sebagai naive datetime untuk kolom TIMESTAMP."""
    return (datetime.now(timezone.utc) + timedelta(hours=7)).replace(tzinfo=None)

# shortcut: satu insert per event lewat thread writer; batching kalau volume log naik
class TelemetryService:
    """
    Menulis log telemetri ke Supabase tanpa memblokir event loop WebSocket.
    Sesi dimulai otomatis saat backend terhubung ke ESP32 dan berakhir saat disconnect.
    """

    def __init__(self):
        self.session_id: Optional[int] = None
        self._queue: "queue.Queue[Callable[[Any], None]]" = queue.Queue(maxsize=5000)
        self._writer = threading.Thread(
            target=self._write_loop, name="telemetry-writer", daemon=True
        )
        self._writer.start()

    def has_session(self) -> bool:
        return self.session_id is not None

    def start_session(
        self,
        operator_name: Optional[str] = None,
        cargo_weight_kg: Optional[float] = None,
    ) -> Optional[int]:
        code = (
            "RUN-"
            + _now_wib().strftime("%Y%m%d-%H%M%S")
            + "-"
            + uuid.uuid4().hex[:4].upper()
        )
        db = SessionLocal()
        try:
            row = OperationSessionModel(
                session_code=code,
                operator_name=operator_name or "Operator GCS",
                origin_location="LAB IWILL",
                target_location="Gedung Rektorat (Gedung 15)",
                cargo_weight_kg=cargo_weight_kg,
                status="ACTIVE",
            )
            db.add(row)
            db.commit()
            db.refresh(row)
            self.session_id = row.session_id
            logger.info("Sesi telemetri dimulai: %s (id=%s)", code, row.session_id)
            return row.session_id
        except Exception:
            db.rollback()
            logger.exception("Gagal membuat sesi telemetri; logging dinonaktifkan")
            self.session_id = None
            return None
        finally:
            db.close()

    def end_session(self, status: str = "COMPLETED") -> None:
        session_id = self.session_id
        if session_id is None:
            return
        self.session_id = None

        def _end(db):
            row = db.get(OperationSessionModel, session_id)
            if row and row.ended_at is None:
                row.status = status
                row.ended_at = _now_wib()

        self._enqueue(_end)
        logger.info("Sesi telemetri %s ditutup dengan status %s", session_id, status)

    def abort_stale_sessions(self) -> None:
        """Tandai sesi ACTIVE yang tertinggal (mis. backend restart) sebagai ABORTED."""
        db = SessionLocal()
        try:
            updated = (
                db.query(OperationSessionModel)
                .filter(OperationSessionModel.status == "ACTIVE")
                .update(
                    {
                        OperationSessionModel.status: "ABORTED",
                        OperationSessionModel.ended_at: _now_wib(),
                    },
                    synchronize_session=False,
                )
            )
            db.commit()
            if updated:
                logger.info("Menutup %s sesi telemetri yang tertinggal", updated)
        except Exception:
            db.rollback()
            logger.exception("Gagal menutup sesi telemetri yang tertinggal")
        finally:
            db.close()

    def log_control(
        self,
        input_source: str,
        raw_input: dict,
        mapped_command: str,
        target_pwm: int,
    ) -> None:
        session_id = self.session_id
        if session_id is None:
            return
        source = str(input_source)[:20]
        command = str(mapped_command)[:30]
        self._enqueue(
            lambda db: db.add(
                ControlInputLogModel(
                    session_id=session_id,
                    input_source=source,
                    raw_input=raw_input,
                    mapped_command=command,
                    target_pwm=int(target_pwm),
                )
            )
        )

    def log_motor(
        self,
        motor_channel: str,
        motor_state: str,
        rotation_direction: str,
        applied_pwm: int,
        actual_rpm: Optional[float] = None,
        motor_current_a: Optional[float] = None,
    ) -> None:
        session_id = self.session_id
        if session_id is None:
            return
        self._enqueue(
            lambda db: db.add(
                MotorStatusLogModel(
                    session_id=session_id,
                    motor_channel=str(motor_channel)[:30],
                    motor_state=str(motor_state)[:20],
                    rotation_direction=str(rotation_direction)[:15],
                    applied_pwm=int(applied_pwm),
                    actual_rpm=actual_rpm,
                    motor_current_a=motor_current_a,
                )
            )
        )

    def log_latency(
        self,
        latency_rtt_ms: float,
        packet_loss_pct: float,
        link_quality_status: str,
        throughput_kbps: Optional[float] = None,
        hop_count: int = 1,
        source_adapter: str = "ALFA_1_GCS",
        target_adapter: str = "ALFA_2_RASPI_ROVER",
    ) -> None:
        session_id = self.session_id
        if session_id is None:
            return
        self._enqueue(
            lambda db: db.add(
                NetworkLatencyLogModel(
                    session_id=session_id,
                    source_adapter=str(source_adapter)[:50],
                    target_adapter=str(target_adapter)[:50],
                    latency_rtt_ms=round(float(latency_rtt_ms), 2),
                    packet_loss_pct=round(float(packet_loss_pct), 2),
                    throughput_kbps=throughput_kbps,
                    hop_count=int(hop_count),
                    link_quality_status=str(link_quality_status)[:20],
                )
            )
        )

    def log_power(
        self,
        battery_voltage_v: float,
        current_draw_a: float,
        power_usage_w: float,
        energy_consumed_wh: Optional[float] = None,
        estimated_soc_pct: Optional[float] = None,
    ) -> None:
        session_id = self.session_id
        if session_id is None:
            return
        self._enqueue(
            lambda db: db.add(
                PowerUsageLogModel(
                    session_id=session_id,
                    battery_voltage_v=battery_voltage_v,
                    current_draw_a=current_draw_a,
                    power_usage_w=power_usage_w,
                    energy_consumed_wh=energy_consumed_wh,
                    estimated_soc_pct=estimated_soc_pct,
                )
            )
        )

    def log_node_connection(
        self,
        connected_node_id: int,
        rssi_dbm: int,
        previous_node_id: Optional[int] = None,
        handover_latency_ms: Optional[float] = None,
        connection_status: str = "CONNECTED",
        is_current_node: bool = True,
    ) -> None:
        session_id = self.session_id
        if session_id is None:
            return

        def _write(db):
            if is_current_node:
                db.query(RoverNodeConnectionModel).filter(
                    RoverNodeConnectionModel.session_id == session_id,
                    RoverNodeConnectionModel.is_current_node.is_(True),
                ).update(
                    {
                        RoverNodeConnectionModel.is_current_node: False,
                        RoverNodeConnectionModel.connection_status: "DISCONNECTED",
                        RoverNodeConnectionModel.disconnected_at: _now_wib(),
                    },
                    synchronize_session=False,
                )
            db.add(
                RoverNodeConnectionModel(
                    session_id=session_id,
                    connected_node_id=int(connected_node_id),
                    previous_node_id=previous_node_id,
                    rssi_dbm=int(rssi_dbm),
                    handover_latency_ms=handover_latency_ms,
                    connection_status=str(connection_status)[:20],
                    is_current_node=is_current_node,
                )
            )

        self._enqueue(_write)

    def _enqueue(self, write: Callable[[Any], None]) -> None:
        try:
            self._queue.put_nowait(write)
        except queue.Full:
            logger.warning("Antrian telemetri penuh; satu log dibuang")

    def _write_loop(self) -> None:
        while True:
            write = self._queue.get()
            db = SessionLocal()
            try:
                write(db)
                db.commit()
            except Exception:
                db.rollback()
                logger.exception("Gagal menulis log telemetri ke Supabase")
            finally:
                db.close()
                self._queue.task_done()


telemetry_service = TelemetryService()
