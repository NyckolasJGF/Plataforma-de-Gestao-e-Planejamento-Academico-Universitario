import React, { useEffect, useState } from "react";

import { addDays, agendaKey, dateKey, displayTime, monday, overlaps } from "./agenda-dates.js";
import { request } from "./api.js";
import "./academic.css";

const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
const weekRange = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" });
const examDate = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const grade = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export function Overview({ onNavigate }) {
  const [week, setWeek] = useState(() => monday(new Date()));
  const [report, setReport] = useState(null);
  const [failure, setFailure] = useState("");
  const [revision, setRevision] = useState(0);
  const loading = report?.week !== week && !failure;

  useEffect(() => {
    const controller = new AbortController();
    request("visao-geral", {
      query: { inicio: week.toISOString(), fim: addDays(week, 7).toISOString(), agora: new Date().toISOString() },
      signal: controller.signal,
    }).then((data) => {
      if (!controller.signal.aborted) setReport({ week, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setFailure(error.message);
    });
    return () => controller.abort();
  }, [week, revision]);

  function moveWeek(next) {
    setFailure("");
    setWeek(next);
  }

  const data = report?.data;
  const visibleWeek = report?.week ?? week;
  const end = addDays(visibleWeek, 6);
  return (
    <>
      <header className="page-header academic-header">
        <div><h1>Visão geral</h1><p>Seu semestre em aulas, provas e notas.</p></div>
      </header>
      {loading && !report && <p role="status">Carregando visão geral…</p>}
      {failure && <div className="overview-error">
        <p role="alert" className="feedback error">{failure}</p>
        <button className="button secondary" onClick={() => { setFailure(""); setRevision((value) => value + 1); }}>Recarregar resumo</button>
      </div>}
      {data && (
        <div className="overview-body">
          <dl className="overview-stats" aria-label="Indicadores acadêmicos">
            <Stat label="Disciplinas ativas" value={data.disciplinas_ativas} />
            <Stat label="Aulas na semana" value={data.aulas_na_semana} />
            <Stat label="Provas nos próximos 7 dias" value={data.total_provas} />
            <Stat label="Média das disciplinas ativas" value={data.media_geral === null ? "—" : grade.format(data.media_geral)} />
          </dl>
          <section className="overview-week" aria-labelledby="resumo-semanal">
            <header className="overview-section-head">
              <div>
                <h2 id="resumo-semanal">Agenda da semana</h2>
                <p role="status">{loading ? "Carregando semana…" : weekRange.formatRange(visibleWeek, end)}</p>
              </div>
              <div className="actions">
                <button className="button overview-week-nav" aria-label="Resumo da semana anterior"
                  onClick={() => moveWeek(addDays(week, -7))}>←</button>
                <button className="button overview-week-nav" aria-label="Resumo da próxima semana"
                  onClick={() => moveWeek(addDays(week, 7))}>→</button>
                <button className="button overview-open" onClick={() => onNavigate("agenda", { week: dateKey(visibleWeek) })}>
                  Abrir Agenda <span aria-hidden="true">↗</span>
                </button>
              </div>
            </header>
            <div className="overview-grid" aria-busy={loading}>
              {Array.from({ length: 7 }, (_, index) => {
                const day = addDays(visibleWeek, index);
                const next = addDays(day, 1);
                const items = data.semana.filter((item) => overlaps(item, day, next));
                return (
                  <div key={index} className="overview-day">
                    <h3><span>{weekday.format(day).replace(".", "")}</span> <time dateTime={dateKey(day)}>{day.getDate()}</time></h3>
                    {items.length > 0 && <ul>{items.slice(0, 2).map((item) => (
                      <li key={agendaKey(item)} data-category={item.categoria}>
                        <small>{displayTime(item, day, next)}</small><strong>{item.titulo}</strong>
                      </li>
                    ))}</ul>}
                    {items.length > 2 && <p>+ {items.length - 2} na Agenda</p>}
                  </div>
                );
              })}
            </div>
            {data.semana.length === 0 && <p className="overview-empty">Nenhum compromisso nesta semana.</p>}
          </section>
          <div className="overview-lower">
            <section aria-labelledby="resumo-provas">
              <h2 id="resumo-provas">Próximas provas</h2>
              {data.provas.length === 0 ? <p>Nenhuma prova nos próximos 7 dias.</p> : (
                <ul>{data.provas.map((item) => (
                  <li key={agendaKey(item)}>
                    <strong>{item.titulo}</strong>
                    <time dateTime={item.inicio}>{examDate.format(new Date(item.inicio))}</time>
                  </li>
                ))}</ul>
              )}
            </section>
            <section aria-labelledby="resumo-alertas">
              <h2 id="resumo-alertas">Alertas de notas</h2>
              {data.alertas.length === 0 ? <p>Nenhum alerta nas notas registradas.</p> : (
                <ul>{data.alertas.map((item) => (
                  <li key={item.disciplina_id}>
                    <button className="overview-alert-link" onClick={() => onNavigate("avaliacoes", { subject: item.disciplina_id })}>
                      <strong>{item.nome}</strong>
                      <span>{item.situacao === "inalcancavel" ? "Média mínima inalcançável" : "Média final abaixo da meta"}</span>
                    </button>
                  </li>
                ))}</ul>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}

function Stat({ label, value }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}
