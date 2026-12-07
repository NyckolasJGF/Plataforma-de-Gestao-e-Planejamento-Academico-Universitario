from datetime import date, datetime, time, timezone
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, PositiveInt, field_validator, model_validator


class Entrada(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class SemestreEntrada(Entrada):
    nome: str = Field(min_length=1, max_length=80)
    inicio: date
    fim: date
    status: Literal["ativo", "encerrado"]

    @model_validator(mode="after")
    def validar_periodo(self):
        if self.fim < self.inicio:
            raise ValueError("A data de término deve ser igual ou posterior à de início.")
        return self


class SemestreResposta(SemestreEntrada):
    model_config = ConfigDict(from_attributes=True)
    id: int


class DisciplinaEntrada(Entrada):
    semestre_id: int = Field(gt=0)
    nome: str = Field(min_length=1, max_length=100)
    codigo: str | None = Field(default=None, max_length=24)
    professor: str | None = Field(default=None, max_length=100)
    carga_horaria: int = Field(gt=0)
    media_minima: float = Field(ge=0, le=10)
    limite_faltas_percentual: float = Field(ge=0, le=100)


class DisciplinaResposta(DisciplinaEntrada):
    model_config = ConfigDict(from_attributes=True)
    id: int


class EventoCampos(Entrada):
    titulo: str = Field(min_length=1, max_length=120)
    categoria: Literal["aula", "prova", "trabalho", "monitoria", "estudo", "pessoal", "outro"]
    inicio: AwareDatetime
    fim: AwareDatetime
    disciplina_id: PositiveInt | None = None

    @model_validator(mode="after")
    def validar_intervalo(self):
        if self.fim <= self.inicio:
            raise ValueError("O horário de término deve ser posterior ao início.")
        return self


ChaveConflito = PositiveInt | Annotated[
    str, Field(pattern=r"^(horario:[1-9][0-9]*:[0-9]{4}-[0-9]{2}-[0-9]{2}|avaliacao:[1-9][0-9]*)$")
]


class ConfirmacaoConflitos(Entrada):
    conflitos_confirmados: list[ChaveConflito] = Field(default_factory=list)


class EventoEntrada(EventoCampos, ConfirmacaoConflitos):
    pass


class EventoPersistido(EventoCampos):
    model_config = ConfigDict(from_attributes=True)
    id: int

    @field_validator("inicio", "fim", mode="before")
    @classmethod
    def declarar_utc(cls, valor):
        # O SQLite devolve datetimes sem fuso. Os eventos são gravados em UTC.
        if isinstance(valor, datetime) and valor.tzinfo is None:
            return valor.replace(tzinfo=timezone.utc)
        return valor


class EventoResposta(EventoPersistido):
    origem: Literal["evento"] = "evento"


class OcorrenciaAgenda(EventoCampos):
    id: int
    origem: Literal["horario", "avaliacao"]
    chave: str


class HorarioCampos(Entrada):
    dia_semana: int = Field(ge=0, le=6)
    inicio: time
    fim: time
    fuso: str = Field(min_length=1, max_length=80)

    @field_validator("fuso")
    @classmethod
    def validar_fuso(cls, valor: str):
        try:
            ZoneInfo(valor)
        except (ValueError, ZoneInfoNotFoundError) as error:
            raise ValueError("Selecione um fuso horário válido.") from error
        return valor

    @model_validator(mode="after")
    def validar_horas(self):
        if self.inicio.tzinfo is not None or self.fim.tzinfo is not None or self.fim <= self.inicio:
            raise ValueError("Informe horas locais com término posterior ao início, no mesmo dia.")
        return self


class HorarioEntrada(HorarioCampos, ConfirmacaoConflitos):
    pass


class HorarioResposta(HorarioCampos):
    model_config = ConfigDict(from_attributes=True)
    id: int
    disciplina_id: int


class AvaliacaoCampos(EventoCampos):
    categoria: Literal["prova", "trabalho", "outro"]
    disciplina_id: PositiveInt
    nota_maxima: float = Field(ge=0.01, le=1000)
    nota_obtida: float | None = Field(default=None, ge=0)
    peso: float = Field(default=1, ge=0.01, le=1000)

    @model_validator(mode="after")
    def validar_nota(self):
        if self.nota_obtida is not None and self.nota_obtida > self.nota_maxima:
            raise ValueError("A nota obtida deve estar entre zero e a nota máxima.")
        return self


class AvaliacaoEntrada(AvaliacaoCampos, ConfirmacaoConflitos):
    pass


class AvaliacaoResposta(AvaliacaoCampos, EventoPersistido):
    pass
