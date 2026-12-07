// Folha para criar ou editar uma tarefa do To Do.
import { get, update } from '../store.js';
import { openSheet, closeSheet, renderSheet, toast, chips, icon, comDesfazer } from '../ui.js';
import { classify, aiPriority, allCats, catOf, nextColor, learn, PRIO, parseDate, parseTime, stripWhen } from '../ai.js';
import { todoLevel, removeLog } from '../logic.js';
import { uid, today, esc, norm } from '../util.js';
import { LOJAS } from '../store.js';

export function openTask(id, preset = {}) {
  const s = get();
  const ex = id ? s.todos.find((t) => t.id === id) : null;
  if (id && !ex) return;
  const d = ex ? { title: ex.title, p: ex.p, date: ex.date, time: ex.time, loja: ex.loja, cat: ex.cat, home: ex.home }
    : { title: '', p: null, date: '', time: '', loja: '', cat: null, home: true, ...preset };
  const st = { more: !!(ex && (ex.date || ex.loja)) || !!preset.date, delCats: false, newCat: false, newCatName: '' };
  const aiCat0 = ex ? ex.cat : null;
  const aiP0 = ex ? (ex.p || todoLevel(ex)) : null;

  const avisoAgenda = () => { const el = document.getElementById('t-agenda'); if (el) el.hidden = !(d.date && d.time); };
  openSheet(() => {
    const cats = allCats();
    const level = d.p || (d.title ? aiPriority(d.title, d.date) : null);
    const catChips = st.delCats
      ? Object.entries(cats).filter(([k]) => k !== 'geral').map(([k, v]) => ({ v: k, label: v[0], color: v[1], danger: true, x: true }))
      : [{ v: '', label: 'Automática (IA)', on: !d.cat }].concat(Object.entries(cats).map(([k, v]) => ({ v: k, label: v[0], color: v[1], on: d.cat === k })));
    return {
      html: `<div class="sheet-t">${ex ? 'Editar tarefa' : 'Nova tarefa'}</div>
        <div class="field"><input id="t-title" data-in="title" data-enter="save" value="${esc(d.title)}" placeholder="O que precisa ser feito?" maxlength="160" autocomplete="off"></div>
        <div class="field"><span class="lbl">Prioridade ${d.p ? '' : '<span class="tiny">· se não escolher, a IA decide' + (level ? ': ' + PRIO[level].name.toLowerCase() : '') + '</span>'}</span>
          <div class="prio-pick">${Object.entries(PRIO).map(([k, v]) => `<button class="${d.p === k ? 'on' : ''}" data-a="prio" data-v="${k}" aria-label="${v.name}" aria-pressed="${d.p === k}"><i style="background:${v.color}"></i></button>`).join('')}
          ${d.p ? '<button class="pill" data-a="prio" data-v="" style="width:auto;height:auto;border:0">IA decide</button>' : ''}</div></div>
        <details class="more" ${st.more ? 'open' : ''}><summary data-a="more">${icon('chev', 14)} Mais informações</summary>
          <div class="grid2"><div class="field"><label for="t-date">Data / prazo</label><input id="t-date" type="date" data-in="date" value="${esc(d.date)}"></div>
          <div class="field"><label for="t-time">Horário</label><input id="t-time" type="time" data-in="time" value="${esc(d.time)}"></div></div>
          <div id="t-agenda" class="tiny mb8" ${d.date && d.time ? '' : 'hidden'}>Com data e horário, aparece também na Agenda.</div>
          <div class="field"><span class="lbl">Loja</span>${chips([{ v: '', label: 'Nenhuma', on: !d.loja }].concat(LOJAS.map((l) => ({ v: l, label: l, on: d.loja === l }))), 'loja')}</div>
          <div class="field"><div class="between"><span class="lbl">Categoria</span>
            <span class="row" style="gap:4px"><button class="pill" data-a="newCatToggle" aria-label="Criar categoria">+ Nova</button><button class="pill" data-a="delToggle">${st.delCats ? 'Pronto' : 'Excluir categorias'}</button></span></div>
            ${st.newCat ? `<div class="row mb8"><input id="t-newcat" data-in="newCatName" data-enter="addCat" placeholder="Nome da categoria" value="${esc(st.newCatName)}"><button class="btn" data-a="addCat">Criar</button></div>` : ''}
            ${st.delCats ? '<div class="tiny mb8">Toque numa categoria para excluir. As tarefas dela vão para Geral.</div>' : ''}
            ${chips(catChips, st.delCats ? 'delCat' : 'cat')}</div>
        </details>
        ${ex ? `<div class="actions"><button class="btn" data-a="home">${d.home ? 'Tirar do Início' : 'Pôr no Início'}</button><button class="btn danger" data-a="del">Excluir</button></div>` : ''}
        <div class="actions" style="margin-top:${ex ? 8 : 16}px"><button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        title: (v) => { d.title = v; },
        // não redesenha a janela enquanto o calendário/relógio está aberto: só mostra ou esconde o aviso da Agenda
        date: (v) => { d.date = v; avisoAgenda(); },
        time: (v) => { d.time = v; avisoAgenda(); },
        newCatName: (v) => { st.newCatName = v; },
        more: (_, el, e) => { e.preventDefault(); st.more = !st.more; renderSheet(); },
        prio: (ds) => { d.p = ds.v || null; renderSheet(); },
        loja: (ds) => { d.loja = ds.v; renderSheet(); },
        cat: (ds) => { d.cat = ds.v || null; renderSheet(); },
        newCatToggle: () => { st.newCat = !st.newCat; st.delCats = false; renderSheet(); setTimeout(() => document.getElementById('t-newcat')?.focus(), 30); },
        delToggle: () => { st.delCats = !st.delCats; st.newCat = false; renderSheet(); },
        addCat: () => {
          const name = (st.newCatName || '').trim();
          if (!name) return;
          const key = 'u_' + norm(name).replace(/[^a-z0-9]+/g, '_');
          update((s2) => { s2.cats[key] = [name, nextColor()]; s2.removedCats = s2.removedCats.filter((k) => k !== key); });
          d.cat = key; st.newCat = false; st.newCatName = '';
          toast('Categoria criada');
        },
        delCat: (ds) => {
          const k = ds.v;
          const name = catOf(k)[0];
          update((s2) => {
            if (s2.cats[k]) delete s2.cats[k];
            if (!s2.removedCats.includes(k)) s2.removedCats.push(k);
            s2.todos.forEach((t) => { if (t.cat === k) t.cat = 'geral'; });
            s2.recurring.forEach((r) => { if (r.cat === k) r.cat = 'geral'; });
          });
          if (d.cat === k) d.cat = null;
          toast('Categoria "' + name + '" excluída');
        },
        home: () => { update((s2) => { const t = s2.todos.find((x) => x.id === id); if (t) t.home = !t.home; }); closeSheet(); toast(d.home ? 'Tirada do Início. Continua na lista completa.' : 'Colocada no Início'); },
        del: () => {
          // sem pergunta: a linha anima e dá alguns segundos para desfazer
          closeSheet();
          comDesfazer('del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s2) => { s2.todos = s2.todos.filter((x) => x.id !== id); removeLog(s2, 'todo:' + id); }), 'Tarefa excluída');
        },
        save: () => {
          let title = (document.getElementById('t-title')?.value ?? d.title).trim();
          if (!title) { toast('Escreva a tarefa'); return; }
          if (!ex && !d.date) {
            // "pagar boleto amanhã às 15h" -> prazo amanhã, 15:00
            const n = norm(title);
            const dt = parseDate(n), tm = parseTime(n);
            if (dt || tm) { d.date = dt || today(); if (tm && !d.time) d.time = tm; title = stripWhen(title) || title; }
          }
          const c = classify(title);
          let clean = title.replace(/\s*\b(urgente)\b\s*/i, ' ').replace(/\s+/g, ' ').trim() || title;
          update((s2) => {
            let cat = d.cat;
            if (!cat) { cat = c.cat; if (c.newCat && !s2.cats[c.newCat[0]]) s2.cats[c.newCat[0]] = [c.newCat[1], nextColor(), 'ia']; }
            const loja = d.loja || c.loja;
            if (ex) {
              const t = s2.todos.find((x) => x.id === id);
              if (d.cat && d.cat !== aiCat0) learn(title, d.cat, d.p);
              else if (d.p && d.p !== aiP0) learn(title, null, d.p);
              Object.assign(t, { title, p: d.p, date: d.date, time: d.time, loja: d.loja, cat });
            } else {
              if (d.p && d.p !== aiPriority(title, d.date)) learn(title, d.cat, d.p);
              else if (d.cat && d.cat !== c.cat) learn(title, d.cat, null);
              s2.todos.push({ id: uid(), title: c.urgent ? clean : title, cat, loja, p: d.p, urgent: c.urgent, auto: !d.cat, date: d.date, time: d.time, done: false, doneAt: '', home: d.home, createdAt: today() });
            }
          });
          closeSheet();
          if (!ex) {
            const nc = c.newCat && !d.cat ? ' · nova categoria: ' + c.newCat[1] : '';
            toast('Tarefa criada' + nc);
          }
        }
      }
    };
  });
  setTimeout(() => { const el = document.getElementById('t-title'); if (el && !ex) el.focus(); }, 60);
}

// Criação rápida (campo "Nova tarefa" da lista): a IA decide categoria, loja e prioridade,
// e entende datas no texto ("pagar boleto amanhã às 15h").
export function quickTodo(text) {
  let title = String(text || '').trim();
  if (!title) return;
  let date = '', time = '';
  const n = norm(title);
  const dt = parseDate(n), tm = parseTime(n);
  if (dt || tm) { date = dt || today(); time = tm || ''; title = stripWhen(title) || title; }
  const c = classify(title);
  const clean = title.replace(/\s*\b(urgente)\b\s*/i, ' ').replace(/\s+/g, ' ').trim() || title;
  update((s2) => {
    if (c.newCat && !s2.cats[c.newCat[0]]) s2.cats[c.newCat[0]] = [c.newCat[1], nextColor(), 'ia'];
    s2.todos.push({ id: uid(), title: c.urgent ? clean : title, cat: c.cat, loja: c.loja, p: null, urgent: c.urgent, auto: true, date, time, done: false, doneAt: '', home: true, createdAt: today() });
  });
}

function renderKeepFocus(id) {
  renderSheet();
  const el = document.getElementById(id);
  if (el) el.focus();
}

const confirmDel = () => window.confirm('Excluir esta tarefa?');
