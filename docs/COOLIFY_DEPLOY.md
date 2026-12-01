# Preparação para Coolify

A branch `coolify/managed-postgres` mantém a interface estática com Nginx, a API ASP.NET e as tarefas de manutenção em `compose.coolify.yaml`. O PostgreSQL é um recurso standalone do Coolify, separado da stack da aplicação.

## Recursos do Coolify

1. Crie PostgreSQL standalone no mesmo projeto, ambiente, servidor e destino de rede da aplicação. Use PostgreSQL 17 para manter a mesma versão do compose original e defina o banco inicial como `vanescolar`.
2. Inicie o banco e aguarde o estado saudável. Mantenha a rede privada, sem publicar a porta 5432.
3. Copie o Postgres URL (internal) do recurso e salve-o como variável secreta `DATABASE_URL` no app. O valor é lido diretamente pelo ASP.NET e usado para a API, migrations e bootstrap.
4. No app Compose, habilite **Connect To Predefined Network** para que a stack alcance o banco na rede `coolify`. A app e o banco precisam compartilhar o mesmo servidor e destino.
5. Mantenha `/compose.coolify.yaml` como arquivo de Compose. Configure um domínio HTTPS somente para o serviço `web`, na porta interna 80. Não atribua domínio a `api`, `migrate` ou `bootstrap`.
6. Ative backups agendados do PostgreSQL no Coolify, prefira armazenamento fora do servidor e teste uma restauração antes de inserir dados reais.

## Primeiro provisionamento

A migration inicial foi gerada pela GitHub Action e já está na branch de preparo. Confirme que o commit de migration está presente na branch que será implantada.

Com o banco saudável e `DATABASE_URL` configurada, faça o primeiro deploy privado. Depois execute a tarefa `migrate` com o perfil `maintenance` uma única vez. Defina temporariamente `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (mínimo 12 caracteres) e `BOOTSTRAP_OPERATION_NAME` como variáveis no Coolify, execute a tarefa `bootstrap` com o perfil `maintenance` uma única vez e remova os valores de bootstrap depois. O bootstrap só pode ser executado uma vez por operação.

Não execute `migrate` em cada inicialização da API. Antes de migrations futuras, faça backup e revise o SQL gerado.

## Verificação antes de uso real

O README do projeto informa que este piloto ainda não foi homologado. Antes de cadastrar alunos ou responsáveis, valide login, cookies seguros e CSRF através do domínio HTTPS, isolamento entre operações, concorrência de pagamentos e recuperação de backup. Não use dados reais de crianças enquanto esses controles não forem revisados.
