// Gravação da sessão pelo microfone.
// Cada pedaço de 10 segundos é guardado no próprio aparelho (IndexedDB). Se o navegador fechar,
// travar ou a bateria acabar, a gravação pode ser recuperada ao abrir o sistema de novo.
(function (App) {
  const { $, toast } = App;
  const BANCO = 'atas-gravacoes', VALIDADE_DIAS = 7;
  let gravador = null, partes = [], arquivo = null, inicio = 0, acumulado = 0, relogio = null, wakeLock = null;
  let atual = null; // { id, mime, criadaEm, duracaoMs, estado, seq }
  let arquivoRecuperadoId = null;

  // ---------- IndexedDB ----------
  let bancoPromessa = null;
  function banco() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('sem IndexedDB'));
    bancoPromessa ??= new Promise((ok, falha) => {
      const r = indexedDB.open(BANCO, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore('gravacoes', { keyPath: 'id' });
        db.createObjectStore('pedacos', { keyPath: ['grav', 'seq'] });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => falha(r.error);
    });
    return bancoPromessa;
  }
  async function op(lojas, modo, fn) {
    const db = await banco();
    return new Promise((ok, falha) => {
      const tx = db.transaction(lojas, modo);
      let res;
      Promise.resolve(fn(tx)).then((v) => { res = v; });
      tx.oncomplete = () => ok(res);
      tx.onerror = () => falha(tx.error);
      tx.onabort = () => falha(tx.error);
    });
  }
  const pedido = (r) => new Promise((ok, falha) => { r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); });

  const salvarMeta = (m) => op(['gravacoes'], 'readwrite', (tx) => tx.objectStore('gravacoes').put(m)).catch((e) => console.warn(e));
  // com senha do sistema, cada pedaço é cifrado antes de ir para o aparelho
  async function salvarPedaco(grav, seq, blob) {
    const registro = Cofre.ativo()
      ? { grav, seq, cif: await Cofre.cifrarBytes(await blob.arrayBuffer()), tipo: blob.type }
      : { grav, seq, blob };
    return op(['pedacos'], 'readwrite', (tx) => tx.objectStore('pedacos').put(registro));
  }
  const listarMetas = () => op(['gravacoes'], 'readonly', (tx) => pedido(tx.objectStore('gravacoes').getAll())).catch(() => []);

  async function lerPedacos(id) {
    return op(['pedacos'], 'readonly', (tx) => pedido(tx.objectStore('pedacos').getAll(IDBKeyRange.bound([id, 0], [id, Infinity]))))
      .then((ps) => Promise.all(ps.sort((a, b) => a.seq - b.seq).map(async (p) =>
        (p.cif ? new Blob([await Cofre.decifrarBytes(p.cif)], { type: p.tipo || '' }) : p.blob))));
  }

  async function apagar(id) {
    await op(['gravacoes', 'pedacos'], 'readwrite', (tx) => {
      tx.objectStore('gravacoes').delete(id);
      tx.objectStore('pedacos').delete(IDBKeyRange.bound([id, 0], [id, Infinity]));
    }).catch((e) => console.warn(e));
  }

  // ---------- gravação ----------
  function tipo() {
    const opcoes = ['audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm'];
    return opcoes.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  }
  const extensao = (mime) => (mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm');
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
      const mime = (gravador.mimeType || t || 'audio/webm').split(';')[0];
      partes = []; acumulado = 0; inicio = Date.now();
      atual = { id: 'g' + Date.now(), mime, criadaEm: new Date().toISOString(), duracaoMs: 0, estado: 'gravando', seq: 0, ataId: App.ata.id };
      navigator.storage?.persist?.().catch(() => {});
      salvarMeta(atual);
      let avisouFalha = false;
      gravador.ondataavailable = (e) => {
        if (!e.data.size) return;
        partes.push(e.data);
        const seq = atual.seq++;
        atual.duracaoMs = decorrido();
        salvarPedaco(atual.id, seq, e.data).then(() => salvarMeta({ ...atual })).catch((err) => {
          if (!avisouFalha) { avisouFalha = true; toast('Atenção: não estou conseguindo guardar a gravação no aparelho (pouco espaço?). Não feche a página.', true); }
          console.warn(err);
        });
      };
      gravador.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        clearInterval(relogio); wakeLock?.release?.(); wakeLock = null;
        atual.estado = 'concluida'; atual.duracaoMs = decorrido();
        setTimeout(() => salvarMeta({ ...atual }), 300); // depois do último pedaço
        arquivoRecuperadoId = atual.id;
        mostrarPronta(new File(partes, `sessao-${App.ata.data || Ata.hojeISO()}.${extensao(mime)}`, { type: mime }), 'Gravação concluída. Agora clique em "Gerar ata com IA".');
        $('#btn-gravar').classList.remove('gravando'); $('#txt-gravar').textContent = 'Nova gravação';
        $('#btn-pausar').disabled = true; $('#btn-pausar').textContent = 'Pausar';
      };
      gravador.start(10000);
      try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (_) { /* opcional */ }
      relogio = setInterval(tick, 500);
      $('#btn-gravar').classList.add('gravando'); $('#txt-gravar').textContent = 'Parar gravação';
      $('#btn-pausar').disabled = false; $('#gravacao-pronta').hidden = true; $('#aviso-recuperar').hidden = true;
    } catch (e) { toast('Não foi possível acessar o microfone: ' + e.message, true); }
  }

  function pausar() {
    if (!gravador) return;
    if (gravador.state === 'recording') { gravador.pause(); acumulado += Date.now() - inicio; $('#btn-pausar').textContent = 'Retomar'; gravador.requestData(); }
    else if (gravador.state === 'paused') { gravador.resume(); inicio = Date.now(); $('#btn-pausar').textContent = 'Pausar'; }
  }

  // ---------- recuperação ----------
  async function procurarRecuperaveis() {
    const metas = await listarMetas();
    const limite = Date.now() - VALIDADE_DIAS * 864e5;
    for (const m of metas) if (Date.parse(m.criadaEm) < limite || m.estado === 'usada') apagar(m.id);
    const pendente = metas.filter((m) => m.estado !== 'usada' && Date.parse(m.criadaEm) >= limite && m.seq > 0)
      .sort((a, b) => b.criadaEm.localeCompare(a.criadaEm))[0];
    if (!pendente) return;
    const quando = new Date(pendente.criadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const interrompida = pendente.estado === 'gravando';
    $('#aviso-recuperar-txt').textContent = interrompida
      ? `Encontrei uma gravação de ${formatar(pendente.duracaoMs)} iniciada em ${quando} que foi interrompida (a página fechou antes de parar).`
      : `Há uma gravação de ${formatar(pendente.duracaoMs)} feita em ${quando} que ainda não virou ata.`;
    $('#aviso-recuperar').hidden = false;
    $('#btn-recuperar').onclick = async () => {
      const blobs = await lerPedacos(pendente.id);
      if (!blobs.length) { toast('Não encontrei os pedaços dessa gravação.', true); return; }
      arquivoRecuperadoId = pendente.id;
      App.iaUI.selecionarAba('gravar');
      mostrarPronta(new File(blobs, `sessao-recuperada-${pendente.criadaEm.slice(0, 10)}.${extensao(pendente.mime)}`, { type: pendente.mime }),
        'Gravação recuperada. Ouça para conferir e clique em "Gerar ata com IA".');
      $('#aviso-recuperar').hidden = true;
      if (pendente.estado === 'gravando') salvarMeta({ ...pendente, estado: 'concluida' });
    };
    $('#btn-descartar-gravacao').onclick = async () => {
      if (!confirm('Descartar essa gravação? Ela será apagada deste aparelho.')) return;
      await apagar(pendente.id); $('#aviso-recuperar').hidden = true; toast('Gravação descartada.');
    };
  }

  // Depois que a ata foi gerada a partir da gravação, ela não precisa mais ser oferecida
  async function marcarUsada() {
    if (!arquivoRecuperadoId) return;
    const id = arquivoRecuperadoId; arquivoRecuperadoId = null;
    await apagar(id);
  }

  function ligar() {
    $('#btn-gravar').onclick = alternar;
    $('#btn-pausar').onclick = pausar;
    $('#btn-baixar-gravacao').onclick = () => arquivo && Exportar.baixar(arquivo, arquivo.name);
    window.addEventListener('beforeunload', (e) => {
      if (gravador?.state === 'recording' || gravador?.state === 'paused') { e.preventDefault(); e.returnValue = ''; }
    });
    procurarRecuperaveis().catch((e) => console.warn('recuperação', e));
  }

  const gravando = () => gravador?.state === 'recording' || gravador?.state === 'paused';

  // Ao criar a senha do sistema, cifra também as gravações que já estavam guardadas
  async function cifrarGuardadas() {
    const db = await banco().catch(() => null);
    if (!db) return;
    const todos = await op(['pedacos'], 'readonly', (tx) => pedido(tx.objectStore('pedacos').getAll())).catch(() => []);
    for (const p of todos.filter((x) => x.blob && !x.cif)) {
      const cif = await Cofre.cifrarBytes(await p.blob.arrayBuffer());
      await op(['pedacos'], 'readwrite', (tx) => tx.objectStore('pedacos').put({ grav: p.grav, seq: p.seq, cif, tipo: p.blob.type }));
    }
  }
  // Ao remover a senha, volta as gravações para o formato comum
  async function decifrarGuardadas() {
    const todos = await op(['pedacos'], 'readonly', (tx) => pedido(tx.objectStore('pedacos').getAll())).catch(() => []);
    for (const p of todos.filter((x) => x.cif)) {
      const blob = new Blob([await Cofre.decifrarBytes(p.cif)], { type: p.tipo || '' });
      await op(['pedacos'], 'readwrite', (tx) => tx.objectStore('pedacos').put({ grav: p.grav, seq: p.seq, blob }));
    }
  }
  // Para quem esqueceu a senha: as gravações cifradas não servem mais
  function apagarTodas() { try { indexedDB.deleteDatabase(BANCO); } catch (_) { /* ignora */ } }

  App.gravacao = { ligar, arquivo: () => arquivo, marcarUsada, gravando, cifrarGuardadas, decifrarGuardadas, apagarTodas, _procurar: procurarRecuperaveis };
})(window.App);
