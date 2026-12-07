import React, { useEffect, useState } from "react";

import { request } from "./api.js";
import { ConflictNotice, Modal } from "./forms.jsx";
import { addDays, agendaKey, dateKey, displayTime, localInput, monday, overlaps, readEventTimes } from "./agenda-dates.js";
import "./calendar.css";

const categories = {
  aula: "Aula",
  prova: "Prova",
  trabalho: "Trabalho",
  monitoria: "Monitoria",
  estudo: "Estudo",
  pessoal: "Pessoal",
  outro: "Outro",
};

const dayName = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
const fullDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" });
const rangeDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" });
const eventDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

function initialWeek() {
  const saved = new URL(window.location.href).searchParams.get("semana");
  if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) {
    const date = new Date(`${saved}T00:00:00`);
    if (dateKey(date) === saved) return monday(date);
  }
  return monday(new Date());
}

export function Calendar({ subjects, semesters, subjectsLoading, subjectsError, onRetrySubjects, onOpenSource }) {
  const [week, setWeek] = useState(initialWeek);
  const [listing, setListing] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [source, setSource] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [notice, setNotice] = useState("");
  const [highlight, setHighlight] = useState(null);

  const end = addDays(week, 7);
  const weekKey = dateKey(week);
  const current = listing?.weekKey === weekKey ? listing : null;
  const visibleWeek = listing?.week ?? week;
  const listingError = loadError?.weekKey === weekKey ? loadError.message : "";
  const pendingWeek = !current && !listingError;
  const today = new Date();
  const showingToday = today >= week && today < end;
  const subjectsById = new Map(subjects.map((subject) => [subject.id, subject.nome]));

  useEffect(() => {
    const controller = new AbortController();
    request("eventos", {
      query: { inicio: week.toISOString(), fim: addDays(week, 7).toISOString() },
      signal: controller.signal,
    }).then((events) => {
      if (!controller.signal.aborted) {
        setListing({ week, weekKey, events });
        setLoadError(null);
      }
    }).catch((error) => {
      if (!controller.signal.aborted) setLoadError({ weekKey, message: error.message });
    });
    return () => controller.abort();
  }, [week, weekKey, reload]);

  useEffect(() => {
    if (highlight === null) return;
    const timer = window.setTimeout(() => setHighlight(null), 1250);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function selectWeek(date) {
    const next = monday(date);
    const url = new URL(window.location.href);
    url.searchParams.set("semana", dateKey(next));
    window.history.replaceState(null, "", url);
    if (dateKey(next) !== weekKey) {
      setLoadError(null);
      setWeek(next);
    }
  }

  function navigateWeek(date) {
    setNotice("");
    setHighlight(null);
    selectWeek(date);
  }

  function openEditor(day, record = null) {
    setEditor({ day, record });
    setConfirmation(null);
    setFormError("");
    setNotice("");
  }

  function dismiss() {
    setEditor(null);
    setRemoval(null);
    setSource(null);
    setConfirmation(null);
    setFormError("");
  }

  function refresh() {
    setLoadError(null);
    setReload((value) => value + 1);
  }

  async function save(body, confirmed = []) {
    setBusy(true);
    setFormError("");
    setConfirmation(null);
    const id = editor.record?.id;
    try {
      const saved = await request("eventos", {
        id, method: id ? "PUT" : "POST", body: { ...body, conflitos_confirmados: confirmed },
      });
      if (!overlaps(saved, week, end)) selectWeek(new Date(saved.inicio));
      if (current?.events) {
        const events = current.events.filter((entry) => agendaKey(entry) !== saved.id);
        if (overlaps(saved, week, end)) events.push(saved);
        events.sort((left, right) => new Date(left.inicio) - new Date(right.inicio) || left.id - right.id);
        setListing({ week, weekKey, events });
      }
      refresh();
      dismiss();
      setHighlight(saved.id);
      setNotice(id ? `Alterações em “${saved.titulo}” salvas.` : `“${saved.titulo}” entrou na agenda.`);
    } catch (error) {
      if (error.status === 409 && Array.isArray(error.detail.conflitos)) {
        setConfirmation({ body, items: error.detail.conflitos });
      } else {
        setFormError(error.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setFormError("");
    try {
      await request("eventos", { id: removal.id, method: "DELETE" });
      if (current?.events) {
        setListing({ week, weekKey, events: current.events.filter((event) => agendaKey(event) !== removal.id) });
      }
      setNotice(`“${removal.titulo}” foi excluído.`);
      setHighlight(null);
      refresh();
      dismiss();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-header agenda-header">
        <div>
          <h1>Agenda</h1>
          <p>Organize as aulas, provas e compromissos da semana.</p>
        </div>
        <button className="button primary" onClick={() => openEditor(showingToday ? today : week)} disabled={pendingWeek}>
          <span className="plus" aria-hidden="true" /> Agendar evento
        </button>
      </header>
      <section aria-labelledby="agenda-semana" className="agenda">
        <div className="agenda-toolbar">
          <div>
            <h2 id="agenda-semana" aria-live="polite">
              <span key={dateKey(visibleWeek)}>{rangeDate.formatRange(visibleWeek, addDays(visibleWeek, 6))}</span>
            </h2>
            <p className="agenda-time-note" role="status">
              {pendingWeek ? "Carregando semana…" : "Horário local do dispositivo"}
            </p>
          </div>
          <div className="agenda-controls">
            <button className="button secondary" onClick={() => navigateWeek(addDays(week, -7))} aria-label="Semana anterior">
              <span aria-hidden="true">←</span>
            </button>
            <button className="button secondary" onClick={() => navigateWeek(today)}>Hoje</button>
            <button className="button secondary" onClick={() => navigateWeek(end)} aria-label="Próxima semana">
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
        <div className="status-toast" role="status">{notice && <p className="feedback success">{notice}</p>}</div>
        {listing && (
          <>
            <div className="agenda-grid" aria-busy={pendingWeek}>
              {Array.from({ length: 7 }, (_, index) => {
                const day = addDays(visibleWeek, index);
                const nextDay = addDays(day, 1);
                const isToday = dateKey(day) === dateKey(today);
                const events = listing.events.filter((event) => overlaps(event, day, nextDay));
                return (
                  <section key={dateKey(day)} className="agenda-day" aria-label={fullDate.format(day)}>
                    <header className={isToday ? "agenda-day-header current-day" : "agenda-day-header"}>
                      <h3>
                        <span>{dayName.format(day).replace(".", "")}</span>
                        <time dateTime={dateKey(day)} aria-current={isToday ? "date" : undefined}>
                          {day.getDate()}
                        </time>
                      </h3>
                      <button className="button agenda-day-add" onClick={() => openEditor(day)}
                        disabled={!current}
                        aria-label={`Agendar evento em ${fullDate.format(day)}`}>
                        <span className="plus" aria-hidden="true" />
                      </button>
                    </header>
                    {events.length > 0 && (
                      <ul className="agenda-events" role="list">
                        {events.map((event) => (
                          <li key={agendaKey(event)}>
                            <button className={`agenda-event${highlight === agendaKey(event) ? " event-saved" : ""}`}
                              data-category={event.categoria}
                              onClick={() => event.chave ? setSource(event) : openEditor(day, event)}
                              disabled={!current}>
                              <span className="event-caption">
                                <span>{categories[event.categoria]}</span>
                                <span>{displayTime(event, day, nextDay)}</span>
                              </span>
                              <strong>{event.titulo}</strong>
                              {subjectsById.has(event.disciplina_id) && (
                                <span className="event-subject">{subjectsById.get(event.disciplina_id)}</span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
            {listing.events.length === 0 && <p className="agenda-empty">Nenhum compromisso nesta semana.</p>}
          </>
        )}
        {listingError && (
          <div className="agenda-state">
            <p className="feedback error" role="alert">{listingError}</p>
            <button className="button secondary" onClick={refresh}>Recarregar agenda</button>
          </div>
        )}
      </section>
      {editor && (
        <EventForm editor={editor} subjects={subjects} semesters={semesters} subjectsLoading={subjectsLoading}
          subjectsError={subjectsError} onRetrySubjects={onRetrySubjects}
          busy={busy} error={formError} confirmation={confirmation} onChange={() => {
            setConfirmation(null);
            setFormError("");
          }}
          onSave={save} onDismiss={dismiss} onRemove={() => {
            setRemoval(editor.record);
            setEditor(null);
            setConfirmation(null);
            setFormError("");
          }} />
      )}
      {removal && (
        <Modal title="Excluir evento" description={`“${removal.titulo}” será removido da agenda.`}
          busy={busy} onDismiss={dismiss}>
          {formError && <p className="feedback error" role="alert">{formError}</p>}
          <div className="actions form-actions">
            <button className="button secondary" autoFocus onClick={dismiss} disabled={busy}>Cancelar</button>
            <button className="button danger-solid" onClick={remove} disabled={busy}>
              {busy ? "Excluindo…" : "Confirmar exclusão"}
            </button>
          </div>
        </Modal>
      )}
      {source && (
        <Modal title={source.titulo} onDismiss={dismiss}
          description={eventDate.formatRange(new Date(source.inicio), new Date(source.fim))}>
          <p className="agenda-hint">{source.origem === "horario"
            ? "Aula gerada pelo horário semanal da disciplina."
            : "Compromisso vinculado a uma avaliação da disciplina."}</p>
          <div className="actions form-actions">
            <button className="button secondary" onClick={dismiss}>Fechar</button>
            <button className="button primary" onClick={() => onOpenSource(source)}>
              {source.origem === "horario" ? "Gerenciar horários" : "Abrir avaliações"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function EventForm({
  editor, subjects, semesters, subjectsLoading, subjectsError, onRetrySubjects, busy, error, confirmation,
  onChange, onSave, onDismiss, onRemove,
}) {
  const { day, record } = editor;
  const [subjectId, setSubjectId] = useState(record?.disciplina_id ? String(record.disciplina_id) : "");
  const start = record ? new Date(record.inicio) : new Date(day);
  const end = record ? new Date(record.fim) : new Date(day);
  if (!record) {
    start.setHours(9, 0, 0, 0);
    end.setHours(10, 0, 0, 0);
  }
  const subjectUnavailable = subjectsLoading || subjectsError;

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const localDates = readEventTimes(form);
    if (!localDates) return;
    onSave({
      titulo: fields.get("titulo"),
      categoria: fields.get("categoria"),
      ...localDates,
      disciplina_id: subjectId ? Number(subjectId) : null,
    });
  }

  return (
    <Modal title={record ? "Editar evento" : "Agendar evento"} busy={busy} onDismiss={onDismiss}>
      <form onSubmit={submit} onChange={onChange}>
        <fieldset disabled={busy}>
          <label className="wide">
            Título
            <input autoFocus name="titulo" required maxLength={120} defaultValue={record?.titulo} />
          </label>
          <label>
            Categoria
            <select name="categoria" defaultValue={record?.categoria ?? "pessoal"}>
              {Object.entries(categories).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <label>
            Disciplina (opcional)
            <select name="disciplina_id" disabled={Boolean(subjectUnavailable)} value={subjectId}
              onChange={(event) => setSubjectId(event.target.value)}>
              <option value="">Sem disciplina</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {[subject.nome, semesters.find(({ id }) => id === subject.semestre_id)?.nome].filter(Boolean).join(" — ")}
                </option>
              ))}
            </select>
          </label>
          <label>
            Início
            <input name="inicio" type="datetime-local" required defaultValue={localInput(start)}
              onInput={(event) => event.currentTarget.setCustomValidity("")} />
          </label>
          <label>
            Término
            <input name="fim" type="datetime-local" required defaultValue={localInput(end)}
              onInput={(event) => event.currentTarget.setCustomValidity("")} />
          </label>
        </fieldset>
        {subjectsLoading && <p className="agenda-hint" role="status">Carregando disciplinas…</p>}
        {subjectsError && (
          <div className="agenda-hint">
            <p>Disciplinas indisponíveis no momento.</p>
            <button type="button" className="button secondary" onClick={onRetrySubjects} disabled={busy}>
              Recarregar disciplinas
            </button>
          </div>
        )}
        {error && <p role="alert" className="feedback error">{error}</p>}
        {confirmation && <ConflictNotice items={confirmation.items} />}
        <div className="actions form-actions agenda-form-actions">
          {record && (
            <button className="button danger agenda-remove" type="button" onClick={onRemove} disabled={busy}>Excluir evento</button>
          )}
          <button className="button secondary" type="button" onClick={onDismiss} disabled={busy}>Cancelar</button>
          {confirmation ? (
            <button className="button primary" type="button" disabled={busy}
              onClick={() => onSave(confirmation.body, confirmation.items.map(agendaKey))}>
              Salvar mesmo assim
            </button>
          ) : (
            <button className="button primary" disabled={busy}>{busy ? "Salvando…" : "Salvar evento"}</button>
          )}
        </div>
      </form>
    </Modal>
  );
}
