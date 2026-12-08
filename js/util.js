// Utilitários gerais: datas, ids, texto.

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const pad = (n) => String(n).padStart(2, '0');

// Data local no formato AAAA-MM-DD
export const iso = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => iso(new Date());
export const nowTime = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
export const dow = (s) => (parse(s).getDay() + 6) % 7; // 0 = segunda
export const weekStart = (s) => addDays(s, -dow(s));
export const weekEnd = (s) => addDays(weekStart(s), 6);
export const monthKey = (s) => s.slice(0, 7);
export const monthStart = (mk) => mk + '-01';
export const monthLen = (mk) => { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const addMonths = (mk, n) => { const [y, m] = mk.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };

export const br = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
export const brY = (s) => (s ? br(s) + '/' + s.slice(0, 4) : '');

export const DOW_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const DOW_FULL = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const monthName = (mk) => MONTHS[Number(mk.slice(5, 7)) - 1];

export const longDate = (s) => {
  const d = parse(s);
  const w = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][d.getDay()];
  return w + ', ' + br(s);
};

export const fmtNum = (n, dec = 1) => {
  if (n === null || n === undefined || n === '') return '—';
  const r = Math.round(Number(n) * Math.pow(10, dec)) / Math.pow(10, dec);
  return String(r).replace('.', ',');
};

export const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

// Janelas para remanejar o que não deu para fazer (Manutenção e Compras): o prazo vira o último dia da janela.
export const fimDoMes = (mk) => mk + '-' + String(monthLen(mk)).padStart(2, '0');
export function janelas(t) {
  const mk = monthKey(t), prox = addMonths(mk, 1);
  const out = [];
  if (weekEnd(t) > t) out.push(['semana', 'Esta semana (até ' + br(weekEnd(t)) + ')', weekEnd(t)]);
  out.push(['proxsemana', 'Próxima semana (até ' + br(addDays(weekEnd(t), 7)) + ')', addDays(weekEnd(t), 7)]);
  if (fimDoMes(mk) > t && fimDoMes(mk) !== weekEnd(t)) out.push(['mes', 'Janela do mês (até ' + br(fimDoMes(mk)) + ')', fimDoMes(mk)]);
  out.push(['proxmes', 'Janela de ' + monthName(prox).toLowerCase(), fimDoMes(prox)]);
  return out;
}
