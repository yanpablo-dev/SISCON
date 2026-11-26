/*
 * Certificado digital A1 (arquivo .pfx/.p12) do condomínio.
 * - Confere a senha abrindo o certificado com o próprio Node (tls), sem bibliotecas externas.
 * - Lê titular, CNPJ, emissor e validade.
 * - Guarda o arquivo e a senha CRIPTOGRAFADOS (AES-256-GCM) em data/certificados/,
 *   com a chave em data/.chave-certificados. Sem essa chave os arquivos não podem ser abertos:
 *   copie-a junto com a pasta data ao fazer backup ou mudar o servidor de computador.
 * O arquivo e a senha nunca são enviados de volta ao navegador.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const tls = require('tls');

let DATA_DIR, DIR, ARQ_CHAVE;
function iniciar(dataDir) { DATA_DIR = dataDir; DIR = path.join(dataDir, 'certificados'); ARQ_CHAVE = path.join(dataDir, '.chave-certificados'); }

function chave() {
  if (!fs.existsSync(ARQ_CHAVE)) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(ARQ_CHAVE, crypto.randomBytes(32).toString('hex'), { mode: 0o600 }); }
  return Buffer.from(fs.readFileSync(ARQ_CHAVE, 'utf8').trim(), 'hex');
}
function cifrar(buf) {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', chave(), iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]);
}
function decifrar(buf) {
  const d = crypto.createDecipheriv('aes-256-gcm', chave(), buf.subarray(0, 12)); d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
}

class ErroCert extends Error { constructor(msg) { super(msg); this.status = 400; } }
const isoData = s => new Date(s).toISOString().slice(0, 10);
const campo = (dn, k) => { const m = String(dn).match(new RegExp('(?:^|\\n)' + k + '=([^\\n]+)')); return m ? m[1].trim() : ''; };

/* abre o .pfx com a senha e devolve os dados do certificado (lança ErroCert se inválido) */
function ler(pfx, senha) {
  if (!pfx || !pfx.length) throw new ErroCert('Selecione o arquivo do certificado (.pfx ou .p12).');
  let ctx;
  try { ctx = tls.createSecureContext({ pfx, passphrase: String(senha || '') }); }
  catch (e) {
    if (/unsupported/i.test(e.message)) throw new ErroCert('Este certificado usa criptografia antiga. Inicie o servidor pelo iniciar-siscon.bat (que ativa a compatibilidade) e tente novamente.');
    if (/mac verify|bad decrypt|password|pkcs12/i.test(e.message)) throw new ErroCert('Senha do certificado incorreta.');
    throw new ErroCert('Arquivo inválido. Envie o certificado A1 no formato .pfx ou .p12.');
  }
  const der = ctx.context && typeof ctx.context.getCertificate === 'function' ? ctx.context.getCertificate() : null;
  if (!der) throw new ErroCert('Não foi possível ler os dados do certificado.');
  const x = new crypto.X509Certificate(der);
  const cn = campo(x.subject, 'CN');
  // padrão ICP-Brasil para e-CNPJ: "RAZÃO SOCIAL:12345678000190"
  const cnpj = (cn.match(/:(\d{14})\b/) || x.subject.match(/\b(\d{14})\b/) || [])[1] || '';
  return {
    tipo: 'A1', titular: cn.split(':')[0] || cn, cnpj, emissor: campo(x.issuer, 'CN') || campo(x.issuer, 'O'),
    validoDe: isoData(x.validFrom), validoAte: isoData(x.validTo), serial: x.serialNumber,
  };
}

function salvarArquivo(condoId, pfx) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, condoId.replace(/[^\w-]/g, '') + '.pfx.enc'), cifrar(pfx)); }
function removerArquivo(condoId) { const f = path.join(DIR, condoId.replace(/[^\w-]/g, '') + '.pfx.enc'); if (fs.existsSync(f)) fs.unlinkSync(f); }
/* para uso futuro pelas integrações (assinatura, emissão): devolve { pfx, senha } */
function abrir(condo) {
  if (!condo.certificado) return null;
  const pfx = decifrar(fs.readFileSync(path.join(DIR, condo.id.replace(/[^\w-]/g, '') + '.pfx.enc')));
  return { pfx, senha: decifrar(Buffer.from(condo.certificado.senhaCifrada, 'base64')).toString('utf8') };
}
const cifrarSenha = senha => cifrar(Buffer.from(String(senha), 'utf8')).toString('base64');

module.exports = { iniciar, ler, salvarArquivo, removerArquivo, abrir, cifrarSenha, ErroCert };
