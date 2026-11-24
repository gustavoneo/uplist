# Revisão dos atalhos Owner

Regra: um atalho deve abrir a seção anunciada, não a visão geral por falta da seção no endereço.

## Locais conferidos por leitura do código
- Pagamentos e loja: `owner.configuracoes.tsx` agora envia `section=settings` em “Abrir controle de recursos”. O destino contém configurações globais de áreas, tipos de painel e renovação. Conforme.
- Menu Owner de computador, menu recolhido e menu de celular: todos usam `OwnerTabs.tsx`; cada uma das seis opções envia sua própria seção. Ativar Apps, Pagamentos e loja e Rede de revenda usam seus respectivos endereços. Conforme.
- Resumo Owner: `OwnerOverview.tsx` envia Análises de uso para `usage`, Ver contas e permissões individuais para `accounts`, e comunicados para `notices`. Conforme.
- Destino Owner: `master.tsx` lê a seção validada do endereço e seleciona o conteúdo correspondente; `owner-navigation.ts` reconhece todas as seis seções usadas pelos atalhos. Conforme.
- Controle individual: `MasterInsights.tsx` é renderizado dentro de Contas e permissões; os atalhos de permissões individuais apontam para essa seção. Conforme.
- Menu geral UpLIST: `AppShell.tsx` anuncia “Painel Owner” e aponta para sua entrada geral. Não anuncia uma seção específica. Conforme.
- Retorno da Rede de revenda: `ResaleNetworkShell.tsx` anuncia “Voltar ao Painel Owner” e aponta para a entrada geral. Conforme.
- Endereço legado `/owner`: `owner.index.tsx` redireciona para a entrada geral, sem anunciar uma seção específica. Conforme.

Não foram encontradas outras violações entre os atalhos para o painel Owner. Esta regra de destino de navegação não é executada por tarefas em segundo plano nem funções do banco; nenhuma alteração nessas operações é necessária.

## Limites
Conferência feita por leitura do código, não por uso autenticado. A tentativa de abrir uma sessão própria falhou porque a conta do solicitante não corresponde a uma conta de acesso do app. A conferência na conta Owner continua pendente. O último registro da prévia após a correção indica build OK.

Permissões, valores, configurações e registros pagos, enviados ou encerrados permanecem inalterados.