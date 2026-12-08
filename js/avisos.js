// Avisos marcados: em qualquer pendência do app (manutenção, feedback, compra, tarefa…), o menu
// (botão direito no computador, segurar o dedo no celular) tem "Me avisar amanhã". No dia seguinte,
// ao abrir o app pela primeira vez, o aviso aparece em "Avisos do dia" (e no sininho do topo).
import { get, update } from './store.js';
import { toast } from './ui.js';
import { today, addDays, uid, norm } from './util.js';

const LINHA = '.tl:not(.tl-add), .item, .fim-it, .nn-item';

function textoDaLinha(row) {
  const el = row.querySelector('.tl-t, .ttl, .fim-t, .nn-t') || row;
  const c = el.cloneNode(true);
  c.querySelectorAll('.tl-m, .meta, .tl-loja, button, .tl-d').forEach((x) => x.remove());
  return c.textContent.replace(/\s+/g, ' ').trim().slice(0, 140);
}
const origemAtual = () => (document.querySelector('#main h1')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'App';

export const avisosPendentes = (dia = today()) => (get().avisos || []).filter((a) => !a.feito && a.dia <= dia);
const marcado = (t) => (get().avisos || []).find((a) => !a.feito && norm(a.t) === norm(t));

// item extra do menu da linha (ou nada, se o alvo não for uma pendência)
export function opcaoAviso(alvo) {
  const row = alvo && alvo.closest && alvo.closest(LINHA);
  if (!row || !row.closest('#main')) return null;
  const t = textoDaLinha(row);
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
  toast('🔔 Vou te avisar amanhã ao abrir o app');
}
export function avisoFeito(id) { update((st) => { const a = (st.avisos || []).find((x) => x.id === id); if (a) { a.feito = true; a.feitoEm = today(); } }); }
export function avisoAmanha(id) { update((st) => { const a = (st.avisos || []).find((x) => x.id === id); if (a) a.dia = addDays(today(), 1); }); }
