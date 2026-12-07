// Extintores das lojas: aparecem na aba Documentos (com alvarás, licenças e validades).
import { get, update, LOJAS } from '../store.js';
import { icon, chips, lojaEscolha, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { extStatus } from '../logic.js';
import { today, br, esc, uid } from '../util.js';
// ---------- Extintores (as duas lojas) ----------
// Prazo controlado: a recarga, que vale 1 ano. Avisa 30 dias antes (e nos Avisos do dia, 15 dias antes).
const TIPOS = ['ABC', 'BC', 'CO2', 'Água', 'Classe K'];
const EXT_COR = { late: 'var(--red)', soon: 'var(--amber)', ok: 'var(--green)', sem: 'var(--dim)' };
const maisAnos = (d, n) => (Number(d.slice(0, 4)) + n) + d.slice(4).replace('-02-29', '-02-28');
const dataCurta = (d) => br(d) + '/' + d.slice(2, 4);

export function extCard(filtro = 'Todos') {
  const daLojaTodos = (get().extintores || []).filter((e) => filtro === 'Todos' || e.loja === filtro);
  // vencidos aparecem só nas Pendências, no topo da aba (sem repetir aqui)
  const vencidos = daLojaTodos.filter((e) => extStatus(e).k === 'late').length;
  const lista = daLojaTodos.filter((e) => extStatus(e).k !== 'late');
  const pend = lista.filter((e) => extStatus(e).k === 'soon').length;
  const grupos = LOJAS.filter((l) => filtro === 'Todos' || filtro === l).map((l) => {
    const daLoja = lista.filter((e) => e.loja === l).sort((a, b) => (extStatus(a).due || '9').localeCompare(extStatus(b).due || '9'));
    return `<div class="fb-g"><span>${esc(l)} · ${daLoja.length}</span><button class="pill" data-a="extNovo" data-l="${esc(l)}">${icon('plus', 13)} Extintor</button></div>
      <div class="tlist">${daLoja.map((e) => {
        const st = extStatus(e);
        const txt = st.k === 'sem' ? 'Sem prazo' : 'Recarga ' + (st.n < 0 ? 'vencida ' : 'até ') + dataCurta(st.due);
        return `<div class="tl tl-link" data-a="extAbrir" data-id="${e.id}"><span class="dot" style="background:${EXT_COR[st.k]};margin:0 4px" role="img" aria-label="${st.k === 'late' ? 'Vencido' : st.k === 'soon' ? 'Vence em breve' : 'Em dia'}"></span>
          <button class="tl-t" data-a="extAbrir" data-id="${e.id}">${esc(e.local || 'Extintor')}<span class="tl-m">${esc([e.tipo, e.cap].filter(Boolean).join(' · '))}</span></button>
          <span class="tl-d ${st.k === 'late' ? 'late' : st.k === 'soon' ? 'soon' : ''}">${esc(txt)}</span></div>`;
      }).join('') || `<div class="empty">${daLojaTodos.some((e) => e.loja === l) ? 'Os desta loja estão nas Pendências.' : 'Nenhum extintor cadastrado nesta loja.'}</div>`}</div>`;
  }).join('');
  return `<section class="card" id="sec-ext"><div class="card-h"><span class="t">Extintores</span>
      ${!lista.length ? '' : pend ? `<span class="cnt">${pend} ${pend === 1 ? 'vence' : 'vencem'} em breve</span>` : vencidos ? '' : `<span class="small green">${icon('check', 14)} todos em dia</span>`}</div>
    ${vencidos ? `<div class="tiny mb8">${vencidos} vencido${vencidos > 1 ? 's' : ''} ${vencidos > 1 ? 'estão' : 'está'} em Pendências, no topo.</div>` : ''}
    ${grupos}
    <div class="tiny mt8">A recarga vale 1 ano. Vermelho = vencido · amarelo = vence em até 30 dias.</div></section>`;
}

export function openExt(id, loja) {
  const ex = id ? (get().extintores || []).find((e) => e.id === id) : null;
  const t = today();
  const d = ex ? { ...ex } : { loja: loja || LOJAS[0], local: '', tipo: 'ABC', cap: '', recarga: maisAnos(t, 1) };
  const salvarExt = (extra, msg) => {
    if (!d.local.trim()) { toast('Escreva onde fica o extintor'); return; }
    update((s2) => {
      s2.extintores = s2.extintores || [];
      if (ex) { const x = s2.extintores.find((y) => y.id === id); Object.assign(x, d, { local: d.local.trim() }); if (extra) (x.hist = x.hist || []).push({ at: today(), what: extra }); }
      else s2.extintores.push({ ...d, local: d.local.trim(), id: uid(), hist: [{ at: today(), what: 'Cadastrado' }] });
    });
    closeSheet(); toast(msg || 'Salvo');
  };
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Extintor' : 'Novo extintor'}</div>
      <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja)}</div>
      <div class="field"><label for="x-l">Onde fica</label><input id="x-l" data-in="local" value="${esc(d.local)}" placeholder="Ex.: Cozinha, Salão, Caixa, Depósito" maxlength="60"></div>
      <div class="field"><span class="lbl">Tipo</span>${chips(TIPOS.map((x) => ({ v: x, label: x, on: d.tipo === x })), 'tipo')}</div>
      <div class="field"><label for="x-c">Capacidade (opcional)</label><input id="x-c" data-in="cap" value="${esc(d.cap)}" placeholder="Ex.: 4 kg, 6 kg, 10 L" maxlength="20"></div>
      <div class="field"><label for="x-r">Recarga válida até</label><input id="x-r" type="date" data-in="recarga" value="${esc(d.recarga)}"></div>
      <div class="tiny mb8">Veja a data na etiqueta do extintor. A recarga vale 1 ano.</div>
      ${ex ? `<div class="actions" style="justify-content:flex-start;flex-wrap:wrap">
          <button class="btn" data-a="recarregou">Recarga feita hoje</button></div>` : ''}
      ${ex && (ex.hist || []).length ? `<div class="lbl mt12">Histórico</div>${ex.hist.map((h) => `<div class="tiny">${br(h.at)}/${h.at.slice(2, 4)} · ${esc(h.what)}</div>`).join('')}` : ''}
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      local: (v) => { d.local = v; }, cap: (v) => { d.cap = v; },
      recarga: (v) => { d.recarga = v; },
      loja: (x) => { d.loja = x.v; renderSheet(); },
      tipo: (x) => { d.tipo = x.v; renderSheet(); },
      recarregou: () => { d.recarga = maisAnos(today(), 1); salvarExt('Recarga feita · válida até ' + dataCurta(d.recarga), 'Recarga registrada até ' + dataCurta(d.recarga)); },
      del: () => { if (!confirm('Excluir este extintor?')) return; update((s2) => { s2.extintores = s2.extintores.filter((y) => y.id !== id); }); closeSheet(); },
      save: () => salvarExt('', ex ? 'Salvo' : 'Extintor cadastrado')
    }
  }));
  setTimeout(() => { if (!ex) document.getElementById('x-l')?.focus(); }, 60);
}
export const extOn = { extNovo: (d) => openExt(null, d.l), extAbrir: (d) => openExt(d.id) };
