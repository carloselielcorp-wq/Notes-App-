import { get, update, LOJAS } from '../store.js';
import { header, icon, tabs, lojaTabs, comDesfazer, chips, dot, refresh, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { addLog } from '../logic.js';
import { today, br, esc, uid, addDays, diffDays } from '../util.js';
import { LOJA_TABS } from './pessoas.js';
import { extCard, extOn } from './extintores.js';
import { extStatus } from '../logic.js';

const ui = { tab: 'Todos' };
export function docStatus(d) {
  if (!d.validade) return ['#6B717C', 'Sem validade'];
  const n = diffDays(d.validade, today());
  return n < 0 ? ['#FF3B6B', 'Vencido há ' + -n + ' dia' + (n < -1 ? 's' : '')] : n <= 30 ? ['#F2C94C', 'Vence em ' + n + ' dia' + (n === 1 ? '' : 's')] : ['#2DB36A', 'Válido até ' + br(d.validade)];
}

export function render() {
  const s = get();
  const inTab = (d) => ui.tab === 'Todos' || d.loja === ui.tab || d.loja === 'Ambas';
  const list = s.docs.filter(inTab).sort((a, b) => (a.validade || '9').localeCompare(b.validade || '9'));
  const attention = (l) => s.docs.filter((d) => (l === 'Todos' || d.loja === l || d.loja === 'Ambas') && d.validade && diffDays(d.validade, today()) <= 30).length
    + (s.extintores || []).filter((e) => (l === 'Todos' || e.loja === l) && ['late', 'soon'].includes(extStatus(e).k)).length;
  // Pendências: tudo o que já venceu (documentos e extintores) fica em destaque no topo até ser renovado.
  const t = today();
  const vencDocs = list.filter((d) => d.validade && d.validade < t);
  const vencExt = (s.extintores || []).filter((e) => (ui.tab === 'Todos' || e.loja === ui.tab) && extStatus(e).k === 'late');
  const nPend = vencDocs.length + vencExt.length;
  const emDia = list.filter((d) => !vencDocs.includes(d)); // vencidos ficam só nas Pendências (sem repetir)
  const ha = (n) => 'Vencido há ' + n + ' dia' + (n > 1 ? 's' : '');
  const pendRows = vencDocs.map((d) => `<div class="tl tl-link" data-a="open" data-id="${d.id}"><span class="dot" style="background:var(--red);margin:0 4px"></span>
      <button class="tl-t" data-a="open" data-id="${d.id}">${esc(d.name)}<span class="tl-m">${esc(d.loja)}</span></button>
      <span class="tl-d late">${ha(-diffDays(d.validade, t))}</span>
      <button class="pill" data-a="renovar" data-id="${d.id}">Renovar</button></div>`)
    .concat(vencExt.map((e) => { const st = extStatus(e); return `<div class="tl tl-link" data-a="extAbrir" data-id="${e.id}"><span class="dot" style="background:var(--red);margin:0 4px"></span>
      <button class="tl-t" data-a="extAbrir" data-id="${e.id}">Extintor · ${esc(e.local)}<span class="tl-m">${esc(e.loja)} · ${esc(st.what)}</span></button>
      <span class="tl-d late">${ha(-st.n)}</span>
      <button class="pill" data-a="extAbrir" data-id="${e.id}">Renovar</button></div>`; })).join('');

  const docRow = (d) => {
    const n = d.validade ? diffDays(d.validade, t) : null;
    const [, txt] = docStatus(d);
    const cls = n === null ? '' : n < 0 ? 'late' : n <= 30 ? 'soon' : '';
    const cor = n === null ? 'var(--dim)' : n < 0 ? 'var(--red)' : n <= 30 ? 'var(--amber)' : 'var(--green)';
    return `<div class="tl tl-link" data-a="open" data-id="${d.id}"><span class="dot" style="background:${cor};margin:0 4px"></span>
      <button class="tl-t" data-a="open" data-id="${d.id}">${esc(d.name)}<span class="tl-m">${esc(d.loja)}</span></button>
      <span class="tl-d ${cls}">${esc(txt)}</span></div>`;
  };

  return {
    html: `${header('Documentos', nPend ? nPend + (nPend === 1 ? ' pendência vencida' : ' pendências vencidas') : 'Alvarás, licenças, extintores e validades')}
      ${lojaTabs(LOJAS, ui.tab, attention, 'tab')}
      ${nPend ? `<section class="card pend-card"><div class="card-h"><span class="t">${icon('flag', 16)} Pendências</span><span class="cnt cnt-red">${nPend} vencido${nPend > 1 ? 's' : ''}</span></div>
        <div class="tlist">${pendRows}</div>
        <div class="tiny mt8">Fica aqui até ser renovado. Clique em Renovar e informe a nova validade.</div></section>` : ''}
      <section class="card"><div class="card-h"><span class="t">Documentos</span><span class="small">${emDia.length}</span></div>
        <div class="tlist">${emDia.map(docRow).join('') || `<div class="empty">${list.length ? 'Os documentos desta lista estão nas Pendências.' : 'Nenhum documento cadastrado.'}</div>`}</div>
        <button class="add" data-a="new">${icon('plus', 18)} Novo documento</button>
      </section>
      ${extCard(ui.tab)}
      <div class="tiny" style="padding:0 4px">Documentos e extintores que vencem em até 15 dias aparecem nos Avisos do dia.</div>`,
    on: {
      ...extOn,
      tab: (d) => { ui.tab = d.v; refresh(); },
      new: () => openDoc(null),
      open: (d) => openDoc(d.id),
      renovar: (d) => openDoc(d.id, true),
      menu: (alvo) => {
        const row = alvo.closest('.tl-link'); if (!row) return null;
        const id = row.dataset.id;
        if (row.dataset.a === 'open') { const doc = get().docs.find((x) => x.id === id); if (!doc) return null;
          return [{ label: 'Abrir', icone: 'pencil', fn: () => openDoc(id) }, { label: 'Renovar', icone: 'clock', fn: () => openDoc(id, true) }, '-',
            { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('doc-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s2) => { s2.docs = s2.docs.filter((x) => x.id !== id); }), 'Documento excluído · ' + doc.name) }]; }
        if (row.dataset.a === 'extAbrir') { const e = (get().extintores || []).find((x) => x.id === id); if (!e) return null;
          const ate = (Number(today().slice(0, 4)) + 1) + today().slice(4).replace('-02-29', '-02-28');
          return [{ label: 'Abrir', icone: 'pencil', fn: () => extOn.extAbrir({ id }) }, { label: 'Recarga feita hoje', icone: 'check', fn: () => { update((s2) => { const x = s2.extintores.find((y) => y.id === id); x.recarga = ate; (x.hist = x.hist || []).push({ at: today(), what: 'Recarga feita · válida até ' + br(ate) }); }); toast('Recarga registrada até ' + br(ate) + '/' + ate.slice(2, 4)); } }, '-',
            { label: 'Excluir extintor', icone: 'trash', perigo: true, fn: () => comDesfazer('ext-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s2) => { s2.extintores = s2.extintores.filter((x) => x.id !== id); }), 'Extintor excluído · ' + e.local) }]; }
        return null;
      }
    }
  };
}

function openDoc(id, renovar = false) {
  const ex = id ? get().docs.find((d) => d.id === id) : null;
  const d = ex ? { ...ex } : { name: '', loja: ui.tab === 'Todos' ? 'Ambas' : ui.tab, validade: addDays(today(), 365), obs: '' };
  // vencido: a nova validade sugerida conta a partir de hoje
  const base = d.validade && d.validade >= today() ? d.validade : today();
  const r = { on: !!(ex && renovar), nova: addDays(base, 365) };
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Documento' : 'Novo documento'}</div>
      <div class="field"><input data-in="name" value="${esc(d.name)}" placeholder="Ex.: Alvará de funcionamento" maxlength="80"></div>
      <div class="field"><span class="lbl">Loja</span>${chips(['Ambas', ...LOJAS].map((l) => ({ v: l, label: l, on: d.loja === l })), 'loja')}</div>
      <div class="field"><label for="d-v">Validade</label><input id="d-v" type="date" data-in="validade" value="${d.validade}"></div>
      <div class="field"><label for="d-o">Observações</label><textarea id="d-o" data-in="obs" placeholder="Onde está, quem renova, custo…">${esc(d.obs)}</textarea></div>
      ${ex && r.on ? `<div class="card" style="background:var(--card2);box-shadow:none"><div class="field"><label for="d-n">Nova validade</label><input id="d-n" type="date" data-in="nova" value="${r.nova}"></div><button class="btn primary block" data-a="renewSave">Confirmar renovação</button></div>` : ''}
      ${ex && (ex.hist || []).length ? `<div class="lbl">Histórico</div>${ex.hist.map((h) => `<div class="tiny">${br(h.at)} · ${esc(h.what)}</div>`).join('')}` : ''}
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}${ex && !r.on ? '<button class="btn" data-a="renew">Renovar</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      name: (v) => { d.name = v; }, validade: (v) => { d.validade = v; }, obs: (v) => { d.obs = v; }, nova: (v) => { r.nova = v; },
      loja: (x) => { d.loja = x.v; renderSheet(); },
      renew: () => { r.on = true; renderSheet(); },
      renewSave: () => {
        update((s2) => {
          const x = s2.docs.find((y) => y.id === id);
          const before = !x.validade || today() <= x.validade;
          (x.hist = x.hist || []).push({ at: today(), what: 'Renovado ' + (before ? 'antes de vencer' : 'depois de vencido') + ' · nova validade ' + br(r.nova) });
          if (before) s2.docsRenewed = (s2.docsRenewed || 0) + 1;
          addLog(s2, { id: 'doc:' + x.id + ':' + today(), title: 'Documento renovado · ' + x.name, cat: 'manut', pts: before ? 8 : 5, src: 'todo', due: x.validade, level: 'alta' });
          x.validade = r.nova;
        });
        closeSheet(); toast('Renovação registrada');
      },
      del: () => { if (!confirm('Excluir este documento?')) return; update((s2) => { s2.docs = s2.docs.filter((x) => x.id !== id); }); closeSheet(); },
      save: () => {
        if (!d.name.trim()) { toast('Escreva o nome do documento'); return; }
        update((s2) => {
          if (ex) Object.assign(s2.docs.find((x) => x.id === id), { name: d.name.trim(), loja: d.loja, validade: d.validade, obs: d.obs });
          else s2.docs.push({ id: uid(), name: d.name.trim(), loja: d.loja, validade: d.validade, obs: d.obs, hist: [] });
        });
        closeSheet(); toast('Salvo');
      }
    }
  }));
}
