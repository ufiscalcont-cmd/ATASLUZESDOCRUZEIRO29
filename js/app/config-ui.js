// Tela de configurações, modelos de IA e backup.
(function (App) {
  const { $, $$, pegar, por, toast } = App;

  function abrir() {
    $$('[data-c]').forEach((el) => {
      const v = pegar(App.cfg, el.dataset.c);
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? '';
    });
    App.configUI.aoAbrir.forEach((f) => f());
    $('#dlg-config').showModal();
  }

  function salvar() {
    const antigos = { ...App.cfg.oficiais };
    $$('[data-c]').forEach((el) => {
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'number') v = v === '' ? '' : Number(v);
      por(App.cfg, el.dataset.c, typeof v === 'string' ? v.trim() : v);
    });
    App.configUI.aoSalvar.forEach((f) => f());
    App.cfg = Ata.normalizarConfig(App.cfg);
    App.gravarConfig();
    // oficiais vazios ou iguais aos antigos na ata atual acompanham a configuração
    for (const k of ['vm', 'vig1', 'vig2', 'orador', 'secretario']) {
      if (!App.ata.oficiais[k] || App.ata.oficiais[k] === antigos[k]) App.ata.oficiais[k] = App.cfg.oficiais[k];
    }
    if (App.ata.status !== 'final' && !App.atas.some((a) => a.id === App.ata.id)) App.ata.numero = App.proximoNumero(App.ata.grau);
    Drive.configurar(App.cfg.drive.clientId, App.nomePastaDrive());
    App.driveUI.enviarConfig();
    App.form.preencher(); toast('Configurações salvas.');
  }

  async function buscarModelos() {
    const chave = $('[data-c="ia.chave"]').value.trim();
    if (!chave) return toast('Informe a chave da API primeiro.', true);
    const btn = $('#btn-modelos'); btn.disabled = true; btn.textContent = 'Buscando…';
    try {
      const ms = await IA.listarModelos(chave);
      $('#lista-modelos').innerHTML = ms.map((m) => `<option value="${Ata.esc(m.id)}">${Ata.esc(m.nome)}</option>`).join('');
      toast(`${ms.length} modelos disponíveis. Clique no campo Modelo para escolher (os "Flash" são rápidos e baratos).`);
    } catch (e) { toast(e.message, true); }
    finally { btn.disabled = false; btn.textContent = 'Buscar modelos'; }
  }

  async function testarIA() {
    const chave = $('[data-c="ia.chave"]').value.trim(), modelo = $('[data-c="ia.modelo"]').value.trim() || 'gemini-flash-latest';
    if (!chave) return toast('Informe a chave da API primeiro.', true);
    const btn = $('#btn-testar-ia'); btn.disabled = true; btn.textContent = 'Testando…';
    try { await IA.testar(chave, modelo); toast(`IA funcionando com o modelo ${modelo}.`); }
    catch (e) { toast('Falhou: ' + e.message, true); }
    finally { btn.disabled = false; btn.textContent = 'Testar IA'; }
  }

  function exportarTudo() {
    const semChave = structuredClone(App.cfg); semChave.ia.chave = '';
    const blob = new Blob([JSON.stringify({ app: 'gerador-de-atas', versao: 1, exportadoEm: new Date().toISOString(), config: semChave, atas: App.atas }, null, 2)], { type: 'application/json' });
    Exportar.baixar(blob, `backup-atas-${Ata.hojeISO()}.json`);
  }

  async function importarTudo(e) {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      if (f.size > 30 * 1024 * 1024) throw new Error('arquivo grande demais para um backup (máx. 30 MB).');
      const j = JSON.parse(await f.text());
      if (!j || typeof j !== 'object' || (j.app && j.app !== 'gerador-de-atas')) throw new Error('não é um backup do Gerador de Atas.');
      if (j.config) { const chave = App.cfg.ia.chave; App.cfg = Ata.normalizarConfig(j.config); if (!App.cfg.ia.chave) App.cfg.ia.chave = chave; App.gravarConfig(); }
      if (Array.isArray(j.atas)) {
        const ids = new Set(App.atas.map((a) => a.id));
        j.atas.slice(0, 5000).map((a) => Ata.normalizarAta(a, App.cfg)).forEach((a) => { if (!ids.has(a.id)) { App.atas.push(a); ids.add(a.id); } });
        App.gravarAtas();
      }
      $('#dlg-config').close(); abrir();
      toast(`Backup importado: ${(j.atas || []).length} ata(s) e configurações. Confira e clique em Salvar.`);
    } catch (err) { toast('Arquivo de backup inválido: ' + err.message, true); }
  }

  function ligar() {
    $('#btn-config').onclick = abrir;
    $('#dlg-config').addEventListener('close', () => { if ($('#dlg-config').returnValue === 'ok') salvar(); });
    $('#btn-modelos').onclick = buscarModelos;
    $('#btn-testar-ia').onclick = testarIA;
    $('#btn-exportar').onclick = exportarTudo;
    $('#arq-importar').onchange = importarTudo;
  }

  App.configUI = { abrir, salvar, ligar, aoAbrir: [], aoSalvar: [] };
})(window.App);
