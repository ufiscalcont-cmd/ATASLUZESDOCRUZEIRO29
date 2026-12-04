// "✦ IA" ao lado de cada seção: refaz só aquele trecho, com uma orientação (mais curto, mais formal…).
(function (App) {
  const { $, $$, pegar, por, toast } = App;
  const CAMPOS = {
    atos: 'Atos e Decretos', expedientes: 'Expedientes', propostas: 'Propostas e Informações', ordemDoDia: 'Ordem do Dia',
    saudacao: 'Saudação aos Irmãos Visitantes', 'palavra.sul': 'Palavra a bem da Ordem — Sul',
    'palavra.norte': 'Palavra a bem da Ordem — Norte', 'palavra.oriente': 'Palavra a bem da Ordem — Oriente',
    'balaustre.texto': 'Balaústre', sinteseManual: 'Síntese',
  };
  let campoAtual = null;

  function abrir(campo) {
    if (!App.iaUI.exigirChave()) return;
    campoAtual = campo;
    $('#reescrever-titulo').textContent = `Refazer com IA: ${CAMPOS[campo]}`;
    $('#reescrever-instrucao').value = '';
    $('#reescrever-notas').hidden = !App.ata.transcricao;
    $('#reescrever-status').textContent = '';
    $('#dlg-reescrever').showModal();
  }

  async function executar() {
    const campo = campoAtual;
    const instrucao = $('#reescrever-instrucao').value.trim();
    const usarNotas = $('#reescrever-usar-notas').checked && !!App.ata.transcricao;
    const texto = String(pegar(App.ata, campo) || '');
    if (!texto.trim() && !usarNotas) { $('#reescrever-status').textContent = 'O campo está vazio. Escreva algo ou use as notas da sessão.'; return; }
    const btn = $('#reescrever-ok'); btn.disabled = true;
    $('#reescrever-status').textContent = 'A IA está reescrevendo…';
    App.desfazer.guardar(`refazer ${CAMPOS[campo]}`);
    try {
      const novo = await IA.reescreverCampo({
        chave: App.cfg.ia.chave, modelo: App.cfg.ia.modelo || 'gemini-flash-latest', rotulo: CAMPOS[campo], texto,
        transcricao: usarNotas ? App.ata.transcricao : '', instrucao, contexto: { loja: App.cfg.loja },
      });
      if (!novo) throw new Error('A IA não devolveu texto.');
      por(App.ata, campo, novo);
      App.ata = Ata.normalizarAta(App.ata, App.cfg);
      App.salvar(true); App.form.preencher();
      $('#dlg-reescrever').close();
      App.desfazer.oferecer(`${CAMPOS[campo]} refeito pela IA.`);
    } catch (e) {
      App.desfazer.descartarUltima();
      $('#reescrever-status').textContent = 'Erro: ' + e.message;
    } finally { btn.disabled = false; }
  }

  function ligar() {
    // coloca o botão "✦ IA" no rótulo de cada campo de texto da ata
    for (const campo of Object.keys(CAMPOS)) {
      const area = $(`textarea[data-f="${campo}"]`);
      const rotulo = area?.closest('label');
      if (!rotulo) continue;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'mini-ia'; b.textContent = '✦ IA';
      b.title = `Refazer "${CAMPOS[campo]}" com a IA`;
      b.addEventListener('click', (e) => { e.preventDefault(); abrir(campo); });
      rotulo.insertBefore(b, area);
    }
    $$('[data-sugestao]').forEach((c) => { c.onclick = () => { $('#reescrever-instrucao').value = c.dataset.sugestao; }; });
    $('#reescrever-ok').onclick = (e) => { e.preventDefault(); executar(); };
  }

  App.reescrever = { ligar, abrir };
})(window.App);
