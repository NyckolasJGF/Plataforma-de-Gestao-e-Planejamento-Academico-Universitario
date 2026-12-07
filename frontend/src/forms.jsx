import React, { useLayoutEffect, useRef } from "react";
import { agendaKey } from "./agenda-dates.js";

const conflictDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export function ConflictNotice({ items }) {
  return (
    <div className="agenda-conflict">
      <p role="alert"><strong>Conflito de horário</strong></p>
      <ul>
        {items.map((item) => (
          <li key={agendaKey(item)}>
            <strong>{item.titulo}</strong>
            <span>{conflictDate.formatRange(new Date(item.inicio), new Date(item.fim))}</span>
          </li>
        ))}
      </ul>
      <p>Mude os horários ou confirme a sobreposição.</p>
    </div>
  );
}

export function Modal({ title, description, busy, onDismiss, children }) {
  const dialog = useRef(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      className="dialog"
      ref={dialog}
      aria-labelledby="dialog-title"
      aria-describedby={description ? "dialog-description" : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onDismiss();
      }}
    >
      <header className="dialog-header">
        <h2 id="dialog-title">{title}</h2>
        {description && <p id="dialog-description">{description}</p>}
      </header>
      {children}
    </dialog>
  );
}

export function RegistrationForm({ resource, record, semesters, filter, busy, error, onSubmit, onCancel }) {
  const isSemester = resource === "semestres";
  const label = isSemester ? "semestre" : "disciplina";
  const title = record ? `Editar ${label}` : `Cadastrar ${label}`;

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get("nome").trim();
    if (isSemester) {
      onSubmit({ nome: name, inicio: form.get("inicio"), fim: form.get("fim"), status: form.get("status") });
      return;
    }
    onSubmit({
      nome: name,
      semestre_id: Number(form.get("semestre_id")),
      codigo: form.get("codigo").trim() || null,
      professor: form.get("professor").trim() || null,
      carga_horaria: Number(form.get("carga_horaria")),
      media_minima: Number(form.get("media_minima")),
      limite_faltas_percentual: Number(form.get("limite_faltas_percentual")),
    });
  }

  return (
    <Modal title={title} busy={busy} onDismiss={onCancel}>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label className="wide">
            Nome
            <input autoFocus required name="nome" defaultValue={record?.nome} maxLength={isSemester ? 80 : 100} />
          </label>
          {isSemester
            ? <SemesterFields record={record} />
            : <SubjectFields record={record} semesters={semesters} filter={filter} />}
        </fieldset>
        {error && <p role="alert" className="feedback error">{error}</p>}
        <div className="actions form-actions">
          <button className="button secondary" type="button" onClick={onCancel} disabled={busy}>Cancelar</button>
          <button className="button primary" disabled={busy}>{busy ? "Salvando…" : `Salvar ${label}`}</button>
        </div>
      </form>
    </Modal>
  );
}

function SemesterFields({ record }) {
  return (
    <>
      <label>Data de início<input required type="date" name="inicio" defaultValue={record?.inicio} /></label>
      <label>Data de término<input required type="date" name="fim" defaultValue={record?.fim} /></label>
      <label>
        Status
        <select name="status" defaultValue={record?.status || "ativo"}>
          <option value="ativo">Ativo</option>
          <option value="encerrado">Encerrado</option>
        </select>
      </label>
    </>
  );
}

function SubjectFields({ record, semesters, filter }) {
  return (
    <>
      <label>
        Semestre
        <select required name="semestre_id" defaultValue={record?.semestre_id ?? filter}>
          <option value="" disabled>Selecione um semestre</option>
          {semesters.map(({ id, nome, status }) => (
            <option key={id} value={id}>{nome}{status === "encerrado" ? " · Encerrado" : ""}</option>
          ))}
        </select>
      </label>
      <label>Código (opcional)<input name="codigo" defaultValue={record?.codigo ?? ""} maxLength={24} /></label>
      <label className="wide">Professor(a) (opcional)<input name="professor" defaultValue={record?.professor ?? ""} maxLength={100} /></label>
      <label>
        Carga horária (horas-aula)
        <input required type="number" name="carga_horaria" min="1" step="1" defaultValue={record?.carga_horaria} />
      </label>
      <label>
        Média mínima (0 a 10)
        <input required type="number" name="media_minima" min="0" max="10" step="any" defaultValue={record?.media_minima} />
      </label>
      <label>
        Limite de faltas (%)
        <input required type="number" name="limite_faltas_percentual" min="0" max="100" step="any"
          defaultValue={record?.limite_faltas_percentual} />
      </label>
    </>
  );
}
