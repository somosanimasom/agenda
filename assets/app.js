// App shell, router and login
import { api, getToken, setToken, clearToken } from './api.js';
import { icons, esc, toast } from './ui.js';
import { renderDashboard } from './dashboard.js';
import { renderEvents, openEventForm, setEventRefresh, setEventFilters } from './events.js';
import { renderRealizados } from './realizados.js';
import { renderClients } from './clients.js';
import { renderLocais } from './locais.js';
import { renderReports } from './reports.js';
import { renderSettings } from './settings.js';

const root = document.getElementById('root');

const ROUTES = {
  '/painel': { title: 'Painel', crumb: 'Visão geral do negócio', icon: 'dashboard', render: renderDashboard },
  '/eventos': { title: 'Eventos', crumb: 'Lista e gestão de eventos', icon: 'events', render: renderEvents },
  '/realizados': { title: 'Realizados', crumb: 'Catálogo por dia, mês e ano', icon: 'check', render: renderRealizados },
  '/clientes': { title: 'Clientes', crumb: 'Contactos e histórico', icon: 'clients', render: renderClients },
  '/locais': { title: 'Locais', crumb: 'Locais por onde já passei', icon: 'pin', render: renderLocais },
  '/relatorios': { title: 'Relatórios', crumb: 'Receitas e exportação', icon: 'reports', render: renderReports },
  '/definicoes': { title: 'Definições', crumb: 'Conta e segurança', icon: 'lock', render: renderSettings },
};

let currentPath = '/painel';

// Base path: '/' on a domain root (OpenKBS), '/agenda/' etc. on GitHub Pages.
// Derived from this module's own URL so it works in any subfolder.
const BASE = new URL('../', import.meta.url).pathname.replace(/\/?$/, '/');
const url = (path, params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return BASE + path.replace(/^\//, '') + (qs ? '?' + qs : '');
};
function currentRoute() {
  let rel = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : '';
  rel = rel.replace(/(index|404)\.html$/, '').replace(/\/+$/, '');
  return rel ? '/' + rel.split('/')[0] : '/painel';
}

function navigate(path, params = {}) {
  history.pushState({}, '', url(path, params));
  route();
}

function refresh() { route(false); }

async function route(push = true) {
  const path = currentRoute();
  const params = Object.fromEntries(new URLSearchParams(location.search));

  if (!getToken()) { renderLogin(); return; }
  if (path === '/login') { history.replaceState({}, '', url('/painel')); return route(false); }

  const r = ROUTES[path];
  if (!r) { history.replaceState({}, '', url('/painel')); return route(false); }

  currentPath = path;
  renderShell(r);
  setEventRefresh(refresh);
  if (path === '/eventos') setEventFilters({ q: params.q || '', status: '', event_type: '' });

  const container = document.getElementById('page-content');
  try {
    await r.render(container, refresh, navigate);
  } catch (e) {
    container.innerHTML = `<div class="card card-pad">${esc(e.message)}</div>`;
  }
}

function renderShell(r) {
  root.innerHTML = `
    <div class="app">
      <div class="scrim" id="scrim"></div>
      <aside class="sidebar" id="sidebar">
        <div class="brand-lock">
          <div class="brand-mark">${icons.wave}</div>
          <div class="brand-name">Anima<span>Som</span></div>
        </div>
        <nav class="nav">
          <div class="nav-label">Gestão</div>
          ${Object.entries(ROUTES).map(([p, x]) => `
            <button class="nav-item ${p === currentPath ? 'active' : ''}" data-nav="${p}">
              ${icons[x.icon]}<span>${x.title}</span>
            </button>`).join('')}
        </nav>
        <div class="sidebar-foot">
          <div class="user-chip">
            <div class="avatar">AS</div>
            <div class="user-meta"><div class="nm">AnimaSom</div><div class="rl">Administrador</div></div>
            <button class="logout-btn" id="pw-shortcut" title="Alterar palavra-passe">${icons.lock}</button>
            <button class="logout-btn" id="logout" title="Terminar sessão">${icons.logout}</button>
          </div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="menu-btn" id="menu-btn">${icons.menu}</button>
          <div><h1>${r.title}</h1><div class="crumb">${r.crumb}</div></div>
          <div class="topbar-spacer"></div>
          <div class="search-box">${icons.search}<input id="global-search" placeholder="Pesquisar eventos…"></div>
          <button class="btn btn-primary" id="top-new">${icons.plus}<span>Novo evento</span></button>
        </header>
        <main class="content" id="page-content"></main>
      </div>
    </div>`;

  root.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => { closeSidebar(); navigate(b.dataset.nav); }));
  root.querySelector('#logout').addEventListener('click', () => { clearToken(); toast('Sessão terminada.'); renderLogin(); history.pushState({}, '', url('/login')); });
  root.querySelector('#pw-shortcut').addEventListener('click', () => { closeSidebar(); navigate('/definicoes'); });
  root.querySelector('#top-new').addEventListener('click', () => openEventForm(null));
  const gs = root.querySelector('#global-search');
  gs.addEventListener('keydown', e => { if (e.key === 'Enter' && gs.value.trim()) navigate('/eventos', { q: gs.value.trim() }); });

  const sidebar = root.querySelector('#sidebar');
  const scrim = root.querySelector('#scrim');
  root.querySelector('#menu-btn').addEventListener('click', () => { sidebar.classList.add('open'); scrim.classList.add('show'); });
  scrim.addEventListener('click', closeSidebar);
  function closeSidebar() { sidebar.classList.remove('open'); scrim.classList.remove('show'); }
}

function renderLogin() {
  currentPath = '/login';
  root.innerHTML = `
    <div class="login-wrap">
      <div class="login-brand">
        <div class="brand-lock">
          <div class="brand-mark">${icons.wave}</div>
          <div class="brand-name">Anima<span>Som</span></div>
        </div>
        <div class="login-hero">
          <div class="eyebrow">${icons.spark} Agenda profissional de eventos</div>
          <h1>Cada festa, <em>perfeitamente</em> organizada.</h1>
          <p>Gerir eventos, clientes e receitas num só lugar — da primeira reserva ao último aplauso.</p>
          <div class="login-feats">
            <span class="feat-chip">${icons.events} Gestão de eventos</span>
            <span class="feat-chip">${icons.clients} Clientes</span>
            <span class="feat-chip">${icons.reports} Receitas em tempo real</span>
          </div>
        </div>
        <div class="login-foot">© ${new Date().getFullYear()} AnimaSom · Animação & Som para eventos</div>
      </div>
      <div class="login-panel">
        <form class="login-card" id="login-form">
          <h2>Bem-vindo de volta</h2>
          <p class="sub">Inicie sessão para aceder à sua agenda.</p>
          <div class="field">
            <label for="login-user">Utilizador</label>
            <div class="input-wrap">${icons.user}<input class="input" id="login-user" autocomplete="username" placeholder="O seu utilizador" required></div>
          </div>
          <div class="field">
            <label for="login-pass">Palavra-passe</label>
            <div class="input-wrap">${icons.lock}<input class="input" id="login-pass" type="password" autocomplete="current-password" placeholder="••••••••" required></div>
          </div>
          <button class="btn btn-primary" type="submit" id="login-btn">Entrar na agenda</button>
          <div class="login-error" id="login-error">${icons.alert}<span></span></div>
        </form>
      </div>
    </div>`;

  const form = root.querySelector('#login-form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = root.querySelector('#login-btn');
    const err = root.querySelector('#login-error');
    err.classList.remove('show');
    btn.disabled = true; btn.textContent = 'A entrar…';
    try {
      const { token } = await api('login', {
        username: root.querySelector('#login-user').value.trim(),
        password: root.querySelector('#login-pass').value,
      });
      setToken(token);
      history.replaceState({}, '', url('/painel'));
      route(false);
    } catch (ex) {
      err.querySelector('span').textContent = ex.message;
      err.classList.add('show');
      btn.disabled = false; btn.textContent = 'Entrar na agenda';
    }
  });
}

window.addEventListener('popstate', () => route(false));
window.addEventListener('auth:expired', () => { toast('Sessão expirada.', 'err'); history.replaceState({}, '', url('/login')); renderLogin(); });

// Boot: validate existing session, then route
(async () => {
  if (getToken()) {
    try { await api('me'); } catch { clearToken(); }
  }
  route(false);
})();

// Installable app (PWA): register the service worker (relative → works in subfolders)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}