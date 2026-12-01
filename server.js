/*
 * SISCON — Servidor local (rede interna)
 * Node.js puro, sem dependências. Banco de dados em arquivo JSON (data/siscon-db.json).
 * Permissões aplicadas NO SERVIDOR para cada perfil de usuário.
 * O código fica dividido em lib/servidor/ (banco, perfis, validações, regras e rotas da API).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const Integracoes = require('./lib/integracoes');
const { PORT, HOST, DB_FILE, PUBLIC_DIR, DEMO_ONLINE } = require('./lib/servidor/config');
const { carregar, backupDiario } = require('./lib/servidor/banco');
const { Erro, enviarJSON, lerCorpo, servirArquivo } = require('./lib/servidor/http-util');
const { api } = require('./lib/servidor/api');

// Versão da interface: muda quando algum arquivo de public/ ou lib/calc.js é alterado,
// para que os navegadores abertos ofereçam “atualizar”.
function versaoInterface() {
  const arquivos = [path.join(__dirname, 'lib', 'calc.js')];
  const varrer = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) varrer(p); else arquivos.push(p); });
  varrer(PUBLIC_DIR);
  return crypto.createHash('sha1').update(arquivos.map(a => a + ':' + fs.statSync(a).mtimeMs).join('|')).digest('hex').slice(0, 12);
}

// ---------------------------------------------------------------- Servidor HTTP
const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  try {
    // confirmações automáticas de pagamento (boleto/Pix) enviadas pelo provedor — exigem integração configurada
    if (url.pathname === '/api/webhooks/pagamentos' && req.method === 'POST') {
      if (!Integracoes.status().pagamentos.configurado) throw new Erro(501, 'Integração de pagamentos não configurada: nenhuma confirmação foi processada.');
      const corpo = await lerCorpo(req);
      return enviarJSON(res, 200, Integracoes.pagamentos.processarWebhook(corpo, req.headers));
    }
    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.headers['content-type'] && !req.headers['content-type'].includes('application/json')) throw new Erro(415, 'Use JSON.');
      return await api(req, res, url);
    }
    if (url.pathname === '/versao') return enviarJSON(res, 200, { versao: versaoInterface(), demo: DEMO_ONLINE });
    if (url.pathname === '/shared/calc.js') return servirArquivo(res, path.join(__dirname, 'lib', 'calc.js'));
    let arq = path.normalize(path.join(PUBLIC_DIR, decodeURIComponent(url.pathname)));
    if (!arq.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(arq) || fs.statSync(arq).isDirectory()) arq = path.join(PUBLIC_DIR, 'index.html');
    return servirArquivo(res, arq);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    enviarJSON(res, status, { erro: status === 500 ? 'Erro interno do servidor.' : e.message });
  }
});

carregar();
backupDiario();
setInterval(backupDiario, 3 * 3600000);
servidor.listen(PORT, HOST, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log('\n  SISCON — Sistema de Gestão de Condomínios');
  console.log('  ------------------------------------------');
  console.log(`  Neste computador:   http://localhost:${PORT}`);
  ips.forEach(ip => console.log(`  Na rede interna:    http://${ip}:${PORT}`));
  console.log(`\n  Dados em: ${DB_FILE}`);
  console.log('  Para encerrar, feche esta janela ou pressione Ctrl+C.\n');
});
