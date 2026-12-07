// Pessoas: tudo da equipe numa aba só — Passaporte, APE (35 e 85 dias) e Feedbacks do mês,
// com um filtro de loja que vale para as três partes.
import { get, update, LOJAS } from '../store.js';
import { header, icon, tabs, chips, lojaTabs, lojaEscolha, opcoesDaLinha, comDesfazer, refresh, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { addLog, removeLog, fbPending } from '../logic.js';
import { aiPriority, PRIO } from '../ai.js';
import { today, br, esc, uid, addDays, diffDays } from '../util.js';
import { fbCard, fbOn } from './feedbacks.js';
import { equipeCard, equipeOn } from './equipe.js';

const ui = { loja: 'Todos', hist: { pass: false, ape: false } };
export const LOJA_TABS = [['Lagoa Mall', 'Lagoa'], ['Parnamirim', 'Parnamirim'], ['Todos', 'Todos']];

const TYPES = { pass: ['pass'], ape: ['ape35', 'ape85'] };
const kindOf = (p) => (p.type === 'pass' ? 'pass' : 'ape');
const label = (p) => (p.type === 'pass' ? 'Passaporte' : 'APE ' + (p.type === 'ape35' ? '35' : '85') + ' dias');
const naLoja = (p) => ui.loja === 'Todos' || p.loja === ui.loja;

function dueText(p) {
  const n = diffDays(p.due, today());
  return n < 0 ? 'Atrasado ' + -n + 'd' : n === 0 ? 'Hoje' : br(p.due);
}
const levelOf = (p) => { const n = diffDays(p.due, today()); return n <= 0 ? 'urgente' : n <= 2 ? 'alta' : n <= 7 ? 'media' : 'baixa'; };

function row(p) {
  const late = !p.done && diffDays(p.due, today()) < 0;
  const meta = [ui.loja === 'Todos' ? p.loja : '', p.type === 'pass' ? '' : p.type === 'ape35' ? '35 dias' : '85 dias'].filter(Boolean).join(' · ');
  return `<div class="tl ${p.done ? 'done' : ''}">
    <button class="tl-ck" data-a="toggle" data-id="${p.id}" style="--c:${PRIO[levelOf(p)].color}" aria-pressed="${!!p.done}" aria-label="${p.done ? 'Desmarcar' : 'Marcar como feito'}: ${esc(p.name)}">${p.done ? icon('check', 12, 'stroke-width="3"') : ''}</button>
    <button class="tl-t" data-a="edit" data-id="${p.id}">${esc(p.name)}${meta ? `<span class="tl-m">${esc(meta)}</span>` : ''}</button>
    <span class="tl-d ${late ? 'late' : ''}">${esc(p.done ? 'Feito ' + br(p.doneAt) : dueText(p))}</span></div>`;
}

function kindCard(kind) {
  const all = get().people.filter((p) => TYPES[kind].includes(p.type) && naLoja(p));
  const pend = all.filter((p) => !p.done).sort((a, b) => a.due.localeCompare(b.due));
  const done = all.filter((p) => p.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
  const title = kind === 'pass' ? 'Passaporte' : 'APE · 35 e 85 dias';
  return `<section class="card" id="sec-${kind}">
    <div class="card-h"><span class="t">${title}</span>
      ${pend.length ? `<span class="cnt">${pend.length}</span>` : `<span class="small green">${icon('check', 14)} em dia</span>`}
      <button class="ibtn" data-a="new" data-k="${kind}" title="Cadastrar pessoa" aria-label="Cadastrar pessoa em ${title}">${icon('plus', 18)}</button></div>
    <div class="tlist">${pend.map(row).join('') || '<div class="empty">Nada pendente.</div>'}</div>
    ${done.length ? `<button class="tl-sec" data-a="hist" data-k="${kind}" aria-expanded="${ui.hist[kind]}">${icon(ui.hist[kind] ? 'chev' : 'next', 14)} Concluídos · ${done.length}</button>
      ${ui.hist[kind] ? `<div class="tlist">${done.map(row).join('')}</div>` : ''}` : ''}
  </section>`;
}

// foco: 'pass', 'ape' ou 'fb' (links antigos de Passaporte, APE e Feedbacks rolam até a parte certa)
export function render(foco) {
  const s = get();
  const cnt = (l) => s.people.filter((p) => !p.done && (l === 'Todos' || p.loja === l)).length + fbPending(l === 'Todos' ? null : l);
  const total = cnt('Todos');
  return {
    html: `${header('Pessoas', total ? total + ' pendência' + (total === 1 ? '' : 's') + ' · passaporte, APE e feedbacks' : 'Tudo em dia · passaporte, APE e feedbacks')}
      ${lojaTabs(LOJAS, ui.loja, cnt, 'tab')}
      <div class="cols">${kindCard('pass')}${kindCard('ape')}</div>
      ${fbCard(ui.loja)}
      ${equipeCard(ui.loja)}`,
    after: foco ? () => document.getElementById('sec-' + foco)?.scrollIntoView({ block: 'start' }) : undefined,
    on: {
      ...equipeOn,
      ...fbOn,
      tab: (d) => { ui.loja = d.v; refresh(); },
      menu: (alvo) => {
        const row = alvo.closest('.tl'); if (!row) return null;
        const ed = row.querySelector('[data-a="edit"][data-id]');
        if (ed) { const id = ed.dataset.id; const p = get().people.find((x) => x.id === id); if (!p) return null;
          return [...opcoesDaLinha(row, [['[data-a="edit"]', 'Abrir / editar', 'pencil'], ['[data-a="toggle"]', p.done ? 'Desmarcar' : 'Marcar como feito', 'check']]), '-',
            { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('pessoa-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s2) => { s2.people = s2.people.filter((x) => x.id !== id); removeLog(s2, 'people:' + id); }), p.name + ' excluído(a)') }]; }
        const fb = row.querySelector('[data-a="fb"]');
        if (fb) return opcoesDaLinha(row, [['[data-a="fb"]', fb.getAttribute('aria-pressed') === 'true' ? 'Desmarcar feedback' : 'Marcar feedback como feito', 'check']]);
        return null;
      },
      hist: (d) => { ui.hist[d.k] = !ui.hist[d.k]; refresh(); },
      new: (d) => openPerson(d.k, null, ui.loja !== 'Todos' ? ui.loja : LOJAS[0]),
      edit: (d) => { const p = get().people.find((x) => x.id === d.id); if (p) openPerson(kindOf(p), d.id); },
      toggle: (d) => update((s2) => {
        const p = s2.people.find((x) => x.id === d.id);
        if (!p) return;
        p.done = !p.done;
        p.doneAt = p.done ? today() : '';
        const lid = 'people:' + p.id;
        if (p.done) {
          const lv = levelOf(p);
          addLog(s2, { id: lid, title: label(p) + ' · ' + p.name, cat: 'equipe', pts: lv === 'urgente' ? 9 : lv === 'alta' ? 7 : 5, src: 'todo', due: p.due, level: lv });
        } else removeLog(s2, lid);
      })
    }
  };
}

function openPerson(kind, id, loja) {
  const s = get();
  const ex = id ? s.people.find((p) => p.id === id) : null;
  const d = ex ? { ...ex } : { name: '', loja, type: kind === 'pass' ? 'pass' : 'ape35', adm: today(), due: kind === 'pass' ? addDays(today(), 7) : addDays(today(), 35), done: false, doneAt: '' };
  const calc = () => { if (d.type !== 'pass' && d.adm) d.due = addDays(d.adm, d.type === 'ape35' ? 35 : 85); };
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Editar' : 'Cadastrar'} · ${kind === 'pass' ? 'Passaporte' : 'APE'}</div>
      <div class="field"><label for="p-n">Nome</label><input id="p-n" data-in="name" value="${esc(d.name)}" placeholder="Nome da pessoa" maxlength="80"></div>
      <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja)}</div>
      ${kind === 'ape' ? `<div class="field"><span class="lbl">Avaliação</span>${chips([{ v: 'ape35', label: '35 dias', on: d.type === 'ape35' }, { v: 'ape85', label: '85 dias', on: d.type === 'ape85' }], 'type')}</div>
        <div class="grid2"><div class="field"><label for="p-a">Admissão</label><input id="p-a" type="date" data-in="adm" value="${d.adm}"></div>
        <div class="field"><span class="lbl">Prazo (automático)</span><div id="p-prazo" style="padding:10px 0;font-weight:600">${br(d.due)}</div></div></div>`
        : `<div class="field"><label for="p-d">Prazo</label><input id="p-d" type="date" data-in="due" value="${d.due}"></div>`}
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      name: (v) => { d.name = v; },
      due: (v) => { d.due = v; },
      // não redesenha a janela enquanto o calendário está aberto: só atualiza o prazo calculado
      adm: (v) => { d.adm = v; calc(); const el = document.getElementById('p-prazo'); if (el) el.textContent = br(d.due); },
      loja: (x) => { d.loja = x.v; renderSheet(); },
      type: (x) => { d.type = x.v; calc(); renderSheet(); },
      del: () => { if (!confirm('Excluir esta pessoa da lista?')) return; update((s2) => { s2.people = s2.people.filter((p) => p.id !== id); removeLog(s2, 'people:' + id); }); closeSheet(); },
      save: () => {
        if (!d.name.trim() || !d.due) { toast('Preencha nome e prazo'); return; }
        update((s2) => { if (ex) Object.assign(s2.people.find((p) => p.id === id), d); else s2.people.push({ ...d, name: d.name.trim(), id: uid() }); });
        closeSheet(); toast('Salvo');
      }
    }
  }));
  setTimeout(() => { if (!ex) document.getElementById('p-n')?.focus(); }, 60);
}
export { aiPriority };
