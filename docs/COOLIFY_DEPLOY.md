# Preparação para Coolify

A branch `coolify/prep` adiciona uma stack de produção em `compose.coolify.yaml`. Ela contém interface estática com Nginx, API ASP.NET, PostgreSQL com volume persistente e tarefas de manutenção separadas para migration e bootstrap.

## Coolify

1. No recurso existente, use a branch `coolify/prep` e o arquivo `/compose.coolify.yaml`.
2. Gere uma senha aleatória longa, somente com letras e números, e defina `POSTGRES_PASSWORD` como secret no Coolify. Não use o valor de exemplo nem publique a porta 5432.
3. Configure um domínio HTTPS no serviço `web`, porta interna 80. Deixe `api`, `db`, `migrate` e `bootstrap` sem domínio público.
4. Faça o build e deploy inicial sem compartilhar o endereço com usuários. O volume `van_escolar_pg` mantém os dados do PostgreSQL entre deploys.

## Primeiro provisionamento

A migration inicial é criada por uma GitHub Action nesta branch e submetida como commit à própria branch. Confirme que o commit da migration existe antes do deploy.

Com a stack no ar, faça backup do banco vazio e execute a tarefa `migrate` com o perfil `maintenance` uma única vez. Depois, defina temporariamente `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (mínimo 12 caracteres) e `BOOTSTRAP_OPERATION_NAME` como secrets/variáveis de runtime, execute a tarefa `bootstrap` com o perfil `maintenance` uma única vez e remova os valores de bootstrap do Coolify. O bootstrap só pode ser executado uma vez por operação.

Não execute `migrate` em cada inicialização da API. Antes de migrations futuras, faça backup e revise o SQL gerado. Ative backups diários em armazenamento fora do servidor e teste a restauração antes de inserir dados reais.

## Verificação antes de uso real

O README do projeto informa que este piloto ainda não foi homologado. Antes de cadastrar alunos ou responsáveis, valide login, cookies seguros e CSRF através do domínio HTTPS, isolamento entre operações, concorrência de pagamentos e recuperação de backup. Não use dados reais de crianças enquanto esses controles não forem revisados.
