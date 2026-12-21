// Ponto de partida: liga cada módulo à tela e carrega a ata atual.
(async function (App) {
  // com senha do sistema, nada é carregado antes de destrancar
  await App.seguranca.portao();
  App.carregarEstado();

  App.$('#lista-tipos').innerHTML = Ata.TIPOS.map((t) => `<option value="${Ata.esc(t)}">`).join('');

  const modulos = ['form', 'sessao', 'historico', 'configUI', 'driveUI', 'iaUI', 'pdfsUI', 'gravacao', 'exportarUI',
    'quadro', 'desfazer', 'reescrever', 'livro', 'atualizacao', 'seguranca'];
  for (const m of modulos) {
    try { App[m]?.ligar?.(); } catch (e) { console.error('Falha ao iniciar o módulo', m, e); }
  }

  App.form.preencher();
  App.iaUI.limpar();
  if (!App.cfg.oficiais.vm && !App.atas.length) {
    setTimeout(() => App.toast('Bem-vindo! Comece pelas Configurações: oficiais, numeração e chave da IA.'), 600);
  }
  App.pronto = true;
  document.body.dataset.pronto = '1';
  (App.aoIniciar || []).forEach((f) => { try { f(); } catch (e) { console.error(e); } });
})(window.App);
