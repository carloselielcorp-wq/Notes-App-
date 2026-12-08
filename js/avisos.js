// Avisos marcados: em qualquer pendência do app (manutenção, feedback, compra, tarefa…), o menu
// (botão direito no computador, segurar o dedo no celular) tem "Me avisar amanhã". No dia seguinte,
// ao abrir o app pela primeira vez, o aviso aparece em "Avisos do dia" (e no sininho do topo).
import { get, update } from './store.js';
import { toast } from './ui.js';
import { today, addDays, addMonths, monthLen, uid, norm, br } from './util.js';

const LINHA = '.tl:not(.tl-add), .item, .fim-it, .nn-item';

function textoDaLinha(row) {
  const el = row.querySelector('.tl-t, .ttl, .fim-t, .nn-t') || row;
  const c = el.cloneNode(true);
  c.querySelectorAll('.tl-m, .meta, .tl-loja, button, .tl-d').forEach((x) => x.remove());
  return c.textContent.replace(/\s+/g, ' ').trim().slice(0, 140);
}
const origemAtual = () => (document.querySelector('#main h1')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'App';

// O texto do aviso já diz o que fazer, conforme onde foi marcado
// (ex.: Feedbacks › Elisa → "Fazer o feedback de Elisa"; Compras › pistache → "Comprar pistache").
const ACOES = [
  // [seletor dentro da linha (ou a própria linha), rota (opcional), como escrever]
  ['[data-a="fb"], .fb-nome', '', (n) => 'Fazer o feedback de ' + n],
  ['[data-a="abrirP"]', 'feedbacks|pessoas', (n) => 'Fazer o feedback de ' + n],
  ['[data-a="ficha"]', '', (n) => 'Conversar com ' + n],
  ['[data-a="advAbrir"]', '', (n) => 'Acompanhar a advertência: ' + n],
  ['[data-a="pauta"]', '', (n) => 'Levar a pauta: ' + n],
  ['[data-a="naoDeu"], [data-a="resume"]', 'manutencao', (n) => 'Resolver a manutenção: ' + n],
  ['[data-a="open"]', 'manutencao', (n) => 'Resolver a manutenção: ' + n],
  ['[data-a="receber"]', 'compras', (n) => 'Cobrar a entrega: ' + n],
  ['[data-a="pedir"], [data-a="abrir"]', 'compras', (n) => 'Comprar ' + n],
  ['[data-a="recAbrir"]', 'compras', (n) => 'Conferir a compra recorrente: ' + n],
  ['[data-a="extAbrir"]', '', (n) => 'Recarregar o extintor: ' + n.replace(/^Extintor · /, '')],
  ['[data-a="open"]', 'documentos', (n) => 'Renovar o documento: ' + n],
  ['[data-a="pAbrir"], [data-a="pFeita"]', 'atas', (n) => 'Levar a pauta: ' + n],
  ['[data-a="qAbrir"], [data-a="qFeita"]', 'atas', (n) => 'Responder a pergunta: ' + n],
  ['[data-a="rAbrir"]', 'atas', (n) => 'Fazer a reunião: ' + n],
  ['[data-a="aAbrir"]', 'atas', (n) => 'Rever a ata: ' + n],
  ['[data-a="abrir"]', 'folgas', (n) => 'Responder o pedido de folga: ' + n],
  ['[data-a="abrir"]', 'checklist', (n) => 'Fazer o checklist: ' + n],
  ['[data-a="toggle"]', 'pessoas|passaporte|ape', (n) => 'Resolver: ' + n],
  ['[data-a="rec"]', '', (n) => 'Fazer a atividade: ' + n],
  ['[data-a="incluir"]', '', (n) => n],
  ['[data-todo]', '', (n) => 'Fazer: ' + n],
  ['.nn-t', '', (n) => 'Ver a nota: ' + n]
];
const LOJAS_TXT = ['Parnamirim', 'Lagoa Mall'];
function textoAviso(row) {
  const nome = textoDaLinha(row);
  if (!nome) return '';
  const rota = (location.hash.slice(2).split('/')[0] || 'inicio');
  const a = ACOES.find(([sel, r]) => (!r || r.split('|').includes(rota)) && (row.matches(sel) || row.querySelector(sel)));
  let t = a ? a[2](nome) : nome;
  // loja da linha, quando aparece nela (ajuda a lembrar onde é)
  const loja = LOJAS_TXT.find((l) => row.textContent.includes(l) && !t.includes(l));
  if (loja && !(a && a[0] === '[data-a="incluir"]')) t += ' (' + loja + ')';
  return t.slice(0, 160);
}

export const avisosPendentes = (dia = today()) => (get().avisos || []).filter((a) => !a.feito && a.dia <= dia);
const marcado = (t) => (get().avisos || []).find((a) => !a.feito && norm(a.t) === norm(t));

// item extra do menu da linha (ou nada, se o alvo não for uma pendência)
export function opcaoAviso(alvo) {
  const row = alvo && alvo.closest && alvo.closest(LINHA);
  if (!row || !row.closest('#main') || row.classList.contains('av-l')) return null;
  const t = textoAviso(row);
  if (!t) return null;
  const ja = marcado(t);
  if (ja) return { label: 'Tirar o aviso de amanhã', icone: 'bell', fn: () => { update((st) => { st.avisos = (st.avisos || []).filter((a) => a.id !== ja.id); }); toast('Aviso removido'); } };
  return { label: 'Me avisar amanhã', icone: 'bell', fn: () => marcarAviso(t, origemAtual(), location.hash) };
}

export function marcarAviso(t, origem, rota, dia = addDays(today(), 1)) {
  update((st) => {
    st.avisos = (st.avisos || []).filter((a) => !a.feito || a.feitoEm >= addDays(today(), -30)); // limpa os antigos
    st.avisos.push({ id: uid(), t, origem, rota: rota || '', dia, criado: today(), feito: false });
  });
  toast('🔔 ' + (dia === addDays(today(), 1) ? 'Amanhã' : br(dia)) + ': ' + t);
}
// aviso que repete (toda semana / todo mês): ao marcar feito, já programa o próximo
export function proximaData(a, base) {
  if (a.rep === 'semana') { let d = a.dia; while (d <= base) d = addDays(d, 7); return d; }
  if (a.rep === 'mes') { const dia = a.diaMes || Number(a.dia.slice(8)); let mk = a.dia.slice(0, 7); let d = a.dia; while (d <= base) { mk = addMonths(mk, 1); d = mk + '-' + String(Math.min(dia, monthLen(mk))).padStart(2, '0'); } return d; }
  return '';
}
export function avisoFeito(id) {
  update((st) => {
    const a = (st.avisos || []).find((x) => x.id === id); if (!a) return;
    const prox = proximaData(a, today());
    if (prox) a.dia = prox; else { a.feito = true; a.feitoEm = today(); }
  });
}
export function avisoAmanha(id) { update((st) => { const a = (st.avisos || []).find((x) => x.id === id); if (a) a.dia = addDays(today(), 1); }); }
