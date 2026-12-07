// Markdown simples (como no Obsidian), seguro: o texto é escapado antes de formatar.
// Suporta: # títulos, **negrito**, *itálico*, ~~riscado~~, `código`, [link](https://…),
// listas (- item, 1. item), tarefas (- [ ] / - [x]), > citação e --- linha.
import { esc } from './util.js';

function inline(t) {
  let s = esc(t);
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/==([^=]+)==/g, '<mark>$1</mark>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + codes[i] + '</code>');
}

// Linhas de tarefa ganham data-l (número da linha) para poder marcar clicando na leitura.
export function renderMd(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  const out = [];
  let list = null; // 'ul' | 'ol'
  let para = [];
  const flushPara = () => { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } };
  const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
  const openList = (k) => { if (list !== k) { closeList(); out.push('<' + k + '>'); list = k; } };

  lines.forEach((ln, i) => {
    let m;
    if (!ln.trim()) { flushPara(); closeList(); return; }
    if ((m = ln.match(/^(#{1,3})\s+(.*)$/))) { flushPara(); closeList(); const n = m[1].length; out.push(`<h${n}>${inline(m[2])}</h${n}>`); return; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(ln)) { flushPara(); closeList(); out.push('<hr>'); return; }
    if ((m = ln.match(/^\s*[-*+]\s+\[( |x|X)\]\s?(.*)$/))) {
      flushPara(); openList('ul');
      const on = m[1] !== ' ';
      out.push(`<li class="task ${on ? 'on' : ''}"><button class="md-ck" data-a="ckLinha" data-l="${i}" aria-pressed="${on}" aria-label="${on ? 'Desmarcar' : 'Marcar'}">${on ? '✓' : ''}</button><span>${inline(m[2])}</span></li>`);
      return;
    }
    if ((m = ln.match(/^\s*[-*+]\s+(.*)$/))) { flushPara(); openList('ul'); out.push('<li>' + inline(m[1]) + '</li>'); return; }
    if ((m = ln.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); openList('ol'); out.push('<li>' + inline(m[1]) + '</li>'); return; }
    if ((m = ln.match(/^>\s?(.*)$/))) { flushPara(); closeList(); out.push('<blockquote>' + inline(m[1]) + '</blockquote>'); return; }
    closeList();
    para.push(ln);
  });
  flushPara(); closeList();
  return out.join('');
}

// Texto corrido para a prévia na lista (sem os símbolos do Markdown)
export const plain = (src) => String(src || '').replace(/^#{1,3}\s+/gm, '').replace(/^\s*[-*+]\s+\[[ xX]\]\s?/gm, '☐ ').replace(/^\s*[-*+]\s+/gm, '• ')
  .replace(/^>\s?/gm, '').replace(/\*\*|~~|==|`|\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
