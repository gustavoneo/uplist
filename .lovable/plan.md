# Painel Master do UpList

## Resultado
Um painel administrativo dentro do UpList, visível e acessível somente à sua conta Master. Usuários comuns continuam nas áreas atuais. As assinaturas permanecem sob gestão do painel da Forgent.

## Áreas do painel
- **Visão geral:** quantidade de contas, clientes, TVs e playlists, sem expor senhas, códigos de verificação ou endereços privados de playlists.
- **Contas:** pesquisa e consulta das contas cadastradas, data de cadastro e situação da confirmação do WhatsApp. Não alterar assinaturas nem excluir contas nesta primeira entrega.
- **Comunicados:** criar, editar, publicar e retirar avisos gerais com registro de autoria; manter separado o comunicado de primeiro acesso já existente.
- **Configurações:** controlar a disponibilidade das áreas comuns por interruptores, sem permitir que configurações liberem áreas Master para usuários comuns. Preservar dados quando uma área estiver desativada.
- **Segurança e histórico:** registrar alterações administrativas com autor, data e ação, sem armazenar senhas, chaves ou códigos de WhatsApp.
- **Assinaturas:** apenas um acesso ao painel oficial da Forgent, sem duplicar cobrança ou provisionamento.

## Proteção de acesso
- A primeira ativação depende de identificar e verificar qual conta do aplicativo é a sua. Não escolher automaticamente uma conta cadastrada nem usar apenas um e-mail digitado para conceder poderes.
- Nenhum usuário poderá promover a própria conta, e o painel não oferecerá criação de outros Masters.
- Ocultar o menu é apenas apresentação: cada consulta e alteração administrativa verifica a permissão novamente no servidor.
- Preservar as verificações atuais de acesso e assinatura; não criar um atalho que contorne a Central.

## Página falsa e bloqueios
Não incluir formulário falso para capturar senhas nem bloquear IPs automaticamente. Digitar uma senha errada ou visitar um endereço não comprova invasão, e várias pessoas podem compartilhar um IP.

O subdomínio `admin.uplist.site` não será conectado nesta entrega. Esconder o endereço real não substitui as permissões do painel.

## Detalhes técnicos
- Manter funções administrativas em `src/lib/*.functions.ts`, com autenticação e autorização server-side em cada operação.
- Criar uma tabela de papéis protegida e limitar o papel Master a uma única conta. Concessão inicial por operação administrativa controlada, sem endpoint público de promoção.
- Usar uma página nomeada dentro do conjunto autenticado existente, mantendo o menu atual e colocando o acesso Master separado das áreas comuns.
- Criar armazenamento próprio para comunicados, configurações e auditoria, com permissões explícitas, RLS e escrita administrativa restrita.
- Para visões globais que exigem acesso privilegiado, carregar o cliente privilegiado somente dentro do handler após verificar o papel pelo cliente autenticado; retornar apenas campos necessários.
- Não ler conteúdo sensível de clientes, playlists ou backups para montar estatísticas.

## Validação
- Testar que contas comuns não conseguem consultar ou alterar informações administrativas, inclusive chamando diretamente as funções.
- Testar que não é possível atribuir o papel Master pelo navegador e que só uma conta pode tê-lo.
- Validar publicação e retirada de um aviso, salvamento de configurações e leitura do respectivo histórico.
- Conferir o painel em computador e celular com conta Master autorizada e testar a recusa com conta comum.

## Observação sobre o erro informado
O projeto não contém `src/App.tsx` nem `applyAttachedRequirements`. Não adicionar uma propriedade fictícia ao navegador; a solicitação real está no anexo.