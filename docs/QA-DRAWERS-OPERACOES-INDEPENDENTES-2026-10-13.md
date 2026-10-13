# Dev Console — operação completa dentro dos drawers
13/10/2026 — Branch `feat/inline-drawer-operations-all-nodes-20261013`

## Escopo implementado
Este trabalho complementa PR #40 (foco do App da Cliente) e PR #41 (10 painéis de eixo), sem interferir na produção.

### Integrações: não dependem mais da página integracoes.html
Ao clicar em **RD Station, Conta Azul ou Gemini**, o Mapa abre um drawer independente. O drawer reaproveita integralmente `DCIntegracoes.abrir` e todas as abas do **catálogo de funções real publicado pelo React**, incluindo:
- Visão, configuração, funções configuráveis, origem e mapeamento, sincronização, webhooks, regras/limites, auditoria.
- RD: funções por funil/etapa/campo, origens, monitoramento e histórico de importações, refresh das opções do RD.
- Conta Azul: central existente de conexão, status, OAuth, empresa, token, renovação, sincronização manual e diagnóstico, vinculada à API real do Sra Luck.
- Gemini: configurações catalogadas de modelo/prompts/IA quando efetivamente publicadas.
- Credenciais por provedor extraídas de `GET /api/admin/integrations/credenciais` (somente nomes, máscara e origem). Salvar somente o valor editado via `POST /api/admin/integrations/credenciais`, relendo o cofre. Nunca carregar valores atuais no navegador.
- Ativação / desativação via `POST /api/admin/integrations/estado` com confirmação literal e validação no servidor.
- Testes via `POST /api/admin/integrations/{...}`; sucesso da resposta **não** declara E2E aprovado. Há releitura do diagnóstico do módulo original.
- RD importar e Conta Azul sincronizar são ações **explicitamente iniciadas, com confirmação textual** devido ao impacto em clientes/parcelas.
- OAuth pode exigir a janela oficial **do próprio provedor**; isso é uma limitação técnica da autorização de terceiro, não navegação a `integracoes.html`.

### Serviços sem editor publicado
Meta Ads e Agenda Google exibem o estado/credenciais autorizadas pelo backend e auditoria quando disponíveis. **Sem catálogo de função não surgem toggles, falso botão Conectar nem status verde**. Conectar de fato exige implementação e credenciais OAuth no React; não basta programar a UI.

### Web Push
Web Push/VAPID tem drawer com GET do provedor para estado de configuração, validação e assinaturas e POSTs autorizados para testar, gerar ou importar chaves. Rotação usa confirmação textual `ROTACIONAR VAPID` quando o backend sinalizar assinaturas existentes. Nunca gerar/rotacionar simplesmente ao abrir. Entrega Web Push em navegador real ainda depende de QA.

### Outros eixos
- Os painéis existentes de GitHub, Vercel, Supabase e dispositivos podem ser **montados dentro da aba Operação do drawer do módulo**, sem abrir site externo.
- Android e iOS preservam sua separação de Google Play, Apple, FCM e Cloud Build e usam os formulários técnicos e o cofre já existentes.
- Configurações de regras financeiras e notificações seguem usando `EcoModuleSettings` com GET, permissão, baseline, confirmação, PATCH/POST, releitura e auditoria.
- Os links para páginas auxiliares foram retirados do fluxo de configuração dos centros por eixo; itens passam a abrir drawers específicos no mesmo mapa.

## Limitações honestas
O Mapa **não** consegue ativar por si só funcionalidades de negócio inexistentes ou sem backend editável. Um contrato operacional com checagem de origem não comprova pagamento de parcelas, upload de comprovantes, RLS entre contas, biometria, app nas lojas nem a entrega de notificações. Ações que não tenham backend real ficam somente para leitura com requisito de QA. Não marcar concluído sem evidência persistida no ambiente correto.

## Segurança e validação
- Nunca enviar token de fornecedor, CPF, comprovante, segredo ou payload bruto para logs do mapa.
- Viewer só lê; owner/developer/integrations.manage podem escrever, sujeitos a RBAC e permissão do backend. Escopos são conferidos novamente na API.
- Mensagens de falha, ausência de resposta e validação nunca transformadas em aprovação visual.
- `tests/ecosystem-provider-in-drawer.test.js`: backend fictício somente no teste unitário, não na UI ou produção. Verifica que abrir drawer só chama GET, que campos não são preenchidos com segredos, que viewer não pode salvar, que edição escreve um campo com releitura, que Meta sem catálogo não ganha switch e que VAPID consulta sem rotação automática.
- Sintaxe V8 do JavaScript e do script embutido conferida; o ambiente Vercel Preview requer conferência real em navegador autenticado.
- **Não foi executado pagamento, importação, sincronização, rotação VAPID, envio de push, edição de credencial nem mudança de configuração em produção.**
