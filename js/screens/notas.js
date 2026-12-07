// Notas: anotações livres, estilo Obsidian. Lista à esquerda, nota à direita.
// Escreve-se em Markdown simples (# título, **negrito**, - lista, - [ ] tarefa) e lê-se formatado.
// Atalho: Ctrl+E alterna entre Ler e Editar. Salva sozinho enquanto você digita.
import { get, update, updateQuiet } from '../store.js';
import { header, icon, refresh, comDesfazer } from '../ui.js';
import { uid, esc, iso, today, br, norm } from '../util.js';
import { renderMd, plain } from '../md.js';

const ui = { open: null, modo: 'ler', filtro: '', param: '' };
const largo = () => matchMedia('(min-width: 900px)').matches;
const nota = (id) => get().notes.find((n) => n.id === id);

function quando(ts) {
  const d = new Date(ts || Date.now());
  const dia = iso(d);
  const hm = d.toTimeString().slice(0, 5);
  return dia === today() ? 'hoje, ' + hm : br(dia) + '/' + dia.slice(0, 4);
}
const tituloDe = (n) => n.title.trim() || 'Sem título';
const previa = (n) => plain(n.body).slice(0, 110) || 'Nota vazia';
const busca = (n) => norm(n.title + ' ' + n.body);

// Nota sem título e sem texto não fica guardada.
function limparVazia() {
  const n = ui.open && nota(ui.open);
  if (n && !n.title.trim() && !n.body.trim()) updateQuiet((s) => { s.notes = s.notes.filter((x) => x.id !== n.id); });
}
function aplicarFiltro() {
  const ws = norm(ui.filtro).trim().split(/\s+/).filter(Boolean);
  document.querySelectorAll('.nt-it').forEach((el) => { el.hidden = !ws.every((w) => el.dataset.busca.includes(w)); });
}

const FERR = [['b', '<b>B</b>', 'Negrito (**texto**)'], ['i', '<i>I</i>', 'Itálico (*texto*)'], ['h', 'H', 'Título (# )'], ['ul', '•', 'Lista (- )'], ['task', '☐', 'Tarefa (- [ ] )'], ['s', '<s>S</s>', 'Riscado (~~texto~~)']];

export function render(params = []) {
  const s = get();
  // link direto para uma nota (pesquisa do topo): #/notas/<id>
  if (params[0] && params[0] !== ui.param && nota(params[0])) { ui.open = params[0]; ui.modo = 'ler'; }
  ui.param = params[0] || '';
  const lista = [...s.notes].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  if (ui.open && !nota(ui.open)) ui.open = null;
  if (!ui.open && largo() && lista.length) ui.open = lista[0].id;
  const n = ui.open && nota(ui.open);
  const ws = norm(ui.filtro).trim().split(/\s+/).filter(Boolean);
  const passa = (x) => ws.every((w) => busca(x).includes(w));

  const itens = lista.map((x) => `<button class="nt-it ${x.id === ui.open ? 'on' : ''}" data-a="abrir" data-id="${x.id}" data-busca="${esc(busca(x))}" ${passa(x) ? '' : 'hidden'}>
      <b>${esc(tituloDe(x))}</b><span>${esc(previa(x))}</span><em>${quando(x.updated)}</em></button>`).join('');

  const editor = !n ? `<div class="nt-vazio">${icon('note', 34)}<div>Nenhuma nota aberta.</div><button class="btn primary" data-a="nova">${icon('plus', 16)} Nova nota</button></div>` : `
    <div class="nt-bar">
      <button class="ibtn nt-back" data-a="fechar" aria-label="Voltar para a lista">${icon('back', 18)}</button>
      ${ui.modo === 'editar' ? `<div class="nt-ferr" role="toolbar" aria-label="Formatação">${FERR.map(([f, l, t]) => `<button data-a="fmt" data-f="${f}" title="${t}" aria-label="${t}">${l}</button>`).join('')}</div>` : ''}
      <span class="grow"></span>
      <span class="tiny nt-quando">Editada ${quando(n.updated)}</span>
      <button class="btn" data-a="modo" title="Ctrl+E">${ui.modo === 'editar' ? icon('book', 16) + ' Ler' : icon('pencil', 16) + ' Editar'}</button>
      <button class="ibtn" data-a="apagar" title="Apagar nota" aria-label="Apagar nota">${icon('trash', 18)}</button>
    </div>
    ${ui.modo === 'editar'
      ? `<input id="nt-title" class="nt-title" data-in="titulo" data-enter="paraCorpo" value="${esc(n.title)}" placeholder="Sem título" maxlength="140" autocomplete="off">
         <textarea id="nt-body" class="nt-body" data-in="corpo" placeholder="Escreva aqui…&#10;&#10;# Título&#10;**negrito**  *itálico*&#10;- item de lista&#10;- [ ] tarefa">${esc(n.body)}</textarea>`
      : `<h1 class="nt-title nt-title-r">${esc(tituloDe(n))}</h1>
         <div class="md" title="Clique duas vezes para editar">${renderMd(n.body) || '<p class="nt-dim">Nota vazia. Clique em Editar para escrever.</p>'}</div>`}`;

  return {
    html: `${header('Notas', lista.length ? lista.length + (lista.length === 1 ? ' nota' : ' notas') : 'Suas anotações')}
      <div class="nt ${n ? 'aberta' : ''}">
        <aside class="nt-lista">
          <div class="nt-tools">
            <input id="nt-q" type="search" data-in="filtro" value="${esc(ui.filtro)}" placeholder="Filtrar notas" autocomplete="off" aria-label="Filtrar notas">
            <button class="btn primary" data-a="nova" title="Nova nota" aria-label="Nova nota">${icon('plus', 16)}</button>
          </div>
          <div class="nt-itens">${itens || '<div class="empty">Nenhuma nota ainda. Clique em + para criar a primeira.</div>'}</div>
        </aside>
        <section class="nt-ed">${editor}</section>
      </div>`,
    after: aplicarFiltro,
    on: {
      filtro: (v) => { ui.filtro = v; aplicarFiltro(); },
      abrir: (d) => { if (d.id === ui.open) return; limparVazia(); ui.open = d.id; const x = nota(d.id); ui.modo = x && (x.title || x.body) ? 'ler' : 'editar'; refresh(); aplicarFiltro(); },
      nova: () => {
        limparVazia();
        const id = uid();
        ui.open = id; ui.modo = 'editar';
        update((st) => { st.notes.push({ id, title: '', body: '', created: Date.now(), updated: Date.now() }); });
        aplicarFiltro();
        setTimeout(() => document.getElementById('nt-title')?.focus(), 30);
      },
      fechar: () => { limparVazia(); ui.open = null; ui.modo = 'ler'; refresh(); aplicarFiltro(); },
      modo: () => alternarModo(),
      apagar: () => {
        const x = nota(ui.open);
        if (!x || !confirm('Apagar a nota "' + tituloDe(x) + '"?')) return;
        ui.open = null;
        update((st) => { st.notes = st.notes.filter((y) => y.id !== x.id); });
      },
      titulo: (v) => salvar({ title: v }),
      paraCorpo: () => document.getElementById('nt-body')?.focus(),
      corpo: (v) => salvar({ body: v }),
      fmt: (d) => formatar(d.f),
      menu: (alvo) => {
        const it = alvo.closest('.nt-it[data-id]'); if (!it) return null;
        const id = it.dataset.id; const x = nota(id); if (!x) return null;
        return [{ label: 'Abrir', icone: 'note', fn: () => it.click() }, { label: 'Abrir para editar', icone: 'pencil', fn: () => { ui.open = id; ui.modo = 'editar'; refresh(); } }, '-',
          { label: 'Excluir nota', icone: 'trash', perigo: true, fn: () => comDesfazer('nota-del:' + id, `.nt-it[data-id="${id}"]`, 'excluir', () => { if (ui.open === id) ui.open = null; update((st) => { st.notes = st.notes.filter((y) => y.id !== id); }); }, 'Nota excluída · ' + tituloDe(x)) }];
      },
      ckLinha: (d) => {
        const x = nota(ui.open);
        if (!x) return;
        const ls = x.body.split('\n');
        const i = Number(d.l);
        ls[i] = /\[ \]/.test(ls[i]) ? ls[i].replace('[ ]', '[x]') : ls[i].replace(/\[[xX]\]/, '[ ]');
        update((st) => { const y = st.notes.find((z) => z.id === x.id); y.body = ls.join('\n'); y.updated = Date.now(); });
      }
    }
  };
}

// Salva enquanto digita, sem redesenhar a tela; só atualiza o item da lista.
function salvar(campos) {
  const id = ui.open;
  updateQuiet((st) => { const x = st.notes.find((y) => y.id === id); if (x) Object.assign(x, campos, { updated: Date.now() }); });
  const x = nota(id);
  const el = document.querySelector(`.nt-it[data-id="${id}"]`);
  if (x && el) {
    el.querySelector('b').textContent = tituloDe(x);
    el.querySelector('span').textContent = previa(x);
    el.querySelector('em').textContent = quando(x.updated);
    el.dataset.busca = busca(x);
    const lista = el.parentElement;
    if (lista.firstElementChild !== el) lista.prepend(el); // a mais recente sobe
  }
  const q = document.querySelector('.nt-quando');
  if (q && x) q.textContent = 'Editada ' + quando(x.updated);
}

function alternarModo() {
  if (!ui.open) return;
  ui.modo = ui.modo === 'editar' ? 'ler' : 'editar';
  refresh(); aplicarFiltro();
  if (ui.modo === 'editar') setTimeout(() => { const t = document.getElementById('nt-body'); if (t) { t.focus(); t.selectionStart = t.selectionEnd = t.value.length; } }, 20);
}

// Botões de formatação: envolvem a seleção ou põem o símbolo no início da linha.
function formatar(f) {
  const t = document.getElementById('nt-body');
  if (!t) return;
  const { selectionStart: a, selectionEnd: b, value: v } = t;
  const sel = v.slice(a, b);
  let novo, ini, fim;
  const envolver = (m) => { const txt = sel || 'texto'; novo = v.slice(0, a) + m + txt + m + v.slice(b); ini = a + m.length; fim = ini + txt.length; };
  const prefixo = (p) => {
    const li = v.lastIndexOf('\n', a - 1) + 1;
    const linha = v.slice(li, v.indexOf('\n', a) < 0 ? v.length : v.indexOf('\n', a));
    if (linha.startsWith(p)) { novo = v.slice(0, li) + linha.slice(p.length) + v.slice(li + linha.length); ini = fim = Math.max(li, a - p.length); }
    else { novo = v.slice(0, li) + p + v.slice(li); ini = a + p.length; fim = b + p.length; }
  };
  if (f === 'b') envolver('**'); else if (f === 'i') envolver('*'); else if (f === 's') envolver('~~');
  else if (f === 'h') prefixo('# '); else if (f === 'ul') prefixo('- '); else if (f === 'task') prefixo('- [ ] ');
  t.value = novo;
  t.focus(); t.setSelectionRange(ini, fim);
  salvar({ body: novo });
}

// Ctrl+E alterna Ler/Editar; clique duplo no texto abre para editar.
document.addEventListener('keydown', (e) => {
  if (!location.hash.startsWith('#/notas') || !ui.open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') { e.preventDefault(); alternarModo(); }
});
document.addEventListener('dblclick', (e) => {
  if (location.hash.startsWith('#/notas') && ui.modo === 'ler' && e.target.closest('.md') && !e.target.closest('a,button')) alternarModo();
});
