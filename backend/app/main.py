from contextlib import asynccontextmanager
from os import environ
from pathlib import Path

from fastapi import FastAPI

from . import avaliacoes, disciplinas, eventos, horarios, semestres, visao_geral
from .database import Base, create_sqlite_engine

DEFAULT_DB = Path(__file__).resolve().parents[1] / "academico.sqlite3"


def create_app(db_path: Path | None = None) -> FastAPI:
    path = db_path if db_path is not None else Path(environ.get("ACADEMIC_DB_PATH", DEFAULT_DB))

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = create_sqlite_engine(path)
        try:
            Base.metadata.create_all(engine)
            app.state.engine = engine
            yield
        finally:
            engine.dispose()

    app = FastAPI(title="Planejamento Acadêmico", version="0.1.0", lifespan=lifespan)
    app.include_router(semestres.router)
    app.include_router(disciplinas.router)
    app.include_router(eventos.router)
    app.include_router(horarios.router)
    app.include_router(avaliacoes.router)
    app.include_router(visao_geral.router)
    return app


app = create_app()
