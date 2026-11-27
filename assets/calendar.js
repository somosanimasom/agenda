// Calendar: month grid with event chips, day detail modal
import { api } from './api.js';
import { icons, esc, money, MONTHS, DOW, statusLabel, todayISO, openModal, closeModal, loading, toast } from './ui.js';
import { openEventForm } from './events.js';
import { downloadMonthPDF } from './pdf.js';

let cursor = new Date();
cursor.setDate(1);

export async function renderCalendar(container, refresh) {
  container.innerHTML = loading();
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m + 1, 0).getDate();
  const last = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  let events;
  try { ({ events } = await api('events.list', { from: first, to: last })); }
  catch (e) { container.innerHTML = `<div class="card card-pad">${esc(e.message)}</div>`; return; }

  const byDay = {};
  for (const ev of events) (byDay[ev.event_date.slice(0, 10)] ||= []).push(ev);

  // Monday-first grid
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
  const cells = [];
  const prevLast = new Date(y, m, 0).getDate();
  for (let i = firstDow - 1; i >= 0; i--) cells.push({ d: prevLast - i, other: true, iso: null });
  const today = todayISO();
  for (let d = 1; d <= lastDay; d++) {
    const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ d, other: false, iso });
  }
  while (cells.length % 7 !== 0) cells.push({ d: cells.length - (firstDow + lastDay) + 1, other: true, iso: null });

  container.innerHTML = `
    <div class="cal-head">
      <h3>${MONTHS[m]} ${y}</h3>
      <div class="cal-nav">
        <button class="icon-btn" id="cal-prev" title="Mês anterior">${icons.chevL}</button>
        <button class="btn btn-ghost btn-sm" id="cal-today">Hoje</button>
        <button class="icon-btn" id="cal-next" title="Mês seguinte">${icons.chevR}</button>
      </div>
      <div style="flex:1"></div>
      <span class="muted" style="font-size:13px;font-weight:700">${events.length} evento${events.length === 1 ? '' : 's'} este mês</span>
      <button class="btn btn-ghost btn-sm" id="cal-pdf">${icons.download}PDF do mês</button>
      <button class="btn btn-primary btn-sm" id="cal-new">${icons.plus}Novo evento</button>
    </div>
    <div class="cal-grid">
      ${DOW.map(d => `<div class="cal-dow">${d}</div>`).join('')}
      ${cells.map(c => {
        if (c.other) return `<div class="cal-cell other"><div class="cal-daynum"><span class="d">${c.d}</span></div></div>`;
        const evs = byDay[c.iso] || [];
        return `<div class="cal-cell ${c.iso === today ? 'today' : ''}" data-day="${c.iso}">
          <div class="cal-daynum"><span class="d">${c.d}</span><span class="cal-add">+</span></div>
          ${evs.slice(0, 3).map(ev => `<div class="cal-ev ${esc(ev.status)}" title="${esc(ev.title)}">${esc(ev.title)}</div>`).join('')}
          ${evs.length > 3 ? `<div class="cal-more">+${evs.length - 3} mais</div>` : ''}
        </div>`;
      }).join('')}
    </div>`;

  container.querySelector('#cal-prev').addEventListener('click', () => { cursor.setMonth(cursor.getMonth() - 1); renderCalendar(container, refresh); });
  container.querySelector('#cal-next').addEventListener('click', () => { cursor.setMonth(cursor.getMonth() + 1); renderCalendar(container, refresh); });
  container.querySelector('#cal-today').addEventListener('click', () => { cursor = new Date(); cursor.setDate(1); renderCalendar(container, refresh); });
  container.querySelector('#cal-new').addEventListener('click', () => openEventForm(null));
  container.querySelector('#cal-pdf').addEventListener('click', () => {
    downloadMonthPDF(y, m, events);
    toast(`PDF de ${MONTHS[m]} ${y} gerado.`);
  });

  container.querySelectorAll('[data-day]').forEach(cell => cell.addEventListener('click', () => {
    const iso = cell.dataset.day;
    const evs = byDay[iso] || [];
    const [yy, mm, dd] = iso.split('-');
    openModal({
      title: `${+dd} ${MONTHS[+mm - 1]} ${yy}`,
      body: evs.length ? evs.map(ev => `
        <div class="up-item">
          <div class="up-body">
            <div class="t">${esc(ev.title)}</div>
            <div class="s">${esc(ev.location || 'Local por definir')}${ev.zone ? ' · ' + esc(ev.zone) : ''} · ${esc(ev.client_name || 'Sem cliente')}</div>
            <div class="s" style="margin-top:4px">${statusLabel(ev.status)} · ${money(ev.price)}</div>
          </div>
          <button class="icon-btn" data-edit-day="${ev.id}" title="Editar">${icons.edit}</button>
        </div>`).join('')
        : '<p class="muted" style="font-size:14px;padding:8px 0">Sem eventos neste dia.</p>',
      footer: `<button class="btn btn-ghost" data-close>Fechar</button>
        <button class="btn btn-primary" id="day-add">${icons.plus}Adicionar evento</button>`,
    });
    document.getElementById('day-add').addEventListener('click', () => {
      closeModal();
      openEventForm(null, iso);
    });
    document.querySelectorAll('[data-edit-day]').forEach(btn => btn.addEventListener('click', async () => {
      closeModal();
      const { event } = await api('events.get', { id: btn.dataset.editDay });
      if (event) openEventForm(event);
    }));
  }));
}