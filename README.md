# NalaBoards

Painel que acompanha as mudanças nos **Work Items do Azure DevOps (Boards)**. De tempos em tempos ele consulta a API do Azure, compara com a sincronização anterior e guarda num banco local **quem mudou o quê, de qual valor para qual, e quando**. Com isso dá para ver a evolução das sprints sem depender de e-mails ou do histórico item por item.

O projeto inclui um **Azure DevOps simulado**, então dá para rodar tudo e testar sem conta no Azure e sem token.

![Dashboard com as mudanças das sprints](docs/screenshots/dashboard.png)

| Todas as mudanças, com filtros e ordenação | Detalhes do item, buscados ao vivo no Azure |
|---|---|
| ![Tela de mudanças](docs/screenshots/mudancas.png) | ![Detalhes do item](docs/screenshots/detalhes-do-item.png) |

As capturas usam o Azure DevOps simulado, com nomes e dados fictícios.

## Funcionalidades

- **Configuração** (`/config`): organização e PAT do Azure DevOps, com validação; seleção de projetos, times e sprints; campos monitorados (estado, responsável, horas restantes, esforço…); tipos de item (PBI, Task, Bug…); intervalo de sincronização.
- **Dashboard** (`/dashboard`): botão **Sync Now** com a hora da última e da próxima sincronização; total de mudanças, itens alterados, quem mais alterou e tipo de item mais ativo; gráficos de atividade no tempo e de mudanças por tipo.
- **Mudanças** (`/changes`): tabela com hora, item, time, sprint, campo, valor antigo → novo e autor, com filtros, ordenação e paginação.
- **Detalhes do item**: janela com descrição, critérios de aceite, pessoas, planejamento e histórico completo, buscados ao vivo no Azure.
- **Filtro global** de time e sprint no menu lateral, **logs do servidor em tempo real** e **tema claro/escuro**.
- **Sincronização automática** no intervalo configurado. Quando uma sincronização falha, por exemplo com token expirado, a próxima tentativa respeita o intervalo e o erro aparece no Sync Now.

## Stack

| Camada | Tecnologia |
|---|---|
| Front-end | React 18, Vite, TypeScript, Tailwind, componentes Radix (shadcn/ui), Recharts |
| Back-end | Node.js, Express, `node-cron` |
| Banco | SQLite via Prisma 7 (`better-sqlite3`) |
| Testes | Vitest + Supertest, contra o Azure DevOps simulado |

## Requisitos

- **Node.js 22** (LTS). O Node 26 ainda não funciona porque o módulo nativo `better-sqlite3` não compila nele.
- npm 10+

No macOS com Homebrew:

```bash
brew install node@22
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
```

## Rodando com o Azure DevOps simulado (sem conta no Azure)

```bash
npm install
npm run mock:setup   # cria o mock.db e já o configura para o Azure simulado
npm run dev:mock     # sobe Azure simulado + API + front-end
```

Abra http://localhost:5173/dashboard e clique em **Sync Now**.

| Serviço | Endereço |
|---|---|
| Front-end | http://localhost:5173 |
| API | http://localhost:3016 (`/api/health`) |
| Azure DevOps simulado | http://localhost:4010 (`/_mock/info`) |

Para gerar mudanças novas e ver a sincronização incremental funcionando:

```bash
curl -X POST "http://localhost:4010/_mock/tick?count=5"   # avança alguns itens de estado
```

Depois clique em **Sync Now** de novo. Para recomeçar do zero: `curl -X POST http://localhost:4010/_mock/reset`.

### Sobre o simulador (`mock-ado/`)

- Imita apenas os endpoints da API REST do Azure DevOps que o app usa: projetos, times, sprints, area paths dos times, consulta WIQL, detalhes dos itens e histórico de revisões.
- Tem a organização `nalalabs-demo`, o projeto `demo`, 3 times (Alfa, Beta e Gama) com 3 sprints cada e cerca de 90 itens com histórico. **Todos os nomes e dados são fictícios** e saem de uma semente fixa, então o resultado é sempre o mesmo.
- O PAT aceito é `mock-pat`. Qualquer outro recebe **401**, como o Azure real, o que serve para testar erros de credencial.

## Rodando com um Azure DevOps real

1. Crie um PAT no Azure DevOps com permissão de **leitura em Work Items** (*Work Items: Read*).
2. Prepare o banco e suba o app:
   ```bash
   cp .env.example .env
   npx prisma migrate deploy
   npm run dev
   ```
3. Abra http://localhost:5173/config, informe a organização e o PAT, valide e escolha projetos, times e sprints.
4. Vá ao `/dashboard` e clique em **Sync Now** para a primeira sincronização. As seguintes são automáticas.

O PAT fica salvo só no banco local e **nunca é enviado ao navegador**. Na tela de configuração, deixar o campo em branco mantém o token já salvo.

## Testes

```bash
npm test
```

Os testes sobem o Azure simulado numa porta livre e usam um banco temporário (`test.db`, apagado no fim). Eles cobrem:

- sincronização completa (itens, histórico, mapeamento de times, apenas campos monitorados);
- sincronização incremental, sem duplicar mudanças;
- valores `0` gravados como `0`, por exemplo horas restantes 1 → 0;
- erro de credencial devolvido ao usuário, e espera do intervalo antes de tentar de novo após uma falha;
- o PAT nunca aparece nas respostas da API;
- estatísticas do dashboard (mudanças por tipo e atividade por dia).
- montagem da consulta WIQL, com escape de aspas, mapeamento de area path para time e ordenação das mudanças.

O código passa no ESLint e na checagem de tipos do TypeScript em modo `strict` sem nenhum aviso (`npm run lint` e `npm run check`).

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | API + front-end, usando o `DATABASE_URL` do `.env` |
| `npm run dev:mock` | Azure simulado + API + front-end, usando o `mock.db` |
| `npm run mock:setup` | Cria ou migra o `mock.db` e grava a configuração do Azure simulado |
| `npm run mock:ado` | Só o Azure simulado (porta `MOCK_ADO_PORT`, padrão 4010) |
| `npm test` | Roda os testes |
| `npm run build` | Checagem de tipos + build de produção do front-end |
| `npm run lint` | ESLint |
| `npm run check` | Checagem de tipos (TypeScript) |

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | Arquivo SQLite |
| `PORT` | `3016` | Porta da API |
| `ADO_BASE_URL` | `https://dev.azure.com` | Endereço da API do Azure DevOps (o `dev:mock` aponta para o simulador) |
| `MOCK_ADO_PORT` | `4010` | Porta do Azure simulado |

## Estrutura

```
api/
  routes/       rotas Express (config, ado, data, polling, auth, logs)
  services/     cliente da API do Azure (ado.ts), sincronização (polling.ts), logger
  lib/          Prisma, tratamento de erros e helpers HTTP
  types/        tipos das respostas da API do Azure DevOps
src/            front-end React (pages/, components/, hooks/, store/, types.ts)
prisma/         schema e migrations
mock-ado/       Azure DevOps simulado (data.ts, server.ts, setup.ts)
tests/          testes Vitest + Supertest (unitários e de integração contra o simulador)
```

## Docker

```bash
docker compose up --build        # front-end em :5173, API em :3016
docker compose down -v           # para e apaga o banco (volume db_data)
```

O container da API aplica as migrations ao iniciar e guarda o SQLite no volume `db_data`.

## Problemas comuns

- **`better-sqlite3` não compila no `npm install`**: confira se está usando o Node 22 (`node -v`).
- **Porta em uso** (5173, 3016 ou 4010): `lsof -i :5173` para achar o processo e encerrá-lo.
- **Erro de tabela inexistente**: rode `npx prisma migrate deploy` (ou `npm run mock:setup` para o `mock.db`).
- **Sync Now mostra erro 401**: o PAT expirou ou não tem permissão de leitura em Work Items.
