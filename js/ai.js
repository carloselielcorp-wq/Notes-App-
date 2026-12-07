// "IA" local do app: classifica categoria, loja, prioridade e pontos pelo texto.
// Funciona sem internet e aprende com as correções que você faz.
import { norm, today, diffDays, addDays } from './util.js';
import { get, BASE_CATS } from './store.js';

const K = {
  equipe: ['feedback', 'colaborador', 'funcionari', 'escala', 'equipe', 'treina', 'contratar', 'contratac', 'entrevista', 'candidato', 'ferias', 'folga', 'atraso', 'conversar com', 'advertencia', 'admiss', 'demiss', 'uniforme', 'elogi', 'passaporte', ' ape '],
  notas: ['nota', ' nf', 'fiscal', 'pagar', 'pagamento', 'boleto', 'cmv', 'caixa', 'financeir', 'custo', 'orcamento', 'imposto', 'conta de', ' pix', 'reembolso', 'emiss', 'import', 'contador', 'cartao', 'contrato'],
  lojas: ['visita', 'abertura', 'pcp', 'inventario', 'estoque', 'produc', 'cliente', 'nps', 'reclama', 'cardapio', 'pedido', 'entrega', 'fornecedor', 'repor', 'reposi', 'vitrine', 'atendimento', 'guardanap', 'embalage', 'salao', 'auditoria', 'deposito'],
  manut: ['manuten', 'consert', 'limpeza', 'equipamento', 'ar-condicionado', 'ar condicionado', 'geladeira', 'freezer', 'forno', 'fogao', 'tecnico', 'troca de', 'trocar', 'documento', 'alvara', 'licenca', 'vigilancia', 'extintor', 'dedetiza', 'vazamento', 'lampada', 'quebr', 'maquina', 'coifa', 'camara fria'],
  agenda: ['reuniao', 'ligar', 'marcar', 'agendar', 'conecta', 'encontro', ' call', 'apresenta']
};
const NEW = [
  ['marketing', 'Marketing', ['instagram', ' post', 'divulga', 'promoc', 'marketing', 'panfleto', 'campanha', 'redes sociais'], true],
  ['ti', 'TI e sistemas', ['sistema', 'computador', 'internet', 'wifi', 'wi-fi', 'impressora', 'senha', ' app ', 'tablet', ' pdv', 'notebook'], true],
  ['eventos', 'Eventos', ['evento', 'festa', 'confraterniza', 'aniversario', 'natal', 'reveillon'], false],
  ['pessoal', 'Pessoal', ['medico', 'academia', 'dentista', 'familia', 'filho', 'filha', 'pessoal'], false],
  ['seguranca', 'Segurança', ['camera', 'alarme', 'seguranca', 'furto', 'roubo'], true],
  ['juridico', 'Jurídico', ['advogado', 'trabalhista', 'juridico', 'processo judicial'], true]
];
const STOP = ['de', 'da', 'do', 'das', 'dos', 'a', 'o', 'as', 'os', 'e', 'em', 'no', 'na', 'para', 'pra', 'com', 'um', 'uma', 'ver', 'fazer', 'falar', 'resolver', 'organizar', 'arrumar', 'verificar', 'checar', 'comprar', 'pegar', 'levar', 'enviar', 'mandar', 'sobre', 'hoje', 'amanha', 'urgente', 'renovar', 'configurar', 'consultar', 'postar', 'ligar', 'trocar', 'revisar', 'conferir', 'pagar', 'marcar', 'agendar', 'cancelar', 'pedir', 'ideia', 'quando', 'preciso', 'lembrar', 'tentar', 'der', 'buscar', 'preparar', 'montar', 'definir', 'avisar', 'cobrar', 'loja', 'lagoa', 'mall', 'parnamirim'];

const words = (t) => norm(t).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && STOP.indexOf(w) < 0);

// Categorias ativas (base + criadas) menos as excluídas.
export function allCats() {
  const s = get();
  const out = {};
  for (const [k, v] of Object.entries(BASE_CATS)) if (!s.removedCats.includes(k) || k === 'geral') out[k] = v;
  for (const [k, v] of Object.entries(s.cats)) if (!s.removedCats.includes(k)) out[k] = v;
  return out;
}
export const catOf = (k) => allCats()[k] || BASE_CATS.geral;

const PALETTE = ['#4FC3F7', '#F06292', '#9CCC65', '#FFB74D', '#BA68C8', '#4DB6AC', '#FF8A65', '#7986CB'];
export const nextColor = () => PALETTE[Object.keys(get().cats).length % PALETTE.length];

function learned(title) {
  const w = words(title);
  let best = null, score = 1;
  for (const c of get().corrections) {
    const n = c.words.filter((x) => w.includes(x)).length;
    if (n > score) { score = n; best = c; }
  }
  return best;
}

export function classify(title) {
  const t = ' ' + norm(title) + ' ';
  const cats = allCats();
  let best = '', score = 0;
  for (const c of Object.keys(K)) {
    if (!cats[c]) continue;
    const n = K[c].filter((w) => t.includes(w)).length;
    if (n > score) { score = n; best = c; }
  }
  // categorias criadas por você: o nome no texto conta como palavra-chave forte
  for (const [k, v] of Object.entries(get().cats)) {
    if (!cats[k]) continue;
    const n = words(v[0]).filter((w) => t.includes(w)).length * 2;
    if (n > score) { score = n; best = k; }
  }
  let newCat = null;
  let nbest = null, nscore = 0;
  for (const n of NEW) { const k = n[2].filter((w) => t.includes(w)).length; if (k > nscore) { nscore = k; nbest = n; } }
  if (nbest && (score === 0 || nscore > score || (nbest[3] && nscore >= score))) {
    if (cats[nbest[0]]) best = nbest[0];
    else if (!get().removedCats.includes(nbest[0])) { best = nbest[0]; newCat = [nbest[0], nbest[1]]; }
  }
  if (!best) {
    const w = words(title)[0];
    if (w) {
      const orig = title.split(/\s+/).find((x) => norm(x).replace(/[^a-z0-9]/g, '') === w) || w;
      const key = 'x_' + w;
      best = key;
      if (!cats[key]) newCat = [key, orig.charAt(0).toUpperCase() + orig.slice(1).replace(/[^\p{L}\p{N}]/gu, '')];
    } else best = 'geral';
  }
  const lc = learned(title);
  if (lc && lc.cat && cats[lc.cat]) { best = lc.cat; newCat = null; }
  const loja = t.includes('parnamirim') ? 'Parnamirim' : t.includes('lagoa') ? 'Lagoa Mall' : '';
  const urgent = /urgente|emergencia|agora mesmo|imediat/.test(t);
  return { cat: best, newCat, loja, urgent };
}

export function aiPriority(title, date, extra) {
  const t = ' ' + norm(title) + ' ' + norm(extra || '') + ' ';
  const lc = learned(title);
  if (lc && lc.p) return lc.p;
  if (/urgente|emergencia|agora mesmo|imediat/.test(t)) return 'urgente';
  let sc = 0;
  const risk = ['parad', 'quebr', 'vazament', 'sem funcionar', 'nao liga', 'multa', 'fiscaliza', 'vigilancia', 'interdi', 'vencid', 'atrasad', 'risco', 'bloque', 'furto', 'roubo'].filter((w) => t.includes(w)).length;
  sc += Math.min(4, risk * 2);
  if (/ hoje|prazo|vence|amanha|pagar|boleto|feedback|folha|salario|reclama|falta |ruptura|alvara|contador|escala/.test(t)) sc += 2;
  if (/quando der|ideia|pensar|talvez|organizar|arrumar|presente|confraterniza|pesquisar|depois|algum dia/.test(t)) sc -= 2;
  if (date) {
    const days = diffDays(date, today());
    sc += days <= 0 ? 3 : days <= 3 ? 1 : days > 10 ? -1 : 0;
  }
  return sc >= 4 ? 'urgente' : sc >= 2 ? 'alta' : sc >= 0 ? 'media' : 'baixa';
}

export function aiPoints(title, level) {
  const t = norm(title);
  const band = { urgente: [9, 10], alta: [7, 8], media: [4, 6], baixa: [1, 3] }[level] || [4, 6];
  let e = 0;
  if (/montar|renovar|contrato|entrevist|inventario|fechamento|planej|treina|negocia|alvara|escala|auditoria|importa/.test(t)) e += 2;
  else if (/conferir|ligar|marcar|pagar|agendar|conversar|verificar|revisar|ajustar|consert|trocar/.test(t)) e += 1;
  if (t.length > 40) e += 1;
  const span = band[1] - band[0];
  return band[0] + Math.min(span, Math.round((Math.min(e, 3) / 3) * span));
}

// Guarda uma correção sua para acertar da próxima vez.
export function learn(title, cat, p) {
  const w = words(title);
  if (w.length < 1) return;
  const s = get();
  s.corrections = s.corrections.filter((c) => c.words.join(' ') !== w.join(' '));
  s.corrections.unshift({ words: w, cat, p });
  s.corrections = s.corrections.slice(0, 200);
}

export const PRIO = {
  urgente: { rank: 0, name: 'Urgente', color: '#FF3B6B' },
  alta: { rank: 1, name: 'Alta', color: '#FF8A3D' },
  media: { rank: 2, name: 'Média', color: '#F2C94C' },
  baixa: { rank: 3, name: 'Baixa', color: '#6B717C' }
};

// ---------- Datas escritas no texto ("amanhã", "10/12", "às 15h") ----------
export const WD = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo'];

export function parseDate(t) {
  if (/\bhoje\b/.test(t)) return today();
  if (/depois de amanha/.test(t)) return addDays(today(), 2);
  if (/\bamanha\b/.test(t)) return addDays(today(), 1);
  const m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (m) {
    let y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : new Date().getFullYear();
    const d = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (!m[3] && d < today()) y++;
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  const wm = t.match(/\b(?:na|no|ate|para|pra|proxima|nesta|nessa)\s+(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira)?\b(?!\s+via)/);
  const w = wm ? WD.indexOf(wm[1]) : -1;
  if (w >= 0) { let d = today(); for (let i = 1; i <= 7; i++) { d = addDays(today(), i); if (((new Date(d + 'T12:00').getDay() + 6) % 7) === w) return d; } }
  return '';
}
export function parseTime(t) {
  const m = t.match(/\bas (\d{1,2})(?:[:h](\d{2}))?\s*h?\b/) || t.match(/\b(\d{1,2})h(\d{2})?\b/) || t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (!m) return '';
  const h = Number(m[1]);
  if (h > 23) return '';
  return String(h).padStart(2, '0') + ':' + (m[2] || '00');
}
export const stripWhen = (txt) => txt.replace(/(^|\s)(depois de amanh[ãa]|amanh[ãa]|hoje)(?=\s|$|[,.;])/gi, ' ').replace(/\b(dia\s+)?\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, '').replace(/(^|\s)(às|as)\s+\d{1,2}([:h]\d{2})?\s*h?(?=\s|$)/gi, ' ').replace(/\b\d{1,2}h(\d{2})?\b/g, '')
  .replace(/(^|\s)(na|no|até|ate|para|pra|próxima|proxima|nesta|nessa)\s+(segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(-feira)?(?!\s+via)(?=\s|$|[,.;])/gi, ' ')
  .replace(/\s+/g, ' ').trim().replace(/\s+(até|ate|para|pra|no|na|em|dia|às|as|de)$/i, '').trim();

