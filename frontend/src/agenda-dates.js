const clock = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

export function monday(date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return addDays(day, -((day.getDay() + 6) % 7));
}

export function dateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${month}-${day}`;
}

export function localInput(date) {
  return `${dateKey(date)}T${clock.format(date)}`;
}

export function overlaps(event, start, end) {
  return new Date(event.inicio) < end && new Date(event.fim) > start;
}

export function displayTime(event, day, nextDay) {
  const start = new Date(event.inicio);
  const end = new Date(event.fim);
  if (start < day && end >= nextDay) return "Durante o dia";
  if (start < day) return `Até ${clock.format(end)}`;
  if (end >= nextDay) return `A partir de ${clock.format(start)}`;
  return `${clock.format(start)} – ${clock.format(end)}`;
}

export function readEventTimes(form) {
  const times = {};
  for (const name of ["inicio", "fim"]) {
    const input = form.elements.namedItem(name);
    const date = new Date(input.value);
    if (!Number.isFinite(date.getTime()) || localInput(date) !== input.value) {
      input.setCustomValidity("Escolha uma data e um horário válidos no fuso do dispositivo.");
      input.reportValidity();
      return null;
    }
    times[name] = date.toISOString();
  }
  return times;
}

export function agendaKey(item) {
  return item.chave ?? item.id;
}
