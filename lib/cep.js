/*
 * Consulta de endereço pelo CEP (base dos Correios).
 * Fonte principal: ViaCEP (dados dos Correios, gratuito, sem chave). Reserva: BrasilAPI.
 * A consulta é feita pelo servidor, que precisa de acesso à internet.
 * A API oficial dos Correios exige contrato; se a administradora tiver, basta trocar a fonte aqui.
 */
const cache = new Map(); // cep -> { dados, ts }
const VALIDADE_CACHE = 7 * 24 * 3600000;

async function buscarJSON(url) {
  const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'SISCON/2.0' }, signal: AbortSignal.timeout(6000) });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function viaCep(cep) {
  const j = await buscarJSON(`https://viacep.com.br/ws/${cep}/json/`);
  if (!j || j.erro) return null;
  return { cep, logradouro: j.logradouro || '', complemento: j.complemento || '', bairro: j.bairro || '', cidade: j.localidade || '', uf: j.uf || '', fonte: 'ViaCEP (Correios)' };
}
async function brasilApi(cep) {
  const j = await buscarJSON(`https://brasilapi.com.br/api/cep/v1/${cep}`);
  if (!j || !j.city) return null;
  return { cep, logradouro: j.street || '', complemento: '', bairro: j.neighborhood || '', cidade: j.city || '', uf: j.state || '', fonte: 'BrasilAPI (Correios)' };
}

/* devolve o endereço, null se o CEP não existe, ou lança erro se nenhuma fonte respondeu */
async function consultarCep(valor) {
  const cep = String(valor || '').replace(/\D/g, '');
  if (cep.length !== 8) { const e = new Error('CEP deve ter 8 dígitos.'); e.status = 400; throw e; }
  const c = cache.get(cep);
  if (c && Date.now() - c.ts < VALIDADE_CACHE) return c.dados;
  // a reserva só é usada se o ViaCEP estiver fora do ar — nunca para contrariar um "CEP não encontrado"
  // (a BrasilAPI pode devolver endereço aproximado para CEPs que não existem)
  let dados;
  try { dados = await viaCep(cep); }
  catch (e) {
    try { dados = await brasilApi(cep); }
    catch (e2) { const er = new Error('Não foi possível consultar os Correios agora (verifique a internet do servidor). Preencha o endereço manualmente.'); er.status = 502; throw er; }
  }
  if (dados) cache.set(cep, { dados, ts: Date.now() });
  return dados || null;
}

module.exports = { consultarCep };
