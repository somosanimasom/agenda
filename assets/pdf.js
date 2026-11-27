// Minimal dependency-free PDF writer: one A4 report per month with the month's events.
// Uses base-14 Helvetica (WinAnsi) so pt-PT accents and the euro sign render correctly.
import { MONTHS, money, statusLabel } from './ui.js';

const W = 595.28, H = 841.89, M = 40;
const USABLE = W - M * 2;
const DOW_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// WinAnsi escapes for characters above Latin-1 that appear in our text.
const WINANSI = { '—': 0x97, '–': 0x96, '…': 0x85, '€': 0x80, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '‹': 0x8b, '›': 0x9b };
function latin1(s) {
  let out = '';
  for (const ch of String(s ?? '')) {
    const c = ch.codePointAt(0);
    if (c <= 255) out += ch;
    else if (WINANSI[ch] !== undefined) out += String.fromCharCode(WINANSI[ch]);
    else out += '?';
  }
  return out;
}
const pdfStr = s => latin1(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const COLS = [
  { label: 'Data', w: 50 },
  { label: 'Dia', w: 32 },
  { label: 'Evento', w: 150 },
  { label: 'Cliente', w: 88 },
  { label: 'Local', w: 92 },
  { label: 'Estado', w: 52 },
  { label: 'Valor', w: 51, right: true },
];

function wrap(text, maxW, size) {
  const factor = 0.55;
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? cur + ' ' + w : w;
    if (trial.length * size * factor > maxW && cur) { lines.push(cur); cur = w; }
    else cur = trial;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

export function buildMonthPDF(year, month0, events) {
  const monthName = MONTHS[month0][0].toUpperCase() + MONTHS[month0].slice(1);
  const title = `${monthName} ${year}`;
  const sorted = [...events].sort((a, b) => (a.event_date || '').localeCompare(b.event_date || ''));
  const total = sorted.reduce((s, e) => s + (Number(e.price) || 0), 0);
  const now = new Date();
  const gen = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

  const pages = [];
  let ops = [];
  const text = (s, x, y, size, font, color) => {
    ops.push(`BT /${font} ${size} Tf ${color} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfStr(s)}) Tj ET`);
  };
  const rect = (x, y, w, h, color) => ops.push(`${color} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  const line = (x1, y1, x2, y2, color, lw) => ops.push(`${color} RG ${lw} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);

  const INK = '0.043 0.071 0.125', TEAL = '0.051 0.580 0.533', GREY = '0.42 0.47 0.53', LINEC = '0.85 0.88 0.90', ZEBRA = '0.957 0.965 0.973', WHITE = '1 1 1';
  const colX = [];
  { let x = M; for (const c of COLS) { colX.push(x); x += c.w; } }

  function tableHead(y) {
    rect(M, y - 16, USABLE, 20, TEAL);
    COLS.forEach((c, i) => {
      const label = c.label;
      const x = c.right ? colX[i] + c.w - 6 - label.length * 8.5 * 0.5 : colX[i] + 6;
      text(label, x, y - 12, 8.5, 'F2', WHITE);
    });
    return y - 20;
  }
  function newPage() {
    if (ops.length) pages.push(ops);
    ops = [];
    // header
    text('AnimaSom', M, H - 52, 15, 'F2', TEAL);
    text('· Agenda de eventos', M + 78, H - 52, 10, 'F1', GREY);
    text(title, M, H - 78, 20, 'F2', INK);
    text(`Gerado em ${gen}  ·  ${sorted.length} evento${sorted.length === 1 ? '' : 's'}  ·  Total: ${money(total)}`, M, H - 95, 9, 'F1', GREY);
    line(M, H - 104, W - M, H - 104, LINEC, 1);
    return tableHead(H - 118);
  }

  let y = newPage();
  const BOTTOM = 62, lineH = 11, pad = 6;
  sorted.forEach((ev, idx) => {
    const [yy, mm, dd] = (ev.event_date || '').slice(0, 10).split('-');
    const dow = ev.event_date ? DOW_SHORT[new Date(+yy, +mm - 1, +dd).getDay()] : '';
    const local = [ev.location, ev.zone].filter(Boolean).join(' · ');
    const cells = [
      `${dd}/${mm}/${yy}`,
      dow,
      ev.title || '',
      ev.client_name || '',
      local,
      statusLabel(ev.status),
      money(ev.price),
    ];
    const wrapped = cells.map((c, i) => wrap(c, COLS[i].w - 12, 8.5));
    const rowH = Math.max(...wrapped.map(l => l.length)) * lineH + pad * 2;
    if (y - rowH < BOTTOM) y = newPage();
    if (idx % 2 === 1) rect(M, y - rowH, USABLE, rowH, ZEBRA);
    wrapped.forEach((lines, i) => {
      lines.forEach((ln, li) => {
        const ty = y - pad - 8.5 - li * lineH;
        if (COLS[i].right) {
          const wApprox = ln.length * 8.5 * 0.5;
          text(ln, colX[i] + COLS[i].w - 6 - wApprox, ty, 8.5, i === 2 ? 'F2' : 'F1', INK);
        } else {
          text(ln, colX[i] + 6, ty, 8.5, i === 2 ? 'F2' : 'F1', i === 5 ? GREY : INK);
        }
      });
    });
    line(M, y - rowH, W - M, y - rowH, LINEC, 0.6);
    y -= rowH;
  });
  if (!sorted.length) { text('Sem eventos neste mês.', M, y - 16, 10, 'F1', GREY); y -= 30; }
  // total row
  if (y - 24 < BOTTOM) y = newPage();
  rect(M, y - 22, USABLE, 22, '0.90 0.95 0.94');
  text('Total do mês', M + 6, y - 15, 9.5, 'F2', INK);
  const tv = money(total);
  text(tv, colX[6] + COLS[6].w - 6 - tv.length * 9.5 * 0.5, y - 15, 9.5, 'F2', TEAL);
  pages.push(ops);

  // footers (page count known now)
  const n = pages.length;
  pages.forEach((p, i) => {
    ops = p;
    line(M, 48, W - M, 48, LINEC, 0.6);
    text(`AnimaSom · Agenda — ${title}`, M, 36, 8, 'F1', GREY);
    const pg = `Página ${i + 1} de ${n}`;
    text(pg, W - M - pg.length * 8 * 0.5, 36, 8, 'F1', GREY);
  });

  // assemble PDF objects
  const objs = [];
  const pageRefs = [];
  const fontRegular = 3, fontBold = 4;
  let next = 5;
  const contentIds = pages.map(() => next++);
  const pageIds = pages.map(() => next++);
  pages.forEach((p, i) => {
    const stream = p.join('\n');
    objs[contentIds[i]] = `<< /Length ${latin1(stream).length} >>\nstream\n${stream}\nendstream`;
    objs[pageIds[i]] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentIds[i]} 0 R >>`;
    pageRefs.push(`${pageIds[i]} 0 R`);
  });
  objs[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objs[2] = `<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${n} >>`;
  objs[fontRegular] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`;
  objs[fontBold] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`;

  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 1; i < next; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${next}\n0000000000 65535 f \n`;
  for (let i = 1; i < next; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  out += `trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(out, c => c.charCodeAt(0));
}

export function downloadMonthPDF(year, month0, events) {
  const bytes = buildMonthPDF(year, month0, events);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `animasom-eventos-${year}-${String(month0 + 1).padStart(2, '0')}.pdf`;
  a.click();
  URL.revokeObjectURL(a.href);
}