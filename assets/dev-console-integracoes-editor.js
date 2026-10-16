(() => {
  const esc = (v) => DC.esc(v == null ? '' : String(v));
  const ORIG = {
    painel: ['Cofre cifrado', 'ok'],
    variavel_de_ambiente: ['Variável de ambiente', 'info'],
    nao_configurado: ['Não configurada', 'warn'],
  };
  const textoVisivel = new Set(['modelo','redirect_uri','token_expires_at']);

  function provedor(id) {
    return (I.creds?.provedores || []).find((p) => p.id === id) || null;
  }

  function estadoCredencial(c) {
    const [label, tone] = ORIG[c.origem] || [c.origem || '—', 'neutral'];
    return `${DC.chip(label, tone)}${c.mascara ? ` <span class="dc-mono dc-muted" style="font-size:8.5px">${esc(c.mascara)}</span>` : ''}`;
  }

  function editorCredenciais(id) {
    const p = provedor(id);
    if (!p) return '<div class="dc-empty">Catálogo de credenciais indisponível.</div>';
    if (id === 'web_push') return editorVapid(p);

    const status = (I.status?.integracoes || []).find((x) => x.id === id) || {};
    const historico = (I.history || []).filter((h) => h.entidade_id === id || h.detalhes?.provedor === id);
    const ultimoTeste = historico.find((h) => h.acao === 'testou_conexao_integracao') || null;
    const testeAprovado = ultimoTeste?.detalhes?.conectado === true;
    const obrigatoriasOk = (p.campos || []).filter((x) => x.obrigatorio).every((x) => x.origem !== 'nao_configurado');
    const rdOAuthOk = id !== 'rd_station' || (
      (p.campos || []).find((x) => x.chave === 'access_token')?.origem !== 'nao_configurado' &&
      (p.campos || []).find((x) => x.chave === 'refresh_token')?.origem !== 'nao_configurado'
    );
    const baseOk = id !== 'rd_station' || !['base_incompleta'].includes(status.estadoValidacao || status.estado);
    const bloqueada = p.ativo !== true && (!obrigatoriasOk || !rdOAuthOk || !baseOk);

    const credencialHtml = (c, compacta = false) => {
      const inputId = `cred-${id}-${c.chave}`;
      const type = textoVisivel.has(c.chave) ? 'text' : 'password';
      const remover = c.origem === 'painel'
        ? `<button class="dc-btn danger" type="button" onclick="DCIntegrationEditor.removeCredential('${id}','${c.chave}',this)">Remover do cofre</button>`
        : '';
      if (compacta) {
        return `<details class="dc-rd-credential">
          <summary>
            <span><b>${esc(c.label)}${c.obrigatorio ? '' : ' <em>opcional</em>'}</b><small>${estadoCredencial(c)}${c.atualizadoEm ? ` · ${DC.relTime(c.atualizadoEm)}` : ''}</small></span>
            <span>Editar</span>
          </summary>
          <div class="dc-rd-credential-body">
            <input class="dc-input" id="${inputId}" type="${type}" autocomplete="off" spellcheck="false" placeholder="${c.origem === 'nao_configurado' ? 'Cadastrar valor' : 'Digite somente para substituir'}"/>
            <div class="dc-toolbar">
              <button class="dc-btn primary" type="button" onclick="DCIntegrationEditor.saveCredential('${id}','${c.chave}',this)">Salvar</button>
              ${remover}
            </div>
          </div>
        </details>`;
      }
      return `<details class="dc-rd-credential dc-int-secret">
        <summary>
          <span class="dc-int-cred-label"><b>${esc(c.label)}${c.obrigatorio ? '' : ' <em>opcional</em>'}</b>
          <small>${estadoCredencial(c)}${c.atualizadoEm ? ` · ${DC.relTime(c.atualizadoEm)}` : ''}</small></span>
          <span>Editar</span>
        </summary>
        <div class="dc-int-secret-editor">
          <input class="dc-input" id="${inputId}" type="${type}" autocomplete="off" spellcheck="false"
            placeholder="${c.origem === 'nao_configurado' ? 'Cadastrar valor' : 'Digite somente para substituir'}"/>
          <div class="dc-toolbar">
            <button class="dc-btn primary" type="button" onclick="DCIntegrationEditor.saveCredential('${id}','${c.chave}',this)">Salvar</button>
            ${remover}
          </div>
          <small class="dc-muted">O valor atual nunca é exibido. Ao salvar, ele é cifrado e o campo é limpo.</small>
        </div>
      </details>`;
    };

    if (id === 'rd_station') {
      const obrigatorias = (p.campos || []).filter((c) => c.obrigatorio);
      const oauthCampos = (p.campos || []).filter((c) => !c.obrigatorio);
      const configuradas = (p.campos || []).filter((c) => c.origem !== 'nao_configurado').length;
      const validacaoTexto = ultimoTeste
        ? `Último teste ${testeAprovado ? 'aprovado' : 'reprovado'} · ${DC.relTime(ultimoTeste.created_at)}`
        : 'Nenhum teste real registrado';
      return `<div class="dc-rd-overview-stack">
        <section class="dc-rd-overview-state">
          <div>
            <small>Estado da integração</small>
            <strong>${p.ativo === true ? 'Ativa' : bloqueada ? 'Bloqueada por pré-requisito' : 'Desativada'}</strong>
            <span>${p.ativo === true ? 'Automação liberada. Alterar uma credencial desativa a integração até nova validação.' : bloqueada ? 'Complete os pré-requisitos antes de ativar.' : 'Ao ativar, o backend repete a validação real no RD Station.'}</span>
          </div>
          <label class="dc-switch" title="${p.ativo === true ? 'Desativar integração' : bloqueada ? 'Complete os pré-requisitos antes de ativar' : 'Validar no provedor e ativar'}"><input type="checkbox" ${p.ativo === true ? 'checked' : ''} ${bloqueada ? 'disabled' : ''} onchange="DCIntegrationEditor.toggleProvider('${id}',this.checked,this)"/><span></span></label>
        </section>

        <details class="dc-rd-overview-details">
          <summary><span><b>Pré-requisitos</b><small>OAuth, persistência e validação real</small></span><span>${[obrigatoriasOk,rdOAuthOk,baseOk,testeAprovado].filter(Boolean).length}/4 OK</span></summary>
          <div class="dc-rd-prereq-grid">
            <div><span>Credenciais obrigatórias</span>${DC.chip(obrigatoriasOk ? 'OK' : 'Pendente', obrigatoriasOk ? 'ok' : 'warn')}</div>
            <div><span>OAuth autorizado</span>${DC.chip(rdOAuthOk ? 'OK' : 'Pendente', rdOAuthOk ? 'ok' : 'warn')}</div>
            <div><span>Persistência</span>${DC.chip(baseOk ? 'OK' : 'Pendente', baseOk ? 'ok' : 'warn')}</div>
            <div><span>Teste real</span>${DC.chip(testeAprovado ? 'Aprovado' : 'Pendente', testeAprovado ? 'ok' : 'warn')}<small>${esc(validacaoTexto)}</small></div>
          </div>
        </details>

        <details class="dc-rd-overview-details dc-rd-vault">
          <summary><span><b>Credenciais e OAuth</b><small>${configuradas} de ${(p.campos || []).length} valores configurados no cofre</small></span><span>Gerenciar</span></summary>
          <div class="dc-rd-vault-body">
            <div class="dc-note"><b>Cofre cifrado.</b> Os valores atuais nunca voltam ao navegador. Digite um valor somente para substituir o existente.</div>
            <div class="dc-rd-cred-group">
              <div class="dc-rd-group-label"><span>Obrigatórias</span><small>Conexão e webhook</small></div>
              <div class="dc-rd-credential-grid">${obrigatorias.map((c) => credencialHtml(c, true)).join('')}</div>
            </div>
            ${oauthCampos.length ? `<div class="dc-rd-cred-group">
              <div class="dc-rd-group-label"><span>Autorização OAuth</span><small>Tokens e validade</small></div>
              <div class="dc-rd-credential-grid">${oauthCampos.map((c) => credencialHtml(c, true)).join('')}</div>
            </div>` : ''}
            <p class="dc-ov-p dc-muted">Salvar ou remover qualquer credencial invalida a ativação anterior até uma nova validação real.</p>
          </div>
        </details>
      </div>`;
    }

    // Todos os provedores usam a mesma hierarquia compacta do RD.
    // Os identificadores dos campos, as ações e a condição de ativação permanecem intactos.
    const obrigatorias = (p.campos || []).filter((c) => c.obrigatorio);
    const opcionais = (p.campos || []).filter((c) => !c.obrigatorio);
    const configuradas = (p.campos || []).filter((c) => c.origem !== 'nao_configurado').length;
    const resumoValidacao = ultimoTeste
      ? `Último teste ${testeAprovado ? 'aprovado' : 'reprovado'} · ${DC.relTime(ultimoTeste.created_at)}`
      : 'Nenhum teste real registrado';
    const prontas = obrigatorias.filter((c) => c.origem !== 'nao_configurado').length;
    return `<div class="dc-rd-overview-stack dc-int-provider-stack">
      <section class="dc-rd-overview-state">
        <div>
          <small>Estado da integração</small>
          <strong>${p.ativo === true ? 'Ativa' : bloqueada ? 'Bloqueada por pré-requisito' : 'Desativada'}</strong>
          <span>${p.ativo === true ? 'Configuração ativa. Alterar credenciais exige nova validação.' : bloqueada ? 'Complete as credenciais obrigatórias antes de ativar.' : 'A ativação valida a conexão real no provedor.'}</span>
        </div>
        <label class="dc-switch" title="${p.ativo === true ? 'Desativar integração' : bloqueada ? 'Complete os pré-requisitos antes de ativar' : 'Validar no provedor e ativar'}">
          <input type="checkbox" ${p.ativo === true ? 'checked' : ''} ${bloqueada ? 'disabled' : ''} onchange="DCIntegrationEditor.toggleProvider('${id}',this.checked,this)"/><span></span>
        </label>
      </section>
      <details class="dc-rd-overview-details dc-int-prereqs">
        <summary><span><b>Pré-requisitos e validação</b><small>Credenciais, autorização e testes reais</small></span>
          <span>${prontas}/${obrigatorias.length} credenciais</span></summary>
        <div class="dc-rd-prereq-grid">
          <div><span>Campos obrigatórios</span>${DC.chip(obrigatoriasOk ? 'Prontos' : 'Pendentes', obrigatoriasOk ? 'ok' : 'warn')}</div>
          <div><span>Última verificação</span>${DC.chip(testeAprovado ? 'Aprovado' : 'Pendente', testeAprovado ? 'ok' : 'warn')}<small>${esc(resumoValidacao)}</small></div>
        </div>
      </details>
      <details class="dc-rd-overview-details dc-rd-vault dc-int-provider-vault">
        <summary><span><b>Credenciais e acesso</b><small>${configuradas} de ${(p.campos || []).length} campos configurados</small></span><span>Gerenciar</span></summary>
        <div class="dc-rd-vault-body">
          <div class="dc-note"><b>Cofre cifrado.</b> Os valores atuais não voltam ao navegador. Preencha somente o que deseja substituir.</div>
          <div class="dc-rd-cred-group">
            <div class="dc-rd-group-label"><span>Obrigatórias</span><small>${prontas}/${obrigatorias.length} prontas</small></div>
            <div class="dc-rd-credential-grid">${obrigatorias.map((campo) => credencialHtml(campo)).join('') || '<div class="dc-empty">Não há credenciais obrigatórias.</div>'}</div>
          </div>
          ${opcionais.length ? `<div class="dc-rd-cred-group">
            <div class="dc-rd-group-label"><span>Opcionais e complementares</span><small>${opcionais.length} campos</small></div>
            <div class="dc-rd-credential-grid">${opcionais.map((campo) => credencialHtml(campo)).join('')}</div>
          </div>` : ''}
          <p class="dc-ov-p dc-muted">Salvar ou remover uma credencial invalida a ativação anterior até uma nova validação real.</p>
        </div>
      </details>
    </div>`;
  }

  function editorVapid(p) {
    const v = I.vapid || {};
    return `<div class="dc-int-vapid-stack"><div data-push-firebase-settings></div><div class="dc-note"><b>Push · Web e Firebase.</b> Os dois canais usam os mesmos templates, funções e regras. <b>Web Push / VAPID.</b> Gere o par aqui ou importe um par existente. A chave privada é validada e armazenada cifrada; nunca é devolvida ao navegador.</div>
      <div class="dc-int-vapid-status">${DC.chip(v.validado ? 'Validado' : 'Aguardando validação', v.validado ? 'ok' : 'warn')}<span>${v.configurado ? 'Chaves configuradas' : 'Chaves ainda não configuradas'}</span></div>
      <div class="dc-ip-kpis" style="margin-top:8px">
        <div><small>Configuração</small><b>${v.configurado ? 'Configurada' : 'Ausente'}</b></div>
        <div><small>Validação</small><b>${v.validado ? 'Válida' : 'Pendente'}</b></div>
        <div><small>Dispositivos</small><b>${Number(v.assinaturas || 0)}</b></div>
        <div><small>Último teste</small><b>${v.ultimaVerificacao ? DC.relTime(v.ultimaVerificacao) : 'nunca'}</b></div>
      </div>
      <div class="dc-field" style="margin-top:9px"><label for="vapidSubjectDev">Subject VAPID</label><input class="dc-input" id="vapidSubjectDev" value="${esc(v.subject || '')}" placeholder="contato@empresa.com.br ou https://..."/></div>
      ${v.publicKey ? `<div class="dc-field" style="margin-top:8px"><label>Public Key atual</label><div class="dc-note dc-mono" style="word-break:break-all">${esc(v.publicKey)}</div></div>` : ''}
      <div class="dc-toolbar" style="margin-top:8px">
        <button class="dc-btn primary" type="button" onclick="DCIntegrationEditor.generateVapid(this)">${v.configurado ? 'Gerar novo par VAPID' : 'Gerar chaves automaticamente'}</button>
        <button class="dc-btn" type="button" onclick="DCIntegrationEditor.testVapid(this)" ${v.configurado ? '' : 'disabled'}>Testar configuração</button>
      </div>
      <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">Importar par VAPID existente</summary>
        <div class="dc-field" style="margin-top:8px"><label for="vapidPublicDev">Public Key</label><textarea class="dc-input area" id="vapidPublicDev" rows="3" spellcheck="false"></textarea></div>
        <div class="dc-field" style="margin-top:8px"><label for="vapidPrivateDev">Private Key</label><textarea class="dc-input area" id="vapidPrivateDev" rows="3" spellcheck="false"></textarea></div>
        <div class="dc-toolbar" style="justify-content:flex-end;margin-top:8px"><button class="dc-btn primary" type="button" onclick="DCIntegrationEditor.importVapid(this)">Salvar e validar</button></div>
      </details>
      <div class="dc-muted" style="margin-top:8px">${esc(v.detalhe || '')}</div></div>`;
  }

  async function refreshAndReopen(id) {
    await load();
    window.openProvider(id);
  }

  async function saveCredential(id, chave, btn) {
    const input = document.getElementById(`cred-${id}-${chave}`);
    const valor = String(input?.value || '').trim();
    if (!valor) return DC.toast('Informe o valor da credencial.', true);
    const r = await DC.action(btn, () => DC.api('/api/admin/integrations/credenciais', {
      method: 'POST', body: { provedor: id, chave, valor }
    }), { success: 'Credencial salva. A integração foi desativada até nova validação real.' });
    if (r?.ok) { if (input) input.value = ''; await refreshAndReopen(id); }
  }

  async function removeCredential(id, chave, btn) {
    if (!await DC.modal('Remover credencial', '<div class="dc-warn-box">Remove somente o valor salvo no cofre. Se existir uma variável de ambiente para este campo, ela volta a ser usada como fallback.</div>', { confirmText: 'Remover', danger: true })) return;
    const r = await DC.action(btn, () => DC.api('/api/admin/integrations/credenciais', {
      method: 'POST', body: { provedor: id, chave, remover: true }
    }), { success: 'Credencial removida. A integração foi desativada e precisa ser revalidada.' });
    if (r?.ok) await refreshAndReopen(id);
  }

  async function toggleProvider(id, ativo, input) {
    input.disabled = true;
    const endpoint = '/api/admin/integrations/estado';
    const r = await DC.api(endpoint, { method: 'POST', body: { provedor: id, ativo }, timeout: 30000 });
    input.disabled = false;
    if (!r.ok) {
      input.checked = !ativo;
      const detalhe = r.data?.resultado?.detalhe || r.data?.erro || r.error || 'Falha ao alterar a integração.';
      DC.toast(detalhe, true);
      await refreshAndReopen(id);
      return;
    }
    const detalhe = r.data?.resultado?.detalhe;
    DC.toast(ativo ? `Integração validada e ativada.${detalhe ? ' ' + detalhe : ''}` : 'Integração desativada.');
    await refreshAndReopen(id);
  }

  async function oauthProvider(id, btn) {
    const endpoint = id === 'conta_azul'
      ? '/api/admin/integrations/conta-azul/authorize-url'
      : '/api/admin/integrations/rd-station/authorize-url';
    const r = await DC.action(btn, () => DC.api(endpoint, { timeout: 30000 }));
    const url = r?.data?.url || r?.data?.authorizeUrl || r?.data?.authorizationUrl;
    if (!r?.ok || !url) return;
    window.open(url, '_blank', 'noopener');
    DC.toast('Autorização aberta em nova aba. Depois de concluir, volte aqui e use Validar e ativar.');
  }

  async function configureRdWebhooks(btn) {
    const r = await DC.action(btn, () => DC.api('/api/admin/integrations/rd-station/webhooks/configurar', {
      method: 'POST', body: {}, timeout: 30000
    }));
    if (!r?.ok) return;
    const eventos = Array.isArray(r.data?.eventos) ? r.data.eventos : [];
    const criados = eventos.filter((x) => x.acao === 'criado').length;
    const atualizados = eventos.filter((x) => x.acao === 'atualizado').length;
    DC.toast(`Webhooks do RD configurados. ${criados} criado(s), ${atualizados} atualizado(s).`);
    await refreshAndReopen('rd_station');
  }

  async function vapidAction(payload, btn, success) {
    const r = await DC.action(btn, () => DC.api('/api/admin/integrations/web-push/vapid', {
      method: 'POST', body: payload, timeout: 30000
    }), { success });
    if (r?.ok) { await refreshAndReopen('web_push'); return r; }
    if (r?.status === 409 && r.data?.codigo === 'ROTACAO_VAPID_COM_ASSINATURAS') {
      const n = Number(r.data?.assinaturas || 0);
      const ok = await DC.modal('Confirmar rotação VAPID', `<div class="dc-critical-box">Existem <b>${n}</b> dispositivo(s) inscritos na chave atual. Trocar o par pode exigir que as clientes ativem as notificações novamente.</div>`, { confirmText: 'Confirmar rotação', danger: true });
      if (ok) {
        const retry = await DC.api('/api/admin/integrations/web-push/vapid', { method: 'POST', body: { ...payload, confirmarRotacao: true }, timeout: 30000 });
        DC.toast(retry.ok ? 'Par VAPID rotacionado e validado.' : (retry.error || retry.data?.erro || 'Falha ao rotacionar VAPID.'), !retry.ok);
        if (retry.ok) await refreshAndReopen('web_push');
        return retry;
      }
    }
    return r;
  }

  function subject() { return String(document.getElementById('vapidSubjectDev')?.value || '').trim(); }
  async function generateVapid(btn) {
    const s = subject(); if (!s) return DC.toast('Informe o Subject VAPID.', true);
    await vapidAction({ acao: 'gerar', subject: s }, btn, 'Chaves VAPID geradas e validadas.');
  }
  async function importVapid(btn) {
    const s = subject();
    const publicKey = String(document.getElementById('vapidPublicDev')?.value || '').trim();
    const privateKey = String(document.getElementById('vapidPrivateDev')?.value || '').trim();
    if (!s || !publicKey || !privateKey) return DC.toast('Subject, Public Key e Private Key são obrigatórios.', true);
    await vapidAction({ acao: 'salvar', subject: s, publicKey, privateKey }, btn, 'Par VAPID salvo e validado.');
  }
  async function testVapid(btn) {
    const r = await DC.action(btn, () => DC.api('/api/admin/integrations/web-push/vapid', {
      method: 'POST', body: { acao: 'testar' }, timeout: 30000
    }));
    if (r?.ok) DC.toast(r.data?.validado ? 'VAPID válido e pareado.' : (r.data?.detalhe || 'VAPID inválido.'), !r.data?.validado);
    await load(); window.openProvider('web_push');
  }

  function historyRow(h) {
    const ok = h.detalhes?.conectado ?? h.detalhes?.ok;
    return `<div class="dc-row" style="grid-template-columns:auto 1fr auto;gap:8px"><span class="dc-muted dc-mono" style="font-size:8.6px">${h.created_at ? DC.dateTimeFmt.format(new Date(h.created_at)) : '—'}</span><span>${esc(String(h.acao || '').replace(/_/g,' '))} <span class="dc-muted">· ${esc(h.entidade_id || h.detalhes?.provedor || '')}</span></span>${ok === true ? DC.chip('OK','ok') : ok === false ? DC.chip('Falhou','bad') : ''}</div>`;
  }

  function enhancedOpenProvider(id) {
    if (window.DCObservability?.has(id)) return DCObservability.open(id);
    if (id === 'firebase') return window.DCIntegrationFirebase.open();
    const x = (I.status?.integracoes || []).find((v) => v.id === id);
    if (id === 'gemini' && !DCIntegracoes.integracao(id)) return openGeminiDrawer();
    if (!x) return;
    const catalogado = Boolean(DCIntegracoes.integracao(id));
    const historico = I.history.filter((h) => h.entidade_id === id || h.detalhes?.provedor === id);
    const ultimoTeste = historico.find((h) => h.acao === 'testou_conexao_integracao') || null;
    const testeAprovado = ultimoTeste?.detalhes?.conectado === true;
    const ultimaVerificacao = ultimoTeste?.created_at || x.ultimaVerificacao || null;
    const latencia = ultimoTeste?.detalhes?.latenciaMs ?? x.latenciaMs ?? null;
    const codigo = ultimoTeste?.detalhes?.codigo || x.codigoValidacao || null;
    const ev = historico.slice(0,15).map(historyRow).join('') || '<div class="dc-empty">Sem eventos registrados.</div>';
    const legivel = window.DCIntegrationReports.summary(x);
    const statusLegivel = '<div class="dc-int-readability is-'+legivel.tone+'"><strong>'+esc(legivel.title)+'</strong><p>'+esc(legivel.description)+'</p></div>';
    const topo = `<section class="dc-rd-overview-hero dc-int-universal-hero">
      <div class="dc-rd-overview-brand">${logo(x.id, x.nome)}<div>
        <strong>${esc(x.nome)}</strong>
        <small>${esc(GROUPS[x.grupo] || x.grupo || 'Serviço externo')}${id === 'rd_station' ? ' · somente leitura' : ''}</small>
      </div></div>
      <div class="dc-rd-overview-badges">
        ${DC.chip(...(STATE[stateOf(x)] || [stateOf(x), 'neutral']))}
        ${ultimoTeste ? DC.chip(testeAprovado ? 'Teste aprovado' : 'Teste pendente', testeAprovado ? 'ok' : 'warn') : ''}
      </div>
      ${statusLegivel}
      <details class="dc-int-tech-details"><summary>Informações técnicas do provedor</summary><p>${esc(x.detalhes || 'Nenhuma informação adicional disponível.')}</p></details>
      <div class="dc-rd-overview-kpis">
        <div><small>Ativação</small><b>${x.ativo ? 'Ativa' : 'Desativada'}</b></div>
        <div><small>Último teste real</small><b>${ultimaVerificacao ? DC.relTime(ultimaVerificacao) : 'nunca'}</b></div>
        <div><small>Latência</small><b>${latencia != null ? esc(latencia + ' ms') : '—'}</b></div>
        <div><small>Resultado</small><b>${testeAprovado ? 'Aprovado' : codigo ? esc(codigo) : '—'}</b></div>
      </div>
    </section>`;
    const extras = id === 'web_push' && I.vapid
      ? `${DC.field('VAPID configurado', I.vapid.configurado ? 'Sim' : 'Não')}${DC.field('Validado', I.vapid.validado ? 'Sim' : 'Não')}${DC.field('Aparelhos inscritos', I.vapid.assinaturas ?? '—')}`
      : '';
    const footer = [
      id === 'gemini' ? '<button class="dc-btn" onclick="openGeminiDrawer()">Mensagem diária</button>' : '',
      id === 'rd_station' ? '<button class="dc-btn" onclick="DCIntegrationEditor.configureRdWebhooks(this)">Configurar webhooks</button><button class="dc-btn" onclick="DCIntegrationEditor.oauthProvider(\'rd_station\',this)">Autorizar RD Station</button>' : '',
      id === 'conta_azul' ? '<button class="dc-btn" onclick="DCIntegrationEditor.oauthProvider(\'conta_azul\',this)">Autorizar Conta Azul</button>' : '',
      canTest(id) ? `<button class="dc-btn primary" onclick="testProvider('${id}',this)">Testar conexão real</button>` : ''
    ].join('');
    if (catalogado) {
      DCIntegracoes.abrir(id, { topo, credenciais: editorCredenciais(id), eventos: ev, extras, rodape: footer }, () => enhancedOpenProvider(id));
    } else {
      // Em indisponibilidade do catálogo, nunca recuar ao layout antigo.
      // Mostra somente dados disponíveis (sem inventar funções) com a mesma navegação.
      DCIntegracoes.abrirLivre(id, x.nome, [
        ['visao', 'Visão', topo + (extras || '')],
        ['credenciais', 'Credenciais', editorCredenciais(id)],
        ['historico', 'Histórico', ev],
      ], footer);
    }
    if(id==='web_push'){const root=document.querySelector('[data-push-firebase-settings]');if(root&&window.DCPushFirebase)void DCPushFirebase.mount(root);}
    window.lucide?.createIcons();
  }

  const oldTest = window.testProvider;
  async function enhancedTestProvider(id, btn) {
    if (id === 'web_push') return testVapid(btn);
    if (id === 'firebase') return window.DCIntegrationFirebase.test(btn);
    return oldTest(id, btn);
  }

  window.DCIntegrationEditor = { saveCredential, removeCredential, toggleProvider, oauthProvider, configureRdWebhooks, generateVapid, importVapid, testVapid };
  window.openProvider = enhancedOpenProvider;
  window.testProvider = enhancedTestProvider;
})();
