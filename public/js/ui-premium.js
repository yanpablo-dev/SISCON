/* SISCON — componentes da interface premium: sparklines, contadores animados, iluminação dos cartões,
   índice de saúde financeira, paleta de comandos (Ctrl+K) e configurações rápidas.
   Tudo é calculado dos registros do sistema; nada aqui inventa valores. */
'use strict';

// ------------------------------------------------------------------ preferências de movimento
const movimentoReduzido = () => document.documentElement.getAttribute('data-movimento') === 'reduzido' || matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ fundo: horizonte de prédios animado
/* três camadas de prédios em degradê (longe, meio, perto) que deslizam devagar em velocidades diferentes,
   com janelas que acendem e apagam e luzes de sinalização nas antenas. Fica atrás de tudo e não recebe cliques. */
function montarCidade() {
  if (document.getElementById('fundo-cidade')) return;
  let semente = 17; const rnd = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
  const W = 1600, H = 420;
  const camada = (nivel, alturaMin, alturaMax, largMin, largMax, janelas) => {
    let x = 0, s = '';
    while (x < W) {
      const w = Math.round(largMin + rnd() * (largMax - largMin)); const h = Math.round(alturaMin + rnd() * (alturaMax - alturaMin)); const y = H - h;
      s += `<rect class="cd-pr" x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#cd-g${nivel})"/>`;
      s += `<rect x="${x}" y="${y}" width="${w}" height="1.5" fill="url(#cd-topo)" opacity="${.35 + nivel * .15}"/>`;
      if (rnd() < .28) { // antena com luz piscando
        const ax = x + Math.round(w * (.3 + rnd() * .4)); const ah = 14 + Math.round(rnd() * 26);
        s += `<rect class="cd-antena" x="${ax}" y="${y - ah}" width="2" height="${ah}" fill="url(#cd-g${nivel})"/><circle class="cd-farol" style="animation-delay:${(rnd() * 4).toFixed(2)}s" cx="${ax + 1}" cy="${y - ah}" r="2.2"/>`;
      }
      if (janelas) for (let jy = y + 12; jy < H - 14; jy += 16) for (let jx = x + 7; jx < x + w - 9; jx += 12) {
        const r = rnd(); if (r > .2) continue; // poucas janelas acesas
        s += `<rect class="cd-jan${r < .07 ? ' pisca' : ''}" style="animation-delay:${(rnd() * 12).toFixed(1)}s" x="${jx}" y="${jy}" width="5" height="7" rx="1"/>`;
      }
      x += w + Math.round(rnd() * (nivel === 3 ? 18 : 8));
    }
    return s;
  };
  const defs = `<defs>
    <linearGradient id="cd-g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cd-longe-t)"/><stop offset="1" style="stop-color:var(--cd-longe-b)"/></linearGradient>
    <linearGradient id="cd-g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cd-meio-t)"/><stop offset="1" style="stop-color:var(--cd-meio-b)"/></linearGradient>
    <linearGradient id="cd-g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cd-perto-t)"/><stop offset="1" style="stop-color:var(--cd-perto-b)"/></linearGradient>
    <linearGradient id="cd-topo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22D3EE" stop-opacity="0"/><stop offset=".5" stop-color="#3987FF"/><stop offset="1" stop-color="#22D3EE" stop-opacity="0"/></linearGradient></defs>`;
  const svg = (nivel, conteudo) => `<svg class="cd-camada cd-n${nivel}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${defs}${conteudo}</svg>`;
  const camadas = [[1, 150, 330, 40, 90, false], [2, 90, 250, 50, 110, true], [3, 40, 170, 70, 150, true]].map(([n, ...a]) => { const c = camada(n, ...a); return `<div class="cd-faixa cd-f${n}">${svg(n, c)}${svg(n, c)}</div>`; });
  const el = document.createElement('div'); el.id = 'fundo-cidade'; el.setAttribute('aria-hidden', 'true');
  // extras usados por alguns estilos de fundo (aurora, piso em perspectiva e feixes de luz)
  el.innerHTML = `<div class="cd-brilho"></div><div class="cd-aurora"><i></i><i></i></div><div class="cd-feixes"><i></i><i></i><i></i></div><div class="cd-chao"></div>${camadas.join('')}<div class="cd-varredura"></div><div class="cd-nevoa"></div>`;
  document.body.insertBefore(el, document.body.firstChild);
}
montarCidade();

// ------------------------------------------------------------------ sparkline (mini gráfico de tendência)
/* valores: números; op.estimadoDesde = índice a partir do qual os pontos são estimativa (tracejado) */
let SPARK_ID = 0;
function sparkline(valores, op = {}) {
  const v = (valores || []).map(x => +x || 0);
  if (v.length < 2) return '';
  const W = 120, H = 36, p = 3; const id = 'sp' + (++SPARK_ID);
  const max = Math.max(...v), min = Math.min(...v); const amp = max - min || 1;
  const x = i => (p + (W - 2 * p) * i / (v.length - 1)).toFixed(1);
  const y = i => (H - p - (H - 2 * p) * ((v[i] - min) / amp) * (max === min ? .5 : 1) - (max === min ? (H - 2 * p) / 2 : 0)).toFixed(1);
  const pts = v.map((_, i) => [x(i), y(i)]);
  const cor = op.cor || 'var(--azul-sec)';
  const corte = op.estimadoDesde != null && op.estimadoDesde > 0 && op.estimadoDesde < v.length ? op.estimadoDesde : null;
  const linha = arr => arr.map((q, i) => (i ? 'L' : 'M') + q[0] + ',' + q[1]).join(' ');
  const real = corte != null ? pts.slice(0, corte + 1) : pts;
  const est = corte != null ? pts.slice(corte) : [];
  const ult = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" style="--spark:${cor}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cor}" stop-opacity=".32"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></linearGradient></defs>
    <path class="spark-area" d="${linha(pts)} L${x(v.length - 1)},${H} L${x(0)},${H} Z" fill="url(#${id})"/>
    <path class="spark-linha" pathLength="1" d="${linha(real)}" fill="none" stroke="${cor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${est.length ? `<path d="${linha(est)}" fill="none" stroke="${cor}" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".8"/>` : ''}
    <circle class="spark-ponto" cx="${ult[0]}" cy="${ult[1]}" r="2.6" fill="${cor}"/></svg>`;
}

// ------------------------------------------------------------------ contadores numéricos animados
/* gera o valor final já formatado; o JS só anima a contagem quando a página acabou de abrir */
const FMT_CONTADOR = { brl: v => brl(v), int: v => Math.round(v).toLocaleString('pt-BR'), pct: v => pct(v) };
function contador(valor, fmt = 'brl') { return `<span class="contar" data-contar="${+valor || 0}" data-fmt="${fmt}">${FMT_CONTADOR[fmt](+valor || 0)}</span>`; }
function animarContadores(raiz) {
  if (movimentoReduzido()) return;
  $$('[data-contar]', raiz).forEach(el => {
    const fim = +el.dataset.contar; const f = FMT_CONTADOR[el.dataset.fmt] || FMT_CONTADOR.int;
    if (!fim) return;
    const t0 = performance.now(), dur = 900;
    const passo = t => { const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 3); el.textContent = f(el.dataset.fmt === 'brl' ? Math.round(fim * e) : fim * e); if (k < 1 && document.body.contains(el)) requestAnimationFrame(passo); else el.textContent = f(fim); };
    requestAnimationFrame(passo);
  });
}
/* chamado pelo render() depois de desenhar o conteúdo */
function posRender(cont, animar) { if (animar) animarContadores(cont); }

// ------------------------------------------------------------------ iluminação que acompanha o mouse nos cartões
let luzPend = null, luzAgendada = false;
document.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  const alvo = e.target.closest && e.target.closest('.card, .atalho, .insight');
  if (!alvo) return;
  luzPend = [alvo, e.clientX, e.clientY];
  if (luzAgendada) return; luzAgendada = true;
  requestAnimationFrame(() => { luzAgendada = false; if (!luzPend) return; const [el, x, y] = luzPend; const r = el.getBoundingClientRect(); el.style.setProperty('--mx', (x - r.left) + 'px'); el.style.setProperty('--my', (y - r.top) + 'px'); luzPend = null; });
}, { passive: true });
/* cartões clicáveis (div com data-act="ir") também respondem ao Enter */
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('[role="link"][data-act]')) { e.preventDefault(); e.target.click(); } });

// ------------------------------------------------------------------ índice de saúde financeira (calculado, não é parecer contábil)
/*
 * Cinco componentes, cada um com peso. Componentes sem dados ficam fora da conta (o peso é redistribuído):
 *  - Inadimplência (30): 0% = pontuação cheia; 20% ou mais = zero.
 *  - Cobertura de caixa (25): saldo ÷ média de despesas dos 3 últimos meses; 3 meses ou mais = cheia.
 *  - Equilíbrio receitas/despesas (20): receitas ÷ despesas dos 3 últimos meses; 0,8 = zero, 1,2 ou mais = cheia.
 *  - Contas a pagar vencidas (15): nenhuma = cheia; 5 ou mais = zero.
 *  - Previsão de saldo (10): saldo previsto ao fim do próximo mês positivo = cheia.
 */
function saudeFinanceira() {
  if (!podeLer('receitas') || !podeLer('despesas')) return null;
  const k = kpis(); const prev = previsaoSaldo();
  const tres = serieMensal(3, Calc.addMeses(mesAtual(), -1));
  const despMedia = soma(tres, s => s.despesas) / 3, recTres = soma(tres, s => s.receitas), despTres = soma(tres, s => s.despesas);
  const lim = v => Math.max(0, Math.min(1, v));
  const comp = [];
  if (D.unidades.length && D.cobrancas.length) comp.push({ nome: 'Inadimplência', peso: 30, nota: lim(1 - k.inadPct / 20), det: pct(k.inadPct) + ' das unidades com débito vencido' });
  if (D.contas.length && despMedia > 0) { const m = k.saldo / despMedia; comp.push({ nome: 'Cobertura de caixa', peso: 25, nota: lim(m / 3), det: (m > 0 ? m.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '0') + ' mês(es) de despesas no saldo atual' }); }
  if (despTres > 0) { const r = recTres / despTres; comp.push({ nome: 'Receitas x despesas', peso: 20, nota: lim((r - .8) / .4), det: 'receitas cobrem ' + pct(r * 100, 0) + ' das despesas (3 meses)' }); }
  if (D.despesas.length) comp.push({ nome: 'Contas vencidas', peso: 15, nota: lim(1 - k.despVencidas / 5), det: k.despVencidas ? k.despVencidas + ' conta(s) a pagar vencida(s)' : 'nenhuma conta a pagar vencida' });
  if (D.contas.length) comp.push({ nome: 'Previsão de saldo', peso: 10, nota: prev.fim >= 0 ? 1 : 0, det: brl(prev.fim) + ' previsto ao fim de ' + compLongo(prev.mes).toLowerCase() + (prev.estimado ? ' (estimativa)' : '') });
  const pesoTot = soma(comp, c => c.peso);
  if (pesoTot < 30) return { semDados: true, comp };
  const nota = Math.round(soma(comp, c => c.peso * c.nota) / pesoTot * 100);
  const faixa = nota >= 80 ? ['Saudável', 'verde'] : nota >= 60 ? ['Estável', 'azul'] : nota >= 40 ? ['Atenção', 'laranja'] : ['Crítica', 'vermelho'];
  return { nota, rotulo: faixa[0], cor: faixa[1], comp };
}
FORMULAS.saude = ['Índice de saúde financeira', 'Pontuação de 0 a 100 calculada pelo SISCON a partir dos registros, sem valor de parecer contábil. Pesos: inadimplência (30), cobertura de caixa — saldo ÷ média de despesas dos 3 últimos meses (25), receitas ÷ despesas dos 3 últimos meses (20), contas a pagar vencidas (15) e previsão de saldo positiva (10). Componentes sem dados ficam de fora e o peso é redistribuído.'];
function medidorSaude(s, tam = 132) {
  if (!s) return '';
  if (s.semDados) return `<div class="saude vazio-s"><div class="saude-anel">${ic('info', 22)}</div><div><b>Índice indisponível</b><small>Dados insuficientes: cadastre contas, cobranças e despesas.</small></div></div>`;
  const R = 52, C = 2 * Math.PI * R; const id = 'sg' + (++SPARK_ID);
  return `<div class="saude ${s.cor}"><svg class="saude-anel" viewBox="0 0 128 128" width="${tam}" height="${tam}" role="img" aria-label="Índice de saúde financeira: ${s.nota} de 100, ${s.rotulo}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22D3EE"/><stop offset=".55" stop-color="#3987FF"/><stop offset="1" stop-color="#1769FF"/></linearGradient></defs>
    <circle cx="64" cy="64" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".14" stroke-width="10"/>
    <circle class="saude-arco" cx="64" cy="64" r="${R}" fill="none" stroke="url(#${id})" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - s.nota / 100)).toFixed(1)}" style="--c:${C.toFixed(1)}" transform="rotate(-90 64 64)"/>
    <text x="64" y="66" text-anchor="middle" class="saude-n">${s.nota}</text><text x="64" y="84" text-anchor="middle" class="saude-de">de 100</text></svg>
    <div class="saude-txt"><small>Saúde financeira</small><b>${esc(s.rotulo)}</b><em>Índice calculado</em></div></div>`;
}

// ------------------------------------------------------------------ paleta de comandos / pesquisa global (Ctrl+K)
const BUSCA_HIST = 'siscon-busca-hist';
const lerHist = () => { try { return JSON.parse(localStorage.getItem(BUSCA_HIST) || '[]').slice(0, 6); } catch (e) { return []; } };
const salvarHist = item => { try { const h = lerHist().filter(x => x.h !== item.h || x.t !== item.t); h.unshift(item); localStorage.setItem(BUSCA_HIST, JSON.stringify(h.slice(0, 6))); } catch (e) { } };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ações rápidas disponíveis conforme o perfil (só entram as que existem e são permitidas) */
function acoesRapidas() {
  return [
    ['novaDespesa', 'Cadastrar despesa', 'carteira', 'despesas'], ['novaReceita', 'Lançar receita', 'dinheiro', 'receitas'],
    ['novaOcorrencia', 'Registrar ocorrência', 'ferramenta', 'ocorrencias'], ['novaReserva', 'Nova reserva de espaço', 'calendario', 'reservas'],
    ['novaOS', 'Abrir ordem de serviço', 'martelo', 'ordens'], ['novoFornecedor', 'Cadastrar fornecedor', 'caminhao', 'fornecedores'],
  ].filter(([a, , , col]) => ACOES[a] && D && D.condo && pode(col)).map(([a, t, i]) => ({ g: 'Ações rápidas', t, s: 'Ação', i, act: a }))
    .concat([{ g: 'Ações rápidas', t: temaAtual() === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro', s: 'Aparência', i: temaAtual() === 'escuro' ? 'sol' : 'lua', act: 'alternarTemaCmd' }]);
}
function resultadosBusca(q) {
  const qn = norm(q.trim()); const qd = somenteDigitos(q);
  const grupos = {};
  const add = (g, item) => { (grupos[g] = grupos[g] || []).push(Object.assign({ g }, item)); };
  const tem = (...ss) => ss.some(s => norm(s).includes(qn));
  // módulos
  MENU.forEach(([grupo, itens]) => itens.filter(([k]) => paginaPermitida(k)).forEach(([k, l, i]) => { if (!qn || tem(l, grupo)) add('Módulos', { t: l, s: grupo, i, h: k }); }));
  acoesRapidas().forEach(a => { if (!qn || tem(a.t)) add('Ações rápidas', a); });
  if (!qn || qn.length < 2 || !D || !D.condo) return grupos;
  D.unidades.forEach(u => { if (tem(nomeU(u), (u.bloco || '') + ' ' + u.numero)) add('Unidades', { t: 'Unidade ' + nomeU(u), s: u.bloco ? 'Bloco ' + u.bloco : 'Unidade', i: 'casa', h: 'unidade/' + u.id }); });
  D.moradores.forEach(m => { if (tem(m.nome) || (qd.length >= 3 && somenteDigitos(m.cpf).includes(qd))) add('Moradores', { t: m.nome, s: 'Unidade ' + nomeU(D.uMap[m.unidadeId]) + ' · ' + (m.vinculo || ''), i: 'pessoas', h: 'unidade/' + m.unidadeId }); });
  if (podeLer('cobrancas')) D.cobrancas.forEach(c => { if (tem(c.codigo)) add('Cobranças', { t: 'Cobrança ' + c.codigo, s: nomeU(D.uMap[c.unidadeId]) + ' · ' + compTxt(c.competencia) + ' · ' + brl(D.sit[c.id].saldo || c.valor), i: 'boleto', h: 'cobranca/' + c.id }); });
  // lançamentos recorrentes (mesma descrição) aparecem uma vez, com o mais recente e a quantidade
  const agrupar = (lista, g, i, rotulo) => {
    const por = {}; lista.forEach(x => { const t = x.descricao || x.categoria || ''; if (!tem(t, x.fornecedor, x.categoria)) return; const k = norm(t); if (!por[k] || (x.competencia || '') > (por[k].x.competencia || '')) por[k] = { x, n: (por[k] ? por[k].n : 0) + 1 }; else por[k].n++; });
    Object.values(por).sort((a, b) => (b.x.competencia || '').localeCompare(a.x.competencia || '')).forEach(({ x, n }) => add(g, { t: x.descricao || x.categoria, s: `${rotulo(x)}${n > 1 ? ` · ${n} lançamentos` : ''}`, i, h: 'lancamentos' }));
  };
  if (podeLer('despesas')) agrupar(D.despesas, 'Despesas', 'carteira', x => 'Último: ' + brl(x.valor) + ' · ' + compTxt(x.competencia) + ' · ' + (x.status || ''));
  if (podeLer('receitas')) agrupar(D.receitas, 'Receitas', 'dinheiro', x => 'Último: ' + brl(x.valor) + ' · ' + compTxt(x.competencia));
  if (podeLer('fornecedores')) D.fornecedores.forEach(f => { if (tem(f.nome) || (qd.length >= 3 && somenteDigitos(f.cnpj).includes(qd))) add('Fornecedores', { t: f.nome, s: f.cnpj || 'Fornecedor', i: 'caminhao', h: 'fornecedor/' + f.id }); });
  if (podeLer('contratos')) D.contratos.forEach(c => { const f = (D.fornMap[c.fornecedorId] || {}).nome || ''; if (tem(c.objeto, f)) add('Contratos', { t: c.objeto, s: f + ' · ' + c.status, i: 'contrato', h: c.fornecedorId ? 'fornecedor/' + c.fornecedorId : 'fornecedores' }); });
  D.ocorrencias.forEach(o => { if (tem(o.titulo, o.local)) add('Ocorrências', { t: o.titulo, s: o.status + (o.local ? ' · ' + o.local : ''), i: 'ferramenta', h: 'ocorrencias/' + o.id }); });
  if (podeLer('documentos')) D.documentos.forEach(d => { if (tem(d.titulo, d.categoria)) add('Documentos', { t: d.titulo, s: d.categoria || 'Documento', i: 'pasta', h: 'documentos' }); });
  if (podeLer('equipamentos')) D.equipamentos.forEach(e => { if (tem(e.nome, e.local)) add('Equipamentos', { t: e.nome, s: e.local || e.tipo || 'Equipamento', i: 'martelo', h: 'equipamento/' + e.id }); });
  return grupos;
}
const CMD = { sel: 0, itens: [] };
ACOES.abrirBusca = () => abrirPaleta();
ACOES.alternarTemaCmd = () => { trocarTema(); render(); };
function abrirPaleta() {
  if (document.getElementById('paleta')) return;
  S.ui.notAberto = S.ui.perfilAberto = S.ui.cfgAberto = false;
  const f = document.createElement('div'); f.className = 'paleta-fundo'; f.id = 'paleta';
  f.innerHTML = `<div class="paleta" role="dialog" aria-modal="true" aria-label="Pesquisa global">
    <div class="paleta-cab">${ic('busca', 18)}<input id="paleta-q" type="text" placeholder="Pesquisar módulos, unidades, cobranças, fornecedores, contratos…" autocomplete="off" spellcheck="false" aria-controls="paleta-res" aria-autocomplete="list"><kbd>Esc</kbd></div>
    <div class="paleta-res" id="paleta-res" role="listbox"></div>
    <div class="paleta-rod"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Ctrl</kbd><kbd>K</kbd> pesquisar de qualquer tela</span></div></div>`;
  document.body.appendChild(f);
  const inp = $('#paleta-q', f);
  f.addEventListener('mousedown', e => { if (e.target === f) fecharPaleta(); });
  inp.addEventListener('input', debounce(() => desenharPaleta(inp.value), 90));
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!CMD.itens.length) return; CMD.sel = (CMD.sel + (e.key === 'ArrowDown' ? 1 : -1) + CMD.itens.length) % CMD.itens.length; marcarSel(); }
    else if (e.key === 'Enter') { e.preventDefault(); escolherNaPaleta(CMD.itens[CMD.sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharPaleta(); }
  });
  $('#paleta-res', f).addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) escolherNaPaleta(CMD.itens[+b.dataset.i]); });
  $('#paleta-res', f).addEventListener('mousemove', e => { const b = e.target.closest('[data-i]'); if (b && +b.dataset.i !== CMD.sel) { CMD.sel = +b.dataset.i; marcarSel(); } });
  desenharPaleta('');
  inp.focus();
}
function fecharPaleta() { const p = $('#paleta'); if (!p) return; if (movimentoReduzido()) return p.remove(); p.classList.add('saindo'); setTimeout(() => p.remove(), 150); }
function marcarSel() { $$('#paleta-res [data-i]').forEach(b => { const on = +b.dataset.i === CMD.sel; b.classList.toggle('sel', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest' }); }); }
function escolherNaPaleta(it) {
  if (!it) return;
  if (it.limpar) { try { localStorage.removeItem(BUSCA_HIST); } catch (e) { } desenharPaleta(''); $('#paleta-q').focus(); return; }
  fecharPaleta();
  if (it.act) { const fn = ACOES[it.act]; if (fn) fn(document.createElement('span')); return; }
  salvarHist({ t: it.t, s: it.s, i: it.i, h: it.h, g: it.g });
  ir(it.h);
}
function desenharPaleta(q) {
  const res = $('#paleta-res'); if (!res) return;
  const grupos = resultadosBusca(q);
  const ordem = ['Recentes', 'Ações rápidas', 'Módulos', 'Unidades', 'Moradores', 'Cobranças', 'Despesas', 'Receitas', 'Fornecedores', 'Contratos', 'Ocorrências', 'Documentos', 'Equipamentos'];
  if (!q.trim()) {
    const h = lerHist();
    if (h.length) grupos.Recentes = h.map(x => Object.assign({}, x, { g: 'Recentes', i: x.i || 'relogio' })).concat([{ g: 'Recentes', t: 'Limpar histórico de pesquisas', s: '', i: 'lixo', limpar: true }]);
    grupos['Ações rápidas'] = (grupos['Ações rápidas'] || []).slice(0, 4);
  }
  CMD.itens = []; CMD.sel = 0;
  let html = '';
  ordem.filter(g => grupos[g] && grupos[g].length).forEach(g => {
    const lim = g === 'Módulos' && !q.trim() ? 8 : 6;
    const l = grupos[g];
    html += `<div class="paleta-grupo">${esc(g)}${l.length > lim ? `<span>${l.length} resultados</span>` : ''}</div>` + l.slice(0, lim).map(it => {
      const i = CMD.itens.push(it) - 1;
      return `<button type="button" class="paleta-item ${it.limpar ? 'limpar' : ''}" data-i="${i}" role="option"><span class="pi-ic">${ic(it.i || 'dir', 16)}</span><span class="pi-txt"><b>${realce(it.t, q)}</b>${it.s ? `<small>${esc(it.s)}</small>` : ''}</span>${it.act ? '<span class="pi-tag">Ação</span>' : it.limpar ? '' : ic('dir', 14)}</button>`;
    }).join('');
  });
  res.innerHTML = html || `<div class="paleta-vazio">${ic('busca', 22)}<b>Nenhum resultado para “${esc(q)}”</b><small>Tente o número da unidade, o código da cobrança, o nome do fornecedor ou parte da descrição.</small></div>`;
  marcarSel();
}
function realce(txt, q) {
  const t = String(txt || ''); const qn = norm(q.trim()); if (!qn) return esc(t);
  const i = norm(t).indexOf(qn); if (i < 0) return esc(t);
  return esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + qn.length)) + '</mark>' + esc(t.slice(i + qn.length));
}

// ------------------------------------------------------------------ configurações rápidas (tema, menu, animações)
ACOES.menuConfig = () => { S.ui.cfgAberto = !S.ui.cfgAberto; S.ui.notAberto = false; S.ui.perfilAberto = false; render(); };
ACOES.cfgTema = el => { if (temaAtual() !== el.dataset.v) trocarTema(); render(); };
ACOES.cfgMenu = el => { if ((el.dataset.v === 'mini') !== sidebarMini()) ACOES.recolherMenu(); };
ACOES.cfgMov = el => {
  const red = el.dataset.v === 'reduzido';
  if (red) document.documentElement.setAttribute('data-movimento', 'reduzido'); else document.documentElement.removeAttribute('data-movimento');
  try { localStorage.setItem('siscon-movimento', red ? 'reduzido' : 'normal'); } catch (e) { }
  render();
};
/* estilos do fundo com prédios (salvo neste navegador) */
const ESTILOS_CIDADE = [['noturno', '1 · Horizonte noturno'], ['neon', '2 · Neon elétrico'], ['aurora', '3 · Aurora sobre a cidade'], ['blueprint', '4 · Planta tecnológica'], ['feixes', '5 · Feixes de luz'], ['nenhum', 'Sem prédios']];
const estiloCidade = () => document.documentElement.getAttribute('data-cidade') || 'noturno';
document.addEventListener('change', e => {
  if (!e.target.matches || !e.target.matches('[data-cfg-cidade]')) return;
  document.documentElement.setAttribute('data-cidade', e.target.value);
  try { localStorage.setItem('siscon-cidade', e.target.value); } catch (er) { }
});
function painelConfig() {
  const seg = (act, v, l, at) => `<button class="${at ? 'ativo' : ''}" data-act="${act}" data-v="${v}" aria-pressed="${at}">${l}</button>`;
  const mov = document.documentElement.getAttribute('data-movimento') === 'reduzido';
  return `<div class="painel-cfg" role="dialog" aria-label="Configurações rápidas"><div class="pn-cab"><b>Configurações rápidas</b><span>Salvas neste navegador</span></div>
    <div class="cfg-linha"><div><b>${ic('sol', 15)} Tema</b><small>Aparência da interface</small></div><div class="segmentado">${seg('cfgTema', 'claro', 'Claro', temaAtual() === 'claro')}${seg('cfgTema', 'escuro', 'Escuro', temaAtual() === 'escuro')}</div></div>
    <div class="cfg-linha so-desktop"><div><b>${ic('menu', 15)} Menu lateral</b><small>Recolhido mostra só os ícones</small></div><div class="segmentado">${seg('cfgMenu', 'normal', 'Expandido', !sidebarMini())}${seg('cfgMenu', 'mini', 'Recolhido', sidebarMini())}</div></div>
    <div class="cfg-linha"><div><b>${ic('brilho', 15)} Animações</b><small>${matchMedia('(prefers-reduced-motion: reduce)').matches ? 'O Windows pediu movimento reduzido' : 'Gradientes e transições'}</small></div><div class="segmentado">${seg('cfgMov', 'normal', 'Completas', !mov)}${seg('cfgMov', 'reduzido', 'Reduzidas', mov)}</div></div>
    <div class="cfg-linha"><div><b>${ic('predio', 15)} Fundo</b><small>Estilo da cidade animada</small></div><select data-cfg-cidade aria-label="Estilo do fundo">${ESTILOS_CIDADE.map(([v, l]) => `<option value="${v}" ${estiloCidade() === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <a class="pn-rod" href="#/configuracoes">${ic('engrenagem', 15)} Todas as configurações</a></div>`;
}
