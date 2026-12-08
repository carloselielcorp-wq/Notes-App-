// Avisos: lembretes programados para aparecer em "Avisos do dia" ao abrir o app.
// Você escreve o que quer lembrar, escolhe o dia e, se quiser, repete toda semana ou todo mês.
// Aqui também aparecem os que você marcou com "Me avisar amanhã" em qualquer pendência.
import { get, update } from '../store.js';
import { header, icon, refresh, toast, chips, comDesfazer, openSheet, closeSheet } from '../ui.js';
import { today, addDays, br, esc, uid, dow, DOW_FULL, weekStart } from '../util.js';
import { avisoFeito, avisoAmanha } from '../avisos.js';

const ui = { dia: '', rep: '', verFeitos: false };
const REP = [['', 'Uma vez'], ['semana', 'Toda semana'], ['mes', 'Todo mês']];
const repTxt = (a) => (a.rep === 'semana' ? 'toda ' + DOW_FULL[dow(a.dia)].toLowerCase().replace('-feira', '') : a.rep === 'mes' ? 'todo dia ' + (a.diaMes || Number(a.dia.slice(8))) : '');
const quando = (d) => { const t = today(); return d === t ? 'Hoje' : d === addDays(t, 1) ? 'Amanhã' : d < t ? 'Desde ' + br(d) : DOW_FULL[dow(d)].replace('-feira', '') + ', ' + br(d); };

export const avisosHoje = () => (get().avisos || []).filter((a) => !a.feito && a.dia <= today()).length;

export function render() {
  const t = today();
  if (!ui.dia || ui.dia < t) ui.dia = addDays(t, 1);
  const todos = get().avisos || [];
  const hoje = todos.filter((a) => !a.feito && a.dia <= t).sort((a, b) => a.dia.localeCompare(b.dia));
  const prog = todos.filter((a) => !a.feito && a.dia > t).sort((a, b) => a.dia.localeCompare(b.dia));
  const feitos = todos.filter((a) => a.feito).sort((a, b) => (b.feitoEm || '').localeCompare(a.feitoEm || '')).slice(0, 20);
  const sub = (a) => [a.origem && a.origem !== 'Avisos' ? 'de ' + a.origem : '', repTxt(a)].filter(Boolean).join(' · ');
  const linha = (a, tipo) => `<div class="tl av-l" data-id="${a.id}">
      <span class="av-dot ${tipo}"></span>
      <span class="tl-t">${a.rota && a.rota !== '#/avisos' ? `<a href="${esc(a.rota)}" class="av-ir">${esc(a.t)}</a>` : esc(a.t)}${sub(a) ? `<span class="tl-m">${esc(sub(a))}</span>` : ''}</span>
      <span class="tl-d ${tipo === 'hoje' && a.dia < t ? 'late' : ''}">${esc(tipo === 'feito' ? 'feito ' + br(a.feitoEm) : quando(a.dia))}</span>
      ${tipo === 'hoje' ? `<button class="pill" data-a="amanha" data-id="${a.id}" title="Mostrar de novo amanhã">Amanhã</button><button class="pill" data-a="feito" data-id="${a.id}">${icon('check', 13)} Feito</button>`
        : tipo === 'prog' ? `<button class="ibtn av-x" data-a="del" data-id="${a.id}" aria-label="Apagar aviso" title="Apagar">${icon('trash', 14)}</button>` : ''}</div>`;
  const atalhos = [[addDays(t, 1), 'Amanhã'], [addDays(weekStart(t), 7), 'Segunda'], [addDays(t, 7), 'Em 1 semana'], [addDays(t, 30), 'Em 1 mês']];

  return {
    html: `${header('Avisos', 'Lembretes que aparecem quando você abre o app no dia')}
      <section class="card av-novo">
        <label class="tl tl-add">${icon('bell', 16)}<input id="av-in" data-enter="add" placeholder="O que você quer lembrar? Ex.: cobrar o orçamento do freezer" maxlength="160" autocomplete="off" aria-label="Novo aviso"></label>
        <div class="av-op">
          <div class="av-quando">${atalhos.map(([d, l]) => `<button class="cr2-tp ${ui.dia === d ? 'on' : ''}" data-a="dia" data-v="${d}">${l}</button>`).join('')}
            <input type="date" data-ch="data" value="${ui.dia}" min="${t}" aria-label="Dia do aviso"></div>
          <div class="av-quando">${REP.map(([v, l]) => `<button class="cr2-tp ${ui.rep === v ? 'on' : ''}" data-a="rep" data-v="${v}">${l}</button>`).join('')}</div>
        </div>
        <div class="tiny">Vai aparecer ${ui.dia === addDays(t, 1) ? 'amanhã' : 'em ' + br(ui.dia)}${ui.rep ? ' e depois ' + (ui.rep === 'semana' ? 'toda semana' : 'todo mês') : ''}, em Avisos do dia. Enter para salvar.</div>
      </section>
      ${hoje.length ? `<section class="card"><div class="card-h"><span class="t">Para hoje</span><span class="small">${hoje.length}</span></div><div class="tlist">${hoje.map((a) => linha(a, 'hoje')).join('')}</div></section>` : ''}
      <section class="card"><div class="card-h"><span class="t">Programados</span><span class="small">${prog.length}</span></div>
        <div class="tlist">${prog.map((a) => linha(a, 'prog')).join('') || '<div class="empty">Nenhum aviso programado. Escreva acima ou use “Me avisar amanhã” no botão direito de qualquer pendência.</div>'}</div></section>
      ${feitos.length ? `<button class="lnk small" data-a="verFeitos">${ui.verFeitos ? 'Esconder os feitos' : 'Ver os feitos (' + feitos.length + ')'}</button>
        ${ui.verFeitos ? `<section class="card mt8"><div class="tlist">${feitos.map((a) => linha(a, 'feito')).join('')}</div></section>` : ''}` : ''}`,
    on: {
      add: (v) => {
        const txt = String(v || '').trim();
        if (!txt) return;
        update((st) => { (st.avisos = st.avisos || []).push({ id: uid(), t: txt, origem: 'Avisos', rota: '#/avisos', dia: ui.dia, rep: ui.rep, diaMes: ui.rep === 'mes' ? Number(ui.dia.slice(8)) : 0, criado: today(), feito: false }); });
        toast('🔔 Aviso programado para ' + (ui.dia === addDays(today(), 1) ? 'amanhã' : br(ui.dia)));
        setTimeout(() => document.getElementById('av-in')?.focus(), 30);
      },
      dia: (d) => { ui.dia = d.v; refresh(); setTimeout(() => document.getElementById('av-in')?.focus(), 20); },
      data: (v) => { if (v) { ui.dia = v; refresh(); } },
      rep: (d) => { ui.rep = d.v; refresh(); setTimeout(() => document.getElementById('av-in')?.focus(), 20); },
      feito: (d) => { avisoFeito(d.id); toast('Feito'); },
      amanha: (d) => { avisoAmanha(d.id); toast('Volta amanhã'); },
      del: (d) => comDesfazer('aviso-del:' + d.id, `[data-id="${d.id}"]`, 'excluir', () => update((st) => { st.avisos = (st.avisos || []).filter((x) => x.id !== d.id); }), 'Aviso apagado'),
      verFeitos: () => { ui.verFeitos = !ui.verFeitos; refresh(); },
      menu: (alvo) => {
        const row = alvo.closest('.av-l[data-id]'); if (!row) return null;
        const id = row.dataset.id; const a = (get().avisos || []).find((x) => x.id === id); if (!a) return null;
        return [...(a.feito ? [] : [{ label: 'Marcar como feito', icone: 'check', fn: () => avisoFeito(id) }, { label: 'Mostrar amanhã', icone: 'next', fn: () => avisoAmanha(id) }]),
          '-', { label: 'Apagar', icone: 'trash', perigo: true, fn: () => update((st) => { st.avisos = (st.avisos || []).filter((x) => x.id !== id); }) }];
      }
    }
  };
}

// Programar um aviso para um dia (usado pelo botão direito do calendário)
export function programarAviso(dia) {
  const st = { t: '' };
  openSheet(() => ({
    html: `<div class="sheet-t">Aviso para ${br(dia)}</div>
      <div class="field"><input id="av-sh" data-in="t" data-enter="ok" placeholder="O que você quer lembrar?" maxlength="160" autocomplete="off"></div>
      <div class="tiny">Aparece em Avisos do dia quando você abrir o app em ${br(dia)}.</div>
      <div class="actions"><button class="btn" data-a="fechar">Cancelar</button><button class="btn primary" data-a="ok">Programar</button></div>`,
    on: {
      t: (v) => { st.t = v; },
      fechar: () => closeSheet(),
      ok: (v) => {
        const txt = String(typeof v === 'string' ? v : st.t).trim();
        if (!txt) { toast('Escreva o aviso'); return; }
        update((s2) => { (s2.avisos = s2.avisos || []).push({ id: uid(), t: txt, origem: 'Agenda', rota: '#/agenda', dia, rep: '', criado: today(), feito: false }); });
        closeSheet(); toast('🔔 Aviso programado para ' + br(dia));
      }
    }
  }));
  setTimeout(() => document.getElementById('av-sh')?.focus(), 60);
}
