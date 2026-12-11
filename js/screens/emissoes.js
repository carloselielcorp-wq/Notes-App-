// Emissões de notas: tudo o que falta emitir num lugar só.
// - Notas cadastradas aqui (s.emissoes: { id, t, loja, valor, prazo, obs, emitida })
// - Notas de eventos da Agenda que já aconteceram e ainda estão com "Nota pendente" (e.notaEmitida)
// "Emitir" marca como emitida (com Desfazer). Emitidas do mês ficam embaixo.
import { get, update, LOJAS } from '../store.js';
import { header, icon, lojaTabs, lojaEscolha, comDesfazer, refresh, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { today, br, esc, uid, monthKey } from '../util.js';

const ui = { loja: 'Todos' };
const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const lista = () => get().emissoes || [];
const naLoja = (l, x) => l === 'Todos' || x.loja === l;
const evPend = (l = 'Todos') => (get().eventos || []).filter((e) => !e.notaEmitida && e.data && e.data <= today() && naLoja(l, e));

// pendências (para o número no menu)
export function emissoesPendentes(l = 'Todos') {
  return lista().filter((x) => !x.emitida && naLoja(l, x)).length + evPend(l).length;
}

export function render() {
  const t = today(), mk = monthKey(t);
  const pend = [
    ...lista().filter((x) => !x.emitida && naLoja(ui.loja, x)).map((x) => ({ k: 'n', id: x.id, t: x.t, loja: x.loja, quando: x.prazo || '', valor: x.valor, obs: x.obs })),
    ...evPend(ui.loja).map((e) => ({ k: 'ev', id: e.id, t: 'Evento · ' + (e.nome || e.ticket || 'sem nome'), loja: e.loja, quando: e.data, valor: e.valor, ev: true }))
  ].sort((a, b) => (a.quando || '9').localeCompare(b.quando || '9'));
  const feitas = [
    ...lista().filter((x) => x.emitida && monthKey(x.emitida) === mk && naLoja(ui.loja, x)).map((x) => ({ k: 'n', id: x.id, t: x.t, loja: x.loja, quando: x.emitida, valor: x.valor }))
  ].sort((a, b) => b.quando.localeCompare(a.quando));

  const linha = (x) => {
    const late = !x.ev && x.quando && x.quando < t;
    const tag = x.ev ? 'Evento em ' + br(x.quando) : x.quando ? (late ? 'Atrasada · ' : 'Prazo ') + br(x.quando) : 'Sem prazo';
    const meta = [x.loja, Number(x.valor) ? brl(x.valor) : '', x.obs || ''].filter(Boolean).join(' · ');
    return `<div class="tl tl-link" data-a="${x.ev ? 'abrirEv' : 'open'}" data-id="${x.id}" data-k="${x.k}">
      <span class="dot" style="background:${late || x.ev ? 'var(--red)' : 'var(--amber)'};margin:0 4px"></span>
      <span class="tl-t">${esc(x.t)}${meta ? `<span class="tl-m">${esc(meta)}</span>` : ''}</span>
      <span class="tl-d ${late || x.ev ? 'late' : 'soon'}">${esc(tag)}</span>
      <button class="pill" data-a="emitir" data-id="${x.id}" data-k="${x.k}">${icon('check', 13)} Emitida</button></div>`;
  };
  const linhaFeita = (x) => `<div class="tl tl-link done" data-a="open" data-id="${x.id}" data-k="n">
      <span class="dot" style="background:var(--green);margin:0 4px"></span>
      <span class="tl-t">${esc(x.t)}<span class="tl-m">${esc([x.loja, Number(x.valor) ? brl(x.valor) : ''].filter(Boolean).join(' · '))}</span></span>
      <span class="tl-d">Emitida ${br(x.quando)}</span></div>`;

  return {
    html: `${header('Emissões de notas', pend.length ? pend.length + (pend.length === 1 ? ' nota pendente' : ' notas pendentes') : 'Tudo emitido')}
      ${lojaTabs(LOJAS, ui.loja, emissoesPendentes, 'loja')}
      <section class="card"><div class="card-h"><span class="t">${icon('receipt', 16)} Para emitir</span><span class="small">${pend.length}</span></div>
        <div class="tlist">${pend.map(linha).join('') || '<div class="empty">Nenhuma nota pendente. 🎉</div>'}</div>
        <div class="tiny mt8">As notas de eventos da Agenda que já aconteceram entram aqui sozinhas até você marcar como emitida.</div></section>
      <section class="card"><div class="card-h"><span class="t">Emitidas neste mês</span><span class="small">${feitas.length}</span></div>
        <div class="tlist">${feitas.map(linhaFeita).join('') || '<div class="empty">Nenhuma ainda.</div>'}</div></section>
      <button class="fab" data-a="new" aria-label="Nova nota">${icon('plus', 24)}<span class="fab-l">Nova nota</span></button>`,
    on: {
      loja: (d) => { ui.loja = d.v; refresh(); },
      new: () => abrir(null),
      open: (d) => abrir(d.id),
      abrirEv: () => { location.hash = '#/agenda'; },
      emitir: (d) => emitir(d.id, d.k),
      menu: (alvo) => {
        const row = alvo.closest('.tl-link[data-id]'); if (!row) return null;
        const { id, k } = row.dataset;
        if (k === 'ev') return [{ label: 'Marcar nota como emitida', icone: 'check', fn: () => emitir(id, 'ev') }, { label: 'Abrir na Agenda', icone: 'cal', fn: () => { location.hash = '#/agenda'; } }];
        const x = lista().find((y) => y.id === id); if (!x) return null;
        return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrir(id) },
          x.emitida ? { label: 'Voltar para pendente', icone: 'back', fn: () => update((s) => { s.emissoes.find((y) => y.id === id).emitida = ''; }) } : { label: 'Marcar como emitida', icone: 'check', fn: () => emitir(id, 'n') },
          '-', { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('emi-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.emissoes = s.emissoes.filter((y) => y.id !== id); }), 'Nota excluída · ' + x.t) }];
      }
    }
  };
}

function emitir(id, k) {
  if (k === 'ev') {
    const e = (get().eventos || []).find((x) => x.id === id); if (!e) return;
    comDesfazer('emi:' + id, `[data-a="emitir"][data-id="${id}"]`, 'concluir', () => update((s) => { s.eventos.find((x) => x.id === id).notaEmitida = true; }), 'Nota emitida · ' + (e.nome || e.ticket || 'evento'));
    return;
  }
  const x = lista().find((y) => y.id === id); if (!x) return;
  comDesfazer('emi:' + id, `[data-a="emitir"][data-id="${id}"]`, 'concluir', () => update((s) => { s.emissoes.find((y) => y.id === id).emitida = today(); }), 'Nota emitida · ' + x.t);
}

function abrir(id) {
  const ex = id ? lista().find((x) => x.id === id) : null;
  const d = ex ? { ...ex } : { t: '', loja: ui.loja !== 'Todos' ? ui.loja : LOJAS[0], valor: '', prazo: '', obs: '' };
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Nota' : 'Nova nota para emitir'}</div>
      <div class="field"><input id="em-t" data-in="t" value="${esc(d.t)}" placeholder="De quê é a nota? · ex.: Bolo da festa da Ana, cliente João" maxlength="120"></div>
      <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja, 'lj')}</div>
      <div class="grid2"><div class="field"><label for="em-v">Valor (opcional)</label><input id="em-v" data-in="valor" inputmode="decimal" value="${esc(String(d.valor || '').replace('.', ','))}" placeholder="Ex.: 250,00"></div>
        <div class="field"><label for="em-p">Prazo (opcional)</label><input id="em-p" type="date" data-in="prazo" value="${esc(d.prazo || '')}"></div></div>
      <div class="field"><label for="em-o">Observações</label><input id="em-o" data-in="obs" value="${esc(d.obs || '')}" placeholder="CNPJ, e-mail do cliente, pedido…" maxlength="160"></div>
      ${ex && ex.emitida ? `<div class="tiny">Emitida em ${br(ex.emitida)}</div>` : ''}
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}${ex && !ex.emitida ? '<button class="btn" data-a="emit">Marcar como emitida</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      t: (v) => { d.t = v; }, valor: (v) => { d.valor = v; }, prazo: (v) => { d.prazo = v; }, obs: (v) => { d.obs = v; },
      lj: (x) => { d.loja = x.v; renderSheet(); },
      del: () => { closeSheet(); comDesfazer('emi-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.emissoes = s.emissoes.filter((y) => y.id !== id); }), 'Nota excluída · ' + ex.t); },
      emit: () => { salvar(); closeSheet(); emitir(id, 'n'); },
      save: () => { if (salvar()) { closeSheet(); toast(ex ? 'Salvo' : 'Nota adicionada · ' + d.loja); } }
    }
  }));
  setTimeout(() => { if (!ex) document.getElementById('em-t')?.focus(); }, 60);
  function salvar() {
    if (!d.t.trim()) { toast('Escreva de quê é a nota'); return false; }
    const valor = Number(String(d.valor || '').replace(/\./g, '').replace(',', '.')) || '';
    update((s) => {
      s.emissoes = s.emissoes || [];
      const campos = { t: d.t.trim(), loja: d.loja, valor, prazo: d.prazo || '', obs: (d.obs || '').trim() };
      if (ex) Object.assign(s.emissoes.find((y) => y.id === id), campos);
      else s.emissoes.push({ id: uid(), ...campos, emitida: '', criado: today() });
    });
    return true;
  }
}
