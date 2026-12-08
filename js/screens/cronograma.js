// Cronograma: o que você fez ou resolveu em cada dia, para responder rápido "o que você fez na semana?".
// Junta, dia a dia: tarefas concluídas, rotinas feitas, compromissos e reuniões da agenda, atas, perguntas respondidas,
// pautas discutidas, feedbacks, advertências, folgas respondidas, compras pedidas e recebidas e checklists concluídos.
// Dá para filtrar por período e tipo, buscar e copiar/compartilhar como texto.
import { get } from '../store.js';
import { header, icon, refresh, toast, pctColor } from '../ui.js';
import { today, addDays, weekStart, br, esc, norm, dow, DOW_FULL, iso } from '../util.js';
import { TYPES } from './agenda.js';

const ui = { periodo: 'semana', tipo: 'tudo', q: '', de: '', ate: '' };
const TIPOS = { tarefa: ['Tarefa', 'todo', '#F97316'], rotina: ['Rotina', 'check', '#16A34A'], agenda: ['Agenda', 'cal', '#2F6BFF'], reuniao: ['Reunião / ata', 'clip', '#7C3AED'], pessoas: ['Pessoas', 'users', '#EC4899'], compras: ['Compras', 'cart', '#EAB308'], operacao: ['Operação', 'checklist', '#0D9488'] };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const dataDe = (v) => (!v ? '' : typeof v === 'number' ? iso(new Date(v)) : String(v).slice(0, 10));

function intervalo() {
  const t = today();
  if (ui.periodo === 'hoje') return [t, t];
  if (ui.periodo === 'ontem') return [addDays(t, -1), addDays(t, -1)];
  if (ui.periodo === 'semana') return [weekStart(t), t];
  if (ui.periodo === 'semanaPassada') { const ws = addDays(weekStart(t), -7); return [ws, addDays(ws, 6)]; }
  if (ui.periodo === 'mes') return [t.slice(0, 8) + '01', t];
  if (ui.periodo === 'mesPassado') { const d = new Date(t + 'T12:00'); d.setDate(0); const fim = iso(d); return [fim.slice(0, 8) + '01', fim]; }
  if (ui.periodo === 'outro') return [ui.de || addDays(t, -6), ui.ate || t];
  return [addDays(t, -29), t];
}

// Tudo o que aconteceu entre de e ate: [{ d, h, tipo, t, m }]
function eventos(de, ate) {
  const s = get();
  const out = [];
  const dentro = (d) => d && d >= de && d <= ate;
  const add = (d, h, tipo, t, m = '') => { if (dentro(d) && t) out.push({ d, h: h || '', tipo, t, m }); };
  for (const l of s.log || []) {
    if (l.src === 'todo') add(l.date, l.time, 'tarefa', l.title, l.cat ? '' : '');
    else if (l.src === 'rec') add(l.date, l.time, 'rotina', l.title, l.kind === 'weekly' ? 'semanal' : l.kind === 'monthly' ? 'mensal' : '');
  }
  for (const e of s.agenda || []) {
    if (!e.date || e.date > today()) continue;
    const tipo = (TYPES[e.type] || ['Compromisso'])[0];
    const fim = e.ate && e.ate > e.date ? e.ate : e.date;
    for (let d = e.date; d <= fim && d <= today(); d = addDays(d, 1)) add(d, e.time, 'agenda', e.title, [tipo, e.loja].filter(Boolean).join(' · '));
  }
  for (const a of s.atas || []) add(a.data, a.hora, 'reuniao', 'Ata: ' + (a.assunto || 'reunião'), a.loja || '');
  for (const r of s.reunioes || []) if (r.status === 'realizada' && !r.ataId) add(r.data, r.hora, 'reuniao', 'Reunião realizada: ' + (r.titulo || ''), r.loja || '');
  for (const p of s.perguntas || []) if (p.status === 'respondida') add(dataDe(p.respondidaEm), '', 'reuniao', 'Respondeu: ' + p.texto, (p.quem && p.quem.nome) || '');
  for (const p of s.pautas || []) if (p.status === 'discutida') add(dataDe(p.discutidaEm), '', 'reuniao', 'Pauta discutida: ' + p.texto, p.onde || '');
  for (const f of s.fbHist || []) add(dataDe(f.data), '', 'pessoas', 'Feedback com ' + (f.nome || ''), [f.funcao, f.loja].filter(Boolean).join(' · '));
  for (const a of s.advertencias || []) add(dataDe(a.data), '', 'pessoas', 'Advertência: ' + (a.nome || ''), a.tipo || '');
  for (const p of s.pedidosFolga || []) if (p.status === 'aprovado' || p.status === 'negado' || p.status === 'registrado') add(dataDe(p.respondidoEm), '', 'pessoas', (p.status === 'negado' ? 'Negou ' : p.status === 'registrado' ? 'Registrou ' : 'Aprovou ') + (p.tipo || 'folga') + ' de ' + (p.nome || ''), p.loja || '');
  for (const c of s.compras || []) {
    add(dataDe(c.pedidoEm), '', 'compras', 'Pedido de compra: ' + c.item + (c.qtd ? ' (' + c.qtd + ' ' + (c.un || '') + ')' : ''), c.loja || '');
    add(dataDe(c.recebidoEm), '', 'compras', 'Recebido: ' + c.item, c.loja || '');
  }
  for (const c of s.checklists || []) if (c.status === 'concluido') add(dataDe(c.concluidoEm), c.hora, 'operacao', 'Checklist operacional concluído', c.loja || '');
  return out;
}

function texto(dias, de, ate) {
  const linhas = [`O que eu fiz · ${br(de)}${de !== ate ? ' a ' + br(ate) : ''}`];
  for (const [d, xs] of dias) {
    linhas.push('', `${cap(DOW_FULL[dow(d)])}, ${br(d)}`);
    for (const x of xs) linhas.push(`${x.h ? x.h + ' ' : ''}- ${x.t}${x.m ? ' (' + x.m + ')' : ''}`);
  }
  return linhas.join('\n');
}

export function render() {
  const [de, ate] = intervalo();
  const ws = norm(ui.q).trim().split(/\s+/).filter(Boolean);
  const todos = eventos(de, ate);
  const lista = todos.filter((x) => (ui.tipo === 'tudo' || x.tipo === ui.tipo) && ws.every((w) => norm(x.t + ' ' + x.m).includes(w)));
  const porDia = new Map();
  for (const x of lista.sort((a, b) => b.d.localeCompare(a.d) || (a.h || '99').localeCompare(b.h || '99'))) { if (!porDia.has(x.d)) porDia.set(x.d, []); porDia.get(x.d).push(x); }
  const dias = [...porDia.entries()];
  const fech = get().dias || {};
  const t = today();
  const nomeDia = (d) => d === t ? 'Hoje' : d === addDays(t, -1) ? 'Ontem' : cap(DOW_FULL[dow(d)]);
  const contaTipo = (k) => todos.filter((x) => x.tipo === k).length;

  const corpo = dias.map(([d, xs]) => {
    const f = fech[d];
    const pct = f ? (f.pct ?? 100) : null;
    return `<section class="cr2-dia">
      <header class="cr2-dh"><span class="cr2-dn">${esc(nomeDia(d))}</span><span class="cr2-dd">${br(d)}</span><span class="grow"></span>
        ${pct !== null ? `<span class="cr2-fech" title="Dia encerrado"><i style="background:${pctColor(pct)}"></i>${pct}%</span>` : ''}<span class="cr2-dc">${xs.length}</span></header>
      <ul class="cr2-l">${xs.map((x) => { const [nome, , cor] = TIPOS[x.tipo]; return `<li><span class="cr2-h">${esc(x.h || '')}</span><i class="cr2-dot" style="background:${cor}" title="${nome}"></i><span class="cr2-t">${esc(x.t)}${x.m ? `<small>${esc(x.m)}</small>` : ''}</span></li>`; }).join('')}</ul>
    </section>`;
  }).join('');

  const PER = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['semana', 'Semana'], ['semanaPassada', 'Sem. passada'], ['mes', 'Mês'], ['mesPassado', 'Mês passado'], ['outro', 'Datas']];
  return {
    html: `${header('Cronograma', 'O que você fez ou resolveu em cada dia')}
      <div class="cr2-filtros">
        <div class="seg cr2-per" role="group" aria-label="Período">${PER.map(([v, l]) => `<button class="${ui.periodo === v ? 'on' : ''}" data-a="periodo" data-v="${v}" aria-pressed="${ui.periodo === v}">${l}</button>`).join('')}</div>
        ${ui.periodo === 'outro' ? `<div class="row" style="gap:8px;flex-wrap:wrap"><label class="small">De <input type="date" data-ch="de" value="${de}" max="${t}"></label><label class="small">Até <input type="date" data-ch="ate" value="${ate}" max="${t}"></label></div>` : ''}
        <div class="cr2-tipos"><button class="cr2-tp ${ui.tipo === 'tudo' ? 'on' : ''}" data-a="tipo" data-v="tudo">Tudo <em>${todos.length}</em></button>${Object.entries(TIPOS).filter(([k]) => contaTipo(k)).map(([k, [nome, , cor]]) => `<button class="cr2-tp ${ui.tipo === k ? 'on' : ''}" data-a="tipo" data-v="${k}"><i style="background:${cor}"></i>${nome} <em>${contaTipo(k)}</em></button>`).join('')}</div>
        <div class="cr2-busca"><span class="cr2-bi">${icon('search', 14)}</span><input type="search" data-in="q" value="${esc(ui.q)}" placeholder="Buscar" aria-label="Buscar no cronograma" id="cr-q">
          <button class="lnk small" data-a="copiar" ${lista.length ? '' : 'disabled'}>Copiar / enviar</button></div>
      </div>
      <div class="cr2-resumo">${br(de)}${de !== ate ? ' a ' + br(ate) : ''} · ${lista.length} ${lista.length === 1 ? 'registro' : 'registros'} em ${dias.length} ${dias.length === 1 ? 'dia' : 'dias'}</div>
      ${corpo ? `<div class="card cr2">${corpo}</div>` : '<div class="empty">Nada registrado neste período. O que você concluir no app (tarefas, rotinas, reuniões, compras…) aparece aqui sozinho.</div>'}`,
    on: {
      periodo: (d) => { ui.periodo = d.v; refresh(); },
      de: (v) => { ui.de = v; refresh(); },
      ate: (v) => { ui.ate = v; refresh(); },
      tipo: (d) => { ui.tipo = d.v; refresh(); },
      q: (v) => { ui.q = v; refresh(); const i = document.getElementById('cr-q'); if (i) { i.focus(); i.selectionStart = i.selectionEnd = i.value.length; } },
      copiar: async () => {
        const txt = texto(dias.slice().reverse(), de, ate);
        if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'O que eu fiz', text: txt }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
        try { await navigator.clipboard.writeText(txt); toast('Cronograma copiado. É só colar no WhatsApp ou e-mail.'); } catch (e) { prompt('Copie o cronograma:', txt); }
      }
    }
  };
}
