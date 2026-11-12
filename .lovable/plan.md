# Próxima etapa: segurança dos dados para crescer

## Objetivo
Continuar a preparação do UpList para atender mais clientes, começando por backups confiáveis da estrutura já migrada.

## O que será feito
1. **Backup atualizado:** nas contas migradas, montar o backup com Clientes e DNS Própria das tabelas atuais, incluindo os demais dados salvos da conta. Manter o formato aceito pela Central e pelos arquivos existentes.
2. **Proteção contra cópias incompletas:** se uma leitura falhar, registrar falha e não enviar um backup vazio como se estivesse correto. Ler todos os registros por páginas, sem depender do limite padrão de resultados.
3. **Restauração segura:** conferir que recuperar um backup continua mesclando listas por identificador, sem excluir os dados existentes, e atualiza a fonte usada pela conta.
4. **Validação:** testar contas antigas e migradas, falhas de leitura, listas grandes e isolamento entre contas. Verificar o envio e a recuperação pela tela com uma conta autorizada; qualquer dependência de acesso será informada.

## Limites desta etapa
- Não desativar a cópia antiga nem alterar assinaturas, permissões ou cadastro.
- Não prometer uma quantidade de clientes suportada sem medir o uso real.
- Não disparar backups de todas as contas como teste nem restaurar dados reais sem autorização.

## Detalhes técnicos
- Compartilhar um coletor server-side entre o backup manual e automático; respeitar `migrated_to_relational` por conta.
- Preservar `buildBackup`/`parseBackup`, os identificadores legados e o espelho em `user_store`; leitura relacional com erro não equivale a lista vazia.
- Verificar erros tanto na leitura quanto na gravação do status do backup.
- Inspecionar a rotina agendada antes de alterar seu contrato. Hoje o backup automático percorre todas as contas numa única chamada: identificar seu limite e deixar a divisão em lotes retomáveis como etapa seguinte, sem aumentar chamadas recorrentes nesta etapa.

## Etapa seguinte
Após validar os backups: tornar o backup automático retomável em lotes e evoluir Clientes para consultas e alterações pontuais, reduzindo o custo de regravar listas inteiras conforme as contas crescem.