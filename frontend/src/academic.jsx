import React, { useEffect, useState } from "react";

import { agendaKey, localInput, readEventTimes } from "./agenda-dates.js";
import { request } from "./api.js";
import { ConflictNotice, Modal } from "./forms.jsx";
import "./academic.css";

const days = ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"];
const types = { prova: "Prova", trabalho: "Trabalho", outro: "Outra avaliação" };
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const numberOrDash = (value) => value == null ? "—" : number.format(value);
const defaultZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo";
const description = {
  horarios: {
    title: "Horários de aula", label: "horário", prompt: "Cadastre os horários semanais que se repetem durante o semestre.",
    empty: "As aulas aparecerão na Agenda quando você cadastrar um horário semanal.",
  },
  avaliacoes: {
    title: "Avaliações e notas", label: "avaliação", prompt: "Agende avaliações, lance resultados e acompanhe a média por disciplina.",
    empty: "Cadastre uma avaliação para acompanhar as notas e seus compromissos na Agenda.",
  },
};

export function AcademicRecords({ kind, subjects, semesters, initialSubject, loading, error, onRetry, onSubjects }) {
  const isSchedule = kind === "horarios";
  const copy = description[kind];
  const [selected, setSelected] = useState(initialSubject);
  const subject = subjects.find(({ id }) => String(id) === selected) ?? subjects[0];
  const subjectId = subject?.id;
  const [listing, setListing] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [conflict, setConflict] = useState(null);
  const [notice, setNotice] = useState("");
  const current = listing && listing.subjectId === subjectId ? listing.data : null;
  const records = isSchedule ? current : current?.avaliacoes;

  useEffect(() => {
    if (!subjectId) return;
    const controller = new AbortController();
    const resource = isSchedule ? `disciplinas/${subjectId}/horarios` : "avaliacoes";
    request(resource, {
      query: isSchedule ? undefined : { disciplina_id: subjectId },
      signal: controller.signal,
    }).then((data) => {
      if (!controller.signal.aborted) {
        setListing({ subjectId, data });
        setLoadError("");
      }
    }).catch((failure) => {
      if (!controller.signal.aborted) setLoadError(failure.message);
    });
    return () => controller.abort();
  }, [subjectId, revision, isSchedule]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function changeSubject(value) {
    const url = new URL(window.location.href);
    url.searchParams.set("disciplina", value);
    window.history.replaceState(null, "", url);
    setSelected(value);
    setLoadError("");
    setNotice("");
  }

  function resetFormMessages() {
    setConflict(null);
    setFormError("");
  }

  function dismiss() {
    setEditor(null);
    setRemoval(null);
    resetFormMessages();
  }

  function refresh() {
    setLoadError("");
    setRevision((value) => value + 1);
  }

  async function save(body, confirmed = []) {
    setBusy(true);
    resetFormMessages();
    const id = editor.record?.id;
    const resource = isSchedule && !id ? `disciplinas/${subjectId}/horarios` : kind;
    try {
      await request(resource, { id, method: id ? "PUT" : "POST", body: { ...body, conflitos_confirmados: confirmed } });
      dismiss();
      setNotice(id ? "Alterações salvas." : "Cadastro concluído.");
      refresh();
    } catch (failure) {
      if (failure.status === 409 && Array.isArray(failure.detail?.conflitos)) {
        setConflict({ body, items: failure.detail.conflitos });
      } else {
        setFormError(failure.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setFormError("");
    try {
      await request(kind, { id: removal.id, method: "DELETE" });
      dismiss();
      setNotice("Registro excluído.");
      refresh();
    } catch (failure) {
      setFormError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-header academic-header">
        <div><h1>{copy.title}</h1><p>{copy.prompt}</p></div>
        {subject && <button className="button primary" onClick={() => { resetFormMessages(); setEditor({}); }}>
          <span className="plus" aria-hidden="true" /> Cadastrar {copy.label}
        </button>}
      </header>
      <div className="status-toast" role="status">{notice && <p className="feedback success">{notice}</p>}</div>
      {loading && !subject && <p role="status">Carregando disciplinas…</p>}
      {error && !subject && (
        <div><p className="feedback error" role="alert">Não foi possível consultar as disciplinas.</p>
          <button className="button secondary" onClick={onRetry}>Recarregar disciplinas</button></div>
      )}
      {!loading && !error && !subject && (
        <div className="empty"><h2>Cadastre uma disciplina</h2><p>Os registros desta página ficam vinculados a uma disciplina.</p>
          <button className="button secondary" onClick={onSubjects}>Abrir disciplinas</button></div>
      )}
      {subject && (
        <>
          <label className="academic-filter">Disciplina
            <select value={subjectId} onChange={(event) => changeSubject(event.target.value)}>
              {subjects.map(({ id, nome, semestre_id }) => <option key={id} value={id}>
                {[nome, semesters.find((item) => item.id === semestre_id)?.nome].filter(Boolean).join(" — ")}
              </option>)}
            </select>
          </label>
          {current?.resumo && <GradeSummary summary={current.resumo} />}
          {!current && !loadError && <p role="status">Carregando registros…</p>}
          {loadError && (
            <div><p className="feedback error" role="alert">{loadError}</p>
              <button className="button secondary" onClick={refresh}>Recarregar registros</button></div>
          )}
          {records?.length === 0 && <div className="empty"><p>{copy.empty}</p></div>}
          {records?.length > 0 && (
            <ul className="records" role="list" aria-label={copy.title}>
              {records.map((record) => (
                <li className="academic-row" key={record.id}>
                  <div>
                    <h2>{isSchedule ? days[record.dia_semana] : record.titulo}</h2>
                    <p>{isSchedule ? record.fuso : types[record.categoria]}</p>
                  </div>
                  <div>
                    {isSchedule
                      ? <strong>{record.inicio.slice(0, 5)} – {record.fim.slice(0, 5)}</strong>
                      : <>
                        <strong>{dateTime.formatRange(new Date(record.inicio), new Date(record.fim))}</strong>
                        <p>{record.nota_obtida === null ? "Nota pendente" : `Nota ${number.format(record.nota_obtida)}`}
                          {` / ${number.format(record.nota_maxima)} · Peso ${number.format(record.peso)}`}</p>
                      </>}
                  </div>
                  <div className="actions record-actions">
                    <button className="button secondary" onClick={() => { resetFormMessages(); setEditor({ record }); }}>Editar</button>
                    <button className="button danger" onClick={() => { resetFormMessages(); setRemoval(record); }}>Excluir</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {editor && (
        <AcademicForm record={editor.record} isSchedule={isSchedule} subjectId={subjectId}
          label={copy.label} busy={busy} error={formError} conflict={conflict}
          onSave={save} onChange={resetFormMessages} onDismiss={dismiss} />
      )}
      {removal && (
        <Modal title={`Excluir ${copy.label}`} description={isSchedule
          ? "As ocorrências desse horário serão removidas da Agenda."
          : "A avaliação será removida da Agenda e do cálculo da média."} busy={busy} onDismiss={dismiss}>
          {formError && <p role="alert" className="feedback error">{formError}</p>}
          <div className="actions form-actions">
            <button className="button secondary" autoFocus onClick={dismiss} disabled={busy}>Cancelar</button>
            <button className="button danger-solid" onClick={remove} disabled={busy}>Confirmar exclusão</button>
          </div>
        </Modal>
      )}
    </>
  );
}

function GradeSummary({ summary }) {
  const messages = {
    sem_avaliacoes: "A previsão aparece depois que você cadastrar as avaliações.",
    meta_atingida: "A média mínima foi atingida.",
    meta_garantida: "As notas registradas já garantem a média mínima neste conjunto de avaliações.",
    abaixo_da_meta: "A média final ficou abaixo da meta.",
    inalcancavel: "Mesmo com as notas máximas nas avaliações pendentes, a média mínima não é alcançável.",
  };
  return (
    <section className="grade-summary" aria-label="Resumo das notas">
      <dl>
        <div><dt>Média atual</dt><dd>{numberOrDash(summary.media_atual)}</dd></div>
        <div><dt>Média mínima</dt><dd>{number.format(summary.media_minima)}</dd></div>
        <div><dt>Avaliações pendentes</dt><dd>{summary.pendentes}</dd></div>
      </dl>
      <p>{messages[summary.situacao] ?? (summary.nota_necessaria
        ? `Você precisa de ${number.format(summary.nota_necessaria.valor)} de ${number.format(summary.nota_necessaria.maxima)} em “${summary.nota_necessaria.titulo}”.`
        : `Você precisa de média ponderada ${number.format(summary.media_necessaria)} de 10 nas avaliações pendentes.`)}</p>
    </section>
  );
}

function AcademicForm({ record, isSchedule, subjectId, label, busy, error, conflict, onSave, onChange, onDismiss }) {
  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (isSchedule) {
      onSave({
        dia_semana: Number(fields.get("dia_semana")),
        inicio: fields.get("inicio"),
        fim: fields.get("fim"),
        fuso: fields.get("fuso"),
      });
      return;
    }
    const times = readEventTimes(form);
    if (!times) return;
    const note = fields.get("nota_obtida");
    onSave({
      ...times, disciplina_id: subjectId, titulo: fields.get("titulo"), categoria: fields.get("categoria"),
      nota_maxima: Number(fields.get("nota_maxima")), peso: Number(fields.get("peso")),
      nota_obtida: note === "" ? null : Number(note),
    });
  }

  return (
    <Modal title={`${record ? "Editar" : "Cadastrar"} ${label}`} busy={busy} onDismiss={onDismiss}>
      <form onSubmit={submit} onChange={onChange}>
        <fieldset disabled={busy}>
          {isSchedule ? <ScheduleFields record={record} /> : <AssessmentFields record={record} />}
        </fieldset>
        {error && <p role="alert" className="feedback error">{error}</p>}
        {conflict && <ConflictNotice items={conflict.items} />}
        <div className="actions form-actions">
          <button className="button secondary" type="button" onClick={onDismiss} disabled={busy}>Cancelar</button>
          {conflict ? <button className="button primary" type="button" disabled={busy}
            onClick={() => onSave(conflict.body, conflict.items.map(agendaKey))}>Salvar mesmo assim</button>
            : <button className="button primary" disabled={busy}>{busy ? "Salvando…" : `Salvar ${label}`}</button>}
        </div>
      </form>
    </Modal>
  );
}

function ScheduleFields({ record }) {
  return (
    <>
      <label className="wide">Dia da semana
        <select name="dia_semana" autoFocus defaultValue={record?.dia_semana ?? 0}>
          {days.map((day, index) => <option key={day} value={index}>{day}</option>)}
        </select>
      </label>
      <label>Início<input type="time" name="inicio" required defaultValue={record?.inicio ?? "08:00"} /></label>
      <label>Término<input type="time" name="fim" required defaultValue={record?.fim ?? "10:00"} /></label>
      <label className="wide">Fuso do horário
        <input name="fuso" required maxLength={80} defaultValue={record?.fuso ?? defaultZone} />
      </label>
    </>
  );
}

function AssessmentFields({ record }) {
  const start = new Date();
  start.setHours(9, 0, 0, 0);
  const end = new Date(start);
  end.setHours(10);
  return (
    <>
      <label className="wide">Título<input name="titulo" autoFocus required maxLength={120} defaultValue={record?.titulo} /></label>
      <label className="wide">Tipo
        <select name="categoria" defaultValue={record?.categoria ?? "prova"}>
          {Object.entries(types).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </label>
      <label>Início<input type="datetime-local" name="inicio" required defaultValue={localInput(record ? new Date(record.inicio) : start)}
        onInput={(event) => event.currentTarget.setCustomValidity("")} /></label>
      <label>Término<input type="datetime-local" name="fim" required defaultValue={localInput(record ? new Date(record.fim) : end)}
        onInput={(event) => event.currentTarget.setCustomValidity("")} /></label>
      <label>Nota máxima<input type="number" name="nota_maxima" min="0.01" max="1000" step="0.01" required defaultValue={record?.nota_maxima ?? 10} /></label>
      <label>Nota obtida (opcional)<input type="number" name="nota_obtida" min="0" max="1000" step="0.01" defaultValue={record?.nota_obtida ?? ""} /></label>
      <label>Peso<input type="number" name="peso" min="0.01" max="1000" step="0.01" required defaultValue={record?.peso ?? 1} /></label>
    </>
  );
}
