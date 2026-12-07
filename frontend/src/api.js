export async function request(resource, { id, method = "GET", body, signal, query } = {}) {
  const path = id === undefined ? resource : `${resource}/${id}`;
  const search = query ? `?${new URLSearchParams(query)}` : "";
  let response;

  try {
    response = await fetch(`/api/${path}${search}`, {
      method,
      signal,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Não foi possível conectar à API. Confira se o backend está em execução.");
  }

  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const detail = data?.detail;
    if (typeof detail === "string") throw new Error(detail);
    if (typeof detail?.mensagem === "string") {
      const error = new Error(detail.mensagem);
      error.status = response.status;
      error.detail = detail;
      throw error;
    }
    if (Array.isArray(detail)) {
      const messages = detail.map(({ loc, msg }) => {
        const field = loc.at(-1);
        const message = msg.replace(/^Value error, /, "");
        return field && field !== "body" ? `${field}: ${message}` : message;
      });
      throw new Error(messages.join(" "));
    }
    throw new Error("A API não respondeu como esperado. Confira se o backend está em execução.");
  }
  return data;
}
