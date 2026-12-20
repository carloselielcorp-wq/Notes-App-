// Atas e reuniões. Quatro partes no mesmo menu:
//   Pautas    — assuntos para discutir com a equipe (reunião) ou com uma pessoa (no feedback dela)
//   Reuniões  — escolha as pautas, acrescente complementos, organize a ordem e gere o relatório
//   Atas      — assunto, loja (ou ambas), checklist de presença da equipe e anotações
//   Perguntas — o que te perguntaram: quem, prazo, prioridade; vai para o seu dia
import { get, update, LOJAS } from '../store.js';
import { header, icon, chips, refresh, openSheet, closeSheet, renderSheet, toast, comDesfazer } from '../ui.js';
import { today, br, esc, uid, addDays, DOW_SHORT, dow } from '../util.js';
import { renderMd } from '../md.js';
import { PRIO } from '../ai.js';

const ui = { aba: 'geral', verFeitas: false };
const LOCAIS = ['Ambas', ...LOJAS];
const ABAS = [['geral', 'grid', 'Visão geral'], ['pautas', 'flag', 'Pautas'], ['reunioes', 'users', 'Reuniões'], ['atas', 'clip', 'Atas'], ['perguntas', 'help', 'Perguntas']];

// ---------- Equipe (a mesma dos feedbacks) ----------
const equipe = (loja) => (loja === 'Ambas' || !loja ? LOJAS : [loja]).flatMap((l) => (get().team[l] || []).map((p) => ({ ...p, loja: l })));
export const pessoa = (id) => equipe('Ambas').find((p) => p.id === id) || null;
const nomeDe = (id) => (pessoa(id) || {}).n || 'pessoa removida';
// quem perguntou: uma ou várias pessoas da equipe e/ou outros nomes
export const idsQuem = (q) => (!q.quem ? [] : Array.isArray(q.quem.pessoas) ? q.quem.pessoas : q.quem.pessoaId ? [q.quem.pessoaId] : []);
const quemTxt = (q) => [...idsQuem(q).map(nomeDe), ...(q.quem && q.quem.nome ? [q.quem.nome] : [])].join(', ') || 'alguém';
const quando = (d, h) => (d ? DOW_SHORT[dow(d)] + ' ' + br(d) + (h ? ' · ' + h : '') : '');
const corta = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const lojaDe = (x) => x.loja || 'Ambas';
// pauta da loja serve para reunião da loja e para reunião das duas
const serveLoja = (pauta, loja) => loja === 'Ambas' || lojaDe(pauta) === 'Ambas' || lojaDe(pauta) === loja;

// ---------- Pautas por pessoa (usadas também nos Feedbacks) ----------
export const pautasDe = (pid) => (get().pautas || []).filter((p) => p.pessoaId === pid && p.status !== 'discutida');

export function render() {
  const s = get();
  const abas = `<div class="seg ag-abas" role="group" aria-label="Partes">${ABAS.map(([k, ic, l]) => `<button class="${ui.aba === k ? 'on' : ''}" data-a="aba" data-v="${k}">${icon(ic, 14)} ${l}${contar(k) ? ` <em class="at-n">${contar(k)}</em>` : ''}</button>`).join('')}</div>`;
  const corpo = ui.aba === 'reunioes' ? telaReunioes(s) : ui.aba === 'atas' ? telaAtas(s) : ui.aba === 'perguntas' ? telaPerguntas(s) : ui.aba === 'pautas' ? telaPautas(s) : telaGeral(s);
  return {
    html: `${header('Atas e reuniões', 'Pautas, reuniões, atas e perguntas da equipe')}${abas}${corpo.html}`,
    on: { aba: (d) => { ui.aba = d.v; ui.verFeitas = false; refresh(); }, verFeitas: () => { ui.verFeitas = !ui.verFeitas; refresh(); }, ...corpo.on }
  };
}
function contar(k) {
  const s = get();
  if (k === 'pautas') return (s.pautas || []).filter((p) => p.status !== 'discutida').length;
  if (k === 'reunioes') return (s.reunioes || []).filter((r) => r.status !== 'realizada').length;
  if (k === 'perguntas') return (s.perguntas || []).filter((q) => q.status !== 'respondida').length;
  return 0;
}
export const perguntasAbertas = () => (get().perguntas || []).filter((q) => q.status !== 'respondida').length;

// ================= VISÃO GERAL =================
// Tudo num lugar só, resumido: o que responder, a próxima reunião, as pautas e as últimas atas.
function telaGeral(s) {
  const t = today();
  const telas = [telaPautas(s), telaReunioes(s), telaAtas(s), telaPerguntas(s)];
  const on = Object.assign({}, ...telas.map((x) => x.on));
  on.menu = (alvo) => { for (const x of telas) { const r = x.on.menu && x.on.menu(alvo); if (r) return r; } return null; };
  on.ir = (d) => { ui.aba = d.v; ui.verFeitas = false; refresh(); window.scrollTo(0, 0); };
  on.novo = (d) => ({ pauta: () => abrirPauta(null), pergunta: () => abrirPergunta(null), reuniao: () => abrirReuniao(null), ata: () => abrirAta(null) })[d.v]();
  on.verPessoa = (d) => { ui.aba = 'pautas'; refresh(); setTimeout(() => document.querySelector(`[data-a="pNovaPessoa"][data-p="${d.p}"]`)?.closest('.fb-g')?.scrollIntoView({ block: 'center' }), 50); };

  const qs = (s.perguntas || []).filter((q) => q.status !== 'respondida').sort((a, b) => PRIO[a.prio || 'media'].rank - PRIO[b.prio || 'media'].rank || (a.prazo || '9').localeCompare(b.prazo || '9'));
  const prox = (s.reunioes || []).filter((r) => r.status !== 'realizada').sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
  const pautas = (s.pautas || []).filter((p) => p.status !== 'discutida');
  const daEquipe = pautas.filter((p) => !p.pessoaId);
  const porPessoa = {};
  for (const p of pautas.filter((x) => x.pessoaId)) porPessoa[p.pessoaId] = (porPessoa[p.pessoaId] || 0) + 1;
  const atas = (s.atas || []).slice().sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || ''))).slice(0, 4);
  const mais = (n, mostrados, aba, txt) => (n > mostrados ? `<button class="at-mais" data-a="ir" data-v="${aba}">ver ${txt} (${n}) ›</button>` : n ? `<button class="at-mais" data-a="ir" data-v="${aba}">abrir ›</button>` : '');

  const qRow = (q) => `<div class="tl tl-link" data-a="qAbrir" data-id="${q.id}">
      <button class="tl-ck" data-a="qFeita" data-id="${q.id}" style="--c:${PRIO[q.prio || 'media'].color}" aria-label="Marcar como respondida" title="Respondida"></button>
      <span class="tl-t">${esc(q.texto)}<span class="tl-m">${esc(quemTxt(q) + ' · ' + PRIO[q.prio || 'media'].name)}</span></span>
      ${q.prazo ? `<span class="tl-d ${q.prazo < t ? 'late' : q.prazo <= addDays(t, 1) ? 'soon' : ''}">${q.prazo < t ? 'Atrasada' : q.prazo === t ? 'Hoje' : br(q.prazo)}</span>` : ''}</div>`;
  const r = prox[0];
  const textoDe = (i) => (i.pautaId ? ((s.pautas || []).find((p) => p.id === i.pautaId) || {}).texto || i.texto : i.texto);
  const reuniaoCard = r ? `<div class="at-reu" data-a="rAbrir" data-id="${r.id}">
        <span class="ev-data"><b>${Number(r.data.slice(8))}</b><small>${DOW_SHORT[dow(r.data)]}</small></span>
        <div class="grow"><b>${esc(r.titulo || 'Reunião')}</b><div class="tiny">${esc([r.data === t ? 'hoje' : r.data < t ? 'já passou · falta concluir' : br(r.data), r.hora, lojaDe(r) === 'Ambas' ? 'ambas as lojas' : r.loja].filter(Boolean).join(' · '))}</div>
          <ol class="at-ol">${r.itens.slice(0, 4).map((i) => `<li>${esc(corta(textoDe(i), 70))}</li>`).join('')}${r.itens.length > 4 ? `<li class="tiny">+ ${r.itens.length - 4}</li>` : ''}</ol></div>
        <button class="pill" data-a="rRel" data-id="${r.id}">${icon('doc', 13)} Relatório</button></div>`
    : `<div class="empty">Nenhuma reunião marcada.${daEquipe.length ? ` Você tem ${daEquipe.length} ${daEquipe.length === 1 ? 'pauta' : 'pautas'} para a equipe.` : ''} <button class="pill" data-a="novo" data-v="reuniao">${icon('plus', 12)} Montar reunião</button></div>`;

  return {
    on,
    html: `<div class="at-acoes">${[['pergunta', 'help', 'Pergunta'], ['pauta', 'flag', 'Pauta'], ['reuniao', 'users', 'Reunião'], ['ata', 'clip', 'Ata']].map(([v, ic, l]) => `<button class="btn" data-a="novo" data-v="${v}">${icon('plus', 14)} ${l}</button>`).join('')}</div>
      <div class="dia-grid">
        <div>
          <section class="card"><div class="card-h"><span class="t">${icon('help', 15)} Para responder</span>${qs.length ? `<span class="cnt">${qs.length}</span>` : ''}</div>
            <div class="tlist">${qs.slice(0, 5).map(qRow).join('') || '<div class="empty">Nenhuma pergunta pendente ✓</div>'}</div>${mais(qs.length, 5, 'perguntas', 'todas')}</section>
          <section class="card"><div class="card-h"><span class="t">${icon('users', 15)} Próxima reunião</span>${prox.length > 1 ? `<span class="small">+${prox.length - 1} marcada${prox.length > 2 ? 's' : ''}</span>` : ''}</div>
            ${reuniaoCard}${mais(prox.length, 1, 'reunioes', 'todas')}</section>
        </div>
        <div>
          <section class="card"><div class="card-h"><span class="t">${icon('flag', 15)} Pautas abertas</span>${pautas.length ? `<span class="small">${pautas.length}</span>` : ''}</div>
            <div class="lbl">Para a equipe · ${daEquipe.length}</div>
            <div class="tlist">${daEquipe.slice(0, 4).map((p) => `<div class="tl tl-link" data-a="pAbrir" data-id="${p.id}"><span class="dot" style="background:var(--accent);margin:0 4px"></span><span class="tl-t">${esc(p.texto)}</span><span class="tl-d">${lojaDe(p) === 'Ambas' ? 'Ambas' : esc(p.loja)}</span></div>`).join('') || '<div class="tiny">Nada anotado.</div>'}</div>
            ${Object.keys(porPessoa).length ? `<div class="lbl mt12">Para feedbacks</div><div class="chips">${Object.entries(porPessoa).map(([pid, n]) => `<button class="chip" data-a="verPessoa" data-p="${pid}">${esc(nomeDe(pid))} · ${n}</button>`).join('')}</div>` : ''}
            ${mais(pautas.length, 4, 'pautas', 'todas')}</section>
          <section class="card"><div class="card-h"><span class="t">${icon('clip', 15)} Últimas atas</span></div>
            <div class="tlist">${atas.map((a) => `<div class="tl tl-link" data-a="aAbrir" data-id="${a.id}"><span class="tl-t">${esc(a.assunto)}<span class="tl-m">${esc(br(a.data) + ' · ' + (lojaDe(a) === 'Ambas' ? 'ambas as lojas' : a.loja))}</span></span><button class="pill" data-a="aRel" data-id="${a.id}">${icon('doc', 13)} Ver</button></div>`).join('') || '<div class="tiny">Nenhuma ata ainda.</div>'}</div>${mais((s.atas || []).length, 4, 'atas', 'todas')}</section>
        </div>
      </div>`
  };
}

// ================= PAUTAS =================
function telaPautas(s) {
  const todas = s.pautas || [];
  const abertas = todas.filter((p) => p.status !== 'discutida').sort((a, b) => (a.criado || '').localeCompare(b.criado || ''));
  const feitas = todas.filter((p) => p.status === 'discutida').sort((a, b) => (b.discutidaEm || '').localeCompare(a.discutidaEm || ''));
  const naReuniao = (id) => (s.reunioes || []).find((r) => r.status !== 'realizada' && r.itens.some((i) => i.pautaId === id));
  const linha = (p, solto) => {
    const r = naReuniao(p.id);
    const meta = [p.pessoaId ? (solto ? 'feedback de ' + nomeDe(p.pessoaId) : '') : lojaDe(p) === 'Ambas' ? 'ambas as lojas' : lojaDe(p), r ? 'na reunião ' + (r.titulo || br(r.data)) : '', p.status === 'discutida' ? 'discutida ' + br(p.discutidaEm) + (p.onde ? ' · ' + p.onde : '') : 'desde ' + br(p.criado)].filter(Boolean).join(' · ');
    return `<div class="tl tl-link ${p.status === 'discutida' ? 'done' : ''}" data-a="pAbrir" data-id="${p.id}">
      <button class="tl-ck" data-a="pFeita" data-id="${p.id}" style="--c:${p.pessoaId ? '#EC4899' : 'var(--accent)'}" aria-pressed="${p.status === 'discutida'}" aria-label="Marcar como discutida" title="Já conversei sobre isso">${p.status === 'discutida' ? icon('check', 12, 'stroke-width="3"') : ''}</button>
      <span class="tl-t">${esc(p.texto)}<span class="tl-m">${esc(meta)}</span></span>
      ${p.pessoaId && solto ? `<span class="tl-d at-pes">${icon('users', 12)} ${esc(nomeDe(p.pessoaId))}</span>` : ''}</div>`;
  };
  const daEquipe = abertas.filter((p) => !p.pessoaId);
  const porPessoa = abertas.filter((p) => p.pessoaId);
  const grupos = {};
  for (const p of porPessoa) (grupos[p.pessoaId] = grupos[p.pessoaId] || []).push(p);
  return {
    html: `<div class="fx-dica">Anote ao longo da semana ou do mês o que precisa conversar. <b>Pautas da equipe</b> você escolhe ao montar uma reunião; <b>pautas de uma pessoa</b> aparecem quando você for fazer o feedback dela.</div>
      <div class="dia-grid">
        <div><section class="card"><div class="card-h"><span class="t">Para reuniões com a equipe</span><span class="small">${daEquipe.length}</span></div>
          <div class="tlist"><label class="tl tl-add">${icon('plus', 16)}<input id="pauta-nova" data-enter="pAdd" placeholder="Nova pauta · ex.: organização da vitrine no fechamento" autocomplete="off" maxlength="200" aria-label="Nova pauta para reunião"></label></div>
          <div class="tlist">${daEquipe.map((p) => linha(p)).join('') || '<div class="empty">Nenhuma pauta. Escreva acima e aperte Enter.</div>'}</div></section></div>
        <div><section class="card"><div class="card-h"><span class="t">Para conversar com uma pessoa</span><button class="btn" data-a="pNovaPessoa">${icon('plus', 14)} Pauta para alguém</button></div>
          ${Object.keys(grupos).map((pid) => `<div class="fb-g"><span>${esc(nomeDe(pid))} · ${grupos[pid].length}</span><button class="pill" data-a="pNovaPessoa" data-p="${pid}">${icon('plus', 12)}</button></div><div class="tlist">${grupos[pid].map((p) => linha(p)).join('')}</div>`).join('') || '<div class="empty">Nada anotado para ninguém. Use “Pauta para alguém”.</div>'}
          <div class="tiny mt8">Quando você marcar o feedback da pessoa, o app mostra estas pautas para conferir o que conversaram.</div></section></div>
      </div>
      ${feitas.length ? `<button class="tl-sec" data-a="verFeitas" aria-expanded="${ui.verFeitas}">${icon(ui.verFeitas ? 'chev' : 'next', 14)} ✓ Discutidas · ${feitas.length}</button>${ui.verFeitas ? `<section class="card"><div class="tlist">${feitas.slice(0, 60).map((p) => linha(p, true)).join('')}</div></section>` : ''}` : ''}`,
    on: {
      pAdd: (v, ds, el) => { const tx = (el ? el.value : v || '').trim(); if (!tx) return; update((st) => st.pautas.push(novaPauta(tx, 'Ambas', ''))); toast('Pauta anotada'); setTimeout(() => document.getElementById('pauta-nova')?.focus(), 30); },
      pNovaPessoa: (d) => abrirPauta(null, { pessoaId: d.p || '' }),
      pAbrir: (d) => abrirPauta(d.id),
      pFeita: (d) => marcarPauta(d.id),
      menu: (alvo) => {
        const row = alvo.closest('[data-a="pAbrir"]'); if (!row) return null;
        const id = row.dataset.id; const p = (get().pautas || []).find((x) => x.id === id); if (!p) return null;
        return [{ label: 'Editar', icone: 'pencil', fn: () => abrirPauta(id) }, { label: p.status === 'discutida' ? 'Voltar para abertas' : 'Marcar como discutida', icone: 'check', fn: () => marcarPauta(id, true) }, '-',
          { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('pauta-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((st) => { st.pautas = st.pautas.filter((x) => x.id !== id); st.reunioes.forEach((r) => { r.itens = r.itens.filter((i) => i.pautaId !== id); }); }), 'Pauta excluída') }];
      }
    }
  };
}
const novaPauta = (texto, loja, pessoaId) => ({ id: uid(), texto, loja: pessoaId ? (pessoa(pessoaId) || {}).loja || loja : loja, pessoaId: pessoaId || '', status: 'aberta', criado: today(), discutidaEm: '', onde: '' });
function marcarPauta(id, agora) {
  const p = (get().pautas || []).find((x) => x.id === id); if (!p) return;
  const fazer = () => update((st) => { const x = st.pautas.find((y) => y.id === id); const on = x.status !== 'discutida'; x.status = on ? 'discutida' : 'aberta'; x.discutidaEm = on ? today() : ''; x.onde = on ? 'marcada à mão' : ''; });
  if (p.status === 'discutida' || agora) fazer(); else comDesfazer('pauta:' + id, `[data-a="pFeita"][data-id="${id}"]`, 'concluir', fazer, 'Pauta discutida');
}
// seletor de pessoa da equipe (agrupado por loja)
const seletorPessoa = (sel, acao, vazio = 'Escolha a pessoa') => `<select data-ch="${acao}" class="at-sel" aria-label="${vazio}"><option value="">${vazio}</option>${LOJAS.map((l) => `<optgroup label="${esc(l)}">${(get().team[l] || []).map((p) => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(p.n)} · ${esc(p.f)}</option>`).join('')}</optgroup>`).join('')}</select>`;

export function abrirPauta(id, preset = {}) {
  const ex = id ? (get().pautas || []).find((p) => p.id === id) : null;
  if (id && !ex) return;
  const d = ex ? { ...ex } : { texto: '', loja: 'Ambas', pessoaId: '', ...preset };
  const st = { tipo: d.pessoaId || preset.pessoaId !== undefined ? 'pessoa' : 'equipe' };
  if (!ex && preset.pessoaId === undefined) st.tipo = 'equipe';
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Pauta' : 'Nova pauta'}</div>
      <div class="field"><textarea id="pt-t" data-in="texto" rows="3" placeholder="O que você quer conversar?" maxlength="400">${esc(d.texto)}</textarea></div>
      <div class="field"><span class="lbl">Para</span>${chips([{ v: 'equipe', label: 'Reunião com a equipe', on: st.tipo === 'equipe' }, { v: 'pessoa', label: 'Feedback de uma pessoa', on: st.tipo === 'pessoa' }], 'tipo')}</div>
      ${st.tipo === 'pessoa' ? `<div class="field"><span class="lbl">Pessoa</span>${seletorPessoa(d.pessoaId, 'pes')}<div class="tiny mt8">Aparece quando você for marcar o feedback desta pessoa.</div></div>`
        : `<div class="field"><span class="lbl">Loja</span>${chips(LOCAIS.map((l) => ({ v: l, label: l === 'Ambas' ? 'Ambas as lojas' : l, on: d.loja === l })), 'loja')}</div>`}
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<span class="grow"></span><button class="btn" data-a="fechar">Cancelar</button><button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      texto: (v) => { d.texto = v; },
      tipo: (x) => { st.tipo = x.v; renderSheet(); },
      pes: (v) => { d.pessoaId = v; },
      loja: (x) => { d.loja = x.v; renderSheet(); },
      fechar: () => closeSheet(),
      del: () => { closeSheet(); update((s2) => { s2.pautas = s2.pautas.filter((x) => x.id !== id); s2.reunioes.forEach((r) => { r.itens = r.itens.filter((i) => i.pautaId !== id); }); }); toast('Pauta excluída'); },
      save: () => {
        const tx = String(d.texto || '').trim();
        if (!tx) { toast('Escreva a pauta'); return; }
        if (st.tipo === 'pessoa' && !d.pessoaId) { toast('Escolha a pessoa'); return; }
        const pid = st.tipo === 'pessoa' ? d.pessoaId : '';
        update((s2) => { if (ex) Object.assign(s2.pautas.find((x) => x.id === id), { texto: tx, pessoaId: pid, loja: pid ? (pessoa(pid) || {}).loja || 'Ambas' : d.loja }); else s2.pautas.push(novaPauta(tx, d.loja, pid)); });
        closeSheet(); toast(ex ? 'Pauta salva' : pid ? 'Pauta anotada para ' + nomeDe(pid) : 'Pauta anotada');
      }
    }
  }));
  setTimeout(() => document.getElementById('pt-t')?.focus(), 60);
}

// Ao marcar o feedback de alguém: mostra as pautas da pessoa para conferir o que foi conversado.
export function feedbackComPautas(pid, marcarFeedback) {
  const ps = pautasDe(pid);
  if (!ps.length) return false;
  const marc = new Set(ps.map((p) => p.id));
  openSheet(() => ({
    html: `<div class="sheet-t">Feedback · ${esc(nomeDe(pid))}</div>
      <div class="small mb8">Você anotou ${ps.length === 1 ? 'uma pauta' : ps.length + ' pautas'} para conversar com ${esc(nomeDe(pid))}. Marque o que vocês conversaram; o que ficar desmarcado continua para o próximo feedback.</div>
      <div class="tlist">${ps.map((p) => `<label class="tl at-ck"><input type="checkbox" data-ch="ck" data-id="${p.id}" ${marc.has(p.id) ? 'checked' : ''}><span class="tl-t">${esc(p.texto)}<span class="tl-m">desde ${br(p.criado)}</span></span></label>`).join('')}</div>
      <div class="actions"><button class="btn" data-a="fechar">Cancelar</button><span class="grow"></span><button class="btn primary" data-a="ok">${icon('check', 15)} Feedback feito</button></div>`,
    on: {
      ck: (v, ds, el) => { if (el.checked) marc.add(ds.id); else marc.delete(ds.id); },
      fechar: () => closeSheet(),
      ok: () => {
        closeSheet();
        update((st) => { for (const p of st.pautas) if (marc.has(p.id)) { p.status = 'discutida'; p.discutidaEm = today(); p.onde = 'no feedback'; } });
        marcarFeedback();
        toast('Feedback feito · ' + marc.size + ' pauta' + (marc.size === 1 ? '' : 's') + ' conversada' + (marc.size === 1 ? '' : 's'));
      }
    }
  }));
  return true;
}

// ================= REUNIÕES =================
function telaReunioes(s) {
  const rs = s.reunioes || [];
  const plan = rs.filter((r) => r.status !== 'realizada').sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
  const feitas = rs.filter((r) => r.status === 'realizada').sort((a, b) => b.data.localeCompare(a.data));
  const t = today();
  const linha = (r) => `<div class="tl tl-link ${r.status === 'realizada' ? 'done' : ''}" data-a="rAbrir" data-id="${r.id}">
      <span class="ev-data"><b>${Number(r.data.slice(8))}</b><small>${DOW_SHORT[dow(r.data)]}</small></span>
      <span class="tl-t">${esc(r.titulo || 'Reunião')}<span class="tl-m">${esc([r.hora, lojaDe(r) === 'Ambas' ? 'ambas as lojas' : r.loja, r.itens.length + (r.itens.length === 1 ? ' item' : ' itens') + ' na pauta'].filter(Boolean).join(' · '))}</span></span>
      ${r.status === 'realizada' ? '<span class="tl-d">Realizada</span>' : `<span class="tl-d ${r.data < t ? 'late' : r.data === t ? 'soon' : ''}">${r.data < t ? 'Passou · concluir' : r.data === t ? 'Hoje' : br(r.data)}</span>`}
      <button class="pill" data-a="rRel" data-id="${r.id}" title="Relatório para apresentar">${icon('doc', 13)} Relatório</button></div>`;
  return {
    html: `<div class="fx-dica">Monte a reunião escolhendo as pautas que você já anotou, acrescente complementos e organize a ordem. Gere o relatório para apresentar e, ao terminar, conclua: as pautas viram “discutidas” e a ata já sai pronta.</div>
      <section class="card"><div class="card-h"><span class="t">Próximas reuniões</span><button class="btn primary" data-a="rNova">${icon('plus', 15)} Nova reunião</button></div>
        <div class="tlist">${plan.map(linha).join('') || '<div class="empty">Nenhuma reunião marcada.</div>'}</div></section>
      ${feitas.length ? `<section class="card"><div class="card-h"><span class="t">Realizadas</span><span class="small">${feitas.length}</span></div><div class="tlist">${feitas.slice(0, 30).map(linha).join('')}</div></section>` : ''}`,
    on: {
      rNova: () => abrirReuniao(null),
      rAbrir: (d) => abrirReuniao(d.id),
      rRel: (d) => { const r = (get().reunioes || []).find((x) => x.id === d.id); if (r) relatorioReuniao(r); },
      menu: (alvo) => {
        const row = alvo.closest('[data-a="rAbrir"]'); if (!row) return null;
        const id = row.dataset.id; const r = (get().reunioes || []).find((x) => x.id === id); if (!r) return null;
        return [{ label: 'Abrir / organizar', icone: 'pencil', fn: () => abrirReuniao(id) }, { label: 'Gerar relatório', icone: 'doc', fn: () => relatorioReuniao(r) }, '-',
          { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('reuniao-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((st) => { st.reunioes = st.reunioes.filter((x) => x.id !== id); }), 'Reunião excluída') }];
      }
    }
  };
}

export function abrirReuniao(id) {
  const ex = id ? (get().reunioes || []).find((r) => r.id === id) : null;
  if (id && !ex) return;
  const d = ex ? JSON.parse(JSON.stringify(ex)) : { titulo: '', data: today(), hora: '', loja: 'Ambas', itens: [], status: 'planejada' };
  const st = { extra: '' };
  const textoDe = (i) => (i.pautaId ? ((get().pautas || []).find((p) => p.id === i.pautaId) || {}).texto || i.texto : i.texto);
  openSheet(() => {
    const escolhidas = new Set(d.itens.map((i) => i.pautaId).filter(Boolean));
    const disp = (get().pautas || []).filter((p) => !p.pessoaId && p.status !== 'discutida' && serveLoja(p, d.loja));
    return {
      html: `<div class="sheet-t">${ex ? (d.status === 'realizada' ? 'Reunião realizada' : 'Reunião') : 'Nova reunião'}</div>
        <div class="field"><input id="rn-t" data-in="titulo" value="${esc(d.titulo)}" placeholder="Título · ex.: Reunião de equipe de dezembro" maxlength="100"></div>
        <div class="grid2"><div class="field"><label for="rn-d">Data</label><input id="rn-d" type="date" data-ch="data" value="${esc(d.data)}"></div>
          <div class="field"><label for="rn-h">Horário</label><input id="rn-h" type="time" data-ch="hora" value="${esc(d.hora)}"></div></div>
        <div class="field"><span class="lbl">Com a equipe de</span>${chips(LOCAIS.map((l) => ({ v: l, label: l === 'Ambas' ? 'Ambas as lojas' : l, on: d.loja === l })), 'loja')}</div>
        <div class="field"><span class="lbl">Pautas anotadas · toque para incluir</span>
          ${disp.length ? `<div class="chips">${disp.map((p) => `<button class="chip ${escolhidas.has(p.id) ? 'on' : ''}" data-a="tgPauta" data-v="${p.id}" aria-pressed="${escolhidas.has(p.id)}">${escolhidas.has(p.id) ? '✓ ' : '+ '}${esc(corta(p.texto, 60))}</button>`).join('')}</div>` : '<div class="tiny">Nenhuma pauta aberta para esta loja. Anote na aba Pautas ou use os complementos abaixo.</div>'}</div>
        <div class="field"><span class="lbl">Complementos</span><div class="row" style="gap:6px"><input id="rn-x" data-in="extra" data-enter="addExtra" value="${esc(st.extra)}" placeholder="Outro assunto para esta reunião" maxlength="200"><button class="btn" data-a="addExtra">${icon('plus', 14)}</button></div></div>
        <div class="field"><span class="lbl">Ordem da reunião · ${d.itens.length} ${d.itens.length === 1 ? 'item' : 'itens'}</span>
          <div class="rn-ordem">${d.itens.map((i, k) => `<div class="rn-it">
            <b class="rn-n">${k + 1}</b>
            <div class="grow"><div class="rn-tx">${esc(textoDe(i))}${i.pautaId ? '' : ' <span class="tiny">· complemento</span>'}</div>
              <input class="rn-nota" data-in="nota" data-k="${k}" value="${esc(i.nota || '')}" placeholder="Anotação (o que foi falado/decidido)" maxlength="300"></div>
            <button class="ibtn" data-a="sobe" data-k="${k}" aria-label="Subir" ${k ? '' : 'disabled'}>▲</button><button class="ibtn" data-a="desce" data-k="${k}" aria-label="Descer" ${k < d.itens.length - 1 ? '' : 'disabled'}>▼</button><button class="ibtn" data-a="tira" data-k="${k}" aria-label="Tirar da reunião">×</button></div>`).join('') || '<div class="tiny">Inclua pautas ou complementos acima.</div>'}</div></div>
        <div class="actions" style="flex-wrap:wrap">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<button class="btn" data-a="rel">${icon('doc', 15)} Gerar relatório</button><span class="grow"></span>
          ${d.status !== 'realizada' ? `<button class="btn" data-a="concluir" title="Marca as pautas como discutidas e cria a ata">${icon('check', 15)} Concluir e gerar ata</button>` : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        titulo: (v) => { d.titulo = v; }, data: (v) => { d.data = v || today(); }, hora: (v) => { d.hora = v; },
        loja: (x) => { d.loja = x.v; renderSheet(); },
        tgPauta: (x) => { if (escolhidas.has(x.v)) d.itens = d.itens.filter((i) => i.pautaId !== x.v); else { const p = get().pautas.find((y) => y.id === x.v); d.itens.push({ id: uid(), pautaId: x.v, texto: p ? p.texto : '', nota: '' }); } renderSheet(); },
        extra: (v) => { st.extra = v; },
        addExtra: () => { const tx = st.extra.trim(); if (!tx) return; d.itens.push({ id: uid(), pautaId: '', texto: tx, nota: '' }); st.extra = ''; renderSheet(); setTimeout(() => document.getElementById('rn-x')?.focus(), 30); },
        nota: (v, ds) => { const i = d.itens[Number(ds.k)]; if (i) i.nota = v; },
        sobe: (x) => { const k = Number(x.k); if (k > 0) { [d.itens[k - 1], d.itens[k]] = [d.itens[k], d.itens[k - 1]]; renderSheet(); } },
        desce: (x) => { const k = Number(x.k); if (k < d.itens.length - 1) { [d.itens[k + 1], d.itens[k]] = [d.itens[k], d.itens[k + 1]]; renderSheet(); } },
        tira: (x) => { d.itens.splice(Number(x.k), 1); renderSheet(); },
        rel: () => relatorioReuniao({ ...d, itens: d.itens.map((i) => ({ ...i, texto: textoDe(i) })) }),
        del: () => { closeSheet(); update((s2) => { s2.reunioes = s2.reunioes.filter((r) => r.id !== id); }); toast('Reunião excluída'); },
        save: () => { if (!salvar()) return; closeSheet(); toast(ex ? 'Reunião salva' : 'Reunião criada'); },
        concluir: () => {
          if (!d.itens.length) { toast('Inclua ao menos um item na reunião'); return; }
          const rid = salvar(); if (!rid) return;
          const ataId = uid();
          const texto = d.itens.map((i, k) => `## ${k + 1}. ${textoDe(i)}\n${(i.nota || '').trim() || '- '}`).join('\n\n');
          update((s2) => {
            const r = s2.reunioes.find((x) => x.id === rid); r.status = 'realizada'; r.ataId = ataId;
            for (const i of r.itens) { const p = s2.pautas.find((y) => y.id === i.pautaId); if (p) { p.status = 'discutida'; p.discutidaEm = r.data; p.onde = 'na reunião ' + (r.titulo || br(r.data)); } }
            s2.atas.push({ id: ataId, assunto: r.titulo || 'Reunião de ' + br(r.data), data: r.data, hora: r.hora, loja: r.loja, presentes: [], convidados: '', texto, reuniaoId: rid, criado: today() });
          });
          closeSheet(); toast('Reunião concluída · ata criada: marque quem esteve presente');
          ui.aba = 'atas'; refresh(); setTimeout(() => abrirAta(ataId), 80);
        }
      }
    };
  });
  // grava e devolve o id
  function salvar() {
    if (!d.data) { toast('Escolha a data'); return ''; }
    const dados = { titulo: String(d.titulo || '').trim(), data: d.data, hora: d.hora, loja: d.loja, itens: d.itens.map((i) => ({ id: i.id, pautaId: i.pautaId, texto: i.pautaId ? '' : i.texto, nota: i.nota || '' })) };
    let rid = id;
    update((s2) => { if (ex) Object.assign(s2.reunioes.find((r) => r.id === id), dados); else { rid = uid(); s2.reunioes.push({ ...dados, id: rid, status: 'planejada', ataId: '', criado: today() }); } });
    id = rid; // depois de salvar, a janela passa a editar a reunião criada
    return rid;
  }
  setTimeout(() => { if (!ex) document.getElementById('rn-t')?.focus(); }, 60);
}

// ================= ATAS =================
function telaAtas(s) {
  const as = (s.atas || []).slice().sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')));
  // lista simples, fundo branco: data · horário · local, pauta, orientação e quem foi orientado
  const orientacao = (a) => String(a.texto || '').split('\n')
    .map((l) => l.replace(/^\s*(#+\s*|[-*]\s*(\[[ xX]\]\s*)?)/, '').replace(/\*\*/g, '').trim()).filter((l) => l && l !== '-');
  const linha = (a) => {
    const quem = [...(a.presentes || []).filter((id) => pessoa(id)).map(nomeDe), ...(String(a.convidados || '').trim() ? [a.convidados.trim()] : [])].join(', ');
    const or = orientacao(a);
    return `<li class="atl-i" data-a="aAbrir" data-id="${a.id}" tabindex="0">
      <div class="atl-h"><span>${esc([DOW_SHORT[dow(a.data)] + ' ' + br(a.data), a.hora, lojaDe(a) === 'Ambas' ? 'Ambas as lojas' : a.loja].filter(Boolean).join(' · '))}</span><span class="grow"></span>
        <button class="atl-ver" data-a="aRel" data-id="${a.id}" title="Ver / imprimir a ata">${icon('doc', 12)} Ver</button></div>
      <dl class="atl-dl"><dt>Pauta</dt><dd class="atl-pauta">${esc(a.assunto)}</dd>
        <dt>Orientação</dt><dd>${or.length ? or.map(esc).join('<br>') : '<span class="atl-nd">—</span>'}</dd>
        <dt>Orientados</dt><dd>${quem ? esc(quem) : '<span class="atl-nd">—</span>'}</dd></dl></li>`;
  };
  return {
    html: `<div class="atl-cab"><span class="small">${as.length} ${as.length === 1 ? 'ata' : 'atas'}</span><span class="grow"></span><button class="pill" data-a="aNova">${icon('plus', 13)} Nova ata</button></div>
      ${as.length ? `<ul class="atl">${as.map(linha).join('')}</ul>` : '<div class="empty">Nenhuma ata ainda. Crie uma aqui ou conclua uma reunião.</div>'}`,
    on: {
      aNova: () => abrirAta(null),
      aAbrir: (d) => abrirAta(d.id),
      aRel: (d) => { const a = (get().atas || []).find((x) => x.id === d.id); if (a) relatorioAta(a); },
      menu: (alvo) => {
        const row = alvo.closest('[data-a="aAbrir"]'); if (!row) return null;
        const id = row.dataset.id; const a = (get().atas || []).find((x) => x.id === id); if (!a) return null;
        return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrirAta(id) }, { label: 'Ver / imprimir', icone: 'doc', fn: () => relatorioAta(a) }, '-',
          { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('ata-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((st) => { st.atas = st.atas.filter((x) => x.id !== id); }), 'Ata excluída') }];
      }
    }
  };
}

export function abrirAta(id) {
  const ex = id ? (get().atas || []).find((a) => a.id === id) : null;
  if (id && !ex) return;
  const d = ex ? JSON.parse(JSON.stringify(ex)) : { assunto: '', data: today(), hora: '', loja: 'Ambas', presentes: [], convidados: '', texto: '' };
  const pres = new Set(d.presentes || []);
  openSheet(() => {
    const eq = equipe(d.loja);
    const lojasEq = d.loja === 'Ambas' ? LOJAS : [d.loja];
    return {
      html: `<div class="sheet-t">${ex ? 'Ata' : 'Nova ata'}</div>
        <div class="field"><label for="at-a">Assunto</label><input id="at-a" data-in="assunto" value="${esc(d.assunto)}" placeholder="Ex.: Alinhamento do fechamento de caixa" maxlength="140"></div>
        <div class="grid2"><div class="field"><label for="at-d">Data</label><input id="at-d" type="date" data-ch="data" value="${esc(d.data)}"></div>
          <div class="field"><label for="at-h">Horário</label><input id="at-h" type="time" data-ch="hora" value="${esc(d.hora)}"></div></div>
        <div class="field"><span class="lbl">Loja</span>${chips(LOCAIS.map((l) => ({ v: l, label: l === 'Ambas' ? 'Ambas as lojas' : l, on: d.loja === l })), 'loja')}</div>
        <div class="field"><div class="between"><span class="lbl">Presença da equipe · <span id="at-np">${eq.filter((p) => pres.has(p.id)).length}</span> de ${eq.length}</span>
          <span class="row" style="gap:4px"><button class="pill" data-a="todos">Todos</button><button class="pill" data-a="nenhum">Limpar</button></span></div>
          ${lojasEq.map((l) => { const xs = eq.filter((p) => p.loja === l); return `${lojasEq.length > 1 ? `<div class="fb-g"><span>${esc(l)}</span></div>` : ''}<div class="at-eq">${xs.map((p) => `<label class="at-p"><input type="checkbox" data-ch="pres" data-id="${p.id}" ${pres.has(p.id) ? 'checked' : ''}><span>${esc(p.n)}<small>${esc(p.f)}</small></span></label>`).join('') || '<div class="tiny">Ninguém cadastrado nesta loja.</div>'}</div>`; }).join('')}</div>
        <div class="field"><label for="at-c">Outros participantes (opcional)</label><input id="at-c" data-in="convidados" value="${esc(d.convidados)}" placeholder="Ex.: técnico, supervisor regional" maxlength="200"></div>
        <div class="field"><label for="at-x">Anotações, decisões e encaminhamentos</label><textarea id="at-x" data-in="texto" rows="9" placeholder="# Assuntos&#10;- decisão…&#10;- [ ] encaminhamento (responsável, prazo)">${esc(d.texto)}</textarea><div class="tiny mt8">Aceita a mesma formatação das Notas: # título, - lista, - [ ] tarefa, **negrito**.</div></div>
        <div class="actions" style="flex-wrap:wrap">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<button class="btn" data-a="rel">${icon('doc', 15)} Ver / imprimir</button><span class="grow"></span><button class="btn" data-a="fechar">Cancelar</button><button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        assunto: (v) => { d.assunto = v; }, data: (v) => { d.data = v || today(); }, hora: (v) => { d.hora = v; }, convidados: (v) => { d.convidados = v; }, texto: (v) => { d.texto = v; },
        loja: (x) => { d.loja = x.v; renderSheet(); },
        pres: (v, ds, el) => { if (el.checked) pres.add(ds.id); else pres.delete(ds.id); const n = document.getElementById('at-np'); if (n) n.textContent = equipe(d.loja).filter((p) => pres.has(p.id)).length; },
        todos: () => { equipe(d.loja).forEach((p) => pres.add(p.id)); renderSheet(); },
        nenhum: () => { pres.clear(); renderSheet(); },
        rel: () => relatorioAta({ ...d, presentes: [...pres] }),
        fechar: () => closeSheet(),
        del: () => { closeSheet(); update((s2) => { s2.atas = s2.atas.filter((a) => a.id !== id); }); toast('Ata excluída'); },
        save: () => {
          const assunto = String(d.assunto || '').trim();
          if (!assunto) { toast('Escreva o assunto'); return; }
          const dados = { assunto, data: d.data, hora: d.hora, loja: d.loja, presentes: [...pres].filter((pid) => equipe(d.loja).some((p) => p.id === pid)), convidados: String(d.convidados || '').trim(), texto: d.texto || '' };
          update((s2) => { if (ex) Object.assign(s2.atas.find((a) => a.id === id), dados); else s2.atas.push({ ...dados, id: uid(), reuniaoId: '', criado: today() }); });
          closeSheet(); toast(ex ? 'Ata salva' : 'Ata criada');
        }
      }
    };
  });
  setTimeout(() => { if (!ex) document.getElementById('at-a')?.focus(); }, 60);
}

// ================= PERGUNTAS =================
function sugestaoDia(q) {
  const t = today();
  if (q.prazo && q.prazo <= t) return t;
  if (q.prio === 'urgente') return t;
  if (q.prazo && q.prazo <= addDays(t, 1)) return addDays(t, 1);
  if (q.prio === 'alta') return addDays(t, 1);
  return q.prazo && q.prazo <= addDays(t, 3) ? addDays(t, 1) : '';
}
const todoDa = (q) => (get().todos || []).find((x) => x.perguntaId === q.id && !x.done);
const tituloTodo = (q) => 'Responder ' + quemTxt(q) + ': ' + corta(q.texto, 70);
export function colocarPerguntaNoDia(st, q, data) {
  if ((st.todos || []).some((x) => x.perguntaId === q.id && !x.done)) return;
  st.todos.push({ id: uid(), title: tituloTodo(q), cat: 'equipe', loja: q.quem && q.quem.pessoaId ? (pessoa(q.quem.pessoaId) || {}).loja || '' : '', p: q.prio === 'urgente' || q.prio === 'alta' ? q.prio : null, auto: true, date: data, time: '', done: false, doneAt: '', home: true, semana: '', createdAt: today(), perguntaId: q.id });
}
function telaPerguntas(s) {
  const t = today();
  const qs = s.perguntas || [];
  const abertas = qs.filter((q) => q.status !== 'respondida').sort((a, b) => PRIO[a.prio || 'media'].rank - PRIO[b.prio || 'media'].rank || (a.prazo || '9').localeCompare(b.prazo || '9'));
  const feitas = qs.filter((q) => q.status === 'respondida').sort((a, b) => (b.respondidaEm || '').localeCompare(a.respondidaEm || ''));
  const linha = (q) => {
    const td = todoDa(q);
    const sug = !td && q.status !== 'respondida' ? sugestaoDia(q) : '';
    const tag = q.status === 'respondida' ? 'Respondida ' + br(q.respondidaEm) : q.prazo ? (q.prazo < t ? 'Atrasada · ' : 'Prazo ') + br(q.prazo) : '';
    return `<div class="tl tl-link ${q.status === 'respondida' ? 'done' : ''}" data-a="qAbrir" data-id="${q.id}">
      <button class="tl-ck" data-a="qFeita" data-id="${q.id}" style="--c:${PRIO[q.prio || 'media'].color}" aria-pressed="${q.status === 'respondida'}" aria-label="Marcar como respondida" title="Respondida">${q.status === 'respondida' ? icon('check', 12, 'stroke-width="3"') : ''}</button>
      <span class="tl-t">${esc(q.texto)}<span class="tl-m">${esc([quemTxt(q) + (idsQuem(q).length ? ' (equipe)' : ''), PRIO[q.prio || 'media'].name, td ? 'no seu dia ' + br(td.date) : '', q.resposta ? 'resposta: ' + corta(q.resposta, 60) : ''].filter(Boolean).join(' · '))}</span></span>
      ${tag ? `<span class="tl-d ${q.status !== 'respondida' && q.prazo && q.prazo < t ? 'late' : q.status !== 'respondida' && q.prazo && q.prazo <= addDays(t, 1) ? 'soon' : ''}">${esc(tag)}</span>` : ''}
      ${sug ? `<button class="pill" data-a="qDia" data-id="${q.id}" data-d="${sug}" title="Colocar no seu dia">${icon('sun', 13)} ${sug === t ? 'Hoje' : 'Amanhã'}</button>` : ''}</div>`;
  };
  return {
    html: `<div class="fx-dica">Sempre que te fizerem uma pergunta, anote aqui: quem perguntou, prazo e prioridade. As mais urgentes aparecem como sugestão no Meu dia (hoje ou amanhã, conforme o prazo).</div>
      <section class="card"><div class="card-h"><span class="t">Perguntas para responder</span><button class="btn primary" data-a="qNova">${icon('plus', 15)} Nova pergunta</button></div>
        <div class="tlist">${abertas.map(linha).join('') || '<div class="empty">Nenhuma pergunta pendente.</div>'}</div></section>
      ${feitas.length ? `<button class="tl-sec" data-a="verFeitas" aria-expanded="${ui.verFeitas}">${icon(ui.verFeitas ? 'chev' : 'next', 14)} ✓ Respondidas · ${feitas.length}</button>${ui.verFeitas ? `<section class="card"><div class="tlist">${feitas.slice(0, 60).map(linha).join('')}</div></section>` : ''}` : ''}`,
    on: {
      qNova: () => abrirPergunta(null),
      qAbrir: (d) => abrirPergunta(d.id),
      qFeita: (d) => marcarPergunta(d.id),
      qDia: (d) => { update((st) => { const q = st.perguntas.find((x) => x.id === d.id); if (q) colocarPerguntaNoDia(st, q, d.d); }); toast('No seu dia · ' + (d.d === today() ? 'hoje' : br(d.d))); },
      menu: (alvo) => {
        const row = alvo.closest('[data-a="qAbrir"]'); if (!row) return null;
        const id = row.dataset.id; const q = (get().perguntas || []).find((x) => x.id === id); if (!q) return null;
        return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrirPergunta(id) }, { label: q.status === 'respondida' ? 'Voltar para pendentes' : 'Marcar como respondida', icone: 'check', fn: () => marcarPergunta(id, true) },
          ...(q.status !== 'respondida' && !todoDa(q) ? [{ label: 'Colocar no meu dia de hoje', icone: 'sun', fn: () => update((st) => colocarPerguntaNoDia(st, st.perguntas.find((x) => x.id === id), today())) }, { label: 'Colocar no meu dia de amanhã', icone: 'sun', fn: () => update((st) => colocarPerguntaNoDia(st, st.perguntas.find((x) => x.id === id), addDays(today(), 1))) }] : []), '-',
          { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('perg-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((st) => { st.perguntas = st.perguntas.filter((x) => x.id !== id); }), 'Pergunta excluída') }];
      }
    }
  };
}
function aplicarResposta(st, id, on) {
  const q = st.perguntas.find((x) => x.id === id); if (!q) return;
  q.status = on ? 'respondida' : 'aberta'; q.respondidaEm = on ? today() : '';
  // a tarefa do dia ligada a ela acompanha
  for (const x of st.todos.filter((y) => y.perguntaId === id)) { if (on && !x.done) { x.done = true; x.doneAt = today(); } }
}
function marcarPergunta(id, agora) {
  const q = (get().perguntas || []).find((x) => x.id === id); if (!q) return;
  const on = q.status !== 'respondida';
  if (!on || agora) { update((st) => aplicarResposta(st, id, on)); return; }
  comDesfazer('perg:' + id, `[data-a="qFeita"][data-id="${id}"]`, 'concluir', () => update((st) => aplicarResposta(st, id, true)), 'Pergunta respondida');
}

export function abrirPergunta(id) {
  const ex = id ? (get().perguntas || []).find((q) => q.id === id) : null;
  if (id && !ex) return;
  const t = today();
  const d = ex ? JSON.parse(JSON.stringify(ex)) : { texto: '', quem: { pessoaId: '', pessoas: [], nome: '' }, prazo: '', prio: 'media', resposta: '', status: 'aberta' };
  d.quem.pessoas = idsQuem(d);
  const st = { dia: 'auto' };
  const prazoChip = () => (!d.prazo ? '' : d.prazo === t ? 'hoje' : d.prazo === addDays(t, 1) ? 'amanha' : 'data');
  openSheet(() => {
    const sug = sugestaoDia(d);
    const jaNoDia = ex && todoDa(ex);
    return {
      html: `<div class="sheet-t">${ex ? 'Pergunta' : 'Nova pergunta'}</div>
        <div class="field"><textarea id="pg-t" data-in="texto" rows="3" placeholder="O que te perguntaram?" maxlength="400">${esc(d.texto)}</textarea></div>
        <div class="field"><span class="lbl">Quem perguntou · pode marcar mais de uma pessoa${d.quem.pessoas.length ? ' · ' + d.quem.pessoas.length + ' marcada' + (d.quem.pessoas.length > 1 ? 's' : '') : ''}</span>
          ${LOJAS.map((l) => { const g = get().team[l] || []; return g.length ? `<div class="tiny mt8">${esc(l)}</div><div class="chips">${g.map((p) => { const on = d.quem.pessoas.includes(p.id); return `<button type="button" class="chip ${on ? 'on' : ''}" data-a="pesTg" data-v="${p.id}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(p.n)}</button>`; }).join('')}</div>` : ''; }).join('')}
          <input id="pg-n" class="mt8" data-in="nome" value="${esc(d.quem.nome || '')}" placeholder="Outras pessoas (fora da equipe) · nomes separados por vírgula" maxlength="120"></div>
        <div class="field"><span class="lbl">Prazo (opcional)</span>${chips([['', 'Sem prazo'], ['hoje', 'Hoje'], ['amanha', 'Amanhã'], ['data', 'Escolher data']].map(([v, l]) => ({ v, label: l, on: prazoChip() === v || (v === 'data' && st.escolher) })), 'prazo')}
          ${prazoChip() === 'data' || st.escolher ? `<input class="mt8" type="date" data-ch="prazoData" value="${esc(d.prazo)}" min="${t}" style="width:190px" aria-label="Data do prazo">` : ''}</div>
        <div class="field"><span class="lbl">Prioridade</span>${chips(Object.entries(PRIO).map(([k, p]) => ({ v: k, label: p.name, on: d.prio === k, color: p.color })), 'prio')}</div>
        ${d.status !== 'respondida' ? `<div class="field"><span class="lbl">Colocar no meu dia</span>${jaNoDia ? `<div class="tiny">Já está no seu dia de ${br(jaNoDia.date)}.</div>` : `${chips([['auto', sug ? 'Sugestão: ' + (sug === t ? 'hoje' : 'amanhã') : 'Só anotar'], ['hoje', 'Hoje'], ['amanha', 'Amanhã'], ['nao', 'Não colocar']].map(([v, l]) => ({ v, label: l, on: st.dia === v })), 'dia')}<div class="tiny mt8">${sug ? 'Pela prioridade e pelo prazo, dá para responder ' + (sug === t ? 'hoje' : 'amanhã') + '.' : 'Sem prazo apertado: fica nas Perguntas e aparece nas sugestões do Meu dia quando chegar perto.'}</div>`}</div>` : ''}
        <div class="field"><label for="pg-r">Resposta (opcional)</label><textarea id="pg-r" data-in="resposta" rows="2" placeholder="O que você respondeu" maxlength="600">${esc(d.resposta || '')}</textarea></div>
        <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<span class="grow"></span><button class="btn" data-a="fechar">Cancelar</button>${ex && d.status !== 'respondida' ? '<button class="btn" data-a="respondida">Respondida</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        texto: (v) => { d.texto = v; }, nome: (v) => { d.quem.nome = v; }, resposta: (v) => { d.resposta = v; },
        pesTg: (x) => { const a = d.quem.pessoas; d.quem.pessoas = a.includes(x.v) ? a.filter((i) => i !== x.v) : [...a, x.v]; renderSheet(); },
        prazo: (x) => { st.escolher = x.v === 'data'; d.prazo = x.v === 'hoje' ? t : x.v === 'amanha' ? addDays(t, 1) : x.v === 'data' ? (d.prazo || '') : ''; renderSheet(); },
        prazoData: (v) => { d.prazo = v; },
        prio: (x) => { d.prio = x.v; renderSheet(); },
        dia: (x) => { st.dia = x.v; renderSheet(); },
        fechar: () => closeSheet(),
        del: () => { closeSheet(); update((s2) => { s2.perguntas = s2.perguntas.filter((q) => q.id !== id); }); toast('Pergunta excluída'); },
        respondida: () => { if (gravar()) { update((s2) => aplicarResposta(s2, id, true)); closeSheet(); toast('Pergunta respondida'); } },
        save: () => { if (gravar()) { closeSheet(); toast(ex ? 'Pergunta salva' : 'Pergunta anotada'); } }
      }
    };
  });
  function gravar() {
    const texto = String(d.texto || '').trim();
    if (!texto) { toast('Escreva a pergunta'); return false; }
    const ids = d.quem.pessoas.filter((i) => pessoa(i) || idsQuem(ex || {}).includes(i));
    const quem = { pessoaId: ids[0] || '', pessoas: ids, nome: String(d.quem.nome || '').trim() };
    if (!ids.length && !quem.nome) { toast('Marque quem perguntou (ou escreva o nome)'); return false; }
    const dados = { texto, quem, prazo: d.prazo || '', prio: d.prio || 'media', resposta: String(d.resposta || '').trim() };
    const sug = sugestaoDia(dados);
    const dia = st.dia === 'hoje' ? t : st.dia === 'amanha' ? addDays(t, 1) : st.dia === 'auto' ? sug : '';
    let qid = id;
    update((s2) => {
      if (ex) Object.assign(s2.perguntas.find((q) => q.id === id), dados);
      else { qid = uid(); s2.perguntas.push({ ...dados, id: qid, status: 'aberta', criado: t, respondidaEm: '' }); }
      const q = s2.perguntas.find((x) => x.id === qid);
      if (dia && q.status !== 'respondida') colocarPerguntaNoDia(s2, q, dia);
    });
    if (dia) setTimeout(() => toast('Anotada e colocada no seu dia · ' + (dia === t ? 'hoje' : br(dia))), 400);
    return true;
  }
  setTimeout(() => { if (!ex) document.getElementById('pg-t')?.focus(); }, 60);
}

// ================= RELATÓRIOS (para apresentar ou imprimir) =================
function relatorio(titulo, sub, corpoHtml, texto) {
  document.getElementById('relatorio')?.remove();
  const v = document.createElement('div');
  v.id = 'relatorio';
  v.innerHTML = `<div class="rel-box" role="dialog" aria-label="${esc(titulo)}">
      <div class="rel-bar"><b>${esc(titulo)}</b><span class="grow"></span>
        <button class="btn" data-rel="copiar">${icon('text', 15)} Copiar texto</button>
        <button class="btn primary" data-rel="imprimir">${icon('doc', 15)} Imprimir / PDF</button>
        <button class="ibtn" data-rel="fechar" aria-label="Fechar">${icon('x', 18)}</button></div>
      <div class="rel-pag"><h1>${esc(titulo)}</h1><div class="rel-sub">${esc(sub)}</div>${corpoHtml}<div class="rel-rod">Gerado pelo Notes App em ${br(today())}/${today().slice(0, 4)}</div></div></div>`;
  const fechar = () => { v.remove(); document.body.classList.remove('imprimindo'); document.removeEventListener('keydown', tecla, true); };
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); fechar(); } };
  v.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-rel]');
    if (!b && e.target !== v) return;
    const a = b ? b.dataset.rel : 'fechar';
    if (a === 'fechar') fechar();
    else if (a === 'imprimir') { document.body.classList.add('imprimindo'); setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('imprimindo'), 500); }, 50); }
    else if (a === 'copiar') { try { await navigator.clipboard.writeText(texto); toast('Texto copiado'); } catch (er) { toast('Não consegui copiar'); } }
  });
  document.addEventListener('keydown', tecla, true);
  document.body.appendChild(v);
}
function relatorioReuniao(r) {
  const textoDe = (i) => (i.pautaId ? ((get().pautas || []).find((p) => p.id === i.pautaId) || {}).texto || i.texto : i.texto);
  const sub = [quando(r.data, r.hora), lojaDe(r) === 'Ambas' ? 'Equipes das duas lojas' : 'Equipe ' + r.loja, r.itens.length + (r.itens.length === 1 ? ' assunto' : ' assuntos')].join(' · ');
  const html = `<h2>Ordem da reunião</h2><ol class="rel-ol">${r.itens.map((i) => `<li><b>${esc(textoDe(i))}</b>${i.nota ? `<p>${esc(i.nota)}</p>` : ''}</li>`).join('') || '<li>Sem itens.</li>'}</ol>`;
  const txt = `*${r.titulo || 'Reunião'}*\n${sub}\n\n` + r.itens.map((i, k) => `${k + 1}. ${textoDe(i)}${i.nota ? '\n   ' + i.nota : ''}`).join('\n');
  relatorio(r.titulo || 'Reunião', sub, html, txt);
}
function relatorioAta(a) {
  const eq = equipe(lojaDe(a));
  const pres = eq.filter((p) => (a.presentes || []).includes(p.id));
  const aus = eq.filter((p) => !(a.presentes || []).includes(p.id));
  const sub = [quando(a.data, a.hora), lojaDe(a) === 'Ambas' ? 'Ambas as lojas' : a.loja].join(' · ');
  const nomes = (xs) => xs.map((p) => esc(p.n) + (lojaDe(a) === 'Ambas' ? ' <small>(' + esc(p.loja) + ')</small>' : '')).join(', ');
  const html = `<h2>Presentes (${pres.length})</h2><p>${nomes(pres) || '—'}${a.convidados ? '<br>Outros: ' + esc(a.convidados) : ''}</p>
    ${aus.length ? `<h2>Ausentes (${aus.length})</h2><p>${nomes(aus)}</p>` : ''}
    <h2>Registro</h2><div class="md">${renderMd(a.texto || '') || '<p>—</p>'}</div>`;
  const txt = `*Ata · ${a.assunto}*\n${sub}\n\nPresentes: ${pres.map((p) => p.n).join(', ') || '—'}${a.convidados ? '\nOutros: ' + a.convidados : ''}${aus.length ? '\nAusentes: ' + aus.map((p) => p.n).join(', ') : ''}\n\n${a.texto || ''}`;
  relatorio('Ata · ' + a.assunto, sub, html, txt);
}

// Para as sugestões do Meu dia: perguntas abertas que ainda não estão no dia
export function perguntasParaSugerir(T) {
  return (get().perguntas || []).filter((q) => q.status !== 'respondida' && !todoDa(q)).map((q) => {
    const lv = q.prazo && q.prazo < T ? 'urgente' : q.prazo && q.prazo <= addDays(T, 1) ? (q.prio === 'urgente' ? 'urgente' : 'alta') : q.prio || 'media';
    return { q, lv, titulo: tituloTodo(q), meta: 'Perguntas · ' + quemTxt(q) + (q.prazo ? ' · prazo ' + br(q.prazo) : '') };
  }).filter((x) => x.q.prazo ? x.q.prazo <= addDays(T, 7) : true);
}
