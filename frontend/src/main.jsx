import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { request } from "./api.js";
import { Modal, RegistrationForm } from "./forms.jsx";
import { Calendar } from "./calendar.jsx";
import { AcademicRecords } from "./academic.jsx";
import { Overview } from "./overview.jsx";
import "./styles.css";

const semesterResource = "semestres";
const subjectResource = "disciplinas";
const calendarResource = "agenda";
const overviewResource = "visao-geral";
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

function App() {
  const [resource, setResource] = useState(() => {
    const area = new URL(window.location.href).searchParams.get("area");
    return [calendarResource, semesterResource, subjectResource, "horarios", "avaliacoes"].includes(area)
      ? area : overviewResource;
  });
  const [subjectScope, setSubjectScope] = useState(() => new URL(window.location.href).searchParams.get("disciplina") ?? "");
  const [semesters, setSemesters] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [filter, setFilter] = useState("");
  const [editor, setEditor] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([request(semesterResource, options), request(subjectResource, options)])
      .then(([semesterList, subjectList]) => {
        setSemesters(semesterList);
        setSubjects(subjectList);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
          setError(failure.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const isSemester = resource === semesterResource;
  const isCalendar = resource === calendarResource;
  const label = isSemester ? "semestre" : "disciplina";
  const title = isSemester ? "Semestres" : "Disciplinas";
  const createLabel = `Cadastrar ${label}`;
  const semestersById = new Map(semesters.map((semester) => [semester.id, semester]));
  const records = isSemester
    ? [...semesters].sort((left, right) => right.inicio.localeCompare(left.inicio) || right.id - left.id)
    : subjects.filter(({ semestre_id }) => !filter || semestre_id === Number(filter))
        .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"));
  const canCreate = isSemester || semesters.length > 0;
  const countLabel = `${records.length} ${records.length === 1 ? label : title.toLowerCase()}`;

  function navigate(next, { subject, week } = {}) {
    const url = new URL(window.location.href);
    url.searchParams.set("area", next);
    if (subject) url.searchParams.set("disciplina", subject);
    else url.searchParams.delete("disciplina");
    if (week) url.searchParams.set("semana", week);
    window.history.replaceState(null, "", url);
    setSubjectScope(subject ? String(subject) : "");
    setResource(next);
    setEditor(null);
    if (!loadFailed) setError("");
    setNotice("");
  }

  function openEditor(record = null) {
    setEditor({ record });
    setError("");
    setNotice("");
  }

  function openRemoval(record) {
    setRemoval(record);
    setError("");
    setNotice("");
  }

  function dismissDialog() {
    setEditor(null);
    setRemoval(null);
    setError("");
  }

  function retry() {
    setLoading(true);
    setLoadFailed(false);
    setError("");
    setAttempt((previous) => previous + 1);
  }

  async function save(body) {
    setBusy(true);
    setError("");
    const id = editor.record?.id;
    try {
      const saved = await request(resource, { id, method: id ? "PUT" : "POST", body });
      const setRecords = isSemester ? setSemesters : setSubjects;
      setRecords((previous) => id
        ? previous.map((record) => record.id === id ? saved : record)
        : [...previous, saved]);
      if (!isSemester && filter && Number(filter) !== saved.semestre_id) setFilter(String(saved.semestre_id));
      setEditor(null);
      setNotice(id ? `Alterações em “${saved.nome}” salvas.` : `Cadastro de “${saved.nome}” concluído.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const record = removal;
    const setRecords = isSemester ? setSemesters : setSubjects;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(resource, { id: record.id, method: "DELETE" });
      setRecords((previous) => previous.filter(({ id }) => id !== record.id));
      if (isSemester && Number(filter) === record.id) setFilter("");
      setRemoval(null);
      setNotice(`Registro “${record.nome}” excluído.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
          <span>Planejamento<br /> Acadêmico</span>
        </div>
        <nav aria-label="Navegação principal">
          <button aria-current={resource === overviewResource ? "page" : undefined} onClick={() => navigate(overviewResource)} disabled={busy}>
            <span className="nav-icon overview-icon" aria-hidden="true" />
            Visão geral
          </button>
          <button aria-current={isCalendar ? "page" : undefined} onClick={() => navigate(calendarResource)} disabled={busy}>
            <span className="nav-icon calendar" aria-hidden="true" />
            Agenda
          </button>
          <button aria-current={[subjectResource, "horarios"].includes(resource) ? "page" : undefined} onClick={() => navigate(subjectResource)} disabled={busy}>
            <span className="nav-icon book" aria-hidden="true" />
            Disciplinas
          </button>
          <button aria-current={resource === "avaliacoes" ? "page" : undefined} onClick={() => navigate("avaliacoes")} disabled={busy}>
            <span className="nav-icon grades-icon" aria-hidden="true" />
            Avaliações
          </button>
          <button aria-current={isSemester ? "page" : undefined} onClick={() => navigate(semesterResource)} disabled={busy}>
            <span className="nav-icon terms" aria-hidden="true" />
            Semestres
          </button>
        </nav>
      </aside>
      <main id="conteudo" tabIndex={-1}>
        {resource === overviewResource ? <Overview onNavigate={navigate} /> : isCalendar ? (
          <Calendar subjects={subjects} semesters={semesters} subjectsLoading={loading}
            subjectsError={loadFailed} onRetrySubjects={retry}
            onOpenSource={(item) => navigate(item.origem === "horario" ? "horarios" : "avaliacoes", { subject: item.disciplina_id })} />
        ) : resource === "horarios" || resource === "avaliacoes" ? (
          <AcademicRecords key={`${resource}:${subjectScope}`} kind={resource}
            subjects={subjects} semesters={semesters} initialSubject={subjectScope}
            loading={loading} error={loadFailed} onRetry={retry} onSubjects={() => navigate(subjectResource)} />
        ) : <>
        <header className="page-header">
          <div>
            <h1>{title}</h1>
            <p>{isSemester ? "Organize seus períodos letivos e consulte o histórico."
              : "Organize suas matérias por semestre e consulte os critérios de cada uma."}</p>
          </div>
          {!loading && !loadFailed && records.length > 0 && (
            <button className="button primary" onClick={() => openEditor()} disabled={busy}>
              <span className="plus" aria-hidden="true" />{createLabel}
            </button>
          )}
        </header>
        <div className="status-toast" role="status">{notice && <p className="feedback success">{notice}</p>}</div>
        {loading && <p className="state-message" role="status">Carregando {title.toLowerCase()}…</p>}
        {loadFailed && (
          <div className="state-message">
            <p role="alert" className="feedback error">{error}</p>
            <button className="button secondary" onClick={retry}>Recarregar registros</button>
          </div>
        )}
        {editor && (
          <RegistrationForm key={`${resource}-${editor.record?.id ?? "new"}`} resource={resource} record={editor.record}
            semesters={semesters} filter={filter} busy={busy} error={error} onSubmit={save} onCancel={dismissDialog} />
        )}
        {removal && (
          <Modal title={`Excluir ${label}`} description={`O registro “${removal.nome}” será excluído permanentemente.`}
            busy={busy} onDismiss={dismissDialog}>
            {error && <p role="alert" className="feedback error">{error}</p>}
            <div className="actions form-actions">
              <button className="button secondary" autoFocus onClick={dismissDialog} disabled={busy}>Cancelar</button>
              <button className="button danger-solid" onClick={remove} disabled={busy}>
                {busy ? "Excluindo…" : "Confirmar exclusão"}
              </button>
            </div>
          </Modal>
        )}
        {!loading && !loadFailed && (
          <section className="ledger" aria-label={`Lista de ${title.toLowerCase()}`}>
            <div className="ledger-toolbar">
              <p className="record-count" aria-live="polite">{countLabel}</p>
              {!isSemester && semesters.length > 0 && (
                <label className="filter">
                  <span>Filtrar por semestre</span>
                  <select value={filter} onChange={(event) => setFilter(event.target.value)}>
                    <option value="">Todos os semestres</option>
                    {semesters.map(({ id, nome }) => <option key={id} value={id}>{nome}</option>)}
                  </select>
                </label>
              )}
            </div>
            {records.length === 0 ? (
              <div className="empty">
                <h2>{canCreate
                  ? isSemester ? "Nenhum semestre cadastrado" : "Nenhuma disciplina cadastrada"
                  : "Primeiro, cadastre um semestre"}</h2>
                <p>{canCreate
                  ? isSemester ? "Crie um período letivo para reunir as disciplinas que você vai cursar."
                    : "No cadastro, informe a carga horária, a média mínima e o limite de faltas."
                  : "Cada disciplina precisa estar vinculada a um período letivo."}</p>
                {canCreate ? (
                  <button className="button primary" onClick={() => openEditor()}>
                    <span className="plus" aria-hidden="true" />{createLabel}
                  </button>
                ) : (
                  <button className="button primary" onClick={() => {
                    navigate(semesterResource);
                    openEditor();
                  }}>Cadastrar semestre</button>
                )}
              </div>
            ) : (
              <ul className="records" role="list">
                {records.map((record) => (
                  <RecordRow key={record.id} record={record} isSemester={isSemester}
                    semester={semestersById.get(record.semestre_id)} busy={busy}
                    onEdit={() => openEditor(record)} onRemove={() => openRemoval(record)}
                    onSchedule={() => navigate("horarios", { subject: record.id })} />
                ))}
              </ul>
            )}
          </section>
        )}
        </>}
      </main>
    </div>
  );
}

function RecordRow({ record, isSemester, semester, busy, onEdit, onRemove, onSchedule }) {
  return (
    <li className="record">
      <div className="record-name">
        <h2>{record.nome}</h2>
        {isSemester ? (
          <p className={record.status === "ativo" ? "semester-status active" : "semester-status"}>
            {record.status === "ativo" ? "Ativo" : "Encerrado"}
          </p>
        ) : (
          <p>{[record.codigo, semester?.nome, record.professor].filter(Boolean).join(" · ")}</p>
        )}
      </div>
      {isSemester ? (
        <dl className="record-details two">
          <div><dt>Início</dt><dd><time dateTime={record.inicio}>{date.format(new Date(record.inicio))}</time></dd></div>
          <div><dt>Término</dt><dd><time dateTime={record.fim}>{date.format(new Date(record.fim))}</time></dd></div>
        </dl>
      ) : (
        <dl className="record-details">
          <div><dt>Carga horária</dt><dd>{number.format(record.carga_horaria)} h-aula</dd></div>
          <div><dt>Média mínima</dt><dd>{number.format(record.media_minima)}</dd></div>
          <div><dt>Limite de faltas</dt><dd>{number.format(record.limite_faltas_percentual)}%</dd></div>
        </dl>
      )}
      <div className="actions record-actions">
        {!isSemester && <button className="button secondary" onClick={onSchedule}
          aria-label={`Horários de ${record.nome}`} disabled={busy}>Horários</button>}
        <button className="button secondary" onClick={onEdit}
          aria-label={`Editar ${record.nome}`} disabled={busy}>Editar</button>
        <button className="button danger" onClick={onRemove}
          aria-label={`Excluir ${record.nome}`} disabled={busy}>Excluir</button>
      </div>
    </li>
  );
}

createRoot(document.getElementById("root")).render(<App />);
