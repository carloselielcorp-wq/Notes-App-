// Feedbacks do mês (um por pessoa da equipe). Aparece como um cartão dentro da aba Pessoas.
import { get, update, LOJAS } from '../store.js';
import { icon, chips, openSheet, closeSheet, renderSheet, toast, refresh, comDesfazer } from '../ui.js';
import { fbKey, fbPending, addLog, removeLog, statusEquipe, elegivel } from '../logic.js';
import { today, esc, uid, monthKey, monthName, br } from '../util.js';
import { pautasDe, abrirPauta } from './atas.js';
import { abrirFicha, registrarFeedback, desfazerFeedback, historicoFeedbacks, desligar, alinhamentosNoMes } from './equipe.js';

let verFeitos = false, verFora = false;
const linhaFb = (s, p, v) => {
  const np = v ? 0 : alinhamentosNoMes(p.id);
  return `<div class="tl ${v ? 'done' : ''}">
  <button class="tl-ck" data-a="fb" data-id="${p.id}" style="--c:var(--accent)" aria-pressed="${!!v}" aria-label="${v ? 'Desmarcar' : 'Marcar'} feedback de ${esc(p.n)}">${v ? icon('check', 12, 'stroke-width="3"') : ''}</button>
  <button class="tl-t fb-nome" data-a="ficha" data-id="${p.id}" title="Ver a ficha de ${esc(p.n)}">${esc(p.n)}<span class="tl-m">${esc(p.f)}</span></button>
  ${v ? `<span class="tl-d">Feito ${br(v)}</span>` : `<button class="pill ${np ? 'fb-tem' : 'fb-sem'}" data-a="fbPautas" data-id="${p.id}" title="${np ? 'Pautas para conversar no feedback' : 'Anotar algo para conversar no feedback'}">${icon('flag', 12)} ${np ? np + (np === 1 ? ' pauta/alinhamento' : ' pautas/alinhamentos') : 'Pauta'}</button>`}</div>`;
};

// Pendentes ficam na lista de cada loja; os feitos saem dela e vão para "Feitos no mês" (recolhido).
export function fbCard(tab) {
  const s = get();
  const lojas = tab === 'Todos' ? LOJAS : [tab];
  const pend = fbPending(tab === 'Todos' ? null : tab);
  const feitos = [], fora = [];
  const grupos = lojas.map((l) => {
    const team = s.team[l] || [];
    team.filter((p) => !elegivel(p)).forEach((p) => fora.push({ p, l }));
    const falta = team.filter((p) => elegivel(p) && !s.fb[fbKey(p.id)]);
    team.filter((p) => elegivel(p) && s.fb[fbKey(p.id)]).forEach((p) => feitos.push({ p, l, v: s.fb[fbKey(p.id)] }));
    return `<div class="fb-g"><span>${esc(l)} · ${falta.length} pendente${falta.length === 1 ? '' : 's'}</span><button class="pill" data-a="team" data-l="${esc(l)}">${icon('gear', 13)} Editar equipe</button></div>
      <div class="tlist">${falta.map((p) => linhaFb(s, p, '')).join('') || `<div class="empty">${team.length ? 'Todos os feedbacks desta loja feitos ✓' : 'Nenhum colaborador cadastrado.'}</div>`}</div>`;
  }).join('');
  feitos.sort((a, b) => b.v.localeCompare(a.v));
  return `<section class="card" id="sec-fb">
    <div class="card-h"><span class="t">Feedbacks de ${monthName(monthKey(today())).toLowerCase()}</span>
      ${pend ? `<span class="cnt">${pend}</span>` : `<span class="small green">${icon('check', 14)} em dia</span>`}<button class="pill" data-a="fbHistorico">${icon('clock', 13)} Histórico</button></div>
    ${grupos}
    ${feitos.length ? `<button class="tl-sec" data-a="fbFeitos" aria-expanded="${verFeitos}">${icon(verFeitos ? 'chev' : 'next', 14)} ✓ Feitos no mês · ${feitos.length}</button>
      ${verFeitos ? `<div class="tlist">${feitos.map((f) => linhaFb(s, f.p, f.v).replace('<span class="tl-m">', `<span class="tl-m">${tab === 'Todos' ? esc(f.l) + ' · ' : ''}`)).join('')}</div>` : ''}` : ''}
    ${fora.length ? `<button class="tl-sec" data-a="fbFora" aria-expanded="${verFora}">${icon(verFora ? 'chev' : 'next', 14)} Fora dos feedbacks · ${fora.length} <span class="tiny">(não elegíveis ou em experiência)</span></button>
      ${verFora ? `<div class="tlist">${fora.map((f) => { const st = statusEquipe(f.p); return `<div class="tl"><span class="dot" style="background:${st.k === 'exp' ? 'var(--amber)' : 'var(--line-2)'};margin:0 4px"></span><span class="tl-t">${esc(f.p.n)}<span class="tl-m">${esc([f.p.f, tab === 'Todos' ? f.l : ''].filter(Boolean).join(' · '))}</span></span><span class="tl-d">${esc(st.txt)}</span></div>`; }).join('')}</div>` : ''}` : ''}
    <div class="tiny mt8">Um feedback por pessoa elegível no mês (quem está em experiência ou foi marcado como não elegível não conta). Clique no nome para ver a ficha (pautas, últimos feedbacks, advertências, atas). Marque a caixa quando fizer: você registra como foi, o que conversaram e os combinados.</div>
  </section>`;
}

export const fbOn = {
  fb: (d) => {
    const s = get();
    if (s.fb[fbKey(d.id)]) { desfazerFeedback(d.id); return; }
    registrarFeedback(d.id);
  },
  ficha: (d) => abrirFicha(d.id),
  fbHistorico: () => historicoFeedbacks(),
  fbFeitos: () => { verFeitos = !verFeitos; refresh(); },
  fbFora: () => { verFora = !verFora; refresh(); },
  fbPautas: (d) => { if (pautasDe(d.id).length) verPautas(d.id); else abrirPauta(null, { pessoaId: d.id }); },
  team: (d) => openTeam(d.l)
};
// pautas anotadas para uma pessoa (dá para abrir cada uma ou anotar outra)
function verPautas(pid) {
  const p = Object.values(get().team).flat().find((x) => x.id === pid);
  openSheet(() => {
    const ps = pautasDe(pid);
    return {
      html: `<div class="sheet-t">Pautas · ${esc(p ? p.n : '')}</div>
        <div class="small mb8">Para conversar no próximo feedback. Ao marcar o feedback, você confere o que foi conversado.</div>
        <div class="tlist">${ps.map((x) => `<button class="tl tl-link" data-a="abrirP" data-id="${x.id}" style="width:100%"><span class="tl-t">${esc(x.texto)}<span class="tl-m">desde ${br(x.criado)}</span></span></button>`).join('') || '<div class="empty">Nenhuma pauta.</div>'}</div>
        <div class="actions"><button class="btn" data-a="fechar">Fechar</button><span class="grow"></span><button class="btn primary" data-a="nova">${icon('plus', 14)} Nova pauta</button></div>`,
      on: { abrirP: (x) => abrirPauta(x.id), nova: () => abrirPauta(null, { pessoaId: pid }), fechar: () => closeSheet() }
    };
  });
}

function openTeam(loja) {
  const st = { name: '', role: get().roles[0] || '', newRole: '', roles: false, edit: '' };
  openSheet(() => {
    const s = get();
    const team = s.team[loja] || [];
    const ed = st.edit && team.find((p) => p.id === st.edit);
    const linhaP = (p) => { const sx = statusEquipe(p); return `<div class="item"><div class="main"><div class="ttl">${esc(p.n)}</div><div class="meta">${esc(p.f)} · <span class="eleg-${sx.k}">${esc(sx.txt)}</span></div></div><button class="pill" data-a="editP" data-id="${p.id}">${icon('pencil', 12)} Elegibilidade</button><button class="ibtn" data-a="rm" data-id="${p.id}" aria-label="${esc(p.n)} saiu da equipe" title="Saiu da equipe (o histórico fica guardado)">×</button></div>`; };
    if (ed) {
      return {
        html: `<div class="sheet-t">${esc(ed.n)} · elegibilidade</div>
          <div class="field"><span class="lbl">Feedback</span>${chips([{ v: 'sim', label: 'Elegível', on: ed.eleg !== 'nao' }, { v: 'nao', label: 'Não elegível', on: ed.eleg === 'nao', danger: true }], 'eleg')}</div>
          ${ed.eleg === 'nao' ? `<div class="field"><input data-in="motivo" value="${esc(ed.motivoEleg || '')}" placeholder="Motivo (opcional) · ex.: afastado, aviso prévio" maxlength="80"></div>` : ''}
          <div class="field"><label for="tm-adm">Data de admissão (opcional)</label><input id="tm-adm" type="date" data-ch="adm" value="${esc(ed.adm || '')}" style="width:190px">
            <div class="tiny mt8">Nos primeiros 90 dias (experiência) a pessoa não entra nos feedbacks; depois, entra sozinha.${ed.adm ? ' Situação hoje: <b>' + esc(statusEquipe(ed).txt) + '</b>.' : ''}</div></div>
          <div class="actions"><span class="grow"></span><button class="btn primary" data-a="voltar">Pronto</button></div>`,
        on: {
          eleg: (x) => { update((s2) => { const y = s2.team[loja].find((z) => z.id === ed.id); y.eleg = x.v; if (x.v !== 'nao') y.motivoEleg = ''; }); renderSheet(); },
          motivo: (v) => { const y = get().team[loja].find((z) => z.id === ed.id); if (y) y.motivoEleg = v; },
          adm: (v) => { update((s2) => { s2.team[loja].find((z) => z.id === ed.id).adm = v; }); renderSheet(); },
          voltar: () => { update(() => {}); st.edit = ''; renderSheet(); }
        }
      };
    }
    return {
      html: `<div class="sheet-t">Equipe · ${esc(loja)}</div>
        ${team.map(linhaP).join('') || '<div class="empty">Ninguém ainda.</div>'}
        <div class="lbl mt12">Adicionar pessoa</div>
        <div class="field"><input id="tm-n" data-in="name" data-enter="add" value="${esc(st.name)}" placeholder="Nome" maxlength="60"></div>
        <div class="field">${chips(s.roles.map((r) => ({ v: r, label: r, on: st.role === r, danger: st.roles, x: st.roles })), st.roles ? 'rmRole' : 'role')}</div>
        <div class="row mb8"><button class="pill" data-a="rolesToggle">${st.roles ? 'Pronto' : 'Editar funções'}</button></div>
        ${st.roles ? `<div class="row"><input data-in="newRole" data-enter="addRole" value="${esc(st.newRole)}" placeholder="Nova função"><button class="btn" data-a="addRole">Criar</button></div>` : ''}
        <div class="actions"><button class="btn" data-a="close">Fechar</button><button class="btn primary" data-a="add">Adicionar</button></div>`,
      on: {
        name: (v) => { st.name = v; },
        newRole: (v) => { st.newRole = v; },
        role: (x) => { st.role = x.v; renderSheet(); },
        rolesToggle: () => { st.roles = !st.roles; renderSheet(); },
        addRole: () => { const r = st.newRole.trim(); if (!r) return; update((s2) => { if (!s2.roles.includes(r)) s2.roles.push(r); }); st.role = r; st.newRole = ''; },
        rmRole: (x) => { if (confirm('Remover a função "' + x.v + '"? Quem já tem essa função continua com ela.')) update((s2) => { s2.roles = s2.roles.filter((r) => r !== x.v); }); },
        editP: (x) => { st.edit = x.id; renderSheet(); },
        rm: (x) => desligar(x.id, loja, () => openTeam(loja)),
        add: () => {
          const n = st.name.trim();
          if (!n) { toast('Escreva o nome'); return; }
          update((s2) => { s2.team[loja].push({ id: uid(), n, f: st.role || 'Colaborador' }); });
          st.name = '';
          toast(n + ' adicionado(a)');
          setTimeout(() => document.getElementById('tm-n')?.focus(), 30);
        },
        close: () => closeSheet()
      }
    };
  });
}
