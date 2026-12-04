// Atualização automática (aviso de nova versão) e instalação como aplicativo.
(function (App) {
  const { $, toast } = App;
  let pedidoInstalacao = null;

  function avisarNovaVersao(reg) {
    const barra = $('#aviso-versao');
    barra.hidden = false;
    $('#btn-atualizar-versao').onclick = () => {
      if (reg.waiting) reg.waiting.postMessage('ATUALIZAR');
      else location.reload();
    };
  }

  async function registrar() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      if (!reg) return;
      const vigiar = (sw) => sw && sw.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) avisarNovaVersao(reg);
      });
      if (reg.waiting && navigator.serviceWorker.controller) avisarNovaVersao(reg);
      vigiar(reg.installing);
      reg.addEventListener('updatefound', () => vigiar(reg.installing));
      let recarregando = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (recarregando) return;
        recarregando = true;
        App.salvarLocal();
        location.reload();
      });
      // confere se há versão nova a cada 30 minutos e quando a tela volta a ficar visível
      const conferir = () => reg.update().catch(() => {});
      setInterval(conferir, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') conferir(); });
    } catch (e) { console.warn('Service worker não registrado:', e.message); }
  }

  function ligar() {
    const v = window.VERSAO_APP || {};
    $('#versao-app').textContent = v.codigo ? `Versão ${v.codigo}${v.data ? ' · ' + v.data : ''}` : 'Versão de desenvolvimento';
    // botão "Instalar app" (Chrome, Edge e Android oferecem esse evento)
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); pedidoInstalacao = e; $('#btn-instalar').hidden = false;
    });
    $('#btn-instalar').onclick = async () => {
      if (!pedidoInstalacao) return;
      pedidoInstalacao.prompt();
      const r = await pedidoInstalacao.userChoice;
      if (r.outcome === 'accepted') toast('App instalado. Ele aparece junto com os outros aplicativos.');
      pedidoInstalacao = null; $('#btn-instalar').hidden = true;
    };
    window.addEventListener('appinstalled', () => { $('#btn-instalar').hidden = true; });
    window.addEventListener('online', () => toast('Conexão de volta.'));
    window.addEventListener('offline', () => toast('Sem internet: dá para preencher e salvar neste aparelho; IA e Drive voltam quando a conexão voltar.', true));
    registrar();
  }

  App.atualizacao = { ligar };
})(window.App);
