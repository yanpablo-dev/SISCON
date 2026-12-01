# SISCON — Gestão de Condomínios

[![Testes](https://github.com/yanpablo-dev/SISCON/actions/workflows/testes.yml/badge.svg)](https://github.com/yanpablo-dev/SISCON/actions/workflows/testes.yml)
[![Demo online](https://img.shields.io/badge/demo-online-46E3B7?logo=render&logoColor=white)](https://siscon-demo.onrender.com)

Plataforma web para administradoras de condomínios: **financeiro, boletos, inadimplência, orçamento, fornecedores, manutenção, ocorrências e reservas** num só lugar. Roda num computador do escritório e os funcionários acessam pelo navegador, na rede interna.

> 🚀 **Demonstração online:** **https://siscon-demo.onrender.com** — entre com `admin@siscon.local` / `demo1234` (ou pelo botão na tela de login). Os dados são fictícios e voltam ao estado inicial a cada reinício. No plano gratuito do Render, o primeiro acesso depois de um tempo parado pode levar até 1 minuto.

> **Dados de demonstração.** O condomínio, as pessoas, os CPFs e os valores das imagens abaixo são **fictícios**, gerados pelo script `demo/gerar-demo.js`. O banco real nunca é versionado.

## O problema

A administração de um condomínio costuma ficar espalhada entre planilhas, o sistema do banco e mensagens de WhatsApp. Fica difícil responder rápido perguntas simples: quem está devendo e há quanto tempo, quanto entrou e saiu no mês, se o orçamento do ano está sendo cumprido, quais manutenções estão para vencer.

## O que o sistema faz

* **Cobranças em lote** a partir da composição da taxa (taxa ordinária, fundo de reserva…), **sem duplicar** a mesma competência.
* **Multa e juros automáticos** no atraso: multa limitada a 2% (Código Civil) e juros simples *pro rata die*. O pagamento gera as receitas separadas (taxa e encargos).
* **Inadimplência** por faixa de atraso (30, 60, 90+ dias), com histórico de contatos e relatório.
* **Financeiro completo:** receitas, despesas, contas bancárias, conciliação, fluxo de caixa projetado, plano de contas e **orçamento anual** com previsto x realizado.
* **Dashboard e visão analítica** com gráficos, comparativo entre meses e um **índice de saúde financeira** (0 a 100). Tudo vem marcado como *dado efetivo*, *estimativa* ou *sugestão*.
* **Fornecedores, contratos e cotações**: cada proposta de um fornecedor diferente; escolher uma proposta mais cara exige justificativa.
* **Manutenção:** equipamentos, planos preventivos com calendário e ordens de serviço numeradas.
* **Operação:** ocorrências com histórico, reservas de espaços comuns **sem conflito de horário**, avisos e documentos.
* **Usuários e perfis** (administrador, síndico, financeiro, porteiro, consulta) com permissões **conferidas no servidor**, não só escondendo botões. Toda alteração fica na **auditoria**.
* **Pesquisa global** (`Ctrl + K`), central de notificações, tema claro/escuro.

## Telas

**Login**

![Tela de login](docs/login.jpg)

**Dashboard** — indicadores do mês, minigráficos e índice de saúde financeira

![Dashboard](docs/dashboard.jpg)

**Visão analítica** — receitas x despesas, resultado mensal e situação das cobranças

![Visão analítica](docs/analitica.jpg)

**Boletos e cobranças** — emissão em lote e acompanhamento de cada cobrança

![Boletos e cobranças](docs/boletos.jpg)

**Inadimplência** — débitos por faixa de atraso, já com multa e juros

![Inadimplência](docs/inadimplencia.jpg)

**Reservas** — calendário dos espaços comuns com aprovação

![Reservas](docs/reservas.jpg)

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Servidor | Node.js 20+ (`http` nativo, **sem dependências externas**) |
| Interface | HTML, CSS e JavaScript puro (SPA sem frameworks) |
| Dados | Banco em arquivo JSON, com gravação atômica e backup diário |
| Segurança | Senhas com `scrypt`, sessão por cookie, permissões por perfil no servidor |
| Testes | `node:test` (cálculos e fluxo completo pela API, num servidor descartável) |

As regras de cálculo (multa, juros, situação da cobrança) ficam em `lib/calc.js` e são **as mesmas** no servidor e no navegador.

## Como rodar

Requisito: **Node.js 20 ou mais novo**.

```bash
node server.js
```

Abra `http://localhost:3000`. O banco começa vazio, com um usuário administrador (`admin@siscon.local` / `admin123`); o sistema pede para trocar a senha no primeiro acesso. Detalhes de implantação, perfis e rotina estão no [LEIA-ME.md](LEIA-ME.md).

### Versão de demonstração

Para ver o sistema já preenchido com um condomínio fictício:

```bash
node demo/gerar-demo.js
```

Depois inicie com o banco de demonstração (no Windows, basta abrir `demo\iniciar-demo.bat`):

```bash
SISCON_DADOS=demo/dados SISCON_HOJE=2026-11-20 PORT=3100 node server.js
```

Acesse `http://localhost:3100` com `admin@siscon.local` / `demo1234`.

### Testes

```bash
node --test tests/calc.test.js tests/api.test.js
```

Os testes sobem um servidor próprio numa pasta temporária: o banco real nunca é usado. Rodam também no GitHub Actions a cada envio (Ubuntu e Windows, Node 20 e 22).

## Estrutura

```
server.js                 ponto de entrada do servidor
lib/
  calc.js                 regras de cálculo (multa, juros, situação), usadas também no navegador
  seed.js                 estrutura inicial do banco
  servidor/
    api.js                roteamento da API
    banco.js              leitura, gravação atômica, backup e auditoria
    perfis.js             perfis e permissões
    validacoes.js         validação de cada cadastro (CPF, CNPJ, datas, valores)
    regras.js             regras de negócio
    rotas/                rotas por área (financeiro, gestão, conta, sistema, CRUD)
public/
  index.html              aplicação (SPA)
  js/                     uma página por módulo (dashboard, financeiro, cobranças…)
  styles.css, premium.css, ultra.css   visual em camadas
demo/                     gerador do condomínio fictício
tests/                    testes automatizados
```

## Autor

Desenvolvido por Yan pablo machado costa.

## Licença

Distribuído sob a licença MIT. Veja o arquivo [LICENSE](LICENSE).
