# App da Cliente — mapa profundo e foco por eixo (13/10/2026)

## Estrutura aprovada para revisão visual
O clique em qualquer eixo principal entra em **modo de foco**. Ao clicar em **App da Cliente**, só aparece esta árvore, centralizada e ampliada; o botão **← Todos os eixos** restaura a visão do ecossistema.

```
                         APP DA CLIENTE
                                │
               ┌────────────────┴──────────────────┐
             ESQUERDA                         DIREITA
            PLATAFORMAS                  NÚCLEO COMPARTILHADO
         ├─ PWA                          ├─ Regras
         │  ├ Deploy                      │  ├ Acesso à cliente
         │  ├ Service Worker/cache        │  ├ Elegibilidade
         │  ├ Instalação                   │  └ Prazo/teto de liberação
         │  ├ Web Push                     ├─ Processos
         │  └ Sessão                      │  ├ Contratos e parcelas
         ├─ Android                        │  ├ Jornada e agenda
         │  ├ Play Store/APK               │  ├ Mensagens
         │  ├ Atualizações                 │  ├ Validação de comprovantes
         │  ├ Biometria                    │  ├ Pagamento de parcelas
         │  ├ FCM                          │  └ Conciliação
         │  ├ Build/AAB                    └─ Configurações gerais
         │  └ Permissões                      ├ Login e sessão
         └─ iOS                               ├ Regras de acesso
            ├ App Store Connect               ├ Exibição do botão de pagamento*
            ├ TestFlight                      ├ PIN/biometria*
            ├ APNs/FCM                         └ UF e cidade no cadastro*
            ├ Bundle ID/certificados
            ├ Permissões
            └ Face ID*
```

**Os itens marcados com * exigem QA ou contrato editável não confirmado; NÃO existe toggle cosmético.**

## Configurações editáveis comprováveis
As regras existentes e reconhecidas no catálogo do Dev Console continuam sendo:
- `appExigeParcela` e `appExigeProcedimento` — requisitos de acesso;
- `percentual12a24x`, `percentual36x`, `percentual48a72x` — elegibilidade por modalidade;
- `prazoLiberacaoDiasUteis` e `tetoMensalOperacional` — prazo/teto de liberação.

São carregadas apenas pelos inspectores reais dos módulos `cliente-login`, `cliente-liberacao` e `admin-agenda`, que exigem autenticação, permissão, confirmação e releitura pelo servidor via `ecosystem-qa-save`. Não houve mudança automática dessas regras.

## Funcionalidades cujo switch não pode ser inventado
- Mostrar/ocultar pagamento no modal da cliente: **não foi identificado contrato editável atual**. O item abre documentação da pendência e diagnóstico de parcelas, não controla a UI.
- PIN, biometria/Face ID: a leitura de monitoramento **não comprova** suporte nativo nem isolamento da sessão. Exige contrato React/Capacitor, suporte no dispositivo e testes de segurança.
- UF/cidade no cadastro inicial: o Dev Console possui um proxy seguro para cidades do IBGE e UF permitida, mas isso **não certifica** que o campo esteja implementado/persistido em todos os clientes.
- Aprovação/rejeição de comprovantes ou cobrança real: o mapa consulta contratos de leitura, sem execução de pagamentos, aprovação de documentos nem mutação financeira.

## Plataforma e integrações
- PWA: probes de deploy, notificações, sessão; Service Worker, modo standalone e cache são provas de navegador.
- Android: inspector de lojas exibe somente Google Play, Firebase e Cloud Build, com teste FCM `validate_only` sem envio e controles já existentes quando autorizados.
- iOS: inspector de lojas exibe somente App Store Connect/Apple e Firebase; entrega APNs, Face ID e TestFlight devem ser comprovadas em iPhone.
- As três versões dependem do mesmo backend operacional para contratos, parcelas, jornadas e configurações.

## Integridade e aceitação
- Mantidos 11 eixos, **66 contratos operacionais originais** e todos os IDs canônicos de servidor. Entradas adicionais na árvore são **somente navegação/atalhos**, com `targetId` resolvido no registro original.
- Verificações locais feitas por parser V8: sintaxe do HTML embutido e scripts novos, 11 ciclos de foco/retorno, seis ramificações expansíveis, cinco redirecionamentos canônicos.
- Layout calculado diretamente com o código do mapa: PWA/Android/iOS à esquerda (x=-665), núcleo compartilhado à direita (x=+665), origem no centro (x=0).
- **Pendente**: suíte `npm run check` no runner Node, avaliação visual e navegação autenticada na Vercel Preview, QA real de recepção de push, login de cliente, comprovantes e biometria no dispositivo.
- Não marcar funcionalidade concluída por HTTP 200, PR, merge ou deploy sem E2E e evidência persistida.
