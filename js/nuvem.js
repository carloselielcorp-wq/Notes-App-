// Nuvem: mantém o computador e o celular com os mesmos dados, em poucos segundos (Supabase).
// Cada alteração sobe para a nuvem; os outros aparelhos conferem a cada 4 segundos e baixam o que mudou.
// Se dois aparelhos mudarem ao mesmo tempo, as mudanças são juntadas item por item (nada se perde).
// Configuração e sessão ficam só neste aparelho (localStorage); a senha não é guardada.
import { get, onChange, aplicarRemoto, vindoDaNuvem } from './store.js';

const CFG = 'mr-nuvem', BASE = 'mr-nuvem-base';
// Projeto Supabase deste app (a chave publishable é pública por natureza; os dados só abrem com e-mail e senha).
export const NUVEM_PADRAO = { url: 'https://bonxahqbnqtfrduscwia.supabase.co', chave: 'sb_publishable_NLu8DNhnvVYK93RIXrsV_g_AdPe7Q60' };
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
let cfg = ler(CFG) || {};
let base = ler(BASE);
let estado = cfg.sessao ? 'conectando' : 'off'; // off | conectando | ok | offline | erro
let ultimo = '', erroMsg = '';
let timer = null, ocupado = false, iniciado = false, mudancas = 0;
const ouvintes = new Set();
export const aoMudarNuvem = (f) => ouvintes.add(f);
const avisar = () => ouvintes.forEach((f) => f());
const gravarCfg = () => { try { localStorage.setItem(CFG, JSON.stringify(cfg)); } catch (e) { /* ok */ } };
function gravarBase(obj) { base = obj ? JSON.parse(JSON.stringify(obj)) : null; try { if (base) localStorage.setItem(BASE, JSON.stringify(base)); else localStorage.removeItem(BASE); } catch (e) { /* grande demais: fica só na memória */ } }

export const nuvemAtiva = () => !!(cfg.url && cfg.chave && cfg.sessao);
export const statusNuvem = () => ({ estado, ultimo, erro: erroMsg, versao: cfg.versao || 0, pendente: !!cfg.sujo, relogar, email: (cfg.sessao && cfg.sessao.email) || '', url: cfg.url || '', chave: cfg.chave || '' });
const hora = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
function mudarEstado(e, msg = '') { const mudou = e !== estado || msg !== erroMsg; estado = e; erroMsg = msg; if (e === 'ok') ultimo = hora(); if (mudou) avisar(); }

// ---------- Login (Supabase Auth) ----------
const limparUrl = (u) => String(u || '').trim().replace(/\/+$/, '').replace(/\/(rest|auth)\/v1.*$/, '');
function traduz(m) {
  m = String(m || '');
  if (/invalid login|invalid_grant|invalid credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/not confirmed/i.test(m)) return 'Confirme o e-mail (veja a caixa de entrada) e tente de novo.';
  if (/already (been )?registered|already exists/i.test(m)) return 'Este e-mail já tem acesso. Use Entrar.';
  if (/password/i.test(m) && /6|short|weak/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/invalid api key|no api key/i.test(m)) return 'A chave (anon key) não confere com o endereço do projeto.';
  if (/refresh token/i.test(m)) return 'A sessão expirou. Entre de novo.';
  return m;
}
// Toda conversa com a nuvem tem prazo: sem resposta em X segundos, desiste e tenta de novo no próximo ciclo.
// (No iPhone, um envio interrompido quando o app vai para segundo plano podia ficar "pendurado" para sempre
// e travar a sincronização até fechar o app.)
function buscar(url, op = {}, ms = 20000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return fetch(url, { ...op, signal: c.signal }).finally(() => clearTimeout(t));
}
async function auth(caminho, corpo) {
  let r;
  try { r = await buscar(cfg.url + '/auth/v1/' + caminho, { method: 'POST', headers: { apikey: cfg.chave, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); }
  catch (e) { const er = new Error('Não consegui falar com a nuvem. Confira o endereço do projeto e a internet.'); er.offline = true; throw er; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(traduz(j.error_description || j.msg || j.message || j.error || 'Erro ' + r.status)); e.status = r.status; throw e; }
  return j;
}
function guardarSessao(j) {
  const u = j.user || {};
  cfg.sessao = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, uid: u.id || (cfg.sessao && cfg.sessao.uid), email: u.email || (cfg.sessao && cfg.sessao.email) };
  gravarCfg();
}
let renovando = null;
async function token() {
  if (!cfg.sessao) throw new Error('Entre na nuvem de novo.');
  if (Date.now() > cfg.sessao.exp - 60000) {
    renovando = renovando || auth('token?grant_type=refresh_token', { refresh_token: cfg.sessao.rt }).then(guardarSessao).finally(() => { renovando = null; });
    try { await renovando; }
    catch (e) {
      if (e.offline) throw e; // sem internet: tenta renovar de novo depois
      const er = new Error('A conexão com a nuvem expirou neste aparelho. Digite sua senha para reconectar (as mudanças daqui não se perdem).');
      er.relogar = true; throw er;
    }
  }
  return cfg.sessao.at;
}
async function cabecalhos(extra = {}) { return { apikey: cfg.chave, Authorization: 'Bearer ' + (await token()), ...extra }; }

// ---------- Tabela "estado": uma linha por pessoa, com todos os dados ----------
async function rest(metodo, query, corpo, prefer) {
  const h = await cabecalhos({ 'Content-Type': 'application/json' });
  if (prefer) h.Prefer = prefer;
  let r;
  try { r = await buscar(cfg.url + '/rest/v1/estado' + query, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' }); }
  catch (e) { const er = new Error('offline'); er.offline = true; throw er; }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const msg = /relation .* does not exist|could not find the table/i.test(j.message || '') ? 'A tabela "estado" ainda não existe. Rode o script SQL do passo a passo no Supabase.' : traduz(j.message || 'Erro ' + r.status);
    const er = new Error(msg); er.status = r.status; throw er;
  }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const meuId = () => '?id=eq.' + cfg.sessao.uid;

// ---------- Juntar mudanças (3 vias: base, este aparelho, a nuvem) ----------
const ehObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
export function igual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!igual(a[i], b[i])) return false; return true; }
  const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!igual(a[k], b[k])) return false;
  return true;
}
const comId = (xs) => Array.isArray(xs) && xs.length > 0 && xs.every((x) => ehObj(x) && x.id !== undefined);
export function mesclar(b, meu, deles) {
  if (igual(meu, deles)) return meu;
  if (igual(meu, b)) return deles; // só a nuvem mudou
  if (igual(deles, b)) return meu; // só este aparelho mudou
  if (Array.isArray(meu) && Array.isArray(deles) && (comId(meu) || comId(deles)) && [...meu, ...deles].every((x) => ehObj(x) && x.id !== undefined)) {
    const bm = new Map((Array.isArray(b) ? b : []).filter((x) => ehObj(x)).map((x) => [x.id, x]));
    const mm = new Map(meu.map((x) => [x.id, x])), dm = new Map(deles.map((x) => [x.id, x]));
    const out = [];
    const ids = [...meu.map((x) => x.id), ...deles.map((x) => x.id).filter((id) => !mm.has(id))];
    for (const id of ids) {
      const bx = bm.get(id), mx = mm.get(id), dx = dm.get(id);
      if (mx && dx) out.push(mesclar(bx, mx, dx));
      else if (mx) { if (!bx || !igual(mx, bx)) out.push(mx); } // a nuvem apagou e eu não mexi: fica apagado
      else if (dx) { if (!bx || !igual(dx, bx)) out.push(dx); } // eu apaguei e a nuvem não mexeu: fica apagado
    }
    return out;
  }
  if (ehObj(meu) && ehObj(deles)) {
    const out = {};
    for (const k of new Set([...Object.keys(deles), ...Object.keys(meu)])) {
      const v = mesclar(ehObj(b) ? b[k] : undefined, meu[k], deles[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return meu; // os dois mudaram o mesmo valor: fica o deste aparelho
}

// ---------- Sincronizar ----------
// Evita trocar a tela enquanto a pessoa escreve. Só segura a atualização se houver texto sendo digitado
// (ou uma janela aberta), e nunca por mais de 30 segundos.
let adiandoDesde = 0;
function digitando() {
  const a = document.activeElement;
  const escrevendo = document.getElementById('sheet-wrap')?.classList.contains('open') ||
    (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'file' && String(a.value || '').trim() !== '') || (a && a.isContentEditable);
  if (!escrevendo) { adiandoDesde = 0; return false; }
  if (!adiandoDesde) adiandoDesde = Date.now();
  return Date.now() - adiandoDesde < 30000;
}
let relogar = false;
function falha(e) {
  if (e && e.offline) return mudarEstado('offline');
  if (e && (e.relogar || e.status === 401 || /sessão expirou|Entre na nuvem/i.test(e.message || ''))) {
    relogar = true;
    return mudarEstado('erro', 'A conexão com a nuvem expirou neste aparelho. Digite sua senha para reconectar (as mudanças daqui não se perdem).');
  }
  mudarEstado('erro', (e && e.message) || 'Erro ao sincronizar');
}
// Entra de novo com a mesma conta, sem perder nada: as mudanças feitas aqui enquanto estava desconectado
// são juntadas com as da nuvem no próximo ciclo.
export async function reconectar(senha) {
  const email = cfg.sessao && cfg.sessao.email;
  if (!email) throw new Error('Entre na nuvem de novo.');
  const j = await auth('token?grant_type=password', { email, password: senha });
  guardarSessao(j);
  relogar = false;
  mudarEstado('conectando');
  iniciar();
  await ciclo(true);
}
async function criarLinha() {
  const dados = JSON.parse(JSON.stringify(get()));
  await rest('POST', '', { id: cfg.sessao.uid, dados, versao: 1 }, 'return=minimal');
  cfg.versao = 1; cfg.sujo = false; gravarCfg(); gravarBase(dados);
}
async function baixarEJuntar(tent = 0) {
  const [row] = await rest('GET', meuId() + '&select=dados,versao');
  if (!row) { await criarLinha(); return; }
  if (cfg.sujo) {
    const final = mesclar(base || {}, JSON.parse(JSON.stringify(get())), row.dados);
    cfg.versao = row.versao; gravarBase(row.dados);
    aplicarRemoto(final);
    cfg.sujo = !igual(final, row.dados); gravarCfg();
    if (cfg.sujo) await enviarJa(tent + 1);
  } else {
    cfg.versao = row.versao; gravarBase(row.dados); gravarCfg();
    aplicarRemoto(row.dados);
  }
}
async function enviarJa(tent = 0) {
  if (!cfg.sujo) return;
  if (tent > 3) throw new Error('Muitas mudanças ao mesmo tempo. Tentando de novo…');
  const n = mudancas;
  const dados = JSON.parse(JSON.stringify(get()));
  const v = cfg.versao || 0;
  const r = await rest('PATCH', meuId() + '&versao=eq.' + v + '&select=versao', { dados, versao: v + 1, atualizado: new Date().toISOString() }, 'return=representation');
  if (r && r.length) { cfg.versao = r[0].versao; cfg.sujo = mudancas !== n; gravarBase(dados); gravarCfg(); if (cfg.sujo) await enviarJa(tent); return; }
  await baixarEJuntar(tent); // outro aparelho gravou antes: junta e envia de novo
}
let ocupadoDesde = 0;
async function ciclo(forcar) {
  if (!nuvemAtiva() || relogar) return; // desconectado: espera a senha
  // Se um ciclo anterior ficou preso (mais de 1 minuto), libera para não parar a sincronização.
  if (ocupado && Date.now() - ocupadoDesde < 60000) return;
  ocupado = true; ocupadoDesde = Date.now();
  try {
    const [row] = await rest('GET', meuId() + '&select=versao');
    if (!row) await criarLinha();
    else if (row.versao > (cfg.versao || 0)) { if (forcar || cfg.sujo || !digitando()) { adiandoDesde = 0; await baixarEJuntar(); } }
    else if (cfg.sujo) await enviarJa();
    mudarEstado('ok');
  } catch (e) { falha(e); } finally { ocupado = false; }
}
export const sincronizarAgora = () => ciclo(true);
function iniciar() {
  if (iniciado) { ciclo(); return; }
  iniciado = true;
  onChange(() => {
    if (vindoDaNuvem() || !nuvemAtiva()) return;
    mudancas++; cfg.sujo = true; gravarCfg();
    clearTimeout(timer); timer = setTimeout(() => ciclo(), 700);
  });
  setInterval(() => { if (!document.hidden) ciclo(); }, 4000);
  // Ao voltar para o app (abrir no iPhone, trocar de janela), busca na hora o que mudou no outro aparelho.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ciclo(true); });
  window.addEventListener('online', () => ciclo(true));
  window.addEventListener('focus', () => ciclo(true));
  window.addEventListener('pageshow', () => ciclo(true));
  ciclo();
}
export function iniciarNuvem() { if (nuvemAtiva()) iniciar(); }

// ---------- Entrar / sair ----------
// Devolve 'enviado' (a nuvem estava vazia e recebeu os dados deste aparelho) ou 'escolher' (já há dados lá).
export async function entrar(url, chave, email, senha, criar) {
  cfg = { url: limparUrl(url), chave: String(chave || '').trim() };
  if (!/^https:\/\/.+/.test(cfg.url)) throw new Error('Cole o endereço do projeto (começa com https://).');
  if (!cfg.chave) throw new Error('Cole a chave anon (public) do projeto.');
  const j = criar ? await auth('signup', { email, password: senha }) : await auth('token?grant_type=password', { email, password: senha });
  if (!j.access_token) { gravarCfg(); throw new Error('Acesso criado. Abra o e-mail de confirmação que o Supabase mandou e depois clique em Entrar.'); }
  guardarSessao(j);
  relogar = false; cfg.versao = 0; cfg.sujo = false; gravarCfg(); gravarBase(null);
  mudarEstado('conectando');
  const linhas = await rest('GET', meuId() + '&select=versao');
  if (!linhas.length) { await criarLinha(); iniciar(); mudarEstado('ok'); return 'enviado'; }
  return 'escolher';
}
// modo: 'nuvem' (este aparelho fica igual à nuvem) · 'juntar' · 'aparelho' (a nuvem fica igual a este aparelho)
export async function escolher(modo) {
  const [row] = await rest('GET', meuId() + '&select=dados,versao');
  cfg.versao = row.versao; gravarBase(row.dados);
  if (modo === 'nuvem') { cfg.sujo = false; gravarCfg(); aplicarRemoto(row.dados); }
  else {
    if (modo === 'juntar') aplicarRemoto(mesclar({}, JSON.parse(JSON.stringify(get())), row.dados));
    cfg.sujo = true; mudancas++; gravarCfg();
  }
  iniciar();
  await ciclo(true);
}
export async function sair() {
  try { if (cfg.sessao) await buscar(cfg.url + '/auth/v1/logout', { method: 'POST', headers: await cabecalhos() }); } catch (e) { /* ok */ }
  relogar = false; cfg = { url: cfg.url, chave: cfg.chave }; gravarCfg(); gravarBase(null);
  mudarEstado('off');
}

// ---------- Anexos (fotos e documentos) no Storage: pasta da pessoa no bucket "anexos" ----------
const caminho = (nome) => cfg.url + '/storage/v1/object/anexos/' + cfg.sessao.uid + '/' + encodeURIComponent(nome);
export async function subirAnexo(nome, corpo, tipo) {
  const r = await buscar(caminho(nome), { method: 'POST', headers: await cabecalhos({ 'Content-Type': tipo || 'application/octet-stream', 'x-upsert': 'true' }), body: corpo }, 120000);
  if (!r.ok) throw new Error('Não consegui enviar o anexo para a nuvem.');
}
export async function baixarAnexo(nome) {
  const r = await buscar(cfg.url + '/storage/v1/object/authenticated/anexos/' + cfg.sessao.uid + '/' + encodeURIComponent(nome), { headers: await cabecalhos(), cache: 'no-store' });
  if (!r.ok) throw new Error('Anexo não encontrado na nuvem.');
  return r.blob();
}
export async function apagarAnexo(nome) { try { await buscar(caminho(nome), { method: 'DELETE', headers: await cabecalhos() }); } catch (e) { /* ok */ } }

// Script para criar a tabela e a pasta de anexos no Supabase (SQL Editor › New query › colar › Run).
export const SQL_NUVEM = `-- Notes App: sincronização entre aparelhos
create table if not exists public.estado (
  id uuid primary key default auth.uid() references auth.users on delete cascade,
  dados jsonb not null,
  versao integer not null default 1,
  atualizado timestamptz not null default now()
);
alter table public.estado enable row level security;
drop policy if exists "estado do dono (ler)" on public.estado;
drop policy if exists "estado do dono (criar)" on public.estado;
drop policy if exists "estado do dono (alterar)" on public.estado;
create policy "estado do dono (ler)" on public.estado for select to authenticated using (auth.uid() = id);
create policy "estado do dono (criar)" on public.estado for insert to authenticated with check (auth.uid() = id);
create policy "estado do dono (alterar)" on public.estado for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

insert into storage.buckets (id, name, public) values ('anexos', 'anexos', false) on conflict (id) do nothing;
drop policy if exists "anexos do dono" on storage.objects;
create policy "anexos do dono" on storage.objects for all to authenticated
  using (bucket_id = 'anexos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'anexos' and (storage.foldername(name))[1] = auth.uid()::text);`;
