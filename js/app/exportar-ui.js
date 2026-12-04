// Botões de saída: Word, PDF/impressão e copiar texto.
(function (App) {
  const { $, toast, horaAgora } = App;
  const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  async function baixarDocx() {
    try {
      const est = Ata.montar(App.ata, App.cfg);
      const blob = await Exportar.gerarDocx(est, App.cfg);
      Exportar.baixar(blob, est.nomeArquivo + '.docx');
      App.salvar(true);
      if (Drive.estado().conectado && App.cfg.drive.salvarDocumentos) {
        const id = App.ata.id;
        App.driveUI.enfileirar(() => Drive.salvarDocumento(blob, est.nomeArquivo + '.docx', MIME_DOCX, id)
          .then(() => App.driveUI.status(`☁ Ata e Word salvos no Drive às ${horaAgora()}`, 'ok'))
          .catch((e) => toast('Word não foi para o Drive: ' + e.message, true)));
      }
    } catch (e) { toast('Erro ao gerar o Word: ' + e.message, true); console.error(e); }
  }

  async function copiarTexto() {
    const txt = Ata.paraTexto(Ata.montar(App.ata, App.cfg));
    try { await navigator.clipboard.writeText(txt); toast('Texto copiado.'); }
    catch (_) { toast('Não foi possível copiar automaticamente.', true); }
  }

  function ligar() {
    $('#btn-docx').onclick = baixarDocx;
    $('#btn-pdf').onclick = () => { App.salvar(true); Exportar.imprimir(Ata.montar(App.ata, App.cfg), App.cfg); };
    $('#btn-copiar').onclick = copiarTexto;
  }

  App.exportarUI = { ligar, MIME_DOCX };
})(window.App);
