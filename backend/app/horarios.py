from datetime import datetime, time
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select, text

from .agenda import exigir_confirmacao, intervalos_aula, itens_no_periodo
from .database import DatabaseSession
from .models import Disciplina, HorarioAula, Semestre
from .schemas import HorarioEntrada, HorarioResposta

router = APIRouter(prefix="/api", tags=["Horários recorrentes"])


def obter_disciplina(db, disciplina_id):
    disciplina = db.get(Disciplina, disciplina_id)
    if disciplina is None:
        raise HTTPException(404, "Disciplina não encontrada.")
    return disciplina


def obter_horario(db, horario_id):
    horario = db.get(HorarioAula, horario_id)
    if horario is None:
        raise HTTPException(404, "Horário não encontrado.")
    return horario


@router.get("/disciplinas/{disciplina_id}/horarios", response_model=list[HorarioResposta])
def listar(disciplina_id: int, db: DatabaseSession):
    obter_disciplina(db, disciplina_id)
    return db.scalars(
        select(HorarioAula).where(HorarioAula.disciplina_id == disciplina_id)
        .order_by(HorarioAula.dia_semana, HorarioAula.inicio, HorarioAula.id)
    ).all()


def salvar(db, disciplina_id, dados, horario=None):
    disciplina = obter_disciplina(db, disciplina_id)
    campos = dados.model_dump(exclude={"conflitos_confirmados"})
    if horario is not None and all(getattr(horario, campo) == valor for campo, valor in campos.items()):
        db.commit()
        return horario

    duplicata = db.scalar(select(HorarioAula).filter_by(disciplina_id=disciplina_id, **campos))
    if duplicata is not None:
        raise HTTPException(409, "Esse horário semanal já está cadastrado para a disciplina.")

    proposta = HorarioAula(disciplina_id=disciplina_id, **campos)
    semestre = db.get(Semestre, disciplina.semestre_id)
    fuso = ZoneInfo(proposta.fuso)
    inicio = datetime.combine(semestre.inicio, time.min, fuso)
    fim = datetime.combine(semestre.fim, time.max, fuso)
    if inicio < fim:
        agenda = itens_no_periodo(db, inicio, fim, excluir=("horario", horario.id if horario else None))
        # Cada ocorrência é analisada contra a mesma agenda do semestre já ordenada.
        conflitos = []
        cursor = 0
        for _, comeco, termino in intervalos_aula(proposta, semestre, inicio, fim):
            while cursor < len(agenda) and agenda[cursor].fim <= comeco:
                cursor += 1
            for index in range(cursor, len(agenda)):
                item = agenda[index]
                if item.inicio >= termino:
                    break
                if item.fim > comeco and item not in conflitos:
                    conflitos.append(item)
        exigir_confirmacao(conflitos, dados.conflitos_confirmados)

    registro = horario if horario is not None else proposta
    for campo, valor in campos.items():
        setattr(registro, campo, valor)
    db.add(registro)
    db.commit()
    return registro


@router.post("/disciplinas/{disciplina_id}/horarios", response_model=HorarioResposta, status_code=201)
def criar(disciplina_id: int, dados: HorarioEntrada, db: DatabaseSession):
    db.execute(text("BEGIN IMMEDIATE"))
    return salvar(db, disciplina_id, dados)


@router.put("/horarios/{horario_id}", response_model=HorarioResposta)
def editar(horario_id: int, dados: HorarioEntrada, db: DatabaseSession):
    db.execute(text("BEGIN IMMEDIATE"))
    horario = obter_horario(db, horario_id)
    return salvar(db, horario.disciplina_id, dados, horario)


@router.delete("/horarios/{horario_id}", status_code=204)
def excluir(horario_id: int, db: DatabaseSession):
    db.delete(obter_horario(db, horario_id))
    db.commit()
    return Response(status_code=204)
