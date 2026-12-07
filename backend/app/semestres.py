from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .database import DatabaseSession
from .models import Disciplina, Semestre
from .schemas import SemestreEntrada, SemestreResposta

router = APIRouter(prefix="/api/semestres", tags=["Semestres"])


@router.get("", response_model=list[SemestreResposta])
def listar_semestres(db: DatabaseSession):
    return db.scalars(select(Semestre).order_by(Semestre.inicio.desc(), Semestre.id.desc())).all()


@router.get("/{semestre_id}", response_model=SemestreResposta)
def buscar_semestre(semestre_id: int, db: DatabaseSession):
    semestre = db.get(Semestre, semestre_id)
    if semestre is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Semestre não encontrado.")
    return semestre


@router.post("", response_model=SemestreResposta, status_code=status.HTTP_201_CREATED)
def criar_semestre(dados: SemestreEntrada, db: DatabaseSession):
    semestre = Semestre(**dados.model_dump())
    db.add(semestre)
    db.commit()
    return semestre


@router.put("/{semestre_id}", response_model=SemestreResposta)
def editar_semestre(semestre_id: int, dados: SemestreEntrada, db: DatabaseSession):
    semestre = buscar_semestre(semestre_id, db)
    for campo, valor in dados.model_dump().items():
        setattr(semestre, campo, valor)
    db.commit()
    return semestre


@router.delete("/{semestre_id}", status_code=status.HTTP_204_NO_CONTENT)
def apagar_semestre(semestre_id: int, db: DatabaseSession):
    semestre = buscar_semestre(semestre_id, db)
    db.delete(semestre)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        disciplina = db.scalar(select(Disciplina.id).where(Disciplina.semestre_id == semestre_id).limit(1))
        if disciplina is None:
            raise
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Este semestre tem disciplinas. Você pode encerrá-lo para preservar o histórico.",
        ) from None
    return Response(status_code=status.HTTP_204_NO_CONTENT)
