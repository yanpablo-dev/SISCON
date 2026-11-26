/* SISCON — rotas da API: endereço por CEP, certificado digital, senha, notificações lidas, anexos, cópia do banco e usuários (trecho de server.js sem alterar a lógica) */
'use strict';
const fs = require('fs');
const path = require('path');
const Seed = require('../../seed');
const Cep = require('../../cep');
const Certificado = require('../../certificado');
const { UPLOAD_DIR, hoje, agoraISO } = require('../config');
const { db, salvar, novoId, auditar } = require('../banco');
const { PERFIS, docVisivel, publicoUsuario } = require('../perfis');
const { Erro, enviarJSON, lerCorpo } = require('../http-util');
const { req_ } = require('../validacoes');
const { NAO_TRATADO: _NT } = require('../http-util');

module.exports = async function rotas_conta(ctx) {
  const { req, res, url, metodo, partes, rid, responder, u, exigir } = ctx; // eslint-disable-line no-unused-vars
  // ---- endereço pelo CEP (base dos Correios), usado no preenchimento automático dos formulários
  if (partes[0] === 'cep' && partes[1] && metodo === 'GET') {
    const r = await Cep.consultarCep(partes[1]);
    if (!r) throw new Erro(404, 'CEP não encontrado nos Correios.');
    return enviarJSON(res, 200, r);
  }

  // ---- certificado digital A1 do condomínio
  if (partes[0] === 'certificados' && partes[1] === 'validar' && metodo === 'POST') {
    exigir('condominios');
    const b = await lerCorpo(req);
    const info = Certificado.ler(Buffer.from(String(b.conteudo || '').replace(/^data:[^,]*,/, ''), 'base64'), b.senha);
    return enviarJSON(res, 200, info);
  }
  if (partes[0] === 'condominios' && partes[1] && partes[2] === 'certificado') {
    exigir('condominios');
    const c = db.condominios.find(x => x.id === partes[1]); if (!c) throw new Erro(404, 'Condomínio não encontrado.');
    if (metodo === 'POST') {
      const b = await lerCorpo(req);
      const pfx = Buffer.from(String(b.conteudo || '').replace(/^data:[^,]*,/, ''), 'base64');
      if (pfx.length > 100 * 1024) throw new Erro(400, 'Arquivo grande demais para um certificado A1.');
      const info = Certificado.ler(pfx, b.senha);
      if (info.validoAte < hoje()) throw new Erro(400, `Este certificado venceu em ${info.validoAte.split('-').reverse().join('/')}. Envie o certificado renovado.`);
      if (info.cnpj && info.cnpj !== String(c.cnpj).replace(/\D/g, '')) throw new Erro(400, `O certificado pertence ao CNPJ ${info.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')}, diferente do CNPJ do condomínio (${c.cnpj}).`);
      Certificado.salvarArquivo(c.id, pfx);
      const antes = c.certificado ? `válido até ${c.certificado.validoAte}` : 'sem certificado';
      c.certificado = Object.assign(info, { arquivo: String(b.nome || 'certificado.pfx').slice(0, 120), senhaCifrada: Certificado.cifrarSenha(b.senha), enviadoEm: agoraISO(), enviadoPor: u.nome });
      auditar(u, 'certificado', 'condominios', c.id, `Certificado A1 de ${info.titular} (válido até ${info.validoAte})`, [{ campo: 'certificado', de: antes, para: `válido até ${info.validoAte}` }]);
      salvar();
      return responder(200, Object.assign({}, c.certificado, { senhaCifrada: undefined }));
    }
    if (metodo === 'DELETE') {
      if (!c.certificado) throw new Erro(404, 'Este condomínio não tem certificado.');
      Certificado.removerArquivo(c.id);
      auditar(u, 'remover-certificado', 'condominios', c.id, `Certificado de ${c.certificado.titular} removido`);
      delete c.certificado; salvar();
      return responder(200, { ok: true });
    }
  }

  // ---- senha própria
  if (partes[0] === 'senha' && metodo === 'POST') {
    const b = await lerCorpo(req);
    const atual = Seed.hashSenha(String(b.atual || ''), u.salt).hash;
    if (atual !== u.hash) throw new Erro(400, 'Senha atual incorreta.');
    if (String(b.nova || '').length < 8) throw new Erro(400, 'A nova senha deve ter pelo menos 8 caracteres.');
    Object.assign(u, Seed.hashSenha(b.nova)); u.trocarSenha = false; salvar();
    return responder(200, { ok: true });
  }

  // ---- notificações lidas (por usuário)
  if (partes[0] === 'notificacoes' && partes[1] === 'lidas' && metodo === 'POST') {
    const b = await lerCorpo(req);
    const set = new Set(u.lidas || []); (b.chaves || []).forEach(k => set.add(String(k).slice(0, 120)));
    if (b.desmarcar) (b.desmarcar || []).forEach(k => set.delete(k));
    u.lidas = Array.from(set).slice(-3000); salvar();
    return responder(200, { lidas: u.lidas });
  }

  // ---- anexos
  if (partes[0] === 'anexos') {
    if (metodo === 'POST') {
      const b = await lerCorpo(req);
      req_(b.nome, 'o nome do arquivo'); req_(b.conteudo, 'o conteúdo');
      const buf = Buffer.from(String(b.conteudo).replace(/^data:[^,]*,/, ''), 'base64');
      if (buf.length > 5 * 1024 * 1024) throw new Erro(413, 'O arquivo deve ter até 5 MB.');
      const id = novoId('anx'); const nomeSeguro = String(b.nome).replace(/[^\w.\-]+/g, '_').slice(-80);
      fs.writeFileSync(path.join(UPLOAD_DIR, id + '__' + nomeSeguro), buf);
      return responder(200, { id, nome: b.nome, tamanho: buf.length, tipo: b.tipo || '', url: '/api/anexos/' + id });
    }
    if (metodo === 'GET' && partes[1]) {
      // anexos de documentos com acesso restrito só são entregues a quem pode ver o documento
      const doc = db.documentos.find(d => d.arquivo && d.arquivo.id === partes[1]);
      if (doc && !docVisivel(u, doc)) throw new Erro(403, 'Documento com acesso restrito.');
      const arq = fs.readdirSync(UPLOAD_DIR).find(f => f.startsWith(partes[1].replace(/[^\w-]/g, '') + '__'));
      if (!arq) throw new Erro(404, 'Anexo não encontrado.');
      const nomeArq = arq.split('__')[1]; const ehPdf = /\.pdf$/i.test(nomeArq);
      // ?ver=1 abre PDFs no navegador; caso contrário, baixa o arquivo
      res.writeHead(200, { 'Content-Type': ehPdf ? 'application/pdf' : 'application/octet-stream', 'Content-Disposition': `${ehPdf && url.searchParams.get('ver') ? 'inline' : 'attachment'}; filename="${nomeArq}"` });
      return fs.createReadStream(path.join(UPLOAD_DIR, arq)).pipe(res);
    }
  }

  // ---- cópia de segurança do banco (somente administrador)
  if (partes[0] === 'backup' && metodo === 'GET') {
    exigir('usuarios');
    auditar(u, 'baixar-backup', 'usuarios', '', 'cópia atual'); salvar();
    const copia = Object.assign({}, db, { usuarios: db.usuarios.map(x => Object.assign({}, x, { hash: undefined, salt: undefined })) });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="siscon-backup-${hoje()}.json"` });
    return res.end(JSON.stringify(copia, null, 1));
  }

  // ---- usuários (somente administrador)
  if (partes[0] === 'usuarios') {
    exigir('usuarios');
    const b = metodo === 'GET' ? {} : await lerCorpo(req);
    if (metodo === 'POST' && !partes[1]) {
      req_(b.nome, 'o nome'); req_(b.email, 'o e-mail'); if (!PERFIS[b.perfil]) throw new Erro(400, 'Perfil inválido.');
      if (String(b.senha || '').length < 8) throw new Erro(400, 'A senha inicial deve ter pelo menos 8 caracteres.');
      if (db.usuarios.some(x => x.email.toLowerCase() === b.email.toLowerCase())) throw new Erro(409, 'E-mail já cadastrado.');
      const novo = Object.assign({ id: novoId('usr'), nome: b.nome, email: b.email.trim(), perfil: b.perfil, ativo: true, lidas: [], trocarSenha: true }, Seed.hashSenha(b.senha));
      db.usuarios.push(novo); auditar(u, 'criar', 'usuarios', novo.id, novo.email); salvar();
      return responder(201, publicoUsuario(novo));
    }
    const alvo = db.usuarios.find(x => x.id === partes[1]);
    if (!alvo) throw new Erro(404, 'Usuário não encontrado.');
    if (metodo === 'PUT') {
      if (b.perfil && !PERFIS[b.perfil]) throw new Erro(400, 'Perfil inválido.');
      if (alvo.id === u.id && (b.perfil && b.perfil !== 'admin' || b.ativo === false)) throw new Erro(400, 'Você não pode remover seu próprio acesso de administrador.');
      ['nome', 'perfil', 'ativo'].forEach(k => { if (b[k] !== undefined) alvo[k] = b[k]; });
      if (b.senha) { if (String(b.senha).length < 8) throw new Erro(400, 'A senha deve ter pelo menos 8 caracteres.'); Object.assign(alvo, Seed.hashSenha(b.senha)); alvo.trocarSenha = true; delete alvo.pedidoSenha; }
      if (b.dispensarPedido) delete alvo.pedidoSenha;
      auditar(u, b.senha ? 'redefinir-senha' : b.dispensarPedido ? 'dispensar-pedido-senha' : 'editar', 'usuarios', alvo.id, alvo.email); salvar();
      return responder(200, publicoUsuario(alvo));
    }
  }

  return _NT;
};
