// Events page: filterable list + create/edit form (shared with calendar & dashboard)
import { api } from './api.js';
import { icons, esc, money, fmtDate, MONTHS, statusBadge, typeBadge, EVENT_TYPES, STATUSES, openModal, closeModal, confirmDialog, toast, emptyState, loading } from './ui.js';

let filters = { q: '', status: '', event_type: '' };
let refreshFn = () => {};

export function setEventRefresh(fn) { refreshFn = fn; }
export function setEventFilters(f) { filters = { ...filters, ...f }; }

export async function renderEvents(container) {
  container.innerHTML = loading();
  let events;
  try {
    ({ events } = await api('events.list', filters));
  } catch (e) { container.innerHTML = `<div class="card card-pad">${esc(e.message)}</div>`; return; }

  container.innerHTML = `
    <div class="filters">
      <input class="filter-input" id="ev-q" placeholder="Pesquisar evento, cliente, local…" value="${esc(filters.q)}">
      <select class="select" id="ev-status">
        <option value="">Todos os estados</option>
        ${STATUSES.map(s => `<option value="${s.v}" ${filters.status === s.v ? 'selected' : ''}>${s.l}</option>`).join('')}
      </select>
      <select class="select" id="ev-type">
        <option value="">Todos os tipos</option>
        ${EVENT_TYPES.map(t => `<option ${filters.event_type === t ? 'selected' : ''}>${t}</option>`).join('')}
      </select>
      <div style="flex:1"></div>
      <span class="muted" style="font-size:13px;font-weight:700">${events.length} evento${events.length === 1 ? '' : 's'}</span>
      <button class="btn btn-primary btn-sm" id="ev-new">${icons.plus}Novo evento</button>
    </div>
    <div class="card">
      ${events.length ? `
      <div class="table-wrap"><table class="tbl">
        <thead><tr>
          <th>Evento</th><th>Cliente</th><th>Data</th><th>Local</th><th>Valor</th><th>Estado</th><th></th>
        </tr></thead>
        <tbody>
          ${events.map(ev => `
          <tr data-id="${ev.id}">
            <td data-label="Evento"><div class="ev-title">${esc(ev.title)}</div><div class="ev-sub">${typeBadge(ev.event_type)}</div></td>
            <td data-label="Cliente"><div style="font-weight:600">${esc(ev.client_name) || '—'}</div><div class="ev-sub">${esc(ev.client_phone || ev.client_email)}</div></td>
            <td data-label="Data"><div style="font-weight:600">${fmtDate(ev.event_date)}</div></td>
            <td data-label="Local" style="max-width:180px"><div style="font-weight:600">${esc(ev.location) || '—'}</div><div class="ev-sub">${esc(ev.zone)}</div></td>
            <td data-label="Valor" class="num">${money(ev.price)}</td>
            <td data-label="Estado">${statusBadge(ev.status)}</td>
            <td data-label=""><div class="row-actions">
              <button class="icon-btn" data-edit="${ev.id}" title="Editar">${icons.edit}</button>
              <button class="icon-btn danger" data-del="${ev.id}" title="Eliminar">${icons.trash}</button>
            </div></td>
          </tr>`).join('')}
        </tbody>
      </table></div>` : emptyState({
        icon: 'events', title: 'Sem eventos', text: 'Ainda não há eventos com estes filtros. Crie o primeiro evento da agenda.',
        action: `<button class="btn btn-primary" id="ev-empty-new">${icons.plus}Criar evento</button>`,
      })}
    </div>`;

  const q = container.querySelector('#ev-q');
  let deb;
  q?.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => { filters.q = q.value; renderEvents(container); }, 350); });
  container.querySelector('#ev-status')?.addEventListener('change', e => { filters.status = e.target.value; renderEvents(container); });
  container.querySelector('#ev-type')?.addEventListener('change', e => { filters.event_type = e.target.value; renderEvents(container); });
  container.querySelector('#ev-new')?.addEventListener('click', () => openEventForm(null));
  container.querySelector('#ev-empty-new')?.addEventListener('click', () => openEventForm(null));

  container.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', async () => {
    const { event } = await api('events.get', { id: btn.dataset.edit });
    if (event) openEventForm(event);
  }));
  container.querySelectorAll('[data-del]').forEach(btn => btn.addEventListener('click', () => {
    const ev = events.find(x => x.id === btn.dataset.del);
    confirmDialog({
      title: 'Eliminar evento',
      message: `Tem a certeza que deseja eliminar "${ev?.title}"? Esta ação não pode ser revertida.`,
      onConfirm: async () => {
        try { await api('events.delete', { id: btn.dataset.del }); toast('Evento eliminado.'); refreshFn(); }
        catch (e) { toast(e.message, 'err'); }
      },
    });
  }));
}

export function openEventForm(ev, presetDate) {
  const isEdit = !!ev;
  const v = ev || {
    client_name: '', client_phone: '', client_email: '', event_type: '',
    event_date: presetDate || '', location: '', zone: '',
    price: '', status: 'confirmado', notes: '',
  };
  const fld = (label, inner, full) => `<div class="fld ${full ? 'full' : ''}"><label>${label}</label>${inner}</div>`;
  const sel = (id, opts, cur) => `<select id="${id}">${opts.map(o => typeof o === 'string'
    ? `<option ${o === cur ? 'selected' : ''}>${o}</option>`
    : `<option value="${o.v}" ${o.v === cur ? 'selected' : ''}>${o.l}</option>`).join('')}</select>`;

  const modal = openModal({
    title: isEdit ? 'Editar evento' : 'Novo evento',
    wide: true,
    body: `<form id="ev-form" class="form-grid" novalidate>
      <div class="full row3">
        ${fld('Data *', `<input id="f-date" type="date" value="${esc((v.event_date || '').slice(0, 10))}">`)}
        ${fld('Dia da Semana', `<input id="f-dow" readonly tabindex="-1">`)}
        ${fld('Mês', `<input id="f-month" readonly tabindex="-1">`)}
      </div>
      ${fld('Tipo de Evento *', `<select id="f-type"><option value="">Selecionar tipo</option>${EVENT_TYPES.map(t => `<option ${t === v.event_type ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}
      ${fld('Estado', sel('f-status', STATUSES, v.status))}
      ${fld('Nome do Cliente *', `<input id="f-client" placeholder="Nome completo" value="${esc(v.client_name)}">`)}
      ${fld('Contato', `<input id="f-contact" placeholder="Telefone ou email" value="${esc(v.client_phone || v.client_email)}">`)}
      ${fld('Local', `<input id="f-location" placeholder="Local do evento" value="${esc(v.location)}">`)}
      ${fld('Zona', `<input id="f-zone" placeholder="Zona / Região" value="${esc(v.zone)}">`)}
      ${fld('Preço (€)', `<input id="f-price" type="number" min="0" step="0.01" placeholder="0.00" value="${esc(v.price)}">`)}
      <div></div>
      ${fld('Notas', `<textarea id="f-notes" placeholder="Observações adicionais...">${esc(v.notes)}</textarea>`, true)}
    </form>`,
    footer: `<button class="btn btn-ghost" data-close>Cancelar</button>
      <button class="btn btn-primary" id="ev-save">${icons.check}${isEdit ? 'Guardar alterações' : 'Criar evento'}</button>`,
  });

  // auto weekday / month from the chosen date
  const DOW_FULL = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const syncDate = () => {
    const val = modal.querySelector('#f-date').value;
    const dow = modal.querySelector('#f-dow'), mo = modal.querySelector('#f-month');
    if (!val) { dow.value = ''; mo.value = ''; return; }
    const [yy, mm, dd] = val.split('-').map(Number);
    const d = new Date(yy, mm - 1, dd);
    dow.value = DOW_FULL[d.getDay()];
    mo.value = MONTHS[mm - 1][0].toUpperCase() + MONTHS[mm - 1].slice(1);
  };
  modal.querySelector('#f-date').addEventListener('change', syncDate);
  syncDate();

  const save = async () => {
    const g = id => modal.querySelector('#' + id).value;
    if (!g('f-date')) { toast('Indique a data do evento.', 'err'); modal.querySelector('#f-date').focus(); return; }
    if (!g('f-type')) { toast('Selecione o tipo de evento.', 'err'); modal.querySelector('#f-type').focus(); return; }
    if (!g('f-client').trim()) { toast('Indique o nome do cliente.', 'err'); modal.querySelector('#f-client').focus(); return; }
    const contact = g('f-contact').trim();
    const isEmail = contact.includes('@');
    const payload = {
      title: `${g('f-type')} — ${g('f-client').trim()}`,
      event_type: g('f-type'), status: g('f-status'),
      event_date: g('f-date'),
      location: g('f-location'), zone: g('f-zone'),
      client_name: g('f-client'),
      client_phone: isEmail ? '' : contact,
      client_email: isEmail ? contact : '',
      price: g('f-price'), notes: g('f-notes'),
    };
    const btn = modal.querySelector('#ev-save');
    btn.disabled = true;
    try {
      if (isEdit) await api('events.update', { id: ev.id, event: payload });
      else await api('events.create', { event: payload });
      closeModal();
      toast(isEdit ? 'Evento atualizado.' : 'Evento criado.');
      refreshFn();
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; }
  };
  modal.querySelector('#ev-save').addEventListener('click', save);
  modal.querySelector('#ev-form').addEventListener('submit', e => { e.preventDefault(); save(); });
}