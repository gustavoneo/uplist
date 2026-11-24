# Conferência do espaço entre os cartões

## Regra e escopo
Os cartões de Configurações devem ficar próximos, sem um vazio causado pela altura do cartão ao lado. O pedido original é a tela de Configurações/Pagamentos e loja; não modifica a disposição de históricos, comparações ou conexões de painéis.

## Lugares lidos nesta conferência
| Lugar | Resultado da leitura |
| --- | --- |
| Configurações Owner: Mercado Pago, loja, ntfy, créditos, fornecedor e recursos (`owner.configuracoes.tsx`) | Todos agora ficam em duas pilhas independentes, com espaçamento de 16px. A altura dos créditos/fornecedor não empurra loja/ntfy. No celular, as pilhas aparecem uma após a outra. |
| Cartões `GerenciaTokenCard`, `NtfyCard` e editor `CreditPricingEditor` | Altura pelo próprio conteúdo; formulários, faixas adicionais e respostas não têm altura fixa nem espaçamento distribuído. O crescimento fica na própria pilha. Nenhuma alteração necessária. |
| Entrada Owner (`owner.tsx`), área da página (`AppShell.tsx`) e estilos Owner/shared dashboard (`styles.css`) | O conteúdo usa fluxo normal; a altura da barra lateral não distribui espaço entre os cartões. Nenhuma alteração necessária. |
| Configurações do app (`master.tsx`, aba settings) | Ponte Office, renovação, tipos de painel e áreas são seções sequenciais, sem grade compartilhada de cartões. Nenhuma alteração necessária. |
| Configurações da revenda (`revenda.tsx`, aba settings) | WhatsApp, mensagens e Pix são seções sequenciais (`space-y-5`); nenhuma linha compartilhada empurra a seção seguinte. |
| `MasterWhatsappSettings` | Formulário em fluxo normal, sem alturas impostas entre seções. |
| `WhatsappMessageSettings` | Grade de campos equivalentes; não é a grade de cartões de configurações. Textareas redimensionadas manualmente podem alterar a altura da linha; não mudou nesta correção. |
| `MasterPixSettings` | Três planos em uma única linha comparativa no computador e fluxo normal no celular. Não há outra linha de cartões abaixo aguardando um cartão maior. |
| Rede de revenda (`OwnerResellersPage.tsx`, estrutura das abas) | Diretórios/tabelas e movimentações, não uma segunda cópia da tela de Configurações. |
| Painéis (`paineis.tsx`, grade de conexões) | Grade convencional com início alinhado: cartões com alturas diferentes podem deixar espaço antes da próxima linha. Fora do pedido original; expansão da alteração depende da escolha do usuário. |
| Vendas (`ActivationSaleOrders.tsx`, grade de vendas) | Grade convencional com início alinhado: detalhes variáveis podem deixar espaço antes da próxima linha. Fora do pedido original; não alterados pagamentos nem registros. |
| Pedidos do fornecedor (`GerenciaActivationOrders.tsx`, grade localizada na busca) | Grade convencional que pode igualar a altura de cartões da mesma linha. Não exercida nem integralmente lida nesta conferência; fora do pedido original. |
| Indicadores/comparações Owner e barras de navegação (busca em `OwnerOverview.tsx`, `OwnerTabs.tsx`, estilos compartilhados) | Grades comparativas/de navegação, não empilhamento de configurações. Não houve alteração. |

## Processos em segundo plano e banco
Esta regra pertence à disposição visual, não à geração de dados. Não há alteração necessária em notificações ntfy, cobrança Pix, testes/conexões, backups, funções de banco ou permissões. Esses processos não foram executados nem auditados funcionalmente nesta conferência; nenhum registro, segredo, configuração, preço ou pedido existente foi alterado.

## Verificação e limites
- Build mais recente disponível: OK.
- Verificação isolada da disposição com cartão vizinho maior: 1280, 390 e 320px; os dois espaços entre os cartões da primeira pilha medem 16px, sem excesso de largura. Captura de computador inspecionada na etapa anterior.
- A verificação isolada usa conteúdo de exemplo temporário fora do projeto, não é a tela real autenticada.
- Entrada real `/owner/configuracoes` redireciona para `/auth`; falta conferir a tela com os dados da conta Owner. Não houve contorno da autorização.
- Não foi identificada outra violação do empilhamento nas telas de configurações lidas. Grades de outros tipos listadas acima permanecem fora do escopo.