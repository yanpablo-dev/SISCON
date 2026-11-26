# SISCON — Sistema de Gestão de Condomínios

Servidor local para a rede interna do escritório. O banco de dados começa **vazio**: nenhum condomínio, unidade, morador ou lançamento.

## Como iniciar

1. Dê dois cliques em `iniciar-siscon.bat`.
2. A janela mostra os endereços de acesso, por exemplo:
   - Neste computador: `http://localhost:3000`
   - Na rede interna: `http://192.168.0.10:3000` ← envie este endereço aos funcionários
3. Na primeira vez, o Windows pode perguntar se permite o acesso pela rede: marque **Redes privadas** e clique em **Permitir**.
4. Mantenha a janela aberta enquanto o sistema estiver em uso.

> O Node.js portátil fica em `runtime/node.exe` (não precisa instalar nada). Em outro computador, copie a pasta inteira.

## Primeiro acesso

| E-mail | Senha inicial |
|---|---|
| admin@siscon.local | admin123 |

Troque a senha logo no primeiro acesso (o sistema avisa). Depois, em **Configurações › Usuários e permissões**, crie um usuário para cada funcionário.

## Criar usuários e senhas

**Pelo sistema (recomendado):** Configurações › Usuários e permissões › **Novo usuário**. Digite o nome e o login é sugerido automaticamente (ex.: "José da Silva Pereira" → `jose.pereira@siscon.local`). A senha forte é gerada sozinha (botão "Gerar senha forte" gera outra). Ao criar, aparece a tela **Dados de acesso** para copiar ou imprimir e entregar ao funcionário. Para redefinir a senha de alguém: botão de editar › "Gerar senha forte".

**Funcionário esqueceu a senha:** na tela de login, ele clica em **Esqueceu a senha?** e informa o e-mail. O pedido aparece para o administrador nas notificações e em Configurações › Usuários (“Pediu nova senha”). O administrador clica em **Redefinir senha** (a senha forte já vem gerada), entrega os dados de acesso e o funcionário troca a senha no primeiro acesso. Confirme que o pedido é mesmo da pessoa; se não for, use **Dispensar**. Enquanto o e-mail não estiver configurado, nada é enviado automaticamente. O ícone de olho nos campos de senha mostra o que foi digitado.

**Administrador esqueceu a senha (sem entrar no sistema):** feche a janela do servidor e dê dois cliques em `criar-usuario.bat`. Ele permite:
1. Criar novo usuário (login e senha gerados automaticamente)
2. Redefinir a senha de um usuário existente (inclusive o administrador)
3. Listar usuários

Antes de alterar, ele guarda uma cópia do banco em `data/siscon-db.json.antes-criar-usuario`.

### Perfis

| Perfil | O que pode fazer |
|---|---|
| Administrador | Tudo, inclusive usuários e condomínios |
| Síndico | Unidades, moradores, ocorrências, reservas (aprova), avisos; vê o financeiro |
| Financeiro | Taxas, cobranças, receitas, despesas, conciliação, contas bancárias |
| Porteiro / funcionário | Ocorrências e reservas; não vê dados financeiros nem CPF completo |
| Consulta | Vê tudo, não altera nada |

As permissões são verificadas **no servidor**, não apenas escondendo botões.

## Ordem sugerida de implantação

O painel mostra um checklist "Primeiros passos":

1. Cadastrar o condomínio
2. Contas bancárias (Financeiro › Contas bancárias) com o saldo inicial
3. Composição da taxa, multa e juros (Financeiro › Composição da taxa)
4. Unidades e moradores (há importação CSV de moradores)
5. Espaços comuns (Reservas › Espaços)
6. Gerar as cobranças do mês (Boletos e cobranças › Gerar em lote)

## Interface (visual e atalhos)

- **Pesquisa global:** `Ctrl + K` em qualquer tela (ou o campo “Pesquisar no SISCON” no topo). Encontra módulos, ações rápidas, unidades, cobranças, despesas, receitas, fornecedores, contratos, ocorrências, documentos e equipamentos. Use ↑ ↓ e Enter. As últimas pesquisas ficam salvas neste navegador.
- **Configurações rápidas** (engrenagem no topo): tema claro/escuro, menu lateral recolhido/expandido e animações completas/reduzidas. Ficam salvas neste navegador. Se o Windows estiver com “reduzir animações”, o SISCON respeita.
- **Central de notificações** (sino): filtra por não lidas e categoria, marca como lida e abre o registro relacionado.
- **Dashboard:** indicadores do mês com minigráfico dos últimos meses (clique no cartão para abrir o módulo; “?” explica o cálculo) e o **índice de saúde financeira** (0 a 100, calculado dos registros; não é parecer contábil).
- **Visão analítica:** receitas x despesas, saldo mensal, fluxo projetado, despesas por categoria, inadimplência, arrecadação e comparativo entre meses, além da central de inteligência financeira. Tudo vem identificado como **dado efetivo**, **estimativa** ou **sugestão**.
- **Auditoria:** linha do tempo das operações registradas, com filtro por área e por usuário.
- O visual fica em `public/ultra.css` (sobre `premium.css` e `styles.css`). Para voltar ao visual anterior, há uma cópia em `_backup-antes-redesign-ultra-2026-11-16`.

## Módulos de administração e análise

- **Orçamento anual** (Financeiro): orçamento mensal por categoria de despesa e receita, com "Distribuir" (divide o valor anual por 12) e "Copiar realizado do ano anterior". A aba *Previsto x realizado* mostra o desvio por categoria (vermelho acima de 10%).
- **Fornecedores e contratos**: cadastro de fornecedores (CNPJ validado), contratos com aprovação, e **cotações**. Cada proposta precisa ser de um fornecedor diferente; aprovar uma proposta mais cara exige justificativa; da cotação aprovada sai o contrato.
- **Manutenção**: equipamentos, planos preventivos (o calendário projeta as próximas execuções) e ordens de serviço numeradas (OS-0001…).
- **Documentos**: atas, convenção, contratos, notas, laudos, com categorias.
- **SISCON Inteligência**: análises automáticas calculadas dos registros (aumentos incomuns de despesa, pendências prioritárias). O assistente de perguntas usa a IA Claude (Anthropic) e só funciona com a chave configurada em `iniciar-siscon.bat` (`SISCON_IA_CHAVE`). Sem a chave, o sistema avisa que não está configurado.

### Perfis adicionais

| Perfil | O que pode fazer |
|---|---|
| Assistente administrativo | Unidades, moradores, ocorrências, reservas, documentos, fornecedores, cotações e manutenção; vê o financeiro (exceto extrato); não aprova |
| Manutenção | Ocorrências, equipamentos, planos e ordens de serviço; não vê dados financeiros |

Contratos, cotações e reservas são aprovados por Administrador ou Síndico. O perfil "Porteiro / funcionário" continua funcionando para usuários antigos.

## Cadastro do condomínio, CEP e certificado digital

- Todos os dados do condomínio são obrigatórios (CNPJ com dígitos verificadores conferidos).
- **CEP automático:** ao digitar o CEP, endereço, bairro, cidade e estado vêm da base dos Correios (consulta pelo ViaCEP; exige internet no computador servidor). O “nº” já fica selecionado para você digitar o número. Vale também no cadastro de fornecedores.
- **Certificado digital A1 (.pfx/.p12):** enviado no cadastro ou na edição do condomínio (somente administrador). O sistema confere a senha, lê titular, CNPJ e validade, recusa certificado vencido ou de outro CNPJ e avisa 30 dias antes de vencer. O arquivo e a senha ficam **criptografados** em `data/certificados/` e nunca são mostrados de volta.
- **Importante:** a chave que abre os certificados fica em `data/.chave-certificados`. Guarde-a junto com a pasta `data` nos backups — sem ela, o certificado precisa ser enviado de novo.
- O `iniciar-siscon.bat` inicia o servidor com `--openssl-legacy-provider`, para aceitar certificados de certificadoras que ainda usam criptografia antiga.

## Importar planilhas e PDFs

Em **Configurações › Importação**:

- **Planilhas** (Excel .xlsx/.xls, LibreOffice .ods ou CSV) de unidades, moradores, despesas, receitas e extrato bancário. Baixe a planilha modelo, ou use a sua: as colunas são reconhecidas pelo nome e você pode ajustar. Antes de gravar, o sistema valida tudo (datas, valores, CPF, unidade existente, duplicidade) e mostra cada linha. Linhas com problema são ignoradas e podem ser baixadas numa lista.
- **Extrato bancário em PDF**: o sistema lê data, histórico e valor de cada movimentação (débitos ficam negativos, linhas de saldo são ignoradas). Confira antes de importar. Importar o mesmo extrato de novo não duplica nada. PDFs digitalizados (imagem) não têm texto e não podem ser lidos.
- **Documentos em PDF**: atas, convenção, regimento, contratos, apólices etc., para consulta e download.

Importe nesta ordem: unidades, depois moradores (que precisam das unidades), depois o restante. Ler Excel e PDF exige internet no computador de quem está importando; CSV funciona sem internet.

## Onde ficam os dados

- `data/siscon-db.json`: banco de dados
- `data/anexos/`: notas fiscais, comprovantes e fotos

- `data/backups/`: cópia automática diária do banco (mantém os últimos 30 dias)

**Mesmo com a cópia diária, guarde a pasta `data` fora deste computador regularmente** (por exemplo em `Z:\Siscon Projeto`). O administrador também pode baixar uma cópia em Configurações › Sistema e backup.
Para recomeçar do zero, feche o servidor e apague `data/siscon-db.json`.

## Regras de cálculo

- **Saldo em caixa** = saldos iniciais das contas + receitas recebidas − despesas pagas.
- **A receber** = principal em aberto das cobranças emitidas (o "atualizado" inclui multa e juros).
- **Inadimplência (%)** = unidades com cobrança vencida e não quitada ÷ unidades cadastradas.
- **Multa**: única, até 2% (limite do Código Civil, art. 1.336). **Juros**: % ao mês, pro rata dia, sobre o principal em aberto.
- Pagamentos quitam primeiro os encargos e depois o principal. Pagamentos parciais reduzem o saldo.
- Cancelamentos e estornos **não apagam** o histórico. Valores são armazenados em centavos.
- Cobrança duplicada (mesma unidade, competência e tipo) é bloqueada, salvo autorização com justificativa.

## Integrações (ainda não configuradas)

O sistema **não simula** boleto registrado, Pix liquidado, e-mail ou WhatsApp enviados. Sem integração, você gera PDFs e planilhas, copia mensagens ou abre o e-mail/WhatsApp para enviar manualmente.

Para ativar, contrate o provedor, preencha as variáveis em `iniciar-siscon.bat` e implemente o adaptador em `lib/integracoes.js`. A situação de cada uma aparece em **Configurações › Integrações**.

| Integração | O que falta para ativar |
|---|---|
| Boletos registrados (banco/provedor) | Contratar um provedor de cobrança; preencher `SISCON_PAGAMENTOS_PROVEDOR` e `SISCON_PAGAMENTOS_TOKEN`; escrever o adaptador `registrarBoleto` |
| Pix com confirmação automática | Além do acima, `SISCON_PAGAMENTOS_WEBHOOK_SEGREDO`, adaptadores `gerarPix` e `processarWebhook`, e o servidor acessível pelo provedor no endereço `/api/webhooks/pagamentos` (exige publicar o SISCON com HTTPS — hoje ele só roda na rede interna) |
| E-mail | Servidor SMTP: `SISCON_SMTP_HOST`, `SISCON_SMTP_USUARIO`, `SISCON_SMTP_SENHA` e o adaptador de envio |
| WhatsApp | Conta na API oficial do WhatsApp Business: `SISCON_WHATSAPP_TOKEN` e o adaptador de envio |
| SISCON Inteligência (IA) | **Pronta**, só falta a chave: crie uma chave de API em console.anthropic.com e preencha `SISCON_IA_CHAVE`. Modelo padrão: Claude Opus 5.5 (`SISCON_IA_MODELO` para trocar). Cada pergunta tem custo de uso na conta da Anthropic. A IA recebe apenas números agregados do condomínio (sem nome, CPF ou contato de moradores) e não executa nenhuma operação. |

Até a configuração, qualquer chamada a uma integração responde “não configurada”: nenhum pagamento é dado como recebido e nenhuma mensagem é marcada como enviada.

## Limitações

- Banco em arquivo JSON: bom para um escritório com poucos usuários simultâneos. Para muitos acessos ou acesso pela internet, migre para PostgreSQL/Supabase e publique com HTTPS.
- Acesso por HTTP simples: use só na rede interna, não exponha a porta 3000 na internet.
- "PDF" usa a janela de impressão do navegador (escolha "Salvar como PDF").

## Estrutura

```
server.js              servidor HTTP, API, login, permissões
lib/calc.js            regras de cálculo (compartilhadas com o navegador)
lib/seed.js            estrutura inicial do banco (vazio) e usuário admin
lib/integracoes.js     camada de integração com provedores externos
public/                interface (HTML, CSS e módulos JS)
data/                  banco de dados e anexos (criado na primeira execução)
runtime/node.exe       Node.js portátil
```

## Para quem for manter o sistema

O código do servidor fica dividido em `lib/servidor/`:

| Arquivo | Conteúdo |
|---|---|
| `server.js` | Liga o servidor HTTP e entrega as telas |
| `lib/servidor/config.js` | Porta, pastas e data de hoje |
| `lib/servidor/banco.js` | Leitura e gravação do banco, backups e auditoria |
| `lib/servidor/perfis.js` | Perfis e permissões |
| `lib/servidor/validacoes.js` | Validações de cada cadastro (CPF, CNPJ, datas, valores) |
| `lib/servidor/regras.js` | Cobranças em lote, pagamentos, estornos e dados visíveis por perfil |
| `lib/servidor/api.js` | Login e encaminhamento das rotas |
| `lib/servidor/rotas/` | Rotas da API por assunto (conta, financeiro, gestão, sistema, cadastros) |

**Testes automáticos:** dê dois cliques em `testar.bat` antes e depois de qualquer alteração. Os testes usam um servidor e um banco temporários; o banco real (`data/`) nunca é tocado.

**Histórico de versões:** a pasta está no git. A pasta `data/` fica fora do histórico, porque tem os dados reais dos condomínios.
