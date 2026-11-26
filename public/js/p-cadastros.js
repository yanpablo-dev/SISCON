/* SISCON — Condomínios, unidades e moradores */
'use strict';

// ================================================================ CONDOMÍNIOS
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
/* todos os dados do condomínio são obrigatórios; o CEP preenche o endereço automaticamente (Correios) */
const camposCondo = edicao => [
  { k: 'nome', l: 'Nome do condomínio', req: true, full: true },
  { k: 'cnpj', l: 'CNPJ', t: 'cnpj', req: true }, { k: 'cep', l: 'CEP', t: 'cep', req: true, ajuda: 'O endereço é preenchido automaticamente pelos Correios.' },
  { k: 'endereco', l: 'Endereço completo', req: true, full: true, ph: 'Rua, número, complemento e bairro' },
  { k: 'cidade', l: 'Cidade', req: true }, { k: 'uf', l: 'Estado', t: 'select', ops: UFS, req: true },
  { k: 'unidadesQtd', l: 'Quantidade de unidades', t: 'number', min: 1, req: true }, { k: 'sindico', l: 'Nome do síndico', req: true },
  { k: 'administradora', l: 'Administradora', req: true }, { k: 'telefone', l: 'Telefone', t: 'tel', req: true },
  { k: 'email', l: 'E-mail', t: 'email', req: true }, { k: 'inicio', l: 'Início da administração', t: 'date', req: true },
  { k: 'taxaPadrao', l: 'Taxa condominial padrão (R$)', t: 'moeda', req: true, ajuda: 'Valor inicial da taxa ordinária. Ajuste a composição completa em Financeiro.' },
  { k: 'diaVencimento', l: 'Dia de vencimento', t: 'number', min: 1, max: 28, req: true },
  { k: 'certArquivo', l: edicao ? 'Substituir certificado digital A1 (.pfx)' : 'Certificado digital A1 (.pfx)', t: 'pfx', semOpcional: true, ajuda: edicao ? 'Deixe em branco para manter o certificado atual.' : 'Arquivo .pfx ou .p12 do e-CNPJ do condomínio. Também pode ser enviado depois.' },
  { k: 'certSenha', l: 'Senha do certificado', t: 'password', semOpcional: true },
];
/* confere o certificado escolhido no formulário e mostra titular, CNPJ e validade */
function ligarCertificado(m) {
  const arq = $('#fc-certArquivo', m), senha = $('#fc-certSenha', m), cnpj = $('#fc-cnpj', m);
  const info = document.createElement('div'); info.className = 'total-linha'; info.id = 'cert-info'; $('#fm', m).appendChild(info);
  const conferir = async () => {
    const f = arq.files[0]; if (!f || !senha.value) { info.innerHTML = ''; m._cert = null; return; }
    info.innerHTML = `<div class="aviso">${ic('relogio', 16)}<span>Conferindo o certificado…</span></div>`;
    try {
      const c = await api('POST', '/certificados/validar', { conteudo: await lerArquivo(f), senha: senha.value });
      const h = hoje(); const dias = Calc.dias(h, c.validoAte);
      const problema = c.validoAte < h ? `Certificado vencido em ${dt(c.validoAte)}.` : c.cnpj && cnpj.value && c.cnpj !== somenteDigitos(cnpj.value) ? `O certificado é do CNPJ ${MASCARAS.cnpj(c.cnpj)}, diferente do CNPJ informado.` : '';
      m._cert = problema ? null : { arquivo: f, senha: senha.value };
      info.innerHTML = `<div class="aviso ${problema ? 'vermelho' : dias <= 30 ? 'laranja' : 'verde'}">${ic(problema ? 'alerta' : 'escudo', 16)}<span><b>${esc(c.titular)}</b>${c.cnpj ? ' · CNPJ ' + esc(MASCARAS.cnpj(c.cnpj)) : ''}<br>Válido de ${dt(c.validoDe)} até ${dt(c.validoAte)}${problema ? ' · ' + esc(problema) : dias <= 30 ? ` · vence em ${dias} dia(s)` : ''}</span></div>`;
    } catch (e) { m._cert = null; info.innerHTML = `<div class="aviso vermelho">${ic('alerta', 16)}<span>${esc(e.message)}</span></div>`; }
  };
  arq.addEventListener('change', conferir); senha.addEventListener('change', conferir); cnpj.addEventListener('change', conferir);
}
async function enviarCertificado(condoId, cert) {
  return api('POST', `/condominios/${condoId}/certificado`, { nome: cert.arquivo.name, conteudo: await lerArquivo(cert.arquivo), senha: cert.senha });
}
function exigirCertificadoValido(m, v) {
  if (!v.certArquivo && !v.certSenha) return null;
  if (!v.certArquivo || !v.certSenha) throw new Error('Para o certificado, informe o arquivo .pfx e a senha.');
  if (!m._cert) throw new Error('O certificado não foi aceito. Confira o arquivo e a senha.');
  return m._cert;
}
const semCert = v => { const x = Object.assign({}, v); delete x.certArquivo; delete x.certSenha; return x; };
ACOES.novoCondo = () => {
  const m = formModal({
    titulo: 'Cadastrar condomínio', campos: camposCondo(false), valores: { diaVencimento: 10, uf: 'SP' }, largura: 'largo',
    salvar: async (v, rid) => {
      const cert = exigirCertificadoValido(m, v);
      const c = await api('POST', '/condominios', semCert(v), rid); S.condoId = c.id; try { localStorage.setItem('siscon-condo', c.id); } catch (e) { }
      let msg = 'Condomínio cadastrado e selecionado.';
      if (cert) { try { await enviarCertificado(c.id, cert); msg = 'Condomínio cadastrado com certificado digital.'; } catch (e) { toast('Condomínio cadastrado, mas o certificado não foi salvo: ' + e.message, 'erro'); } }
      await recarregar(); render(); toast(msg, 'ok');
    },
  });
  ligarCertificado(m);
};
ACOES.editarCondo = el => {
  const c = S.d.condominios.find(x => x.id === el.dataset.id);
  const m = formModal({
    titulo: 'Editar condomínio', campos: camposCondo(true), valores: c, largura: 'largo',
    salvar: async (v, rid) => {
      const cert = exigirCertificadoValido(m, v);
      await api('PUT', '/condominios/' + c.id, semCert(v), rid);
      if (cert) await enviarCertificado(c.id, cert);
      await recarregar(); render(); toast(cert ? 'Cadastro e certificado atualizados.' : 'Cadastro atualizado.', 'ok');
    },
  });
  ligarCertificado(m);
};
ACOES.removerCertificado = async el => {
  const c = S.d.condominios.find(x => x.id === el.dataset.id);
  if (!await confirmar({ titulo: 'Remover certificado digital', texto: `O certificado de ${esc(c.certificado.titular)} será apagado do servidor. As integrações que dependem dele deixarão de funcionar até um novo envio.`, ok: 'Remover', perigo: true })) return;
  executar(() => api('DELETE', `/condominios/${c.id}/certificado`), 'Certificado removido.');
};
/* resumo do certificado para os cartões de detalhe */
function htmlCertificado(c, comAcoes) {
  const ce = c.certificado; const h = hoje();
  if (!ce) return `<div class="aviso laranja">${ic('escudo', 16)}<span>Nenhum certificado digital cadastrado.${comAcoes && pode('condominios') ? ` <a href="#" data-act="editarCondo" data-id="${c.id}">Enviar certificado</a>` : ''}</span></div>`;
  const dias = Calc.dias(h, ce.validoAte); const cor = dias < 0 ? 'vermelho' : dias <= 30 ? 'laranja' : 'verde';
  return `<div class="aviso ${cor}">${ic('escudo', 16)}<div style="flex:1"><b>Certificado A1 · ${esc(ce.titular)}</b><br>${ce.cnpj ? 'CNPJ ' + esc(MASCARAS.cnpj(ce.cnpj)) + ' · ' : ''}${dias < 0 ? `vencido em ${dt(ce.validoAte)}` : `válido até ${dt(ce.validoAte)} (${dias} dia${dias === 1 ? '' : 's'})`}<br><small>Emissor: ${esc(ce.emissor || '—')} · enviado por ${esc(ce.enviadoPor || '')} em ${dt(String(ce.enviadoEm || '').slice(0, 10))}</small></div>
    ${comAcoes && pode('condominios') ? `<div class="acoes"><button class="btn leve peq" data-act="editarCondo" data-id="${c.id}">Substituir</button><button class="btn fantasma peq" data-act="removerCertificado" data-id="${c.id}">Remover</button></div>` : ''}</div>`;
}
ACOES.statusCondo = async el => {
  const c = S.d.condominios.find(x => x.id === el.dataset.id);
  if (!await confirmar({ titulo: c.ativo ? 'Desativar condomínio' : 'Reativar condomínio', texto: c.ativo ? `“${esc(c.nome)}” deixará de aparecer no seletor. Os dados e o histórico são preservados.` : `“${esc(c.nome)}” voltará a ficar disponível.`, ok: c.ativo ? 'Desativar' : 'Reativar', perigo: c.ativo })) return;
  executar(() => api('PUT', '/condominios/' + c.id, { ativo: !c.ativo }), c.ativo ? 'Condomínio desativado.' : 'Condomínio reativado.');
};
ACOES.selecionarCondo = el => { S.condoId = el.dataset.id; try { localStorage.setItem('siscon-condo', S.condoId); } catch (e) { } derivar(); S.tab = {}; ir('dashboard'); toast('Condomínio selecionado: ' + D.condo.nome, 'info'); };
ACOES.verCondo = el => {
  const c = S.d.condominios.find(x => x.id === el.dataset.id);
  const nU = S.d.unidades.filter(u => u.condoId === c.id).length, nM = S.d.moradores.filter(m => m.condoId === c.id && m.status === 'Ativo').length;
  abrirModal({
    titulo: c.nome, sub: c.ativo ? badge('Ativo') : badge('Inativo'), largura: 'largo',
    corpo: `<dl class="dl"><dt>CNPJ</dt><dd>${esc(c.cnpj)}</dd><dt>Endereço</dt><dd>${esc(c.endereco || '—')}, ${esc(c.cidade || '')}/${esc(c.uf || '')} · CEP ${esc(c.cep || '—')}</dd>
      <dt>Unidades</dt><dd>${nU} cadastradas de ${c.unidadesQtd || '—'} previstas</dd><dt>Moradores ativos</dt><dd>${nM}</dd><dt>Síndico</dt><dd>${esc(c.sindico || '—')}</dd><dt>Administradora</dt><dd>${esc(c.administradora || '—')}</dd>
      <dt>Contato</dt><dd>${esc(c.telefone || '—')} · ${esc(c.email || '—')}</dd><dt>Início da administração</dt><dd>${dt(c.inicio)}</dd>
      <dt>Taxa padrão</dt><dd>${brl(c.taxaPadrao)} · vencimento todo dia ${c.diaVencimento}</dd><dt>Multa e juros</dt><dd>${pct(c.config.multa, 0)} de multa · ${pct(c.config.jurosMes, 0)} ao mês de juros</dd></dl><div class="mt">${htmlCertificado(c, false)}</div>`,
    rodape: `<button class="btn leve" data-act="fecharModal">Fechar</button>${c.ativo ? `<button class="btn" data-act="selecionarCondo" data-id="${c.id}">Selecionar este condomínio</button>` : ''}`,
  });
};

PAGINAS.condominios = () => {
  const q = fv('cd-q').toLowerCase(), st = fv('cd-st', 'ativos');
  const lista = S.d.condominios.filter(c => (st === 'todos' || (st === 'ativos') === !!c.ativo) && (!q || (c.nome + c.cnpj + c.cidade + c.sindico).toLowerCase().includes(q)));
  return `${cabecalho('Cadastros', 'Condomínios', 'Administre os condomínios da carteira e alterne entre eles.', pode('condominios') ? `<button class="btn" data-act="novoCondo">${ic('mais', 16)} Cadastrar condomínio</button>` : '')}
  <div class="card">
    <div class="filtros"><input type="search" data-f="cd-q" data-t="cond" placeholder="Buscar por nome, CNPJ, cidade ou síndico" value="${esc(fv('cd-q'))}">${sel('cd-st', [['ativos', 'Ativos'], ['inativos', 'Inativos'], ['todos', 'Todos']], 'ativos', 'Status')}</div>
    ${tabela('cond', [
      { l: 'Condomínio', v: c => `<b class="forte">${esc(c.nome)}</b>${c.id === S.condoId ? ' <span class="badge azul semponto">Selecionado</span>' : ''}<div class="muted peq">${esc(c.cnpj)}</div>`, s: c => c.nome },
      { l: 'Cidade', v: c => esc((c.cidade || '—') + (c.uf ? '/' + c.uf : '')), s: c => c.cidade || '' },
      { l: 'Unidades', c: 'dir', v: c => S.d.unidades.filter(u => u.condoId === c.id).length, s: c => S.d.unidades.filter(u => u.condoId === c.id).length },
      { l: 'Síndico', v: c => esc(c.sindico || '—') },
      { l: 'Taxa padrão', c: 'dir', v: c => brl(c.taxaPadrao), s: c => c.taxaPadrao },
      { l: 'Status', v: c => badge(c.ativo ? 'Ativo' : 'Inativo') },
      { l: '', c: 'dir', v: c => `<div class="linha-acoes"><button class="btn fantasma peq" data-act="verCondo" data-id="${c.id}" title="Detalhes">${ic('olho', 16)}</button>${pode('condominios') ? `<button class="btn fantasma peq" data-act="editarCondo" data-id="${c.id}" title="Editar">${ic('editar', 16)}</button><button class="btn fantasma peq" data-act="statusCondo" data-id="${c.id}">${c.ativo ? 'Desativar' : 'Reativar'}</button>` : ''}${c.ativo && c.id !== S.condoId ? `<button class="btn sec peq" data-act="selecionarCondo" data-id="${c.id}">Selecionar</button>` : ''}</div>` },
    ], lista, { ordem: 0, vazio: 'Nenhum condomínio encontrado', vazioIc: 'predio' })}
  </div>`;
};

// ================================================================ UNIDADES
const camposUnidade = () => [
  { k: 'numero', l: 'Número / identificação', req: true }, { k: 'bloco', l: 'Bloco ou torre' },
  { k: 'tipo', l: 'Tipo de unidade', t: 'select', ops: ['Apartamento', 'Casa', 'Sala comercial', 'Loja', 'Garagem', 'Outro'], req: true, vazio: false },
  { k: 'status', l: 'Status', t: 'select', ops: ['Ocupada', 'Alugada', 'Vazia', 'Em obras'], req: true, vazio: false },
  { k: 'fracaoPct', l: 'Fração ideal (%)', t: 'pct', min: 0, max: 100, ajuda: 'Usada no rateio por fração ideal. Ex.: 0,8333' }, { k: 'area', l: 'Área (m²)', t: 'number', min: 0, step: '0.01' },
  { k: 'taxa', l: 'Taxa ordinária personalizada (R$)', t: 'moeda', zero: true, ajuda: 'Deixe 0,00 para usar a composição padrão do condomínio.' },
  { k: 'proprietario', l: 'Proprietário (condômino)' }, { k: 'proprietarioCpf', l: 'CPF do proprietário', t: 'cpf' },
  { k: 'alugada', l: 'Imóvel alugado (quem mora não é o proprietário)', t: 'check', full: true },
  { k: 'inquilinoNome', l: 'Nome do morador (inquilino)', semOpcional: true }, { k: 'inquilinoCpf', l: 'CPF do morador (inquilino)', t: 'cpf', semOpcional: true },
];
/* mostra os campos do inquilino só quando “Imóvel alugado” está marcado e acompanha o status */
function ligarAluguel(m) {
  const chk = $('#fc-alugada', m), st = $('#fc-status', m);
  const campos = ['inquilinoNome', 'inquilinoCpf'].map(k => m.querySelector(`[data-campo="${k}"]`));
  const aplicar = primeira => {
    campos.forEach(c => { c.style.display = chk.checked ? '' : 'none'; });
    if (!primeira) { if (chk.checked) st.value = 'Alugada'; else if (st.value === 'Alugada') st.value = 'Ocupada'; }
    if (chk.checked && !primeira) $('#fc-inquilinoNome', m).focus();
  };
  chk.addEventListener('change', () => aplicar(false));
  st.addEventListener('change', () => { if ((st.value === 'Alugada') !== chk.checked) { chk.checked = st.value === 'Alugada'; aplicar(true); } });
  aplicar(true);
}
const prepUnidade = v => {
  v.fracao = v.fracaoPct ? v.fracaoPct / 100 : 0; delete v.fracaoPct; v.condoId = S.condoId;
  if (v.alugada) { if (!v.inquilinoNome || !v.inquilinoCpf) throw new Error('Informe o nome e o CPF do morador (inquilino).'); v.responsavel = v.inquilinoNome; }
  else { v.inquilinoNome = ''; v.inquilinoCpf = ''; if (v.proprietario) v.responsavel = v.proprietario; }
  return v;
};
ACOES.novaUnidade = () => { const m = formModal({ titulo: 'Cadastrar unidade', campos: camposUnidade(), valores: { tipo: 'Apartamento', status: 'Ocupada' }, salvar: async (v, rid) => { const u = await api('POST', '/unidades', prepUnidade(v), rid); await recarregar(); ir('unidade/' + u.id); toast(v.alugada ? 'Unidade cadastrada; o inquilino foi incluído como morador responsável.' : 'Unidade cadastrada.', 'ok'); } }); ligarAluguel(m); };
ACOES.editarUnidade = el => { const u = D.uMap[el.dataset.id]; const m = formModal({ titulo: 'Editar unidade ' + nomeU(u), campos: camposUnidade(), valores: Object.assign({}, u, { fracaoPct: u.fracao ? +(u.fracao * 100).toFixed(4) : '', alugada: !!u.alugada }), salvar: async (v, rid) => { await api('PUT', '/unidades/' + u.id, prepUnidade(v), rid); await recarregar(); render(); toast(v.alugada ? 'Unidade atualizada; inquilino registrado como morador responsável.' : 'Unidade atualizada.', 'ok'); } }); ligarAluguel(m); };
ACOES.excluirUnidade = async el => { const u = D.uMap[el.dataset.id]; if (!await confirmar({ titulo: 'Excluir unidade', texto: `Excluir a unidade ${esc(nomeU(u))}? Unidades com moradores ou cobranças não podem ser excluídas.`, ok: 'Excluir', perigo: true })) return; await executar(() => api('DELETE', '/unidades/' + u.id), 'Unidade excluída.'); ir('unidades'); };

// ================================================================ MORADORES
const camposMorador = () => [
  { k: 'nome', l: 'Nome completo', req: true, full: true }, { k: 'cpf', l: 'CPF', t: 'cpf' }, { k: 'telefone', l: 'Telefone', t: 'tel' },
  { k: 'email', l: 'E-mail', t: 'email' }, { k: 'unidadeId', l: 'Unidade vinculada', t: 'select', req: true, ops: D.unidades.map(u => [u.id, nomeU(u)]) },
  { k: 'vinculo', l: 'Tipo de vínculo', t: 'select', ops: ['Proprietário', 'Inquilino', 'Dependente'], req: true, vazio: false }, { k: 'entrada', l: 'Data de entrada', t: 'date' },
  { k: 'status', l: 'Status do cadastro', t: 'select', ops: ['Ativo', 'Inativo'], req: true, vazio: false },
  { k: 'responsavel', l: 'Responsável financeiro pela unidade', t: 'check' }, { k: 'app', l: 'Possui acesso ao app do morador', t: 'check' },
];
ACOES.novoMorador = el => formModal({ titulo: 'Cadastrar morador', campos: camposMorador(), valores: { unidadeId: el.dataset.u || '', vinculo: 'Proprietário', status: 'Ativo', entrada: hoje() }, salvar: async (v, rid) => { v.condoId = S.condoId; await api('POST', '/moradores', v, rid); await sincResponsavel(v); await recarregar(); render(); toast('Morador cadastrado e vinculado à unidade.', 'ok'); } });
ACOES.editarMorador = el => { const m = D.mMap[el.dataset.id]; formModal({ titulo: 'Editar morador', campos: camposMorador(), valores: m, salvar: async (v, rid) => { await api('PUT', '/moradores/' + m.id, v, rid); await sincResponsavel(v); await recarregar(); render(); toast('Cadastro atualizado.', 'ok'); } }); };
ACOES.excluirMorador = async el => { const m = D.mMap[el.dataset.id]; if (!await confirmar({ titulo: 'Excluir morador', texto: `Excluir o cadastro de ${esc(m.nome)}? Para manter o histórico, prefira marcar o cadastro como Inativo.`, ok: 'Excluir', perigo: true })) return; executar(() => api('DELETE', '/moradores/' + m.id), 'Morador excluído.'); };
async function sincResponsavel(v) { if (!v.responsavel) return; const u = D.uMap[v.unidadeId]; if (u && u.responsavel !== v.nome) await api('PUT', '/unidades/' + u.id, { responsavel: v.nome }); }

ACOES.exportarUnidades = () => baixarCSV('unidades-' + mesAtual(), ['Unidade', 'Bloco', 'Tipo', 'Fração ideal (%)', 'Área m²', 'Proprietário', 'Responsável', 'Moradores', 'Status', 'Débito vencido (R$)'],
  D.unidades.map(u => { const deb = soma(D.cobrancas.filter(c => c.unidadeId === u.id && D.sit[c.id].status === 'vencida'), c => D.sit[c.id].saldo); return [u.numero, u.bloco, u.tipo, ((u.fracao || 0) * 100).toFixed(4).replace('.', ','), u.area, u.proprietario, u.responsavel, (D.morPorU[u.id] || []).length, u.status, csvValor(deb)]; }));
ACOES.exportarMoradores = () => baixarCSV('moradores-' + mesAtual(), ['Nome', 'CPF', 'Telefone', 'E-mail', 'Bloco', 'Unidade', 'Vínculo', 'Entrada', 'Status'],
  D.moradores.map(m => { const u = D.uMap[m.unidadeId] || {}; return [m.nome, m.cpf, m.telefone, m.email, u.bloco, u.numero, m.vinculo, dt(m.entrada), m.status]; }));
ACOES.importarMoradores = () => {
  const m = abrirModal({
    titulo: 'Importar moradores (CSV)', sub: 'Cabeçalho esperado: nome;cpf;telefone;email;bloco;unidade;vinculo',
    corpo: `<div class="aviso">${ic('info', 16)}<span>Use ponto e vírgula como separador (padrão do Excel em português). As unidades precisam estar cadastradas. CPFs já existentes são ignorados.</span></div><div class="campo mt"><label>Arquivo CSV</label><input type="file" id="imp-arq" accept=".csv,text/csv"></div><div id="imp-prev" class="mt"></div>`,
    rodape: `<button class="btn leve" data-act="fecharModal">Cancelar</button><button class="btn" id="imp-ok" disabled>Importar</button>`, largura: 'largo',
  });
  let validos = [];
  $('#imp-arq', m).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const txt = (await f.text()).replace(/^﻿/, '');
    const linhas = txt.split(/\r?\n/).filter(l => l.trim()); const sep = linhas[0].includes(';') ? ';' : ',';
    const cab = linhas[0].toLowerCase().split(sep).map(s => s.trim());
    const col = n => cab.indexOf(n);
    const cpfs = new Set(D.moradores.map(x => x.cpf));
    validos = []; const erros = [];
    linhas.slice(1).forEach((l, i) => {
      const p = l.split(sep).map(s => s.trim().replace(/^"|"$/g, ''));
      const u = D.unidades.find(x => x.numero === p[col('unidade')] && (x.bloco || '') === (p[col('bloco')] || ''));
      const cpf = MASCARAS.cpf(p[col('cpf')] || '');
      if (!p[col('nome')]) erros.push(`Linha ${i + 2}: sem nome`); else if (!u) erros.push(`Linha ${i + 2}: unidade ${p[col('bloco')] || ''}-${p[col('unidade')]} não encontrada`); else if (cpf && cpfs.has(cpf)) erros.push(`Linha ${i + 2}: CPF já cadastrado`);
      else { cpfs.add(cpf); validos.push({ condoId: S.condoId, nome: p[col('nome')], cpf, telefone: MASCARAS.tel(p[col('telefone')] || ''), email: p[col('email')] || '', unidadeId: u.id, vinculo: ['Proprietário', 'Inquilino', 'Dependente'].find(v => v.toLowerCase() === (p[col('vinculo')] || '').toLowerCase()) || 'Proprietário', entrada: hoje(), status: 'Ativo' }); }
    });
    $('#imp-prev', m).innerHTML = `<div class="aviso ${erros.length ? 'laranja' : 'verde'}">${ic('info', 16)}<span>${validos.length} registro(s) prontos para importar${erros.length ? ` · ${erros.length} com problema:<br>${erros.slice(0, 8).map(esc).join('<br>')}` : ''}</span></div>`;
    $('#imp-ok', m).disabled = !validos.length;
  };
  $('#imp-ok', m).onclick = async () => {
    const b = $('#imp-ok', m); b.disabled = true; let ok = 0;
    for (const v of validos) { try { await api('POST', '/moradores', v); ok++; b.textContent = `Importando ${ok}/${validos.length}…`; } catch (e) { toast(v.nome + ': ' + e.message, 'erro'); } }
    fecharModal(); await recarregar(); render(); toast(ok + ' morador(es) importado(s).', 'ok');
  };
};

function situacaoFinU(uid) {
  const venc = D.cobrancas.filter(c => c.unidadeId === uid && D.sit[c.id].status === 'vencida');
  return venc.length ? `<span class="badge vermelho">${venc.length} vencida${venc.length > 1 ? 's' : ''}</span>` : '<span class="badge verde">Em dia</span>';
}

PAGINAS.unidades = () => {
  const aba = fv('un-aba', 'unidades');
  const fin = podeLer('cobrancas');
  const blocos = [...new Set(D.unidades.map(u => u.bloco || ''))].sort();
  let corpo;
  if (aba === 'unidades') {
    const q = fv('un-q').toLowerCase(), b = fv('un-b'), st = fv('un-st'), sf = fv('un-sf');
    const totalU = D.unidades.length;
    let lista = D.unidades.filter(u => (!b || u.bloco === b) && (!st || u.status === st) && (!q || (nomeU(u) + ' ' + u.bloco + ' ' + u.numero + ' ' + (u.responsavel || '') + ' ' + (u.proprietario || '')).toLowerCase().includes(q)));
    if (sf) lista = lista.filter(u => D.cobrancas.some(c => c.unidadeId === u.id && D.sit[c.id].status === 'vencida') === (sf === 'inad'));
    corpo = `<div class="filtros"><input type="search" data-f="un-q" data-t="unid" placeholder="Buscar unidade, bloco ou responsável" value="${esc(fv('un-q'))}">
      ${sel('un-b', [['', 'Todos os blocos'], ...blocos.map(x => [x, 'Bloco ' + x])], '', 'Bloco')}${sel('un-st', [['', 'Todos os status'], 'Ocupada', 'Alugada', 'Vazia', 'Em obras'], '', 'Status')}
      ${fin ? sel('un-sf', [['', 'Situação financeira'], ['emdia', 'Em dia'], ['inad', 'Inadimplentes']], '', 'Situação') : ''}</div>
    ${tabela('unid', [
      { l: 'Unidade', v: u => `<b class="forte">${esc(nomeU(u))}</b><div class="muted peq">${esc(u.tipo)}${u.area ? ' · ' + u.area + ' m²' : ''}</div>`, s: u => (u.bloco || '') + String(u.numero).padStart(6, '0') },
      { l: 'Responsável', v: u => esc(u.responsavel || '—'), s: u => u.responsavel || '' },
      { l: 'Moradores', c: 'dir', v: u => (D.morPorU[u.id] || []).filter(m => m.status === 'Ativo').length, s: u => (D.morPorU[u.id] || []).length },
      { l: 'Fração', c: 'dir', v: u => u.fracao ? pct(u.fracao * 100, 4) : '—' },
      { l: 'Taxa mensal', c: 'dir', v: u => brl(Calc.composicaoUnidade(D.condo.composicao, u, totalU).total), s: u => Calc.composicaoUnidade(D.condo.composicao, u, totalU).total },
      ...(fin ? [{ l: 'Situação', v: u => situacaoFinU(u.id) }] : []),
      { l: 'Status', v: u => badge(u.status), s: u => u.status },
    ], lista, { ordem: 0, linha: u => `class="clicavel" data-href="unidade/${u.id}"`, vazio: 'Nenhuma unidade encontrada', vazioIc: 'casa' })}`;
  } else {
    const q = fv('mo-q').toLowerCase(), qd = somenteDigitos(q), vi = fv('mo-v'), st = fv('mo-st', 'Ativo');
    const lista = D.moradores.filter(m => { const u = D.uMap[m.unidadeId]; return (!vi || m.vinculo === vi) && (!st || m.status === st) && (!q || (m.nome + ' ' + nomeU(u) + ' ' + (u ? 'bloco ' + u.bloco + ' ' + u.numero : '')).toLowerCase().includes(q) || (qd.length >= 3 && somenteDigitos(m.cpf).includes(qd))); });
    corpo = `<div class="filtros"><input type="search" data-f="mo-q" data-t="mor" placeholder="Buscar por nome, CPF, bloco ou apartamento" value="${esc(fv('mo-q'))}">
      ${sel('mo-v', [['', 'Todos os vínculos'], 'Proprietário', 'Inquilino', 'Dependente'], '', 'Vínculo')}${sel('mo-st', [['', 'Todos'], 'Ativo', 'Inativo'], 'Ativo', 'Status')}</div>
    ${tabela('mor', [
      { l: 'Nome', v: m => `<b class="forte">${esc(m.nome)}</b>${m.responsavel ? ' <span class="badge azul semponto">Responsável</span>' : ''}<div class="muted peq">${esc(m.email || '')}</div>`, s: m => m.nome },
      { l: 'CPF', v: m => esc(m.cpf || '—') },
      { l: 'Unidade', v: m => `<a href="#/unidade/${m.unidadeId}">${esc(nomeU(D.uMap[m.unidadeId]))}</a>`, s: m => nomeU(D.uMap[m.unidadeId]) },
      { l: 'Vínculo', v: m => esc(m.vinculo), s: m => m.vinculo }, { l: 'Telefone', v: m => esc(m.telefone || '—') },
      { l: 'App', c: 'cen', v: m => m.app ? `<span class="verde-t">${ic('check', 16)}</span>` : '<span class="muted">—</span>' },
      { l: 'Status', v: m => badge(m.status) },
      { l: '', c: 'dir', v: m => pode('moradores') ? `<div class="linha-acoes"><button class="btn fantasma peq" data-act="editarMorador" data-id="${m.id}" title="Editar">${ic('editar', 16)}</button><button class="btn fantasma peq" data-act="excluirMorador" data-id="${m.id}" title="Excluir">${ic('lixo', 16)}</button></div>` : '' },
    ], lista, { ordem: 0, vazio: 'Nenhum morador encontrado', vazioIc: 'pessoas' })}`;
  }
  const botoes = aba === 'unidades'
    ? `<button class="btn leve" data-act="exportarUnidades">${ic('baixar', 16)} Exportar</button>${pode('unidades') ? `<button class="btn" data-act="novaUnidade">${ic('mais', 16)} Nova unidade</button>` : ''}`
    : `<button class="btn leve" data-act="exportarMoradores">${ic('baixar', 16)} Exportar</button>${pode('moradores') ? `<button class="btn leve" data-act="importarMoradores">${ic('subir', 16)} Importar CSV</button><button class="btn" data-act="novoMorador">${ic('mais', 16)} Novo morador</button>` : ''}`;
  return `${cabecalho('Cadastros', 'Unidades e moradores', `${D.unidades.length} unidades · ${D.moradores.filter(m => m.status === 'Ativo').length} moradores ativos`, botoes)}
  ${abas('un-aba', [['unidades', 'Unidades'], ['moradores', 'Moradores']], 'unidades')}
  <div class="card">${corpo}</div>`;
};

// ---------------------------------------------------------------- detalhe da unidade
PAGINAS.unidade = rota => {
  const u = D.uMap[rota[1]];
  if (!u) return estadoVazio('Unidade não encontrada', 'Ela pode pertencer a outro condomínio.', 'casa', '<a class="btn" href="#/unidades">Voltar para unidades</a>');
  const aba = fv('ud-aba', 'info'); const fin = podeLer('cobrancas');
  const mor = D.morPorU[u.id] || [];
  const cobs = D.cobrancas.filter(c => c.unidadeId === u.id).sort((a, b) => b.competencia.localeCompare(a.competencia));
  const vencidas = cobs.filter(c => D.sit[c.id].status === 'vencida');
  const comp = Calc.composicaoUnidade(D.condo.composicao, u, D.unidades.length);
  let corpo = '';
  if (aba === 'info') {
    corpo = `<div class="grade g-3-2"><div class="card"><div class="card-cab"><h3>Informações da unidade</h3>${pode('unidades') ? `<div class="acoes"><button class="btn leve peq" data-act="editarUnidade" data-id="${u.id}">${ic('editar', 14)} Editar</button><button class="btn leve peq" data-act="excluirUnidade" data-id="${u.id}">${ic('lixo', 14)} Excluir</button></div>` : ''}</div>
      <dl class="dl"><dt>Identificação</dt><dd>${esc(u.numero)}</dd><dt>Bloco / torre</dt><dd>${esc(u.bloco || '—')}</dd><dt>Tipo</dt><dd>${esc(u.tipo)}</dd><dt>Fração ideal</dt><dd>${u.fracao ? pct(u.fracao * 100, 4) : '—'}</dd><dt>Área</dt><dd>${u.area ? u.area + ' m²' : '—'}</dd>
      <dt>Proprietário</dt><dd>${esc(u.proprietario || '—')}${u.proprietarioCpf ? `<div class="muted peq">CPF ${esc(u.proprietarioCpf)}</div>` : ''}</dd>${u.alugada ? `<dt>Morador (inquilino)</dt><dd>${esc(u.inquilinoNome)} <span class="badge azul semponto">Alugado</span><div class="muted peq">CPF ${esc(u.inquilinoCpf || '—')}</div></dd>` : ''}<dt>Morador responsável</dt><dd>${esc(u.responsavel || '—')}</dd><dt>Status</dt><dd>${badge(u.status)}</dd></dl></div>
      <div class="card"><div class="card-cab"><h3>Taxa mensal da unidade</h3></div><table class="composicao"><tbody>${comp.itens.map(i => `<tr><td>${esc(i.nome)}${i.tipo === 'percentual' ? ` (${pct(i.ref, 0)})` : ''}</td><td class="dir num">${brl(i.valor)}</td></tr>`).join('')}<tr class="destaque"><td>Total por mês</td><td class="dir num">${brl(comp.total)}</td></tr></tbody></table>
      ${u.taxa > 0 ? `<p class="muted peq">Taxa ordinária personalizada para esta unidade.</p>` : ''}
      ${fin ? `<div class="mt">${vencidas.length ? `<div class="aviso vermelho">${ic('alerta', 16)}<span>${vencidas.length} cobrança(s) vencida(s) · ${brl(soma(vencidas, c => D.sit[c.id].saldo))} atualizado. <a href="#/inadimplencia">Ver inadimplência</a></span></div>` : `<div class="aviso verde">${ic('check', 16)}<span>Unidade em dia com as cobranças.</span></div>`}</div>` : ''}</div></div>`;
  } else if (aba === 'moradores') {
    corpo = `<div class="card"><div class="card-cab"><h3>Moradores vinculados</h3>${pode('moradores') ? `<button class="btn peq" data-act="novoMorador" data-u="${u.id}">${ic('mais', 14)} Adicionar morador</button>` : ''}</div>
    ${tabela('ud-mor', [{ l: 'Nome', v: m => `<b class="forte">${esc(m.nome)}</b>${m.responsavel ? ' <span class="badge azul semponto">Responsável</span>' : ''}` }, { l: 'Vínculo', v: m => esc(m.vinculo) }, { l: 'CPF', v: m => esc(m.cpf || '—') }, { l: 'Contato', v: m => esc([m.telefone, m.email].filter(Boolean).join(' · ') || '—') }, { l: 'Entrada', v: m => dt(m.entrada) }, { l: 'Status', v: m => badge(m.status) },
      { l: '', c: 'dir', v: m => pode('moradores') ? `<button class="btn fantasma peq" data-act="editarMorador" data-id="${m.id}">${ic('editar', 16)}</button>` : '' }], mor, { vazio: 'Nenhum morador vinculado', vazioIc: 'pessoas', semPaginacao: true })}</div>`;
  } else if (aba === 'cobrancas') {
    corpo = `<div class="card"><div class="card-cab"><h3>Cobranças e débitos</h3><span class="muted">Em aberto: <b>${brl(soma(cobs, c => D.sit[c.id].saldo))}</b></span></div>${tabelaCobrancas('ud-cob', cobs, true)}</div>`;
  } else if (aba === 'pagamentos') {
    const pags = cobs.flatMap(c => (c.pagamentos || []).map(p => Object.assign({ cob: c }, p))).sort((a, b) => b.data.localeCompare(a.data));
    corpo = `<div class="card"><div class="card-cab"><h3>Histórico de pagamentos</h3><span class="muted">Total pago: <b>${brl(soma(pags.filter(p => !p.estornado), p => p.valor))}</b></span></div>
    ${tabela('ud-pag', [{ l: 'Data', v: p => dt(p.data), s: p => p.data }, { l: 'Cobrança', v: p => `<a href="#/cobranca/${p.cob.id}">${esc(p.cob.codigo)}</a> · ${compTxt(p.cob.competencia)}` }, { l: 'Forma', v: p => esc(p.forma) }, { l: 'Principal', c: 'dir', v: p => brl(p.principal) }, { l: 'Encargos', c: 'dir', v: p => brl(p.encargos) }, { l: 'Total', c: 'dir', v: p => `<b>${brl(p.valor)}</b>` }, { l: '', v: p => p.estornado ? badge('cancelada', 'Estornado') : '' }], pags, { vazio: 'Nenhum pagamento registrado', vazioIc: 'dinheiro' })}</div>`;
  } else if (aba === 'ocorrencias') {
    const ocs = D.ocorrencias.filter(o => o.unidadeId === u.id || (o.local || '').toUpperCase().includes(nomeU(u).toUpperCase()));
    const res = D.reservas.filter(r => r.unidadeId === u.id).sort((a, b) => b.data.localeCompare(a.data));
    corpo = `<div class="grade g2"><div class="card"><div class="card-cab"><h3>Ocorrências</h3></div>${tabela('ud-oc', [{ l: 'Título', v: o => `<a href="#/ocorrencias/${o.id}">${esc(o.titulo)}</a>` }, { l: 'Abertura', v: o => dt(o.abertura) }, { l: 'Status', v: o => badge(o.status) }], ocs, { vazio: 'Nenhuma ocorrência relacionada', vazioIc: 'ferramenta', semPaginacao: true })}</div>
      <div class="card"><div class="card-cab"><h3>Reservas</h3></div>${tabela('ud-res', [{ l: 'Espaço', v: r => esc((D.espMap[r.espacoId] || {}).nome || '—') }, { l: 'Data', v: r => dt(r.data) + ' · ' + r.inicio + '–' + r.fim }, { l: 'Status', v: r => badge(r.status) }], res, { vazio: 'Nenhuma reserva', vazioIc: 'calendario', semPaginacao: true })}</div></div>`;
  } else {
    const ev = [];
    cobs.forEach(c => (c.historico || []).forEach(h => ev.push({ d: h.data, t: `${c.codigo} (${compTxt(c.competencia)}): ${h.acao}`, u: h.usuario })));
    D.contatos.filter(c => c.unidadeId === u.id).forEach(c => ev.push({ d: c.data, t: `${c.tipo} (${c.canal || '—'}): ${c.descricao}`, u: c.usuario }));
    D.ocorrencias.filter(o => o.unidadeId === u.id).forEach(o => ev.push({ d: o.abertura, t: 'Ocorrência aberta: ' + o.titulo, u: o.solicitante }));
    ev.sort((a, b) => b.d.localeCompare(a.d));
    corpo = `<div class="card"><div class="card-cab"><h3>Histórico da unidade</h3></div>${ev.length ? `<div class="linha-tempo">${ev.slice(0, 80).map(e => `<div>${esc(e.t)}<small>${dt(e.d)} · ${esc(e.u || '')}</small></div>`).join('')}</div>` : estadoVazio('Sem histórico', '', 'relogio')}</div>`;
  }
  const itensAba = [['info', 'Informações'], ['moradores', `Moradores (${mor.length})`]].concat(fin ? [['cobrancas', 'Cobranças'], ['pagamentos', 'Pagamentos']] : []).concat([['ocorrencias', 'Ocorrências e reservas'], ['historico', 'Histórico']]);
  return `<button class="voltar" data-act="ir" data-h="unidades">${ic('esq', 16)} Unidades e moradores</button>
  ${cabecalho('Unidade', 'Unidade ' + esc(nomeU(u)), esc(u.tipo) + ' · ' + esc(u.responsavel || 'sem responsável'), fin && vencidas.length ? `<span class="badge vermelho">Inadimplente</span>` : '')}
  ${abas('ud-aba', itensAba, 'info')}${corpo}`;
};
