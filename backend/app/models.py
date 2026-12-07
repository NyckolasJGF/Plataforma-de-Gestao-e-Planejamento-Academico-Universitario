from datetime import date, datetime, time

from sqlalchemy import CheckConstraint, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Semestre(Base):
    __tablename__ = "semestres"
    __table_args__ = (
        CheckConstraint("fim >= inicio", name="semestre_datas_ordenadas"),
        CheckConstraint("status IN ('ativo', 'encerrado')", name="semestre_status_valido"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(80))
    inicio: Mapped[date]
    fim: Mapped[date]
    status: Mapped[str] = mapped_column(String(10))


class Disciplina(Base):
    __tablename__ = "disciplinas"
    __table_args__ = (
        CheckConstraint("carga_horaria > 0", name="disciplina_carga_positiva"),
        CheckConstraint("media_minima BETWEEN 0 AND 10", name="disciplina_media_valida"),
        CheckConstraint("limite_faltas_percentual BETWEEN 0 AND 100", name="disciplina_limite_valido"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    semestre_id: Mapped[int] = mapped_column(ForeignKey("semestres.id", ondelete="RESTRICT"), index=True)
    nome: Mapped[str] = mapped_column(String(100))
    codigo: Mapped[str | None] = mapped_column(String(24))
    professor: Mapped[str | None] = mapped_column(String(100))
    carga_horaria: Mapped[int]
    media_minima: Mapped[float]
    limite_faltas_percentual: Mapped[float]


class Evento(Base):
    __tablename__ = "eventos"
    __table_args__ = (
        CheckConstraint("fim > inicio", name="evento_intervalo_valido"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    titulo: Mapped[str] = mapped_column(String(120))
    categoria: Mapped[str] = mapped_column(String(16))
    inicio: Mapped[datetime] = mapped_column(index=True)
    fim: Mapped[datetime]
    disciplina_id: Mapped[int | None] = mapped_column(
        ForeignKey("disciplinas.id", ondelete="SET NULL"), index=True
    )


class HorarioAula(Base):
    __tablename__ = "horarios_aula"
    __table_args__ = (
        CheckConstraint("dia_semana BETWEEN 0 AND 6", name="horario_dia_valido"),
        CheckConstraint("fim > inicio", name="horario_intervalo_valido"),
        UniqueConstraint("disciplina_id", "dia_semana", "inicio", "fim", "fuso", name="horario_sem_duplicata"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    disciplina_id: Mapped[int] = mapped_column(ForeignKey("disciplinas.id", ondelete="CASCADE"), index=True)
    dia_semana: Mapped[int]
    inicio: Mapped[time]
    fim: Mapped[time]
    fuso: Mapped[str] = mapped_column(String(80))


class Avaliacao(Base):
    __tablename__ = "avaliacoes"
    __table_args__ = (
        CheckConstraint("fim > inicio", name="avaliacao_intervalo_valido"),
        CheckConstraint("nota_maxima > 0 AND peso > 0", name="avaliacao_escalas_validas"),
        CheckConstraint("nota_obtida BETWEEN 0 AND nota_maxima", name="avaliacao_nota_valida"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    disciplina_id: Mapped[int] = mapped_column(ForeignKey("disciplinas.id", ondelete="CASCADE"), index=True)
    titulo: Mapped[str] = mapped_column(String(120))
    categoria: Mapped[str] = mapped_column(String(16))
    inicio: Mapped[datetime] = mapped_column(index=True)
    fim: Mapped[datetime]
    nota_maxima: Mapped[float]
    nota_obtida: Mapped[float | None]
    peso: Mapped[float]
