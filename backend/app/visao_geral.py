from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter
from pydantic import AwareDatetime
from sqlalchemy import select

from .agenda import itens_no_periodo
from .database import DatabaseSession
from .models import Avaliacao, Disciplina, Semestre
from .notas import resumir_notas

router = APIRouter(prefix="/api/visao-geral", tags=["Visão geral"])


@router.get("")
def consultar(inicio: AwareDatetime, fim: AwareDatetime, agora: AwareDatetime, db: DatabaseSession):
    semana = itens_no_periodo(db, inicio, fim)
    limite = agora + timedelta(days=7)
    provas = [
        item for item in itens_no_periodo(db, agora, limite)
        if item.categoria == "prova" and item.inicio >= agora
    ]
    disciplinas = db.scalars(
        select(Disciplina).join(Semestre).where(Semestre.status == "ativo").order_by(Disciplina.nome)
    ).all()
    avaliacoes_por_disciplina = defaultdict(list)
    if disciplinas:
        for item in db.scalars(select(Avaliacao).where(Avaliacao.disciplina_id.in_(
            [disciplina.id for disciplina in disciplinas]
        ))):
            avaliacoes_por_disciplina[item.disciplina_id].append(item)

    alertas, medias = [], []
    for disciplina in disciplinas:
        notas = resumir_notas(disciplina, avaliacoes_por_disciplina[disciplina.id])
        if notas["media_atual"] is not None:
            medias.append(notas["media_atual"])
        if notas["situacao"] in ("inalcancavel", "abaixo_da_meta"):
            alertas.append({"disciplina_id": disciplina.id, "nome": disciplina.nome, "situacao": notas["situacao"]})

    return {
        "disciplinas_ativas": len(disciplinas),
        "aulas_na_semana": sum(item.origem == "horario" for item in semana),
        "total_provas": len(provas),
        "media_geral": round(sum(medias) / len(medias), 2) if medias else None,
        "semana": semana,
        "provas": provas[:3],
        "alertas": alertas,
    }
