import { get, update, LOJAS } from '../store.js';
import { header, icon, chips, refresh, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { today, esc, uid, monthKey, addMonths, monthName, fmtNum } from '../util.js';

const ui = { sel: null };
const MS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const short = (mk) => MS[Number(mk.slice(5, 7)) - 1];
const meets = (ind, v) => (ind.up ? v >= ind.meta : v <= ind.meta);

export function render(params) {
  const s = get();
  if (params && params[0]) { ui.sel = params[0]; history.replaceState(null, '', '#/indicadores'); }
  let ind = s.inds.find((i) => i.name === ui.sel) || s.inds[0];
  if (ind) ui.sel = ind.name;
  const cur = monthKey(today());
  const months = Array.from({ length: 6 }, (_, i) => addMonths(cur, i - 5));

  const chart = (loja) => {
    const vals = months.map((mk) => { const v = ind.v[loja] ? ind.v[loja][mk] : undefined; return v === undefined || v === null || v === '' ? null : Number(v); });
    const nums = vals.filter((v) => v !== null);
    const lo0 = Math.min(ind.meta, ...(nums.length ? nums : [ind.meta]));
    const hi0 = Math.max(ind.meta, ...(nums.length ? nums : [ind.meta]));
    const pad = Math.max(1, (hi0 - lo0) * 0.25);
    const lo = Math.max(0, lo0 - pad), hi = hi0 + pad * 0.4;
    const h = (v) => Math.max(6, ((v - lo) / (hi - lo)) * 100);
    const last = [...vals].reverse().find((v) => v !== null);
    const lastIdx = vals.lastIndexOf(last ?? -999);
    const prev = lastIdx > 0 ? vals.slice(0, lastIdx).reverse().find((v) => v !== null) : undefined;
    const delta = last != null && prev != null ? last - prev : null;
    return `<section class="card"><div class="card-h"><span class="t">${esc(loja)}</span>
      ${last != null ? `<span class="small">último <b style="color:${meets(ind, last) ? '#2DB36A' : '#FF8A3D'}">${fmtNum(last)}${ind.unit}</b>${delta !== null ? ' · ' + (delta > 0 ? '▲' : delta < 0 ? '▼' : '=') + ' ' + fmtNum(Math.abs(delta)) : ''}</span>` : '<span class="small">sem dados</span>'}</div>
      <div class="chart">
        <div class="meta" style="bottom:${(17 + h(ind.meta) * 0.72 * 1.14).toFixed(1)}px"><em>meta ${fmtNum(ind.meta)}${ind.unit}</em></div>
        ${vals.map((v, i) => `<button class="col" data-a="edit" data-l="${esc(loja)}" data-m="${months[i]}" aria-label="${monthName(months[i])}: ${v === null ? 'sem valor, tocar para preencher' : fmtNum(v) + ind.unit}">
          <b>${v === null ? '' : fmtNum(v)}</b>
          ${v === null ? '<i class="empty"></i>' : `<i style="height:${(h(v) * 0.72).toFixed(1)}%;background:${meets(ind, v) ? '#2DB36A' : '#FF8A3D'}"></i>`}
          <span style="${months[i] === cur ? 'color:var(--text);font-weight:700' : ''}">${short(months[i])}</span></button>`).join('')}
      </div></section>`;
  };

  return {
    html: `${header('Indicadores', 'Últimos 6 meses · toque numa barra para preencher')}
      <div class="mb8">${chips(s.inds.map((i) => ({ v: i.name, label: i.name, on: ind && i.name === ind.name })).concat([{ v: '__new', label: '+ Novo' }]), 'sel')}</div>
      ${ind ? `<div class="between mb8"><span class="small">Meta ${ind.up ? 'mínima' : 'máxima'}: <b style="color:var(--text)">${fmtNum(ind.meta)}${ind.unit}</b> · ${ind.up ? 'quanto maior, melhor' : 'quanto menor, melhor'}</span><button class="pill" data-a="cfg">Ajustar</button></div>
        ${LOJAS.map(chart).join('')}` : '<div class="empty">Nenhum indicador. Toque em + Novo.</div>'}`,
    on: {
      sel: (d) => { if (d.v === '__new') openInd(null); else { ui.sel = d.v; refresh(); } },
      cfg: () => openInd(ind.id),
      edit: (d) => openValue(ind.id, d.l, d.m)
    }
  };
}

function openValue(indId, loja, mk) {
  const ind = get().inds.find((i) => i.id === indId);
  const v0 = ind.v[loja] ? ind.v[loja][mk] : '';
  let val = v0 === undefined || v0 === null ? '' : String(v0).replace('.', ',');
  openSheet(() => ({
    html: `<div class="sheet-t">${esc(ind.name)} · ${esc(loja)}</div>
      <div class="small mb8">${monthName(mk)} de ${mk.slice(0, 4)} · meta ${ind.up ? '≥' : '≤'} ${fmtNum(ind.meta)}${ind.unit}</div>
      <div class="field"><input id="iv" inputmode="decimal" data-in="v" data-enter="save" value="${esc(val)}" placeholder="Valor${ind.unit ? ' em ' + ind.unit : ''}"></div>
      <div class="actions">${val !== '' ? '<button class="btn danger" data-a="clear">Apagar valor</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      v: (x) => { val = x; },
      clear: () => { update((s2) => { const i = s2.inds.find((y) => y.id === indId); delete i.v[loja][mk]; }); closeSheet(); },
      save: () => {
        const n = parseFloat(String(val).replace(',', '.'));
        if (Number.isNaN(n)) { toast('Digite um número'); return; }
        update((s2) => { const i = s2.inds.find((y) => y.id === indId); i.v[loja] = i.v[loja] || {}; i.v[loja][mk] = n; });
        closeSheet(); toast('Salvo');
      }
    }
  }));
  setTimeout(() => document.getElementById('iv')?.focus(), 60);
}

function openInd(id) {
  const ex = id ? get().inds.find((i) => i.id === id) : null;
  const d = ex ? { name: ex.name, unit: ex.unit, meta: String(ex.meta).replace('.', ','), up: ex.up } : { name: '', unit: '%', meta: '', up: true };
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Ajustar indicador' : 'Novo indicador'}</div>
      <div class="field"><label for="in-n">Nome</label><input id="in-n" data-in="name" value="${esc(d.name)}" placeholder="Ex.: Ticket médio" maxlength="40"></div>
      <div class="grid2"><div class="field"><label for="in-m">Meta</label><input id="in-m" inputmode="decimal" data-in="meta" value="${esc(d.meta)}"></div>
      <div class="field"><label for="in-u">Unidade</label><input id="in-u" data-in="unit" value="${esc(d.unit)}" placeholder="%, R$, pts" maxlength="6"></div></div>
      <div class="field"><span class="lbl">Bom resultado é</span>${chips([{ v: '1', label: 'Maior que a meta', on: d.up }, { v: '0', label: 'Menor que a meta', on: !d.up }], 'up')}</div>
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      name: (v) => { d.name = v; }, meta: (v) => { d.meta = v; }, unit: (v) => { d.unit = v; },
      up: (x) => { d.up = x.v === '1'; renderSheet(); },
      del: () => { if (!confirm('Excluir o indicador e todos os valores dele?')) return; update((s2) => { s2.inds = s2.inds.filter((i) => i.id !== id); }); ui.sel = null; closeSheet(); },
      save: () => {
        const meta = parseFloat(String(d.meta).replace(',', '.'));
        if (!d.name.trim() || Number.isNaN(meta)) { toast('Preencha nome e meta'); return; }
        const name = d.name.trim();
        if (get().inds.some((i) => i.name.toLowerCase() === name.toLowerCase() && i.id !== id)) { toast('Já existe um indicador com esse nome'); return; }
        update((s2) => {
          if (ex) Object.assign(s2.inds.find((i) => i.id === id), { name, unit: d.unit.trim(), meta, up: d.up });
          else s2.inds.push({ id: uid(), name, unit: d.unit.trim(), meta, up: d.up, v: Object.fromEntries(LOJAS.map((l) => [l, {}])) });
        });
        ui.sel = name; closeSheet(); toast('Salvo');
      }
    }
  }));
}
