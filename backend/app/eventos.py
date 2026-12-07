from fastapi import APIRouter, HTTPException, Response, status
from pydantic import AwareDatetime
from sqlalchemy import text

from .agenda import ItemAgenda, exigir_confirmacao, itens_no_periodo, utc_sqlite
from .database import DatabaseSession
from .models import Disciplina, Evento
from .schemas import EventoEntrada, EventoResposta

router = APIRouter(prefix="/api/eventos", tags=["Agenda"])


def obter_evento(db: DatabaseSession, evento_id: int) -> Evento:
    evento = db.get(Evento, evento_id)
    if evento is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Evento não encontrado.")
    return evento


@router.get("", response_model=list[ItemAgenda])
def listar_eventos(inicio: AwareDatetime, fim: AwareDatetime, db: DatabaseSession):
    return itens_no_periodo(db, inicio, fim)


@router.get("/{evento_id}", response_model=EventoResposta)
def buscar_evento(evento_id: int, db: DatabaseSession):
    return obter_evento(db, evento_id)


def salvar_evento(db: DatabaseSession, dados: EventoEntrada, evento_id: int | None = None):
    # Reserva a escrita antes da verificação para que dois cadastros
    # simultâneos não passem pela checagem do mesmo horário vazio.
    db.execute(text("BEGIN IMMEDIATE"))
    evento = Evento() if evento_id is None else obter_evento(db, evento_id)
    if dados.disciplina_id is not None and db.get(Disciplina, dados.disciplina_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Disciplina informada não encontrada.")

    conflitos = itens_no_periodo(db, dados.inicio, dados.fim, excluir=("evento", evento_id))
    exigir_confirmacao(conflitos, dados.conflitos_confirmados)

    evento.titulo = dados.titulo
    evento.categoria = dados.categoria
    evento.inicio = utc_sqlite(dados.inicio)
    evento.fim = utc_sqlite(dados.fim)
    evento.disciplina_id = dados.disciplina_id
    db.add(evento)
    db.commit()
    return evento


@router.post("", response_model=EventoResposta, status_code=status.HTTP_201_CREATED)
def criar_evento(dados: EventoEntrada, db: DatabaseSession):
    return salvar_evento(db, dados)


@router.put("/{evento_id}", response_model=EventoResposta)
def editar_evento(evento_id: int, dados: EventoEntrada, db: DatabaseSession):
    return salvar_evento(db, dados, evento_id)


@router.delete("/{evento_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_evento(evento_id: int, db: DatabaseSession):
    db.delete(obter_evento(db, evento_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
