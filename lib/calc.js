/*
 * SISCON — regras de cálculo compartilhadas entre servidor e navegador.
 * Todos os valores monetários são inteiros em centavos (evita erros de arredondamento).
 * Datas no formato ISO AAAA-MM-DD.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DIA = 86400000;

  function parseISO(d) { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); }
  function dias(de, ate) { return Math.round((parseISO(ate) - parseISO(de)) / DIA); }
  function addDias(d, n) { return new Date(parseISO(d) + n * DIA).toISOString().slice(0, 10); }
  function addMeses(comp, n) { // comp = AAAA-MM
    let [y, m] = comp.split('-').map(Number); m += n;
    while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; }
    return y + '-' + String(m).padStart(2, '0');
  }
  function mesDe(d) { return d ? d.slice(0, 7) : ''; }
  function arred(v) { return Math.round(v); }

  /*
   * Composição da taxa por unidade.
   * tipo 'fixo'       → valor (centavos) por unidade
   * tipo 'percentual' → valor (%) aplicado sobre a soma dos itens não percentuais listados ACIMA dele
   * tipo 'fracao'     → valor (centavos) é o total do condomínio, rateado pela fração ideal da unidade
   * Se a unidade tiver taxa personalizada, ela substitui o item marcado como "ordinaria".
   */
  function composicaoUnidade(composicao, unidade, totalUnidades) {
    const itens = []; let baseAcumulada = 0;
    for (const c of composicao || []) {
      if (!c.ativo) continue;
      let v = 0;
      if (c.tipo === 'fixo') v = c.valor;
      else if (c.tipo === 'fracao') {
        const fr = unidade && unidade.fracao > 0 ? unidade.fracao : 1 / Math.max(1, totalUnidades || 1);
        v = arred(c.valor * fr);
      } else if (c.tipo === 'percentual') v = arred(baseAcumulada * c.valor / 100);
      if (c.ordinaria && unidade && unidade.taxa > 0) v = unidade.taxa;
      if (c.tipo !== 'percentual') baseAcumulada += v;
      itens.push({ id: c.id, nome: c.nome, tipo: c.tipo, ref: c.valor, valor: v });
    }
    return { itens, total: itens.reduce((s, i) => s + i.valor, 0) };
  }

  /*
   * Situação de uma cobrança em uma data.
   * Multa: % configurado sobre o principal em aberto, cobrada uma única vez após o vencimento.
   * Juros: % ao mês, pro rata dia (juros simples), sobre o principal em aberto, desde o vencimento
   *        ou desde o último pagamento (o que for mais recente).
   * Pagamentos quitam primeiro encargos (multa + juros) e depois o principal.
   */
  function encargosAte(principal, venc, ref, data, multaJaAplicada, cfg) {
    if (!data || data <= venc || principal <= 0) return { multa: 0, juros: 0 };
    const multa = multaJaAplicada ? 0 : arred(principal * (cfg.multa || 0) / 100);
    const inicio = ref > venc ? ref : venc;
    const d = Math.max(0, dias(inicio, data));
    const juros = arred(principal * (cfg.jurosMes || 0) / 100 / 30 * d);
    return { multa, juros };
  }

  function situacao(cob, cfg, hoje) {
    cfg = cfg || {};
    const liquido = cob.valor - (cob.desconto || 0);
    let principal = liquido, residual = 0, multaAplicada = false, ref = cob.vencimento;
    let pagoPrincipal = 0, pagoEncargos = 0, pago = 0;
    const pags = (cob.pagamentos || []).filter(p => !p.estornado).slice().sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : 0);
    for (const p of pags) {
      const e = encargosAte(principal, cob.vencimento, ref, p.data, multaAplicada, cfg);
      if (p.data > cob.vencimento) multaAplicada = true;
      const devidoEnc = residual + e.multa + e.juros;
      const enc = p.encargos != null ? p.encargos : Math.min(p.valor, devidoEnc);
      const prin = p.valor - enc;
      residual = Math.max(0, devidoEnc - enc);
      principal = Math.max(0, principal - prin);
      ref = p.data; pago += p.valor; pagoPrincipal += prin; pagoEncargos += enc;
    }
    const e = cob.status === 'cancelada' ? { multa: 0, juros: 0 } : encargosAte(principal, cob.vencimento, ref, hoje, multaAplicada, cfg);
    const multa = e.multa, juros = e.juros;
    const saldo = principal > 0 ? principal + residual + multa + juros : residual;
    const vencida = saldo > 0 && hoje > cob.vencimento;
    let status;
    if (cob.status === 'cancelada') status = 'cancelada';
    else if (cob.status === 'rascunho') status = 'rascunho';
    else if (saldo <= 0) status = 'paga';
    else if (vencida) status = 'vencida';
    else if (pago > 0) status = 'parcial';
    else if (cob.enviada) status = 'pendente';
    else status = 'emitida';
    return {
      original: cob.valor, desconto: cob.desconto || 0, liquido, principalAberto: principal,
      encargosResiduais: residual, multa, juros, saldo: cob.status === 'cancelada' ? 0 : saldo,
      pago, pagoPrincipal, pagoEncargos, status, diasAtraso: vencida ? dias(cob.vencimento, hoje) : 0,
    };
  }

  /* Divide um pagamento entre encargos e principal (usado pelo servidor ao registrar). */
  function dividirPagamento(cob, cfg, data, valor) {
    const antes = situacao(Object.assign({}, cob, { status: 'emitida' }), cfg, data);
    const enc = Math.min(valor, antes.encargosResiduais + antes.multa + antes.juros);
    return { encargos: enc, principal: valor - enc, saldoAntes: antes.saldo };
  }

  function faixaAtraso(d) {
    if (d <= 0) return null; if (d <= 30) return 'ate30'; if (d <= 60) return '31a60'; if (d <= 90) return '61a90'; return 'mais90';
  }

  return { dias, addDias, addMeses, mesDe, parseISO, composicaoUnidade, situacao, dividirPagamento, encargosAte, faixaAtraso };
});
