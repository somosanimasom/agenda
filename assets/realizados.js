// Realizados: catálogo automático dos eventos cuja data já passou (ou marcados
// Realizado), agrupado por Ano → Mês → Dia.
import { api } from './api.js';
import { icons, esc, money, MONTHS, typeBadge, emptyState, loading, toast } from './ui.js';
import { openEventForm } from './events.js';

const DOW_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
let filters = { year: '', month: '', q: '' };
let refreshFn = () => {};

export async function renderRealizados(container, refresh) {
  if (refresh) refreshFn = refresh;
  container.innerHTML = loading();
  let events;
  try {
    ({ events } = await api('events.list', { status: 'concluido', order: 'desc' }));
  } catch (e) { container.innerHTML = `<div class="card card-pad">${esc(e.message)}</div>`; return; }

  const years = [...new Set(events.map(e => (e.event_date || '').slice(0, 4)))].filter(Boolean).sort().reverse();
  const q = filters.q.trim().toLowerCase();
  const shown = events.filter(e => {
    const d = e.event_date || '';
    if (filters.year && d.slice(0, 4) !== filters.year) return false;
    if (filters.month && d.slice(5, 7) !== filters.month) return false;
    if (q && !`${e.title} ${e.client_name} ${e.location}`.toLowerCase().includes(q)) return false;
    return true;
  });

  // group by year-month, descending
  const groups = [];
  shown.forEach(e => {
    const key = (e.event_date || '').slice(0, 7);
    let g = groups.find(x => x.key === key);
    if (!g) { g = { key, events: [] }; groups.push(g); }
    g.events.push(e);
  });

  container.innerHTML = `
    <div class="filters">
      <input class="filter-input" id="rl-q" placeholder="Pesquisar evento, cliente, local…" value="${esc(filters.q)}">
      <select class="select" id="rl-year">
        <option value="">Todos os anos</option>
        ${years.map(y => `<option ${filters.year === y ? 'selected' : ''}>${y}</option>`).join('')}
      </select>
      <select class="select" id="rl-month">
        <option value="">Todos os meses</option>
        ${MONTHS.map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${filters.month === String(i + 1).padStart(2, '0') ? 'selected' : ''}>${m[0].toUpperCase() + m.slice(1)}</option>`).join('')}
      </select>
      <div style="flex:1"></div>
      <span class="muted" style="font-size:13px;font-weight:700">${shown.length} realizado${shown.length === 1 ? '' : 's'}</span>
    </div>
    ${groups.length ? groups.map(g => {
      const [yy, mm] = g.key.split('-');
      const gTotal = g.events.reduce((s, e) => s + (Number(e.price) || 0), 0);
      return `
      <div class="card" style="margin-bottom:16px">
        <div class="card-pad" style="padding-bottom:0">
          <div class="section-head"><h3>${MONTHS[+mm - 1][0].toUpperCase() + MONTHS[+mm - 1].slice(1)} ${yy}</h3>
            <span class="muted" style="font-size:12.5px">${g.events.length} evento${g.events.length === 1 ? '' : 's'} · ${money(gTotal)}</span></div>
        </div>
        <div class="table-wrap"><table class="tbl">
          <thead><tr><th>Dia</th><th>Evento</th><th>Cliente</th><th>Local</th><th style="text-align:right">Valor</th><th></th></tr></thead>
          <tbody>${g.events.map(ev => {
            const [y, m, d] = (ev.event_date || '').slice(0, 10).split('-');
            const dow = ev.event_date ? DOW_SHORT[new Date(+y, +m - 1, +d).getDay()] : '';
            return `
            <tr data-id="${ev.id}">
              <td data-label="Dia"><div class="rl-day"><span class="d">${+d}</span><span class="w">${dow}</span></div></td>
              <td data-label="Evento"><div class="ev-title">${esc(ev.title)}</div><div class="ev-sub">${typeBadge(ev.event_type)}</div></td>
              <td data-label="Cliente"><div style="font-weight:600">${esc(ev.client_name) || '—'}</div></td>
              <td data-label="Local" style="max-width:180px"><div style="font-weight:600">${esc(ev.location) || '—'}</div><div class="ev-sub">${esc(ev.zone)}</div></td>
              <td data-label="Valor" class="num">${money(ev.price)}</td>
              <td data-label=""><div class="row-actions">
                <button class="icon-btn" data-edit="${ev.id}" title="Editar">${icons.edit}</button>
              </div></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>
      </div>`;
    }).join('') : emptyState({
      icon: 'check', title: 'Sem eventos realizados',
      text: 'Os eventos passam automaticamente para aqui depois de chegar ao fim da data do evento.',
    })}`;

  const qi = container.querySelector('#rl-q');
  let deb;
  qi?.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => { filters.q = qi.value; renderRealizados(container); }, 350); });
  container.querySelector('#rl-year')?.addEventListener('change', e => { filters.year = e.target.value; renderRealizados(container); });
  container.querySelector('#rl-month')?.addEventListener('change', e => { filters.month = e.target.value; renderRealizados(container); });
  container.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', async () => {
    try {
      const { event } = await api('events.get', { id: btn.dataset.edit });
      if (event) openEventForm(event);
    } catch (e) { toast(e.message, 'err'); }
  }));
}