// Google Drive na interface: conectar, salvar, sincronizar configurações.
(function (App) {
  const { $, toast, horaAgora } = App;
  let fila = Promise.resolve();

  function status(txt, tipo = '') { const el = $('#status-drive'); el.textContent = txt; el.className = 'status-drive ' + tipo; }

  // Enfileira as gravações no Drive para não criar arquivos duplicados
  function enfileirar(tarefa) { fila = fila.then(tarefa, tarefa); return fila; }

  function salvarNoDrive(a, silencioso = true) {
    const copia = structuredClone(a);
    return enfileirar(async () => {
      status('Salvando no Drive…');
      try {
        const r = await Drive.salvarAta(copia, Ata.montar(copia, App.cfg).nomeArquivo);
        const alvo = App.atas.find((x) => x.id === copia.id);
        if (alvo) { alvo.driveId = r.id; App.gravarAtas(); }
        if (App.ata.id === copia.id) App.ata.driveId = r.id;
        status(`☁ Salvo no Drive às ${horaAgora()}`, 'ok');
        if (!silencioso) toast('Ata salva no Google Drive.');
      } catch (e) {
        status('⚠ Não salvou no Drive', 'erro');
        toast(e.message, true); console.error(e);
      }
    });
  }

  function atualizarBotao(st = Drive.estado()) {
    const b = $('#btn-drive');
    b.classList.toggle('on', st.conectado);
    $('#txt-drive').textContent = st.conectado ? (st.email ? st.email.split('@')[0] : 'Drive conectado') : 'Conectar Drive';
    b.title = st.conectado ? `Conectado ao Google Drive (${st.email}). Clique para ver as atas do Drive.` : 'Entrar com a conta Google e salvar as atas no Drive';
    $('#btn-drive-sair').hidden = !st.conectado;
    if (!st.conectado && localStorage.getItem('atas.drive.lembrar')) status('Drive desconectado — clique em "Conectar Drive"');
  }

  async function conectar() {
    if (!App.cfg.drive.clientId) { toast('Primeiro informe o ID do cliente do Google em Configurações → Google Drive.', true); return App.configUI.abrir(); }
    const pedido = Drive.garantirToken(); // precisa sair antes de qualquer await (pop-up)
    try {
      await pedido;
      status('Conectado ao Drive. Sincronizando…');
      await sincronizarConfig();
      const soLocais = App.atas.filter((a) => !a.driveId);
      if (soLocais.length && confirm(`Conectado ao Google Drive.\n\nHá ${soLocais.length} ata(s) salva(s) só neste aparelho. Enviar para o Drive agora?`)) {
        for (const a of soLocais) await salvarNoDrive(a);
      }
      if (App.atas.some((a) => a.id === App.ata.id)) await salvarNoDrive(App.ata);
      status('☁ Drive conectado', 'ok');
      toast('Google Drive conectado. As atas salvas vão para a pasta da Loja no seu Drive.');
    } catch (e) { toast(e.message, true); status('⚠ Drive não conectado', 'erro'); }
  }

  // A chave da IA só vai para o Drive se o usuário marcar essa opção
  function configParaDrive() {
    const c = structuredClone(App.cfg);
    if (!c.drive.salvarChave) c.ia.chave = '';
    delete c.drive.clientId;
    return c;
  }

  function enviarConfig() {
    if (Drive.estado().conectado && App.cfg.drive.salvarConfig) return Drive.salvarConfig(configParaDrive()).catch((e) => toast(e.message, true));
    return Promise.resolve();
  }

  async function sincronizarConfig() {
    if (!App.cfg.drive.salvarConfig) return;
    try {
      const remota = await Drive.lerConfig();
      const c = App.cfg;
      const localVazia = !c.oficiais.vm && !c.oficiais.secretario && !c.ia.chave;
      if (remota && (localVazia || confirm('Encontrei configurações salvas no seu Drive (oficiais, numeração, quadro de obreiros).\n\nOK = usar as do Drive\nCancelar = manter as deste aparelho e atualizar o Drive'))) {
        const { clientId } = c.drive, chaveLocal = c.ia.chave;
        App.cfg = Ata.normalizarConfig(remota);
        App.cfg.drive.clientId = clientId;
        if (!App.cfg.ia.chave) App.cfg.ia.chave = chaveLocal;
        App.gravarConfig(); App.form.preencher();
      } else {
        await Drive.salvarConfig(configParaDrive());
      }
    } catch (e) { console.warn('config Drive', e); }
  }

  function ligar() {
    $('#btn-drive').onclick = () => {
      if (Drive.estado().conectado) App.historico.abrir('drive');
      else conectar();
    };
    $('#btn-drive-sair').onclick = () => { Drive.sair(); status(''); toast('Google Drive desconectado neste aparelho.'); };
    Drive.aoMudar(atualizarBotao);
    Drive.configurar(App.cfg.drive.clientId, App.nomePastaDrive());
    atualizarBotao();
  }

  App.driveUI = { salvarNoDrive, enfileirar, conectar, enviarConfig, status, ligar };
})(window.App);
