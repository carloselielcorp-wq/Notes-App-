// Equipe: ficha de cada funcionário, registro dos feedbacks, advertências e quem saiu da equipe.
// Tudo fica guardado desde o começo do app; quem sai da equipe continua com o histórico.
import { get, update, LOJAS } from '../store.js';
import { icon, chips, refresh, openSheet, closeSheet, renderSheet, toast, comDesfazer } from '../ui.js';
import { fbKey, statusEquipe, elegivel, addLog, removeLog } from '../logic.js';
import { today, br, esc, uid, monthKey, monthName, addMonths } from '../util.js';
import { pautasDe, abrirPauta, idsQuem } from './atas.js';
import { salvarAnexo, removerArquivo, verAnexo, tamanhoTxt } from '../anexos.js';

// ---------- quem é quem (ativos e ex-funcionários) ----------
const ativos = () => LOJAS.flatMap((l) => (get().team[l] || []).map((p) => ({ ...p, loja: l, ativo: true })));
const exs = () => (get().exEquipe || []).map((p) => ({ ...p, ativo: false }));
export const funcionario = (pid) => ativos().find((p) => p.id === pid) || exs().find((p) => p.id === pid) || null;
const nomeDe = (pid, reserva) => (funcionario(pid) || {}).n || reserva || 'pessoa removida';
const testTxt = (t) => [...((t && t.ids) || []).map((id) => nomeDe(id)), ...String((t && t.outros) || '').split(',').map((x) => x.trim()).filter(Boolean)].join(', ');
const ano = (d) => (d ? br(d) + '/' + d.slice(2, 4) : '');

export const AVAL = { otimo: ['Ótimo', '#2DB36A', 4], bom: ['Bom', '#7BC67E', 3], regular: ['Regular', '#F2C94C', 2], ruim: ['Ruim', '#FF3B6B', 1] };
export const EVOL = { melhorou: ['▲ Melhorou', '#2DB36A'], manteve: ['= Manteve', '#86868B'], piorou: ['▼ Piorou', '#FF3B6B'] };
export const TIPOS_ADV = ['Verbal', 'Escrita', 'Suspensão'];
const fbsDe = (pid) => (get().fbHist || []).filter((f) => f.pessoaId === pid).sort((a, b) => b.data.localeCompare(a.data));
const advsDe = (pid) => (get().advertencias || []).filter((a) => a.pessoaId === pid).sort((a, b) => b.data.localeCompare(a.data));
const atasDe = (pid) => (get().atas || []).filter((a) => (a.presentes || []).includes(pid)).sort((a, b) => b.data.localeCompare(a.data));
const alinhDe = (pid) => (get().pautas || []).filter((p) => p.pessoaId === pid);
const pergDe = (pid) => (get().perguntas || []).filter((q) => idsQuem(q).includes(pid));
// pautas/alinhamentos registrados no mês (para o contador ao lado do nome)
export const alinhamentosNoMes = (pid) => alinhDe(pid).filter((p) => monthKey(p.criado) === monthKey(today()) || p.status !== 'discutida').length;

// Escolha de testemunhas: pessoas da equipe (toque para marcar) + outros nomes
function testemunhasCampo(t, loja, sem) {
  const gente = ativos().filter((p) => p.id !== sem && (!loja || loja === 'Ambas' || p.loja === loja));
  return `<div class="chips">${gente.map((p) => `<button type="button" class="chip ${t.ids.includes(p.id) ? 'on' : ''}" data-a="tTg" data-v="${p.id}" aria-pressed="${t.ids.includes(p.id)}">${t.ids.includes(p.id) ? '✓ ' : ''}${esc(p.n)}</button>`).join('') || '<span class="tiny">Ninguém na equipe.</span>'}</div>
    <input class="mt8" data-in="tOutros" value="${esc(t.outros || '')}" placeholder="Outras testemunhas (nomes separados por vírgula)" maxlength="160">`;
}
const testemunhasOn = (t) => ({ tTg: (x) => { t.ids = t.ids.includes(x.v) ? t.ids.filter((i) => i !== x.v) : [...t.ids, x.v]; renderSheet(); }, tOutros: (v) => { t.outros = v; } });

// ================= REGISTRAR O FEEDBACK =================
// Ao marcar o feedback: pautas para conferir, como foi, evolução, resumo, combinados e testemunhas.
export function registrarFeedback(pid, voltar) {
  const p = funcionario(pid);
  if (!p) return;
  const ps = pautasDe(pid);
  const marc = new Set(ps.map((x) => x.id));
  const ant = fbsDe(pid)[0];
  const d = { aval: '', evol: '', resumo: '', combinados: '', data: today(), t: { ids: [], outros: '' } };
  openSheet(() => ({
    html: `<div class="sheet-t">Feedback · ${esc(p.n)}</div>
      <div class="small mb8">${esc(p.f)} · ${esc(p.loja)} · ${monthName(monthKey(today())).toLowerCase()}</div>
      ${ant ? `<div class="fx-atual"><b>Último feedback (${ano(ant.data)}):</b> ${ant.aval ? `<span style="color:${AVAL[ant.aval][1]}">${AVAL[ant.aval][0]}</span>` : ''}${ant.combinados ? ' · combinado: ' + esc(ant.combinados.slice(0, 140)) : ant.resumo ? ' · ' + esc(ant.resumo.slice(0, 140)) : ''}</div>` : ''}
      ${ps.length ? `<div class="field"><span class="lbl">Pautas / alinhamentos anotados · marque o que conversaram</span><div class="tlist">${ps.map((x) => `<label class="tl at-ck"><input type="checkbox" data-ch="ck" data-id="${x.id}" ${marc.has(x.id) ? 'checked' : ''}><span class="tl-t">${esc(x.texto)}<span class="tl-m">desde ${br(x.criado)}</span></span></label>`).join('')}</div><div class="tiny mt8">O que ficar desmarcado continua para o próximo feedback.</div></div>` : ''}
      <div class="field"><span class="lbl">Como foi</span>${chips(Object.entries(AVAL).map(([k, a]) => ({ v: k, label: a[0], on: d.aval === k, color: a[1] })), 'aval')}</div>
      ${ant ? `<div class="field"><span class="lbl">Comparado ao último</span>${chips(Object.entries(EVOL).map(([k, a]) => ({ v: k, label: a[0], on: d.evol === k })), 'evol')}</div>` : ''}
      <div class="field"><label for="fb-r">O que foi conversado</label><textarea id="fb-r" data-in="resumo" rows="3" placeholder="Pontos fortes, o que precisa melhorar…" maxlength="1500">${esc(d.resumo)}</textarea></div>
      <div class="field"><label for="fb-c">Combinados (para conferir no próximo)</label><textarea id="fb-c" data-in="combinados" rows="2" placeholder="Ex.: chegar 10 min antes no fechamento" maxlength="800">${esc(d.combinados)}</textarea></div>
      <div class="field"><span class="lbl">Testemunhas (opcional)</span>${testemunhasCampo(d.t, p.loja, pid)}</div>
      <div class="field"><label for="fb-d">Data</label><input id="fb-d" type="date" data-ch="data" value="${d.data}" max="${today()}" style="width:180px"></div>
      <div class="actions"><button class="btn" data-a="fechar">Cancelar</button><span class="grow"></span><button class="btn primary" data-a="ok">${icon('check', 15)} Feedback feito</button></div>`,
    on: {
      ...testemunhasOn(d.t),
      ck: (v, ds, el) => { if (el.checked) marc.add(ds.id); else marc.delete(ds.id); },
      aval: (x) => { d.aval = d.aval === x.v ? '' : x.v; renderSheet(); },
      evol: (x) => { d.evol = d.evol === x.v ? '' : x.v; renderSheet(); },
      resumo: (v) => { d.resumo = v; }, combinados: (v) => { d.combinados = v; }, data: (v) => { d.data = v || today(); },
      fechar: () => (voltar ? voltar() : closeSheet()),
      ok: () => {
        const mk = monthKey(today());
        update((st) => {
          st.fbHist = st.fbHist || [];
          st.fbHist = st.fbHist.filter((f) => !(f.pessoaId === pid && f.mes === mk));
          const conversadas = st.pautas.filter((x) => marc.has(x.id));
          for (const x of conversadas) { x.status = 'discutida'; x.discutidaEm = d.data; x.onde = 'no feedback'; }
          st.fbHist.push({ id: uid(), pessoaId: pid, nome: p.n, loja: p.loja, funcao: p.f, mes: mk, data: d.data, aval: d.aval, evol: d.evol, resumo: d.resumo.trim(), combinados: d.combinados.trim(), pautas: conversadas.map((x) => x.texto), testemunhas: { ids: d.t.ids, outros: d.t.outros.trim() } });
          const k = fbKey(pid);
          st.fb[k] = d.data;
          addLog(st, { id: 'fb:' + k, title: 'Feedback · ' + p.n, cat: 'equipe', pts: 4, src: 'fb', level: 'media' });
        });
        toast('Feedback de ' + p.n + ' registrado');
        if (voltar) voltar(); else closeSheet();
      }
    }
  }));
}
// desmarcar o feedback do mês (apaga o registro deste mês)
export function desfazerFeedback(pid) {
  const p = funcionario(pid);
  if (!confirm('Desmarcar o feedback de ' + (p ? p.n : '') + ' deste mês? O registro deste mês será apagado.')) return;
  const mk = monthKey(today());
  update((st) => { const k = fbKey(pid); delete st.fb[k]; removeLog(st, 'fb:' + k); st.fbHist = (st.fbHist || []).filter((f) => !(f.pessoaId === pid && f.mes === mk)); });
}

// ================= FICHA DO FUNCIONÁRIO =================
export function abrirFicha(pid) {
  const ui = { aba: 'tudo' };
  const reabrir = () => abrirFicha(pid);
  openSheet(() => {
    const p = funcionario(pid);
    if (!p) return { html: '<div class="empty">Pessoa não encontrada.</div><div class="actions"><button class="btn" data-a="fechar">Fechar</button></div>', on: { fechar: () => closeSheet() } };
    const s = get();
    const st = statusEquipe(p);
    const fbs = fbsDe(pid), advs = advsDe(pid), atas = atasDe(pid), alin = alinhDe(pid), pergs = pergDe(pid);
    const abertas = alin.filter((x) => x.status !== 'discutida');
    const feitoMes = s.fb[fbKey(pid)];
    // linha do tempo: tudo junto, do mais novo para o mais antigo
    const ev = [
      ...fbs.map((f) => ({ d: f.data, k: 'fb', h: `<b>Feedback</b>${f.aval ? ` · <span style="color:${AVAL[f.aval][1]}">${AVAL[f.aval][0]}</span>` : ''}${f.evol ? ` · <span style="color:${EVOL[f.evol][1]}">${EVOL[f.evol][0]}</span>` : ''}${f.resumo ? `<p>${esc(f.resumo)}</p>` : ''}${f.combinados ? `<p><i>Combinados:</i> ${esc(f.combinados)}</p>` : ''}${f.pautas && f.pautas.length ? `<p><i>Pautas conversadas:</i> ${esc(f.pautas.join(' · '))}</p>` : ''}${testTxt(f.testemunhas) ? `<p class="tiny">Testemunhas: ${esc(testTxt(f.testemunhas))}</p>` : ''}` })),
      ...advs.map((a) => ({ d: a.data, k: 'adv', id: a.id, h: `<b>Advertência ${esc(a.tipo.toLowerCase())}</b> · ${esc(a.motivo)}${a.obs ? `<p>${esc(a.obs)}</p>` : ''}${testTxt(a.testemunhas) ? `<p class="tiny">Testemunhas: ${esc(testTxt(a.testemunhas))}</p>` : ''}${a.anexo ? `<button class="pill mt8" data-a="advAnexo" data-id="${a.id}">${icon('doc', 12)} ${esc(a.anexo.original)}</button>` : ''}` })),
      ...atas.map((a) => ({ d: a.data, k: 'ata', h: `<b>Ata</b> · ${esc(a.assunto)} <span class="tiny">(presente)</span>` })),
      ...alin.filter((x) => x.status === 'discutida').map((x) => ({ d: x.discutidaEm || x.criado, k: 'ali', h: `<b>Alinhamento</b> · ${esc(x.texto)} <span class="tiny">${esc(x.onde || '')}</span>` })),
      ...pergs.map((q) => ({ d: q.criado, k: 'per', h: `<b>Perguntou</b> · ${esc(q.texto)}${q.status === 'respondida' ? ` <span class="tiny">(respondida ${br(q.respondidaEm)})</span>` : ' <span class="tiny">(pendente)</span>'}` })),
      ...(p.saiuEm ? [{ d: p.saiuEm, k: 'saiu', h: `<b>Saiu da equipe</b>${p.motivoSaida ? ' · ' + esc(p.motivoSaida) : ''}` }] : []),
      ...(p.adm ? [{ d: p.adm, k: 'adm', h: '<b>Admissão</b>' }] : [])
    ].filter((e) => ui.aba === 'tudo' || e.k === ui.aba).sort((a, b) => b.d.localeCompare(a.d));
    const K = { fb: ['Feedback', 'var(--accent)'], adv: ['Advertência', 'var(--red)'], ata: ['Ata', '#7C3AED'], ali: ['Alinhamento', '#EC4899'], per: ['Pergunta', '#0284C7'], saiu: ['Saída', 'var(--dim)'], adm: ['Admissão', 'var(--green)'] };
    const tendencia = fbs.slice(0, 8).reverse();
    return {
      html: `<div class="ficha">
        <div class="fi-top"><span class="ex-av fi-av">${esc(p.n.charAt(0).toUpperCase())}</span>
          <div class="grow"><div class="sheet-t" style="margin:0">${esc(p.n)}</div><div class="small">${esc([p.f, p.loja, p.adm ? 'admissão ' + ano(p.adm) : ''].filter(Boolean).join(' · '))}</div>
            <div class="tiny mt8">${p.ativo ? `<span class="eleg-${st.k}">${esc(st.txt)}</span>` : `<span class="eleg-nao">Saiu da equipe em ${ano(p.saiuEm)}${p.motivoSaida ? ' · ' + esc(p.motivoSaida) : ''}</span>`}</div></div></div>
        <div class="fi-kpis">${[['Feedbacks', fbs.length, 'fb'], ['Advertências', advs.length, 'adv'], ['Atas', atas.length, 'ata'], ['Alinhamentos', alin.length, 'ali']].map(([l, n, k]) => `<button class="fi-k ${ui.aba === k ? 'on' : ''}" data-a="filtro" data-v="${k}"><b style="${k === 'adv' && n ? 'color:var(--red)' : ''}">${n}</b><span>${l}</span></button>`).join('')}</div>
        <div class="fi-cols">
          <div>
            ${p.ativo ? `<div class="fi-box"><div class="between"><b>Feedback de ${monthName(monthKey(today())).toLowerCase()}</b>${feitoMes ? `<span class="tl-d">✓ Feito ${br(feitoMes)}</span>` : elegivel(p) ? '<span class="tl-d soon">Pendente</span>' : `<span class="tl-d">${esc(st.txt)}</span>`}</div>
              ${!feitoMes && elegivel(p) ? `<button class="btn primary mt8" data-a="registrar">${icon('check', 14)} Registrar feedback</button>` : ''}</div>` : ''}
            <div class="fi-box"><div class="between"><b>Pautas para conversar · ${abertas.length}</b><button class="pill" data-a="novaPauta">${icon('plus', 12)} Pauta</button></div>
              <div class="tlist mt8">${abertas.map((x) => `<button class="tl tl-link" data-a="pauta" data-id="${x.id}" style="width:100%"><span class="dot" style="background:#EC4899;margin:0 4px"></span><span class="tl-t">${esc(x.texto)}<span class="tl-m">desde ${br(x.criado)}</span></span></button>`).join('') || '<div class="tiny">Nada anotado para o próximo feedback.</div>'}</div></div>
            <div class="fi-box"><b>Últimos feedbacks</b>
              ${tendencia.length > 1 ? `<div class="fi-tend" aria-label="Evolução das avaliações">${tendencia.map((f) => `<span title="${ano(f.data)} · ${f.aval ? AVAL[f.aval][0] : 'sem avaliação'}" style="height:${f.aval ? AVAL[f.aval][2] * 22 : 8}%;background:${f.aval ? AVAL[f.aval][1] : 'var(--line-2)'}"></span>`).join('')}</div>` : ''}
              <div class="mt8">${fbs.slice(0, 4).map((f) => `<div class="fi-fb"><div class="between"><span>${monthName(f.mes).slice(0, 3)}/${f.mes.slice(2, 4)} · ${br(f.data)}</span><span>${f.aval ? `<b style="color:${AVAL[f.aval][1]}">${AVAL[f.aval][0]}</b>` : ''}${f.evol ? ` <span style="color:${EVOL[f.evol][1]}">${EVOL[f.evol][0]}</span>` : ''}</span></div>${f.combinados ? `<div class="tiny">Combinado: ${esc(f.combinados)}</div>` : f.resumo ? `<div class="tiny">${esc(f.resumo.slice(0, 160))}</div>` : ''}</div>`).join('') || '<div class="tiny">Nenhum feedback registrado ainda.</div>'}</div></div>
          </div>
          <div>
            <div class="between"><b>Histórico${ui.aba !== 'tudo' ? ' · ' + K[ui.aba][0] + 's' : ''}</b>${ui.aba !== 'tudo' ? '<button class="pill" data-a="filtro" data-v="tudo">ver tudo</button>' : ''}</div>
            <div class="fi-tl">${ev.map((e) => `<div class="fi-ev"><i style="background:${K[e.k][1]}"></i><div class="grow"><div class="tiny">${ano(e.d)} · ${K[e.k][0]}</div><div class="fi-tx">${e.h}</div></div></div>`).join('') || '<div class="tiny mt8">Nada registrado ainda.</div>'}</div>
          </div>
        </div>
        <div class="actions" style="flex-wrap:wrap"><button class="btn" data-a="adv">${icon('plus', 14)} Advertência</button>${p.ativo ? '' : ''}<span class="grow"></span><button class="btn" data-a="fechar">Fechar</button></div>
      </div>`,
      on: {
        filtro: (x) => { ui.aba = ui.aba === x.v ? 'tudo' : x.v; renderSheet(); },
        registrar: () => registrarFeedback(pid, reabrir),
        novaPauta: () => abrirPauta(null, { pessoaId: pid }),
        pauta: (x) => abrirPauta(x.id),
        adv: () => abrirAdvertencia(null, { pessoaId: pid }, reabrir),
        advAnexo: (x) => { const a = (get().advertencias || []).find((y) => y.id === x.id); if (a && a.anexo) verAnexo(a.anexo); },
        fechar: () => closeSheet()
      }
    };
  });
}

// ================= ADVERTÊNCIAS =================
export function abrirAdvertencia(id, preset = {}, voltar) {
  const ex = id ? (get().advertencias || []).find((a) => a.id === id) : null;
  if (id && !ex) return;
  const d = ex ? JSON.parse(JSON.stringify(ex)) : { pessoaId: '', data: today(), tipo: 'Escrita', motivo: '', obs: '', testemunhas: { ids: [], outros: '' }, anexo: null, ...preset };
  const anexoOriginal = ex ? ex.anexo : null;
  const st = { enviando: false };
  const sair = () => (voltar ? voltar() : closeSheet());
  openSheet(() => {
    const p = d.pessoaId ? funcionario(d.pessoaId) : null;
    return {
      html: `<div class="sheet-t">${ex ? 'Advertência' : 'Nova advertência'}</div>
        <div class="field"><span class="lbl">Funcionário</span><select data-ch="pes" class="at-sel"><option value="">Escolha a pessoa</option>${LOJAS.map((l) => `<optgroup label="${esc(l)}">${(get().team[l] || []).map((x) => `<option value="${x.id}" ${d.pessoaId === x.id ? 'selected' : ''}>${esc(x.n)} · ${esc(x.f)}</option>`).join('')}</optgroup>`).join('')}${exs().length ? `<optgroup label="Ex-funcionários">${exs().map((x) => `<option value="${x.id}" ${d.pessoaId === x.id ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</optgroup>` : ''}</select></div>
        <div class="grid2"><div class="field"><label for="ad-d">Data</label><input id="ad-d" type="date" data-ch="data" value="${esc(d.data)}" max="${today()}"></div>
          <div class="field"><span class="lbl">Tipo</span>${chips(TIPOS_ADV.map((t) => ({ v: t, label: t, on: d.tipo === t, danger: t === 'Suspensão' })), 'tipo')}</div></div>
        <div class="field"><label for="ad-m">Motivo</label><input id="ad-m" data-in="motivo" value="${esc(d.motivo)}" placeholder="Ex.: atrasos repetidos, falta sem justificativa" maxlength="160"></div>
        <div class="field"><label for="ad-o">Detalhes (opcional)</label><textarea id="ad-o" data-in="obs" rows="3" maxlength="1500" placeholder="O que aconteceu, o que foi combinado">${esc(d.obs)}</textarea></div>
        <div class="field"><span class="lbl">Testemunhas</span>${testemunhasCampo(d.testemunhas, p ? p.loja : '', d.pessoaId)}</div>
        <div class="field nota-box"><span class="lbl">Documento assinado (anexo)</span>
          <div class="anexo">${d.anexo ? `<button type="button" class="pill" data-a="verAnexo">${icon('doc', 13)} ${esc(d.anexo.original)} · ${tamanhoTxt(d.anexo.tamanho)}</button><button type="button" class="pill" data-a="tirarAnexo">Remover anexo</button>`
            : st.enviando ? '<span class="small">Enviando o anexo…</span>' : `<label class="btn anexo-btn">${icon('plus', 14)} Anexar documento (PDF ou foto)<input type="file" accept=".pdf,image/*" data-ch="arquivo" hidden></label>`}</div></div>
        <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<span class="grow"></span><button class="btn" data-a="cancelar">Cancelar</button><button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        ...testemunhasOn(d.testemunhas),
        pes: (v) => { d.pessoaId = v; renderSheet(); },
        data: (v) => { d.data = v || today(); },
        tipo: (x) => { d.tipo = x.v; renderSheet(); },
        motivo: (v) => { d.motivo = v; }, obs: (v) => { d.obs = v; },
        arquivo: async (v, ds, el) => {
          const f = el.files && el.files[0]; if (!f) return;
          st.enviando = true; renderSheet();
          try { const novo = await salvarAnexo(f, 'advertencia-' + (p ? p.n : 'doc')); if (d.anexo && d.anexo !== anexoOriginal) removerArquivo(d.anexo); d.anexo = novo; toast('Documento anexado'); }
          catch (e) { toast(e.message); }
          st.enviando = false; renderSheet();
        },
        verAnexo: () => d.anexo && verAnexo(d.anexo),
        tirarAnexo: () => { if (d.anexo && d.anexo !== anexoOriginal) removerArquivo(d.anexo); d.anexo = null; renderSheet(); },
        cancelar: () => { if (d.anexo && d.anexo !== anexoOriginal) removerArquivo(d.anexo); sair(); },
        del: () => { if (!confirm('Excluir esta advertência do histórico?')) return; removerArquivo(anexoOriginal); update((s2) => { s2.advertencias = s2.advertencias.filter((a) => a.id !== id); }); toast('Advertência excluída'); sair(); },
        save: () => {
          if (!d.pessoaId) { toast('Escolha o funcionário'); return; }
          if (!String(d.motivo || '').trim()) { toast('Escreva o motivo'); return; }
          if (anexoOriginal && d.anexo !== anexoOriginal) removerArquivo(anexoOriginal);
          const pp = funcionario(d.pessoaId);
          const dados = { pessoaId: d.pessoaId, nome: pp ? pp.n : '', loja: pp ? pp.loja : '', data: d.data, tipo: d.tipo, motivo: d.motivo.trim(), obs: String(d.obs || '').trim(), testemunhas: { ids: d.testemunhas.ids, outros: String(d.testemunhas.outros || '').trim() }, anexo: d.anexo };
          update((s2) => { s2.advertencias = s2.advertencias || []; if (ex) Object.assign(s2.advertencias.find((a) => a.id === id), dados); else s2.advertencias.push({ ...dados, id: uid(), criado: today() }); });
          toast(ex ? 'Advertência salva' : 'Advertência registrada');
          sair();
        }
      }
    };
  });
}

// ================= HISTÓRICO DOS FEEDBACKS =================
// Mês a mês, com quem fez, a avaliação e quem não fez. Inclui quem já saiu da equipe.
export function historicoFeedbacks(loja) {
  const ui = { meses: 6 };
  openSheet(() => {
    const s = get();
    const mkAtual = monthKey(today());
    const meses = Array.from({ length: ui.meses }, (_, i) => addMonths(mkAtual, -i));
    const daLoja = (x) => !loja || loja === 'Todos' || x.loja === loja;
    const bloco = (mk) => {
      const regs = (s.fbHist || []).filter((f) => f.mes === mk && daLoja(f));
      // feedbacks marcados antes de existir o registro detalhado
      const antigos = Object.entries(s.fb || {}).filter(([k]) => k.startsWith(mk + '|')).map(([k, v]) => ({ pid: k.split('|')[1], data: v })).filter((x) => !regs.some((f) => f.pessoaId === x.pid)).map((x) => { const p = funcionario(x.pid); return p && daLoja(p) ? { pessoaId: x.pid, nome: p.n, loja: p.loja, data: x.data } : null; }).filter(Boolean);
      const todos = [...regs, ...antigos].sort((a, b) => a.nome.localeCompare(b.nome));
      const faltou = mk === mkAtual ? ativos().filter((p) => daLoja(p) && elegivel(p) && !s.fb[fbKey(p.id)]) : [];
      return `<div class="fb-g"><span>${monthName(mk)} ${mk.slice(0, 4)} · ${todos.length} feito${todos.length === 1 ? '' : 's'}${faltou.length ? ' · ' + faltou.length + ' pendente' + (faltou.length > 1 ? 's' : '') : ''}</span></div>
        <div class="tlist">${todos.map((f) => { const saiu = !funcionario(f.pessoaId) || !funcionario(f.pessoaId).ativo; return `<button class="tl tl-link" data-a="ficha" data-id="${f.pessoaId}" style="width:100%"><span class="dot" style="background:${f.aval ? AVAL[f.aval][1] : 'var(--line-2)'};margin:0 4px"></span><span class="tl-t">${esc(f.nome)}${saiu ? ' <span class="tiny">(saiu da equipe)</span>' : ''}<span class="tl-m">${esc([f.loja, f.aval ? AVAL[f.aval][0] : '', f.evol ? EVOL[f.evol][0] : '', f.combinados ? 'combinado: ' + f.combinados : ''].filter(Boolean).join(' · '))}</span></span><span class="tl-d">${br(f.data)}</span></button>`; }).join('')}
          ${faltou.map((p) => `<button class="tl tl-link" data-a="ficha" data-id="${p.id}" style="width:100%"><span class="dot" style="background:var(--amber);margin:0 4px"></span><span class="tl-t">${esc(p.n)}<span class="tl-m">${esc(p.loja)}</span></span><span class="tl-d soon">Pendente</span></button>`).join('')}
          ${!todos.length && !faltou.length ? '<div class="tiny">Nenhum feedback neste mês.</div>' : ''}</div>`;
    };
    const saiu = exs().filter(daLoja);
    return {
      html: `<div class="ficha"><div class="sheet-t">Histórico dos feedbacks${loja && loja !== 'Todos' ? ' · ' + esc(loja) : ''}</div>
        <div class="small mb8">Clique numa pessoa para ver a ficha completa (feedbacks, advertências, atas e alinhamentos).</div>
        ${meses.map(bloco).join('')}
        <button class="btn mt8" data-a="mais">Ver mais meses</button>
        ${saiu.length ? `<div class="lbl mt12">Saíram da equipe · ${saiu.length}</div><div class="tlist">${saiu.map((p) => `<button class="tl tl-link" data-a="ficha" data-id="${p.id}" style="width:100%"><span class="tl-t">${esc(p.n)}<span class="tl-m">${esc([p.f, p.loja, p.motivoSaida].filter(Boolean).join(' · '))}</span></span><span class="tl-d">saiu ${ano(p.saiuEm)}</span></button>`).join('')}</div>` : ''}
        <div class="actions"><span class="grow"></span><button class="btn" data-a="fechar">Fechar</button></div></div>`,
      on: { mais: () => { ui.meses += 6; renderSheet(); }, ficha: (x) => abrirFicha(x.id), fechar: () => closeSheet() }
    };
  });
}

// ================= SAÍDA DA EQUIPE =================
// Em vez de apagar, a pessoa vai para "Saíram da equipe" com a data e o motivo; o histórico continua.
export function desligar(pid, loja, depois) {
  const p = (get().team[loja] || []).find((x) => x.id === pid);
  if (!p) return;
  const d = { data: today(), motivo: '' };
  openSheet(() => ({
    html: `<div class="sheet-t">${esc(p.n)} saiu da equipe</div>
      <div class="small mb8">A pessoa sai da lista de ${esc(loja)} e dos feedbacks, mas o histórico (feedbacks, advertências, atas e alinhamentos) continua guardado em “Saíram da equipe”.</div>
      <div class="field"><label for="sd-d">Data da saída</label><input id="sd-d" type="date" data-ch="data" value="${d.data}" style="width:180px"></div>
      <div class="field"><label for="sd-m">Motivo (opcional)</label><input id="sd-m" data-in="motivo" placeholder="Ex.: pediu demissão, fim do contrato" maxlength="120"></div>
      <div class="actions"><button class="btn" data-a="cancelar">Cancelar</button><span class="grow"></span><button class="btn primary" data-a="ok">Confirmar saída</button></div>`,
    on: {
      data: (v) => { d.data = v || today(); }, motivo: (v) => { d.motivo = v; },
      cancelar: () => (depois ? depois() : closeSheet()),
      ok: () => {
        update((st) => { st.team[loja] = st.team[loja].filter((x) => x.id !== pid); st.exEquipe = st.exEquipe || []; st.exEquipe.push({ ...p, loja, saiuEm: d.data, motivoSaida: d.motivo.trim() }); });
        toast(p.n + ' foi para “Saíram da equipe”');
        if (depois) depois(); else closeSheet();
      }
    }
  }));
}

// ================= CARTÃO "EQUIPE" (na tela Pessoas) =================
const uiCard = { aba: 'equipe' };
export function equipeCard(tab) {
  const s = get();
  const lojas = tab === 'Todos' ? LOJAS : [tab];
  const daLoja = (x) => tab === 'Todos' || x.loja === tab;
  const advs = (s.advertencias || []).filter(daLoja).sort((a, b) => b.data.localeCompare(a.data));
  const saiu = exs().filter(daLoja);
  const pessoaRow = (p) => {
    const na = advsDe(p.id).length, nf = fbsDe(p.id).length, st = statusEquipe(p);
    return `<button class="tl tl-link" data-a="ficha" data-id="${p.id}" style="width:100%"><span class="ex-av">${esc(p.n.charAt(0).toUpperCase())}</span><span class="tl-t">${esc(p.n)}<span class="tl-m">${esc([p.f, st.k !== 'eleg' ? st.txt : ''].filter(Boolean).join(' · '))}</span></span>
      ${na ? `<span class="tl-d late" title="Advertências">${na} adv.</span>` : ''}<span class="tl-d" title="Feedbacks registrados">${nf} fb</span></button>`;
  };
  const corpo = uiCard.aba === 'adv'
    ? `<div class="tlist">${advs.map((a) => `<div class="tl tl-link" data-a="advAbrir" data-id="${a.id}"><span class="dot" style="background:${a.tipo === 'Suspensão' ? 'var(--red)' : a.tipo === 'Escrita' ? 'var(--amber)' : 'var(--line-2)'};margin:0 4px"></span>
        <span class="tl-t">${esc(nomeDe(a.pessoaId, a.nome))} · ${esc(a.motivo)}<span class="tl-m">${esc([a.tipo, tab === 'Todos' ? a.loja : '', testTxt(a.testemunhas) ? 'testemunhas: ' + testTxt(a.testemunhas) : ''].filter(Boolean).join(' · '))}</span></span>
        ${a.anexo ? `<button class="pill" data-a="advAnexo" data-id="${a.id}" title="Ver documento">${icon('doc', 12)} Doc</button>` : ''}<span class="tl-d">${ano(a.data)}</span></div>`).join('') || '<div class="empty">Nenhuma advertência registrada.</div>'}</div>`
    : uiCard.aba === 'saiu'
      ? `<div class="tlist">${saiu.map((p) => `<button class="tl tl-link" data-a="ficha" data-id="${p.id}" style="width:100%"><span class="ex-av">${esc(p.n.charAt(0).toUpperCase())}</span><span class="tl-t">${esc(p.n)}<span class="tl-m">${esc([p.f, p.loja, p.motivoSaida].filter(Boolean).join(' · '))}</span></span><span class="tl-d">saiu ${ano(p.saiuEm)}</span></button>`).join('') || '<div class="empty">Ninguém saiu da equipe.</div>'}</div>`
      : lojas.map((l) => `${lojas.length > 1 ? `<div class="fb-g"><span>${esc(l)} · ${(s.team[l] || []).length}</span></div>` : ''}<div class="tlist">${(s.team[l] || []).map((p) => pessoaRow({ ...p, loja: l })).join('') || '<div class="empty">Ninguém cadastrado.</div>'}</div>`).join('');
  return `<section class="card" id="sec-equipe">
    <div class="card-h"><span class="t">Equipe · histórico</span><button class="pill" data-a="advNova">${icon('plus', 13)} Advertência</button><button class="pill" data-a="fbHist">${icon('clock', 13)} Histórico dos feedbacks</button></div>
    <div class="seg mb8" role="group">${[['equipe', 'Funcionários'], ['adv', 'Advertências · ' + advs.length], ['saiu', 'Saíram · ' + saiu.length]].map(([k, l]) => `<button class="${uiCard.aba === k ? 'on' : ''}" data-a="eqAba" data-v="${k}">${l}</button>`).join('')}</div>
    ${corpo}
    <div class="tiny mt8">Clique num funcionário para ver a ficha: feedbacks (e se melhorou), advertências, atas em que esteve presente, alinhamentos e testemunhas.</div></section>`;
}
export const equipeOn = {
  eqAba: (d) => { uiCard.aba = d.v; refresh(); },
  ficha: (d) => abrirFicha(d.id),
  advNova: () => abrirAdvertencia(null),
  advAbrir: (d) => abrirAdvertencia(d.id),
  advAnexo: (d) => { const a = (get().advertencias || []).find((y) => y.id === d.id); if (a && a.anexo) verAnexo(a.anexo); },
  fbHist: () => historicoFeedbacks()
};
// usado pelo botão direito
export const excluirAdv = (id) => comDesfazer('adv-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((st) => { const a = st.advertencias.find((x) => x.id === id); if (a) removerArquivo(a.anexo); st.advertencias = st.advertencias.filter((x) => x.id !== id); }), 'Advertência excluída');
