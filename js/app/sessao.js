// Ciclo de vida da ata: nova, duplicar, finalizar.
(function (App) {
  const { toast } = App;

  function nova() {
    if (!confirm('Começar uma nova ata? A atual fica salva no Histórico.')) return;
    App.salvar(true);
    App.trocarAta(Ata.novaAta(App.cfg));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast('Nova ata iniciada.');
  }

  function duplicar(base) {
    const n = Ata.novaAta(App.cfg);
    const limpa = {
      ...structuredClone(base), id: n.id, status: 'rascunho', criadoEm: n.criadoEm, atualizadoEm: n.atualizadoEm,
      numero: App.proximoNumero(base.grau), data: n.data, dataLavratura: n.dataLavratura,
      ordemDoDia: '', expedientes: '', atos: '', propostas: '', saudacao: '', visitantesNomes: '', visitantesQtd: '', sinteseManual: '',
      observacoesIA: '', palavra: { sul: '', norte: '', oriente: '' }, pdfResumido: {}, balaustre: { ...n.balaustre },
    };
    delete limpa.driveId;
    return Ata.normalizarAta(limpa, App.cfg);
  }

  function finalizar() {
    const a = App.ata;
    if (!confirm(`Finalizar a sessão de ${a.grau.toLowerCase()} nº ${a.numero}? A numeração do grau passa a contar a partir dela.`)) return;
    a.status = 'final';
    const n = Number(a.numero) || 0;
    if (n > (Number(App.cfg.contadores[a.grau]) || 0)) {
      App.cfg.contadores[a.grau] = n; App.gravarConfig(); App.driveUI.enviarConfig();
    }
    App.salvar(true); App.previa.atualizar(); toast('Ata finalizada e numeração atualizada.');
  }

  function ligar() {
    App.$('#btn-nova').onclick = nova;
    App.$('#btn-finalizar').onclick = finalizar;
    App.$('#btn-salvar').onclick = () => App.salvar();
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); App.salvar(); }
    });
  }

  App.sessao = { nova, duplicar, finalizar, ligar };
})(window.App);
