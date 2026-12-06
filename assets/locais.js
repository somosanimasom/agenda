// Locais: registo pessoal dos locais por onde a AnimaSom já passou
import { api } from './api.js';
import { icons, esc, fmtDate, openModal, closeModal, confirmDialog, toast, emptyState, loading } from './ui.js';

let filters = { q: '' };
let refreshFn = () => {};

export async function renderLocais(container, refresh) {
  if (refresh) refreshFn = refresh;
  container.innerHTML = loading();
  let venues;
  try {
    ({ venues } = await api('venues.list', filters));
  } catch (e) { container.innerHTML = `<div class="card card-pad">${esc(e.message)}</div>`; return; }

  container.innerHTML = `
    <div class="filters">
      <input class="filter-input" id="lc-q" placeholder="Pesquisar local, zona, notas…" value="${esc(filters.q)}">
      <div style="flex:1"></div>
      <span class="muted" style="font-size:13px;font-weight:700">${venues.length} local${venues.length === 1 ? '' : 'ais'}</span>
      <button class="btn btn-primary btn-sm" id="lc-new">${icons.plus}Novo local</button>
    </div>
    <div class="card">
      ${venues.length ? `
      <div class="table-wrap"><table class="tbl">
        <thead><tr>
          <th>Local</th><th>Zona / Região</th><th>Data</th><th>Notas</th><th></th>
        </tr></thead>
        <tbody>
          ${venues.map(v => `
          <tr data-id="${v.id}">
            <td data-label="Local"><div class="ev-title">${esc(v.name)}</div></td>
            <td data-label="Zona">${esc(v.zone) || '—'}</td>
            <td data-label="Data" class="num">${v.visit_date ? fmtDate(v.visit_date) : '—'}</td>
            <td data-label="Notas" style="max-width:280px"><div class="ev-sub note-clamp">${esc(v.notes) || '—'}</div></td>
            <td data-label=""><div class="row-actions">
              <button class="icon-btn" data-edit="${v.id}" title="Editar">${icons.edit}</button>
              <button class="icon-btn danger" data-del="${v.id}" title="Eliminar">${icons.trash}</button>
            </div></td>
          </tr>`).join('')}
        </tbody>
      </table></div>` : emptyState({
        icon: 'pin', title: 'Sem locais', text: 'Ainda não registou nenhum local. Guarde os espaços por onde já passou.',
        action: `<button class="btn btn-primary" id="lc-empty-new">${icons.plus}Registar local</button>`,
      })}
    </div>`;

  const q = container.querySelector('#lc-q');
  let deb;
  q?.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => { filters.q = q.value; renderLocais(container); }, 350); });
  container.querySelector('#lc-new')?.addEventListener('click', () => openVenueForm(null));
  container.querySelector('#lc-empty-new')?.addEventListener('click', () => openVenueForm(null));

  container.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', async () => {
    const { venue } = await api('venues.get', { id: btn.dataset.edit });
    if (venue) openVenueForm(venue);
  }));
  container.querySelectorAll('[data-del]').forEach(btn => btn.addEventListener('click', () => {
    const v = venues.find(x => x.id === btn.dataset.del);
    confirmDialog({
      title: 'Eliminar local',
      message: `Tem a certeza que deseja eliminar "${v?.name}"? Esta ação não pode ser revertida.`,
      onConfirm: async () => {
        try { await api('venues.delete', { id: btn.dataset.del }); toast('Local eliminado.'); refreshFn(); }
        catch (e) { toast(e.message, 'err'); }
      },
    });
  }));
}

export function openVenueForm(v) {
  const isEdit = !!v;
  const val = v || { name: '', zone: '', visit_date: '', notes: '' };
  const fld = (label, inner, full) => `<div class="fld ${full ? 'full' : ''}"><label>${label}</label>${inner}</div>`;

  const modal = openModal({
    title: isEdit ? 'Editar local' : 'Novo local',
    body: `<form id="lc-form" class="form-grid" novalidate>
      ${fld('Nome do local *', `<input id="v-name" placeholder="Ex.: Quinta O Casão" value="${esc(val.name)}">`, true)}
      ${fld('Zona / Região', `<input id="v-zone" placeholder="Zona / Região" value="${esc(val.zone)}">`)}
      ${fld('Data da visita', `<input id="v-date" type="date" value="${esc((val.visit_date || '').slice(0, 10))}">`)}
      ${fld('Notas', `<textarea id="v-notes" placeholder="Observações sobre o local...">${esc(val.notes)}</textarea>`, true)}
    </form>`,
    footer: `<button class="btn btn-ghost" data-close>Cancelar</button>
      <button class="btn btn-primary" id="lc-save">${icons.check}${isEdit ? 'Guardar alterações' : 'Registar local'}</button>`,
  });

  const save = async () => {
    const g = id => modal.querySelector('#' + id).value;
    if (!g('v-name').trim()) { toast('Indique o nome do local.', 'err'); modal.querySelector('#v-name').focus(); return; }
    const payload = { name: g('v-name'), zone: g('v-zone'), visit_date: g('v-date'), notes: g('v-notes') };
    const btn = modal.querySelector('#lc-save');
    btn.disabled = true;
    try {
      if (isEdit) await api('venues.update', { id: v.id, venue: payload });
      else await api('venues.create', { venue: payload });
      closeModal();
      toast(isEdit ? 'Local atualizado.' : 'Local registado.');
      refreshFn();
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; }
  };
  modal.querySelector('#lc-save').addEventListener('click', save);
  modal.querySelector('#lc-form').addEventListener('submit', e => { e.preventDefault(); save(); });
}