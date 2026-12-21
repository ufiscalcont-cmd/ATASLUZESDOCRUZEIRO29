// Senha do sistema: tela de bloqueio, criar/trocar/remover senha e trancamento automático.
(function (App) {
  const { $, toast } = App;
  const MIN_SENHA = 8;
  let ultimaAtividade = Date.now();
  let escondidaEm = null;

  // ---------- tela de bloqueio ----------
  // Resolve quando o sistema estiver destrancado (ou não tiver senha)
  function portao() {
    if (!Cofre.ativo()) return Promise.resolve();
    const tela = $('#tela-cofre');
    tela.hidden = false;
    document.body.classList.add('trancado');
    $('#cofre-senha').focus();
    let erros = 0;
    return new Promise((ok) => {
      $('#cofre-form').onsubmit = async (e) => {
        e.preventDefault();
        const senha = $('#cofre-senha').value;
        if (!senha) return;
        const btn = $('#cofre-entrar'); btn.disabled = true; btn.textContent = 'Abrindo…';
        $('#cofre-erro').textContent = '';
        const certo = await Cofre.destrancar(senha);
        btn.disabled = false; btn.textContent = 'Entrar';
        if (certo) {
          $('#cofre-senha').value = '';
          tela.hidden = true; document.body.classList.remove('trancado');
          ok();
          return;
        }
        erros++;
        $('#cofre-senha').select();
        $('#cofre-erro').textContent = erros >= 5 ? 'Senha incorreta. Aguarde alguns segundos para tentar de novo.' : 'Senha incorreta.';
        if (erros >= 5) { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, Math.min(60, 5 * (erros - 4)) * 1000); }
      };
      $('#cofre-esqueci').onclick = esqueci;
    });
  }

  function esqueci() {
    if (!confirm('Sem a senha, as atas guardadas NESTE APARELHO não podem ser abertas (a criptografia não tem "porta dos fundos").\n\n'
      + 'O que estiver no seu Google Drive continua lá e pode ser aberto de novo depois.\n\nQuer apagar os dados deste aparelho e começar do zero?')) return;
    if (!confirm('Tem certeza? Esta ação apaga as atas, configurações e gravações guardadas neste aparelho.')) return;
    Cofre.apagarTudo();
    try { indexedDB.deleteDatabase('atas-gravacoes'); } catch (_) { /* ignora */ }
    sessionStorage.clear();
    location.reload();
  }

  async function trancar(motivo) {
    if (!Cofre.ativo()) return;
    if (App.gravacao?.gravando()) return; // nunca tranca no meio de uma gravação
    try { App.salvarLocal(); } catch (_) { /* ignora */ }
    await Cofre.terminarGravacoes();
    await Cofre.trancar();
    sessionStorage.removeItem('atas.drive.sessao'); // a sessão do Google também é encerrada
    if (motivo) sessionStorage.setItem('atas.trancado.motivo', motivo);
    location.reload();
  }

  // ---------- diálogo de senha ----------
  // Devolve { senha, nova } ou null se cancelar
  function pedirSenha({ titulo, texto, rotulo = 'Senha', pedirNova = false, pedirAtual = true }) {
    const dlg = $('#dlg-senha');
    $('#senha-titulo').textContent = titulo;
    $('#senha-texto').textContent = texto || '';
    $('#senha-rotulo-atual').firstChild.textContent = rotulo + ' ';
    $('#senha-rotulo-atual').hidden = !pedirAtual;
    $('#senha-novas').hidden = !pedirNova;
    ['#senha-atual', '#senha-nova', '#senha-confirma'].forEach((s) => { $(s).value = ''; });
    $('#senha-erro').textContent = '';
    dlg.showModal();
    (pedirAtual ? $('#senha-atual') : $('#senha-nova')).focus(); // na hora, para não roubar o foco de quem já começou a digitar
    return new Promise((ok) => {
      $('#senha-ok').onclick = (e) => {
        e.preventDefault();
        const atual = $('#senha-atual').value, nova = $('#senha-nova').value, conf = $('#senha-confirma').value;
        if (pedirAtual && !atual) { $('#senha-erro').textContent = 'Digite a senha.'; return; }
        if (pedirNova) {
          if (nova.length < MIN_SENHA) { $('#senha-erro').textContent = `A senha nova precisa ter pelo menos ${MIN_SENHA} caracteres.`; return; }
          if (nova !== conf) { $('#senha-erro').textContent = 'A confirmação não bate com a senha nova.'; return; }
        }
        dlg.close(); ok({ senha: atual, nova });
      };
      dlg.onclose = () => { if (dlg.returnValue !== 'ok') ok(null); dlg.returnValue = ''; };
      $('#senha-cancelar').onclick = (e) => { e.preventDefault(); dlg.close('cancel'); };
    });
  }

  // ---------- criar, trocar, remover ----------
  async function criar() {
    const r = await pedirSenha({
      titulo: 'Criar senha do sistema', pedirAtual: false, pedirNova: true,
      texto: 'Com a senha, as atas, as configurações (inclusive a chave da IA), as gravações e os backups ficam criptografados neste aparelho. Guarde bem a senha: sem ela, os dados deste aparelho não podem ser recuperados (o que estiver no Google Drive continua acessível).',
    });
    if (!r) return;
    try {
      App.salvarLocal();
      await Cofre.criar(r.nova);
      App.gravarConfig(); App.gravarAtas();
      await App.gravacao.cifrarGuardadas();
      await Cofre.terminarGravacoes();
      atualizarSecao(); toast('Senha criada. Os dados deste aparelho agora estão criptografados.');
    } catch (e) { toast('Não foi possível criar a senha: ' + e.message, true); }
  }

  async function trocar() {
    const r = await pedirSenha({ titulo: 'Trocar senha do sistema', rotulo: 'Senha atual', pedirNova: true, texto: 'Os dados serão criptografados de novo com a senha nova.' });
    if (!r) return;
    try { await Cofre.trocar(r.senha, r.nova); toast('Senha trocada.'); }
    catch (e) { toast(e.message, true); }
  }

  async function remover() {
    const r = await pedirSenha({ titulo: 'Remover senha do sistema', rotulo: 'Senha atual', texto: 'Sem a senha, os dados deste aparelho voltam a ficar sem criptografia: qualquer pessoa com acesso a este navegador poderá ler as atas.' });
    if (!r) return;
    try {
      await App.gravacao.decifrarGuardadas();
      await Cofre.removerSenha(r.senha);
      App.gravarConfig(); App.gravarAtas(); App.salvarLocal();
      atualizarSecao(); toast('Senha removida.');
    } catch (e) { toast(e.message, true); }
  }

  function atualizarSecao() {
    const ativo = Cofre.ativo();
    $('#senha-status').textContent = ativo
      ? '🔒 Ativada: as atas, as configurações, as gravações e os backups deste aparelho estão criptografados.'
      : '⚠ Sem senha: as atas ficam legíveis para quem abrir este navegador. Recomendado criar uma senha.';
    $('#senha-status').className = 'senha-status ' + (ativo ? 'ok' : 'alerta');
    $('#btn-senha-criar').hidden = ativo;
    $('#btn-senha-trocar').hidden = !ativo;
    $('#btn-senha-remover').hidden = !ativo;
    $('#bloqueio-linha').hidden = !ativo;
    $('#btn-trancar').hidden = !ativo;
  }

  // ---------- trancamento automático ----------
  function vigiarInatividade() {
    ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'].forEach((ev) =>
      document.addEventListener(ev, () => { ultimaAtividade = Date.now(); }, { passive: true, capture: true }));
    const limite = () => (Number(App.cfg.seguranca?.bloqueioMin) || 0) * 60000;
    setInterval(() => {
      if (Cofre.ativo() && limite() && Date.now() - ultimaAtividade > limite()) trancar('inatividade');
    }, 20000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { escondidaEm = Date.now(); return; }
      if (escondidaEm && Cofre.ativo() && limite() && Date.now() - escondidaEm > limite()) trancar('inatividade');
      escondidaEm = null;
    });
  }

  function ligar() {
    $('#btn-senha-criar').onclick = criar;
    $('#btn-senha-trocar').onclick = trocar;
    $('#btn-senha-remover').onclick = remover;
    $('#btn-trancar').onclick = () => trancar('manual');
    App.configUI.aoAbrir.push(atualizarSecao);
    atualizarSecao();
    vigiarInatividade();
    const motivo = sessionStorage.getItem('atas.trancado.motivo');
    if (motivo) {
      sessionStorage.removeItem('atas.trancado.motivo');
      if (motivo === 'inatividade') toast('O sistema foi trancado por inatividade. A sessão do Google Drive também foi encerrada.');
    }
  }

  App.seguranca = { portao, ligar, pedirSenha, trancar };
})(window.App);
