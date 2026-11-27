// API client — direct Lambda URL (CORS enabled)
const API_BASE = 'https://ehhulsselttfutsc2ldov2v2ra0waewk.lambda-url.eu-central-1.on.aws/';
const TOKEN_KEY = 'animasom_token';

export function getToken() { return localStorage.getItem(TOKEN_KEY); }
export function setToken(t) { localStorage.setItem(TOKEN_KEY, t); }
export function clearToken() { localStorage.removeItem(TOKEN_KEY); }

export async function api(action, payload = {}) {
  const res = await fetch(API_BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, token: getToken(), ...payload }),
  });
  let data;
  try { data = await res.json(); } catch { throw new Error('Resposta inválida do servidor.'); }
  if (res.status === 401) {
    clearToken();
    if (action !== 'login') { window.dispatchEvent(new CustomEvent('auth:expired')); }
    throw new Error(data.error === 'invalid_credentials' ? 'Utilizador ou palavra-passe incorretos.' : 'Sessão expirada. Inicie sessão novamente.');
  }
  if (!res.ok) throw new Error(data.error || 'Erro no servidor.');
  return data;
}