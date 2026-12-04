// Prévia da ata ao lado do formulário.
(function (App) {
  const { $ } = App;

  function atualizar() {
    const { ata, cfg } = App;
    const est = Ata.montar(ata, cfg);
    const folha = $('#folha');
    folha.style.setProperty('--fonte-doc', `'${cfg.documento.fonte}', Cambria, 'Times New Roman', serif`);
    folha.style.setProperty('--tam-doc', `${cfg.documento.tamanho}pt`);
    const T = Exportar.timbreAtual(cfg);
    folha.style.paddingTop = T ? T.previa.topo : '';
    folha.style.paddingBottom = T ? T.previa.base : '';
    folha.style.setProperty('--tam-cab', T && T.cabTam ? `${T.cabTam}pt` : `${cfg.documento.tamanho}pt`);
    folha.style.setProperty('--depois-cab', T ? `${T.imp.depoisCab}mm` : '0');
    const [topo, marca, base] = [$('.tb-topo'), $('.tb-marca'), $('.tb-base')];
    [topo, marca, base].forEach((el) => { el.hidden = !T; });
    if (T) {
      const P = T.previa;
      topo.style.aspectRatio = `210 / ${P.faixaTopo}`;
      base.style.aspectRatio = `210 / ${P.faixaBase}`;
      if (!topo.firstChild.src.endsWith(T.img)) { topo.firstChild.src = T.img; base.firstChild.src = T.img; }
      if (!marca.firstChild.src.endsWith(P.marca)) marca.firstChild.src = P.marca;
      marca.firstChild.style.opacity = P.opacidade;
    }
    $('#folha-cab').innerHTML = est.cabecalho.map((l) => `<p>${Ata.esc(l)}</p>`).join('');
    $('#previa').innerHTML = Ata.paraHTML(est, cfg).replace(/_{3,}[^<]*?(?=<|$)/g, (m) => `<span class="vazio">${m}</span>`);
    const st = $('#status-ata');
    st.textContent = ata.status === 'final' ? 'finalizada' : 'rascunho';
    st.classList.toggle('final', ata.status === 'final');
  }

  App.previa = { atualizar };
})(window.App);
