/*
 * Camada de integração com serviços externos.
 *
 * Nenhuma integração vem ativa. O SISCON NÃO simula registro bancário, Pix liquidado,
 * e-mail ou WhatsApp enviados. Para ativar, configure as variáveis de ambiente abaixo
 * (por exemplo no arquivo iniciar-siscon.bat) e implemente o adaptador do provedor escolhido.
 *
 *   SISCON_PAGAMENTOS_PROVEDOR   ex.: asaas, iugu, efi, banco (API de cobrança)
 *   SISCON_PAGAMENTOS_TOKEN      token da API do provedor
 *   SISCON_PAGAMENTOS_WEBHOOK_SEGREDO  segredo para validar as confirmações recebidas em /api/webhooks/pagamentos
 *   SISCON_SMTP_HOST / SISCON_SMTP_USUARIO / SISCON_SMTP_SENHA   envio de e-mails
 *   SISCON_WHATSAPP_TOKEN        API oficial do WhatsApp Business
 *   SISCON_IA_CHAVE              chave da API da Anthropic (Claude) para o SISCON Inteligência
 *   SISCON_IA_MODELO             opcional; padrão claude-opus-5-5
 *
 * O SISCON Inteligência já tem o adaptador implementado (abaixo): basta informar a chave.
 */
const env = process.env;

function status() {
  return {
    pagamentos: { configurado: !!(env.SISCON_PAGAMENTOS_PROVEDOR && env.SISCON_PAGAMENTOS_TOKEN), provedor: env.SISCON_PAGAMENTOS_PROVEDOR || null, adaptador: false, variaveis: ['SISCON_PAGAMENTOS_PROVEDOR', 'SISCON_PAGAMENTOS_TOKEN'], descricao: 'Emissão e registro de boletos junto ao banco/provedor' },
    pix: { configurado: !!(env.SISCON_PAGAMENTOS_PROVEDOR && env.SISCON_PAGAMENTOS_TOKEN && env.SISCON_PAGAMENTOS_WEBHOOK_SEGREDO), adaptador: false, variaveis: ['SISCON_PAGAMENTOS_PROVEDOR', 'SISCON_PAGAMENTOS_TOKEN', 'SISCON_PAGAMENTOS_WEBHOOK_SEGREDO'], descricao: 'QR Code Pix e confirmação automática de pagamento (webhook /api/webhooks/pagamentos)' },
    email: { configurado: !!(env.SISCON_SMTP_HOST && env.SISCON_SMTP_USUARIO), adaptador: false, variaveis: ['SISCON_SMTP_HOST', 'SISCON_SMTP_USUARIO', 'SISCON_SMTP_SENHA'], descricao: 'Envio de cobranças, lembretes e avisos por e-mail' },
    whatsapp: { configurado: !!env.SISCON_WHATSAPP_TOKEN, adaptador: false, variaveis: ['SISCON_WHATSAPP_TOKEN'], descricao: 'Mensagens pela API oficial do WhatsApp Business' },
    ia: { configurado: !!env.SISCON_IA_CHAVE, adaptador: true, modelo: env.SISCON_IA_MODELO || 'claude-opus-5-5', variaveis: ['SISCON_IA_CHAVE'], descricao: 'SISCON Inteligência: perguntas e análises sobre os dados autorizados (Claude, da Anthropic)' },
  };
}

class NaoConfigurado extends Error { constructor(servico, falta) { super(`Integração "${servico}" não configurada.${falta ? ' Falta: ' + falta + '.' : ''}`); this.status = 501; } }

// Interfaces a serem implementadas por adaptadores reais (dependem de contrato com o provedor)
const pagamentos = {
  registrarBoleto() { throw new NaoConfigurado('pagamentos', 'adaptador do provedor em lib/integracoes.js'); },
  gerarPix() { throw new NaoConfigurado('Pix', 'adaptador do provedor em lib/integracoes.js'); },
  consultarLiquidacao() { throw new NaoConfigurado('pagamentos', 'adaptador do provedor em lib/integracoes.js'); },
  processarWebhook() { throw new NaoConfigurado('pagamentos', 'adaptador do provedor (validação do segredo e baixa da cobrança) em lib/integracoes.js'); },
};
const email = { enviar() { throw new NaoConfigurado('e-mail', 'adaptador SMTP em lib/integracoes.js'); } };
const whatsapp = { enviar() { throw new NaoConfigurado('WhatsApp', 'adaptador da API do WhatsApp Business em lib/integracoes.js'); } };

// ---------------------------------------------------------------- SISCON Inteligência (Claude)
/*
 * Chamada HTTP direta à Messages API (o SISCON não usa dependências npm: roda com o Node portátil).
 * Somente leitura: o modelo recebe um resumo dos dados autorizados e não tem ferramentas para executar operações.
 */
const INSTRUCOES_IA = `Você é o SISCON Inteligência, assistente da equipe administrativa de um condomínio (síndico, financeiro, administração).
Responda em português do Brasil, de forma objetiva e organizada (tópicos curtos, valores em R$ no formato 1.234,56).
Regras obrigatórias:
- Use SOMENTE os dados do JSON "dados do sistema" enviado. Nunca invente valores, datas, nomes ou resultados.
- Se os dados não forem suficientes para responder, diga claramente o que falta (por exemplo: "não há despesas lançadas em março").
- Ao citar números, indique o período e de qual seção dos dados eles vêm. Diferencie realizado, previsto e estimado.
- Você não executa operações: não paga, não exclui, não aprova e não altera registros. Se pedirem, explique que a ação deve ser feita pela equipe na tela correspondente do SISCON, com a devida autorização.
- Para "aumentos incomuns", compare o mês com a média dos meses anteriores da mesma categoria e mostre a conta.
- Não peça nem trate dados pessoais de moradores; as unidades aparecem apenas pelo número.`;

async function perguntar({ contexto, pergunta, historico }) {
  if (!env.SISCON_IA_CHAVE) throw new NaoConfigurado('SISCON Inteligência', 'variável SISCON_IA_CHAVE com a chave da API da Anthropic');
  const modelo = env.SISCON_IA_MODELO || 'claude-opus-5-5';
  const mensagens = (historico || []).concat([{ role: 'user', content: `Dados do sistema (JSON, gerado em ${contexto.dataReferencia}):\n${JSON.stringify(contexto)}\n\nPergunta: ${pergunta}` }]);
  // o histórico precisa começar com uma mensagem do usuário
  while (mensagens.length && mensagens[0].role !== 'user') mensagens.shift();
  // desvio automático em caso de recusa: só nos modelos que aceitam fallbacks "default" (Haiku, por exemplo, não aceita)
  const comFallback = ['claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-1', 'claude-sonnet-5-5'].includes(modelo);
  const cabecalhos = { 'content-type': 'application/json', 'x-api-key': env.SISCON_IA_CHAVE, 'anthropic-version': '2026-10-21' };
  if (comFallback) cabecalhos['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  const corpo = { model: modelo, max_tokens: 16000, system: INSTRUCOES_IA, output_config: { effort: 'medium' }, messages: mensagens };
  if (comFallback) corpo.fallbacks = 'default';
  let r;
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: cabecalhos,
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(180000),
    });
  } catch (e) { const er = new Error('Não foi possível conectar ao serviço de IA (verifique a internet do servidor).'); er.status = 502; throw er; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = r.status === 401 ? 'Chave da API de IA inválida (SISCON_IA_CHAVE).' : r.status === 429 ? 'Limite de uso do serviço de IA atingido. Tente novamente em instantes.' : 'O serviço de IA retornou um erro: ' + ((j.error && j.error.message) || r.status);
    const er = new Error(msg); er.status = 502; throw er;
  }
  if (j.stop_reason === 'refusal') return { resposta: 'O serviço de IA não respondeu a esta pergunta. Reformule a pergunta com foco na gestão do condomínio.', modelo: j.model };
  const texto = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  return { resposta: texto || 'O serviço de IA não retornou texto.', modelo: j.model, truncada: j.stop_reason === 'max_tokens' };
}
const ia = { perguntar };

module.exports = { status, pagamentos, email, whatsapp, ia, NaoConfigurado };
