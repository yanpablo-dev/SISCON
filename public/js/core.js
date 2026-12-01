/* SISCON — núcleo da interface: estado, API, componentes, roteamento e layout */
'use strict';

const S = { user: null, d: null, condoId: null, f: {}, tab: {}, ui: {}, rota: [] };
let D = null; // dados derivados do condomínio selecionado
const PAGINAS = {};
const ACOES = {};

// ------------------------------------------------------------------ utilidades
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = c => ((c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brl0 = c => ((c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0, minimumFractionDigits: 0 });
const brlCurto = c => { const v = (c || 0) / 100; if (Math.abs(v) >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi'; if (Math.abs(v) >= 1e3) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil'; return 'R$ ' + v.toLocaleString('pt-BR', { maximumFractionDigits: 0 }); };
const centsTxt = c => ((c || 0) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v, casas = 1) => (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%';
const dt = iso => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—';
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_L = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const compTxt = c => { if (!c) return '—'; const [y, m] = c.split('-'); return MESES[+m - 1] + '/' + y; };
const compLongo = c => { if (!c) return '—'; const [y, m] = c.split('-'); return MESES_L[+m - 1] + '/' + y; };
const hoje = () => S.d ? S.d.hoje : new Date().toISOString().slice(0, 10);
const mesAtual = () => hoje().slice(0, 7);
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const soma = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);
const nomeU = u => u ? (u.bloco && u.bloco !== 'Único' ? u.bloco + '-' : '') + u.numero : '—';
const iniciais = n => String(n || '?').split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
const pode = col => !!(S.user && S.user.permissoes.escrever.includes(col));
const podeLer = col => !!(S.user && S.user.permissoes.ler.includes(col));
const podeAprovar = () => !!(S.user && S.user.permissoes.aprovar);
const somenteDigitos = s => String(s || '').replace(/\D/g, '');
function parseMoeda(s) { const neg = /-/.test(String(s)); const d = somenteDigitos(s); const v = parseInt(d || '0', 10); return neg ? -v : v; }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// ------------------------------------------------------------------ ícones (traços no estilo Lucide)
const IC = {
  painel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  predio: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4"/>',
  casa: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  pessoas: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  carteira: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  boleto: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 17.5v-11"/>',
  alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  setas: '<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>',
  tendencia: '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>',
  ferramenta: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  relatorio: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M8 18v-2M12 18v-4M16 18v-6"/>',
  sino: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  engrenagem: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  busca: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  editar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  lixo: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  olho: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  baixar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  subir: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  imprimir: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  whats: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  telefone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  copiar: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  esq: '<path d="m15 18-6-6 6-6"/>', dir: '<path d="m9 18 6-6-6-6"/>',
  sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  chave: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  dinheiro: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  seta_cima: '<path d="m18 15-6-6-6 6"/>', seta_baixo: '<path d="m6 9 6 6 6-6"/>',
  relogio: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  escudo: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>',
  clipe: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  banco: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l9 5H3z"/>',
  grafico: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
  pizza: '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  olho_off: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="m2 2 20 20"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  lua: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  caminhao: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62L18.3 9.38a1 1 0 0 0-.78-.38H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  pasta: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  brilho: '<path d="M9.94 14.06 4 20M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>',
  alvo: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  contrato: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M9 13h6M9 17h3"/>',
  enviar: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  baixo: '<path d="m6 9 6 6 6-6"/>',
  martelo: '<path d="m15 12-8.5 8.5a2.12 2.12 0 0 1-3-3L12 9"/><path d="M17.64 15 22 10.64"/><path d="m20.91 11.7-1.25-1.25a3.2 3.2 0 0 1-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91"/>',
};

// ------------------------------------------------------------------ tema claro / escuro (salvo neste navegador)
const temaAtual = () => document.documentElement.getAttribute('data-tema') === 'escuro' ? 'escuro' : 'claro';
function botaoTema() {
  const esc = temaAtual() === 'escuro';
  return `<button class="icone-btn" data-act="alternarTema" title="${esc ? 'Usar tema claro' : 'Usar tema escuro'}" aria-label="${esc ? 'Usar tema claro' : 'Usar tema escuro'}">${ic(esc ? 'sol' : 'lua')}</button>`;
}
function trocarTema() {
  const novo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.classList.add('trocando-tema');
  document.documentElement.setAttribute('data-tema', novo);
  try { localStorage.setItem('siscon-tema', novo); } catch (e) { }
  setTimeout(() => document.documentElement.classList.remove('trocando-tema'), 450);
}
ACOES.alternarTema = el => { trocarTema(); if (el.parentNode) el.outerHTML = botaoTema(); };
const ic = (n, t = 18) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[n] || ''}</svg>`;

// ------------------------------------------------------------------ API
async function api(metodo, url, corpo, rid) {
  const h = { 'Content-Type': 'application/json' };
  if (metodo !== 'GET') h['X-Request-Id'] = rid || uuid();
  let r;
  try { r = await fetch('/api' + url, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined, credentials: 'same-origin' }); }
  catch (e) { throw new Error('Sem conexão com o servidor SISCON. Verifique a rede.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/login' && url !== '/senha') { S.user = null; telaLogin(j.erro); throw new Error(j.erro || 'Sessão expirada.'); }
  if (!r.ok) throw new Error(j.erro || 'Não foi possível concluir a operação.');
  return j;
}
async function recarregar() {
  S.d = await api('GET', '/dados');
  const ativos = S.d.condominios;
  if (!ativos.find(c => c.id === S.condoId)) S.condoId = (ativos.find(c => c.ativo) || ativos[0] || {}).id || null;
  derivar();
}
/* executa uma operação, recarrega os dados e redesenha */
async function executar(fn, msgOk, btn) {
  const orig = btn && btn.innerHTML;
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="giro"></span> Processando…'; }
  try { const r = await fn(); await recarregar(); render(); if (msgOk) toast(msgOk, 'ok'); return r; }
  catch (e) { toast(e.message, 'erro'); throw e; }
  finally { if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = orig; } }
}

// ------------------------------------------------------------------ toast / modal / confirmação
function toast(msg, tipo = 'info') {
  const el = document.createElement('div'); el.className = 'toast ' + tipo;
  el.innerHTML = ic(tipo === 'ok' ? 'check' : tipo === 'erro' ? 'alerta' : 'info') + '<span>' + esc(msg) + '</span>';
  const dur = tipo === 'erro' ? 6000 : 3500; el.style.setProperty('--dur', dur + 'ms');
  const sair = () => { if (el.classList.contains('saindo')) return; el.classList.add('saindo'); setTimeout(() => el.remove(), 300); };
  el.addEventListener('click', sair); el.title = 'Clique para fechar';
  $('#toasts').appendChild(el); setTimeout(sair, dur);
}
function abrirModal({ titulo, sub, corpo, rodape, largura, aoAbrir }) {
  fecharModal(true);
  const f = document.createElement('div'); f.className = 'modal-fundo'; f.id = 'modal';
  f.innerHTML = `<div class="modal ${largura || ''}" role="dialog" aria-modal="true"><div class="modal-cab"><div><h3>${esc(titulo)}</h3>${sub ? `<p>${sub}</p>` : ''}</div><button class="icone-btn" data-act="fecharModal" aria-label="Fechar">${ic('x')}</button></div><div class="modal-corpo">${corpo}</div>${rodape ? `<div class="modal-rodape">${rodape}</div>` : ''}</div>`;
  f.addEventListener('mousedown', e => { if (e.target === f) fecharModal(); });
  document.body.appendChild(f);
  aplicarMascaras(f);
  const pri = f.querySelector('input:not([type=checkbox]):not([readonly]), select, textarea'); if (pri) setTimeout(() => pri.focus(), 50);
  if (aoAbrir) aoAbrir(f);
  return f;
}
/* fecha com animação curta; o id sai na hora para que um novo modal possa abrir em seguida */
function fecharModal(imediato) {
  const m = $('#modal'); if (!m) return;
  m.removeAttribute('id');
  if (imediato === true || matchMedia('(prefers-reduced-motion: reduce)').matches) { m.remove(); return; }
  m.classList.add('saindo'); m.style.pointerEvents = 'none'; setTimeout(() => m.remove(), 170);
}
ACOES.fecharModal = () => fecharModal();
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (document.getElementById('paleta')) return; fecharModal(); if (S.ui.notAberto || S.ui.perfilAberto || S.ui.cfgAberto) { S.ui.notAberto = S.ui.perfilAberto = S.ui.cfgAberto = false; render(); } }
  // Ctrl+K (ou ⌘K) abre a pesquisa global
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { if (S.user && S.d && !document.getElementById('modal')) { e.preventDefault(); if (document.getElementById('paleta')) fecharPaleta(); else abrirPaleta(); } }
});

function confirmar({ titulo, texto, ok = 'Confirmar', perigo = false, motivo = false }) {
  return new Promise(res => {
    const m = abrirModal({
      titulo, largura: 'estreito',
      corpo: `<p style="margin:0 0 ${motivo ? 14 : 0}px;color:var(--texto2)">${texto}</p>${motivo ? `<div class="campo"><label>${typeof motivo === 'string' ? motivo : 'Motivo'}</label><textarea id="cf-motivo" placeholder="Descreva o motivo"></textarea></div>` : ''}`,
      rodape: `<button class="btn leve" id="cf-n">Voltar</button><button class="btn ${perigo ? 'perigo' : ''}" id="cf-s">${esc(ok)}</button>`,
    });
    $('#cf-n', m).onclick = () => { fecharModal(); res(false); };
    $('#cf-s', m).onclick = () => {
      if (motivo) { const v = $('#cf-motivo', m).value.trim(); if (!v) { toast('Informe o motivo.', 'erro'); return; } fecharModal(); res(v); }
      else { fecharModal(); res(true); }
    };
  });
}

// ------------------------------------------------------------------ máscaras
const MASCARAS = {
  cpf: v => somenteDigitos(v).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'),
  cnpj: v => somenteDigitos(v).slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'),
  tel: v => { const d = somenteDigitos(v).slice(0, 11); if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2'); return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2'); },
  cep: v => somenteDigitos(v).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2'),
  moeda: v => { const n = parseInt(somenteDigitos(v) || '0', 10); return centsTxt(n); },
};
const VALIDOS = { cpf: v => !v || v.length === 14, cnpj: v => !v || v.length === 18, tel: v => !v || v.length >= 14, cep: v => !v || v.length === 9 };
function aplicarMascaras(raiz) {
  $$('[data-mask]', raiz).forEach(el => {
    if (el._mask) return; el._mask = true;
    const f = MASCARAS[el.dataset.mask]; if (!f) return;
    if (el.value) el.value = f(el.value);
    el.addEventListener('input', () => { el.value = f(el.value); if (el.dataset.mask === 'moeda') el.setSelectionRange(el.value.length, el.value.length); });
    if (el.dataset.mask === 'cep') el.addEventListener('input', () => { if (el.value.length === 9 && el.value !== el._cepBuscado) preencherPorCep(el); });
  });
}

/* endereço automático pelo CEP (Correios): preenche endereço, bairro, cidade e estado do mesmo formulário */
async function preencherPorCep(el) {
  const form = el.closest('form') || el.closest('.modal') || document;
  const campo = el.closest('.campo'); let st = campo && campo.querySelector('.cep-status');
  if (campo && !st) { st = document.createElement('span'); st.className = 'ajuda cep-status'; campo.appendChild(st); }
  const aviso = (txt, cor) => { if (st) { st.textContent = txt; st.style.color = cor || ''; } };
  el._cepBuscado = el.value; aviso('Buscando endereço nos Correios…');
  try {
    const r = await api('GET', '/cep/' + somenteDigitos(el.value));
    if (el.value !== el._cepBuscado) return; // o CEP mudou enquanto buscava
    const achar = n => form.querySelector(`[name="${n}"]`);
    const temCidade = !!achar('cidade');
    const end = achar('endereco') || achar('logradouro');
    // "Rua X, nº - Bairro[, Cidade/UF]" com "nº" selecionado: basta digitar o número
    const resto = [r.bairro, temCidade ? '' : r.cidade && r.cidade + '/' + r.uf].filter(Boolean).join(', ');
    if (end) end.value = r.logradouro ? `${r.logradouro}, nº${resto ? ' - ' + resto : ''}` : resto;
    if (achar('bairro')) achar('bairro').value = r.bairro;
    if (achar('cidade')) achar('cidade').value = r.cidade;
    const uf = achar('uf') || achar('estado'); if (uf) uf.value = r.uf;
    aviso(`Endereço preenchido pelos Correios${r.logradouro ? '. Complete com o número.' : '. CEP geral da cidade: informe rua e número.'}`, 'var(--verde)');
    if (end) { end.focus(); const i = end.value.indexOf('nº'); if (i >= 0) end.setSelectionRange(i, i + 2); else end.setSelectionRange(0, 0); }
  } catch (e) { el._cepBuscado = ''; aviso(e.message, e.message.includes('não encontrado') ? 'var(--vermelho)' : 'var(--laranja)'); }
}

// ------------------------------------------------------------------ formulários
/* campos: [{k,l,t:'text|email|date|month|time|number|select|textarea|moeda|pct|cpf|cnpj|tel|cep|check|arquivo', ops, req, ajuda, full, ph, min, max, step}] */
function htmlCampo(c, v) {
  const id = 'fc-' + c.k; const req = c.req || c.semOpcional ? '' : (c.t === 'check' ? '' : ' <span class="opc">(opcional)</span>');
  let inp;
  const val = v == null ? '' : v;
  if (c.t === 'select') inp = `<select id="${id}" name="${c.k}">${c.vazio !== false ? `<option value="">${esc(c.vazio || 'Selecione…')}</option>` : ''}${(c.ops || []).map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
  else if (c.t === 'textarea') inp = `<textarea id="${id}" name="${c.k}" placeholder="${esc(c.ph || '')}">${esc(val)}</textarea>`;
  else if (c.t === 'check') return `<div class="campo ${c.full ? 'total-linha' : ''}"><label class="check"><input type="checkbox" id="${id}" name="${c.k}" ${val ? 'checked' : ''}> ${esc(c.l)}</label>${c.ajuda ? `<span class="ajuda">${c.ajuda}</span>` : ''}</div>`;
  else if (c.t === 'password') inp = inputSenha(id, c.k, 'new-password', val);
  else if (c.t === 'pfx') inp = `<input type="file" id="${id}" name="${c.k}" accept=".pfx,.p12,application/x-pkcs12">`;
  else if (c.t === 'arquivo') inp = `<input type="file" id="${id}" name="${c.k}" ${c.aceitar ? `accept="${c.aceitar}"` : ''}>${val && val.length ? `<span class="ajuda">${val.map(a => esc(a.nome)).join(', ')}</span>` : ''}`;
  else if (c.t === 'moeda') inp = `<input id="${id}" name="${c.k}" data-mask="moeda" inputmode="numeric" value="${val === '' ? '' : centsTxt(val)}" placeholder="0,00">`;
  else if (['cpf', 'cnpj', 'tel', 'cep'].includes(c.t)) inp = `<input id="${id}" name="${c.k}" data-mask="${c.t}" inputmode="numeric" value="${esc(val)}" placeholder="${{ cpf: '000.000.000-00', cnpj: '00.000.000/0000-00', tel: '(00) 00000-0000', cep: '00000-000' }[c.t]}">`;
  else inp = `<input id="${id}" name="${c.k}" type="${c.t === 'pct' ? 'number' : c.t || 'text'}" value="${esc(val)}" ${c.min != null ? `min="${c.min}"` : ''} ${c.max != null ? `max="${c.max}"` : ''} ${c.step ? `step="${c.step}"` : c.t === 'pct' ? 'step="0.0001"' : ''} placeholder="${esc(c.ph || '')}" ${c.ro ? 'readonly' : ''}>`;
  return `<div class="campo ${c.full ? 'total-linha' : ''}" data-campo="${c.k}"><label for="${id}">${esc(c.l)}${req}</label>${inp}${c.ajuda ? `<span class="ajuda">${c.ajuda}</span>` : ''}</div>`;
}
function lerArquivo(file) { return new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = falha; r.readAsDataURL(file); }); }
async function enviarAnexo(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('O arquivo deve ter até 5 MB.');
  return api('POST', '/anexos', { nome: file.name, tipo: file.type, conteudo: await lerArquivo(file) });
}
async function coletar(form, campos) {
  const v = {}; let ok = true;
  $$('.campo.erro', form).forEach(e => { e.classList.remove('erro'); const m = e.querySelector('.msg-erro'); if (m) m.remove(); });
  const erro = (k, msg) => { ok = false; const c = form.querySelector(`[data-campo="${k}"]`); if (c) { c.classList.add('erro'); c.insertAdjacentHTML('beforeend', `<span class="msg-erro">${esc(msg)}</span>`); } };
  for (const c of campos) {
    const el = form.querySelector(`[name="${c.k}"]`); if (!el) continue;
    if (c.t === 'check') { v[c.k] = el.checked; continue; }
    if (c.t === 'arquivo' || c.t === 'pfx') { v[c.k] = el.files && el.files[0] ? el.files[0] : null; if (c.req && !v[c.k]) erro(c.k, 'Selecione o arquivo.'); continue; }
    let x = el.value.trim();
    if (c.req && !x) { erro(c.k, 'Campo obrigatório.'); continue; }
    if (c.t === 'moeda') x = x ? parseMoeda(x) : 0;
    else if (c.t === 'number' || c.t === 'pct') x = x === '' ? null : Number(x);
    else if (VALIDOS[c.t] && !VALIDOS[c.t](x)) { erro(c.k, 'Formato inválido.'); continue; }
    else if (c.t === 'email' && x && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)) { erro(c.k, 'E-mail inválido.'); continue; }
    if (c.t === 'moeda' && c.req && !x && !c.zero) { erro(c.k, 'Informe um valor maior que zero.'); continue; }
    if (c.validar) { const m = c.validar(x, v); if (m) { erro(c.k, m); continue; } }
    v[c.k] = x;
  }
  if (!ok) { const p = form.querySelector('.campo.erro input, .campo.erro select, .campo.erro textarea'); if (p) p.focus(); }
  return ok ? v : null;
}
/* modal de formulário completo */
function formModal({ titulo, sub, campos, valores = {}, salvar, ok = 'Salvar', largura, colunas, extra = '' }) {
  const rid = uuid(); // mesma operação, mesmo id: evita duplicidade em cliques repetidos
  const m = abrirModal({
    titulo, sub, largura,
    corpo: `<form id="fm" class="form-grade ${colunas === 3 ? 'g3c' : ''}" novalidate>${campos.map(c => htmlCampo(c, valores[c.k])).join('')}</form>${extra}`,
    rodape: `<button class="btn leve" data-act="fecharModal">Cancelar</button><button class="btn" id="fm-ok">${esc(ok)}</button>`,
  });
  const form = $('#fm', m);
  const enviar = async () => {
    const v = await coletar(form, campos); if (!v) return;
    const btn = $('#fm-ok', m);
    try {
      btn.disabled = true; btn.innerHTML = '<span class="giro"></span> Salvando…';
      for (const c of campos) if (c.t === 'arquivo') { if (v[c.k]) v[c.k] = [await enviarAnexo(v[c.k])]; else delete v[c.k]; }
      await salvar(v, rid);
      fecharModal();
    } catch (e) { toast(e.message, 'erro'); btn.disabled = false; btn.textContent = ok; }
  };
  $('#fm-ok', m).onclick = enviar;
  form.addEventListener('submit', e => { e.preventDefault(); enviar(); });
  return m;
}

// ------------------------------------------------------------------ tabela com ordenação e paginação
const TABELAS = {};
/* cols: [{l, v:(r)=>html, s:(r)=>valorOrdenacao, c:'dir'}] */
function tabela(chave, cols, linhas, op = {}) {
  const st = S.tab[chave] || (S.tab[chave] = { o: op.ordem != null ? op.ordem : -1, d: op.desc ? -1 : 1, p: 0 });
  TABELAS[chave] = op;
  let rows = linhas.slice();
  if (st.o >= 0 && cols[st.o] && cols[st.o].s) {
    const f = cols[st.o].s;
    rows.sort((a, b) => { const x = f(a), y = f(b); return (x > y ? 1 : x < y ? -1 : 0) * st.d; });
  }
  const tam = op.pagina || 15; const paginas = Math.max(1, Math.ceil(rows.length / tam));
  if (st.p >= paginas) st.p = paginas - 1;
  const vis = op.semPaginacao ? rows : rows.slice(st.p * tam, st.p * tam + tam);
  if (!rows.length) return estadoVazio(op.vazio || 'Nenhum registro encontrado', op.vazioSub || 'Ajuste os filtros ou cadastre um novo registro.', op.vazioIc);
  return `<div class="tabela-wrap"><table><thead><tr>${cols.map((c, i) => `<th class="${c.c || ''} ${c.s ? 'ord' : ''}" ${c.s ? `data-act="ordenar" data-t="${chave}" data-i="${i}"` : ''}>${c.l}${st.o === i ? `<span class="seta">${st.d > 0 ? '▲' : '▼'}</span>` : ''}</th>`).join('')}</tr></thead>
  <tbody>${vis.map(r => `<tr ${op.linha ? op.linha(r) : ''}>${cols.map(c => `<td class="${c.c || ''}">${c.v(r)}</td>`).join('')}</tr>`).join('')}${op.rodape ? op.rodape(rows) : ''}</tbody></table></div>
  ${!op.semPaginacao && rows.length > tam ? `<div class="paginacao"><span>${st.p * tam + 1}–${Math.min(rows.length, st.p * tam + tam)} de ${rows.length}</span><div class="btns"><button class="btn leve peq" data-act="pag" data-t="${chave}" data-d="-1" ${st.p === 0 ? 'disabled' : ''} aria-label="Página anterior">${ic('esq', 14)} Anterior</button>${numerosPagina(chave, st.p, paginas)}<button class="btn leve peq" data-act="pag" data-t="${chave}" data-d="1" ${st.p >= paginas - 1 ? 'disabled' : ''} aria-label="Próxima página">Próxima ${ic('dir', 14)}</button></div></div>` : `<div class="paginacao"><span>${rows.length} registro${rows.length > 1 ? 's' : ''}</span></div>`}`;
}
ACOES.ordenar = el => { const st = S.tab[el.dataset.t]; const i = +el.dataset.i; if (st.o === i) st.d *= -1; else { st.o = i; st.d = 1; } render(); };
ACOES.pag = el => { S.tab[el.dataset.t].p += +el.dataset.d; render(); };
ACOES.pagIr = el => { S.tab[el.dataset.t].p = +el.dataset.p; render(); };
/* botões numerados: primeira, última e vizinhas da atual */
function numerosPagina(chave, atual, total) {
  const ps = []; for (let i = 0; i < total; i++) if (i === 0 || i === total - 1 || Math.abs(i - atual) <= 1) ps.push(i);
  let h = '', ant = -1;
  ps.forEach(i => { if (ant >= 0 && i - ant > 1) h += '<span class="pag-reticencias">…</span>'; h += `<button class="pag-num ${i === atual ? 'ativo' : ''}" data-act="pagIr" data-t="${chave}" data-p="${i}" ${i === atual ? 'aria-current="page"' : ''}>${i + 1}</button>`; ant = i; });
  return h;
}
function resetPag(chave) { if (S.tab[chave]) S.tab[chave].p = 0; }

function estadoVazio(titulo, sub, icone = 'lista', botao = '') {
  return `<div class="vazio"><div class="ic">${ic(icone, 24)}</div><b>${esc(titulo)}</b><div>${sub || ''}</div>${botao ? `<div style="margin-top:14px">${botao}</div>` : ''}</div>`;
}
const BADGE = {
  paga: ['Paga', 'verde'], recebida: ['Recebida', 'verde'], pendente: ['Pendente', 'laranja'], vencida: ['Vencida', 'vermelho'], parcial: ['Parcialmente paga', 'azul'],
  emitida: ['Emitida', 'azul'], rascunho: ['Rascunho', 'cinza'], cancelada: ['Cancelada', 'cinza'], prevista: ['Prevista', 'laranja'],
  'Aberta': ['Aberta', 'vermelho'], 'Em andamento': ['Em andamento', 'laranja'], 'Aguardando fornecedor': ['Aguardando fornecedor', 'azul'], 'Resolvida': ['Resolvida', 'verde'], 'Cancelada': ['Cancelada', 'cinza'],
  aprovada: ['Aprovada', 'verde'], solicitada: ['Solicitada', 'laranja'], rejeitada: ['Rejeitada', 'vermelho'],
  'Alta': ['Alta', 'vermelho'], 'Média': ['Média', 'laranja'], 'Baixa': ['Baixa', 'cinza'],
  'Ativo': ['Ativo', 'verde'], 'Inativo': ['Inativo', 'cinza'], 'Ocupada': ['Ocupada', 'verde'], 'Alugada': ['Alugada', 'azul'], 'Vazia': ['Vazia', 'cinza'], 'Em obras': ['Em obras', 'laranja'],
  atrasada: ['Atrasada', 'vermelho'],
  'Em aprovação': ['Em aprovação', 'laranja'], 'Encerrado': ['Encerrado', 'cinza'], 'Rejeitado': ['Rejeitado', 'vermelho'], 'Cancelado': ['Cancelado', 'cinza'],
  'Em cotação': ['Em cotação', 'azul'], 'Aprovada': ['Aprovada', 'verde'], 'Rejeitada': ['Rejeitada', 'vermelho'],
  'Em execução': ['Em execução', 'laranja'], 'Concluída': ['Concluída', 'verde'],
  'Operando': ['Operando', 'verde'], 'Em manutenção': ['Em manutenção', 'laranja'], 'Parado': ['Parado', 'vermelho'], 'Desativado': ['Desativado', 'cinza'],
  vencido: ['Vencido', 'vermelho'], avencer: ['A vencer', 'laranja'], vigente: ['Vigente', 'verde'],
};
const badge = (s, txt) => { const b = BADGE[s] || [s, 'cinza']; return `<span class="badge ${b[1]}">${esc(txt || b[0])}</span>`; };

// ------------------------------------------------------------------ gráficos (SVG próprio, sem dependências)
let GRAF_ID = 0;
/* degradê vertical para preencher barras e áreas */
const gradV = (id, cor, a1 = 1, a2 = .55) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cor}" stop-opacity="${a1}"/><stop offset="1" stop-color="${cor}" stop-opacity="${a2}"/></linearGradient>`;
function grafBarras({ rotulos, series, altura = 260, fmt = brl, linha, corPorValor }) {
  const W = 720, H = altura, pe = 56, pd = 12, pt = 14, pb = 30; const gid = 'gb' + (++GRAF_ID);
  const todos = series.flatMap(s => s.valores).concat(linha ? linha.valores : []);
  const max = Math.max(1, ...todos.map(Math.abs)); const min = Math.min(0, ...todos);
  const escala = nice(max); const esMin = min < 0 ? -nice(-min) : 0;
  const y = v => pt + (H - pt - pb) * (1 - (v - esMin) / (escala - esMin));
  const gw = (W - pe - pd) / rotulos.length; const bw = Math.min(28, (gw * 0.62) / series.length);
  const cores = new Set(series.map(se => se.cor)); if (corPorValor) { cores.add(corPorValor[0]); cores.add(corPorValor[1]); }
  const idCor = {}; let defs = ''; [...cores].forEach((c, k) => { idCor[c] = gid + 'c' + k; defs += gradV(idCor[c], c, 1, .62); });
  let s = '';
  for (let i = 0; i <= 4; i++) { const v = esMin + (escala - esMin) * i / 4; s += `<line class="grade-l" x1="${pe}" x2="${W - pd}" y1="${y(v)}" y2="${y(v)}"/><text class="eixo" x="${pe - 8}" y="${y(v) + 4}" text-anchor="end">${brlCurto(v)}</text>`; }
  rotulos.forEach((r, i) => {
    const cx = pe + gw * i + gw / 2; const x0 = cx - (bw * series.length + 4 * (series.length - 1)) / 2;
    const dica = `<b>${esc(r)}</b>` + series.map(se => `<i style="background:${se.cor}"></i>${esc(se.nome)}: ${fmt(se.valores[i])}`).join('<br>') + (linha ? `<br><i style="background:${linha.cor}"></i>${esc(linha.nome)}: ${fmt(linha.valores[i])}` : '');
    s += `<rect x="${pe + gw * i}" y="${pt}" width="${gw}" height="${H - pt - pb}" rx="8" fill="transparent" data-dica="${esc(dica)}"/>`;
    series.forEach((se, k) => {
      const v = se.valores[i]; const y0 = y(Math.max(0, v)), y1 = y(Math.min(0, v));
      const cor = corPorValor ? (v >= 0 ? corPorValor[0] : corPorValor[1]) : se.cor;
      s += `<rect class="barra ${v < 0 ? 'neg' : ''}" style="animation-delay:${(i * 0.04).toFixed(2)}s" x="${x0 + k * (bw + 4)}" y="${y0}" width="${bw}" height="${Math.max(1, y1 - y0)}" rx="5" fill="url(#${idCor[cor]})" pointer-events="none"/>`;
    });
    s += `<text class="eixo" x="${cx}" y="${H - 8}" text-anchor="middle">${esc(r)}</text>`;
  });
  if (linha) {
    const pts = linha.valores.map((v, i) => `${pe + gw * i + gw / 2},${y(v)}`);
    s += `<polyline class="linha-anim" pathLength="1" points="${pts.join(' ')}" fill="none" stroke="${linha.cor}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>` + linha.valores.map((v, i) => `<circle class="ponto-l" cx="${pe + gw * i + gw / 2}" cy="${y(v)}" r="4" style="fill:var(--card)" stroke="${linha.cor}" stroke-width="2" pointer-events="none"/>`).join('');
  }
  if (esMin < 0) s += `<line class="zero-l" x1="${pe}" x2="${W - pd}" y1="${y(0)}" y2="${y(0)}"/>`;
  return `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img"><defs>${defs}</defs>${s}</svg></div>`;
}
/* linhas / áreas: series [{nome, cor, valores, area}]; tracejarDesde = índice a partir do qual os valores são previstos */
function grafLinha({ rotulos, series, altura = 240, fmt = brl, tracejarDesde = null, eixo = brlCurto, marcarHoje = null, inteiro = false }) {
  const W = 720, H = altura, pe = 56, pd = 14, pt = 18, pb = 30; const gid = 'gl' + (++GRAF_ID);
  const todos = series.flatMap(s => s.valores);
  const max = Math.max(1, ...todos); const min = Math.min(0, ...todos);
  const escala = inteiro ? Math.max(4, Math.ceil(max / 4) * 4) : nice(Math.max(1, Math.abs(max))); const esMin = min < 0 ? -nice(-min) : 0;
  const y = v => pt + (H - pt - pb) * (1 - (v - esMin) / (escala - esMin));
  const n = rotulos.length; const x = i => n === 1 ? (pe + W - pd) / 2 : pe + (W - pe - pd) * i / (n - 1);
  let defs = '', s = '';
  for (let i = 0; i <= 4; i++) { const v = esMin + (escala - esMin) * i / 4; s += `<line class="grade-l" x1="${pe}" x2="${W - pd}" y1="${y(v)}" y2="${y(v)}"/><text class="eixo" x="${pe - 8}" y="${y(v) + 4}" text-anchor="end">${eixo(v)}</text>`; }
  if (esMin < 0) s += `<line class="zero-l" x1="${pe}" x2="${W - pd}" y1="${y(0)}" y2="${y(0)}"/>`;
  if (marcarHoje != null) s += `<line class="hoje-l" x1="${x(marcarHoje)}" x2="${x(marcarHoje)}" y1="${pt}" y2="${H - pb}"/><text class="hoje-t" x="${x(marcarHoje)}" y="${pt - 6}" text-anchor="middle">HOJE</text>`;
  // curva suave (Catmull-Rom convertida em Bézier)
  const caminho = pts => pts.map((p, i) => { if (!i) return `M${p[0].toFixed(1)},${p[1].toFixed(1)}`; const p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p3 = pts[i + 1] || p; const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6], c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6]; return `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p[0].toFixed(1)},${p[1].toFixed(1)}`; }).join(' ');
  const base = y(Math.max(esMin, 0));
  series.forEach((se, k) => {
    const pts = se.valores.map((v, i) => [x(i), y(v)]); const id = gid + 'a' + k;
    if (se.area) { defs += gradV(id, se.cor, .30, 0); s += `<path class="area-anim" d="${caminho(pts)} L${x(n - 1)},${base} L${x(0)},${base} Z" fill="url(#${id})" pointer-events="none"/>`; }
    if (tracejarDesde != null && tracejarDesde > 0 && tracejarDesde < n - 1) {
      s += `<path class="linha-anim" pathLength="1" d="${caminho(pts.slice(0, tracejarDesde + 1))}" fill="none" stroke="${se.cor}" stroke-width="2.6" stroke-linecap="round" pointer-events="none"/>`;
      s += `<path class="area-anim" d="${caminho(pts.slice(tracejarDesde))}" fill="none" stroke="${se.cor}" stroke-width="2.4" stroke-dasharray="5 6" stroke-linecap="round" opacity=".85" pointer-events="none"/>`;
    } else s += `<path class="linha-anim" pathLength="1" d="${caminho(pts)}" fill="none" stroke="${se.cor}" stroke-width="2.6" stroke-linecap="round" pointer-events="none"/>`;
    s += pts.map(p => `<circle class="ponto-l area-anim" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" style="fill:var(--card)" stroke="${se.cor}" stroke-width="2" pointer-events="none"/>`).join('');
  });
  const gw = n > 1 ? (W - pe - pd) / (n - 1) : W - pe - pd;
  rotulos.forEach((r, i) => {
    const dica = `<b>${esc(r)}${tracejarDesde != null && i > tracejarDesde ? ' · previsto' : ''}</b>` + series.map(se => `<i style="background:${se.cor}"></i>${esc(se.nome)}: ${fmt(se.valores[i])}`).join('<br>');
    const x0 = Math.max(pe, x(i) - gw / 2), x1 = Math.min(W - pd, x(i) + gw / 2);
    s += `<rect x="${x0.toFixed(1)}" y="${pt}" width="${(x1 - x0).toFixed(1)}" height="${H - pt - pb}" fill="transparent" data-dica="${esc(dica)}"/>`;
    s += `<text class="eixo" x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(r)}</text>`;
  });
  return `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img"><defs>${defs}</defs>${s}</svg></div>`;
}
/* rosca: itens [{nome, valor, cor, extra}] — legenda ao lado com valor e percentual */
function grafRosca({ itens, fmt = brl, centro, rotuloCentro = 'Total' }) {
  const tot = soma(itens, i => i.valor);
  const R = 80, r = 56, C = 90; let a = -Math.PI / 2; let s = '';
  const pt = (ang, raio) => [(C + raio * Math.cos(ang)).toFixed(2), (C + raio * Math.sin(ang)).toFixed(2)];
  const vis = itens.filter(i => i.valor > 0);
  if (!tot) s = `<circle cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" stroke="var(--cinza-claro)" stroke-width="${R - r}"/>`;
  else if (vis.length === 1) { const it = vis[0]; s = `<circle class="fatia" cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" stroke="${it.cor}" stroke-width="${R - r}" data-dica="${esc(`<b>${esc(it.nome)}</b>${fmt(it.valor)} · 100%`)}"/>`; }
  else vis.forEach((it, k) => {
    const frac = it.valor / tot; const fim = a + frac * Math.PI * 2 - 0.025;
    const [x1, y1] = pt(a, R), [x2, y2] = pt(fim, R), [x3, y3] = pt(fim, r), [x4, y4] = pt(a, r); const g = fim - a > Math.PI ? 1 : 0;
    const dica = `<b>${esc(it.nome)}</b>${fmt(it.valor)} · ${pct(frac * 100)}${it.extra ? '<br>' + esc(it.extra) : ''}`;
    s += `<path class="fatia" style="animation-delay:${(k * 0.06).toFixed(2)}s" d="M${x1},${y1} A${R},${R} 0 ${g} 1 ${x2},${y2} L${x3},${y3} A${r},${r} 0 ${g} 0 ${x4},${y4} Z" fill="${it.cor}" data-dica="${esc(dica)}"/>`;
    a += frac * Math.PI * 2;
  });
  s += `<text class="rosca-centro-v" x="${C}" y="${C + 2}" text-anchor="middle">${esc(centro != null ? centro : brlCurto(tot))}</text><text class="rosca-centro-r" x="${C}" y="${C + 20}" text-anchor="middle">${esc(rotuloCentro)}</text>`;
  const leg = itens.map(it => `<div><i style="background:${it.cor}"></i><span title="${esc(it.nome)}">${esc(it.nome)}</span><b>${fmt(it.valor)}<small>${tot ? pct(it.valor / tot * 100, 0) : '—'}</small></b></div>`).join('');
  return `<div class="rosca-cont"><div class="rosca-wrap"><div class="grafico"><svg viewBox="0 0 180 180" role="img">${s}</svg></div><div class="rosca-leg">${leg}</div></div></div>`;
}
function nice(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
document.addEventListener('mouseover', e => {
  const alvo = e.target.closest('[data-dica]'); const g = alvo && alvo.closest('.grafico');
  $$('.dica').forEach(d => { if (!g || d.parentNode !== g) d.remove(); });
  if (!alvo || !g) return;
  let d = g.querySelector('.dica'); if (!d) { d = document.createElement('div'); d.className = 'dica'; g.appendChild(d); }
  d.innerHTML = alvo.getAttribute('data-dica');
  const rg = g.getBoundingClientRect(), ra = alvo.getBoundingClientRect();
  let x = ra.left - rg.left + ra.width / 2; x = Math.max(90, Math.min(rg.width - 90, x));
  d.style.left = x + 'px'; d.style.top = (ra.top - rg.top + 10) + 'px';
});
function barraH(rotulo, valorTxt, pctv, cor) { return `<div class="barra-h"><div class="topo-b"><span>${esc(rotulo)}</span><span class="num">${valorTxt}</span></div><div class="trilho"><div style="width:${Math.max(0, Math.min(100, pctv))}%;${cor ? 'background:' + cor : ''}"></div></div></div>`; }

// ------------------------------------------------------------------ exportação / impressão
function baixarCSV(nome, cab, linhas) {
  const q = v => { const s = String(v == null ? '' : v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '﻿' + [cab, ...linhas].map(l => l.map(q).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = nome + '.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Arquivo ' + nome + '.csv gerado.', 'ok');
}
const csvValor = c => centsTxt(c);
/* planilha Excel (formato XML Spreadsheet 2003, abre no Excel e no LibreOffice sem conversão) — secoes: [{titulo, cab, linhas}] com números brutos */
function baixarXLS(nome, secoes) {
  const x = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cel = v => typeof v === 'number' ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>` : `<Cell><Data ss:Type="String">${x(v)}</Data></Cell>`;
  const abas = secoes.map((s, i) => `<Worksheet ss:Name="${x(String(s.titulo || 'Planilha').replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) + (secoes.length > 1 ? ' ' + (i + 1) : ''))}"><Table>
    <Row><Cell ss:StyleID="t"><Data ss:Type="String">${x(s.titulo)}</Data></Cell></Row><Row>${s.cab.map(c => `<Cell ss:StyleID="c"><Data ss:Type="String">${x(c)}</Data></Cell>`).join('')}</Row>
    ${s.linhas.map(l => `<Row>${l.map(cel).join('')}</Row>`).join('')}</Table></Worksheet>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="t"><Font ss:Bold="1" ss:Size="13"/></Style><Style ss:ID="c"><Font ss:Bold="1"/><Interior ss:Color="#EAF2FF" ss:Pattern="Solid"/></Style></Styles>${abas}</Workbook>`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([xml], { type: 'application/vnd.ms-excel' })); a.download = nome + '.xls'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Planilha ' + nome + '.xls gerada.', 'ok');
}
/* abre um documento imprimível (o usuário pode salvar como PDF na janela de impressão) */
function imprimir(titulo, corpoHtml) {
  const w = window.open('', '_blank');
  if (!w) { toast('Permita pop-ups para gerar o PDF.', 'erro'); return; }
  const condo = D && D.condo ? D.condo : {};
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
  body{font-family:Inter,system-ui,Segoe UI,Arial,sans-serif;color:#142541;margin:32px;font-size:12.5px} h1{font-size:20px;margin:0 0 4px} h2{font-size:15px;margin:22px 0 8px;color:#2166CC}
  .cab{display:flex;justify-content:space-between;border-bottom:3px solid #2166CC;padding-bottom:12px;margin-bottom:18px} .marca{font-weight:800;color:#2166CC;letter-spacing:.08em;font-size:18px}
  table{width:100%;border-collapse:collapse;margin:6px 0 14px} th{text-align:left;background:#EAF2FF;padding:7px 8px;font-size:11px;text-transform:uppercase;letter-spacing:.04em} td{padding:6px 8px;border-bottom:1px solid #DCE5F2}
  .dir{text-align:right} .tot td{font-weight:700;background:#F3F6FC} .muted{color:#647694} .box{border:1px solid #DCE5F2;border-radius:8px;padding:12px;margin:10px 0}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px} .rod{margin-top:28px;font-size:10.5px;color:#647694;border-top:1px solid #DCE5F2;padding-top:8px}
  .codigo{font-family:Consolas,monospace;font-size:14px;letter-spacing:.06em;background:#F3F6FC;padding:8px;border-radius:6px} .pb{page-break-after:always}
  @media print{body{margin:12mm}} </style></head><body>
  <div class="cab"><div><img src="${location.origin}/img/siscon-logo.svg" alt="SISCON" style="height:46px;display:block;margin-bottom:4px"><div class="muted">${esc(condo.nome || '')} · CNPJ ${esc(condo.cnpj || '')}</div></div><div class="muted" style="text-align:right">${esc(titulo)}<br>Emitido em ${dt(hoje())} por ${esc(S.user ? S.user.nome : '')}</div></div>
  ${corpoHtml}<div class="rod">Documento gerado pelo SISCON — Sistema de Gestão de Condomínios.</div>
  <script>setTimeout(function(){window.print()},300)<\/script></body></html>`);
  w.document.close();
}
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); toast('Mensagem copiada para a área de transferência.', 'ok'); }
  catch (e) { const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); toast('Mensagem copiada.', 'ok'); }
}

// ------------------------------------------------------------------ roteamento e layout
const MENU = [
  ['Visão geral', [['dashboard', 'Dashboard', 'painel'], ['analitica', 'Visão analítica', 'grafico'], ['inteligencia', 'SISCON Inteligência', 'brilho']]],
  ['Financeiro', [['financeiro', 'Financeiro', 'carteira'], ['boletos', 'Boletos e cobranças', 'boleto'], ['inadimplencia', 'Inadimplência', 'alerta'], ['lancamentos', 'Despesas e receitas', 'setas'], ['fluxo', 'Fluxo de caixa', 'tendencia'], ['orcamento', 'Orçamento anual', 'alvo'], ['planocontas', 'Plano de contas', 'lista']]],
  ['Administração', [['condominios', 'Condomínios', 'predio'], ['unidades', 'Unidades e moradores', 'pessoas'], ['fornecedores', 'Fornecedores e contratos', 'caminhao'], ['manutencao', 'Manutenção', 'martelo'], ['documentos', 'Documentos', 'pasta']]],
  ['Operação', [['reservas', 'Espaços comuns', 'calendario'], ['ocorrencias', 'Ocorrências', 'ferramenta'], ['notificacoes', 'Notificações', 'sino'], ['relatorios', 'Relatórios', 'relatorio'], ['auditoria', 'Auditoria', 'escudo']]],
  ['Sistema', [['configuracoes', 'Configurações', 'engrenagem']]],
];
const ACESSO_PAGINA = { analitica: 'receitas', financeiro: 'receitas', boletos: 'cobrancas', inadimplencia: 'cobrancas', lancamentos: 'despesas', fluxo: 'receitas', orcamento: 'orcamento', planocontas: 'planoContas', fornecedores: 'fornecedores', manutencao: 'equipamentos', documentos: 'documentos', inteligencia: '#ia' };
const paginaPermitida = k => { const a = ACESSO_PAGINA[k]; return !a || (a === '#ia' ? !!(S.user && S.user.permissoes.ia) : podeLer(a)); };
function lerRota() { S.rota = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/').map(decodeURIComponent); }
function ir(h) { if (location.hash === '#/' + h) render(); else location.hash = '#/' + h; }
window.addEventListener('hashchange', () => { lerRota(); S.ui.menuAberto = false; S.ui.notAberto = false; S.ui.perfilAberto = false; S.ui.cfgAberto = false; esconderDicaMenu(); render(true); });

function layout() {
  const u = S.user; const condos = S.d.condominios;
  const nNot = typeof contarNaoLidas === 'function' ? contarNaoLidas() : 0;
  // contadores discretos ao lado dos itens do menu
  const contadoresMenu = {};
  if (D && D.condo) {
    if (nNot) contadoresMenu.notificacoes = { v: nNot, tipo: 'alerta', t: nNot + ' notificação(ões) não lida(s)' };
    if (podeLer('cobrancas')) { const ni = inadimplencia().unidades.length; if (ni) contadoresMenu.inadimplencia = { v: ni, tipo: 'aviso', t: ni + ' unidade(s) inadimplente(s)' }; }
    const oc = D.ocorrencias.filter(o => ['Aberta', 'Em andamento', 'Aguardando fornecedor'].includes(o.status)).length;
    if (oc) contadoresMenu.ocorrencias = { v: oc, tipo: '', t: oc + ' ocorrência(s) em aberto' };
    const rs = D.reservas.filter(r => r.status === 'solicitada' && r.data >= hoje()).length;
    if (rs) contadoresMenu.reservas = { v: rs, tipo: '', t: rs + ' reserva(s) aguardando aprovação' };
    const ap = D.contratos.filter(c => c.status === 'Em aprovação').length + D.cotacoes.filter(c => c.status === 'Em cotação' && c.propostas.length).length;
    if (ap && podeAprovar()) contadoresMenu.fornecedores = { v: ap, tipo: 'aviso', t: ap + ' contratação(ões) aguardando aprovação' };
    const os = D.ordens.filter(o => !['Concluída', 'Cancelada'].includes(o.status)).length;
    if (os) contadoresMenu.manutencao = { v: os, tipo: '', t: os + ' ordem(ns) de serviço em aberto' };
  }
  const mini = sidebarMini();
  return `<div class="app ${mini ? 'sb-mini' : ''}">
  <aside class="sidebar ${S.ui.menuAberto ? 'aberta' : ''}">
    <div class="logo"><a href="#/dashboard" aria-label="SISCON — ir para o dashboard"><img class="logo-full" src="/img/siscon-logo-branca.svg" alt="SISCON — Gestão de Condomínios"><img class="logo-mini" src="/img/siscon-icone.svg" alt="SISCON"></a>
      <button class="sb-recolher" data-act="recolherMenu" title="${mini ? 'Expandir menu' : 'Recolher menu'}" aria-label="${mini ? 'Expandir menu' : 'Recolher menu'}" aria-expanded="${!mini}">${ic('esq', 14)}</button></div>
    ${D.condo ? `<a class="sb-condo" href="#/condominios" title="Condomínio selecionado — ver todos" data-tip="${esc(D.condo.nome)}">
      <span class="sb-condo-ic">${esc(iniciais(D.condo.nome.replace(/^(residencial|condom[ií]nio|edif[ií]cio|conjunto)\s+/i, '')))}</span>
      <span class="sb-condo-txt"><b>${esc(D.condo.nome)}</b><small>${D.unidades.length} unidade${D.unidades.length === 1 ? '' : 's'}${condos.filter(c => c.ativo).length > 1 ? ` · ${condos.filter(c => c.ativo).length} condomínios` : ''}</small></span>
      ${ic('dir', 15)}</a>` : ''}
    <nav class="menu" aria-label="Menu principal">${MENU.map(([g, itens]) => {
      const vis = itens.filter(([k]) => paginaPermitida(k));
      return vis.length ? `<div class="menu-grupo">${g}</div>` + vis.map(([k, l, i]) => {
        const ativo = S.rota[0] === k || (k === 'unidades' && S.rota[0] === 'unidade') || (k === 'boletos' && S.rota[0] === 'cobranca') || (k === 'fornecedores' && S.rota[0] === 'fornecedor') || (k === 'manutencao' && S.rota[0] === 'equipamento');
        const n = contadoresMenu[k];
        return `<a href="#/${k}" class="${ativo ? 'ativo' : ''}" data-tip="${esc(l)}${n ? ' · ' + esc(n.t) : ''}" ${ativo ? 'aria-current="page"' : ''}><span class="mi">${ic(i)}</span><span class="ml">${l}</span>${n ? `<span class="contador ${n.tipo}" title="${esc(n.t)}">${n.v > 99 ? '99+' : n.v}</span>` : ''}</a>`;
      }).join('') : '';
    }).join('')}</nav>
    <div class="sb-usuario" data-tip="${esc(u.nome)} · ${esc(u.perfilNome)}">
      <span class="avatar">${iniciais(u.nome)}</span>
      <span class="sb-usuario-txt"><b>${esc(u.nome)}</b><small><i class="sb-online"></i>${esc(u.perfilNome)}</small></span>
      <button class="sb-sair" data-act="sair" title="Sair do sistema" aria-label="Sair do sistema">${ic('sair', 17)}</button>
    </div>
    <div class="sb-versao" title="Servidor: ${esc(location.host)}">SISCON v2.0 · ${esc(location.host)}</div>
  </aside>
  <div class="veu ${S.ui.menuAberto ? 'aberta' : ''}" data-act="menuMobile"></div>
  <div class="principal">
    <header class="topo">
      <button class="icone-btn hamburguer" data-act="menuMobile" aria-label="Abrir menu">${ic('menu')}</button>
      ${saudacaoTopo(u)}
      <div class="condo-sel"><span class="condo-tag">${ic('predio', 18)}</span><div class="condo-txt"><small>Condomínio</small>${condos.length > 1 ? `<select id="sel-condo" aria-label="Condomínio selecionado">${condos.filter(c => c.ativo || c.id === S.condoId).map(c => `<option value="${c.id}" ${c.id === S.condoId ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select>` : `<b>${esc(D.condo ? D.condo.nome : 'Nenhum condomínio')}</b>`}</div></div>
      <button class="busca busca-gatilho" data-act="abrirBusca" aria-label="Pesquisa global (Ctrl+K)">${ic('busca', 16)}<span>Pesquisar no SISCON…</span><span class="kbd">Ctrl K</span></button>
      <button class="icone-btn busca-mobile" data-act="abrirBusca" aria-label="Pesquisar">${ic('busca')}</button>
      ${botaoTema()}
      <div class="not-wrap"><button class="icone-btn ${nNot ? 'tem-not' : ''}" data-act="menuNot" aria-label="Notificações${nNot ? ': ' + nNot + ' não lidas' : ''}" aria-expanded="${!!S.ui.notAberto}" title="Central de notificações">${ic('sino')}${nNot ? `<span class="ponto">${nNot > 99 ? '99+' : nNot}</span>` : ''}</button>${S.ui.notAberto ? painelNotificacoes(nNot) : ''}</div>
      <div class="not-wrap"><button class="icone-btn" data-act="menuConfig" aria-label="Configurações rápidas" aria-expanded="${!!S.ui.cfgAberto}" title="Configurações rápidas">${ic('engrenagem')}</button>${S.ui.cfgAberto ? painelConfig() : ''}</div>
      <span class="topo-sep"></span>
      <div class="perfil" data-act="menuPerfil" aria-expanded="${!!S.ui.perfilAberto}"><div class="avatar">${iniciais(u.nome)}</div><div class="perfil-texto"><b>${esc(u.nome)}</b><small>${esc(u.perfilNome)}</small></div><span class="perfil-texto">${ic('baixo', 15)}</span>
        ${S.ui.perfilAberto ? `<div class="menu-flutuante"><div class="mf-cab"><b>${esc(u.nome)}</b><small>${esc(u.email || u.perfilNome)}</small></div><button data-act="trocarSenha">${ic('chave', 16)} Alterar minha senha</button><a href="#/configuracoes">${ic('engrenagem', 16)} Configurações</a><button class="mf-sair" data-act="sair">${ic('sair', 16)} Sair</button></div>` : ''}
      </div>
    </header>
    ${u.trocarSenha ? `<div class="faixa-demo" style="background:var(--azul-claro);color:var(--t-azul);border-color:var(--borda)">${ic('chave', 15)} Você está usando a senha inicial. <a href="#" data-act="trocarSenha" style="font-weight:600">Altere sua senha</a> antes de liberar o acesso aos funcionários.</div>` : ''}
    ${S.ui.novaVersao ? `<div class="faixa-demo" style="background:var(--verde-claro);color:var(--t-verde);border-color:var(--borda)">${ic('info', 15)} Uma nova versão do SISCON foi instalada no servidor. <a href="#" data-act="atualizarApp" style="font-weight:700;color:var(--t-verde)">Atualizar agora</a></div>` : ''}
    <main class="conteudo" id="conteudo"></main>
  </div></div>`;
}

/* menu lateral recolhido (preferência salva neste navegador) */
function sidebarMini() {
  if (S.ui.sbMini == null) { try { S.ui.sbMini = localStorage.getItem('siscon-sb') === 'mini'; } catch (e) { S.ui.sbMini = false; } }
  return S.ui.sbMini;
}
ACOES.recolherMenu = () => {
  S.ui.sbMini = !sidebarMini();
  try { localStorage.setItem('siscon-sb', S.ui.sbMini ? 'mini' : 'normal'); } catch (e) { }
  esconderDicaMenu(); render();
};
/* dica (tooltip) dos itens quando o menu está recolhido — posicionada fora da área com rolagem */
function esconderDicaMenu() { const t = document.getElementById('sb-tip'); if (t) t.remove(); }
document.addEventListener('mouseover', e => {
  const alvo = e.target.closest && e.target.closest('.sb-mini .sidebar [data-tip]');
  if (!alvo || window.innerWidth <= 1024) { esconderDicaMenu(); return; }
  let t = document.getElementById('sb-tip');
  if (!t) { t = document.createElement('div'); t.id = 'sb-tip'; t.className = 'sb-tip'; document.body.appendChild(t); }
  t.textContent = alvo.getAttribute('data-tip');
  const r = alvo.getBoundingClientRect();
  t.style.left = (r.right + 14) + 'px'; t.style.top = (r.top + r.height / 2) + 'px';
});
window.addEventListener('scroll', esconderDicaMenu, true);

/* central de notificações (lista rápida no topo; a página completa continua em Notificações) */
/* central de notificações: filtro por situação e categoria, marcar como lida e abrir o registro relacionado */
function painelNotificacoes(nNot) {
  const lidas = new Set(S.d.lidas || []);
  const todas = typeof notificacoes === 'function' ? notificacoes() : [];
  const filtro = S.ui.notFiltro || 'naolidas', cat = S.ui.notCat || '';
  const cats = [...new Set(todas.map(x => x.cat))];
  const lista = todas.filter(x => (filtro === 'todas' || !lidas.has(x.chave)) && (!cat || x.cat === cat)).slice(0, 12);
  const chip = (act, v, l, at) => `<button class="${at ? 'ativo' : ''}" data-act="${act}" data-v="${esc(v)}">${l}</button>`;
  return `<div class="painel-not" role="dialog" aria-label="Central de notificações"><div class="pn-cab"><div><b>Notificações</b><small>${nNot ? `${nNot} não lida${nNot === 1 ? '' : 's'}` : 'Tudo lido'}</small></div>${nNot ? `<button class="btn fantasma peq" data-act="notLerTodas">${ic('check', 14)} Marcar todas</button>` : ''}</div>
    <div class="pn-filtros"><div class="segmentado">${chip('notFiltro', 'naolidas', 'Não lidas', filtro === 'naolidas')}${chip('notFiltro', 'todas', 'Todas', filtro === 'todas')}</div>
      ${cats.length > 1 ? `<select data-pn-cat aria-label="Categoria"><option value="">Todas as categorias</option>${cats.map(c => `<option value="${esc(c)}" ${c === cat ? 'selected' : ''}>${esc((typeof CAT_NOT !== 'undefined' && CAT_NOT[c]) || c)}</option>`).join('')}</select>` : ''}</div>
    <div class="pn-lista">${lista.length ? `<div class="alertas">${lista.map(x => { const l = lidas.has(x.chave); return `<div class="alerta ${l ? 'lida' : 'nova'}" data-act="irNot" data-h="${esc(x.link)}" data-k="${esc(x.chave)}" role="link" tabindex="0"><div class="ic ${x.nivel}">${ic(x.ic, 16)}</div><div style="min-width:0;flex:1"><b>${esc(x.titulo)}</b><small>${esc(x.texto)}</small></div>${l ? '' : `<button class="pn-ler" data-act="notLer" data-k="${esc(x.chave)}" title="Marcar como lida" aria-label="Marcar como lida">${ic('check', 14)}</button>`}</div>`; }).join('')}</div>` : estadoVazio(filtro === 'naolidas' ? 'Nenhuma notificação não lida' : 'Tudo em dia', filtro === 'naolidas' && todas.length ? 'Veja as já lidas em “Todas”.' : 'Nenhuma notificação no momento.', 'check')}</div>
    <a class="pn-rod" href="#/notificacoes" data-act="irNot" data-h="notificacoes">Abrir a central completa</a></div>`;
}
ACOES.menuNot = () => { S.ui.notAberto = !S.ui.notAberto; S.ui.perfilAberto = false; S.ui.cfgAberto = false; render(); };
ACOES.notFiltro = el => { S.ui.notFiltro = el.dataset.v; render(); };
ACOES.notLer = async el => { try { await api('POST', '/notificacoes/lidas', { chaves: [el.dataset.k] }); await recarregar(); render(); } catch (e) { toast(e.message, 'erro'); } };
ACOES.notLerTodas = async () => { try { await api('POST', '/notificacoes/lidas', { chaves: notificacoes().map(n => n.chave) }); await recarregar(); render(); toast('Todas as notificações foram marcadas como lidas.', 'ok'); } catch (e) { toast(e.message, 'erro'); } };
/* abrir uma notificação leva ao registro e a marca como lida */
ACOES.irNot = el => {
  S.ui.notAberto = false;
  const k = el.dataset.k; const lidas = new Set(S.d.lidas || []);
  if (k && !lidas.has(k)) api('POST', '/notificacoes/lidas', { chaves: [k] }).then(recarregar).then(() => render()).catch(() => { });
  ir(el.dataset.h);
};
document.addEventListener('change', e => { if (e.target.matches && e.target.matches('[data-pn-cat]')) { S.ui.notCat = e.target.value; render(); } });
/* saudação e data no cabeçalho (telas largas) */
function saudacaoTopo(u) {
  const h = new Date().getHours(); const s = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const data = new Date(Calc.parseISO(hoje())).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return `<div class="topo-saud"><b>${s}, ${esc(u.nome.split(' ')[0])}</b><small>${esc(data.charAt(0).toUpperCase() + data.slice(1))}</small></div><span class="topo-sep topo-sep-saud"></span>`;
}

let ultimaRota = '';
function render(mudouRota) {
  if (!S.user || !S.d) return;
  const raiz = $('#raiz');
  // preserva foco/cursor em filtros durante redesenho
  const ativo = document.activeElement; const chaveFoco = ativo && (ativo.dataset.f || ativo.id); const pos = ativo && ativo.selectionStart;
  const scroll = window.scrollY;
  raiz.innerHTML = layout();
  const pag = PAGINAS[S.rota[0]] || PAGINAS.dashboard;
  let html;
  try {
    if (!D.condo && !['condominios', 'configuracoes'].includes(S.rota[0])) html = `<div class="boas-vindas"><div class="card bv-card">${estadoVazio('Bem-vindo ao SISCON', 'Nenhum condomínio cadastrado ainda. Cadastre o primeiro condomínio para começar a usar o sistema.', 'predio', pode('condominios') ? '<button class="btn" data-act="novoCondo">' + ic('mais', 16) + ' Cadastrar condomínio</button>' : 'Peça ao administrador para cadastrar o condomínio.')}</div></div>`;
    else if (!paginaPermitida(S.rota[0])) html = `<div class="card" style="max-width:620px;margin:6vh auto">${estadoVazio('Acesso restrito', 'Seu perfil não tem permissão para acessar este módulo.', 'escudo', '<a class="btn" href="#/dashboard">Ir para o dashboard</a>')}</div>`;
    else html = pag(S.rota);
  } catch (e) { console.error(e); html = estadoVazio('Não foi possível exibir esta página', esc(e.message), 'alerta'); }
  const cont = $('#conteudo');
  if (typeof html === 'object') { cont.innerHTML = html.html; html.depois && html.depois(cont); } else cont.innerHTML = html;
  aplicarMascaras(cont);
  const sel = $('#sel-condo'); if (sel) sel.onchange = () => { S.condoId = sel.value; try { localStorage.setItem('siscon-condo', S.condoId); } catch (e) { } derivar(); S.tab = {}; render(); toast('Condomínio alterado: ' + D.condo.nome, 'info'); };
  const rotaAtual = S.rota.join('/');
  // animação de entrada só ao trocar de página (não a cada clique ou atualização)
  const animar = !!(mudouRota || rotaAtual !== ultimaRota);
  cont.classList.toggle('animar', animar);
  if (typeof posRender === 'function') posRender(cont, animar);
  if (mudouRota || rotaAtual !== ultimaRota) window.scrollTo(0, 0); else window.scrollTo(0, scroll);
  ultimaRota = rotaAtual;
  if (chaveFoco) { const el = document.querySelector(`[data-f="${chaveFoco}"]`) || document.getElementById(chaveFoco); if (el && el !== document.body) { el.focus(); try { if (pos != null) el.setSelectionRange(pos, pos); } catch (e) { } } }
}

// filtros genéricos: <input data-f="chave">
const renderDeb = debounce(() => render(), 220);
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset || !el.dataset.f) return;
  S.f[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.t) resetPag(el.dataset.t);
  if (el.tagName === 'SELECT' || el.type === 'month' || el.type === 'date' || el.type === 'checkbox') render(); else renderDeb();
});
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) { let mudou = false; if (S.ui.perfilAberto && !e.target.closest('.perfil')) { S.ui.perfilAberto = false; mudou = true; } if (S.ui.notAberto && !e.target.closest('.painel-not')) { S.ui.notAberto = false; mudou = true; } if (S.ui.cfgAberto && !e.target.closest('.painel-cfg')) { S.ui.cfgAberto = false; mudou = true; } if (mudou) render(); return; }
  const fn = ACOES[el.dataset.act]; if (!fn) return;
  if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();
  e.stopPropagation();
  fn(el, e);
});
document.addEventListener('click', e => { const tr = e.target.closest('tr[data-href]'); if (tr && !e.target.closest('button, a, input, select')) ir(tr.dataset.href); });
ACOES.atualizarApp = () => location.reload();
ACOES.menuMobile =() => { S.ui.menuAberto = !S.ui.menuAberto; render(); };
ACOES.menuPerfil = () => { S.ui.perfilAberto = !S.ui.perfilAberto; S.ui.notAberto = false; S.ui.cfgAberto = false; render(); };
ACOES.aba = el => { S.f[el.dataset.g] = el.dataset.v; render(); };
ACOES.ir = el => ir(el.dataset.h);
ACOES.sair = async () => { await api('POST', '/logout').catch(() => { }); S.user = null; S.d = null; telaLogin(); };
ACOES.trocarSenha = () => formModal({
  titulo: 'Alterar minha senha', largura: 'estreito', ok: 'Alterar senha',
  campos: [{ k: 'atual', l: 'Senha atual', t: 'password', req: true, full: true }, { k: 'nova', l: 'Nova senha', t: 'password', req: true, full: true, ajuda: 'Mínimo de 8 caracteres.' }, { k: 'conf', l: 'Confirme a nova senha', t: 'password', req: true, full: true, validar: (x, v) => x !== v.nova ? 'As senhas não conferem.' : '' }],
  salvar: async v => { await api('POST', '/senha', { atual: v.atual, nova: v.nova }); S.user = await api('GET', '/me'); render(); toast('Senha alterada com sucesso.', 'ok'); },
});
const abas = (grupo, itens, padrao) => { const at = S.f[grupo] || padrao; return `<div class="abas">${itens.map(([v, l]) => `<button class="${at === v ? 'ativo' : ''}" data-act="aba" data-g="${grupo}" data-v="${v}">${l}</button>`).join('')}</div>`; };
const segmentado = (grupo, itens, padrao) => { const at = S.f[grupo] || padrao; return `<div class="segmentado">${itens.map(([v, l]) => `<button class="${at === v ? 'ativo' : ''}" data-act="aba" data-g="${grupo}" data-v="${v}">${l}</button>`).join('')}</div>`; };
function cabecalho(sobre, titulo, sub, acoes = '') { return `<div class="cab"><div>${sobre ? `<div class="sobretitulo">${sobre}</div>` : ''}<h1>${titulo}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="acoes">${acoes}</div></div>`; }
const sel = (f, ops, padrao, rot) => `<select data-f="${f}" aria-label="${esc(rot || f)}">${ops.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${(S.f[f] != null ? S.f[f] : padrao) === v ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const fv = (k, padrao = '') => S.f[k] != null ? S.f[k] : padrao;

// a pesquisa global (Ctrl+K) fica em ui-premium.js

// ------------------------------------------------------------------ login e inicialização
function telaLogin(msg) {
  $('#raiz').innerHTML = `<div class="login">
    <div class="login-arte"><div class="logo" style="padding:0"><img class="so-claro" src="/img/siscon-logo.svg" alt="SISCON — Gestão de Condomínios" style="height:56px"><img class="so-escuro" src="/img/siscon-logo-branca.svg" alt="SISCON — Gestão de Condomínios" style="height:56px"></div>
      <div><h1>Gestão condominial completa, do boleto à assembleia.</h1><p>Financeiro, cobranças, inadimplência, ocorrências e reservas em um só lugar — acessível pela rede interna do escritório.</p>
      <div class="pontos"><div>Boletos gerados em lote com controle de duplicidade</div><div>Conciliação bancária e fluxo de caixa com dados reais</div><div>Permissões por perfil aplicadas no servidor</div></div></div>
      <small style="color:#7d90b5">Servidor local · ${esc(location.host)}</small></div>
    <div class="login-form"><form id="flogin" novalidate>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><span><img class="logo-mobile so-claro" src="/img/siscon-logo.svg" alt="SISCON"><img class="logo-mobile so-escuro" src="/img/siscon-logo-branca.svg" alt="SISCON"></span>${botaoTema()}</div>
      <div><h2>Entrar no SISCON</h2><p class="muted" style="margin:6px 0 0">Use o e-mail e a senha fornecidos pelo administrador.</p></div>
      ${msg ? `<div class="aviso laranja">${ic('info', 16)}<span>${esc(msg)}</span></div>` : ''}
      <div class="campo"><label for="l-email">E-mail</label><input id="l-email" type="email" autocomplete="username" required></div>
      <div class="campo"><div style="display:flex;justify-content:space-between;align-items:baseline"><label for="l-senha">Senha</label><a href="#" class="peq" data-act="esqueciSenha">Esqueceu a senha?</a></div>${inputSenha('l-senha', '', 'current-password')}</div>
      <div id="l-erro"></div>
      <button class="btn" id="l-ok" style="padding:11px">Entrar</button>
      <p class="muted peq" style="margin:0">Credenciais iniciais estão no arquivo LEIA-ME.md. Altere as senhas após o primeiro acesso.</p>
    </form></div></div>`;
  const f = $('#flogin');
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('#l-ok'); b.disabled = true; b.innerHTML = '<span class="giro"></span> Entrando…';
    try { S.user = await api('POST', '/login', { email: $('#l-email').value, senha: $('#l-senha').value }); await recarregar(); lerRota(); render(true); }
    catch (er) { $('#l-erro').innerHTML = `<div class="aviso vermelho">${ic('alerta', 16)}<span>${esc(er.message)}</span></div>`; b.disabled = false; b.textContent = 'Entrar'; }
  };
  $('#l-email').focus();
  // demonstração online: mostra a conta de teste com um botão para entrar
  fetch('/versao').then(r => r.json()).then(v => {
    if (!v.demo || !$('#flogin') || $('#l-demo')) return;
    $('#l-erro').insertAdjacentHTML('beforebegin', `<div class="aviso azul" style="background:var(--azul-claro);color:var(--t-azul)">${ic('info', 16)}<span>Demonstração com dados fictícios: <b>admin@siscon.local</b> / <b>demo1234</b>. <a href="#" id="l-demo" style="font-weight:700">Entrar com a conta de demonstração</a></span></div>`);
    $('#l-demo').onclick = ev => { ev.preventDefault(); $('#l-email').value = 'admin@siscon.local'; $('#l-senha').value = 'demo1234'; f.requestSubmit(); };
  }).catch(() => {});
}
/* "Esqueceu a senha?": registra o pedido para o administrador (sem e-mail configurado, nada é enviado) */
ACOES.esqueciSenha = () => {
  const email = ($('#l-email') || {}).value || '';
  const f = $('#flogin');
  f.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><button type="button" class="voltar" data-act="voltarLogin" style="margin:0">${ic('esq', 16)} Voltar ao login</button>${botaoTema()}</div>
    <div><h2>Esqueceu a senha?</h2><p class="muted" style="margin:6px 0 0">Informe seu e-mail. O administrador do SISCON será avisado para redefinir sua senha.</p></div>
    <div class="campo"><label for="r-email">E-mail</label><input id="r-email" type="email" autocomplete="username" value="${esc(email)}" required></div>
    <div id="r-msg"></div>
    <button class="btn" id="r-ok" style="padding:11px">Solicitar nova senha</button>
    <p class="muted peq" style="margin:0">${S.d && S.d.integracoes && S.d.integracoes.email && S.d.integracoes.email.configurado ? '' : 'O envio automático por e-mail ainda não está configurado: a nova senha é entregue pelo administrador. '}Se você é o administrador, use o programa <b>criar-usuario.bat</b> no computador servidor.</p>`;
  $('#r-email').focus();
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('#r-ok'); const em = $('#r-email').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { $('#r-msg').innerHTML = `<div class="aviso vermelho">${ic('alerta', 16)}<span>Informe um e-mail válido.</span></div>`; return; }
    b.disabled = true; b.innerHTML = '<span class="giro"></span> Enviando pedido…';
    try {
      await api('POST', '/senha/esqueci', { email: em });
      $('#r-msg').innerHTML = `<div class="aviso verde">${ic('check', 16)}<span>Pedido registrado. Se este e-mail estiver cadastrado, o administrador já foi avisado no SISCON e vai redefinir sua senha. Procure-o para receber a nova senha.</span></div>`;
      b.textContent = 'Pedido enviado';
    } catch (er) { $('#r-msg').innerHTML = `<div class="aviso vermelho">${ic('alerta', 16)}<span>${esc(er.message)}</span></div>`; b.disabled = false; b.textContent = 'Solicitar nova senha'; }
  };
};
ACOES.voltarLogin = () => telaLogin();
/* campo de senha com o botão de mostrar/ocultar */
function inputSenha(id, nome, autocomplete, valor) {
  return `<div class="senha-wrap"><input id="${id}" ${nome ? `name="${nome}"` : ''} type="password" autocomplete="${autocomplete || 'off'}" value="${esc(valor || '')}" required><button type="button" class="senha-olho" data-act="verSenha" aria-label="Mostrar senha" title="Mostrar senha">${ic('olho', 17)}</button></div>`;
}
ACOES.verSenha = el => {
  const inp = el.parentNode.querySelector('input'); const mostrar = inp.type === 'password';
  inp.type = mostrar ? 'text' : 'password';
  el.innerHTML = ic(mostrar ? 'olho_off' : 'olho', 17); el.title = el.ariaLabel = mostrar ? 'Ocultar senha' : 'Mostrar senha';
  inp.focus();
};
async function iniciar() {
  try { S.condoId = localStorage.getItem('siscon-condo'); } catch (e) { }
  lerRota();
  try { S.user = await api('GET', '/me'); await recarregar(); render(true); }
  catch (e) { if (!S.user) telaLogin(); else $('#raiz').innerHTML = estadoVazio('Não foi possível carregar', esc(e.message), 'alerta'); }
  // detecta nova versão da interface instalada no servidor
  const versao = () => fetch('/versao', { cache: 'no-store' }).then(r => r.json()).then(j => j.versao).catch(() => null);
  S.versao = await versao();
  setInterval(async () => {
    if (S.ui.novaVersao || !S.versao) return;
    const v = await versao();
    if (v && v !== S.versao) { S.ui.novaVersao = true; if (S.user && S.d) render(); }
  }, 30000);
  // atualização periódica para refletir alterações de outros funcionários
  setInterval(async () => { if (!S.user || document.hidden || $('#modal')) return; try { await recarregar(); render(); } catch (e) { } }, 60000);
}
