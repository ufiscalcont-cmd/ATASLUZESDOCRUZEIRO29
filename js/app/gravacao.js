// Gravação da sessão pelo microfone.
(function (App) {
  const { $, toast } = App;
  let gravador = null, partes = [], arquivo = null, inicio = 0, acumulado = 0, relogio = null, wakeLock = null;

  function tipo() {
    const opcoes = ['audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm'];
    return opcoes.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  }

  const decorrido = () => acumulado + (gravador?.state === 'recording' ? Date.now() - inicio : 0);
  const formatar = (ms) => { const s = Math.floor(ms / 1000); return [s / 3600, (s % 3600) / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':'); };
  const tick = () => { $('#cronometro').textContent = formatar(decorrido()); };

  function mostrarPronta(f, aviso) {
    arquivo = f;
    $('#player-gravacao').src = URL.createObjectURL(f);
    $('#gravacao-pronta').hidden = false;
    if (aviso) toast(aviso);
  }

  async function alternar() {
    if (gravador && gravador.state !== 'inactive') { gravador.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia) return toast('Este navegador não permite gravar áudio. Use Chrome, Edge ou Safari atualizados.', true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
      const t = tipo();
      gravador = new MediaRecorder(stream, { ...(t ? { mimeType: t } : {}), audioBitsPerSecond: 48000 });
      partes = []; acumulado = 0; inicio = Date.now();
      gravador.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
      gravador.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        clearInterval(relogio); wakeLock?.release?.(); wakeLock = null;
        const mime = (gravador.mimeType || t || 'audio/webm').split(';')[0];
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        mostrarPronta(new File(partes, `sessao-${App.ata.data || Ata.hojeISO()}.${ext}`, { type: mime }), 'Gravação concluída. Agora clique em "Gerar ata com IA".');
        $('#btn-gravar').classList.remove('gravando'); $('#txt-gravar').textContent = 'Nova gravação';
        $('#btn-pausar').disabled = true; $('#btn-pausar').textContent = 'Pausar';
      };
      gravador.start(10000);
      try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (_) { /* opcional */ }
      relogio = setInterval(tick, 500);
      $('#btn-gravar').classList.add('gravando'); $('#txt-gravar').textContent = 'Parar gravação';
      $('#btn-pausar').disabled = false; $('#gravacao-pronta').hidden = true;
    } catch (e) { toast('Não foi possível acessar o microfone: ' + e.message, true); }
  }

  function pausar() {
    if (!gravador) return;
    if (gravador.state === 'recording') { gravador.pause(); acumulado += Date.now() - inicio; $('#btn-pausar').textContent = 'Retomar'; }
    else if (gravador.state === 'paused') { gravador.resume(); inicio = Date.now(); $('#btn-pausar').textContent = 'Pausar'; }
  }

  function ligar() {
    $('#btn-gravar').onclick = alternar;
    $('#btn-pausar').onclick = pausar;
    $('#btn-baixar-gravacao').onclick = () => arquivo && Exportar.baixar(arquivo, arquivo.name);
    window.addEventListener('beforeunload', (e) => {
      if (gravador?.state === 'recording' || gravador?.state === 'paused') { e.preventDefault(); e.returnValue = ''; }
    });
  }

  App.gravacao = { ligar, arquivo: () => arquivo };
})(window.App);
