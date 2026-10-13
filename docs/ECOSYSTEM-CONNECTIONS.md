# Conexões do mapa do ecossistema

Os 11 eixos e 66 módulos mantêm a navegação existente. Logos de provedores ficam em `assets/logos`, servidos pelo próprio Console. Os módulos internos usam pictogramas por eixo.

- Verde contínuo e estático: todos os nós cobertos por aquela conexão têm evidência técnica positiva.
- Amarelo contínuo com destaque em movimento: há atenção na árvore.
- Vermelho contínuo com destaque em movimento: há falha na árvore, inclusive quando recolhida.
- Cinza estático: falta evidência completa. Não presume funcionamento.

Clique ou Enter/Espaço na conexão seleciona o módulo e abre seu diagnóstico. Se há alerta na árvore, o diagnóstico abre no primeiro módulo com maior severidade. A origem de saúde dos nós não é modificada pela agregação visual das linhas. Verde técnico continua sem certificar QA funcional completo.

Animações respeitam `prefers-reduced-motion`. Não são adicionadas consultas, gravações, integrações ou mudanças de credenciais.

Logos Meta, Google Calendar, Android e Apple: SVGs do repositório `simple-icons/simple-icons`, diretório `icons`, consultados em 13/10/2026. Demais logos já existentes no projeto. As marcas pertencem aos respectivos titulares.

Validação: testes de agregação, recuperação e independência entre módulos; teste DOM com 67 nós (incluindo centro), 66 conexões, 13 logos, diagnóstico por teclado e redesenho sem duplicação. A verificação visual em navegador e em ambiente autenticado permanece pendente.
