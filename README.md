# Arsenal Airsoft BR

Aplicação web de consulta de catálogo de airsoft, desenvolvida com Node.js, Express, HTML, CSS e JavaScript.

## Requisitos

- Node.js 20 ou superior (prefira uma versão LTS ainda suportada).
- npm.

## Desenvolvimento local

```sh
git clone https://github.com/werleyalmeida/arsenal-airsoft-br.git
cd arsenal-airsoft-br
npm ci
npm start
```

Abra http://localhost:3000. A configuração padrão é somente leitura. Se necessário, copie `.env.example` para `.env` e ajuste a porta.

## Estrutura

| Caminho | Finalidade |
| --- | --- |
| `server.js` | Servidor Express e API |
| `public/` | Interface web e arquivos estáticos |
| `data/` | Dados JSON do catálogo |
| `test/` | Testes automatizados de segurança básica |
| `.env.example` | Exemplo de configuração sem segredos |

## Verificação

```sh
npm run check
npm test
npm audit
```

A rota `/api/health` informa o estado do serviço. A produção deve usar `NODE_ENV=production` e `ENABLE_ADMIN=false`. Não exponha a administração publicamente. Consulte [SECURITY.md](SECURITY.md) antes de disponibilizar o sistema.

O repositório contém o código-fonte, não uma hospedagem ativa. Para produção, use HTTPS, persistência adequada, backups e monitoramento. Não publique dados pessoais, credenciais ou conteúdos de terceiros sem autorização.
