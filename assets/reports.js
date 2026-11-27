// Reports: revenue analysis + CSV export
import { api } from './api.js';
import { icons, esc, money, loading, emptyState, toast, statusLabel, fmtDate } from './ui.js';
import { downloadMonthPDF } from './pdf.js';

export async function renderReports(container) {
  container.innerHTML = loading();
  let d, all;
  try { [d, all] = await Promise.all([api('dashboard'), api('events.list', {})]); }
  catch (e) { container.innerHTML = `<div class="card card-pad">${esc(e.message)}</div>`; return; }

  const totalEvents = d.counts.total;
  const now = new Date();
  const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  container.innerHTML = `
    <div class="filters">
      <span class="muted" style="font-size:13px;font-weight:700">Análise de todos os eventos registados</span>
      <div style="flex:1"></div>
      <input type="month" class="filter-input" id="rep-month" value="${curMonth}" style="width:170px" title="Mês do PDF">
      <button class="btn btn-ghost btn-sm" id="rep-pdf">${icons.download}PDF do mês</button>
      <button class="btn btn-ghost btn-sm" id="csv-btn">${icons.download}Exportar CSV</button>
    </div>

    <div class="kpis">
      <div class="kpi" style="--kpi-color:var(--primary);--kpi-bg:var(--primary-050)">
        <div class="kpi-top"><span class="kpi-label">Receita total</span><span class="kpi-ico">${icons.euro}</span></div>
        <div class="kpi-value">${money(d.revenue.total_revenue)}</div><div class="kpi-sub">${totalEvents} eventos registados</div>
      </div>
      <div class="kpi" style="--kpi-color:var(--good);--kpi-bg:var(--good-050)">
        <div class="kpi-top"><span class="kpi-label">Eventos realizados</span><span class="kpi-ico">${icons.check}</span></div>
        <div class="kpi-value">${d.counts.completed}</div><div class="kpi-sub">eventos concluídos</div>
      </div>
      <div class="kpi" style="--kpi-color:var(--warn);--kpi-bg:var(--warn-050)">
        <div class="kpi-top"><span class="kpi-label">Por realizar</span><span class="kpi-ico">${icons.clock}</span></div>
        <div class="kpi-value">${d.counts.confirmed}</div><div class="kpi-sub">eventos confirmados</div>
      </div>
      <div class="kpi" style="--kpi-color:var(--info);--kpi-bg:var(--info-050)">
        <div class="kpi-top"><span class="kpi-label">Ticket médio</span><span class="kpi-ico">${icons.reports}</span></div>
        <div class="kpi-value">${money(totalEvents ? d.revenue.total_revenue / Math.max(totalEvents, 1) : 0)}</div><div class="kpi-sub">por evento</div>
      </div>
    </div>

    <div class="card card-pad" style="margin-top:20px">
      <div class="section-head"><h3>Receita por tipo de evento</h3></div>
      ${d.byType.length ? `<table class="tbl" style="font-size:13.5px">
        <thead><tr><th>Tipo</th><th style="text-align:right">Eventos</th><th style="text-align:right">Receita</th></tr></thead>
        <tbody>${d.byType.map(t => `<tr>
          <td style="font-weight:700">${esc(t.event_type)}</td>
          <td class="num" style="text-align:right">${t.count}</td>
          <td class="num" style="text-align:right">${money(t.revenue)}</td>
        </tr>`).join('')}</tbody>
      </table>` : '<p class="muted" style="font-size:13.5px">Sem dados.</p>'}
    </div>

    <div class="card" style="margin-top:20px">
      <div class="card-pad" style="padding-bottom:0"><div class="section-head"><h3>Todos os eventos</h3>
        <span class="muted" style="font-size:12.5px">base do relatório e da exportação</span></div></div>
      <div class="table-wrap"><table class="tbl">
        <thead><tr><th>Data</th><th>Evento</th><th>Cliente</th><th>Tipo</th><th>Estado</th><th style="text-align:right">Valor</th></tr></thead>
        <tbody>${all.events.map(ev => `<tr>
          <td class="num">${fmtDate(ev.event_date)}</td>
          <td style="font-weight:700">${esc(ev.title)}</td>
          <td>${esc(ev.client_name) || '—'}</td>
          <td>${esc(ev.event_type)}</td>
          <td>${statusLabel(ev.status)}</td>
          <td class="num" style="text-align:right">${money(ev.price)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;

  container.querySelector('#rep-pdf').addEventListener('click', () => {
    const val = container.querySelector('#rep-month').value;
    if (!val) { toast('Escolha o mês do PDF.', 'err'); return; }
    const [yy, mm] = val.split('-').map(Number);
    const monthEvents = all.events.filter(ev => (ev.event_date || '').slice(0, 7) === val);
    downloadMonthPDF(yy, mm - 1, monthEvents);
    toast(`PDF de ${mm}/${yy} gerado (${monthEvents.length} evento${monthEvents.length === 1 ? '' : 's'}).`);
  });

  container.querySelector('#csv-btn').addEventListener('click', () => {
    const cols = ['event_date','title','event_type','client_name','client_phone','client_email','location','zone','price','status','notes'];
    const header = ['Data','Evento','Tipo','Cliente','Telefone','Email','Local','Zona','Valor','Estado','Notas'];
    const csvCell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = all.events.map(ev => cols.map(c => csvCell(ev[c])).join(';'));
    const csv = '﻿' + header.join(';') + '\n' + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `animasom-eventos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('CSV exportado.');
  });
}