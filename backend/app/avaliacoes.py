from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select, text

from .agenda import exigir_confirmacao, itens_no_periodo, utc_sqlite
from .database import DatabaseSession
from .horarios import obter_disciplina
from .models import Avaliacao
from .notas import resumir_notas
from .schemas import AvaliacaoEntrada, AvaliacaoResposta

router = APIRouter(prefix="/api/avaliacoes", tags=["Avaliações e notas"])


def obter_avaliacao(db, avaliacao_id):
    avaliacao = db.get(Avaliacao, avaliacao_id)
    if avaliacao is None:
        raise HTTPException(404, "Avaliação não encontrada.")
    return avaliacao


@router.get("")
def listar(disciplina_id: int, db: DatabaseSession):
    disciplina = obter_disciplina(db, disciplina_id)
    registros = db.scalars(select(Avaliacao).where(Avaliacao.disciplina_id == disciplina_id)
                           .order_by(Avaliacao.inicio, Avaliacao.id)).all()
    return {
        "avaliacoes": [AvaliacaoResposta.model_validate(item) for item in registros],
        "resumo": resumir_notas(disciplina, registros),
    }


@router.get("/{avaliacao_id}", response_model=AvaliacaoResposta)
def buscar(avaliacao_id: int, db: DatabaseSession):
    return obter_avaliacao(db, avaliacao_id)


def salvar(db, dados, avaliacao=None):
    obter_disciplina(db, dados.disciplina_id)
    inicio, fim = utc_sqlite(dados.inicio), utc_sqlite(dados.fim)
    if avaliacao is None or (inicio, fim) != (avaliacao.inicio, avaliacao.fim):
        itens = itens_no_periodo(db, dados.inicio, dados.fim, excluir=("avaliacao", avaliacao.id if avaliacao else None))
        exigir_confirmacao(itens, dados.conflitos_confirmados)

    registro = avaliacao if avaliacao is not None else Avaliacao()
    for campo, valor in dados.model_dump(exclude={"conflitos_confirmados", "inicio", "fim"}).items():
        setattr(registro, campo, valor)
    registro.inicio = inicio
    registro.fim = fim
    db.add(registro)
    db.commit()
    return registro


@router.post("", response_model=AvaliacaoResposta, status_code=201)
def criar(dados: AvaliacaoEntrada, db: DatabaseSession):
    db.execute(text("BEGIN IMMEDIATE"))
    return salvar(db, dados)


@router.put("/{avaliacao_id}", response_model=AvaliacaoResposta)
def editar(avaliacao_id: int, dados: AvaliacaoEntrada, db: DatabaseSession):
    db.execute(text("BEGIN IMMEDIATE"))
    return salvar(db, dados, obter_avaliacao(db, avaliacao_id))


@router.delete("/{avaliacao_id}", status_code=204)
def excluir(avaliacao_id: int, db: DatabaseSession):
    db.delete(obter_avaliacao(db, avaliacao_id))
    db.commit()
    return Response(status_code=204)
