# Segurança

## Configuração recomendada

- Mantenha `ENABLE_ADMIN=false` e `NODE_ENV=production` em ambientes públicos. A produção bloqueia alterações independentemente da variável ENABLE_ADMIN.
- A administração de desenvolvimento exige configuração explícita e o servidor escuta apenas em 127.0.0.1 quando ela está habilitada. Isso não substitui autenticação. Não exponha esse modo por proxy, túnel ou encaminhamento de portas.
- Nunca versione `.env`, tokens ou credenciais.
- Use HTTPS, mantenha dependências atualizadas e faça backups antes de alterações.

## Pendências para uma implantação completa

- Autenticação, autorização e auditoria para qualquer administração remota.
- Revisão da importação de URLs (SSRF, limites de tamanho e tempo, redirecionamentos).
- Validação de uploads e sanitização de conteúdo exibido no navegador.
- Persistência transacional e testes de integração mais amplos.
- Revisão de dependências, histórico de segredos, direitos de imagens e privacidade.

Reporte vulnerabilidades de forma privada ao responsável pelo repositório. Não inclua credenciais ou dados sensíveis em issues públicas.
