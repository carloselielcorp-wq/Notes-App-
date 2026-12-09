// Aba com o nome do usuário (Menu): perfil e preferências do app
import { get, update, LOJAS } from '../store.js';
import { header, chips, sw, toast, refresh } from '../ui.js';
import { esc } from '../util.js';

export const NOME_PADRAO = 'Carlos Eliel';
export const nomeMenu = () => (get().user.name || '').trim() || NOME_PADRAO;
export const iniciais = () => {
  const u = get().user;
  if (u.initials && u.initials !== 'MR') return u.initials;
  return nomeMenu().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
};

// foto do perfil: um bichinho pronto (emoji com fundo) ou uma foto enviada do aparelho
export const BICHOS = [['🐶', '#F4C27A'], ['🐱', '#F2A97E'], ['🦊', '#F08A4B'], ['🐼', '#CBD5E1'], ['🐨', '#A8B4C4'], ['🦁', '#E9B949'], ['🐯', '#F59E5B'], ['🐸', '#86C77A'], ['🐧', '#7FA7D9'], ['🦉', '#B59273'], ['🐢', '#6FBF8E'], ['🐬', '#6EC1E4'], ['🐰', '#F3B6C8'], ['🐻', '#B07D57'], ['🦜', '#5CC48A'], ['🐴', '#C49A6C']];
export function avatar(cls = 'sb-av') {
  const u = get().user;
  if (u.foto && /^data:image\//.test(u.foto)) return `<span class="${cls} av-foto" style="background-image:url('${u.foto}')" aria-hidden="true"></span>`;
  const b = BICHOS.find((x) => x[0] === u.bicho);
  if (b) return `<span class="${cls} av-bicho" style="background:${b[1]}" aria-hidden="true">${b[0]}</span>`;
  return `<span class="${cls}" aria-hidden="true">${esc(iniciais())}</span>`;
}
// reduz a foto para 192 px (quadrada, recorte do centro) para não pesar nos dados
function reduzir(file) {
  return new Promise((ok, erro) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const n = 192, c = document.createElement('canvas'), l = Math.min(img.width, img.height);
      c.width = c.height = n;
      c.getContext('2d').drawImage(img, (img.width - l) / 2, (img.height - l) / 2, l, l, 0, 0, n, n);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Não consegui abrir essa imagem')); };
    img.src = url;
  });
}

const temaAtual =() => document.documentElement.dataset.theme || 'light';
function setTema(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('mr-tema', t); } catch (e) { /* ok */ }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#161617' : '#E8E8ED');
}

export function render() {
  const s = get();
  const u = s.user;
  const st = s.settings || {};
  const lojas = u.lojas && u.lojas.length ? u.lojas : LOJAS;
  const linha = (titulo, sub, ctrl) => `<div class="pf-l"><div class="grow"><div class="pf-lt">${titulo}</div>${sub ? `<div class="tiny">${sub}</div>` : ''}</div>${ctrl}</div>`;
  return {
    html: `${header(esc(nomeMenu()), 'Perfil e preferências')}
      <section class="card pf-top">
        ${avatar('pf-av')}
        <div class="grow"><div class="pf-nome">${esc(nomeMenu())}</div>
          <div class="small">${esc(u.cargo || 'Cargo não informado')} · ${esc(lojas.join(' e '))}</div></div>
      </section>
      <section class="card"><div class="card-h"><span class="t">Foto do perfil</span></div>
        <div class="pf-bichos">${BICHOS.map(([e, c]) => `<button class="pf-bicho ${!u.foto && u.bicho === e ? 'on' : ''}" style="background:${c}" data-a="bicho" data-v="${e}" aria-label="Usar ${e} como foto">${e}</button>`).join('')}</div>
        <div class="grid2 mt12"><label class="btn" for="pf-foto">Enviar uma foto<input id="pf-foto" type="file" accept="image/*" data-ch="foto" hidden></label>
          <button class="btn" data-a="semFoto" ${u.foto || u.bicho ? '' : 'disabled'}>Usar as iniciais</button></div>
        <div class="tiny mt12">Escolha um bichinho ou envie a foto do seu pet. A foto fica pequena para não pesar.</div>
      </section>
      <section class="card"><div class="card-h"><span class="t">Perfil</span></div>
        <div class="field"><label for="pf-nm">Nome</label><input id="pf-nm" value="${esc(u.name || NOME_PADRAO)}" data-ch="nome" autocomplete="off"></div>
        <div class="grid2">
          <div class="field"><label for="pf-ini">Iniciais</label><input id="pf-ini" maxlength="3" value="${esc(iniciais())}" data-ch="ini" autocomplete="off"></div>
          <div class="field"><label for="pf-cg">Cargo</label><input id="pf-cg" value="${esc(u.cargo || '')}" data-ch="cargo" placeholder="Ex.: Consultor" autocomplete="off"></div>
        </div>
        <div class="field"><label>Lojas que você acompanha</label>${chips(LOJAS.map((l) => ({ v: l, label: l, on: lojas.includes(l) })), 'loja')}</div>
      </section>
      <section class="card"><div class="card-h"><span class="t">Preferências</span></div>
        ${linha('Tema', '', chips([{ v: 'light', label: 'Claro', on: temaAtual() !== 'dark' }, { v: 'dark', label: 'Escuro', on: temaAtual() === 'dark' }], 'tema'))}
        ${linha('Avisos do dia ao abrir', 'Mostra o que vence hoje na primeira vez que você abre o app no dia', sw(!st.semAvisoAoAbrir, 'avAbrir', 'Avisos do dia ao abrir'))}
        ${linha('Saudação com seu nome', 'No Início: "Bom dia, ' + esc(nomeMenu().split(' ')[0]) + '"', sw(!st.semSaudacao, 'saud', 'Saudação com seu nome'))}
        ${linha('Ordem do menu', 'Arraste os itens do menu para mudar; aqui volta ao padrão', `<button class="btn sm" data-a="ordem">Restaurar</button>`)}
      </section>`,
    on: {
      nome: (v) => { update((s2) => { s2.user.name = String(v).trim(); }); },
      ini: (v) => { update((s2) => { s2.user.initials = String(v).toUpperCase().slice(0, 3); }); },
      cargo: (v) => { update((s2) => { s2.user.cargo = String(v).trim(); }); },
      loja: (d) => update((s2) => {
        const cur = s2.user.lojas && s2.user.lojas.length ? [...s2.user.lojas] : [...LOJAS];
        const i = cur.indexOf(d.v);
        if (i >= 0) { if (cur.length === 1) { toast('Deixe pelo menos uma loja'); return; } cur.splice(i, 1); } else cur.push(d.v);
        s2.user.lojas = LOJAS.filter((l) => cur.includes(l));
      }),
      bicho: (d) => update((s2) => { s2.user.bicho = d.v; s2.user.foto = ''; }),
      semFoto: () => update((s2) => { s2.user.bicho = ''; s2.user.foto = ''; }),
      foto: async (_, __, el) => {
        const f = el.files && el.files[0];
        if (!f) return;
        try { const url = await reduzir(f); update((s2) => { s2.user.foto = url; s2.user.bicho = ''; }); toast('Foto do perfil atualizada'); } catch (e) { toast(e.message); }
      },
      tema: (d) => { setTema(d.v); refresh(); },
      avAbrir: () => update((s2) => { s2.settings.semAvisoAoAbrir = !s2.settings.semAvisoAoAbrir; }),
      saud: () => update((s2) => { s2.settings.semSaudacao = !s2.settings.semSaudacao; }),
      ordem: () => { update((s2) => { s2.settings.ordemMenu = []; }); toast('Menu na ordem padrão'); }
    }
  };
}
