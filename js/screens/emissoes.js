// Emissões de notas, em duas abas:
// - Notas e OCs: cadastradas aqui (s.emissoes: { id, t, nf, oc, valor, forn, cnpj, loja, prazo, obs, emitida }); loja 'Geral' = sem loja
// - Eventos: as notas dos eventos da Agenda (e.notaEmitida); as que já aconteceram e estão sem nota ficam pendentes
// "Emitida" marca como emitida (com Desfazer). As feitas no mês ficam embaixo.
import { get, update, LOJAS } from '../store.js';
import { header, icon, lojaTabs, chips, comDesfazer, refresh, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { today, br, esc, uid, monthKey } from '../util.js';
import { verAnexo } from '../anexos.js';

const ui = { loja: 'Todos', aba: 'notas' };
const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const lista = () => get().emissoes || [];
const naLoja = (l, x) => l === 'Todos' || x.loja === l || !x.loja || x.loja === 'Geral';
const lojaTxt = (l) => (l && l !== 'Geral' ? l : '');
const eventos = (l = 'Todos') => (get().eventos || []).filter((e) => e.data && naLoja(l, e));
const evPend = (l = 'Todos') => eventos(l).filter((e) => !e.notaEmitida && e.data <= today());
const nPend = (l = 'Todos') => lista().filter((x) => !x.emitida && naLoja(l, x)).length;
const nomeEv = (e) => e.nome || e.ticket || 'Evento sem nome';
// CNPJ com pontuação quando tiver os 14 números
const fmtCnpj = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : String(v || '').trim(); };
const numeros = (x) => [x.nf ? `<span class="em-tp">NF ${esc(x.nf)}</span>` : '', x.oc ? `<span class="em-tp oc">OC ${esc(x.oc)}</span>` : ''].join('');
const metaNota = (x) => [x.forn, x.cnpj ? 'CNPJ ' + x.cnpj : '', Number(x.valor) ? brl(x.valor) : '', lojaTxt(x.loja)].filter(Boolean).join(' · ');

// pendências (para o número no menu)
export function emissoesPendentes(l = 'Todos') { return nPend(l) + evPend(l).length; }

export function render() {
  const t = today(), mk = monthKey(t);
  const abas = `<div class="seg ag-abas" role="group" aria-label="Notas e OCs ou eventos">${[['notas', 'receipt', 'Notas e OCs', nPend(ui.loja)], ['eventos', 'cal', 'Notas de eventos', evPend(ui.loja).length]].map(([k, ic, l, n]) => `<button class="${ui.aba === k ? 'on' : ''}" data-a="aba" data-v="${k}" aria-pressed="${ui.aba === k}">${icon(ic, 14)} ${l}${n ? ` <em class="at-n">${n}</em>` : ''}</button>`).join('')}</div>`;
  const total = emissoesPendentes(ui.loja);
  let corpo;

  if (ui.aba === 'notas') {
    const pend = lista().filter((x) => !x.emitida && naLoja(ui.loja, x)).sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9'));
    const feitas = lista().filter((x) => x.emitida && monthKey(x.emitida) === mk && naLoja(ui.loja, x)).sort((a, b) => b.emitida.localeCompare(a.emitida));
    const linha = (x) => {
      const late = x.prazo && x.prazo < t;
      const meta = metaNota(x);
      return `<div class="tl tl-link" data-a="open" data-id="${x.id}" data-k="n">
        <span class="dot" style="background:${late ? 'var(--red)' : 'var(--amber)'};margin:0 4px"></span>
        <span class="tl-t">${numeros(x)}${esc(x.t || x.forn || 'Sem descrição')}${meta ? `<span class="tl-m">${esc(meta)}</span>` : ''}</span>
        <span class="tl-d ${late ? 'late' : 'soon'}">${x.prazo ? (late ? 'Atrasada · ' : 'Prazo ') + br(x.prazo) : 'Sem prazo'}</span>
        <button class="pill" data-a="emitir" data-id="${x.id}" data-k="n">${icon('check', 13)} Emitida</button></div>`;
    };
    const linhaFeita = (x) => `<div class="tl tl-link done" data-a="open" data-id="${x.id}" data-k="n">
        <span class="dot" style="background:var(--green);margin:0 4px"></span>
        <span class="tl-t">${numeros(x)}${esc(x.t || x.forn || 'Sem descrição')}<span class="tl-m">${esc(metaNota(x))}</span></span>
        <span class="tl-d">Emitida ${br(x.emitida)}</span></div>`;
    corpo = `<section class="card"><div class="card-h"><span class="t">Para emitir</span><span class="small">${pend.length}</span></div>
        <div class="tlist">${pend.map(linha).join('') || '<div class="empty">Nenhuma nota ou OC pendente. 🎉</div>'}</div>
        <div class="tiny mt8">Toque numa linha para ver ou editar o nº da nota, nº da OC, valor e CNPJ do fornecedor.</div></section>
      <section class="card"><div class="card-h"><span class="t">Emitidas neste mês</span><span class="small">${feitas.length}</span></div>
        <div class="tlist">${feitas.map(linhaFeita).join('') || '<div class="empty">Nenhuma ainda.</div>'}</div></section>
      <button class="fab" data-a="new" aria-label="Nova nota ou OC">${icon('plus', 24)}<span class="fab-l">Nova nota / OC</span></button>`;
  } else {
    const pend = evPend(ui.loja).sort((a, b) => a.data.localeCompare(b.data));
    const prox = eventos(ui.loja).filter((e) => !e.notaEmitida && e.data > t).sort((a, b) => a.data.localeCompare(b.data));
    const feitas = eventos(ui.loja).filter((e) => e.notaEmitida && monthKey(e.data) === mk).sort((a, b) => b.data.localeCompare(a.data));
    const linhaEv = (e, tipo) => {
      const meta = [e.ticket && e.nome ? 'Ticket ' + e.ticket : '', Number(e.valor) ? brl(e.valor) : '', Number(e.pessoas) ? e.pessoas + ' pessoas' : '', lojaTxt(e.loja)].filter(Boolean).join(' · ');
      const cor = tipo === 'feita' ? 'var(--green)' : tipo === 'pend' ? 'var(--red)' : 'var(--dim)';
      return `<div class="tl tl-link ${tipo === 'feita' ? 'done' : ''}" data-a="abrirEv" data-id="${e.id}" data-k="ev">
        <span class="dot" style="background:${cor};margin:0 4px"></span>
        <span class="tl-t">${esc(nomeEv(e))}${meta ? `<span class="tl-m">${esc(meta)}</span>` : ''}</span>
        ${e.anexo ? `<button class="pill" data-a="anexo" data-id="${e.id}" title="Ver a nota anexada">${icon('doc', 13)} Nota</button>` : ''}
        <span class="tl-d ${tipo === 'pend' ? 'late' : ''}">${tipo === 'feita' ? 'Emitida · evento ' + br(e.data) : 'Evento ' + br(e.data)}</span>
        ${tipo === 'feita' ? '' : `<button class="pill" data-a="emitir" data-id="${e.id}" data-k="ev">${icon('check', 13)} Emitida</button>`}</div>`;
    };
    corpo = `<section class="card"><div class="card-h"><span class="t">Eventos que já aconteceram, sem nota</span><span class="small">${pend.length}</span></div>
        <div class="tlist">${pend.map((e) => linhaEv(e, 'pend')).join('') || '<div class="empty">Nenhuma nota de evento pendente. 🎉</div>'}</div></section>
      ${prox.length ? `<section class="card"><div class="card-h"><span class="t">Próximos eventos</span><span class="small">${prox.length}</span></div>
        <div class="tlist">${prox.map((e) => linhaEv(e, 'prox')).join('')}</div></section>` : ''}
      <section class="card"><div class="card-h"><span class="t">Com nota emitida neste mês</span><span class="small">${feitas.length}</span></div>
        <div class="tlist">${feitas.map((e) => linhaEv(e, 'feita')).join('') || '<div class="empty">Nenhuma ainda.</div>'}</div>
        <div class="tiny mt8">Os eventos vêm da Agenda (aba Eventos). Toque num evento para abrir a Agenda e anexar a nota.</div></section>`;
  }

  return {
    html: `${header('Emissões de notas', (total ? total + (total === 1 ? ' pendente · ' : ' pendentes · ') : '') + 'notas, OCs e eventos')}
      ${lojaTabs(LOJAS, ui.loja, emissoesPendentes, 'loja')}
      ${abas}${corpo}`,
    on: {
      loja: (d) => { ui.loja = d.v; refresh(); },
      aba: (d) => { ui.aba = d.v; refresh(); },
      new: () => abrir(null),
      open: (d) => abrir(d.id),
      abrirEv: () => { location.hash = '#/agenda'; },
      anexo: (d) => { const e = (get().eventos || []).find((x) => x.id === d.id); if (e && e.anexo) verAnexo(e.anexo); },
      emitir: (d) => emitir(d.id, d.k),
      menu: (alvo) => {
        const row = alvo.closest('.tl-link[data-id]'); if (!row) return null;
        const { id, k } = row.dataset;
        if (k === 'ev') {
          const e = (get().eventos || []).find((x) => x.id === id); if (!e) return null;
          return [e.notaEmitida ? { label: 'Marcar nota como pendente', icone: 'back', fn: () => update((s) => { s.eventos.find((x) => x.id === id).notaEmitida = false; }) } : { label: 'Marcar nota como emitida', icone: 'check', fn: () => emitir(id, 'ev') },
            ...(e.anexo ? [{ label: 'Ver a nota anexada', icone: 'doc', fn: () => verAnexo(e.anexo) }] : []),
            { label: 'Abrir na Agenda', icone: 'cal', fn: () => { location.hash = '#/agenda'; } }];
        }
        const x = lista().find((y) => y.id === id); if (!x) return null;
        return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrir(id) },
          x.emitida ? { label: 'Voltar para pendente', icone: 'back', fn: () => update((s) => { s.emissoes.find((y) => y.id === id).emitida = ''; }) } : { label: 'Marcar como emitida', icone: 'check', fn: () => emitir(id, 'n') },
          '-', { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('emi-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.emissoes = s.emissoes.filter((y) => y.id !== id); }), 'Excluída · ' + (x.t || x.forn || '')) }];
      }
    }
  };
}

function emitir(id, k) {
  if (k === 'ev') {
    const e = (get().eventos || []).find((x) => x.id === id); if (!e) return;
    comDesfazer('emi:' + id, `[data-a="emitir"][data-id="${id}"]`, 'concluir', () => update((s) => { s.eventos.find((x) => x.id === id).notaEmitida = true; }), 'Nota emitida · ' + nomeEv(e));
    return;
  }
  const x = lista().find((y) => y.id === id); if (!x) return;
  comDesfazer('emi:' + id, `[data-a="emitir"][data-id="${id}"]`, 'concluir', () => update((s) => { s.emissoes.find((y) => y.id === id).emitida = today(); }), 'Nota emitida · ' + (x.t || x.forn || ''));
}

function abrir(id) {
  const ex = id ? lista().find((x) => x.id === id) : null;
  const d = ex ? { nf: '', oc: '', forn: '', cnpj: '', loja: 'Geral', ...ex } : { t: '', nf: '', oc: '', valor: '', forn: '', cnpj: '', loja: ui.loja !== 'Todos' ? ui.loja : 'Geral', prazo: '', obs: '' };
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Nota / OC' : 'Nova nota / OC'}</div>
      <div class="field"><label for="em-t">Descrição</label><input id="em-t" data-in="t" value="${esc(d.t || '')}" placeholder="Do que é? · ex.: Embalagens, manutenção do freezer" maxlength="120"></div>
      <div class="grid2"><div class="field"><label for="em-nf">Nº da nota</label><input id="em-nf" data-in="nf" value="${esc(d.nf)}" placeholder="Ex.: 12345" maxlength="30"></div>
        <div class="field"><label for="em-oc">Nº da OC</label><input id="em-oc" data-in="oc" value="${esc(d.oc)}" placeholder="Ex.: 4500123" maxlength="30"></div></div>
      <div class="grid2"><div class="field"><label for="em-v">Valor</label><input id="em-v" data-in="valor" inputmode="decimal" value="${esc(String(d.valor || '').replace('.', ','))}" placeholder="Ex.: 1.250,00"></div>
        <div class="field"><label for="em-c">CNPJ do fornecedor</label><input id="em-c" data-in="cnpj" inputmode="numeric" value="${esc(d.cnpj)}" placeholder="00.000.000/0000-00" maxlength="20"></div></div>
      <div class="field"><label for="em-f">Fornecedor (opcional)</label><input id="em-f" data-in="forn" value="${esc(d.forn)}" placeholder="Nome do fornecedor" maxlength="80"></div>
      <div class="field"><span class="lbl">Loja (opcional)</span>${chips(['Geral', ...LOJAS].map((v) => ({ v, label: v === 'Geral' ? 'Geral / sem loja' : v, on: d.loja === v })), 'lj')}</div>
      <div class="grid2"><div class="field"><label for="em-p">Prazo (opcional)</label><input id="em-p" type="date" data-in="prazo" value="${esc(d.prazo || '')}"></div>
        <div class="field"><label for="em-o">Observações</label><input id="em-o" data-in="obs" value="${esc(d.obs || '')}" placeholder="E-mail, pedido…" maxlength="160"></div></div>
      ${ex && ex.emitida ? `<div class="tiny">Emitida em ${br(ex.emitida)}</div>` : ''}
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}${ex && !ex.emitida ? '<button class="btn" data-a="emit">Marcar como emitida</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      t: (v) => { d.t = v; }, nf: (v) => { d.nf = v; }, oc: (v) => { d.oc = v; }, valor: (v) => { d.valor = v; }, cnpj: (v) => { d.cnpj = v; }, forn: (v) => { d.forn = v; },
      prazo: (v) => { d.prazo = v; }, obs: (v) => { d.obs = v; },
      lj: (x) => { d.loja = x.v; renderSheet(); },
      del: () => { closeSheet(); comDesfazer('emi-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.emissoes = s.emissoes.filter((y) => y.id !== id); }), 'Excluída · ' + (ex.t || ex.forn || '')); },
      emit: () => { if (!salvar()) return; closeSheet(); emitir(id, 'n'); },
      save: () => { if (salvar()) { closeSheet(); toast(ex ? 'Salvo' : 'Adicionada' + (lojaTxt(d.loja) ? ' · ' + d.loja : '')); } }
    }
  }));
  setTimeout(() => { if (!ex) document.getElementById('em-t')?.focus(); }, 60);
  function salvar() {
    if (![d.t, d.nf, d.oc, d.forn].some((v) => String(v || '').trim())) { toast('Preencha a descrição, o nº da nota ou o nº da OC'); return false; }
    const valor = Number(String(d.valor || '').replace(/\./g, '').replace(',', '.')) || '';
    update((s) => {
      s.emissoes = s.emissoes || [];
      const campos = { t: (d.t || '').trim(), nf: d.nf.trim(), oc: d.oc.trim(), valor, forn: d.forn.trim(), cnpj: fmtCnpj(d.cnpj), loja: d.loja, prazo: d.prazo || '', obs: (d.obs || '').trim() };
      if (ex) Object.assign(s.emissoes.find((y) => y.id === id), campos);
      else s.emissoes.push({ id: uid(), ...campos, emitida: '', criado: today() });
    });
    return true;
  }
}
