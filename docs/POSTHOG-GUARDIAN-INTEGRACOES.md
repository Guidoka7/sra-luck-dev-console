# PostHog e Guardian na aba Integrações

## Contrato operacional

Dois provedores nativos entram no catálogo existente, com logos locais, filtro de
Observabilidade, testes reais e drawers no padrão compacto do Console.
Não dependem do catálogo publicado pelo aplicativo Sra. Luck.

- PostHog: o backend autentica na API privada e consulta somente agregados dos três
  eventos da integração do aplicativo, para sistema=sra_luck e ambientes permitidos.
- Guardian: consulta snapshots persistidos, incidentes de infraestrutura abertos e
  histórico do próprio coletor. Reutiliza a varredura existente, com RBAC e proteção de origem.
- Abertura/atualização da página apenas lê evidências. Não dispara varreduras nem envia eventos artificiais.
- Atualização da página a cada 90 segundos também atualiza as evidências do drawer,
  preservando o formulário de configuração.

## Ativação do PostHog

Projeto confirmado pelo responsável: 604507 (Default project), US.
A credencial do app PostHog conectado ao ChatGPT não é exportável ao runtime do Console.

1. Publicar frontend e backend juntos na Vercel do Console.
2. Criar uma chave pessoal de leitura, restrita ao projeto 604507, com os escopos
   necessários aos endpoints Project Retrieve e Query (project:read e query:read).
3. Salvar no próprio Console: Integrações > PostHog > Chave de acesso.
   Sem chave configurada, o drawer abre diretamente o cadastro. Cole a chave
   e selecione Salvar no cofre e verificar; a validação é executada em seguida.
   Projeto/região ficam preenchidos em opções avançadas. O campo da chave é limpo
   após o envio; a resposta distingue chave salva de conexão operacional.
   A aba permanece visível para quem não pode gerenciar conectores, com explicação
   da permissão necessária e sem disponibilizar um campo de segredo.
   Usar POSTHOG_PERSONAL_API_KEY (phx_), POSTHOG_PROJECT_ID e POSTHOG_API_HOST.
4. Selecionar Verificar evidências. Credencial salva não equivale a integração validada.
5. Publicar a instrumentação do aplicativo (PR #206 no sra-luck-react) e confirmar
   eventos de produção recebidos. Até isso ocorrer, manter situação pendente.

As variáveis de ambiente com os mesmos nomes também são aceitas. A chave pública
phc_ serve apenas à ingestão e é recusada como credencial de consulta.
O cofre existente cifra os valores com AES-256-GCM e nunca devolve o segredo ao navegador.
Somente connectors.manage pode salvar/remover credenciais.
O host da API aceita exclusivamente https://us.posthog.com ou https://eu.posthog.com,
sem redirecionamentos, para impedir envio de tokens a destinos arbitrários.

## Estados baseados em evidência

- Não configurada: sem chave de leitura.
- Configuração inválida: projeto/região/chave inválidos.
- Sem acesso à API: HTTP 401/403.
- Consulta indisponível: timeout, falha de rede, erro HTTP ou resposta inválida.
- API conectada / sem eventos: consulta concluída sem os eventos esperados em 7 dias.
- Somente homologação: recebeu eventos, mas nenhum de produção nessa janela.
- Telemetria desatualizada: último evento de produção tem mais de 24h.
- Operacional: consulta autenticada concluída e evento de produção nas últimas 24h.

Inatividade também pode explicar eventos antigos: a tela não afirma que o aplicativo
está fora do ar. Falhas de consulta produzem valores desconhecidos, nunca zeros.
Os três eventos esperados são sra_luck_tela_aberta, sra_luck_login_resultado e
sra_luck_falha_tecnica. Não são métricas financeiras nem contagem de clientes únicas.

## Guardian

O heartbeat exige source=guardian. Coletas de outras fontes não renovam sua validade.
O coletor é considerado atualizado por até 27h, coerente com a política existente
(aviso em 27h, crítico em 36h na infraestrutura). Estado do coletor e saúde dos recursos
são apresentados separadamente. Agenda exibida é a declaração de vercel.json,
não comprovação de execução; credencial e última coleta são mostradas separadamente.

Executar varredura chama POST /api/infra-scan e exige agents.run.
A varredura persiste evidências e pode abrir/mitigar incidentes. Não muda regras financeiras.
Leitura exige integrations.view; evidências Guardian exigem também infrastructure.view.
Registros de auditoria exigem audit.view. Auditoria indisponível não aparece como lista vazia.

## Arquivos e publicação

- GET/POST /api/observability-integrations -> infra-scan?mode=observability.
- api/_lib/observability-integrations.js: consultas reais, classificação e RBAC.
- assets/dev-console-observability.js/css: drawers e configuração.
- assets/logos/posthog.svg: marca oficial, obtida de
  https://brand.posthog.com/logo/posthog-logomark.svg, sem alteração do desenho.
- assets/logos/guardian.svg: símbolo vetorial próprio do Guardian da Sra. Luck.

Não cria Function adicional nem migration. O mirror estático Cloudflare permanece
somente frontend, como já era: publicar só o mirror não instala as rotas de backend.

## Validação e reversão

npm run check e npm run check:cloudflare cobrem a suíte existente e os testes de
credenciais ausentes, chave pública inválida, SSRF, falhas HTTP, telemetria atrasada,
ausência de eventos, RBAC, origem, heartbeat exclusivo e roteamento do editor.

Teste em ambiente real: sessão do Console, credencial de leitura configurada,
verificação autenticada do PostHog, varredura persistida do Guardian e nova leitura
após reload. Não considerar a integração ativa antes dessas evidências.
Reverter o commit restaura a interface anterior; remover a chave do cofre interrompe
a consulta se não houver fallback em variável de ambiente. Isso não desativa a coleta
do aplicativo, que depende de VITE_POSTHOG_ENABLED e um novo deploy do app.

Referências: https://posthog.com/docs/api/queries e
https://posthog.com/docs/api/personal-api-keys.
