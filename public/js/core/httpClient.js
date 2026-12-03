/* =====================================================================
   SRP + DIP · Cliente HTTP desacoplado (única responsabilidad: transporte)
   ===================================================================== */
export class HttpClient {
  constructor(getToken) {
    this.getToken = getToken;
  }

  async json(url, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const token = this.getToken?.();
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json().catch(() => ({ ok: false, error: 'Respuesta inválida del servidor' }));
    if (!data.ok) throw new Error(data.error || `Error HTTP ${res.status}`);
    return data;
  }

  async text(url, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    const token = this.getToken?.();
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(url, { ...opts, headers });
    return { status: res.status, text: await res.text() };
  }
}
