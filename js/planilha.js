// Leitor leve de planilhas (.xlsx e .csv), sem bibliotecas: abre o .xlsx (que é um zip)
// e devolve as linhas da primeira aba como listas de textos/números.

async function descompactar(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(buf);
}

// Arquivos de dentro do zip: { nome → bytes }
async function abrirZip(ab) {
  const u8 = new Uint8Array(ab), dv = new DataView(ab);
  let fim = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; } }
  if (fim < 0) throw new Error('Arquivo não parece ser uma planilha .xlsx');
  const n = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  const out = {}, dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true);
    const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true);
    const loc = dv.getUint32(p + 42, true);
    const nome = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    const ini = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true);
    out[nome] = { metodo, bytes: u8.subarray(ini, ini + tam) };
    p += 46 + ln + le + lc;
  }
  return out;
}
async function texto(z, nome) {
  const e = z[nome]; if (!e) return '';
  const b = e.metodo === 0 ? e.bytes : await descompactar(e.bytes);
  return new TextDecoder().decode(b);
}
const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const colIdx = (ref) => { const m = /^([A-Z]+)/.exec(ref || ''); let n = 0; for (const c of m ? m[1] : 'A') n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };

async function lerXlsx(ab) {
  const z = await abrirZip(ab);
  const ss = [...xml(await texto(z, 'xl/sharedStrings.xml')).getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent).join(''));
  // primeira aba (pela ordem do workbook; se falhar, sheet1)
  let alvo = 'xl/worksheets/sheet1.xml';
  try {
    const wb = xml(await texto(z, 'xl/workbook.xml')), rels = xml(await texto(z, 'xl/_rels/workbook.xml.rels'));
    const sh = wb.getElementsByTagName('sheet')[0];
    const rid = sh && (sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
    const rel = [...rels.getElementsByTagName('Relationship')].find((r) => r.getAttribute('Id') === rid);
    if (rel) { const t = rel.getAttribute('Target').replace(/^\//, ''); alvo = t.startsWith('xl/') ? t : 'xl/' + t; }
  } catch (e) { /* usa sheet1 */ }
  const doc = xml(await texto(z, alvo));
  return [...doc.getElementsByTagName('row')].map((row) => {
    const linha = [];
    [...row.getElementsByTagName('c')].forEach((c) => {
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
      let val = '';
      if (t === 's') val = v ? ss[Number(v.textContent)] ?? '' : '';
      else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
      else if (t === 'str' || t === 'b' || t === 'e') val = v ? v.textContent : '';
      else val = v ? Number(v.textContent) : '';
      linha[colIdx(c.getAttribute('r'))] = val;
    });
    return Array.from(linha, (x) => (x === undefined ? '' : x));
  });
}

function lerCsv(txt) {
  const sep = (txt.split('\n')[0].match(/;/g) || []).length >= (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const out = []; let linha = [], campo = '', aspas = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (aspas) { if (ch === '"' && txt[i + 1] === '"') { campo += '"'; i++; } else if (ch === '"') aspas = false; else campo += ch; }
    else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ''; }
    else if (ch === '\n') { linha.push(campo.replace(/\r$/, '')); out.push(linha); linha = []; campo = ''; }
    else campo += ch;
  }
  if (campo || linha.length) { linha.push(campo); out.push(linha); }
  return out;
}

// Lê o arquivo escolhido e devolve as linhas (a primeira costuma ser o cabeçalho)
export async function lerPlanilha(file) {
  if (/\.csv$/i.test(file.name)) return lerCsv((await file.text()).replace(/^\uFEFF/, ''));
  if (/\.xls$/i.test(file.name)) throw new Error('Salve a planilha como .xlsx (o formato .xls antigo não abre aqui)');
  if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador não abre .xlsx. Atualize o iPhone ou use o computador.');
  return lerXlsx(await file.arrayBuffer());
}

// Data do Excel (nº de dias desde 30/12/1899) ou texto dd/mm/aaaa → 'aaaa-mm-dd'
export function dataPlanilha(v) {
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(v || '').trim());
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
  return iso ? iso[0] : '';
}
