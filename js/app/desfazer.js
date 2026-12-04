// Desfazer o que a IA fez: guarda uma cópia da ata antes de cada ação da IA.
(function (App) {
  const { $, toast } = App;
  const pilha = []; // [{ ataId, rotulo, copia }]

  function atualizarBotao() {
    const ultimo = pilha[pilha.length - 1];
    const b = $('#btn-desfazer-ia');
    b.hidden = !ultimo || ultimo.ataId !== App.ata.id;
    if (ultimo) b.textContent = `↶ Desfazer: ${ultimo.rotulo}`;
  }

  // Chamar ANTES de a IA mexer na ata
  function guardar(rotulo) {
    pilha.push({ ataId: App.ata.id, rotulo, copia: structuredClone(App.ata) });
    if (pilha.length > 10) pilha.shift();
  }

  // Chamar DEPOIS que a IA terminou, para oferecer o desfazer
  function oferecer(msg) {
    atualizarBotao();
    toast(msg, false, { rotulo: 'Desfazer', fn: desfazer });
  }

  // Se a IA falhou, descarta a cópia guardada
  function descartarUltima() { pilha.pop(); atualizarBotao(); }

  function desfazer() {
    const ultimo = pilha.pop();
    if (!ultimo || ultimo.ataId !== App.ata.id) { atualizarBotao(); return toast('Nada para desfazer nesta ata.', true); }
    App.ata = Ata.normalizarAta(ultimo.copia, App.cfg);
    App.salvar(true);
    App.form.preencher();
    App.iaUI.limpar();
    atualizarBotao();
    toast(`Desfeito: ${ultimo.rotulo}. A ata voltou a ser como estava antes.`);
  }

  function ligar() {
    $('#btn-desfazer-ia').onclick = desfazer;
    App.form.aoPreencher.push(atualizarBotao);
  }

  App.desfazer = { guardar, oferecer, descartarUltima, desfazer, ligar };
})(window.App);
