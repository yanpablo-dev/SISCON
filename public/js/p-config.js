/* SISCON — Configurações, usuários e permissões */
'use strict';

const PERFIS_OPS = () => Object.entries(S.d.perfis);
const MATRIZ = [
  ['Condomínios', ['admin']], ['Unidades e moradores', ['admin', 'sindico']], ['Composição da taxa', ['admin', 'financeiro']],
  ['Cobranças, receitas e despesas', ['admin', 'financeiro']], ['Conciliação e contas bancárias', ['admin', 'financeiro']],
  ['Ocorrências', ['admin', 'sindico', 'funcionario']], ['Reservas (criar)', ['admin', 'sindico', 'funcionario']], ['Aprovar reservas e espaços', ['admin', 'sindico']],
  ['Ver dados financeiros', ['admin', 'sindico', 'financeiro', 'consulta']], ['Usuários e configurações', ['admin']],
];

// ---------------------------------------------------------------- gerador de login e senha
/* senha forte: 12 caracteres, sem caracteres ambíguos (0/O, 1/l/I), com maiúscula, minúscula, número e símbolo */
function gerarSenha(tam = 12) {
  const grupos = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '@#$%*!?'];
  const todos = grupos.join('');
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const s = grupos.map(g => g[rnd(g.length)]);
  while (s.length < tam) s.push(todos[rnd(todos.length)]);
  for (let i = s.length - 1; i > 0; i--) { const j = rnd(i + 1); [s[i], s[j]] = [s[j], s[i]]; }
  return s.join('');
}
/* login sugerido a partir do nome: "Ana Paula Souza" → ana.souza@<domínio do administrador> */
function sugerirLogin(nome) {
  const p = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(x => x && !['da', 'de', 'do', 'das', 'dos', 'e'].includes(x));
  if (!p.length) return '';
  const dominio = (S.user.email.split('@')[1]) || 'siscon.local';
  const base = p.length > 1 ? p[0] + '.' + p[p.length - 1] : p[0];
  let email = base + '@' + dominio, n = 2;
  while (S.d.usuarios.some(u => u.email.toLowerCase() === email)) email = base + n++ + '@' + dominio;
  return email;
}
const botaoGerar = `<div class="acoes" style="margin-top:10px"><button type="button" class="btn leve peq" id="gen-senha">${ic('chave', 14)} Gerar senha forte</button><button type="button" class="btn fantasma peq" id="gen-copiar">${ic('copiar', 14)} Copiar senha</button></div>`;
function ligarGerador(m, comLogin) {
  const senha = $('#fc-senha', m);
  $('#gen-senha', m).onclick = () => { senha.value = gerarSenha(); senha.focus(); senha.select(); };
  $('#gen-copiar', m).onclick = () => senha.value ? copiar(senha.value) : toast('Gere ou digite uma senha primeiro.', 'erro');
  if (comLogin) {
    const nome = $('#fc-nome', m), email = $('#fc-email', m);
    email.addEventListener('input', () => { email.dataset.manual = '1'; });
    nome.addEventListener('input', () => { if (!email.dataset.manual) email.value = sugerirLogin(nome.value); });
    senha.value = gerarSenha();
  }
}
/* mostra os dados de acesso recém-criados para entregar ao funcionário */
function mostrarCredenciais(nome, email, senha, perfil) {
  const endereco = location.protocol + '//' + location.host;
  const texto = `Acesso ao SISCON\nEndereço: ${endereco}\nUsuário (e-mail): ${email}\nSenha inicial: ${senha}\nPerfil: ${perfil}\n\nNo primeiro acesso, altere a senha em: menu do seu nome › Alterar minha senha.`;
  const m = abrirModal({
    titulo: 'Dados de acesso de ' + nome, largura: 'estreito',
    sub: 'Entregue estes dados ao funcionário. A senha não poderá ser vista de novo depois que esta janela for fechada.',
    corpo: `<dl class="dl" style="grid-template-columns:110px 1fr"><dt>Endereço</dt><dd><code>${esc(endereco)}</code></dd><dt>Usuário</dt><dd><code>${esc(email)}</code></dd><dt>Senha inicial</dt><dd><code style="font-size:16px;letter-spacing:.04em">${esc(senha)}</code></dd><dt>Perfil</dt><dd>${esc(perfil)}</dd></dl>
      <div class="aviso mt">${ic('info', 16)}<span>Se o endereço aparecer como “localhost”, informe ao funcionário o endereço de rede mostrado na janela do servidor (ex.: http://192.168.x.x:3000).</span></div>`,
    rodape: `<button class="btn leve" id="cr-imp">${ic('imprimir', 16)} Imprimir</button><button class="btn leve" id="cr-cop">${ic('copiar', 16)} Copiar tudo</button><button class="btn" data-act="fecharModal">Concluir</button>`,
  });
  $('#cr-cop', m).onclick = () => copiar(texto);
  $('#cr-imp', m).onclick = () => imprimir('Dados de acesso', `<h1>Dados de acesso ao SISCON</h1><div class="box"><p><b>Nome:</b> ${esc(nome)}</p><p><b>Endereço:</b> ${esc(endereco)}</p><p><b>Usuário (e-mail):</b> ${esc(email)}</p><p><b>Senha inicial:</b> <span class="codigo">${esc(senha)}</span></p><p><b>Perfil:</b> ${esc(perfil)}</p></div><p class="muted">No primeiro acesso, altere a senha em: menu do seu nome › Alterar minha senha. Não compartilhe sua senha.</p>`);
}

ACOES.novoUsuario = () => {
  const m = formModal({
    titulo: 'Novo usuário', sub: 'O login é sugerido a partir do nome e a senha é gerada automaticamente. Você pode alterar ambos.',
    campos: [{ k: 'nome', l: 'Nome completo', req: true, full: true }, { k: 'email', l: 'Usuário (e-mail de login)', t: 'email', req: true, ajuda: 'Não precisa ser um e-mail real; é usado apenas para entrar no sistema.' }, { k: 'perfil', l: 'Perfil', t: 'select', ops: PERFIS_OPS(), req: true },
      { k: 'senha', l: 'Senha inicial', req: true, full: true, ajuda: 'Mínimo de 8 caracteres. O usuário será orientado a trocá-la no primeiro acesso.', validar: x => x.length < 8 ? 'Mínimo de 8 caracteres.' : '' }],
    extra: botaoGerar, ok: 'Criar usuário',
    salvar: async (v, rid) => {
      await api('POST', '/usuarios', v, rid); await recarregar(); render();
      setTimeout(() => mostrarCredenciais(v.nome, v.email, v.senha, S.d.perfis[v.perfil]), 0);
    },
  });
  ligarGerador(m, true);
};
ACOES.editarUsuario = el => {
  const u = S.d.usuarios.find(x => x.id === el.dataset.id);
  const m = formModal({
    titulo: 'Editar usuário', sub: esc(u.email),
    campos: [{ k: 'nome', l: 'Nome', req: true, full: true }, { k: 'perfil', l: 'Perfil', t: 'select', ops: PERFIS_OPS(), req: true }, { k: 'ativo', l: 'Acesso ativo', t: 'check' },
      { k: 'senha', l: 'Redefinir senha', full: true, ajuda: 'Deixe em branco para manter a senha atual.', validar: x => x && x.length < 8 ? 'Mínimo de 8 caracteres.' : '' }],
    valores: Object.assign({}, u, { senha: '' }), extra: botaoGerar,
    salvar: async (v, rid) => {
      if (!v.senha) delete v.senha;
      await api('PUT', '/usuarios/' + u.id, v, rid); await recarregar(); render();
      if (v.senha) setTimeout(() => mostrarCredenciais(v.nome, u.email, v.senha, S.d.perfis[v.perfil]), 0); else toast('Usuário atualizado.', 'ok');
    },
  });
  ligarGerador(m, false);
  return m;
};
/* atende um pedido de "esqueceu a senha": abre a edição já com uma senha forte gerada */
ACOES.redefinirSenha = el => {
  const m = ACOES.editarUsuario(el);
  $('#gen-senha', m).click();
  const s = m.querySelector('.modal-cab p'); if (s) s.innerHTML += ' · <b>pediu nova senha pela tela de login</b>';
};
ACOES.dispensarPedido = async el => {
  const u = S.d.usuarios.find(x => x.id === el.dataset.id);
  if (!await confirmar({ titulo: 'Dispensar pedido', texto: `O pedido de nova senha de ${esc(u.nome)} será removido sem alterar a senha atual. Use se o pedido não foi feito pela pessoa.`, ok: 'Dispensar' })) return;
  executar(() => api('PUT', '/usuarios/' + u.id, { dispensarPedido: true }), 'Pedido dispensado.');
};
ACOES.salvarCategorias = () => {
  const ld = $('#cfg-cd').value.split('\n').map(s => s.trim()).filter(Boolean), lr = $('#cfg-cr').value.split('\n').map(s => s.trim()).filter(Boolean);
  if (!ld.length || !lr.length) return toast('Informe ao menos uma categoria em cada lista.', 'erro');
  executar(() => api('PUT', '/condominios/' + D.condo.id, { categoriasDespesa: ld, categoriasReceita: lr }), 'Categorias salvas.');
};
ACOES.logoCondo = () => formModal({
  titulo: 'Logotipo do condomínio', campos: [{ k: 'logo', l: 'Imagem PNG ou JPG (até 300 KB)', t: 'arquivo', aceitar: 'image/png,image/jpeg', full: true, req: true }],
  salvar: async () => { const f = $('#fc-logo').files[0]; if (!f) throw new Error('Selecione uma imagem.'); if (f.size > 300 * 1024) throw new Error('A imagem deve ter até 300 KB.'); await api('PUT', '/condominios/' + D.condo.id, { logo: await lerArquivo(f) }); await recarregar(); render(); toast('Logotipo atualizado.', 'ok'); },
});

PAGINAS.configuracoes = () => {
  const admin = S.user.perfil === 'admin';
  const podeImp = D.condo && Object.keys(TIPOS_IMP).some(podeImportar);
  const itens = [...(D.condo ? [['condominio', 'Condomínio'], ['financeiro', 'Taxas e categorias']] : []), ...(podeImp ? [['importacao', 'Importação']] : []), ...(admin ? [['usuarios', 'Usuários e permissões'], ['auditoria', 'Auditoria']] : []), ['integracoes', 'Integrações'], ['conta', 'Minha conta'], ...(admin ? [['sistema', 'Sistema e backup']] : [])];
  const aba = itens.some(i => i[0] === S.f['cf-aba']) ? S.f['cf-aba'] : itens[0][0];
  let corpo = '';
  if (aba === 'condominio' && D.condo) {
    const c = D.condo;
    corpo = `<div class="grade g-3-2"><div class="card"><div class="card-cab"><h3>Dados do condomínio</h3>${pode('condominios') ? `<button class="btn leve peq" data-act="editarCondo" data-id="${c.id}">${ic('editar', 14)} Editar</button>` : ''}</div>
      <dl class="dl"><dt>Nome</dt><dd>${esc(c.nome)}</dd><dt>CNPJ</dt><dd>${esc(c.cnpj)}</dd><dt>Endereço</dt><dd>${esc([c.endereco, c.cidade && c.cidade + '/' + c.uf, c.cep].filter(Boolean).join(' · ') || '—')}</dd><dt>Síndico</dt><dd>${esc(c.sindico || '—')}</dd><dt>Administradora</dt><dd>${esc(c.administradora || '—')}</dd><dt>Contato</dt><dd>${esc([c.telefone, c.email].filter(Boolean).join(' · ') || '—')}</dd><dt>Vencimento padrão</dt><dd>Todo dia ${c.diaVencimento}</dd></dl>
      <h3 class="mt" style="font-size:15px;margin-bottom:10px">Certificado digital</h3>${htmlCertificado(c, true)}</div>
      <div class="card"><div class="card-cab"><h3>Logotipo</h3>${pode('condominios') ? `<button class="btn leve peq" data-act="logoCondo">${ic('subir', 14)} Enviar</button>` : ''}</div>${c.logo ? `<img src="${c.logo}" alt="Logotipo" style="max-width:220px;max-height:120px">` : estadoVazio('Sem logotipo', 'Usado na identificação do condomínio.', 'predio')}</div></div>`;
  } else if (aba === 'financeiro' && D.condo) {
    const ed = pode('condominios');
    corpo = `<div class="grade g2">${cardComposicao()}<div class="card"><div class="card-cab"><div><h3>Regras de multa, juros e vencimento</h3></div></div>
      <dl class="dl"><dt>Multa por atraso</dt><dd>${pct(D.cfg.multa, 1)} (única, após o vencimento)</dd><dt>Juros de mora</dt><dd>${pct(D.cfg.jurosMes, 1)} ao mês, pro rata dia</dd><dt>Dia de vencimento</dt><dd>${D.condo.diaVencimento}</dd><dt>Inadimplência</dt><dd>Unidades com cobrança vencida ÷ total de unidades</dd></dl>
      ${pode('composicao') ? `<button class="btn leve peq mt" data-act="editarComposicao">${ic('editar', 14)} Alterar taxas e regras</button>` : ''}</div></div>
      <div class="card mt"><div class="card-cab"><div><h3>Categorias financeiras</h3><p>Uma categoria por linha</p></div>${ed ? `<button class="btn peq" data-act="salvarCategorias">Salvar categorias</button>` : ''}</div>
      <div class="form-grade"><div class="campo"><label>Despesas</label><textarea id="cfg-cd" style="min-height:220px" ${ed ? '' : 'readonly'}>${esc(catDespesa().join('\n'))}</textarea></div><div class="campo"><label>Receitas</label><textarea id="cfg-cr" style="min-height:220px" ${ed ? '' : 'readonly'}>${esc(catReceita().join('\n'))}</textarea></div></div></div>`;
  } else if (aba === 'usuarios' && admin) {
    const pedidos = S.d.usuarios.filter(u => u.pedidoSenha);
    corpo = `${pedidos.length ? `<div class="aviso laranja" style="margin-bottom:16px">${ic('chave', 16)}<span><b>${pedidos.length} pedido(s) de nova senha</b> feito(s) pela tela de login: ${pedidos.map(u => esc(u.nome)).join(', ')}. Confirme que o pedido é mesmo da pessoa antes de entregar a nova senha.</span></div>` : ''}
      <div class="card"><div class="card-cab"><h3>Usuários</h3><button class="btn peq" data-act="novoUsuario">${ic('mais', 14)} Novo usuário</button></div>
      ${tabela('usr', [{ l: 'Nome', v: u => `<b class="forte">${esc(u.nome)}</b>${u.id === S.user.id ? ' <span class="badge azul semponto">você</span>' : ''}<div class="muted peq">${esc(u.email)}</div>`, s: u => u.nome }, { l: 'Perfil', v: u => esc(u.perfilNome), s: u => u.perfil },
        { l: 'Senha', v: u => u.pedidoSenha ? `<span class="badge vermelho">Pediu nova senha</span><div class="muted peq">${new Date(u.pedidoSenha).toLocaleString('pt-BR')}</div>` : u.trocarSenha ? '<span class="badge laranja">Inicial — trocar</span>' : '<span class="badge verde">Definida</span>', s: u => u.pedidoSenha ? 0 : 1 }, { l: 'Status', v: u => badge(u.ativo ? 'Ativo' : 'Inativo') },
        { l: '', c: 'dir', v: u => `<div class="linha-acoes">${u.pedidoSenha ? `<button class="btn peq" data-act="redefinirSenha" data-id="${u.id}">${ic('chave', 14)} Redefinir senha</button><button class="btn fantasma peq" data-act="dispensarPedido" data-id="${u.id}" title="Dispensar o pedido">Dispensar</button>` : ''}<button class="btn fantasma peq" data-act="editarUsuario" data-id="${u.id}">${ic('editar', 15)}</button></div>` }], S.d.usuarios, { semPaginacao: true, ordem: 2 })}</div>
      <div class="card mt"><div class="card-cab"><div><h3>Permissões por perfil</h3><p>Aplicadas no servidor: botões ocultos não são a única proteção</p></div></div>
      <div class="tabela-wrap"><table><thead><tr><th>Função</th>${PERFIS_OPS().map(([, n]) => `<th class="cen">${esc(n)}</th>`).join('')}</tr></thead><tbody>${MATRIZ.map(([f, ps]) => `<tr><td>${f}</td>${PERFIS_OPS().map(([k]) => `<td class="cen">${ps.includes(k) ? `<span class="verde-t">${ic('check', 16)}</span>` : '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="muted peq">O perfil Porteiro/funcionário não vê dados financeiros nem o CPF completo dos moradores. O perfil Consulta visualiza tudo sem alterar registros.</p></div>`;
  } else if (aba === 'auditoria' && admin) {
    corpo = `<div class="card"><div class="card-cab"><div><h3>Histórico de alterações</h3><p>Últimas 300 operações registradas</p></div></div>${tabela('aud', [{ l: 'Data e hora', v: a => new Date(a.ts).toLocaleString('pt-BR') }, { l: 'Usuário', v: a => esc(a.usuario) }, { l: 'Ação', v: a => esc(a.acao) }, { l: 'Módulo', v: a => esc(a.colecao) }, { l: 'Detalhe', v: a => esc(a.resumo || '') }], S.d.auditoria || [], { pagina: 25, vazio: 'Nenhuma operação registrada', vazioIc: 'relogio' })}</div>`;
  } else if (aba === 'importacao' && podeImp) {
    corpo = paginaImportacao();
  } else if (aba === 'integracoes') {
    const it = S.d.integracoes;
    corpo = `<div class="aviso" style="margin-bottom:16px">${ic('info', 16)}<span>O SISCON não simula integrações. Enquanto um serviço não estiver configurado, a interface informa isso e oferece alternativas (PDF, planilha, copiar mensagem, abrir e-mail ou WhatsApp).</span></div>
      <div class="grade g2">${[['pagamentos', 'Pagamentos (boleto registrado e Pix)', 'banco', 'SISCON_PAGAMENTOS_PROVEDOR e SISCON_PAGAMENTOS_TOKEN'], ['email', 'E-mail (SMTP)', 'email', 'SISCON_SMTP_HOST, SISCON_SMTP_USUARIO e SISCON_SMTP_SENHA'], ['whatsapp', 'WhatsApp Business', 'whats', 'SISCON_WHATSAPP_TOKEN'], ['appMorador', 'Aplicativo do morador', 'pessoas', 'requer desenvolvimento do app']].map(([k, t, i, v]) => `<div class="card"><div class="card-cab"><div style="display:flex;gap:12px;align-items:center"><span class="kpi"><span class="ico">${ic(i, 17)}</span></span><div><h3>${t}</h3><p>${esc(it[k].descricao)}</p></div></div>${it[k].configurado ? badge('paga', 'Configurado') : badge('pendente', 'Não configurado')}</div><p class="muted peq" style="margin:0">Configuração: <code>${v}</code> no arquivo <code>iniciar-siscon.bat</code>, mais o adaptador do provedor em <code>lib/integracoes.js</code>.</p></div>`).join('')}</div>`;
  } else if (aba === 'conta') {
    corpo = `<div class="card" style="max-width:560px"><div class="card-cab"><h3>Minha conta</h3></div><dl class="dl"><dt>Nome</dt><dd>${esc(S.user.nome)}</dd><dt>E-mail</dt><dd>${esc(S.user.email)}</dd><dt>Perfil</dt><dd>${esc(S.user.perfilNome)}</dd></dl><div class="acoes mt"><button class="btn" data-act="trocarSenha">${ic('chave', 16)} Alterar senha</button><button class="btn leve" data-act="sair">${ic('sair', 16)} Sair</button></div></div>`;
  } else if (aba === 'sistema' && admin) {
    corpo = `<div class="grade g2"><div class="card"><div class="card-cab"><h3>Acesso pela rede</h3></div><p style="margin-top:0">Os funcionários acessam pelo navegador, na mesma rede, em:</p><p class="codigo" style="font-family:Consolas,monospace;background:var(--fundo);padding:10px;border-radius:8px;font-size:15px">${esc(location.protocol + '//' + location.host)}</p><p class="muted peq">Se for “localhost”, use o endereço de rede exibido na janela do servidor (ex.: http://192.168.x.x:3000).</p></div>
      <div class="card"><div class="card-cab"><h3>Cópia de segurança</h3></div><p style="margin-top:0" class="muted">Os dados ficam no arquivo <code>data/siscon-db.json</code> no computador servidor (anexos em <code>data/anexos</code>). Faça cópias periódicas dessa pasta.</p><a class="btn leve" href="/api/backup">${ic('baixar', 16)} Baixar backup (JSON, sem senhas)</a></div>
      <div class="card"><div class="card-cab"><h3>Armazenamento</h3></div><p class="muted" style="margin:0">Banco em arquivo JSON, adequado para um escritório com poucos usuários simultâneos. Para muitos acessos ou acesso pela internet, migre para um banco relacional (PostgreSQL/Supabase) e publique com HTTPS.</p></div></div>`;
  }
  return `${cabecalho('Administração', 'Configurações', 'Dados do condomínio, taxas, usuários, permissões e integrações.')}${abas('cf-aba', itens, itens[0][0])}${corpo}`;
};
