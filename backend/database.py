import json
from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Integer, String, Text, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from backend.core.config import DATA


def now():
    return datetime.now(timezone.utc)


engine = create_engine(
    f"sqlite:///{(DATA / 'studio.db').as_posix()}", connect_args={"check_same_thread": False}
)


@event.listens_for(engine, "connect")
def sqlite_settings(connection, _):
    connection.execute("PRAGMA journal_mode=WAL")
    connection.execute("PRAGMA foreign_keys=ON")
    connection.execute("PRAGMA busy_timeout=5000")


Session = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class ProjectRecord(Base):
    __tablename__ = "projects"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    document: Mapped[dict] = mapped_column(JSON)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Version(Base):
    __tablename__ = "versions"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    project_id: Mapped[str] = mapped_column(String, index=True)
    revision: Mapped[int] = mapped_column(Integer)
    document: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class TaskRecord(Base):
    __tablename__ = "tasks"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    key: Mapped[str] = mapped_column(String, unique=True)
    project_id: Mapped[str] = mapped_column(String, index=True)
    shot_id: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String, default="waiting_for_provider")
    payload: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Setting(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[str] = mapped_column(Text)


def get_setting(key, default):
    with Session() as db:
        row = db.get(Setting, key)
        return json.loads(row.value) if row else default


def put_setting(key, value):
    with Session.begin() as db:
        db.merge(Setting(key=key, value=json.dumps(value, ensure_ascii=False)))
