import os
from dotenv import load_dotenv
from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    DateTime,
    Numeric,
    SmallInteger,
    String,
    create_engine,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool


# Load environment variables from .env
load_dotenv()

# Fetch variables
USER = os.getenv("user")
PASSWORD = os.getenv("password")
HOST = os.getenv("host")
PORT = os.getenv("port")
DBNAME = os.getenv("dbname")

# Construct the SQLAlchemy connection string
DATABASE_URL = f"postgresql+psycopg2://{USER}:{PASSWORD}@{HOST}:{PORT}/{DBNAME}?sslmode=require"

# Create the SQLAlchemy engine
# If using Transaction Pooler or Session Pooler, we want to ensure we disable SQLAlchemy client side pooling -
# https://docs.sqlalchemy.org/en/20/core/pooling.html#switching-pool-implementations
engine = create_engine(DATABASE_URL, poolclass=NullPool)

# session untuk interaksi database
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


# ===== MODEL TELEMETRI (skema: docs/query_supabase.sql) =====
class OperationSessionModel(Base):
    __tablename__ = "operation_sessions"

    session_id = Column(BigInteger, primary_key=True, autoincrement=True)
    session_code = Column(String(50), unique=True, nullable=False)
    operator_name = Column(String(100), nullable=True)
    origin_location = Column(String(100), nullable=True)
    target_location = Column(String(100), nullable=True)
    cargo_weight_kg = Column(Numeric(5, 2), nullable=True)
    status = Column(String(20), nullable=False, default="ACTIVE")
    started_at = Column(DateTime(timezone=False), server_default=func.timezone("Asia/Jakarta", func.now()), nullable=False)
    ended_at = Column(DateTime(timezone=False), nullable=True)


class ControlInputLogModel(Base):
    __tablename__ = "control_input_logs"

    log_id = Column(BigInteger, primary_key=True, autoincrement=True)
    session_id = Column(BigInteger, nullable=False)
    input_source = Column(String(20), nullable=False)
    raw_input = Column(JSONB, nullable=False)
    mapped_command = Column(String(30), nullable=False)
    target_pwm = Column(SmallInteger, nullable=False)
    recorded_at = Column(DateTime(timezone=False), server_default=func.timezone("Asia/Jakarta", func.now()), nullable=False)


class NetworkLatencyLogModel(Base):
    __tablename__ = "network_latency_logs"

    log_id = Column(BigInteger, primary_key=True, autoincrement=True)
    session_id = Column(BigInteger, nullable=False)
    source_adapter = Column(String(50), nullable=False, default="ALFA_1_GCS")
    target_adapter = Column(String(50), nullable=False, default="ALFA_2_RASPI_ROVER")
    latency_rtt_ms = Column(Numeric(7, 2), nullable=False)
    packet_loss_pct = Column(Numeric(5, 2), nullable=False)
    throughput_kbps = Column(Numeric(10, 2), nullable=True)
    hop_count = Column(SmallInteger, nullable=False, default=1)
    link_quality_status = Column(String(20), nullable=False)
    recorded_at = Column(DateTime(timezone=False), server_default=func.timezone("Asia/Jakarta", func.now()), nullable=False)


class PowerUsageLogModel(Base):
    __tablename__ = "power_usage_logs"

    log_id = Column(BigInteger, primary_key=True, autoincrement=True)
    session_id = Column(BigInteger, nullable=False)
    battery_voltage_v = Column(Numeric(5, 2), nullable=False)
    current_draw_a = Column(Numeric(6, 2), nullable=False)
    power_usage_w = Column(Numeric(7, 2), nullable=False)
    energy_consumed_wh = Column(Numeric(8, 3), nullable=True)
    estimated_soc_pct = Column(Numeric(5, 2), nullable=True)
    recorded_at = Column(DateTime(timezone=False), server_default=func.timezone("Asia/Jakarta", func.now()), nullable=False)


class MotorStatusLogModel(Base):
    __tablename__ = "motor_status_logs"

    log_id = Column(BigInteger, primary_key=True, autoincrement=True)
    session_id = Column(BigInteger, nullable=False)
    motor_channel = Column(String(30), nullable=False)
    motor_state = Column(String(20), nullable=False)
    rotation_direction = Column(String(15), nullable=False)
    applied_pwm = Column(SmallInteger, nullable=False)
    actual_rpm = Column(Numeric(7, 2), nullable=True)
    motor_current_a = Column(Numeric(6, 2), nullable=True)
    recorded_at = Column(DateTime(timezone=False), server_default=func.timezone("Asia/Jakarta", func.now()), nullable=False)


class Esp32NodeModel(Base):
    __tablename__ = "esp32_nodes"

    node_id = Column(SmallInteger, primary_key=True, autoincrement=False)
    node_code = Column(String(20), unique=True, nullable=False)
    hardware_type = Column(String(50), nullable=False, default="ESP32-C3 Mini")
    mac_address = Column(String(17), unique=True, nullable=False)
    campus_location = Column(String(120), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)


class RoverNodeConnectionModel(Base):
    __tablename__ = "rover_node_connections"

    connection_id = Column(BigInteger, primary_key=True, autoincrement=True)
    session_id = Column(BigInteger, nullable=False)
    connected_node_id = Column(SmallInteger, nullable=False)
    previous_node_id = Column(SmallInteger, nullable=True)
    rssi_dbm = Column(SmallInteger, nullable=False)
    handover_latency_ms = Column(Numeric(7, 2), nullable=True)
    connection_status = Column(String(20), nullable=False, default="CONNECTED")
    is_current_node = Column(Boolean, nullable=False, default=True)
    connected_at = Column(DateTime(timezone=False), server_default=func.timezone("Asia/Jakarta", func.now()), nullable=False)
    disconnected_at = Column(DateTime(timezone=False), nullable=True)


# generator database session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Test the connection
try:
    with engine.connect() as connection:
        print("Connection successful!")
except Exception as e:
    print(f"Failed to connect to database: {e}")
