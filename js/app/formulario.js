// Formulário: liga os campos (data-f) ao estado da ata e atualiza a prévia.
(function (App) {
  const { $, $$, pegar, por } = App;

  function preencher() {
    $$('[data-f]').forEach((el) => {
      const v = pegar(App.ata, el.dataset.f);
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? '';
    });
    condicionais();
    App.previa.atualizar();
    App.$('#marca-loja').textContent = `Loja Maçônica ${App.cfg.loja.nome} nº ${App.cfg.loja.numero}`;
    App.form.aoPreencher.forEach((f) => f());
  }

  function condicionais() {
    $$('[data-mostrar]').forEach((el) => {
      const [cam, val] = el.dataset.mostrar.split('=');
      el.hidden = String(pegar(App.ata, cam)) !== val;
    });
  }

  let tRascunho;
  function aoEditar(e) {
    const el = e.target;
    if (!el.dataset || !el.dataset.f) return;
    const campo = el.dataset.f;
    const v = el.type === 'checkbox' ? el.checked : el.value;
    por(App.ata, campo, v);
    if (campo === 'grau' && App.ata.status !== 'final') {
      App.ata.numero = App.proximoNumero(v);
      $('[data-f="numero"]').value = App.ata.numero;
    }
    if ((campo === 'atos' || campo === 'expedientes') && !String(v).trim() && App.ata.pdfResumido) App.ata.pdfResumido[campo] = false;
    App.form.aoEditarCampo.forEach((f) => f(campo, v));
    condicionais();
    App.previa.atualizar();
    clearTimeout(tRascunho);
    tRascunho = setTimeout(() => App.gravar(App.CH.rascunho, App.ata), 400);
  }

  function ligar() {
    document.addEventListener('input', aoEditar);
    document.addEventListener('change', aoEditar);
  }

  App.form = { preencher, condicionais, ligar, aoEditarCampo: [], aoPreencher: [] };
})(window.App);
