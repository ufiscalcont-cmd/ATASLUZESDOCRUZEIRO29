// IA na interface: gerar a ata pelo áudio/transcrição, revisar redação, mensagens de progresso e erro.
(function (App) {
  const { $, $$, por, toast } = App;
  let audioSelecionado = null;
  let aba = 'arquivo';

  function limpar() {
    $('#obs-ia').hidden = true;
    if (App.ata.observacoesIA) { $('#obs-ia-txt').textContent = App.ata.observacoesIA; $('#obs-ia').hidden = false; }
  }

  function escolherAudio(f) {
    if (!f) return;
    audioSelecionado = f;
    const mb = (f.size / 1048576).toFixed(1);
    $('#zona-soltar').classList.add('com-arquivo');
    $('#soltar-texto').innerHTML = `<b>${Ata.esc(f.name)}</b> · ${mb} MB<br><small>Clique para trocar o arquivo</small>`;
  }

  function progresso(txt, frac) {
    const p = $('#progresso'); p.hidden = false; p.classList.remove('erro'); $('#btn-copiar-erro').hidden = true;
    $('#progresso-txt').textContent = txt; $('#progresso-txt').dataset.ultima = txt;
    const indet = frac == null || frac >= 0.5;
    p.classList.toggle('indeterminado', indet);
    if (!indet) $('#barra').style.width = Math.round(frac * 100) + '%';
  }

  function concluido(txt) {
    progresso(txt, 1);
    $('#progresso').classList.remove('indeterminado'); $('#barra').style.width = '100%';
  }

  function mostrarErro(e) {
    console.error(e);
    const p = $('#progresso'); p.hidden = false; p.classList.remove('indeterminado'); p.classList.add('erro');
    const etapa = ($('#progresso-txt').dataset.ultima || '');
    const msg = `Erro: ${e.message || e}${etapa ? `\n(etapa: ${etapa})` : ''}`;
    $('#progresso-txt').textContent = msg;
    $('#btn-copiar-erro').hidden = false;
    $('#btn-copiar-erro').onclick = () => navigator.clipboard.writeText(msg).then(() => toast('Mensagem copiada.'));
    toast('Não foi possível concluir. Veja a mensagem em vermelho.', true);
  }

  function exigirChave() {
    if (App.cfg.ia.chave) return true;
    toast('Cadastre a chave da API do Gemini (é gratuita).', true);
    App.configUI.abrir();
    return false;
  }

  function aplicarResultado(r) {
    const a = App.ata;
    const set = (cam, v) => { if (v !== undefined && v !== null && String(v).trim() !== '') por(a, cam, typeof v === 'string' ? v.trim() : v); };
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.data || '')) set('data', r.data);
    if (/^\d{1,2}:\d{2}$/.test(r.horaInicio || '')) set('horaInicio', r.horaInicio.padStart(5, '0'));
    if (/^\d{1,2}:\d{2}$/.test(r.horaFim || '')) set('horaFim', r.horaFim.padStart(5, '0'));
    if (['APRENDIZ', 'COMPANHEIRO', 'MESTRE'].includes(r.grau) && r.grau !== a.grau) {
      a.grau = r.grau;
      if (a.status !== 'final') a.numero = App.proximoNumero(r.grau);
    }
    if (r.tipo) set('tipo', r.tipo.toUpperCase());
    if (/^\d+$/.test(r.presentesQuadro || '')) set('presentesQuadro', r.presentesQuadro);
    if (/^\d+$/.test(r.visitantesQtd || '')) set('visitantesQtd', r.visitantesQtd);
    set('visitantesNomes', r.visitantesNomes);
    for (const k of ['vm', 'vig1', 'vig2', 'orador', 'secretario']) {
      const v = (r[k] || '').trim();
      if (v && !a.oficiais[k]) a.oficiais[k] = v.toUpperCase();
    }
    if (r.balaustreModo) set('balaustre.modo', r.balaustreModo);
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.balaustreData || '')) set('balaustre.data', r.balaustreData);
    set('balaustre.texto', r.balaustreTexto);
    ['atos', 'expedientes', 'propostas', 'ordemDoDia', 'saudacao'].forEach((k) => { if (!(a.pdfResumido || {})[k]) set(k, r[k]); });
    if (typeof r.troncoHouve === 'boolean') a.tronco.houve = r.troncoHouve;
    if (r.troncoValor) set('tronco.valor', String(r.troncoValor).replace(/\D/g, ''));
    set('palavra.sul', r.palavraSul); set('palavra.norte', r.palavraNorte); set('palavra.oriente', r.palavraOriente);
    a.observacoesIA = (r.observacoes || '').trim();
    if (!a.dataLavratura) a.dataLavratura = Ata.hojeISO();
    App.ata = Ata.normalizarAta(a, App.cfg); // limita tamanhos e tipos do que veio da IA
  }

  function contexto() {
    const a = App.ata;
    return { loja: App.cfg.loja, data: a.data, grau: a.grau, tipo: a.tipo, oficiais: a.oficiais, instrucoes: $('#txt-instrucoes').value.trim(),
      quadro: App.cfg.quadro.map((i) => (i.cargo ? `${i.nome} (${i.cargo})` : i.nome)) };
  }

  async function gerar() {
    const transcricao = aba === 'texto' ? $('#txt-transcricao').value.trim() : '';
    const audio = aba === 'arquivo' ? audioSelecionado : aba === 'gravar' ? App.gravacao.arquivo() : null;
    if (!audio && !transcricao) return toast(aba === 'texto' ? 'Cole a transcrição primeiro.' : aba === 'gravar' ? 'Grave a sessão primeiro.' : 'Escolha o arquivo de áudio primeiro.', true);
    if (!exigirChave()) return;
    const a = App.ata;
    const temConteudo = a.ordemDoDia || a.expedientes || a.palavra.sul || a.palavra.oriente;
    if (temConteudo && !confirm('A IA vai substituir os textos já preenchidos nas seções. Continuar?')) return;

    const btn = $('#btn-gerar-ia'); btn.disabled = true;
    App.desfazer.guardar('ata gerada pela IA');
    try {
      const r = await IA.gerarAta({ chave: App.cfg.ia.chave, modelo: App.cfg.ia.modelo || 'gemini-flash-latest', audio, transcricao, contexto: contexto(), onStatus: progresso });
      aplicarResultado(r);
      App.ata.transcricao = String(r.transcricao || transcricao || '').slice(0, 150000);
      if (App.ata.status !== 'final') App.ata.numero = App.ata.numero || App.proximoNumero(App.ata.grau);
      App.salvar(true); App.form.preencher(); limpar();
      if (aba === 'gravar') App.gravacao.marcarUsada();
      concluido('Pronto! Revise os campos abaixo antes de baixar.');
      App.desfazer.oferecer('Ata gerada. Revise e ajuste o que for preciso.');
    } catch (e) {
      App.desfazer.descartarUltima();
      mostrarErro(e);
    } finally { btn.disabled = false; }
  }

  async function revisar() {
    if (!exigirChave()) return;
    const a = App.ata;
    const campos = {
      atos: a.atos, expedientes: a.expedientes, propostas: a.propostas, ordemDoDia: a.ordemDoDia, saudacao: a.saudacao,
      palavraSul: a.palavra.sul, palavraNorte: a.palavra.norte, palavraOriente: a.palavra.oriente,
      balaustreTexto: a.balaustre.texto, sinteseManual: a.sinteseManual,
    };
    if (!Object.values(campos).some((v) => (v || '').trim())) return toast('Não há texto para revisar.', true);
    const btn = $('#btn-revisar-ia'); btn.disabled = true; progresso('Revisando a redação…', null);
    App.desfazer.guardar('revisão da redação');
    try {
      const r = await IA.revisarTexto({ chave: App.cfg.ia.chave, modelo: App.cfg.ia.modelo || 'gemini-flash-latest', campos });
      const m = { palavraSul: 'palavra.sul', palavraNorte: 'palavra.norte', palavraOriente: 'palavra.oriente', balaustreTexto: 'balaustre.texto' };
      for (const k in campos) if ((campos[k] || '').trim() && typeof r[k] === 'string' && r[k].trim()) por(App.ata, m[k] || k, r[k].trim());
      App.ata = Ata.normalizarAta(App.ata, App.cfg);
      App.salvar(true); App.form.preencher(); App.desfazer.oferecer('Redação revisada.');
    } catch (e) { App.desfazer.descartarUltima(); toast(e.message, true); }
    finally { btn.disabled = false; $('#progresso').hidden = true; }
  }

  function ligar() {
    $$('.aba[data-aba]').forEach((b) => {
      b.onclick = () => {
        aba = b.dataset.aba;
        $$('.aba[data-aba]').forEach((x) => x.classList.toggle('ativa', x === b));
        $$('.painel-aba').forEach((p) => { p.hidden = p.dataset.painel !== aba; });
      };
    });
    $('#arq-audio').onchange = (e) => escolherAudio(e.target.files[0]);
    const zona = $('#zona-soltar');
    ['dragenter', 'dragover'].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add('arrastando'); }));
    ['dragleave', 'drop'].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.remove('arrastando'); }));
    zona.addEventListener('drop', (e) => escolherAudio(e.dataTransfer.files[0]));
    $('#btn-gerar-ia').onclick = gerar;
    $('#btn-revisar-ia').onclick = revisar;
  }

  App.iaUI = { limpar, progresso, concluido, mostrarErro, exigirChave, ligar, selecionarAba: (n) => $(`.aba[data-aba="${n}"]`).click() };
})(window.App);
