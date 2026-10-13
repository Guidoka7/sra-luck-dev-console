# Mapa do Ecossistema — diagnóstico de contratos Marketing / CRM / Financeiro
Data: 13/10/2026

## Diferença entre frontend e backend
Repositórios inspecionados diretamente:
- `Guidoka7/sra-luck-dev-console`, branch `main` após merge #40 → #41 → #42, SHA `92b2522d5286f08dbeaf861d63624d5dfd8f9cc6`.
- `Guidoka7/sra-luck-react`, branch `main`, SHA `662fef4775f552f64990747a0f2df692d463f724`.

O catálogo do Dev Console referencia os contratos de Marketing:
- `GET /api/admin/marketing-acesso/config`
- `GET /api/admin/marketing/vendas-mapa?ano=...`
- `GET /api/admin/marketing/vendas-relatorio?ano=...`
- `GET /api/admin/marketing/anual?ano=...`

**Não foram encontrados handlers dessas rotas na main do React inspecionada**. Isso não prova a ausência em qualquer deploy ou branch paralela, mas significa que **não há contrato versionado no backend atual que sustente declarar esses dados homologados**. Somente um GET autenticado contra o ambiente alvo pode confirmar 404. No Dev Console, 404 passa a ser identificado explicitamente como rota ausente, diferente de token M2M ausente.

## Correção segura aplicada
Sem alterar regras de negócio nem inventar coordenadas, dados de contrato ou números:
- Eixo Marketing passa a consultar adicionalmente o catálogo real de funis RD (`rdOptions`) e a previsão financeira já implementada (`forecast`), como **fontes técnicas independentes**.
- Previsão anual passa a consultar `forecast` e `summary` além do contrato evolutivo `marketingAnnual` e das regras; não soma recebíveis e liberações para construir uma previsão anual inexistente.
- Fonte/campanha consulta também o histórico real de importações RD (`rdImports`), sem confundir atividade de importação com conversão atribuída.
- Mapa de calor permanece dependente exclusivamente do **contrato geográfico correto**: não fabricar localização por dados de CRM, DDD, CPF ou cidade de cobrança.
- Metas/ROI continuam pendentes de fonte de custo de anúncio e campanha vinculada, com período, conta e atribuição verificados.
- O diagnóstico distingue 404 (`missing`) de 401/403 (`blocked`) e conector ausente (`not_configured`). Nenhum desses estados aprova o QA funcional.

## Próximos bloqueios de implementação — React
1. Criar endpoints reais para cidade/UF/canal **somente após confirmar e versionar onde essas informações são persistidas**. A estrutura de `Cliente` em `src/types/database.ts` na main consultada não contém `cidade` nem `tipo_agendamento`; há campo de origem de venda, mas não equivale à modalidade online/presencial.
2. Garantir sincronização `RD Station (tipo de agendamento)` → campo persistido na venda/cliente → agregação geográfica, com proveniência e possibilidade de correção pelo perfil, sem dados fictícios.
3. Definir métricas do mapa (cliente, lead, contrato, venda, canal, coorte temporal) sem juntar cadastros e vendas como uma única contagem. Usar somente dados reais e com permissões.
4. Disponibilizar dados anuais reais (a receber, liberação, período, filtros e regras) em endpoint agregado seguro, reconciliando com o financeiro.
5. Integrar custos Meta Ads por conta/campanha e origem CRM com acesso OAuth, período, moeda e deduplicação; até isso ocorrer, ROI deve ser indisponível, não zero nem estimativa.

## QA
Os testes em `tests/marketing-source-contracts.test.js` demonstram:
- Fontes de contrato preservadas e fontes reais independentes adicionadas.
- Nenhum fallback geográfico a partir de dados não confirmados.
- Estados `missing`, `blocked`, `not_configured` distintos e nenhuma aprovação automática.
- Zero mutações, zero importações, zero campanhas ou gravação financeira.

**Status:** correção do painel técnico implementada em PR, mas as rotas funcionais de Marketing, inclusive cidade/UF/canal e mapa de calor, ainda não estão implementadas/validadas na `main` inspecionada do React. Não marcar Marketing como concluído.

## Inspeção independente do schema conectado
Consulta **somente leitura** ao Supabase conectado `sra-luck-production` confirmou que o ambiente tem as colunas `clientes.uf_origem`, `clientes.cidade_origem`, `clientes.municipio_ibge` e `clientes.modalidade_venda`, mas a branch main versionada do React não contém esses campos nos tipos nem na sequência atual de migrations revisada. **O banco não precisa receber duplicação dessas colunas**. Antes de uma escrita por CRM, garantir migração idempotente nos ambientes que ainda não possuem o contrato e atualizar tipos.

O payload bruto do RD persistido nas novas vendas contém a chave exata `tipo-de-agendamento-presencial-ou-online`, enquanto a coluna de modalidade da venda não estava sendo preenchida. Um PR separado no React corrige a leitura automática da modalidade e o espelho webhook, sem disparar backfill.

O importador tem ainda a regra expressa de mapeamento por funil `ignorar`; o drawer RD agora apresenta essa situação de modo legível e **não substitui configuração sem autorização**. A avaliação de implantação depende de QA do PR React e dos funis individuais.

## Fronteira de homologação
A existência das colunas, mesmo preenchidas, não prova que uma venda tenha sido fechada nem que a origem/campanha esteja conciliada. A API territorial deve agregar somente unidades comprovadas da granularidade escolhida (clientes cadastradas, negócios ganhos ou contratos) e declarar o denominador, sem trocar leads por contratos nem inferir coordenadas de dados de contato.
