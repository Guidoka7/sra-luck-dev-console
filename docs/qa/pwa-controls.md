# Controles PWA do mapa

Os cinco nós PWA usam `/api/infra-scan?mode=ecosystem-pwa&node=<id>`, protegido pela sessão e pela permissão `infrastructure.view`. O servidor consulta somente recursos públicos fixos na origem efetiva de `SRA_LUCK_BASE_URL` (incluindo a origem de Preview quando configurada). Não envia tokens M2M aos arquivos, não segue redirects e rejeita HTML devolvido no lugar de manifest ou JavaScript.

| Nó | Operação |
| --- | --- |
| Versão e deploy | Manifest, versão de cache e painel Vercel existente |
| Service Worker e cache | Atualização do registro e remoção confirmada apenas de caches `sra-luck-pwa-*` |
| Instalar no dispositivo | Prompt oferecido pelo navegador; confirmação por `appinstalled` |
| Permissões Web Push | Editor Web Push/VAPID e ativação autenticada no app |
| Sessão e expiração | Consulta da sessão do próprio navegador e `expiresAt` calculado pelo backend |

As operações de dispositivo abrem `/pwa-diagnostico.html` na origem do React. O Console não pode consultar ou alterar permissões, cookies HttpOnly ou Service Workers de outra origem. A página técnica não apresenta IDs de clientes, tokens ou endpoints de assinaturas. O link para `/agenda?configuracoes=app` preserva o destino quando o login é necessário.

Publique as mudanças do Console e do React no ambiente de validação antes de conferir esses controles remotamente. Se a página técnica ainda não estiver publicada, o mapa mostra a pendência e não oferece um link inexistente. A consulta de recursos publicados não homologa instalação, funcionamento offline ou entrega de push.

Validação: `npm run check` e `npm run check:cloudflare` no Console; `npm run lint` e os testes de sessão, segurança e `clientSettingsNavigation` no React. Para build durante revisão, preserve o CSS gerado versionado: `npm --ignore-scripts run build && node scripts/build-vercel-api.mjs`.

No navegador QA, confira atualização, cancelamento da limpeza, preservação de caches de outros módulos, instalação pela ação da pessoa, retorno pelo login e a data de expiração. Entrega real de push exige conta QA, VAPID configurado e dispositivo compatível; nenhum envio é disparado ao abrir o mapa.
