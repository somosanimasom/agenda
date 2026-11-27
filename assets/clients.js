// Clients: aggregated from events, with contact info and spend
import { api } from './api.js';
import { icons, esc, money, fmtDate, loading, emptyState } from './ui.js';

export async function renderClients(container, refresh, navigate) {
  container.innerHTML = loading();
  let clients;
  try { ({ clients } = await api('clients.list')); }
  catch (e) { container.innerHTML = `<div class="card card-pad">${esc(e.message)}</div>`; return; }

  if (!clients.length) {
    container.innerHTML = `<div class="card">${emptyState({
      icon: 'clients', title: 'Sem clientes ainda',
      text: 'Os clientes são criados automaticamente a partir dos eventos. Adicione um evento com o nome do cliente.',
    })}</div>`;
    return;
  }

  const initials = name => name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('');

  container.innerHTML = `
    <div class="section-head">
      <h3 style="font-size:16px">${clients.length} cliente${clients.length === 1 ? '' : 's'}</h3>
      <div class="spacer"></div>
      <span class="muted" style="font-size:13px">Ordenados por valor total</span>
    </div>
    <div class="client-grid">
      ${clients.map(c => `
      <div class="card client-card">
        <div class="client-top">
          <div class="client-av">${esc(initials(c.name))}</div>
          <div><div class="nm">${esc(c.name)}</div><div class="ct">Último evento: ${fmtDate(c.last_event)}</div></div>
        </div>
        <div class="client-stats">
          <div class="client-stat"><div class="v">${c.events}</div><div class="l">Eventos</div></div>
          <div class="client-stat"><div class="v">${money(c.total_spent)}</div><div class="l">Valor total</div></div>
        </div>
        <div class="client-contact">
          ${c.phone ? `<div>${icons.phone}<span>${esc(c.phone)}</span></div>` : ''}
          ${c.email ? `<div>${icons.mail}<span>${esc(c.email)}</span></div>` : ''}
          ${!c.phone && !c.email ? '<div class="muted">Sem contactos registados</div>' : ''}
        </div>
        <button class="btn btn-ghost btn-sm" data-client="${esc(c.name)}">${icons.events}Ver eventos</button>
      </div>`).join('')}
    </div>`;

  container.querySelectorAll('[data-client]').forEach(btn => btn.addEventListener('click', () => {
    navigate('/eventos', { q: btn.dataset.client });
  }));
}