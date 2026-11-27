// Dashboard: KPIs, upcoming events, type breakdown
import { api } from './api.js';
import { icons, esc, money, MONTHS_SHORT, statusBadge, loading, emptyState } from './ui.js';
import { openEventForm } from './events.js';

export async function renderDashboard(container, refresh) {
  container.innerHTML = loading();
  let d;
  try { d = await api('dashboard'); }
  catch (e) { container.innerHTML = `<div class="card card-pad">${esc(e.message)}</div>`; return; }

  const kpi = (label, value, sub, icon, color, bg) => `
    <div class="kpi" style="--kpi-color:${color};--kpi-bg:${bg}">
      <div class="kpi-top"><span class="kpi-label">${label}</span><span class="kpi-ico">${icons[icon]}</span></div>
      <div class="kpi-value">${value}</div><div class="kpi-sub">${sub}</div>
    </div>`;

  container.innerHTML = `
    <div class="kpis">
      ${kpi('Eventos este mês', d.counts.this_month, `${d.counts.upcoming} futuros no total`, 'calendar', 'var(--primary)', 'var(--primary-050)')}
      ${kpi('Receita este mês', money(d.revenue.month_revenue), 'eventos confirmados e realizados', 'euro', 'var(--info)', 'var(--info-050)')}
      ${kpi('Por realizar', d.counts.confirmed, 'eventos confirmados', 'clock', 'var(--warn)', 'var(--warn-050)')}
      ${kpi('Realizados', d.counts.completed, 'eventos concluídos', 'check', 'var(--good)', 'var(--good-050)')}
    </div>

    <div class="grid" style="grid-template-columns:1.2fr 1fr;margin-top:20px">
      <div class="card card-pad">
        <div class="section-head"><h3>Próximos eventos</h3><div class="spacer"></div>
          <button class="btn btn-ghost btn-sm" id="dash-new">${icons.plus}Novo</button></div>
        ${d.upcoming.length ? d.upcoming.map(ev => {
          const [y, m, dd] = ev.event_date.slice(0, 10).split('-');
          return `<div class="up-item" data-open="${ev.id}" style="cursor:pointer">
            <div class="up-date"><span class="d">${+dd}</span><span class="m">${MONTHS_SHORT[+m - 1]}</span></div>
            <div class="up-body"><div class="t">${esc(ev.title)}</div>
              <div class="s">${esc(ev.location || 'Local por definir')} · ${esc(ev.client_name || '')}</div></div>
            <div style="text-align:right"><div class="up-price">${money(ev.price)}</div>${statusBadge(ev.status)}</div>
          </div>`;
        }).join('') : emptyState({ icon: 'calendar', title: 'Agenda livre', text: 'Não há eventos futuros marcados.' })}
      </div>
      <div class="card card-pad">
        <div class="section-head"><h3>Eventos por tipo</h3></div>
        ${d.byType.length ? d.byType.map(t => {
          const max = Math.max(...d.byType.map(x => x.count), 1);
          return `<div class="hbar-row"><span class="lbl">${esc(t.event_type)}</span>
            <div class="hbar-track"><div class="hbar-fill" style="width:${(t.count / max) * 100}%"></div></div>
            <span class="val">${t.count}</span></div>`;
        }).join('') : '<p class="muted" style="font-size:13.5px">Sem eventos registados.</p>'}
      </div>
    </div>`;

  container.querySelector('#dash-new')?.addEventListener('click', () => openEventForm(null));
  container.querySelectorAll('[data-open]').forEach(el => el.addEventListener('click', async () => {
    const { event } = await api('events.get', { id: el.dataset.open });
    if (event) openEventForm(event);
  }));
}