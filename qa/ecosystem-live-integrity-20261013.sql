-- QA real, SOMENTE LEITURA. Executar no SQL Editor do Supabase correto.
-- Não altera clientes, CRM, parcelas, segurança, agendas, crons ou segredos.
-- Sem dados reais na tabela, "zero violações" NÃO autoriza aprovação funcional.
-- Evitar guardar snapshots contendo PII; todas as saídas são agregadas.
WITH validacoes AS (
  SELECT 'cliente-contrato / financeiro'::text modulo,
    'Boleto associado a cliente inexistente'::text teste,
    (SELECT COUNT(*) FROM public.boletos WHERE cliente_id IS NOT NULL)::bigint universo,
    (SELECT COUNT(*) FROM public.boletos b LEFT JOIN public.clientes c ON c.id=b.cliente_id
      WHERE b.cliente_id IS NOT NULL AND c.id IS NULL)::bigint violacoes
  UNION ALL SELECT 'cliente-jornada / admin-agenda',
    'Agendamento associado a cliente inexistente',
    (SELECT COUNT(*) FROM public.agendamentos WHERE cliente_id IS NOT NULL),
    (SELECT COUNT(*) FROM public.agendamentos a LEFT JOIN public.clientes c ON c.id=a.cliente_id
      WHERE a.cliente_id IS NOT NULL AND c.id IS NULL)
  UNION ALL SELECT 'cliente-jornada / admin-agenda',
    'Agendamento associado a data inexistente',
    (SELECT COUNT(*) FROM public.agendamentos WHERE data_id IS NOT NULL),
    (SELECT COUNT(*) FROM public.agendamentos a LEFT JOIN public.datas d ON d.id=a.data_id
      WHERE a.data_id IS NOT NULL AND d.id IS NULL)
  UNION ALL SELECT 'fin-conciliacao',
    'Conciliação associada a boleto inexistente',
    (SELECT COUNT(*) FROM public.conciliacao_pagamentos WHERE boleto_id IS NOT NULL),
    (SELECT COUNT(*) FROM public.conciliacao_pagamentos p LEFT JOIN public.boletos b ON b.id=p.boleto_id
      WHERE p.boleto_id IS NOT NULL AND b.id IS NULL)
  UNION ALL SELECT 'admin-comercial / cliente-contrato',
    'Venda associada a cliente inexistente',
    (SELECT COUNT(*) FROM public.novas_vendas WHERE cliente_id IS NOT NULL),
    (SELECT COUNT(*) FROM public.novas_vendas v LEFT JOIN public.clientes c ON c.id=v.cliente_id
      WHERE v.cliente_id IS NOT NULL AND c.id IS NULL)
  UNION ALL SELECT 'cliente-contrato / financeiro',
    'Parcela fora da faixa contratual',
    (SELECT COUNT(*) FROM public.boletos WHERE numero_parcela IS NOT NULL AND total_parcelas IS NOT NULL),
    (SELECT COUNT(*) FROM public.boletos WHERE numero_parcela < 1 OR total_parcelas < 1 OR numero_parcela > total_parcelas)
  UNION ALL SELECT 'cliente-contrato / financeiro',
    'Valor negativo de boleto',
    (SELECT COUNT(*) FROM public.boletos WHERE valor IS NOT NULL),
    (SELECT COUNT(*) FROM public.boletos WHERE valor < 0)
  UNION ALL SELECT 'admin-comercial / financeiro',
    'Valor negativo de venda',
    (SELECT COUNT(*) FROM public.novas_vendas WHERE valor_contrato IS NOT NULL),
    (SELECT COUNT(*) FROM public.novas_vendas WHERE valor_contrato < 0)
  UNION ALL SELECT 'cliente-contrato / financeiro',
    'Parcela duplicada no mesmo contrato de crédito',
    (SELECT COUNT(*) FROM public.boletos WHERE cliente_id IS NOT NULL AND contrato_credito_id IS NOT NULL AND numero_parcela IS NOT NULL),
    (SELECT COUNT(*) FROM (SELECT cliente_id, contrato_credito_id, numero_parcela FROM public.boletos
      WHERE cliente_id IS NOT NULL AND contrato_credito_id IS NOT NULL AND numero_parcela IS NOT NULL
      GROUP BY 1,2,3 HAVING COUNT(*) > 1) duplicadas)
)
SELECT modulo, teste, universo, violacoes,
 CASE WHEN universo=0 THEN 'SEM_AMOSTRA'
      WHEN violacoes>0 THEN 'FALHOU_INTEGRIDADE'
      ELSE 'INTEGRIDADE_CONSISTENTE_QA_FUNCIONAL_PENDENTE' END resultado
FROM validacoes ORDER BY modulo, teste;

-- Cobertura de vínculos; a ausência de vínculo NÃO comprova erro de negócio
-- sem verificar regras de conversão, mas BLOQUEIA aceite do fluxo integrado.
SELECT COUNT(*)::bigint vendas_total,
       COUNT(*) FILTER (WHERE cliente_id IS NOT NULL)::bigint vendas_vinculadas_cliente,
       COUNT(*) FILTER (WHERE cliente_id IS NULL)::bigint vendas_sem_vinculo_cliente,
       COUNT(*) FILTER (WHERE rd_station_id IS NOT NULL)::bigint vendas_com_rd_id,
       COUNT(*) FILTER (WHERE tipo_agendamento_crm IS NOT NULL)::bigint vendas_com_tipo_agendamento,
       COUNT(*) FILTER (WHERE NULLIF(TRIM(uf_origem),'') IS NOT NULL
                       AND NULLIF(TRIM(cidade_origem),'') IS NOT NULL)::bigint vendas_com_uf_cidade
FROM public.novas_vendas;

-- Abrangência de tabelas; tabelas vazias não geram homologação automática.
SELECT (SELECT COUNT(*) FROM public.clientes)::bigint clientes,
       (SELECT COUNT(*) FROM public.boletos)::bigint boletos,
       (SELECT COUNT(*) FROM public.agendamentos)::bigint agendamentos,
       (SELECT COUNT(*) FROM public.conciliacao_pagamentos)::bigint conciliacoes,
       (SELECT COUNT(*) FROM public.bi_runs)::bigint execucoes_bi;
