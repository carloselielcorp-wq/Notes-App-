// Atas: uma lista só (data, horário, local, pauta, orientação e quem foi orientado).
// As reuniões antigas viram atas. Pautas de uma pessoa (Feedbacks) e perguntas (Meu dia) continuam funcionando por fora.
import { get, update, LOJAS } from '../store.js';
import { header, icon, chips, openSheet, closeSheet, renderSheet, toast, comDesfazer } from '../ui.js';
import { today, br, esc, uid, addDays, DOW_SHORT, dow } from '../util.js';
import { renderMd } from '../md.js';
import { telaAssinar, assinaturaSvg, quandoAssinou, marcaDe } from '../assinatura.js';

const LOCAIS = ['Ambas', ...LOJAS];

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

// ---------- Pautas por pessoa (usadas também nos Feedbacks) ----------
export const pautasDe = (pid) => (get().pautas || []).filter((p) => p.pessoaId === pid && p.status !== 'discutida');

// Tudo virou uma coisa só: uma lista de atas (data, horário, local, pauta, orientação e orientados).
export function render() {
  const s = get();
  if ((s.reunioes || []).length) setTimeout(juntarReunioes, 0);
  const corpo = telaAtas(s);
  return { html: `${header('Atas', 'Pauta, orientação e quem foi orientado')}${corpo.html}`, on: corpo.on };
}
// reuniões antigas passam a ser atas (a que já gerou ata só sai da lista de reuniões)
function juntarReunioes() {
  update((s) => {
    s.atas = s.atas || [];
    const txt = (r) => (r.itens || []).map((i) => { const t = i.pautaId ? ((s.pautas || []).find((p) => p.id === i.pautaId) || {}).texto || i.texto : i.texto; return '- ' + (t || '') + (String(i.nota || '').trim() ? ': ' + i.nota.trim() : ''); }).join('\n');
    for (const r of s.reunioes || []) {
      if (r.ataId && s.atas.some((a) => a.id === r.ataId)) continue;
      s.atas.push({ id: r.id, assunto: r.titulo || 'Reunião de ' + br(r.data), data: r.data, hora: r.hora || '', loja: r.loja || 'Ambas', presentes: [], convidados: '', texto: txt(r), reuniaoId: r.id, criado: r.criado || r.data });
    }
    s.reunioes = [];
  });
}
const novaPauta = (texto, loja, pessoaId) => ({ id: uid(), texto, loja: pessoaId ? (pessoa(pessoaId) || {}).loja || loja : loja, pessoaId: pessoaId || '', status: 'aberta', criado: today(), discutidaEm: '', onde: '' });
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

// ================= ATAS =================
// Assinaturas: abre a tela branca e guarda na ata com nome, data e hora
const mudouDepois = (a, x) => x.base !== marcaDe(a);
const localTxt = (a) => (lojaDe(a) === 'Ambas' ? 'Ambas as lojas' : a.loja);
const outros = (a) => String(a.convidados || '').split(',').map((n) => n.trim()).filter(Boolean);
const mesmo = (x, p) => (p.id ? x.pessoaId === p.id : !x.pessoaId && x.nome.toLowerCase() === p.nome.toLowerCase());
// quem foi orientado (marcados, outros nomes e quem já assinou), cada um com a sua assinatura, se tiver
function orientados(a) {
  const feitas = a.assinaturas || [];
  const lista = [...equipe(lojaDe(a)).filter((p) => (a.presentes || []).includes(p.id)).map((p) => ({ id: p.id, nome: p.n })), ...outros(a).map((nome) => ({ id: '', nome }))];
  feitas.forEach((x) => { if (!lista.some((p) => mesmo(x, p))) lista.push({ id: x.pessoaId, nome: x.nome }); });
  return lista.map((p) => ({ ...p, ass: feitas.find((x) => mesmo(x, p)) }));
}
function assinarAta(id, fixo) {
  const a = (get().atas || []).find((x) => x.id === id); if (!a) return;
  const lista = orientados(a);
  telaAssinar({
    ata: a, fixo, quando: [quando(a.data, a.hora), localTxt(a)].join(' · '),
    // para marcar: primeiro quem falta assinar, depois o resto da equipe
    pessoas: [...lista.filter((p) => !p.ass), ...equipe(lojaDe(a)).filter((p) => !lista.some((q) => q.id === p.id)).map((p) => ({ id: p.id, nome: p.n }))], assinaram: lista.filter((p) => p.ass).map((p) => p.nome),
    salvar: (x) => {
      // nome digitado igual ao de alguém marcado: vale como a assinatura dessa pessoa
      const p = !x.pessoaId && lista.find((q) => q.nome.toLowerCase() === x.nome.toLowerCase()); if (p) { x.pessoaId = p.id; x.nome = p.nome; }
      update((s2) => {
        const y = s2.atas.find((z) => z.id === id); if (!y) return;
        y.assinaturas = [...(y.assinaturas || []), x];
        // quem assinou entra também em "Quem foi orientado"
        if (x.pessoaId) { if (!(y.presentes || []).includes(x.pessoaId)) y.presentes = [...(y.presentes || []), x.pessoaId]; }
        else if (!outros(y).some((n) => n.toLowerCase() === x.nome.toLowerCase())) y.convidados = [...outros(y), x.nome].join(', ');
      });
      renderSheet();
    }
  });
}

// Abrir a ata: leitura, com um botão Assinar em cada pessoa. Editar fica à parte.
export function verAta(id, irAssinar) {
  if (!(get().atas || []).some((a) => a.id === id)) return;
  openSheet(() => {
    const a = get().atas.find((x) => x.id === id); if (!a) return null;
    const ps = orientados(a), n = ps.filter((p) => p.ass).length;
    return {
      html: `<div class="va"><div class="va-t">${esc(a.assunto)}</div><div class="va-s">${esc([quando(a.data, a.hora), localTxt(a)].join(' · '))}</div>
        <div class="va-o md">${renderMd(a.texto || '') || '<p>Sem orientação escrita.</p>'}</div>
        <div class="va-h"><b>Assinaturas</b><span>${ps.length ? n + ' de ' + ps.length : ''}</span></div>
        ${ps.map((p, i) => (p.ass ? `<div class="va-p">${assinaturaSvg(p.ass)}<div class="grow"><b>${esc(p.nome)}</b><small>${quandoAssinou(p.ass)}</small>${mudouDepois(a, p.ass) ? '<small class="ass-av">Ata alterada depois</small>' : ''}</div><span class="va-ok">${icon('check', 16)}</span></div>`
          : `<div class="va-p"><div class="grow"><b>${esc(p.nome)}</b><small>Falta assinar</small></div><button class="va-b" data-a="assinar" data-i="${i}">Assinar</button></div>`)).join('')}
        <div class="va-r"><button class="btn" data-a="editar">${icon('pencil', 15)} Editar</button><button class="btn" data-a="rel">${icon('doc', 15)} Imprimir</button></div>
        <div class="va-pe"><button class="btn" data-a="sair">Fechar</button><button class="va-ass" data-a="outra">${icon('pencil', 18)} Assinar</button></div></div>`,
      on: {
        assinar: (d) => { const p = ps[Number(d.i)]; if (p) assinarAta(id, { id: p.id, nome: p.nome }); },
        outra: () => assinarAta(id, null),
        sair: () => closeSheet(),
        editar: () => abrirAta(id),
        rel: () => relatorioAta(a)
      }
    };
  });
  const sh = document.getElementById('sheet'); sh.scrollTop = 0;
  if (irAssinar) assinarAta(id, null);
}

function telaAtas(s) {
  const as = (s.atas || []).slice().sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')));
  // lista simples, fundo branco: data · horário · local, pauta, orientação e quem foi orientado
  const orientacao = (a) => String(a.texto || '').split('\n')
    .map((l) => l.replace(/^\s*(#+\s*|[-*]\s*(\[[ xX]\]\s*)?)/, '').replace(/\*\*/g, '').trim()).filter((l) => l && l !== '-');
  const linha = (a) => {
    const quem = [...(a.presentes || []).filter((id) => pessoa(id)).map(nomeDe), ...(String(a.convidados || '').trim() ? [a.convidados.trim()] : [])].join(', ');
    const or = orientacao(a);
    return `<li class="atl-i" data-a="aAbrir" data-id="${a.id}" tabindex="0">
      <div class="atl-h"><span>${esc([DOW_SHORT[dow(a.data)] + ' ' + br(a.data), a.hora, lojaDe(a) === 'Ambas' ? 'Ambas as lojas' : a.loja].filter(Boolean).join(' · '))}</span></div>
      <dl class="atl-dl"><dt>Pauta</dt><dd class="atl-pauta">${esc(a.assunto)}</dd>
        <dt>Orientação</dt><dd>${or.length ? or.map(esc).join('<br>') : '<span class="atl-nd">—</span>'}</dd>
        <dt>Orientados</dt><dd>${quem ? esc(quem) : '<span class="atl-nd">—</span>'}</dd>
        ${(a.assinaturas || []).length ? `<dt>Assinado</dt><dd>${a.assinaturas.map((x) => `${esc(x.nome)} <span class="atl-ass">${quandoAssinou(x)}${mudouDepois(a, x) ? ' · ata alterada depois' : ''}</span>`).join('<br>')}</dd>` : ''}</dl>
      <div class="atl-bs"><button class="atl-ver" data-a="aRel" data-id="${a.id}">${icon('doc', 14)} Ver</button><button class="atl-ver atl-as" data-a="aAss" data-id="${a.id}">${icon('pencil', 14)} Assinar</button></div></li>`;
  };
  return {
    html: `<div class="atl-cab"><span class="small">${as.length} ${as.length === 1 ? 'ata' : 'atas'}</span><span class="grow"></span><button class="pill" data-a="aNova">${icon('plus', 13)} Nova ata</button></div>
      ${as.length ? `<ul class="atl">${as.map(linha).join('')}</ul>` : '<div class="empty">Nenhuma ata ainda. Crie uma aqui ou conclua uma reunião.</div>'}`,
    on: {
      aNova: () => abrirAta(null),
      aAbrir: (d) => verAta(d.id),
      aAss: (d) => verAta(d.id, true),
      aRel: (d) => { const a = (get().atas || []).find((x) => x.id === d.id); if (a) relatorioAta(a); },
      menu: (alvo) => {
        const row = alvo.closest('[data-a="aAbrir"]'); if (!row) return null;
        const id = row.dataset.id; const a = (get().atas || []).find((x) => x.id === id); if (!a) return null;
        return [{ label: 'Abrir / assinar', icone: 'check', fn: () => verAta(id) }, { label: 'Editar', icone: 'pencil', fn: () => abrirAta(id) }, { label: 'Ver / imprimir', icone: 'doc', fn: () => relatorioAta(a) }, '-',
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
  let tirar = ''; // assinatura esperando a confirmação para sair
  openSheet(() => {
    const eq = equipe(d.loja);
    const lojasEq = d.loja === 'Ambas' ? LOJAS : [d.loja];
    const ass = d.assinaturas || [];
    const assHtml = ass.length ? `<div class="field ass-sec"><span class="lbl">Assinaturas · ${ass.length}</span>
      ${ass.map((x) => `<div class="ass-l">${assinaturaSvg(x)}<div class="grow"><b>${esc(x.nome)}</b><small>Assinou em ${quandoAssinou(x)}</small>${mudouDepois(d, x) ? '<small class="ass-av">A ata foi alterada depois desta assinatura</small>' : ''}</div><button class="pill" data-a="tirarAss" data-id="${x.id}">${tirar === x.id ? 'Confirmar' : 'Remover'}</button></div>`).join('')}</div>` : '';
    return {
      html: `<div class="at-form"><div class="sheet-t">${ex ? 'Editar ata' : 'Nova ata'}</div>
        <div class="field"><label for="at-a">Pauta</label><input id="at-a" data-in="assunto" value="${esc(d.assunto)}" placeholder="Ex.: Alinhamento do fechamento de caixa" maxlength="140"></div>
        <div class="field"><label for="at-x">Orientação</label><textarea id="at-x" data-in="texto" rows="6" placeholder="O que foi orientado, um item por linha">${esc(d.texto)}</textarea></div>
        <div class="grid2"><div class="field"><label for="at-d">Data</label><input id="at-d" type="date" data-ch="data" value="${esc(d.data)}"></div>
          <div class="field"><label for="at-h">Horário</label><input id="at-h" type="time" data-ch="hora" value="${esc(d.hora)}"></div></div>
        <div class="field"><span class="lbl">Local</span>${chips(LOCAIS.map((l) => ({ v: l, label: l === 'Ambas' ? 'Ambas as lojas' : l, on: d.loja === l })), 'loja')}</div>
        <div class="field"><div class="between"><span class="lbl">Quem foi orientado · <span id="at-np">${eq.filter((p) => pres.has(p.id)).length}</span> de ${eq.length}</span>
          <span class="row" style="gap:4px"><button class="pill" data-a="todos">Todos</button><button class="pill" data-a="nenhum">Limpar</button></span></div>
          ${lojasEq.map((l) => { const xs = eq.filter((p) => p.loja === l); return `${lojasEq.length > 1 ? `<div class="fb-g"><span>${esc(l)}</span></div>` : ''}<div class="at-eq">${xs.map((p) => `<label class="at-p"><input type="checkbox" data-ch="pres" data-id="${p.id}" ${pres.has(p.id) ? 'checked' : ''}><span>${esc(p.n)}<small>${esc(p.f)}</small></span></label>`).join('') || '<div class="tiny">Ninguém cadastrado nesta loja.</div>'}</div>`; }).join('')}</div>
        <div class="field"><label for="at-c">Outras pessoas orientadas (opcional)</label><input id="at-c" data-in="convidados" value="${esc(d.convidados)}" placeholder="Ex.: técnico, supervisor regional" maxlength="200"></div>
        ${assHtml}
        <div class="actions at-acs">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<span class="grow"></span><button class="btn" data-a="fechar">Cancelar</button><button class="btn" data-a="save">Salvar</button><button class="btn primary" data-a="saveAss">${icon('pencil', 14)} Salvar e assinar</button></div></div>`,
      on: {
        assunto: (v) => { d.assunto = v; }, data: (v) => { d.data = v || today(); }, hora: (v) => { d.hora = v; }, convidados: (v) => { d.convidados = v; }, texto: (v) => { d.texto = v; },
        loja: (x) => { d.loja = x.v; renderSheet(); },
        pres: (v, ds, el) => { if (el.checked) pres.add(ds.id); else pres.delete(ds.id); const n = document.getElementById('at-np'); if (n) n.textContent = equipe(d.loja).filter((p) => pres.has(p.id)).length; },
        todos: () => { equipe(d.loja).forEach((p) => pres.add(p.id)); renderSheet(); },
        nenhum: () => { pres.clear(); renderSheet(); },
        fechar: () => (ex ? verAta(id) : closeSheet()),
        del: () => { closeSheet(); update((s2) => { s2.atas = s2.atas.filter((a) => a.id !== id); }); toast('Ata excluída'); },
        tirarAss: (x) => {
          if (tirar !== x.id) { tirar = x.id; renderSheet(); return; }
          tirar = ''; d.assinaturas = d.assinaturas.filter((y) => y.id !== x.id);
          update((s2) => { const a = s2.atas.find((y) => y.id === id); if (a) a.assinaturas = (a.assinaturas || []).filter((y) => y.id !== x.id); });
          renderSheet(); toast('Assinatura removida');
        },
        save: () => { if (!salvar()) return; toast(ex ? 'Ata salva' : 'Ata criada'); if (ex) verAta(id); else closeSheet(); },
        saveAss: () => { if (salvar()) verAta(id, true); }
      }
    };
  });
  function salvar() {
    const assunto = String(d.assunto || '').trim();
    if (!assunto) { toast('Escreva a pauta'); return false; }
    const dados = { assunto, data: d.data, hora: d.hora, loja: d.loja, presentes: [...pres].filter((pid) => equipe(d.loja).some((p) => p.id === pid)), convidados: String(d.convidados || '').trim(), texto: d.texto || '' };
    update((s2) => { if (ex) Object.assign(s2.atas.find((a) => a.id === id), dados); else { id = uid(); s2.atas.push({ ...dados, id, reuniaoId: '', criado: today() }); } });
    return true;
  }
  setTimeout(() => { if (!ex) document.getElementById('at-a')?.focus(); }, 60);
}

// ================= PERGUNTAS =================
const todoDa = (q) => (get().todos || []).find((x) => x.perguntaId === q.id && !x.done);
const tituloTodo = (q) => 'Responder ' + quemTxt(q) + ': ' + corta(q.texto, 70);
export function colocarPerguntaNoDia(st, q, data) {
  if ((st.todos || []).some((x) => x.perguntaId === q.id && !x.done)) return;
  st.todos.push({ id: uid(), title: tituloTodo(q), cat: 'equipe', loja: q.quem && q.quem.pessoaId ? (pessoa(q.quem.pessoaId) || {}).loja || '' : '', p: q.prio === 'urgente' || q.prio === 'alta' ? q.prio : null, auto: true, date: data, time: '', done: false, doneAt: '', home: true, semana: '', createdAt: today(), perguntaId: q.id });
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
function relatorioAta(a) {
  const eq = equipe(lojaDe(a));
  const pres = eq.filter((p) => (a.presentes || []).includes(p.id));
  const aus = eq.filter((p) => !(a.presentes || []).includes(p.id));
  const sub = [quando(a.data, a.hora), lojaDe(a) === 'Ambas' ? 'Ambas as lojas' : a.loja].join(' · ');
  const nomes = (xs) => xs.map((p) => esc(p.n) + (lojaDe(a) === 'Ambas' ? ' <small>(' + esc(p.loja) + ')</small>' : '')).join(', ');
  const html = `<h2>Presentes (${pres.length})</h2><p>${nomes(pres) || '—'}${a.convidados ? '<br>Outros: ' + esc(a.convidados) : ''}</p>
    ${aus.length ? `<h2>Ausentes (${aus.length})</h2><p>${nomes(aus)}</p>` : ''}
    <h2>Registro</h2><div class="md">${renderMd(a.texto || '') || '<p>—</p>'}</div>
    ${(a.assinaturas || []).length ? `<h2>Assinaturas (${a.assinaturas.length})</h2><div class="rel-ass">${a.assinaturas.map((x) => `<div>${assinaturaSvg(x)}<b>${esc(x.nome)}</b><small>Assinou em ${quandoAssinou(x)}</small>${mudouDepois(a, x) ? '<small>Ata alterada depois desta assinatura</small>' : ''}</div>`).join('')}</div>` : ''}`;
  const txt = `*Ata · ${a.assunto}*\n${sub}\n\nPresentes: ${pres.map((p) => p.n).join(', ') || '—'}${a.convidados ? '\nOutros: ' + a.convidados : ''}${aus.length ? '\nAusentes: ' + aus.map((p) => p.n).join(', ') : ''}\n\n${a.texto || ''}${(a.assinaturas || []).length ? '\n\nAssinaturas:\n' + a.assinaturas.map((x) => x.nome + ' · ' + quandoAssinou(x)).join('\n') : ''}`;
  relatorio('Ata · ' + a.assunto, sub, html, txt);
}

// Para as sugestões do Meu dia: perguntas abertas que ainda não estão no dia
export function perguntasParaSugerir(T) {
  return (get().perguntas || []).filter((q) => q.status !== 'respondida' && !todoDa(q)).map((q) => {
    const lv = q.prazo && q.prazo < T ? 'urgente' : q.prazo && q.prazo <= addDays(T, 1) ? (q.prio === 'urgente' ? 'urgente' : 'alta') : q.prio || 'media';
    return { q, lv, titulo: tituloTodo(q), meta: 'Perguntas · ' + quemTxt(q) + (q.prazo ? ' · prazo ' + br(q.prazo) : '') };
  }).filter((x) => x.q.prazo ? x.q.prazo <= addDays(T, 7) : true);
}
