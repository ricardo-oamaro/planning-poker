TESTES E2E - PLANNING POKER WITH JIRA
======================================

RESUMO DA IMPLEMENTAÇÃO
-----------------------
✅ 6 arquivos de testes E2E criados
✅ 43 casos de teste implementados
✅ Cobertura completa dos fluxos principais

ARQUIVOS CRIADOS
----------------
1. fixtures.ts - Helpers e fixtures para criar/entrar em sessões
2. utils.ts - Funções utilitárias reutilizáveis
3. session-creation.spec.ts - Testes de criação de sessão (5 testes)
4. session-join.spec.ts - Testes de entrada em sessão (6 testes)
5. voting-flow.spec.ts - Testes de votação (9 testes)
6. multi-user.spec.ts - Testes multi-usuário (5 testes)
7. observer-mode.spec.ts - Testes de modo observer (8 testes)
8. issue-management.spec.ts - Testes de gerenciamento de issues (10 testes)

CONFIGURAÇÃO NECESSÁRIA
-----------------------
Para rodar os testes E2E, você precisa configurar as variáveis de ambiente do Redis:

1. Copie o arquivo .env.example para .env.local:
   cp .env.example .env.local

2. Preencha as variáveis do Redis no .env.local:
   KV_REST_API_URL=https://your-redis-instance.upstash.io
   KV_REST_API_TOKEN=your_redis_rest_token_here

3. Obtenha as credenciais em: https://console.upstash.com/

COMANDOS DISPONÍVEIS
--------------------
# Rodar todos os testes E2E
pnpm test:e2e

# Rodar testes em modo UI (interativo)
pnpm test:e2e:ui

# Ver relatório HTML dos testes
pnpm test:e2e:report

# Rodar testes específicos
pnpm test:e2e session-creation

# Rodar em modo debug
pnpm test:e2e --debug

FUNCIONALIDADES TESTADAS
-------------------------
✅ Setup de Sessão
   - Criar nova sessão
   - Entrar em sessão existente
   - Entrar como observer
   - Validações de campos obrigatórios

✅ Votação
   - Selecionar cards Fibonacci/Hours
   - Submeter voto
   - Ver status de votação
   - Revelar votos e resultados
   - Calcular média
   - Votos especiais (?, ☕)
   - Trocar voto antes de revelar

✅ Gerenciamento de Issue
   - Adicionar issue manualmente
   - Editar issue existente
   - Limpar issue
   - Sincronização entre participantes

✅ Controles de Sessão
   - Trocar tipo de estimativa (Fibonacci ↔ Hours)
   - Reset de votos
   - Sincronização em tempo real

✅ Multi-usuário
   - Múltiplos participantes votando
   - Sincronização de ações (reveal, reset)
   - Sincronização de mudanças de configuração

✅ Modo Observer
   - Entrar como observer
   - Ver votos revelados
   - Não pode votar/revelar/resetar
   - Não conta na média

ESTRUTURA DOS TESTES
--------------------
Os testes seguem as melhores práticas do Playwright:
- Uso de role-based selectors (getByRole, getByLabel)
- Testes isolados (cada teste cria sua própria sessão)
- Paralelização habilitada
- Screenshots e vídeos em falhas
- Retry automático em CI

NOTAS IMPORTANTES
-----------------
1. Os testes precisam do servidor dev rodando (configurado automaticamente)
2. Redis é necessário para os testes funcionarem
3. Testes rodam em paralelo por padrão (6 workers)
4. Timeout padrão: 30 segundos por teste
5. Polling interval do SWR: 2 segundos (considerado nos testes)

SOLUÇÃO DE PROBLEMAS
--------------------
Se os testes falharem com "Redis environment variables are not configured":
→ Configure o arquivo .env.local com as credenciais do Redis

Se os testes falharem com timeout:
→ Verifique se o servidor está rodando corretamente
→ Aumente o timeout no playwright.config.ts

Se os testes falharem intermitentemente:
→ Ajuste os tempos de espera (waitForSync) no fixtures.ts
→ Verifique a latência da rede com o Redis

PRÓXIMOS PASSOS (OPCIONAL)
---------------------------
- Adicionar testes de integração com Jira (requer mock/credenciais)
- Adicionar testes de performance
- Adicionar testes de acessibilidade
- Configurar CI/CD para rodar testes automaticamente
- Adicionar mais browsers (Firefox, Safari)
