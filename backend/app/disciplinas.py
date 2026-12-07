from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .database import DatabaseSession
from .models import Disciplina, Semestre
from .schemas import DisciplinaEntrada, DisciplinaResposta

router = APIRouter(prefix="/api/disciplinas", tags=["Disciplinas"])


def exigir_semestre(db: DatabaseSession, semestre_id: int):
    if db.get(Semestre, semestre_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Semestre informado não encontrado.")


def salvar_disciplina(db: DatabaseSession, semestre_id: int):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        exigir_semestre(db, semestre_id)
        raise


@router.get("", response_model=list[DisciplinaResposta])
def listar_disciplinas(db: DatabaseSession, semestre_id: Annotated[int | None, Query(gt=0)] = None):
    consulta = select(Disciplina).order_by(Disciplina.nome, Disciplina.id)
    if semestre_id is not None:
        exigir_semestre(db, semestre_id)
        consulta = consulta.where(Disciplina.semestre_id == semestre_id)
    return db.scalars(consulta).all()


@router.get("/{disciplina_id}", response_model=DisciplinaResposta)
def buscar_disciplina(disciplina_id: int, db: DatabaseSession):
    disciplina = db.get(Disciplina, disciplina_id)
    if disciplina is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Disciplina não encontrada.")
    return disciplina


@router.post("", response_model=DisciplinaResposta, status_code=status.HTTP_201_CREATED)
def criar_disciplina(dados: DisciplinaEntrada, db: DatabaseSession):
    exigir_semestre(db, dados.semestre_id)
    disciplina = Disciplina(**dados.model_dump())
    db.add(disciplina)
    salvar_disciplina(db, dados.semestre_id)
    return disciplina


@router.put("/{disciplina_id}", response_model=DisciplinaResposta)
def editar_disciplina(disciplina_id: int, dados: DisciplinaEntrada, db: DatabaseSession):
    disciplina = buscar_disciplina(disciplina_id, db)
    exigir_semestre(db, dados.semestre_id)
    for campo, valor in dados.model_dump().items():
        setattr(disciplina, campo, valor)
    salvar_disciplina(db, dados.semestre_id)
    return disciplina


@router.delete("/{disciplina_id}", status_code=status.HTTP_204_NO_CONTENT)
def apagar_disciplina(disciplina_id: int, db: DatabaseSession):
    db.delete(buscar_disciplina(disciplina_id, db))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
