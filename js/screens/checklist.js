// Checklist operacional do supervisor: visita na loja, item por item (OK / Não conforme / N/A),
// com observação e fotos em cada item, fotos gerais e nota de conformidade.
// Ao concluir, os itens não conformes podem virar tarefas no To Do.
import { get, update, updateQuiet, LOJAS } from '../store.js';
import { header, icon, chips, lojaTabs, lojaEscolha, bar, pctColor, refresh, openSheet, closeSheet, renderSheet, toast, sw } from '../ui.js';
import { today, br, esc, uid, nowTime, addDays } from '../util.js';
import { salvarAnexo, removerArquivo, verAnexo, urlAnexo } from '../anexos.js';

const PADRAO = [
  ['Fachada e salão', 'Fachada, letreiro e vitrine externa limpos'],
  ['Fachada e salão', 'Loja aberta no horário, com luzes e música ligadas'],
  ['Fachada e salão', 'Salão, mesas e cadeiras limpos e organizados'],
  ['Fachada e salão', 'Banheiro limpo e abastecido'],
  ['Vitrine e produto', 'Temperatura da vitrine de gelato conferida e registrada'],
  ['Vitrine e produto', 'Cubas cheias, bem apresentadas e sem cristais'],
  ['Vitrine e produto', 'Sabores identificados com as plaquinhas corretas'],
  ['Vitrine e produto', 'Validades e etiquetas dos produtos em dia'],
  ['Vitrine e produto', 'Produtos de revenda expostos e com preço'],
  ['Vitrine e produto', 'Material da promoção do mês exposto (PDV)'],
  ['Cozinha e estoque', 'Cozinha e estoque limpos e organizados'],
  ['Cozinha e estoque', 'Freezers e câmaras na temperatura correta'],
  ['Cozinha e estoque', 'Insumos e embalagens suficientes'],
  ['Cozinha e estoque', 'Lixo retirado e lixeiras com tampa'],
  ['Equipe e atendimento', 'Equipe uniformizada (avental, touca e crachá)'],
  ['Equipe e atendimento', 'Escala cumprida e todos no horário'],
  ['Equipe e atendimento', 'Atendimento no padrão (abordagem, degustação e sugestão)'],
  ['Segurança e caixa', 'Equipamentos funcionando (máquinas, balança e maquininha)'],
  ['Segurança e caixa', 'Extintores acessíveis e sinalizados'],
  ['Segurança e caixa', 'Alvarás e documentos à vista'],
  ['Segurança e caixa', 'Fundo de caixa conferido']
];
const itensPadrao = () => PADRAO.map(([sec, t], i) => ({ id: 'p' + i, sec, t }));
// Seus checklists (modelos): cada um com nome e itens. Sem nenhum criado, vale o padrão "Visita de supervisão".
export const modelos = () => {
  const s = get();
  if (s.checkModelos && s.checkModelos.length) return s.checkModelos;
  return [{ id: 'padrao', nome: 'Visita de supervisão', itens: s.checkModelo || itensPadrao() }];
};

const ui = { loja: 'Todos', obs: new Set(), enviando: new Set(), criarTarefas: true };
const RESP = [['ok', 'OK'], ['nc', 'Não conforme'], ['na', 'N/A']];

export function resumo(c) {
  const conta = (r) => c.itens.filter((i) => i.r === r).length;
  const ok = conta('ok'), nc = conta('nc'), na = conta('na');
  const fotos = c.itens.reduce((a, i) => a + (i.fotos || []).length, (c.fotos || []).length);
  return { ok, nc, na, resp: ok + nc + na, tot: c.itens.length, fotos, pct: ok + nc ? Math.round((ok * 100) / (ok + nc)) : 0 };
}
export const checklistsAbertos = () => (get().checklists || []).filter((c) => c.status !== 'concluido').length;

// ---------- Fotos ----------
// A foto é reduzida (lado maior até 1600 px) antes de salvar: fica leve e continua legível.
async function comprimir(file) {
  if (!/^image\/(jpe?g|png|webp|heic|heif)/i.test(file.type || '')) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], (file.name || 'foto').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch (e) { return file; }
}
async function miniaturas() {
  for (const img of document.querySelectorAll('img[data-thumb]')) {
    if (img.getAttribute('src')) continue;
    try { img.src = await urlAnexo({ nome: img.dataset.thumb }); } catch (e) { /* fica sem miniatura */ }
  }
}
const thumb = (a, onde, idx) => `<span class="ck-foto"><button type="button" class="ck-th" data-a="verFoto" data-onde="${onde}" data-i="${idx}" title="Ver foto">${a.dataUrl ? `<img src="${a.dataUrl}" alt="">` : `<img data-thumb="${esc(a.nome)}" alt="">`}</button><button type="button" class="ck-fx" data-a="tirarFoto" data-onde="${onde}" data-i="${idx}" title="Remover foto" aria-label="Remover foto">${icon('x', 12)}</button></span>`;
const botaoFoto = (onde, rotulo) => ui.enviando.has(onde)
  ? '<span class="small ck-env">Enviando…</span>'
  : `<label class="${rotulo ? 'btn' : 'ibtn ck-cam'}" title="Tirar ou anexar foto">${icon('camera', rotulo ? 15 : 17)}${rotulo ? ' ' + rotulo : ''}<input type="file" accept="image/*" multiple hidden data-ch="foto" data-onde="${onde}"></label>`;

const doId = (id) => (get().checklists || []).find((c) => c.id === id);
// onde = "g" (fotos gerais) ou o id do item
const listaFotos = (c, onde) => (onde === 'g' ? (c.fotos = c.fotos || []) : ((c.itens.find((i) => i.id === onde) || {}).fotos || []));

async function anexarFotos(cid, onde, files) {
  const c0 = doId(cid);
  if (!c0 || !files || !files.length) return;
  ui.enviando.add(onde); refresh();
  let n = 0;
  for (const f of files) {
    try {
      const a = await salvarAnexo(await comprimir(f), 'checklist-' + c0.loja + '-' + c0.data);
      update((s) => { const c = s.checklists.find((x) => x.id === cid); if (!c) return; if (onde === 'g') (c.fotos = c.fotos || []).push(a); else { const it = c.itens.find((i) => i.id === onde); if (it) (it.fotos = it.fotos || []).push(a); } });
      n++;
    } catch (e) { toast(e.message || 'Não consegui salvar a foto'); }
  }
  ui.enviando.delete(onde); refresh();
  if (n) toast(n === 1 ? 'Foto anexada' : n + ' fotos anexadas');
}

// ---------- Telas ----------
export function render(params = []) {
  if (params[0]) { const c = doId(params[0]); if (c) return tela(c); }
  return lista();
}

function lista() {
  const todos = (get().checklists || []).slice().sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
  const daLoja = todos.filter((c) => ui.loja === 'Todos' || c.loja === ui.loja);
  const abertos = daLoja.filter((c) => c.status !== 'concluido');
  const feitos = daLoja.filter((c) => c.status === 'concluido');
  const linha = (c) => {
    const r = resumo(c);
    const cor = c.status === 'concluido' ? pctColor(r.pct) : 'var(--amber)';
    return `<div class="tl tl-link" data-a="abrir" data-id="${c.id}"><span class="dot" style="background:${cor};margin:0 4px"></span>
      <button class="tl-t" data-a="abrir" data-id="${c.id}">${esc(c.nome || 'Visita de supervisão')} · ${esc(c.loja)} · ${br(c.data)}<span class="tl-m">${c.status === 'concluido' ? (r.nc ? r.nc + ' não conforme' + (r.nc > 1 ? 's' : '') : 'tudo conforme') : r.resp + ' de ' + r.tot + ' respondidos'}${r.fotos ? ' · ' + r.fotos + ' foto' + (r.fotos > 1 ? 's' : '') : ''}</span></button>
      ${c.status === 'concluido' ? `<span class="tl-d" style="color:${pctColor(r.pct)};font-weight:700">${r.pct}%</span>` : '<button class="pill" data-a="abrir" data-id="' + c.id + '">Continuar</button>'}</div>`;
  };
  // média de conformidade dos últimos checklists concluídos de cada loja
  const media = (l) => { const xs = todos.filter((c) => c.loja === l && c.status === 'concluido').slice(0, 5); return xs.length ? Math.round(xs.reduce((a, c) => a + resumo(c).pct, 0) / xs.length) : null; };
  const medias = (ui.loja === 'Todos' ? LOJAS : [ui.loja]).map((l) => { const m = media(l); return `<span class="cp-ind"><span>${esc(l)}</span>${m === null ? '<span class="tiny">sem checklist</span>' : `<span class="cp-ind-b">${bar(m, pctColor(m), 4)}</span><b style="color:${pctColor(m)}">${m}%</b>`}</span>`; }).join('');
  return {
    html: `${header('Checklist', 'Checklist operacional das visitas de supervisão')}
      ${lojaTabs(LOJAS, ui.loja, (l) => (get().checklists || []).filter((c) => c.status !== 'concluido' && (l === 'Todos' || c.loja === l)).length, 'loja')}
      <div class="cp-inds" title="Média dos 5 últimos checklists concluídos (OK ÷ itens avaliados)"><span class="tiny">Conformidade</span>${medias}</div>
      <section class="card"><div class="card-h"><span class="t">${icon('checklist', 16)} Em andamento</span><span class="grow"></span><button class="btn primary" data-a="novo">${icon('plus', 15)} Novo checklist</button></div>
        <div class="tlist">${abertos.map(linha).join('') || '<div class="empty">Nenhum checklist em andamento. Clique em Novo checklist ao chegar na loja.</div>'}</div></section>
      <section class="card"><div class="card-h"><span class="t">Concluídos ${feitos.length ? `<span class="small">· ${feitos.length}</span>` : ''}</span><span class="grow"></span><button class="btn" data-a="modelo">${icon('pencil', 14)} Meus checklists</button></div>
        <div class="tlist">${feitos.map(linha).join('') || '<div class="empty">Os checklists concluídos ficam aqui, com a nota de cada visita.</div>'}</div></section>`,
    on: {
      loja: (d) => { ui.loja = d.v; refresh(); },
      novo: () => novo(),
      abrir: (d) => { location.hash = '#/checklist/' + d.id; },
      modelo: () => meusChecklists()
    }
  };
}

function novo() {
  const ms = modelos();
  const d = { loja: ui.loja !== 'Todos' ? ui.loja : '', data: today(), mid: (ms.find((m) => m.id === ui.ultimoModelo) || ms[0]).id };
  openSheet(() => {
    const mod = modelos().find((m) => m.id === d.mid) || modelos()[0];
    return {
    html: `<div class="sheet-t">Novo checklist</div>
      <div class="field"><span class="lbl">Qual checklist</span>${chips(modelos().map((m) => ({ v: m.id, label: m.nome, on: m.id === mod.id })), 'nMod')}
        <button class="lnk tiny" data-a="nCriar">+ Criar um checklist meu</button></div>
      <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja, 'nLoja')}</div>
      <div class="field"><label for="ck-d">Data</label><input id="ck-d" type="date" data-in="nData" value="${d.data}"></div>
      <div class="tiny">${mod.itens.length} ite${mod.itens.length === 1 ? 'm' : 'ns'} em ${new Set(mod.itens.map((i) => i.sec)).size === 1 ? '1 seção' : new Set(mod.itens.map((i) => i.sec)).size + ' seções'}.</div>
      <div class="actions"><button class="btn" data-a="cancel">Cancelar</button><button class="btn primary" data-a="comecar">Começar</button></div>`,
    on: {
      nMod: (x) => { d.mid = x.v; renderSheet(); },
      nCriar: () => editarModelo(null, () => novo()),
      nLoja: (x) => { d.loja = x.v; renderSheet(); },
      nData: (v) => { d.data = v; },
      cancel: () => closeSheet(),
      comecar: () => {
        if (!d.loja) { toast('Escolha a loja'); return; }
        const id = uid();
        const mod = modelos().find((m) => m.id === d.mid) || modelos()[0];
        ui.ultimoModelo = mod.id;
        update((s) => { (s.checklists = s.checklists || []).push({ id, nome: mod.nome, modeloId: mod.id, loja: d.loja, data: d.data || today(), hora: nowTime(), itens: mod.itens.map((m) => ({ id: uid(), sec: m.sec, t: m.t, r: '', obs: '', fotos: [] })), fotos: [], obs: '', status: 'aberto', criado: today() }); });
        closeSheet();
        location.hash = '#/checklist/' + id;
      }
    }
    };
  });
}

function tela(c) {
  const r = resumo(c);
  const secoes = [...new Set(c.itens.map((i) => i.sec))];
  const item = (it) => {
    const abreObs = it.r === 'nc' || it.obs || ui.obs.has(it.id);
    return `<div class="ck-it ${it.r ? 'r-' + it.r : ''}" data-id="${it.id}">
      <div class="ck-l"><span class="ck-t">${esc(it.t)}</span>
        <div class="seg ck-seg" role="group" aria-label="Resposta">${RESP.map(([k, l]) => `<button class="${it.r === k ? 'on' : ''}" data-a="resp" data-id="${it.id}" data-v="${k}" aria-pressed="${it.r === k}">${l}</button>`).join('')}</div>
        ${botaoFoto(it.id)}
        <button class="ibtn" data-a="obsAbrir" data-id="${it.id}" title="Observação" aria-label="Observação">${icon('text', 16)}</button></div>
      ${abreObs ? `<input class="ck-obs" data-in="obs" data-id="${it.id}" value="${esc(it.obs || '')}" placeholder="${it.r === 'nc' ? 'O que está fora do padrão e o que foi combinado' : 'Observação'}" maxlength="300">` : ''}
      ${(it.fotos || []).length ? `<div class="ck-fotos">${it.fotos.map((a, i) => thumb(a, it.id, i)).join('')}</div>` : ''}
    </div>`;
  };
  setTimeout(miniaturas, 0);
  const feito = c.status === 'concluido';
  return {
    html: `${header((c.nome || 'Checklist') + ' · ' + c.loja, br(c.data) + (c.hora ? ' às ' + c.hora : '') + (feito ? ' · concluído' : ' · em andamento'), { back: '#/checklist' })}
      <section class="card ck-topo">
        <div class="between"><div><b>${r.resp} de ${r.tot}</b> <span class="small">respondidos</span> · <span style="color:var(--green)">${r.ok} OK</span> · <span style="color:var(--red)">${r.nc} não conforme${r.nc === 1 ? '' : 's'}</span>${r.na ? ` · <span class="small">${r.na} N/A</span>` : ''}</div>
          <b style="font-size:22px;color:${r.ok + r.nc ? pctColor(r.pct) : 'var(--dim)'}" title="Conformidade: OK ÷ (OK + não conformes)">${r.ok + r.nc ? r.pct + '%' : '—'}</b></div>
        <div class="mt8">${bar(r.tot ? (r.resp * 100) / r.tot : 0, 'var(--accent)', 6)}</div>
        ${feito ? '' : `<div class="tiny mt8">Marque cada item. Em “Não conforme”, escreva o que viu e tire uma foto (${icon('camera', 12)}). <button class="lnk" data-a="tudoOk">Marcar os sem resposta como OK</button></div>`}
      </section>
      ${secoes.map((sec) => `<section class="card"><div class="card-h"><span class="t">${esc(sec)}</span><span class="small">${c.itens.filter((i) => i.sec === sec && i.r).length}/${c.itens.filter((i) => i.sec === sec).length}</span></div>
        <div class="ck-lista">${c.itens.filter((i) => i.sec === sec).map(item).join('')}</div></section>`).join('')}
      <section class="card"><div class="card-h"><span class="t">Observações gerais e fotos</span></div>
        <textarea data-in="obsGeral" placeholder="Resumo da visita, combinados com a equipe…" maxlength="2000">${esc(c.obs || '')}</textarea>
        <div class="ck-fotos mt8">${(c.fotos || []).map((a, i) => thumb(a, 'g', i)).join('')}${botaoFoto('g', 'Adicionar fotos')}</div>
      </section>
      <div class="actions ck-acoes"><button class="btn danger" data-a="excluir" style="margin-right:auto">Excluir</button>
        ${feito ? '<button class="btn" data-a="reabrir">Reabrir</button>' : '<button class="btn primary" data-a="concluir">Concluir checklist</button>'}</div>`,
    on: {
      resp: (d) => update((s) => { const cc = s.checklists.find((x) => x.id === c.id); const it = cc && cc.itens.find((i) => i.id === d.id); if (it) it.r = it.r === d.v ? '' : d.v; }),
      obsAbrir: (d) => { ui.obs.add(d.id); refresh(); setTimeout(() => document.querySelector(`.ck-obs[data-id="${d.id}"]`)?.focus(), 30); },
      obs: (v, d) => updateQuiet((s) => { const it = s.checklists.find((x) => x.id === c.id).itens.find((i) => i.id === d.id); if (it) it.obs = v; }),
      obsGeral: (v) => updateQuiet((s) => { s.checklists.find((x) => x.id === c.id).obs = v; }),
      foto: (_v, d, el) => { const fs = [...(el.files || [])]; el.value = ''; anexarFotos(c.id, d.onde, fs); },
      verFoto: (d) => { const a = listaFotos(doId(c.id), d.onde)[Number(d.i)]; if (a) verAnexo(a); },
      tirarFoto: (d) => {
        if (!confirm('Remover esta foto?')) return;
        update((s) => { const cc = s.checklists.find((x) => x.id === c.id); const l = listaFotos(cc, d.onde); const [a] = l.splice(Number(d.i), 1); if (a) removerArquivo(a); });
      },
      tudoOk: () => update((s) => { for (const it of s.checklists.find((x) => x.id === c.id).itens) if (!it.r) it.r = 'ok'; }),
      concluir: () => concluir(c.id),
      reabrir: () => update((s) => { const cc = s.checklists.find((x) => x.id === c.id); cc.status = 'aberto'; }),
      excluir: () => {
        if (!confirm('Excluir este checklist e as fotos dele? Não dá para desfazer.')) return;
        const cc = doId(c.id);
        for (const a of [...(cc.fotos || []), ...cc.itens.flatMap((i) => i.fotos || [])]) removerArquivo(a);
        update((s) => { s.checklists = s.checklists.filter((x) => x.id !== c.id); });
        location.hash = '#/checklist';
        toast('Checklist excluído');
      }
    }
  };
}

function concluir(cid) {
  openSheet(() => {
    const c = doId(cid);
    const r = resumo(c);
    const ncs = c.itens.filter((i) => i.r === 'nc');
    return {
      html: `<div class="sheet-t">Concluir checklist</div>
        <div class="small mb8">${esc(c.loja)} · ${br(c.data)}</div>
        <div class="between"><span>Conformidade</span><b style="color:${pctColor(r.pct)}">${r.ok + r.nc ? r.pct + '%' : '—'}</b></div>
        <div class="tiny">${r.ok} OK · ${r.nc} não conforme${r.nc === 1 ? '' : 's'} · ${r.na} N/A${r.tot - r.resp ? ` · <b style="color:var(--amber)">${r.tot - r.resp} sem resposta</b>` : ''}</div>
        ${ncs.length ? `<div class="field mt12"><div class="between"><span>Criar uma tarefa no To Do para cada não conforme</span>${sw(ui.criarTarefas, 'tTarefas', 'Criar tarefas no To Do')}</div>
          <div class="tiny">${ncs.map((i) => '• ' + esc(i.t) + (i.obs ? ' — ' + esc(i.obs) : '')).join('<br>')}</div></div>` : '<div class="tiny mt8">Nenhum item não conforme.</div>'}
        <div class="actions"><button class="btn" data-a="cancel">Voltar</button><button class="btn primary" data-a="ok">Concluir</button></div>`,
      on: {
        tTarefas: () => { ui.criarTarefas = !ui.criarTarefas; renderSheet(); },
        cancel: () => closeSheet(),
        ok: () => {
          const criar = ui.criarTarefas && ncs.length;
          update((s) => {
            const cc = s.checklists.find((x) => x.id === cid);
            cc.status = 'concluido'; cc.concluidoEm = today();
            if (criar && !cc.tarefasCriadas) {
              for (const i of ncs) s.todos.push({ id: uid(), title: `${cc.nome || 'Checklist'} ${cc.loja}:${i.t}${i.obs ? ' — ' + i.obs : ''}`, cat: 'geral', loja: cc.loja, p: null, urgent: false, date: addDays(today(), 3), time: '', done: false, doneAt: '', home: true, createdAt: today() });
              cc.tarefasCriadas = true;
            }
          });
          closeSheet();
          toast(criar ? `Checklist concluído · ${ncs.length} tarefa${ncs.length > 1 ? 's' : ''} no To Do` : 'Checklist concluído');
        }
      }
    };
  });
}

// ---------- Meus checklists (modelos) ----------
const salvarModelos = (fn) => update((s) => { s.checkModelos = (s.checkModelos && s.checkModelos.length ? s.checkModelos : modelos()).map((m) => ({ ...m, itens: m.itens.map((i) => ({ ...i })) })); fn(s.checkModelos); });

function meusChecklists() {
  openSheet(() => ({
    html: `<div class="sheet-t">Meus checklists</div>
      <div class="tiny mb8">Crie checklists com os itens que quiser (ex.: Abertura, Fechamento, Visita de supervisão). Na hora de começar, você escolhe qual usar.</div>
      <div class="tlist">${modelos().map((m) => `<div class="tl"><span class="tl-t">${esc(m.nome)}<span class="tl-m">${m.itens.length} ite${m.itens.length === 1 ? 'm' : 'ns'} · ${new Set(m.itens.map((i) => i.sec)).size === 1 ? '1 seção' : new Set(m.itens.map((i) => i.sec)).size + ' seções'}</span></span>
        <button class="pill" data-a="mEditar" data-id="${m.id}">${icon('pencil', 12)} Editar</button><button class="pill" data-a="mDuplicar" data-id="${m.id}">Duplicar</button>${modelos().length > 1 ? `<button class="ibtn" data-a="mExcluir" data-id="${m.id}" title="Excluir" aria-label="Excluir ${esc(m.nome)}">${icon('trash', 15)}</button>` : ''}</div>`).join('')}</div>
      <div class="actions"><button class="btn" data-a="cancel">Fechar</button><button class="btn primary" data-a="mNovo">${icon('plus', 15)} Criar checklist</button></div>`,
    on: {
      cancel: () => closeSheet(),
      mNovo: () => editarModelo(null, meusChecklists),
      mEditar: (d) => editarModelo(d.id, meusChecklists),
      mDuplicar: (d) => { const o = modelos().find((m) => m.id === d.id); if (!o) return; salvarModelos((l) => l.push({ id: uid(), nome: o.nome + ' (cópia)', itens: o.itens.map((i) => ({ ...i, id: uid() })) })); renderSheet(); toast('Checklist duplicado'); },
      mExcluir: (d) => { const o = modelos().find((m) => m.id === d.id); if (!o || !confirm(`Excluir o checklist “${o.nome}”? Os que já foram feitos com ele continuam guardados.`)) return; salvarModelos((l) => { const i = l.findIndex((m) => m.id === d.id); if (i >= 0) l.splice(i, 1); }); renderSheet(); toast('Checklist excluído'); }
    }
  }));
}

function editarModelo(mid, voltar) {
  const ex = mid ? modelos().find((x) => x.id === mid) : null;
  let nome = ex ? ex.nome : '';
  let m = ex ? ex.itens.map((x) => ({ ...x })) : [{ id: uid(), sec: 'Itens', t: '' }];
  let novaSec = '';
  const sair = () => (voltar ? voltar() : closeSheet());
  openSheet(() => {
    const secoes = [...new Set(m.map((x) => x.sec))];
    return {
      html: `<div class="sheet-t">${ex ? 'Editar checklist' : 'Criar checklist'}</div>
        <div class="field"><label for="ck-nome">Nome do checklist</label><input id="ck-nome" data-in="mNome" value="${esc(nome)}" placeholder="Ex.: Abertura da loja, Fechamento, Auditoria de higiene" maxlength="60"></div>
        <div class="tiny mb8">Escreva os itens em seções. Mudanças valem para os próximos; os que já foram feitos não mudam.</div>
        ${secoes.map((sec) => `<div class="field"><span class="lbl">${esc(sec)}</span>
          ${m.map((x, i) => (x.sec === sec ? `<div class="ck-mi"><input data-in="mt" data-i="${i}" value="${esc(x.t)}" maxlength="120" aria-label="Item"><button class="ibtn" data-a="mRem" data-i="${i}" title="Remover item" aria-label="Remover item">${icon('x', 15)}</button></div>` : '')).join('')}
          <button class="pill" data-a="mAdd" data-v="${esc(sec)}">${icon('plus', 12)} Item</button></div>`).join('')}
        <div class="field"><span class="lbl">Nova seção</span><div class="ck-mi"><input data-in="mSec" value="${esc(novaSec)}" placeholder="Ex.: Delivery" maxlength="40"><button class="btn" data-a="mSecAdd">Adicionar</button></div></div>
        <div class="actions">${!ex || ex.id === 'padrao' ? '<button class="btn" data-a="mPadrao" style="margin-right:auto">Usar itens do padrão</button>' : ''}<button class="btn" data-a="cancel">Cancelar</button><button class="btn primary" data-a="mSalvar">Salvar</button></div>`,
      on: {
        mNome: (v) => { nome = v; },
        mt: (v, d) => { m[Number(d.i)].t = v; },
        mRem: (d) => { m.splice(Number(d.i), 1); renderSheet(); },
        mAdd: (d) => { const ult = m.map((x) => x.sec).lastIndexOf(d.v); m.splice(ult + 1, 0, { id: uid(), sec: d.v, t: '' }); renderSheet(); setTimeout(() => document.querySelector(`[data-in="mt"][data-i="${ult + 1}"]`)?.focus(), 30); },
        mSec: (v) => { novaSec = v; },
        mSecAdd: () => { const s = novaSec.trim(); if (!s) return; m.push({ id: uid(), sec: s, t: '' }); novaSec = ''; renderSheet(); },
        mPadrao: () => { if (m.some((x) => x.t) && !confirm('Trocar os itens pelos do checklist padrão?')) return; m = itensPadrao(); renderSheet(); },
        cancel: () => sair(),
        mSalvar: () => {
          nome = (document.getElementById('ck-nome')?.value ?? nome).trim();
          if (!nome) { toast('Dê um nome ao checklist'); return; }
          const limpo = m.map((x) => ({ ...x, t: String(x.t || '').trim() })).filter((x) => x.t);
          if (!limpo.length) { toast('Escreva pelo menos um item'); return; }
          salvarModelos((l) => { const y = ex && l.find((z) => z.id === ex.id); if (y) { y.nome = nome; y.itens = limpo; } else { const id = uid(); l.push({ id, nome, itens: limpo }); ui.ultimoModelo = id; } });
          toast(ex ? 'Checklist salvo' : 'Checklist criado');
          sair();
        }
      }
    };
  });
}
