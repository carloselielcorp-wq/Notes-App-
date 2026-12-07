// Folgas: pedidos de folga dos colaboradores (compromisso, banco de horas, consulta, troca…),
// pontualidade (chegar mais tarde, sair mais cedo, atrasos e faltas) e os domingos do mês de cada um.
import { get, update, LOJAS } from '../store.js';
import { header, icon, chips, lojaTabs, lojaEscolha, refresh, openSheet, closeSheet, renderSheet, toast, comDesfazer } from '../ui.js';
import { today, br, esc, uid, addDays, monthKey, monthName, monthLen, addMonths, dow, DOW_FULL } from '../util.js';

export const TIPOS_FOLGA = ['Folga', 'Banco de horas (BH)', 'Compromisso', 'Consulta / exame', 'Troca de folga', 'Outro'];
export const TIPOS_PONTO = ['Chegar mais tarde', 'Sair mais cedo', 'Atraso', 'Falta'];
const OCORRENCIA = ['Atraso', 'Falta']; // registros: não precisam de aprovação
const ehPonto = (t) => TIPOS_PONTO.includes(t);
const ST = { pendente: ['Pendente', 'var(--amber)'], aprovado: ['Aprovado', 'var(--green)'], negado: ['Negado', 'var(--red)'], registrado: ['Registrado', 'var(--dim)'] };

const ui = { loja: 'Todos', aba: 'pedidos', mes: monthKey(today()), hist: false };
const equipe = (loja) => (loja === 'Todos' ? LOJAS : [loja]).flatMap((l) => (get().team[l] || []).map((p) => ({ ...p, loja: l })));
const pessoa = (pid) => equipe('Todos').find((p) => p.id === pid);
const nomeDe = (x) => (pessoa(x.pessoaId) || {}).n || x.nome || 'pessoa removida';
const naLoja = (x) => ui.loja === 'Todos' || x.loja === ui.loja;
const pedidos = () => get().pedidosFolga || [];
export const pedidosPendentes = () => pedidos().filter((x) => x.status === 'pendente').length;
const fimDe = (x) => (x.ate && x.ate > x.data ? x.ate : x.data);
const cobre = (x, d) => x.data <= d && d <= fimDe(x);
const ehFolgaAprovada = (x) => x.status === 'aprovado' && !ehPonto(x.tipo);
const periodo = (x) => (x.ate && x.ate > x.data ? br(x.data) + ' a ' + br(x.ate) : DOW_FULL[dow(x.data)].slice(0, 3) + ', ' + br(x.data));
const detalhe = (x) => [x.hora ? (x.tipo === 'Sair mais cedo' ? 'sai às ' : x.tipo === 'Atraso' ? 'chegou às ' : 'chega às ') + x.hora : '', x.horas ? x.horas + ' de BH' : '', x.motivo].filter(Boolean).join(' · ');
// quantos já estão de folga aprovada naquele dia, na mesma loja (sem contar o próprio pedido)
const deFolgaNoDia = (x) => { const outros = pedidos().filter((y) => y.id !== x.id && y.loja === x.loja && ehFolgaAprovada(y)); let n = 0; for (let d = x.data; d <= fimDe(x); d = addDays(d, 1)) n = Math.max(n, outros.filter((y) => cobre(y, d)).length); return n; };

function linha(x, acoes) {
  const [stTxt, stCor] = ST[x.status] || ST.pendente;
  const choque = x.status === 'pendente' && !ehPonto(x.tipo) ? deFolgaNoDia(x) : 0;
  return `<div class="tl tl-link" data-a="abrir" data-id="${x.id}"><span class="dot" style="background:${stCor};margin:0 4px"></span>
    <button class="tl-t" data-a="abrir" data-id="${x.id}">${esc(nomeDe(x))} · ${esc(x.tipo)}<span class="tl-m">${esc([periodo(x), ui.loja === 'Todos' ? x.loja : '', detalhe(x)].filter(Boolean).join(' · '))}${choque ? ` · <b style="color:var(--amber)">⚠ ${choque} já de folga no dia</b>` : ''}</span></button>
    ${acoes && x.status === 'pendente' ? `<button class="pill fg-ok" data-a="aprovar" data-id="${x.id}">Aprovar</button><button class="pill" data-a="negar" data-id="${x.id}">Negar</button>` : `<span class="tl-d" style="color:${stCor}">${stTxt}</span>`}</div>`;
}

// ---------- Domingos do mês ----------
const domingosDo = (mk) => { const out = []; for (let i = 1; i <= monthLen(mk); i++) { const d = mk + '-' + String(i).padStart(2, '0'); if (dow(d) === 6) out.push(d); } return out; };
// valor da célula: o que você marcou; se não marcou e há folga aprovada naquele domingo, conta como folga
function celula(pid, d) {
  const m = ((get().domingos || {})[d] || {})[pid];
  if (m) return { v: m, auto: false };
  if (pedidos().some((x) => x.pessoaId === pid && ehFolgaAprovada(x) && cobre(x, d))) return { v: 'F', auto: true };
  return { v: '', auto: false };
}

function domingosHTML() {
  const mk = ui.mes;
  const doms = domingosDo(mk);
  const lojas = ui.loja === 'Todos' ? LOJAS : [ui.loja];
  const tabela = (l) => {
    const gente = (get().team[l] || []);
    if (!gente.length) return `<div class="fb-g"><span>${esc(l)}</span></div><div class="empty">Ninguém cadastrado na equipe desta loja (cadastre em Pessoas).</div>`;
    const linhas = gente.map((p) => {
      let folgas = 0, marcados = 0;
      const cels = doms.map((d) => {
        const c = celula(p.id, d);
        if (c.v) marcados++;
        if (c.v === 'F') folgas++;
        // 3º domingo seguido trabalhando (contando o mês anterior): alerta
        const seguido = c.v === 'T' && celula(p.id, addDays(d, -7)).v === 'T' && celula(p.id, addDays(d, -14)).v === 'T';
        return `<td><button class="fg-c ${c.v === 'T' ? 'trab' : c.v === 'F' ? 'folga' : ''} ${c.auto ? 'auto' : ''}" data-a="dom" data-d="${d}" data-p="${p.id}" title="${c.auto ? 'Folga aprovada em pedido' : 'Clique: trabalha → folga → limpar'}${seguido ? ' · 3º domingo seguido trabalhando' : ''}">${c.v === 'T' ? 'Trabalha' : c.v === 'F' ? 'Folga' : '—'}${seguido ? ' ⚠' : ''}</button></td>`;
      }).join('');
      const alerta = marcados === doms.length && !folgas;
      return `<tr><th scope="row"><span class="fg-n">${esc(p.n)}</span>${p.f ? `<span class="tiny">${esc(p.f)}</span>` : ''}</th>${cels}<td class="fg-tot ${alerta ? 'late' : ''}" title="${alerta ? 'Sem domingo de folga no mês' : ''}">${folgas}${alerta ? ' ⚠' : ''}</td></tr>`;
    }).join('');
    const rodape = doms.map((d) => { const n = gente.filter((p) => celula(p.id, d).v === 'T').length; return `<td class="tiny">${n} trab.</td>`; }).join('');
    return `${lojas.length > 1 ? `<div class="fb-g"><span>${esc(l)}</span></div>` : ''}
      <div class="fg-wrap"><table class="fg-tab"><thead><tr><th>Funcionário</th>${doms.map((d) => `<th>Dom ${br(d)}</th>`).join('')}<th title="Domingos de folga no mês">Folgas</th></tr></thead>
      <tbody>${linhas}</tbody><tfoot><tr><th class="tiny">Trabalhando</th>${rodape}<td></td></tr></tfoot></table></div>`;
  };
  return `<section class="card"><div class="card-h"><span class="t">Domingos de ${monthName(mk).toLowerCase()}</span><span class="grow"></span>
      <button class="ibtn" data-a="mes" data-v="-1" aria-label="Mês anterior">${icon('back', 16)}</button><span class="small">${monthName(mk)} ${mk.slice(0, 4)}</span><button class="ibtn" data-a="mes" data-v="1" aria-label="Próximo mês">${icon('next', 16)}</button>
      <button class="pill" data-a="copiarDom">${icon('text', 12)} Copiar</button></div>
    ${lojas.map(tabela).join('')}
    <div class="tiny mt8">Clique na célula: <b>Trabalha</b> → <b>Folga</b> → limpar. Folga aprovada num pedido aparece sozinha (tracejada). ⚠ marca o 3º domingo seguido trabalhando e quem ficou sem domingo de folga no mês. “Copiar” gera a escala para mandar no WhatsApp.</div></section>`;
}

function copiarDomingos() {
  const doms = domingosDo(ui.mes);
  const lojas = ui.loja === 'Todos' ? LOJAS : [ui.loja];
  const txt = lojas.map((l) => {
    const gente = get().team[l] || [];
    return `*Domingos de ${monthName(ui.mes).toLowerCase()} · ${l}*\n` + doms.map((d) => {
      const t = gente.filter((p) => celula(p.id, d).v === 'T').map((p) => p.n), f = gente.filter((p) => celula(p.id, d).v === 'F').map((p) => p.n);
      return `Dom ${br(d)} — Trabalham: ${t.join(', ') || '—'}${f.length ? ' · Folga: ' + f.join(', ') : ''}`;
    }).join('\n');
  }).join('\n\n');
  navigator.clipboard.writeText(txt).then(() => toast('Escala dos domingos copiada'), () => toast('Não consegui copiar'));
}

// ---------- Tela ----------
export function render() {
  const todos = pedidos().filter(naLoja);
  const t = today();
  const folgasP = todos.filter((x) => !ehPonto(x.tipo));
  const pend = folgasP.filter((x) => x.status === 'pendente').sort((a, b) => a.data.localeCompare(b.data));
  const prox = folgasP.filter((x) => x.status === 'aprovado' && fimDe(x) >= t).sort((a, b) => a.data.localeCompare(b.data));
  const hist = folgasP.filter((x) => !pend.includes(x) && !prox.includes(x)).sort((a, b) => b.data.localeCompare(a.data));
  const ponto = todos.filter((x) => ehPonto(x.tipo));
  const pontoMes = ponto.filter((x) => monthKey(x.data) === ui.mes).sort((a, b) => b.data.localeCompare(a.data));
  const pontoPend = ponto.filter((x) => x.status === 'pendente').sort((a, b) => a.data.localeCompare(b.data));
  // resumo do mês por pessoa: atrasos, faltas, chegadas tarde / saídas cedo
  const porPessoa = {};
  for (const x of pontoMes) { const k = nomeDe(x); porPessoa[k] = porPessoa[k] || { Atraso: 0, Falta: 0, out: 0 }; if (OCORRENCIA.includes(x.tipo)) porPessoa[k][x.tipo]++; else porPessoa[k].out++; }
  const nPend = (l) => pedidos().filter((x) => x.status === 'pendente' && (l === 'Todos' || x.loja === l)).length;

  const abas = [['pedidos', 'Pedidos de folga', pend.length], ['ponto', 'Pontualidade', pontoPend.length], ['domingos', 'Domingos do mês', 0]];
  let corpo;
  if (ui.aba === 'domingos') corpo = domingosHTML();
  else if (ui.aba === 'ponto') {
    corpo = `<section class="card"><div class="card-h"><span class="t">Pontualidade · ${monthName(ui.mes).toLowerCase()}</span><span class="grow"></span>
        <button class="ibtn" data-a="mes" data-v="-1" aria-label="Mês anterior">${icon('back', 16)}</button><button class="ibtn" data-a="mes" data-v="1" aria-label="Próximo mês">${icon('next', 16)}</button>
        <button class="btn primary" data-a="novo" data-v="ponto">${icon('plus', 15)} Registrar</button></div>
      ${Object.keys(porPessoa).length ? `<div class="fg-res">${Object.entries(porPessoa).sort((a, b) => (b[1].Atraso + b[1].Falta) - (a[1].Atraso + a[1].Falta)).map(([n, c]) => `<span class="fg-chip"><b>${esc(n)}</b>${c.Atraso ? ` <span style="color:var(--amber)">${c.Atraso} atraso${c.Atraso > 1 ? 's' : ''}</span>` : ''}${c.Falta ? ` <span style="color:var(--red)">${c.Falta} falta${c.Falta > 1 ? 's' : ''}</span>` : ''}${c.out ? ` <span class="small">${c.out} combinado${c.out > 1 ? 's' : ''}</span>` : ''}</span>`).join('')}</div>` : ''}
      ${pontoPend.length ? `<div class="fb-g"><span>Pedidos para responder · ${pontoPend.length}</span></div><div class="tlist">${pontoPend.map((x) => linha(x, true)).join('')}</div>` : ''}
      <div class="fb-g"><span>No mês</span></div>
      <div class="tlist">${pontoMes.filter((x) => x.status !== 'pendente').map((x) => linha(x)).join('') || '<div class="empty">Nada registrado neste mês.</div>'}</div>
      <div class="tiny mt8">Pedidos de chegar mais tarde ou sair mais cedo pedem aprovação. Atrasos e faltas são só registro, para acompanhar a pontualidade de cada um.</div></section>`;
  } else {
    corpo = `<section class="card"><div class="card-h"><span class="t">Para responder ${pend.length ? `<span class="cnt">${pend.length}</span>` : ''}</span><button class="btn primary" data-a="novo" data-v="folga">${icon('plus', 15)} Novo pedido</button></div>
        <div class="tlist">${pend.map((x) => linha(x, true)).join('') || '<div class="empty">Nenhum pedido esperando resposta.</div>'}</div></section>
      <section class="card"><div class="card-h"><span class="t">Folgas aprovadas · próximas ${prox.length ? `<span class="small">· ${prox.length}</span>` : ''}</span></div>
        <div class="tlist">${prox.map((x) => linha(x)).join('') || '<div class="empty">Nenhuma folga aprovada pela frente.</div>'}</div>
        ${hist.length ? `<button class="tl-sec" data-a="hist" aria-expanded="${ui.hist}">${icon(ui.hist ? 'chev' : 'next', 14)} Histórico · ${hist.length}</button>${ui.hist ? `<div class="tlist">${hist.map((x) => linha(x)).join('')}</div>` : ''}` : ''}
        <div class="tiny mt8">Folga, banco de horas (BH), compromisso, consulta ou troca de folga. Ao aprovar, aparece um aviso se outra pessoa da loja já estiver de folga no mesmo dia.</div></section>`;
  }

  return {
    html: `${header('Folgas', 'Pedidos de folga, pontualidade e domingos da equipe')}
      ${lojaTabs(LOJAS, ui.loja, nPend, 'loja')}
      <div class="seg mb8 fg-abas" role="group" aria-label="Folgas">${abas.map(([k, l, n]) => `<button class="${ui.aba === k ? 'on' : ''}" data-a="aba" data-v="${k}" aria-pressed="${ui.aba === k}">${l}${n ? ` <em class="at-n">${n}</em>` : ''}</button>`).join('')}</div>
      ${corpo}`,
    on: {
      loja: (d) => { ui.loja = d.v; refresh(); },
      aba: (d) => { ui.aba = d.v; refresh(); },
      mes: (d) => { ui.mes = addMonths(ui.mes, Number(d.v)); refresh(); },
      hist: () => { ui.hist = !ui.hist; refresh(); },
      novo: (d) => abrirPedido(null, d.v),
      abrir: (d) => abrirPedido(d.id),
      aprovar: (d) => responder(d.id, 'aprovado'),
      negar: (d) => responder(d.id, 'negado'),
      dom: (d) => update((s) => { s.domingos = s.domingos || {}; const dia = (s.domingos[d.d] = s.domingos[d.d] || {}); const v = dia[d.p] || ''; const prox = v === '' ? 'T' : v === 'T' ? 'F' : ''; if (prox) dia[d.p] = prox; else delete dia[d.p]; }),
      copiarDom: () => copiarDomingos(),
      menu: (alvo) => {
        const row = alvo.closest('.tl-link'); const id = row && row.dataset.id; const x = id && pedidos().find((y) => y.id === id); if (!x) return null;
        return [{ label: 'Abrir', icone: 'pencil', fn: () => abrirPedido(id) },
          ...(x.status === 'pendente' ? [{ label: 'Aprovar', icone: 'check', fn: () => responder(id, 'aprovado') }, { label: 'Negar', icone: 'x', fn: () => responder(id, 'negado') }] : []), '-',
          { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('folga-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.pedidosFolga = s.pedidosFolga.filter((y) => y.id !== id); }), 'Pedido excluído') }];
      }
    }
  };
}

function responder(id, status) {
  update((s) => { const x = s.pedidosFolga.find((y) => y.id === id); if (x) { x.status = status; x.respondidoEm = today(); } });
  toast(status === 'aprovado' ? 'Pedido aprovado' : 'Pedido negado');
}

// ---------- Novo pedido / editar ----------
function abrirPedido(id, cat = 'folga') {
  const ex = id ? pedidos().find((x) => x.id === id) : null;
  const d = ex ? { ...ex } : { pessoaId: '', loja: ui.loja !== 'Todos' ? ui.loja : LOJAS[0], tipo: cat === 'ponto' ? 'Atraso' : 'Folga', data: cat === 'ponto' ? today() : addDays(today(), 1), ate: '', hora: '', horas: '', motivo: '', status: '' };
  openSheet(() => {
    const gente = get().team[d.loja] || [];
    const ponto = ehPonto(d.tipo);
    const ocorr = OCORRENCIA.includes(d.tipo);
    const st = d.status || (ocorr ? 'registrado' : 'pendente');
    return {
      html: `<div class="sheet-t">${ex ? 'Pedido' : ponto ? 'Pontualidade' : 'Novo pedido de folga'}</div>
        <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja, 'pLoja')}</div>
        <div class="field"><span class="lbl">Quem</span>${gente.length ? chips(gente.map((p) => ({ v: p.id, label: p.n, on: d.pessoaId === p.id })), 'pPessoa') : '<div class="tiny">Ninguém cadastrado nesta loja (cadastre a equipe em Pessoas).</div>'}</div>
        <div class="field"><span class="lbl">Tipo</span>${chips(TIPOS_FOLGA.map((t) => ({ v: t, label: t, on: d.tipo === t })), 'pTipo')}
          <div class="tiny mt8">Pontualidade</div>${chips(TIPOS_PONTO.map((t) => ({ v: t, label: t, on: d.tipo === t })), 'pTipo')}</div>
        <div class="grid2"><div class="field"><label for="fg-d">${ponto ? 'Dia' : 'Dia da folga'}</label><input id="fg-d" type="date" data-in="pData" value="${d.data}"></div>
          ${ponto ? `<div class="field"><label for="fg-h">${d.tipo === 'Sair mais cedo' ? 'Sai às' : d.tipo === 'Atraso' ? 'Chegou às' : d.tipo === 'Falta' ? 'Horário (opcional)' : 'Chega às'}</label><input id="fg-h" type="time" data-in="pHora" value="${esc(d.hora || '')}"></div>`
            : `<div class="field"><label for="fg-a">Até (opcional)</label><input id="fg-a" type="date" data-in="pAte" value="${esc(d.ate || '')}" min="${d.data}"></div>`}</div>
        ${d.tipo === 'Banco de horas (BH)' ? `<div class="field"><label for="fg-bh">Horas do banco</label><input id="fg-bh" data-in="pHoras" value="${esc(d.horas || '')}" placeholder="Ex.: 8h ou 4h30" maxlength="20"></div>` : ''}
        <div class="field"><label for="fg-m">${ocorr ? 'Justificativa' : 'Motivo'}</label><input id="fg-m" data-in="pMotivo" value="${esc(d.motivo || '')}" placeholder="${ocorr ? 'Ex.: ônibus atrasou, atestado…' : 'Ex.: consulta médica, casamento, curso…'}" maxlength="160"></div>
        ${ocorr ? '' : `<div class="field"><span class="lbl">Situação</span>${chips(['pendente', 'aprovado', 'negado'].map((k) => ({ v: k, label: ST[k][0], on: st === k })), 'pSt')}</div>`}
        <div class="actions">${ex ? '<button class="btn danger" data-a="pDel" style="margin-right:auto">Excluir</button>' : ''}<button class="btn" data-a="cancel">Cancelar</button><button class="btn primary" data-a="pSalvar">Salvar</button></div>`,
      on: {
        pLoja: (x) => { if (d.loja !== x.v) d.pessoaId = ''; d.loja = x.v; renderSheet(); },
        pPessoa: (x) => { d.pessoaId = x.v; renderSheet(); },
        pTipo: (x) => { const eraOc = OCORRENCIA.includes(d.tipo); d.tipo = x.v; if (OCORRENCIA.includes(x.v)) d.status = 'registrado'; else if (eraOc || d.status === 'registrado') d.status = 'pendente'; renderSheet(); },
        pData: (v) => { d.data = v; },
        pAte: (v) => { d.ate = v; },
        pHora: (v) => { d.hora = v; },
        pHoras: (v) => { d.horas = v; },
        pMotivo: (v) => { d.motivo = v; },
        pSt: (x) => { d.status = x.v; renderSheet(); },
        cancel: () => closeSheet(),
        pDel: () => { if (!confirm('Excluir este pedido?')) return; update((s) => { s.pedidosFolga = s.pedidosFolga.filter((y) => y.id !== id); }); closeSheet(); toast('Pedido excluído'); },
        pSalvar: () => {
          if (!d.pessoaId) { toast('Escolha quem pediu'); return; }
          if (!d.data) { toast('Escolha o dia'); return; }
          const p = pessoa(d.pessoaId);
          const ponto2 = ehPonto(d.tipo);
          const dados = { pessoaId: d.pessoaId, nome: p ? p.n : d.nome || '', loja: d.loja, tipo: d.tipo, data: d.data, ate: !ponto2 && d.ate > d.data ? d.ate : '', hora: ponto2 ? d.hora || '' : '', horas: d.tipo === 'Banco de horas (BH)' ? String(d.horas || '').trim() : '', motivo: String(d.motivo || '').trim(), status: OCORRENCIA.includes(d.tipo) ? 'registrado' : d.status && d.status !== 'registrado' ? d.status : 'pendente' };
          update((s) => {
            s.pedidosFolga = s.pedidosFolga || [];
            if (ex) { const y = s.pedidosFolga.find((z) => z.id === id); if (y.status !== dados.status && dados.status !== 'pendente') dados.respondidoEm = today(); Object.assign(y, dados); }
            else s.pedidosFolga.push({ ...dados, id: uid(), criado: today(), respondidoEm: dados.status === 'aprovado' || dados.status === 'negado' ? today() : '' });
          });
          closeSheet(); toast(ex ? 'Salvo' : OCORRENCIA.includes(d.tipo) ? d.tipo + ' registrado' : 'Pedido registrado');
        }
      }
    };
  });
}
