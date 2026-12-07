from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select

from .models import Avaliacao, Disciplina, Evento, HorarioAula, Semestre
from .schemas import AvaliacaoResposta, EventoResposta, OcorrenciaAgenda

ItemAgenda = EventoResposta | OcorrenciaAgenda


def utc_sqlite(valor: datetime) -> datetime:
    return valor.astimezone(timezone.utc).replace(tzinfo=None)


def sobreposicao(modelo, inicio, fim):
    return modelo.inicio < utc_sqlite(fim), modelo.fim > utc_sqlite(inicio)


def intervalos_aula(horario, semestre, inicio, fim):
    fuso = ZoneInfo(horario.fuso)
    primeiro = max(semestre.inicio, inicio.astimezone(fuso).date())
    ultimo = min(semestre.fim, fim.astimezone(fuso).date())
    deslocamento = (horario.dia_semana - primeiro.weekday()) % 7
    for passo in range(deslocamento, (ultimo - primeiro).days + 1, 7):
        dia = primeiro + timedelta(days=passo)
        comeco = datetime.combine(dia, horario.inicio, fuso).astimezone(timezone.utc)
        termino = datetime.combine(dia, horario.fim, fuso).astimezone(timezone.utc)
        if inicio < termino and comeco < fim and comeco < termino:
            yield dia, comeco, termino


def itens_no_periodo(db, inicio: datetime, fim: datetime, excluir=None) -> list[ItemAgenda]:
    if fim <= inicio:
        raise HTTPException(422, "O fim da consulta deve ser posterior ao início.")
    itens = [
        EventoResposta.model_validate(evento)
        for evento in db.scalars(select(Evento).where(*sobreposicao(Evento, inicio, fim)))
        if excluir != ("evento", evento.id)
    ]
    for avaliacao in db.scalars(select(Avaliacao).where(*sobreposicao(Avaliacao, inicio, fim))):
        if excluir == ("avaliacao", avaliacao.id):
            continue
        registro = AvaliacaoResposta.model_validate(avaliacao)
        itens.append(OcorrenciaAgenda(
            id=registro.id, origem="avaliacao", chave=f"avaliacao:{registro.id}",
            titulo=registro.titulo, categoria=registro.categoria, inicio=registro.inicio,
            fim=registro.fim, disciplina_id=registro.disciplina_id,
        ))
    horarios = db.execute(
        select(HorarioAula, Disciplina, Semestre).select_from(HorarioAula)
        .join(Disciplina, Disciplina.id == HorarioAula.disciplina_id)
        .join(Semestre, Semestre.id == Disciplina.semestre_id)
    )
    for horario, disciplina, semestre in horarios:
        if excluir == ("horario", horario.id):
            continue
        for dia, comeco, termino in intervalos_aula(horario, semestre, inicio, fim):
            itens.append(OcorrenciaAgenda(
                id=horario.id, origem="horario", chave=f"horario:{horario.id}:{dia.isoformat()}",
                titulo=disciplina.nome, categoria="aula", inicio=comeco, fim=termino,
                disciplina_id=disciplina.id,
            ))
    return sorted(itens, key=lambda item: (item.inicio, item.origem, item.id))


def exigir_confirmacao(itens, confirmados):
    chaves = {item.chave if isinstance(item, OcorrenciaAgenda) else item.id for item in itens}
    if chaves - set(confirmados):
        raise HTTPException(409, detail={
            "mensagem": "Há compromissos nesse horário. Confira a lista antes de confirmar.",
            "conflitos": [item.model_dump(mode="json") for item in itens],
        })
