/* SISCON — Importação de planilhas (Excel/CSV), extrato em PDF e documentos */
'use strict';

// Leitores de Excel e PDF carregados sob demanda (exigem internet no computador do usuário; CSV funciona sem internet)
const LIBS = {
  xlsx: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  pdf: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
};
const _scripts = {};
function carregarScript(url, nome) {
  return _scripts[url] || (_scripts[url] = new Promise((ok, falha) => {
    const s = document.createElement('script'); s.src = url; s.onload = ok;
    s.onerror = () => { delete _scripts[url]; s.remove(); falha(new Error(`Não foi possível carregar o leitor de ${nome}. Verifique a conexão com a internet deste computador${nome === 'Excel' ? ' ou salve a planilha como CSV' : ''}.`)); };
    document.head.appendChild(s);
  }));
}
const normalizar = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
const pad2 = n => String(n).padStart(2, '0');

// ---------------------------------------------------------------- leitura de arquivos
function parseCSV(txt) {
  txt = txt.replace(/^﻿/, '');
  const prim = txt.split(/\r?\n/)[0] || '';
  const conta = c => (prim.match(new RegExp('\\' + c, 'g')) || []).length;
  const sep = conta('\t') > 0 ? '\t' : conta(';') >= conta(',') ? ';' : ',';
  const linhas = []; let lin = [], campo = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { lin.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; lin.push(campo); linhas.push(lin); lin = []; campo = ''; }
    else campo += ch;
  }
  if (campo !== '' || lin.length) { lin.push(campo); linhas.push(lin); }
  return linhas.filter(l => l.some(c => String(c).trim() !== ''));
}
async function textoArquivo(file) {
  const buf = await file.arrayBuffer();
  let t = new TextDecoder('utf-8').decode(buf);
  if (t.includes('�')) t = new TextDecoder('windows-1252').decode(buf); // planilhas salvas pelo Excel em ANSI
  return t;
}
/* devolve { abas: [nomes], ler(nomeAba) -> linhas[][] } */
async function abrirPlanilha(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (['csv', 'txt'].includes(ext)) { const l = parseCSV(await textoArquivo(file)); return { abas: ['Planilha'], ler: () => l }; }
  if (!['xlsx', 'xls', 'xlsm', 'ods'].includes(ext)) throw new Error('Formato não suportado. Use .xlsx, .xls, .ods ou .csv.');
  await carregarScript(LIBS.xlsx, 'Excel');
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
  return { abas: wb.SheetNames, ler: nome => window.XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: '' }).filter(l => l.some(c => String(c).trim() !== '')) };
}
/* texto de um PDF, linha a linha (mantém a ordem visual de cada página) */
async function lerPdfLinhas(file) {
  await carregarScript(LIBS.pdf, 'PDF');
  const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker;
  const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const out = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    const grupos = [];
    tc.items.forEach(it => {
      if (!it.str || !it.str.trim()) return;
      const y = it.transform[5]; let g = grupos.find(g => Math.abs(g.y - y) <= 2.5);
      if (!g) { g = { y, itens: [] }; grupos.push(g); }
      g.itens.push({ x: it.transform[4], s: it.str, w: it.width });
    });
    grupos.sort((a, b) => b.y - a.y).forEach(g => {
      g.itens.sort((a, b) => a.x - b.x);
      let linha = '', fim = null;
      g.itens.forEach(i => { if (fim !== null) { const gap = i.x - fim; linha += gap > 6 ? '   ' : gap > 0.8 ? ' ' : ''; } linha += i.s; fim = i.x + i.w; });
      out.push(linha.replace(/\s+$/, ''));
    });
  }
  if (!out.join('').trim()) throw new Error('Este PDF não contém texto (provavelmente é uma imagem digitalizada). Peça ao banco o extrato em PDF original, CSV ou OFX.');
  return out;
}

// ---------------------------------------------------------------- conversões de valores
const CONV = {
  texto: v => v == null ? '' : String(v).trim(),
  moeda: v => {
    if (v === '' || v == null) return null;
    if (typeof v === 'number') return Math.round(v * 100);
    let s = String(v).trim(); const neg = /^-|-$|^\(.*\)$|\sD$|^D\s/i.test(s) || /-\s*R?\$/.test(s);
    s = s.replace(/[^\d,.]/g, ''); if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    const n = parseFloat(s); return isNaN(n) ? null : Math.round(n * 100) * (neg ? -1 : 1);
  },
  numero: v => {
    if (v === '' || v == null) return null; if (typeof v === 'number') return v;
    let s = String(v).replace(/[^\d,.-]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s); return isNaN(n) ? null : n;
  },
  data: v => {
    if (v === '' || v == null) return '';
    if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5).toISOString().slice(0, 10); // data serial do Excel
    const s = String(v).trim(); let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
    if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; if (+m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > 31) return null; return `${y}-${pad2(m[2])}-${pad2(m[1])}`; }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    return null;
  },
  comp: v => {
    if (v === '' || v == null) return '';
    if (typeof v === 'number' && v > 20000) return CONV.data(v).slice(0, 7);
    const s = normalizar(v); let m = s.match(/^(\d{1,2}) (\d{4})$/); if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${pad2(m[1])}`;
    m = s.match(/^(\d{4}) (\d{1,2})$/); if (m) return `${m[1]}-${pad2(m[2])}`;
    m = s.match(/^([a-z]{3})[a-z]* (\d{2,4})$/); if (m) { const i = MESES.map(x => normalizar(x)).indexOf(m[1]); if (i >= 0) return `${m[2].length === 2 ? '20' + m[2] : m[2]}-${pad2(i + 1)}`; }
    const d = CONV.data(v); return d ? d.slice(0, 7) : null;
  },
  simnao: v => /^(s|sim|x|1|true|verdadeiro|yes|y)$/i.test(String(v == null ? '' : v).trim()),
};
const escolher = (v, lista, padrao) => { const n = normalizar(v); if (!n) return padrao; return lista.find(x => normalizar(x) === n) || lista.find(x => normalizar(x).startsWith(n) || n.startsWith(normalizar(x))) || null; };
const acharConta = v => { const n = normalizar(v); if (!n) return null; return D.contas.find(c => normalizar(c.nome) === n || normalizar(c.banco) === n || normalizar(c.numero) === n || normalizar(c.nome + ' ' + c.banco).includes(n)) || null; };
function acharUnidade(bloco, numero) {
  const nb = normalizar(bloco), nn = normalizar(numero); if (!nn) return null;
  const cand = D.unidades.filter(u => normalizar(u.numero) === nn);
  if (nb) return cand.find(u => normalizar(u.bloco) === nb || normalizar('bloco ' + u.bloco) === nb) || null;
  return cand.length === 1 ? cand[0] : null;
}

// ---------------------------------------------------------------- definição de cada tipo importável
/* campos: [chave, rótulo, obrigatório, conversão, apelidos de cabeçalho] ; montar(r) devolve o registro ou lança erro */
const TIPOS_IMP = {
  unidades: {
    nome: 'Unidades', ic: 'casa', col: 'unidades', desc: 'Apartamentos, casas, salas e outras unidades.',
    campos: [['numero', 'Número / identificação', true, 'texto', ['numero', 'unidade', 'apto', 'apartamento', 'casa', 'sala', 'identificacao', 'n', 'no', 'num']], ['bloco', 'Bloco ou torre', false, 'texto', ['bloco', 'torre', 'quadra', 'edificio']], ['tipo', 'Tipo', false, 'texto', ['tipo', 'tipo de unidade', 'tipo unidade']], ['fracao', 'Fração ideal', false, 'texto', ['fracao', 'fracao ideal', 'fi', 'fracao %']], ['area', 'Área (m²)', false, 'numero', ['area', 'area m2', 'metragem', 'm2', 'area privativa']], ['taxa', 'Taxa personalizada (R$)', false, 'moeda', ['taxa', 'valor da taxa', 'taxa condominial', 'valor condominio']], ['proprietario', 'Proprietário', false, 'texto', ['proprietario', 'dono', 'nome do proprietario']], ['responsavel', 'Morador responsável', false, 'texto', ['responsavel', 'morador', 'morador responsavel', 'ocupante']], ['status', 'Status', false, 'texto', ['status', 'situacao', 'ocupacao']]],
    montar: r => {
      const fs = String(r.fracao || ''); let fr = CONV.numero(fs) || 0; if (fs.includes('%') || fr > 1) fr = fr / 100;
      const tipo = escolher(r.tipo, ['Apartamento', 'Casa', 'Sala comercial', 'Loja', 'Garagem', 'Outro'], 'Apartamento'); if (!tipo) throw new Error(`Tipo “${r.tipo}” inválido`);
      const status = escolher(r.status, ['Ocupada', 'Alugada', 'Vazia', 'Em obras'], 'Ocupada'); if (!status) throw new Error(`Status “${r.status}” inválido`);
      if (r.taxa != null && r.taxa < 0) throw new Error('Taxa negativa');
      return { numero: r.numero, bloco: r.bloco, tipo, fracao: fr, area: r.area || 0, taxa: r.taxa || 0, proprietario: r.proprietario, responsavel: r.responsavel, status };
    },
    resumo: x => `${x.bloco ? x.bloco + '-' : ''}${x.numero} · ${x.tipo}${x.responsavel ? ' · ' + x.responsavel : ''}`,
  },
  moradores: {
    nome: 'Moradores', ic: 'pessoas', col: 'moradores', desc: 'Pessoas vinculadas às unidades já cadastradas.',
    campos: [['nome', 'Nome completo', true, 'texto', ['nome', 'nome completo', 'morador', 'condomino']], ['cpf', 'CPF', false, 'texto', ['cpf', 'documento', 'cpf cnpj']], ['telefone', 'Telefone', false, 'texto', ['telefone', 'celular', 'fone', 'whatsapp', 'contato']], ['email', 'E-mail', false, 'texto', ['email', 'e mail', 'correio eletronico']], ['bloco', 'Bloco', false, 'texto', ['bloco', 'torre']], ['unidade', 'Unidade', true, 'texto', ['unidade', 'apto', 'apartamento', 'numero', 'casa', 'sala']], ['vinculo', 'Vínculo', false, 'texto', ['vinculo', 'tipo', 'tipo de vinculo', 'relacao']], ['entrada', 'Data de entrada', false, 'data', ['entrada', 'data de entrada', 'desde', 'data entrada']], ['status', 'Status', false, 'texto', ['status', 'situacao']], ['responsavel', 'Responsável (sim/não)', false, 'simnao', ['responsavel', 'responsavel financeiro', 'titular']]],
    montar: r => {
      const u = acharUnidade(r.bloco, r.unidade); if (!u) throw new Error(`Unidade ${r.bloco ? r.bloco + '-' : ''}${r.unidade} não encontrada${!r.bloco ? ' (informe o bloco)' : ''}`);
      const cpf = r.cpf ? MASCARAS.cpf(r.cpf) : ''; if (cpf && cpf.length !== 14) throw new Error('CPF inválido');
      const vinculo = escolher(r.vinculo, ['Proprietário', 'Inquilino', 'Dependente'], 'Proprietário'); if (!vinculo) throw new Error(`Vínculo “${r.vinculo}” inválido`);
      if (r.entrada === null) throw new Error('Data de entrada inválida');
      if (r.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) throw new Error('E-mail inválido');
      return { nome: r.nome, cpf, telefone: r.telefone ? MASCARAS.tel(r.telefone) : '', email: r.email, unidadeId: u.id, vinculo, entrada: r.entrada || hoje(), status: escolher(r.status, ['Ativo', 'Inativo'], 'Ativo') || 'Ativo', responsavel: r.responsavel, app: false };
    },
    resumo: x => `${x.nome} · ${nomeU(D.uMap[x.unidadeId])} · ${x.vinculo}`,
  },
  despesas: {
    nome: 'Despesas / contas a pagar', ic: 'carteira', col: 'despesas', conta: true, desc: 'Despesas pagas ou pendentes, com fornecedor e vencimento.',
    campos: [['descricao', 'Descrição', true, 'texto', ['descricao', 'historico', 'despesa', 'item', 'discriminacao']], ['fornecedor', 'Fornecedor', false, 'texto', ['fornecedor', 'favorecido', 'beneficiario', 'empresa']], ['categoria', 'Categoria', false, 'texto', ['categoria', 'grupo', 'conta contabil', 'plano de contas', 'classificacao']], ['nf', 'Nota fiscal', false, 'texto', ['nf', 'nota fiscal', 'nota', 'documento', 'n nf']], ['valor', 'Valor (R$)', true, 'moeda', ['valor', 'valor r', 'valor total', 'total', 'montante']], ['vencimento', 'Vencimento', true, 'data', ['vencimento', 'data de vencimento', 'venc', 'data']], ['pagamento', 'Data de pagamento', false, 'data', ['pagamento', 'data de pagamento', 'pago em', 'data pagamento', 'quitacao']], ['competencia', 'Competência', false, 'comp', ['competencia', 'mes', 'referencia', 'mes referencia']], ['conta', 'Conta bancária', false, 'texto', ['conta', 'conta bancaria', 'banco']], ['recorrencia', 'Recorrência', false, 'texto', ['recorrencia', 'recorrente', 'frequencia']]],
    montar: (r, op) => {
      if (!r.valor) throw new Error('Valor inválido'); if (r.vencimento === null) throw new Error('Vencimento inválido'); if (r.pagamento === null) throw new Error('Data de pagamento inválida'); if (r.competencia === null) throw new Error('Competência inválida');
      const conta = r.conta ? acharConta(r.conta) : null; if (r.conta && !conta) throw new Error(`Conta “${r.conta}” não encontrada`);
      const contaId = (conta || {}).id || op.contaId; if (r.pagamento && !contaId) throw new Error('Cadastre uma conta bancária para despesas pagas');
      return { descricao: r.descricao, fornecedor: r.fornecedor, categoria: escolher(r.categoria, catDespesa(), 'Outros') || r.categoria, nf: r.nf, valor: Math.abs(r.valor), vencimento: r.vencimento, competencia: r.competencia || r.vencimento.slice(0, 7), status: r.pagamento ? 'paga' : 'pendente', pagamento: r.pagamento || '', contaId, recorrencia: /mens/i.test(r.recorrencia || '') ? 'Mensal' : 'Não recorrente', anexos: [], obs: 'Importada de planilha' };
    },
    resumo: x => `${x.descricao} · ${brl(x.valor)} · venc. ${dt(x.vencimento)} · ${x.status}`,
  },
  receitas: {
    nome: 'Receitas', ic: 'dinheiro', col: 'receitas', conta: true, desc: 'Receitas recebidas ou previstas (exceto pagamentos de boletos).',
    campos: [['descricao', 'Descrição', true, 'texto', ['descricao', 'historico', 'receita', 'item']], ['categoria', 'Categoria', false, 'texto', ['categoria', 'grupo', 'classificacao']], ['valor', 'Valor (R$)', true, 'moeda', ['valor', 'valor r', 'total', 'montante']], ['recebimento', 'Data de recebimento', false, 'data', ['recebimento', 'data de recebimento', 'data', 'recebido em', 'pagamento']], ['competencia', 'Competência', false, 'comp', ['competencia', 'mes', 'referencia']], ['forma', 'Forma de recebimento', false, 'texto', ['forma', 'forma de recebimento', 'meio', 'forma de pagamento']], ['bloco', 'Bloco', false, 'texto', ['bloco', 'torre']], ['unidade', 'Unidade', false, 'texto', ['unidade', 'apto', 'apartamento']], ['conta', 'Conta bancária', false, 'texto', ['conta', 'conta bancaria', 'banco']]],
    montar: (r, op) => {
      if (!r.valor) throw new Error('Valor inválido'); if (r.recebimento === null) throw new Error('Data de recebimento inválida'); if (r.competencia === null) throw new Error('Competência inválida');
      const u = r.unidade ? acharUnidade(r.bloco, r.unidade) : null; if (r.unidade && !u) throw new Error(`Unidade ${r.unidade} não encontrada`);
      const conta = r.conta ? acharConta(r.conta) : null; if (r.conta && !conta) throw new Error(`Conta “${r.conta}” não encontrada`);
      const contaId = (conta || {}).id || op.contaId; if (r.recebimento && !contaId) throw new Error('Cadastre uma conta bancária para receitas recebidas');
      return { descricao: r.descricao, categoria: escolher(r.categoria, catReceita(), 'Outros') || r.categoria, valor: Math.abs(r.valor), unidadeId: u ? u.id : '', competencia: r.competencia || (r.recebimento ? r.recebimento.slice(0, 7) : mesAtual()), status: r.recebimento ? 'recebida' : 'prevista', recebimento: r.recebimento || '', forma: escolher(r.forma, ['Pix', 'Boleto', 'Transferência', 'Dinheiro', 'Cartão', 'Crédito em conta'], 'Crédito em conta') || r.forma, contaId, anexos: [], obs: 'Importada de planilha' };
    },
    resumo: x => `${x.descricao} · ${brl(x.valor)} · ${x.status === 'recebida' ? 'recebida em ' + dt(x.recebimento) : 'prevista'}`,
  },
  extrato: {
    nome: 'Extrato bancário', ic: 'banco', col: 'extrato', conta: true, contaObrigatoria: true, desc: 'Movimentações do banco para a conciliação. Também aceita PDF.',
    campos: [['data', 'Data', true, 'data', ['data', 'data lancamento', 'data movimento', 'dt', 'data mov']], ['descricao', 'Histórico', true, 'texto', ['historico', 'descricao', 'lancamento', 'detalhe', 'memo']], ['valor', 'Valor (+ crédito / − débito)', false, 'moeda', ['valor', 'valor r', 'quantia', 'montante']], ['credito', 'Crédito (entradas)', false, 'moeda', ['credito', 'entrada', 'entradas', 'creditos']], ['debito', 'Débito (saídas)', false, 'moeda', ['debito', 'saida', 'saidas', 'debitos']]],
    montar: r => {
      if (r.data === null || !r.data) throw new Error('Data inválida');
      let v = r.valor; if (v == null || v === 0) v = (r.credito ? Math.abs(r.credito) : 0) - (r.debito ? Math.abs(r.debito) : 0);
      if (!v) throw new Error('Sem valor (informe a coluna Valor ou Crédito/Débito)');
      if (/^saldo\b/i.test(normalizar(r.descricao))) throw new Error('Linha de saldo (ignorada)');
      return { data: r.data, descricao: r.descricao, valor: v };
    },
    resumo: x => `${dt(x.data)} · ${x.descricao} · ${brl(x.valor)}`,
  },
};

/* extrai movimentações de linhas de texto de um extrato em PDF */
function extratoDoPdf(linhas, ano) {
  const din = '-?\\s?(?:R\\$\\s?)?\\d{1,3}(?:\\.\\d{3})*,\\d{2}\\s?[CD-]?';
  const re = new RegExp(`^\\s*(\\d{2}[\\/.]\\d{2}(?:[\\/.]\\d{2,4})?)\\s+(.+?)\\s+(${din})(?:\\s+(${din}))?\\s*$`, 'i');
  const out = []; let anoAtual = ano;
  linhas.forEach((l, i) => {
    const anoTxt = l.match(/\b(20\d{2})\b/); if (anoTxt && !re.test(l)) anoAtual = anoTxt[1];
    const m = l.match(re); if (!m) return;
    const hist = m[2].replace(/\s{2,}/g, ' ').replace(/\s\d{3,}$/, '').trim();
    if (/^saldo|saldo anterior|saldo do dia|saldo final|s a l d o/i.test(hist)) return;
    let dataTxt = m[1].replace(/\./g, '/'); if (dataTxt.length === 5) dataTxt += '/' + anoAtual;
    const data = CONV.data(dataTxt); let valor = CONV.moeda(m[3].replace(/\s/g, ' '));
    if (/D\s*$/i.test(m[3]) && valor > 0) valor = -valor;
    if (!data || !valor) return;
    out.push({ _linha: i + 1, data, descricao: hist, valor, _origem: l });
  });
  return out;
}

// ---------------------------------------------------------------- estado e ações da tela
const IMP = () => S.ui.imp || (S.ui.imp = { tipo: 'unidades', etapa: 'arquivo' });
const podeImportar = t => pode(TIPOS_IMP[t].col);
function mapearAuto(tipo, cab) {
  const mapa = {}; const usados = new Set();
  TIPOS_IMP[tipo].campos.forEach(([k, , , , apelidos]) => {
    const i = cab.findIndex((h, j) => !usados.has(j) && apelidos.includes(normalizar(h)));
    const j = i >= 0 ? i : cab.findIndex((h, j2) => !usados.has(j2) && apelidos.some(a => a.length > 3 && normalizar(h).includes(a)));
    if (j >= 0) { mapa[k] = j; usados.add(j); }
  });
  return mapa;
}
ACOES.impTipo = el => { S.ui.imp = { tipo: el.dataset.t, etapa: 'arquivo' }; render(); };
ACOES.impReiniciar = () => { const t = IMP().tipo; S.ui.imp = { tipo: t, etapa: 'arquivo' }; render(); };
ACOES.impModelo = () => {
  const t = TIPOS_IMP[IMP().tipo];
  const ex = { unidades: ['101', 'A', 'Apartamento', '0,8333%', '72', '', 'Nome do proprietário', 'Nome do responsável', 'Ocupada'], moradores: ['Maria da Silva', '123.456.789-00', '(19) 99999-0000', 'maria@email.com', 'A', '101', 'Proprietário', '01/03/2024', 'Ativo', 'sim'], despesas: ['Conta de energia', 'CPFL', 'Água e energia', '12345', '1.250,90', '28/10/2026', '', '10/2026', '', 'Mensal'], receitas: ['Aluguel do salão', 'Aluguel de áreas comuns', '400,00', '15/10/2026', '10/2026', 'Pix', 'A', '101', ''], extrato: ['05/10/2026', 'PIX RECEBIDO FULANO', '835,00', '', ''] }[IMP().tipo];
  baixarCSV('modelo-importacao-' + IMP().tipo, t.campos.map(c => c[1]), [ex]);
};
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'imp-arquivo' && el.files[0]) {
    const st = IMP(); const f = el.files[0];
    if (/\.pdf$/i.test(f.name)) { return lerPdfExtrato(f); }
    try {
      toast('Lendo ' + f.name + '…', 'info');
      st.planilha = await abrirPlanilha(f); st.arquivo = f.name; st.aba = st.planilha.abas[0];
      prepararAba(); render();
    } catch (er) { toast(er.message, 'erro'); el.value = ''; }
  }
  if (el.id === 'imp-aba') { IMP().aba = el.value; prepararAba(); render(); }
  if (el.id === 'imp-cab') { IMP().linhaCab = +el.value; prepararAba(true); render(); }
});
function prepararAba(manterCab) {
  const st = IMP(); const linhas = st.planilha.ler(st.aba);
  if (!manterCab) { // cabeçalho = primeira linha com 2+ células de texto
    st.linhaCab = Math.max(0, linhas.findIndex(l => l.filter(c => typeof c === 'string' && c.trim() && CONV.numero(c) === null).length >= 2));
  }
  st.linhas = linhas; st.cab = (linhas[st.linhaCab] || []).map(c => String(c).trim());
  st.mapa = mapearAuto(st.tipo, st.cab); st.etapa = 'mapear'; st.validacao = null;
}
async function lerPdfExtrato(f) {
  const st = IMP();
  if (st.tipo !== 'extrato') { toast('PDF só pode ser importado como extrato bancário. Para guardar PDFs, use “Documentos em PDF”.', 'erro'); return; }
  try {
    toast('Lendo o PDF ' + f.name + '…', 'info');
    const linhas = await lerPdfLinhas(f); const regs = extratoDoPdf(linhas, hoje().slice(0, 4));
    st.arquivo = f.name; st.pdfLinhas = linhas.length;
    if (!regs.length) { toast('Nenhuma movimentação reconhecida no PDF. Verifique se é um extrato com colunas de data, histórico e valor.', 'erro'); return; }
    st.validacao = regs.map(r => ({ linha: r._linha, dados: { data: r.data, descricao: r.descricao, valor: r.valor }, origem: r._origem }));
    st.etapa = 'revisar'; st.dePdf = true; render();
  } catch (er) { toast(er.message, 'erro'); }
}
ACOES.impValidar = async el => {
  const st = IMP(); const def = TIPOS_IMP[st.tipo];
  def.campos.forEach(([k]) => { const s = $('#imp-map-' + k); if (s) { if (s.value === '') delete st.mapa[k]; else st.mapa[k] = +s.value; } });
  const cs = $('#imp-conta'); st.contaId = cs ? cs.value : '';
  const falta = def.campos.filter(c => c[2] && st.mapa[c[0]] == null && !(st.tipo === 'extrato' && c[0] === 'valor'));
  if (st.tipo === 'extrato' && st.mapa.valor == null && st.mapa.credito == null && st.mapa.debito == null) return toast('Indique a coluna de valor ou as colunas de crédito/débito.', 'erro');
  if (falta.length) return toast('Indique a coluna de: ' + falta.map(c => c[1]).join(', '), 'erro');
  if (def.contaObrigatoria && !st.contaId) return toast('Selecione a conta bancária.', 'erro');
  const res = st.linhas.slice(st.linhaCab + 1).map((l, i) => {
    const linha = st.linhaCab + i + 2; const r = {};
    def.campos.forEach(([k, , , conv]) => { r[k] = st.mapa[k] == null ? (conv === 'moeda' || conv === 'numero' ? null : '') : CONV[conv](l[st.mapa[k]]); });
    try {
      const falt = def.campos.find(([k, , req]) => req && (r[k] === '' || r[k] == null) && !(st.tipo === 'extrato' && k === 'valor'));
      if (falt) { const bruto = l[st.mapa[falt[0]]]; throw new Error(`${falt[1]} ${bruto === '' || bruto == null ? 'vazio' : `inválido (“${String(bruto).slice(0, 20)}”)`}`); }
      return { linha, dados: def.montar(r, { contaId: st.contaId }) };
    } catch (er) { return { linha, erro: er.message }; }
  });
  // conferência no servidor (duplicidades, regras) sem gravar nada
  if (st.tipo !== 'extrato') {
    const ok = res.filter(x => x.dados);
    if (ok.length) {
      el.disabled = true; el.innerHTML = '<span class="giro"></span> Conferindo…';
      try {
        const v = await api('POST', '/importar/' + def.col, { condoId: S.condoId, simular: true, registros: ok.map(x => Object.assign({ _linha: x.linha }, x.dados)) });
        v.erros.forEach(e => { const x = res.find(y => y.linha === e.linha); if (x) { x.erro = e.erro; delete x.dados; } });
      } catch (er) { toast(er.message, 'erro'); el.disabled = false; el.textContent = 'Validar dados'; return; }
    }
  }
  st.validacao = res; st.etapa = 'revisar'; st.dePdf = false; render();
};
ACOES.impConfirmar = async el => {
  const st = IMP(); const def = TIPOS_IMP[st.tipo]; const ok = st.validacao.filter(x => x.dados);
  if (!ok.length) return toast('Não há linhas válidas para importar.', 'erro');
  if (st.tipo === 'extrato' && !st.contaId) { const cs = $('#imp-conta'); st.contaId = cs ? cs.value : ''; if (!st.contaId) return toast('Selecione a conta bancária.', 'erro'); }
  const rid = st.rid || (st.rid = uuid());
  const r = await executar(() => st.tipo === 'extrato'
    ? api('POST', '/extrato/importar', { contaId: st.contaId, linhas: ok.map(x => x.dados) }, rid)
    : api('POST', '/importar/' + def.col, { condoId: S.condoId, ignorarErros: true, registros: ok.map(x => Object.assign({ _linha: x.linha }, x.dados)) }, rid), null, el).catch(() => null);
  if (!r) return;
  st.resultado = st.tipo === 'extrato' ? { importados: r.novos, repetidos: r.repetidos, erros: [] } : r;
  st.etapa = 'fim'; render();
  toast(`${st.resultado.importados} registro(s) importado(s).`, 'ok');
};
ACOES.impErrosCSV = () => { const st = IMP(); baixarCSV('erros-importacao', ['Linha', 'Erro'], st.validacao.filter(x => x.erro).map(x => [x.linha, x.erro])); };

// documentos (atas, contratos, laudos…) ficam no módulo Documentos — ver p-gestao.js

// ---------------------------------------------------------------- tela (aba Importação das Configurações)
function paginaImportacao() {
  const st = IMP(); const tipos = Object.entries(TIPOS_IMP).filter(([k]) => podeImportar(k));
  if (!D.condo) return `<div class="card">${estadoVazio('Cadastre um condomínio primeiro', 'As importações são feitas para o condomínio selecionado.', 'predio')}</div>`;
  if (!tipos.find(([k]) => k === st.tipo) && tipos.length) st.tipo = tipos[0][0];
  const def = TIPOS_IMP[st.tipo];
  let corpo = '';
  if (!tipos.length) corpo = estadoVazio('Sem permissão para importar', 'Seu perfil não pode cadastrar estes dados.', 'escudo');
  else if (st.etapa === 'arquivo') {
    corpo = `<div class="imp-tipos">${tipos.map(([k, t]) => `<button class="imp-tipo ${k === st.tipo ? 'ativo' : ''}" data-act="impTipo" data-t="${k}"><span class="ic">${ic(t.ic, 18)}</span><b>${t.nome}</b><small>${t.desc}</small></button>`).join('')}</div>
      <div class="imp-drop mt"><div class="ic">${ic('subir', 26)}</div>
        <b>Selecione o arquivo de ${def.nome.toLowerCase()}</b>
        <span class="muted">Excel (.xlsx, .xls), LibreOffice (.ods) ou CSV${st.tipo === 'extrato' ? ' — ou o extrato em PDF do banco' : ''}</span>
        <label class="btn mt">${ic('subir', 16)} Escolher arquivo<input type="file" id="imp-arquivo" accept=".xlsx,.xls,.xlsm,.ods,.csv,.txt${st.tipo === 'extrato' ? ',.pdf' : ''}" hidden></label>
        <button class="btn fantasma peq" data-act="impModelo">${ic('baixar', 14)} Baixar planilha modelo</button></div>
      ${st.tipo === 'moradores' && !D.unidades.length ? `<div class="aviso laranja mt">${ic('alerta', 16)}<span>Cadastre ou importe as unidades antes dos moradores.</span></div>` : ''}
      ${def.conta && !D.contas.length ? `<div class="aviso laranja mt">${ic('alerta', 16)}<span>Nenhuma conta bancária cadastrada. Cadastre em Financeiro › Contas bancárias.</span></div>` : ''}`;
  } else if (st.etapa === 'mapear') {
    const amostra = st.linhas.slice(st.linhaCab + 1, st.linhaCab + 4);
    corpo = `<div class="imp-arq">${ic('relatorio', 18)}<div><b>${esc(st.arquivo)}</b><small>${st.linhas.length - st.linhaCab - 1} linha(s) de dados · importando como <b>${def.nome}</b></small></div><button class="btn fantasma peq" data-act="impReiniciar">Trocar arquivo</button></div>
      <div class="filtros mt">${st.planilha.abas.length > 1 ? `<label class="muted peq">Aba <select id="imp-aba">${st.planilha.abas.map(a => `<option ${a === st.aba ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>` : ''}
        <label class="muted peq">Linha do cabeçalho <select id="imp-cab">${st.linhas.slice(0, 15).map((l, i) => `<option value="${i}" ${i === st.linhaCab ? 'selected' : ''}>${i + 1}: ${esc(l.slice(0, 4).join(' | ').slice(0, 60))}</option>`).join('')}</select></label>
        ${def.conta ? `<label class="muted peq">Conta bancária ${def.contaObrigatoria ? '' : 'padrão'} <select id="imp-conta">${def.contaObrigatoria ? '' : '<option value="">—</option>'}${D.contas.map(c => `<option value="${c.id}" ${c.id === (st.contaId || (D.contas[0] || {}).id) ? 'selected' : ''}>${esc(c.nome + ' · ' + c.banco)}</option>`).join('')}</select></label>` : ''}</div>
      <h3 class="mt" style="font-size:15px">Relacione as colunas</h3><p class="muted peq" style="margin:4px 0 12px">Reconhecemos as colunas pelos nomes do cabeçalho. Confira e ajuste se necessário. Campos com * são obrigatórios.</p>
      <div class="tabela-wrap"><table><thead><tr><th>Campo do SISCON</th><th>Coluna da planilha</th><th>Exemplo</th></tr></thead><tbody>
      ${def.campos.map(([k, l, req]) => `<tr><td><b>${l}</b>${req ? ' <span class="vermelho-t">*</span>' : ''}</td><td><select id="imp-map-${k}" class="imp-sel"><option value="">— não importar —</option>${st.cab.map((h, i) => `<option value="${i}" ${st.mapa[k] === i ? 'selected' : ''}>${esc(h || 'Coluna ' + (i + 1))}</option>`).join('')}</select></td><td class="muted peq">${st.mapa[k] != null ? amostra.map(a => esc(String(a[st.mapa[k]] == null ? '' : a[st.mapa[k]]).slice(0, 30))).filter(Boolean).join(' · ') : '—'}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="acoes mt" style="justify-content:space-between"><button class="btn leve" data-act="impReiniciar">${ic('esq', 16)} Voltar</button><button class="btn" data-act="impValidar">Validar dados ${ic('dir', 16)}</button></div>`;
  } else if (st.etapa === 'revisar') {
    const ok = st.validacao.filter(x => x.dados), er = st.validacao.filter(x => x.erro);
    corpo = `<div class="imp-arq">${ic('relatorio', 18)}<div><b>${esc(st.arquivo)}</b><small>${st.dePdf ? `PDF lido · ${st.pdfLinhas} linhas de texto analisadas` : 'Planilha'} · ${def.nome}</small></div><button class="btn fantasma peq" data-act="impReiniciar">Trocar arquivo</button></div>
      <div class="grade g3 mt"><div class="resumo-box"><small>Linhas lidas</small><b>${st.validacao.length}</b></div><div class="resumo-box"><small>Prontas para importar</small><b class="verde-t">${ok.length}</b></div><div class="resumo-box"><small>Com problema</small><b class="${er.length ? 'vermelho-t' : ''}">${er.length}</b></div></div>
      ${st.dePdf ? `<div class="aviso laranja mt">${ic('info', 16)}<span>Leitura automática de PDF: confira datas, históricos e valores antes de importar. Linhas de saldo são ignoradas. Movimentações já importadas (mesma data, valor e histórico) não são duplicadas.</span></div>` : ''}
      ${st.dePdf && st.tipo === 'extrato' ? `<div class="filtros mt"><label class="muted peq">Conta bancária <select id="imp-conta">${D.contas.map(c => `<option value="${c.id}" ${c.id === (st.contaId || (D.contas[0] || {}).id) ? 'selected' : ''}>${esc(c.nome + ' · ' + c.banco)}</option>`).join('')}</select></label></div>` : ''}
      <div class="tabela-wrap mt"><table><thead><tr><th>Linha</th><th>Registro</th><th>Situação</th></tr></thead><tbody>
      ${st.validacao.slice(0, 200).map(x => `<tr><td class="muted">${x.linha}</td><td>${x.dados ? esc(def.resumo(x.dados)) : `<span class="muted">${esc(x.origem || '')}</span>`}</td><td>${x.dados ? '<span class="badge verde">Pronta</span>' : `<span class="badge vermelho">${esc(x.erro)}</span>`}</td></tr>`).join('')}
      </tbody></table></div>${st.validacao.length > 200 ? `<p class="muted peq">Mostrando 200 de ${st.validacao.length} linhas.</p>` : ''}
      <div class="acoes mt" style="justify-content:space-between"><div class="acoes"><button class="btn leve" data-act="${st.dePdf ? 'impReiniciar' : 'impVoltarMapa'}">${ic('esq', 16)} Voltar</button>${er.length ? `<button class="btn fantasma" data-act="impErrosCSV">${ic('baixar', 14)} Baixar lista de problemas</button>` : ''}</div>
        <button class="btn" data-act="impConfirmar" ${ok.length ? '' : 'disabled'}>${ic('check', 16)} Importar ${ok.length} registro(s)${er.length ? ` e ignorar ${er.length}` : ''}</button></div>`;
  } else {
    const r = st.resultado;
    corpo = `<div class="vazio"><div class="ic">${ic('check', 26)}</div><b>Importação concluída</b><div>${r.importados} registro(s) de ${def.nome.toLowerCase()} importado(s)${r.repetidos ? ` · ${r.repetidos} já existiam e foram ignorados` : ''}${r.erros && r.erros.length ? ` · ${r.erros.length} recusado(s) pelo servidor` : ''}.</div>
      <div class="acoes" style="justify-content:center;margin-top:16px"><button class="btn leve" data-act="impReiniciar">Importar outro arquivo</button><a class="btn" href="#/${{ unidades: 'unidades', moradores: 'unidades', despesas: 'lancamentos', receitas: 'lancamentos', extrato: 'financeiro' }[st.tipo]}">Ver registros</a></div></div>`;
  }
  return `<div class="card"><div class="card-cab"><div><h3>Importar planilhas e extratos</h3><p>Para o condomínio <b>${esc(D.condo.nome)}</b>. Nada é gravado antes da sua confirmação.</p></div>${st.etapa !== 'arquivo' ? `<span class="badge azul semponto">${def.nome}</span>` : ''}</div>${corpo}</div>
  ${podeLer('documentos') ? `<div class="aviso mt">${ic('pasta', 16)}<span>Atas, convenção, contratos, notas fiscais e laudos agora ficam no módulo <a href="#/documentos"><b>Documentos</b></a>, com categorias, validade, vínculos e níveis de acesso.</span></div>` : ''}`;
}
ACOES.impVoltarMapa = () => { IMP().etapa = 'mapear'; render(); };
