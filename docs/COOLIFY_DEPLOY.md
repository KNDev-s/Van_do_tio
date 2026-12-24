# Preparação para Coolify

`compose.coolify.yaml` sobe a interface (Nginx), a API ASP.NET e uma tarefa `setup` que roda a cada deploy. O PostgreSQL é um recurso standalone do Coolify, separado da stack.

## Recursos do Coolify

1. Crie PostgreSQL standalone no mesmo projeto, ambiente, servidor e destino de rede da aplicação. Use PostgreSQL 17 para manter a mesma versão do compose original e defina o banco inicial como `vanescolar`.
2. Inicie o banco e aguarde o estado saudável. Mantenha a rede privada, sem publicar a porta 5432.
3. Copie o Postgres URL (internal) do recurso e salve-o como variável secreta `DATABASE_URL` no app. O valor é lido diretamente pelo ASP.NET e usado pela API e pelo `setup`.
4. No app Compose, habilite **Connect To Predefined Network** para que a stack alcance o banco na rede `coolify`. A app e o banco precisam compartilhar o mesmo servidor e destino.
5. Mantenha `/compose.coolify.yaml` como arquivo de Compose. Configure um domínio HTTPS somente para o serviço `web`, na porta interna 80. Não atribua domínio a `van-api` ou `setup`.
6. Ative backups agendados do PostgreSQL no Coolify, prefira armazenamento fora do servidor e teste uma restauração antes de inserir dados reais.

## Primeiro provisionamento

1. Defina `DATABASE_URL`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (mínimo 12 caracteres, com maiúscula, minúscula, número e símbolo) e, opcionalmente, `BOOTSTRAP_OPERATION_NAME`.
2. Faça o deploy. O `setup` aplica as migrations e cria o proprietário.
3. Entre no app e depois apague as variáveis `BOOTSTRAP_*`.

O `setup` aplica migrations pendentes automaticamente. Isso é adequado ao ambiente de teste; antes de usar dados reais, faça backup e revise o SQL de cada migration nova antes do deploy.

## Criar o acesso de um cliente

Entre com o primeiro acesso (o criado no deploy), abra **Clientes** > **Novo cliente** e preencha nome da operação, e-mail e senha. Só esse primeiro acesso vê a tela.

Alternativa pelo servidor: no Coolify, abra o app > Terminal, escolha o contêiner `van-api` e execute:

```
dotnet VanEscolar.Api.dll --add-owner
```

Informe e-mail, nome da operação e senha. Cada acesso tem seus próprios dados.

## Verificação antes de uso real

O README do projeto informa que este piloto ainda não foi homologado. Antes de cadastrar alunos ou responsáveis, valide login, cookies seguros e CSRF através do domínio HTTPS, isolamento entre operações, concorrência de pagamentos e recuperação de backup. Não use dados reais de crianças enquanto esses controles não forem revisados.
