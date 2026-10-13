# Mapa do Ecossistema — PWA, Android, iOS e Notificações (13/10/2026)

## Árvore de navegação
- **App da Cliente** → **PWA**, **Android**, **iOS**. Tocar em uma plataforma expande funções contextualizadas; tocar em um item final abre o inspector do contrato técnico correspondente.
- **Notificações** (substitui o eixo visual Power BI) → **Web Push** (permissão, VAPID/assinatura, logs) e **Firebase** (emissor, Android FCM, iOS/APNs).
- Os antigos módulos de **Power BI e auditoria** foram transferidos intactos para **Infraestrutura e dados**. Continuam buscáveis, navegáveis e conectados aos contratos já existentes.
- O eixo **Distribuição e dispositivos** continua disponível como atalhos para módulos nativos; atalhos não criam cópias de operações.

## Integração: zero APIs artificiais
- **66 módulos técnicos originais**, IDs idênticos aos contratos do servidor. Não foram incluídos endpoints, credenciais ou mock de homologação.
- A árvore possui **88 entradas visuais** porque grupos/atalhos são apenas hierarquia de navegação. As 16 entradas de atalho têm `targetId` explícito para um ID técnico existente. O contador superior continua indicando **66 módulos técnicos**.
- Os grupos com `viewOnly` não têm estado de saúde inventado. Status vêm do backend do inspector original. A linha só fica verde quando toda a subárvore tem provas associadas; se faltarem, permanece neutra.
- Os atalhos de plataforma levam à mesma operação existente, mas resultados de disponibilidade técnica não aprovam recebimento nativo, login ou permissão em aparelho real.
- Nada foi alterado em Banco, Power BI, Firebase, VAPID, workflows, política de acesso, regras comerciais, Financeiro ou notificações efetivas.

## Interações e Motion
- Expansão/recolhimento pelo card e pelo botão +/−, com Enter e Espaço.
- Revelação em cascata dos filhos e conectores SVG inspirada no `animate`/`stagger` do Motion.dev; implementada usando **Web Animations API nativa** e arquivos locais para preservar a CSP sem depender de CDNs ou build externo.
- Animação apenas visual: sem retocar cores de saúde nem modificar as rotas, com detecção de `prefers-reduced-motion` e cancelamento de animação anterior.

## Verificações concluídas em revisão de código
- O JSON do mapa foi analisado: 11 eixos, 88 IDs visuais únicos, 66 módulos operacionais existentes e 16 atalhos válidos.
- Sintaxe JavaScript do controller, do decorador, da camada de animação, dos testes alterados e do script embutido na página validada em runtime V8.
- A função real de clique foi exercitada para **PWA, Android, iOS, Web Push e Firebase**: cinco expansões e cinco recolhimentos corretos; os itens finais Android/Firebase foram encaminhados aos IDs reais.
- Testes automatizados Node do projeto precisam ser executados no runner de CI ou em máquina com as dependências instaladas. Este repositório já apresenta falhas de Actions em `main` sem execução de passos, independentes desta feature.
- Sem teste de navegador autenticado ou deploy Preview executado: **não considerar produção homologada**.

## Pontos de QA após Preview
1. Abrir `mapa-ecossistema.html` autenticado; verificar clique e teclado nos novos eixos e subtópicos; ampliar, arrastar e usar Busca.
2. Abrir os diagnósticos pelo nó e pela linha; confirmar que o ID do módulo no request `/api/infra-scan?mode=ecosystem-node&node=...` corresponde ao `targetId` e não ao ID visual.
3. Retestar ausência de credenciais: apenas status neutro/atenção, nunca verde artificial.
4. Conferir sinalização de erro propagada desde folhas colapsadas, especialmente `cliente-login` e `mob-push`.
5. Validar no Android/iOS reais os fluxos que demandam dispositivo. Isso é independente da visualização do mapa.
