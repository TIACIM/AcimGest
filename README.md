# ACIM | 4 Pilares da Execução

Aplicação Next.js para planejar, executar e acompanhar objetivos institucionais. O sistema usa TypeScript no frontend e no backend, PostgreSQL via Neon, Drizzle ORM e deploy integrado à Vercel. Há também um cliente MongoDB de servidor configurável para preparar integração com MongoDB; as rotas e o modelo de dados atuais ainda usam PostgreSQL.

## Arquitetura

- `src/app`: telas App Router, layouts, Server Actions e Route Handlers JSON.
- `src/components`: navegação e componentes compartilhados.
- `src/features`: módulos dos pilares, administração, processos e relatórios.
- `src/server`: autenticação/autorização, validação, regras e auditoria.
- `src/db/schema.ts`: modelo PostgreSQL e relações.
- `src/db/mongodb.ts`: cliente MongoDB opcional, configurado por variáveis de ambiente.
- `drizzle/`: migrações SQL versionadas.
- `scripts/export_legacy_sqlite.py`: exportação somente leitura do banco antigo.
- `scripts/import-legacy.ts`: importação transacional dos dados exportados para PostgreSQL.

O navegador acessa apenas endpoints autenticados. As permissões são verificadas no servidor por perfil e vínculo de departamento. A conexão Neon usa o driver serverless com pool reutilizável; não há estado de sessão essencial em memória.

## Módulos

- Pilar 1: objetivos, SMART, reuniões e confirmação de entendimento.
- Pilar 2: metas, atividades, 5W2H, dependências e revisões trimestrais.
- Pilar 3: agenda, prioridades do dia, tarefas recorrentes e combinados de comunicação.
- Pilar 4: indicadores e seus valores, revisões semanais, planos de ação, feedback S-C-I e reconhecimentos.
- Processos: oito etapas iniciais editáveis, etapas adicionais, histórico versionado e publicação.
- Visão executiva: mapa semanal e relatório imprimível com filtros de semana e departamento.
- Administração: usuários, vínculos, departamentos e ciclos.
- Anexos: Vercel Blob privado, associado a um registro e sujeito ao escopo do departamento.

Os dados são compartilhados entre módulos. A ausência de registro não vira zero, atividade concluída não é tratada como meta atingida e valores de indicadores mantêm suas unidades. Até três objetivos aprovados/ativos por departamento e ciclo são garantidos também no banco.

## Requisitos locais

- Node.js 24 ou superior.
- npm.
- Projeto Neon PostgreSQL para fluxos que consultam ou gravam dados.
- Vercel Blob opcional para anexos.

```bash
npm ci
cp .env.example .env.local
```

Preencha `DATABASE_URL` com a URL pooled do Neon e `AUTH_SECRET` com um segredo aleatório. Para migrações, é preferível configurar `DATABASE_URL_UNPOOLED` com a URL direta do Neon. Para preparar uma conexão MongoDB, configure `MONGODB_URI` e, opcionalmente, `MONGODB_DB`. O cliente MongoDB fica disponível em `src/db/mongodb.ts`, mas ainda não substitui o PostgreSQL usado pela aplicação. O projeto não inclui credenciais nem um banco local de produção.

```bash
npm run db:generate
npm run db:migrate
npm run db:seed-admin
npm run dev
```

Para criar o primeiro administrador, defina temporariamente `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` no ambiente do comando `npm run db:seed-admin`. A senha exige 12 caracteres. O script não mostra nem grava a senha em logs. Depois, remova essas variáveis. O endpoint não cria um administrador padrão.

## Ambiente

| Variável | Uso |
| --- | --- |
| `AUTH_SECRET` | Assinatura e criptografia das sessões Auth.js. |
| `DATABASE_URL` | Conexão Neon pooled em runtime. |
| `DATABASE_URL_UNPOOLED` | Conexão direta opcional para migrações. |
| `MONGODB_URI` | URI privada do MongoDB Atlas ou de uma instância MongoDB. O cliente é aberto sob demanda por `getMongoDb()` em código de servidor. |
| `MONGODB_DB` | Nome do banco MongoDB; opcional quando a URI já inclui o nome. |
| `BLOB_READ_WRITE_TOKEN` | Token do armazenamento Blob privado; anexos retornam indisponível se ausente. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Seed inicial pontual, somente no processo de criação do administrador. |

## Migração do sistema anterior

O banco SQLite original e uma cópia de segurança foram mantidos no ambiente local; nenhum dado foi removido. A cópia precisa ser guardada fora do repositório e incluída no procedimento institucional de backup.

Para migrar, primeiro configure o banco PostgreSQL e aplique as migrações. Em seguida, exporte a cópia SQLite para um arquivo privado e importe-o:

```bash
python3 scripts/export_legacy_sqlite.py /caminho/para/backup.sqlite3 /tmp/acim-legacy-export.json
npm run db:import-legacy -- /tmp/acim-legacy-export.json
```

O exportador é uma ferramenta temporária e somente leitura; não é parte do backend publicado. As senhas PBKDF2 existentes são preservadas no formato compatível. Sessões antigas são descartadas para exigir novo login. O importador executa a carga em uma transação e rejeita falhas; compare os totais e referências antes de encerrar a guarda do backup. Não execute sobre dados de destino sem revisar a estratégia de duplicidade.

## Vercel

1. Conecte o repositório Git à Vercel e escolha Next.js como framework.
2. Adicione uma integração Neon pelo Marketplace.
3. Configure `AUTH_SECRET` e, quando for usar anexos, conecte Blob privado.
4. Aplique `npm run db:migrate` em um ambiente de implantação controlado antes de disponibilizar o app.
5. Configure `npm run db:seed-admin` uma única vez para criar o administrador inicial.
6. Use Preview Deployments para validar com um banco de preview separado; Production exige revisão institucional.

O build não precisa conectar ao banco. O runtime precisa de `DATABASE_URL`. Migrações não são executadas automaticamente durante o build para evitar alterar um banco de produção por acidente.

## Verificações

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Testes de integração com PostgreSQL, autorização entre perfis e fluxo de anexos precisam de um ambiente Neon/Blob de preview. Não execute esses testes contra produção.

## Backup e privacidade

Configure retenção e backups automáticos no provedor PostgreSQL e teste restauração em um banco separado. Vercel Blob precisa de política de retenção própria. Restrinja secrets aos ambientes que precisam deles, rotacione credenciais e defina com a ACIM retenção, acesso e resposta a incidentes. Feedback individual é excluído dos relatórios executivos.

## Limitações de configuração

O repositório contém a implementação e as migrações, mas ainda precisa ser ligado a uma conta Vercel, um projeto Neon e, para anexos, Blob. Recuperação de senha por e-mail e integração de calendário/email externo dependem de provedores e políticas institucionais ainda não configuradas. A exportação PDF usa a impressão do navegador.
