// Lista dos eventos do mês no mesmo estilo das OCs (usada em Emissões › Notas de eventos e na Agenda › Eventos).
// No fim de cada linha, à direita: "Nota emitida" e "Anexado no ticket" (um toque marca/desmarca).
import { get, update } from './store.js';
import { icon, toast } from './ui.js';
import { br, esc, dow, DOW_SHORT } from './util.js';

const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
// CPF (11 dígitos) ou CNPJ (14) do cliente, com a pontuação
export const fmtDoc = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : String(v || '').trim(); };
const docTxt = (e) => { const d = String(e.doc || '').replace(/\D/g, ''); return e.doc ? (d.length === 14 ? 'CNPJ ' : d.length === 11 ? 'CPF ' : '') + fmtDoc(e.doc) : ''; };
const nd = (v) => (String(v ?? '').trim() ? esc(v) : '<span class="ocx-nd">—</span>');

export function tabelaEventos(lista, t, titulo) {
  const tot = lista.reduce((a, e) => a + (Number(e.valor) || 0), 0);
  const pes = lista.reduce((a, e) => a + (Number(e.pessoas) || 0), 0);
  const pend = lista.filter((e) => !e.notaEmitida).length;
  const semTk = lista.filter((e) => !e.anexoTicket).length;
  const nota = (e, c) => e.notaEmitida
    ? `<button class="ocx-st ok" data-a="evNota" data-id="${e.id}" title="Toque para voltar a pendente">${icon('check', 12)} ${c ? 'Emitida' : 'Nota emitida'}</button>`
    : `<button class="ocx-st ${e.data < t ? 'no' : 'pd'}" data-a="evNota" data-id="${e.id}" title="Toque quando emitir a nota">${c ? 'Pendente' : 'Nota pendente'}</button>`;
  const tk = (e, c) => e.anexoTicket
    ? `<button class="ocx-st ok" data-a="evTicket" data-id="${e.id}" title="Toque para desmarcar">${icon('check', 12)} ${c ? 'Anexado' : 'Anexado no ticket'}</button>`
    : `<button class="ocx-st cz" data-a="evTicket" data-id="${e.id}" title="Toque quando anexar no ticket">${c ? 'Anexar' : 'Anexar no ticket'}</button>`;
  const aut = (e) => e.ticketAut
    ? `<button class="ocx-st ok" data-a="evAut" data-id="${e.id}" aria-pressed="true" title="Ticket visível para você · toque para mudar">${icon('check', 12)} Sim</button>`
    : `<button class="ocx-st no" data-a="evAut" data-id="${e.id}" aria-pressed="false" title="A responsável pelos eventos ainda precisa autorizar · toque quando liberar">Não</button>`;
  const clip = (e) => (e.anexo ? ` <button class="ocx-clip" data-a="evVerAnexo" data-id="${e.id}" title="Ver a nota" aria-label="Ver a nota">${icon('clip', 12)}</button>` : '');
  const quando = (e) => `${DOW_SHORT[dow(e.data)]} ${br(e.data).slice(0, 5)}`;
  const hor = (e) => (e.hora ? e.hora + (e.fim ? '–' + e.fim : '') : '');
  const uber = (e) => [e.uberIda ? 'Ida' : '', e.uberVolta ? 'Volta' : ''].filter(Boolean).join(' · ');
  const doc = (e) => (e.doc ? `<small class="ocx-cnpj">${esc(docTxt(e))}</small>` : '');
  const tr = (v) => (String(v ?? '').trim() ? esc(v) : '<span class="ocx-nd">—</span>');
  return `<section class="ocx">
    <div class="ocx-h"><span class="ocx-lj">${icon('cal', 15)} ${esc(titulo)}</span>
      <span class="small">${lista.length ? [lista.length + (lista.length === 1 ? ' evento' : ' eventos'), pes ? pes + ' pessoas' : '', tot ? brl(tot) : '', pend ? pend + ' sem nota' : 'notas em dia', semTk ? semTk + ' sem ticket' : ''].filter(Boolean).join(' · ') : ''}</span><span class="grow"></span>
      <button class="pill" data-a="evNovo">${icon('plus', 13)} Novo evento</button></div>
    <div class="ocx-wrap"><table class="ocx-t ocx-d ev-t">
      <thead><tr><th>Data</th><th>Horário</th><th>Ticket</th><th>Quem fechou</th><th>CPF / CNPJ</th><th>Local do evento</th><th>Loja</th><th class="num">Pessoas</th><th class="num">Valor</th><th class="num">Por pessoa</th><th>Uber</th><th>Observações</th><th>Ticket visível</th><th>Nota</th><th>Ticket</th></tr></thead>
      <tbody>${lista.map((e) => `<tr data-a="evAbrir" data-id="${e.id}" tabindex="0">
        <td class="ocx-dt">${quando(e)}</td><td class="ocx-dt">${tr(hor(e))}</td><td class="ocx-dt">${e.ticket ? '#' + esc(e.ticket) : '<span class="ocx-nd">—</span>'}</td>
        <td class="ev-w"><span class="ocx-f">${esc(e.nome)}</span>${clip(e)}</td><td class="ocx-cnpj">${e.doc ? esc(fmtDoc(e.doc)) : '<span class="ocx-nd">—</span>'}</td>
        <td class="ev-w">${tr(e.local)}</td><td>${nd(e.loja)}</td>
        <td class="num">${Number(e.pessoas) ? e.pessoas : '<span class="ocx-nd">—</span>'}</td><td class="num">${Number(e.valor) ? brl(e.valor) : '<span class="ocx-nd">—</span>'}</td>
        <td class="num">${Number(e.pessoas) && Number(e.valor) ? brl(e.valor / e.pessoas) : '<span class="ocx-nd">—</span>'}</td>
        <td class="ocx-dt">${tr(uber(e))}</td><td class="ev-w ev-obs" title="${esc(e.obs || '')}">${tr(e.obs)}</td>
        <td class="ocx-sc">${aut(e)}</td><td class="ocx-sc">${nota(e, 1)}</td><td class="ocx-sc">${tk(e, 1)}</td></tr>`).join('')
        || '<tr class="ocx-vazio"><td colspan="15">Nenhum evento neste mês. Toque em Novo evento.</td></tr>'}</tbody>
      ${lista.length > 1 ? `<tfoot><tr><td colspan="7">Total</td><td class="num">${pes || ''}</td><td class="num">${brl(tot)}</td><td colspan="6"></td></tr></tfoot>` : ''}
    </table>
    <table class="ocx-t ocx-m ev-m">
      <thead><tr><th>Quem fechou<small>Data · local · ticket</small></th><th class="num">Valor<small>Pessoas</small></th><th class="num">Visível<small>Nota · ticket</small></th></tr></thead>
      <tbody>${lista.map((e) => `<tr data-a="evAbrir" data-id="${e.id}">
        <td><span class="ocx-f">${esc(e.nome)}</span>${clip(e)}<small>${esc([quando(e) + (hor(e) ? ' ' + hor(e) : ''), e.local, e.ticket ? '#' + e.ticket : '', e.loja].filter(Boolean).join(' · '))}</small>${doc(e)}${uber(e) || e.obs ? `<small>${esc([uber(e) ? 'Uber ' + uber(e) : '', e.obs].filter(Boolean).join(' · '))}</small>` : ''}</td>
        <td class="num">${Number(e.valor) ? brl(e.valor) : '<span class="ocx-nd">—</span>'}<small>${Number(e.pessoas) ? e.pessoas + ' pessoas' : ''}</small><small>${Number(e.pessoas) && Number(e.valor) ? brl(e.valor / e.pessoas) + '/pessoa' : ''}</small></td>
        <td class="num ev-sts">${aut(e)}${nota(e, 1)}${tk(e, 1)}</td></tr>`).join('')
        || '<tr class="ocx-vazio"><td colspan="3">Nenhum evento neste mês. Toque em Novo evento.</td></tr>'}</tbody>
      ${lista.length > 1 ? `<tfoot><tr><td>Total</td><td class="num">${brl(tot)}</td><td></td></tr></tfoot>` : ''}
    </table>
    </div></section>`;
}

// ações das duas marcações (iguais nas duas telas)
export function marcarEvento(id, campo) {
  let on, nome = '';
  update((s) => { const e = (s.eventos || []).find((x) => x.id === id); if (!e) return; e[campo] = !e[campo]; on = e[campo]; nome = e.nome; });
  if (campo === 'notaEmitida') toast((on ? 'Nota emitida · ' : 'Nota pendente · ') + nome);
  else if (campo === 'ticketAut') toast((on ? 'Ticket visível · ' : 'Ticket aguardando autorização · ') + nome);
  else toast((on ? 'Anexado no ticket · ' : 'Sem anexo no ticket · ') + nome);
}

// eventos criados no calendário como "Evento" passam para a lista de eventos (aparecem nos dois lugares)
export function trazerEventosDaAgenda() {
  if (!(get().agenda || []).some((e) => e.type === 'evento')) return;
  const ehPromo = (e) => /promo/i.test(String(e.title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  update((s) => {
    (s.agenda || []).forEach((e) => { if (e.type === 'evento' && ehPromo(e)) e.type = 'promocao'; });
    const ag = (s.agenda || []).filter((e) => e.type === 'evento');
    s.eventos = s.eventos || [];
    ag.forEach((e) => s.eventos.push({ id: e.id, ticket: '', nome: e.title || 'Evento', data: e.date, hora: e.time || '', fim: e.end || '', loja: e.loja || '', responsavel: '', pessoas: '', valor: 0, notaEmitida: false, anexoTicket: false, anexo: null, uberIda: false, uberVolta: false, obs: e.notes || '', criado: e.createdAt || e.date }));
    s.agenda = s.agenda.filter((e) => e.type !== 'evento');
  });
}
