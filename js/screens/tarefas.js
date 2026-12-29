import { get, update, exportJSON, importJSON, addSample, resetAll, LOJAS } from '../store.js';
import { header, icon, tabs, chips, sw, refresh, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { allCats, catOf } from '../ai.js';
import { diaSemanal, remarcarSemanal } from '../logic.js';
import { esc, uid, DOW_SHORT, DOW_FULL, today } from '../util.js';
import { APP_VERSION } from '../version.js';
import { modoComputador, statusComputador } from '../computador.js';
import { nuvemAtiva, statusNuvem, entrar, escolher, sair, reconectar, sincronizarAgora, SQL_NUVEM, NUVEM_PADRAO } from '../nuvem.js';
import { enviarAnexosParaNuvem } from '../anexos.js';
import { pastaSuportada, statusPasta, conectarPasta, reativarPasta, salvarAgora, carregarDaPasta, desconectarPasta } from '../pasta.js';

const ui = { tab: 'daily' };
const KIND = { daily: 'Diárias', weekly: 'Semanais', monthly: 'Mensais' };
const UMA = { daily: 'diária', weekly: 'semanal', monthly: 'mensal' };

export const mdayLabel = (m) => (m === 'last' ? 'Último dia do mês' : m === 'lastfri' ? 'Última sexta-feira do mês' : 'Dia ' + m);
function recMeta(r) {
  const p = [];
  if (r.kind === 'daily') p.push(r.days.every(Boolean) ? 'Todos os dias' : r.days.map((on, i) => (on ? DOW_SHORT[i] : '')).filter(Boolean).join(', '));
  if (r.kind === 'weekly') p.push(r.flex ? 'Qualquer dia da semana' : 'Toda ' + DOW_FULL[r.wday]);
  if (r.kind === 'monthly') p.push(mdayLabel(r.mday));
  if (r.time) p.push(r.time);
  if (r.imp) p.push('aviso');
  if (r.cal) p.push('na Agenda');
  return p.join(' · ');
}

// ---------- Nuvem: computador e celular com os mesmos dados ----------
const nv = { url: '', chave: '', email: '', senha: '', enviando: false, msg: '' };
function nuvemCard() {
  const st = statusNuvem();
  const head = `<section class="card" id="sec-nuvem"><div class="card-h"><span class="t">${icon('cloud', 16)} Sincronizar na nuvem</span><span class="grow"></span><button class="lnk tiny" data-a="nvPasso">Passo a passo</button></div>`;
  if (nuvemAtiva() && st.relogar) {
    return `${head}<div class="small mb8" style="line-height:1.5;color:var(--red)">⚠ ${esc(st.erro)}</div>
      <div class="tiny mb8">Conta: ${esc(st.email)}${st.pendente ? ' · há mudanças deste aparelho esperando para subir' : ''}</div>
      <div class="field"><label for="nv-s">Senha</label><input id="nv-s" type="password" data-in="nvSenha" data-enter="nvReconectar" autocomplete="current-password"></div>
      <div class="grid2"><button class="btn primary" data-a="nvReconectar" ${nv.enviando ? 'disabled' : ''}>${nv.enviando ? 'Conectando…' : 'Reconectar'}</button><button class="btn" data-a="nvSair">Sair da nuvem</button></div></section>`;
  }
  if (nuvemAtiva()) {
    const txt = st.estado === 'ok' ? `✓ Sincronizado${st.ultimo ? ' às ' + esc(st.ultimo) : ''}` : st.estado === 'offline' ? '⚠ Sem internet: as mudanças ficam guardadas e sobem quando a conexão voltar' : st.estado === 'erro' ? '⚠ ' + esc(st.erro) : 'Conectando…';
    return `${head}<div class="small mb8" style="line-height:1.5">${txt}<br><span class="tiny">Conta: ${esc(st.email)} · versão ${st.versao}${st.pendente ? ' · mudanças deste aparelho aguardando envio' : ''} · as mudanças aparecem nos outros aparelhos em poucos segundos.</span></div>
      <div class="grid2 mb8"><button class="btn" data-a="nvAgora">Sincronizar agora</button><button class="btn" data-a="nvSair">Sair da nuvem</button></div>
      ${modoComputador() ? `<button class="btn block" data-a="nvAnexos" ${nv.enviando ? 'disabled' : ''}>${nv.enviando ? esc(nv.msg || 'Enviando…') : 'Enviar anexos deste computador para a nuvem'}</button>
      <div class="tiny mt8">Use uma vez, para as fotos e documentos antigos aparecerem no celular. Os novos já sobem sozinhos.</div>` : ''}</section>`;
  }
  const v = (k) => esc(nv[k] || st[k] || (k === 'url' ? NUVEM_PADRAO.url : NUVEM_PADRAO.chave));
  const campos = `<div class="field"><label for="nv-u">Endereço do projeto (Project URL)</label><input id="nv-u" data-in="nvUrl" value="${v('url')}" placeholder="https://xxxx.supabase.co" autocomplete="off" spellcheck="false"></div>
    <div class="field"><label for="nv-k">Chave anon (public)</label><input id="nv-k" data-in="nvChave" value="${v('chave')}" placeholder="eyJhbGciOi…" autocomplete="off" spellcheck="false"></div>`;
  return `${head}<div class="small mb8" style="line-height:1.5">Deixa este aparelho, o computador e o iPhone com os mesmos dados, em poucos segundos. ${NUVEM_PADRAO.url ? 'É só digitar o <b>e-mail e a senha</b> que você criou no Supabase e clicar em <b>Entrar</b>. Use os mesmos em todos os aparelhos.' : `Usa um projeto gratuito no <b>Supabase</b>, criado por você (veja o <button class="lnk" data-a="nvPasso">passo a passo</button>).`}</div>
    ${NUVEM_PADRAO.url ? `<details class="mb8"><summary class="tiny">Projeto da nuvem (já preenchido)</summary>${campos}</details>` : campos}
    <div class="grid2"><div class="field"><label for="nv-e">E-mail</label><input id="nv-e" type="email" data-in="nvEmail" value="${esc(nv.email)}" autocomplete="username"></div>
      <div class="field"><label for="nv-s">Senha</label><input id="nv-s" type="password" data-in="nvSenha" autocomplete="current-password"></div></div>
    ${st.estado === 'erro' && st.erro ? `<div class="tiny mb8" style="color:var(--red)">${esc(st.erro)}</div>` : ''}
    <div class="grid2"><button class="btn primary" data-a="nvEntrar" ${nv.enviando ? 'disabled' : ''}>${nv.enviando ? 'Conectando…' : 'Entrar'}</button><button class="btn" data-a="nvCriar" ${nv.enviando ? 'disabled' : ''}>Criar acesso</button></div>
    <div class="tiny mt8">Use o mesmo e-mail e senha em todos os aparelhos. A senha não fica guardada no app.</div></section>`;
}
function passoAPasso() {
  openSheet(() => ({
    html: `<div class="sheet-t">Nuvem · passo a passo (uma vez)</div>
      <ol class="small nv-passos">
        <li>Entre em <b>supabase.com</b>, crie uma conta gratuita e clique em <b>New project</b> (região: São Paulo). Guarde a senha do banco que ele pede.</li>
        <li>No projeto, abra <b>SQL Editor › New query</b>, cole o script abaixo e clique em <b>Run</b>. Ele cria a tabela dos dados e a pasta das fotos, protegidas para só você ver.</li>
        <li>Em <b>Authentication › Users › Add user › Create new user</b>, crie o seu acesso (e-mail e senha) e marque <b>Auto Confirm User</b>.</li>
        <li>Em <b>Project Settings › API</b> (ou <b>Data API</b>), copie o <b>Project URL</b> e a chave <b>anon public</b> e cole aqui.</li>
        <li>Primeiro no <b>computador</b>: preencha, clique em <b>Entrar</b>. Os dados dele sobem para a nuvem. Depois use “Enviar anexos deste computador para a nuvem”.</li>
        <li>No <b>iPhone</b>: abra o app (link do GitHub Pages › Compartilhar › Adicionar à Tela de Início), vá em Configurações › App, preencha igual e escolha <b>Usar os dados da nuvem</b>.</li>
      </ol>
      <div class="lbl">Script SQL</div>
      <pre class="nv-sql">${esc(SQL_NUVEM)}</pre>
      <div class="actions"><button class="btn" data-a="cancel">Fechar</button><button class="btn primary" data-a="nvCopiarSql">Copiar script</button></div>`,
    on: {
      cancel: () => closeSheet(),
      nvCopiarSql: () => (navigator.clipboard ? navigator.clipboard.writeText(SQL_NUVEM) : Promise.reject()).then(() => toast('Script copiado'), () => prompt('Copie o script:', SQL_NUVEM))
    }
  }));
}
function escolherDados() {
  const s = get();
  const qtd = (x) => (x.todos || []).length + (x.notes || []).length + (x.agenda || []).length + Object.values(x.team || {}).flat().length;
  const local = qtd(s);
  openSheet(() => ({
    html: `<div class="sheet-t">Já existem dados na nuvem</div>
      <div class="small mb8" style="line-height:1.5">Este aparelho tem ${local} itens (tarefas, notas, agenda e equipe). O que fazer?</div>
      <button class="btn block primary mb8" data-a="nvUsarNuvem">Usar os dados da nuvem neste aparelho</button>
      <div class="tiny mb12">Recomendado no iPhone e em aparelhos novos. Os dados deste aparelho são trocados pelos da nuvem.</div>
      <button class="btn block mb8" data-a="nvJuntar">Juntar os dois</button>
      <div class="tiny mb12">Mantém o que existe nos dois lados. Pode repetir itens criados nos dois aparelhos.</div>
      <button class="btn block danger mb8" data-a="nvUsarAparelho">Substituir a nuvem pelos dados deste aparelho</button>
      <div class="tiny">Os outros aparelhos passam a ter os dados deste.</div>`,
    on: {
      nvUsarNuvem: () => fim('nuvem', 'Dados da nuvem carregados'),
      nvJuntar: () => fim('juntar', 'Dados juntados e sincronizados'),
      nvUsarAparelho: () => { if (confirm('Substituir os dados da nuvem pelos deste aparelho?')) fim('aparelho', 'Nuvem atualizada com os dados deste aparelho'); }
    }
  }));
  async function fim(modo, msg) { closeSheet(); try { await escolher(modo); toast(msg); } catch (e) { toast(e.message); } refresh(); }
}
async function conectar(criar) {
  const g = (id) => (document.getElementById(id)?.value || '').trim();
  nv.url = g('nv-u'); nv.chave = g('nv-k'); nv.email = g('nv-e'); nv.senha = document.getElementById('nv-s')?.value || '';
  if (!nv.url || !nv.chave || !nv.email || !nv.senha) { toast('Preencha endereço, chave, e-mail e senha'); return; }
  nv.enviando = true; refresh();
  try {
    const r = await entrar(nv.url, nv.chave, nv.email, nv.senha, criar);
    nv.senha = '';
    if (r === 'enviado') toast('Conectado. Os dados deste aparelho foram para a nuvem.');
    else escolherDados();
  } catch (e) { alert(e.message); }
  nv.enviando = false; nv.senha = ''; refresh();
}

function pastaCard() {
  const head = '<section class="card"><div class="card-h"><span class="t">Pasta de dados</span></div>';
  if (modoComputador()) {
    const c = statusComputador();
    return `${head}<div class="small" style="line-height:1.5">${c.falhou ? '⚠ Não foi possível salvar agora. Feche o app e abra de novo pelo atalho <b>Notes App</b>.' : '✓ App do computador: tudo é salvo sozinho na pasta <b>dados</b> do projeto, com uma cópia por dia em <b>dados/backups</b>.'}</div></section>`;
  }
  if (!pastaSuportada()) {
    return `${head}<div class="small" style="line-height:1.5">Neste aparelho o navegador não grava direto em pastas. Use <b>Exportar</b> e guarde o arquivo na pasta <b>dados/backups</b> do projeto, no computador. No PC (Chrome ou Edge) o app salva lá sozinho.</div></section>`;
  }
  const p = statusPasta();
  if (p.estado === 'off') {
    return `${head}<div class="small mb8" style="line-height:1.5">Escolha a pasta <b>dados</b> do projeto. A partir daí o app salva tudo nela sozinho, a cada alteração, e guarda uma cópia por dia em <b>dados/backups</b>.</div>
      <button class="btn block primary" data-a="pConectar">Escolher a pasta de dados</button></section>`;
  }
  if (p.estado === 'pendente') {
    return `${head}<div class="small mb8" style="line-height:1.5">O navegador pede sua autorização de novo para gravar na pasta <b>${esc(p.nome)}</b>.</div>
      <button class="btn block primary mb8" data-a="pReativar">Reativar a pasta</button><button class="btn block" data-a="pDesconectar">Desconectar</button></section>`;
  }
  return `${head}<div class="small mb8" style="line-height:1.5">${p.estado === 'erro' ? '⚠ A última gravação falhou. Tente salvar agora.' : 'Salvando automaticamente'} em <b>${esc(p.nome)}</b>${p.ultima ? ' · última vez às ' + esc(p.ultima) : ''}.</div>
    <div class="grid2 mb8"><button class="btn" data-a="pSalvar">Salvar agora</button><button class="btn" data-a="pCarregar">Carregar da pasta</button></div>
    <button class="btn block" data-a="pDesconectar">Desconectar</button></section>`;
}

export function render() {
  const s = get();
  let body = '';
  if (ui.tab !== 'app') {
    const list = s.recurring.filter((r) => r.kind === ui.tab);
    body = `<section class="card">
      ${list.map((r) => `<div class="item ${r.on ? '' : 'done'}"><span class="dot" style="background:${catOf(r.cat)[1]}"></span>
        <button class="main" data-a="edit" data-id="${r.id}"><div class="ttl" style="${r.on ? '' : 'text-decoration:none'}">${esc(r.t)}</div><div class="meta">${esc(recMeta(r))}</div></button>
        ${sw(r.on, 'onoff', (r.on ? 'Desativar ' : 'Ativar ') + r.t, `data-id="${r.id}"`)}</div>`).join('') || '<div class="empty">Nenhuma tarefa aqui.</div>'}
      <button class="add" data-a="new">${icon('plus', 18)} Nova tarefa ${UMA[ui.tab]}</button></section>
      <section class="card small" style="line-height:1.5">A cor de prioridade de cada ocorrência é julgada pela IA pelo texto e pelo prazo (quanto mais perto do prazo, mais alta). Tarefas com "aviso" aparecem nos Avisos do dia.</section>`;
  } else {
    const reqs = s.requests;
    body = `<section class="card"><div class="card-h"><span class="t">Backup dos seus dados</span></div>
        <div class="small mb8" style="line-height:1.5">Seus dados ficam salvos neste aparelho. Faça um backup de vez em quando e antes de trocar de celular.</div>
        <div class="grid2"><button class="btn" data-a="export">${icon('down', 18)} Exportar</button><label class="btn" for="imp">Importar<input id="imp" type="file" accept="application/json,.json" data-ch="import" hidden></label></div>
      </section>
      ${nuvemCard()}
      ${pastaCard()}
      ${reqs.length ? `<section class="card"><div class="card-h"><span class="t">Pedidos de melhoria</span><span class="small">${reqs.length}</span></div>
        ${reqs.map((r, i) => `<div class="item"><div class="main"><div class="ttl">${esc(r.text)}</div><div class="meta">${esc(r.date.split('-').reverse().join('/'))}</div></div><button class="ibtn" data-a="delReq" data-i="${i}" aria-label="Remover pedido">×</button></div>`).join('')
        + `<button class="btn block mt12" data-a="copyReq">Copiar lista para levar ao Claude</button>`}
      </section>` : ''}
      <a class="card small lnk-card" href="#/perfil">Seu nome, cargo e as preferências do app ficam em <b class="lnk">Perfil e preferências</b> ›</a>
      <section class="card"><div class="card-h"><span class="t">Outros</span></div>
        <button class="btn block mb8" data-a="sample">Carregar dados de exemplo</button>
        <button class="btn block danger" data-a="reset">Apagar todos os dados</button>
        <div class="tiny mt12">Versão ${APP_VERSION} · ${nuvemAtiva() ? 'sincronizado na nuvem' : 'seus dados ficam só neste aparelho'}</div>
      </section>`;
  }
  return {
    html: `${header('Configurações', 'Tarefas recorrentes, backup e app')}
      ${tabs([...Object.entries(KIND).map(([v, l]) => ({ v, label: l, on: ui.tab === v })), { v: 'app', label: 'App', on: ui.tab === 'app' }], 'tab')}
      ${body}`,
    on: {
      tab: (d) => { ui.tab = d.v; refresh(); },
      onoff: (d) => update((s2) => { const r = s2.recurring.find((x) => x.id === d.id); r.on = !r.on; }),
      edit: (d) => openRec(d.id),
      new: () => openRec(null, ui.tab),
      export: () => {
        const blob = new Blob([exportJSON()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'minha-rotina-backup-' + today() + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        toast('Backup baixado');
      },
      import: (_, __, el) => {
        const f = el.files && el.files[0];
        if (!f) return;
        f.text().then((txt) => {
          if (!confirm('Substituir os dados deste aparelho pelos do backup?')) return;
          try { importJSON(txt); toast('Backup importado'); } catch (e) { toast(e.message || 'Arquivo inválido'); }
        });
      },
      nvUrl: (v) => { nv.url = v; }, nvChave: (v) => { nv.chave = v; }, nvEmail: (v) => { nv.email = v; }, nvSenha: (v) => { nv.senha = v; },
      nvPasso: () => passoAPasso(),
      nvEntrar: () => conectar(false),
      nvCriar: () => conectar(true),
      nvReconectar: async () => {
        if (!nv.senha) { toast('Digite a senha'); return; }
        nv.enviando = true; refresh();
        try { await reconectar(nv.senha); nv.senha = ''; toast(statusNuvem().estado === 'ok' ? 'Reconectado e sincronizado' : statusNuvem().erro || 'Reconectado'); }
        catch (e) { alert(e.message); }
        nv.enviando = false; refresh();
      },
      nvAgora: async () => { await sincronizarAgora(); toast(statusNuvem().estado === 'ok' ? 'Sincronizado' : statusNuvem().erro || 'Sem conexão'); refresh(); },
      nvSair: async () => { if (!confirm('Parar de sincronizar este aparelho? Os dados continuam aqui e na nuvem.')) return; await sair(); toast('Nuvem desligada neste aparelho'); refresh(); },
      nvAnexos: async () => {
        nv.enviando = true; nv.msg = 'Procurando anexos…'; refresh();
        const r = await enviarAnexosParaNuvem((i, n) => { nv.msg = `Enviando ${i} de ${n}…`; refresh(); });
        nv.enviando = false; refresh();
        toast(r.total ? `${r.enviados} anexo${r.enviados === 1 ? '' : 's'} enviado${r.enviados === 1 ? '' : 's'}${r.falhas ? ' · ' + r.falhas + ' não encontrado' + (r.falhas > 1 ? 's' : '') : ''}` : 'Nenhum anexo para enviar');
      },
      pConectar: async () => { if (await conectarPasta()) toast('Pasta conectada. Salvando automaticamente.'); refresh(); },
      pReativar: async () => { toast((await reativarPasta()) ? 'Pasta reativada' : 'Sem permissão para a pasta'); refresh(); },
      pSalvar: async () => { await salvarAgora(); toast(statusPasta().estado === 'ok' ? 'Salvo na pasta' : 'Não foi possível salvar'); refresh(); },
      pCarregar: async () => {
        if (!confirm('Substituir os dados deste aparelho pelos da pasta (minha-rotina-dados.json)?')) return;
        try {
          const r = await carregarDaPasta();
          toast(r === 'ok' ? 'Dados carregados da pasta' : r === 'vazio' ? 'A pasta ainda não tem dados' : 'Sem permissão para a pasta');
        } catch (e) { toast(e.message || 'Arquivo inválido'); }
        refresh();
      },
      pDesconectar: async () => { if (confirm('Parar de salvar na pasta? Os arquivos que já estão lá continuam.')) { await desconectarPasta(); toast('Pasta desconectada'); } },
      initials: (v) => update((s2) => { s2.user.initials = v.toUpperCase().slice(0, 3); }),
      name: (v) => update((s2) => { s2.user.name = v; }),
      delReq: (d) => update((s2) => { s2.requests.splice(Number(d.i), 1); }),
      copyReq: () => {
        const txt = 'Pedidos de melhoria do Notes App:\n' + get().requests.map((r, i) => (i + 1) + '. ' + r.text).join('\n');
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Lista copiada'), () => prompt('Copie a lista:', txt));
      },
      sample: () => { if (confirm('Acrescentar dados de exemplo? Nada do que você já tem será apagado.')) { addSample(); toast('Exemplos adicionados'); } },
      reset: () => {
        if (!confirm('Apagar TODOS os dados deste aparelho? Faça um backup antes.')) return;
        if (prompt('Para confirmar, digite APAGAR') !== 'APAGAR') return;
        resetAll(); toast('Dados apagados');
      }
    }
  };
}

export function openRec(id, kind) {
  const s = get();
  const ex = id ? s.recurring.find((r) => r.id === id) : null;
  const d = ex ? JSON.parse(JSON.stringify(ex)) : { id: uid(), desde: today(), kind, t: '', cat: 'geral', loja: 'Ambas', pts: 5, time: '', imp: false, on: true, cal: false, days: [true, true, true, true, true, true, true], wday: 0, flex: kind === 'weekly', mday: kind === 'monthly' ? 'last' : '1' };
  openSheet(() => {
    const cats = allCats();
    return {
      html: `<div class="sheet-t">${ex ? 'Editar' : 'Nova'} tarefa ${UMA[d.kind]}</div>
        <div class="field"><input data-in="t" value="${esc(d.t)}" placeholder="Nome da tarefa" maxlength="120"></div>
        ${d.kind === 'daily' ? `<div class="field"><span class="lbl">Dias</span>${chips(DOW_SHORT.map((x, i) => ({ v: String(i), label: x, on: d.days[i] })), 'day')}</div>` : ''}
        ${d.kind === 'weekly' ? `<div class="field"><span class="lbl">Dia da semana</span>${chips([{ v: 'flex', label: 'Sem dia específico', on: !!d.flex }, ...DOW_SHORT.map((x, i) => ({ v: String(i), label: x, on: !d.flex && d.wday === i }))], 'wday')}</div>` : ''}
        ${d.kind === 'monthly' ? `<div class="field"><label for="md">Quando</label><select id="md" data-ch="mday">${Array.from({ length: 28 }, (_, i) => String(i + 1)).concat(['last', 'lastfri']).map((m) => `<option value="${m}" ${d.mday === m ? 'selected' : ''}>${mdayLabel(m)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label for="tm">Horário limite</label><input id="tm" data-in="time" value="${esc(d.time)}" placeholder="Ex.: Até 10h"></div>
        <div class="field"><span class="lbl">Categoria</span>${chips(Object.entries(cats).map(([k, v]) => ({ v: k, label: v[0], color: v[1], on: d.cat === k })), 'cat')}</div>
        <div class="field"><span class="lbl">Loja</span>${chips(['Ambas', ...LOJAS].map((l) => ({ v: l, label: l, on: d.loja === l })), 'loja')}</div>
        <div class="item"><div class="main"><div class="ttl">Importante (entra nos Avisos do dia)</div></div>${sw(d.imp, 'imp', 'Importante')}</div>
        ${d.kind === 'monthly' ? `<div class="item"><div class="main"><div class="ttl">Marcar na Agenda</div></div>${sw(d.cal, 'cal', 'Marcar na Agenda')}</div>` : ''}
        <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        t: (v) => { d.t = v; }, time: (v) => { d.time = v; }, mday: (v) => { d.mday = v; },
        day: (x) => { d.days[Number(x.v)] = !d.days[Number(x.v)]; renderSheet(); },
        wday: (x) => { d.flex = x.v === 'flex'; if (!d.flex) d.wday = Number(x.v); renderSheet(); },
        pts: (x) => { d.pts = Number(x.v); renderSheet(); },
        cat: (x) => { d.cat = x.v; renderSheet(); },
        loja: (x) => { d.loja = x.v; renderSheet(); },
        imp: () => { d.imp = !d.imp; renderSheet(); },
        cal: () => { d.cal = !d.cal; renderSheet(); },
        del: () => { if (!confirm('Excluir esta tarefa recorrente? O que já foi feito continua no histórico.')) return; update((s2) => { s2.recurring = s2.recurring.filter((r) => r.id !== id); }); closeSheet(); },
        save: () => {
          if (!d.t.trim()) { toast('Escreva o nome'); return; }
          d.t = d.t.trim();
          update((s2) => { if (ex && d.kind === 'weekly' && diaSemanal(ex) !== diaSemanal(d)) remarcarSemanal(s2, id, diaSemanal(d)); if (ex) Object.assign(s2.recurring.find((r) => r.id === id), d); else s2.recurring.push(d); });
          closeSheet(); toast('Salvo');
        }
      }
    };
  });
}
