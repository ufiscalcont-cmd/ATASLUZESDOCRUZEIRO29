// Núcleo: estado da aplicação, armazenamento local e utilidades usadas pelos outros módulos.
(function (global) {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const CH = { cfg: 'atas.config.v1', atas: 'atas.lista.v1', atual: 'atas.atual.v1', rascunho: 'atas.rascunho.v1' };

  // leitura e gravação passam pelo Cofre (que cifra os dados quando há senha do sistema)
  const ler = (ch, padrao) => Cofre.ler(ch, padrao);
  const gravar = (ch, v) => {
    try { Cofre.gravar(ch, v); return true; }
    catch (e) { toast('Não foi possível salvar no navegador: ' + e.message, true); return false; }
  };

  const pegar = (obj, cam) => cam.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const por = (obj, cam, v) => {
    const ks = cam.split('.'); const ult = ks.pop();
    if ([...ks, ult].some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype')) return;
    ks.reduce((o, k) => (o[k] ??= {}), obj)[ult] = v;
  };
  const horaAgora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  let tTimer;
  function toast(msg, erro = false, acao = null) {
    const t = $('#toast');
    t.textContent = msg;
    if (acao) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-acao'; b.textContent = acao.rotulo;
      b.onclick = () => { t.classList.remove('ver'); acao.fn(); };
      t.appendChild(b);
    }
    t.classList.toggle('erro', erro); t.classList.toggle('com-acao', !!acao); t.classList.add('ver');
    clearTimeout(tTimer); tTimer = setTimeout(() => t.classList.remove('ver'), acao ? 9000 : erro ? 7000 : 2800);
  }

  const App = {
    $, $$, CH, ler, gravar, pegar, por, horaAgora, toast,
    cfg: null, atas: [], ata: null,
    pronto: false,
  };

  // ---------- estado inicial (só depois de destrancar, quando há senha) ----------
  App.carregarEstado = () => {
    App.cfg = Ata.normalizarConfig(ler(CH.cfg, {}));
    const salvas = ler(CH.atas, []);
    App.atas = (Array.isArray(salvas) ? salvas : []).slice(0, 5000).map((a) => Ata.normalizarAta(a, App.cfg));
    const idAtual = ler(CH.atual, null);
    const salva = App.atas.find((a) => a.id === idAtual);
    const rascunho = ler(CH.rascunho, null);
    App.ata = Ata.normalizarAta(rascunho && (!salva || rascunho.id === idAtual) ? rascunho : salva || {}, App.cfg);
  };

  App.gravarConfig = () => gravar(CH.cfg, App.cfg);
  App.gravarAtas = () => gravar(CH.atas, App.atas);
  App.proximoNumero = (grau) => (Number(App.cfg.contadores[grau]) || 0) + 1;
  App.nomePastaDrive = () => `Atas - Loja Maçônica ${App.cfg.loja.nome} nº ${App.cfg.loja.numero}`;

  // Salva só no navegador
  App.salvarLocal = (a = App.ata) => {
    const i = App.atas.findIndex((x) => x.id === a.id);
    if (i >= 0) App.atas[i] = structuredClone(a); else App.atas.unshift(structuredClone(a));
    App.gravarAtas();
    if (a === App.ata) { gravar(CH.atual, App.ata.id); Cofre.remover(CH.rascunho); }
  };

  // Salva no navegador e, se conectado, no Google Drive
  App.salvar = (silencioso = false) => {
    App.ata.atualizadoEm = new Date().toISOString();
    App.salvarLocal();
    if (Drive.estado().conectado) App.driveUI.salvarNoDrive(App.ata, silencioso);
    else if (!silencioso) toast(Drive.estado().configurado ? 'Ata salva neste aparelho. Conecte o Google Drive para guardar na nuvem.' : 'Ata salva neste navegador.');
  };

  // Troca a ata em edição (abrir, nova, duplicar)
  App.trocarAta = (nova) => {
    App.ata = nova;
    gravar(CH.atual, App.ata.id);
    App.iaUI.limpar();
    App.form.preencher();
  };

  global.App = App;
})(window);
