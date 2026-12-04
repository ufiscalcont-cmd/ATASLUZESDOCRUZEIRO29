// Prévia em páginas A4, com as mesmas margens do Word.
// O texto é distribuído página a página; um parágrafo que não cabe é dividido entre as páginas.
// A quebra é aproximada: depende das fontes instaladas no aparelho, e o Word pode quebrar uma ou duas linhas antes ou depois.
(function (App) {
  const { $ } = App;

  // margens em mm (iguais às do Word em export.js)
  const GEOMETRIA = {
    nenhum: { topo: 46, base: 22, esq: 30, dir: 20, cab: 14 },
    moderno: { topo: 49, base: 31, esq: 30, dir: 20, cab: 10.5 },
    classico: { topo: 62, base: 32, esq: 30, dir: 20, cab: 34 },
  };
  const PT_MM = 0.3528;

  const esc = (s) => Ata.esc(s);
  const marcarVazios = (html) => html.replace(/_{2,}/g, (m) => `<span class="vazio">${m}</span>`);

  // ---------- blocos da ata ----------
  // cada bloco: { classe, runs: [{ b, t }], inteiro?: true (não pode dividir), html? }
  function blocos(est, cfg) {
    const lista = [];
    const p = (classe, runs, extra = {}) => lista.push({ classe, runs, ...extra });
    const bloco = (b) => [...(b.rotulo ? [{ b: true, t: b.rotulo + ':' }, { b: false, t: ' ' }] : []), { b: false, t: b.texto.replace(/\s*\n+\s*/g, ' ') }];
    est.titulo.forEach((t, i) => p('pv-titulo' + (i === 0 ? ' primeiro' : ''), [{ b: true, t }], { inteiro: true }));
    p('pv-rotulo', [{ b: true, t: 'Síntese' }], { inteiro: true, comProximo: true });
    est.sintese.forEach((b) => p('j', bloco(b)));
    p('pv-ata', [{ b: true, t: 'ATA' }], { inteiro: true, comProximo: true });
    if (cfg.documento.paragrafoUnico) {
      const runs = [];
      est.corpo.forEach((b, i) => { if (i) runs.push({ b: false, t: ' ' }); runs.push(...bloco(b)); });
      p('j', runs);
    } else est.corpo.forEach((b) => p('j', bloco(b)));
    lista.push({ classe: 'ata-assin', inteiro: true,
      html: est.assinaturas.map((a) => `<div><span class="linha"></span><p>${marcarVazios(esc(`${a.cargo} ${a.nome}`.trim()))}</p></div>`).join('') });
    return lista;
  }

  // divide os runs em palavras, preservando negrito
  function palavras(runs) {
    const out = [];
    for (const r of runs) for (const w of r.t.match(/\S+\s*|\s+/g) || []) out.push({ b: r.b, t: w });
    return out;
  }
  function htmlDe(tokens) {
    let html = '', aberto = null;
    for (const k of tokens) {
      if (k.b !== aberto) { if (aberto) html += '</b>'; if (k.b) html += '<b>'; aberto = k.b; }
      html += marcarVazios(esc(k.t));
    }
    if (aberto) html += '</b>';
    return html;
  }
  function elemento(bl, tokens) {
    if (bl.html) { const d = document.createElement('div'); d.className = bl.classe; d.innerHTML = bl.html; return d; }
    const el = document.createElement('p');
    el.className = bl.classe;
    el.innerHTML = htmlDe(tokens);
    return el;
  }

  // ---------- páginas ----------
  function novaPagina(cont, est, T, G, s, n) {
    const pg = document.createElement('div');
    pg.className = 'pagina';
    pg.style.height = `${297 * s}px`;
    pg.innerHTML = `${T ? `<img class="pg-timbre" src="${esc(T.img)}" alt="">` : ''}
      <div class="pg-cab" style="top:${G.cab * s}px;left:${G.esq * s}px;right:${G.dir * s}px">${est.cabecalho.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
      <div class="pg-corpo folha-texto" style="top:${G.topo * s}px;left:${G.esq * s}px;right:${G.dir * s}px;height:${(297 - G.topo - G.base) * s}px"></div>
      <div class="pg-num" style="right:${G.dir * s}px;bottom:${Math.max(6, G.base - 14) * s}px">${n}</div>`;
    cont.appendChild(pg);
    return pg.querySelector('.pg-corpo');
  }
  const estoura = (corpo) => corpo.scrollHeight > corpo.clientHeight + 1;

  function paginar(est, cfg, cont) {
    const T = Exportar.timbreAtual(cfg);
    const chave = T ? (T.img.includes('moderno') ? 'moderno' : 'classico') : 'nenhum';
    const G = GEOMETRIA[chave];
    const W = cont.clientWidth || 600;
    const s = W / 210; // px por mm
    const tam = Number(cfg.documento.tamanho) || 12;
    cont.style.setProperty('--fonte-doc', `'${cfg.documento.fonte}', Cambria, 'Times New Roman', serif`);
    cont.style.setProperty('--fs', `${tam * PT_MM * s}px`);
    cont.style.setProperty('--fs-cab', `${(T && T.cabTam ? T.cabTam : tam) * PT_MM * s}px`);
    cont.innerHTML = '';

    let n = 1;
    let corpo = novaPagina(cont, est, T, G, s, n);
    const lista = blocos(est, cfg);
    for (let i = 0; i < lista.length; i++) {
      const bl = lista[i];
      let tokens = bl.html ? null : palavras(bl.runs);
      let el = elemento(bl, tokens);
      corpo.appendChild(el);
      // título/rotulo que ficaria sozinho no fim da página vai junto com o próximo bloco
      if (!estoura(corpo) && bl.comProximo && lista[i + 1]) {
        const prox = elemento(lista[i + 1], lista[i + 1].html ? null : palavras(lista[i + 1].runs).slice(0, 30));
        corpo.appendChild(prox);
        const sobra = estoura(corpo);
        prox.remove();
        if (sobra && corpo.children.length > 1) { el.remove(); n++; corpo = novaPagina(cont, est, T, G, s, n); corpo.appendChild(el); }
      }
      let guarda = 0;
      while (estoura(corpo) && guarda++ < 200) {
        const sozinho = corpo.children.length === 1;
        if (bl.inteiro || !tokens || tokens.length < 2) {
          if (sozinho) break; // não cabe nem numa página vazia: deixa como está
          el.remove(); n++; corpo = novaPagina(cont, est, T, G, s, n); corpo.appendChild(el);
          continue;
        }
        // procura quantas palavras cabem nesta página
        let lo = 0, hi = tokens.length;
        while (lo < hi) {
          const meio = Math.ceil((lo + hi) / 2);
          el.innerHTML = htmlDe(tokens.slice(0, meio));
          if (estoura(corpo)) hi = meio - 1; else lo = meio;
        }
        if (lo === 0) { // nem uma palavra cabe: o parágrafo começa na próxima página
          if (sozinho) break;
          el.remove(); n++; corpo = novaPagina(cont, est, T, G, s, n);
          el = elemento(bl, tokens); corpo.appendChild(el);
          continue;
        }
        el.innerHTML = htmlDe(tokens.slice(0, lo));
        el.classList.add('continua'); // última linha justificada, como no Word
        tokens = tokens.slice(lo);
        while (tokens.length && !tokens[0].t.trim()) tokens.shift();
        n++; corpo = novaPagina(cont, est, T, G, s, n);
        el = elemento(bl, tokens); corpo.appendChild(el);
      }
    }
    $('#previa-paginas').textContent = `${n} página${n > 1 ? 's' : ''}`;
  }

  let agendado = null;
  function atualizar() {
    const { ata, cfg } = App;
    const st = $('#status-ata');
    st.textContent = ata.status === 'final' ? 'finalizada' : 'rascunho';
    st.classList.toggle('final', ata.status === 'final');
    cancelAnimationFrame(agendado);
    agendado = requestAnimationFrame(() => paginar(Ata.montar(App.ata, App.cfg), App.cfg, $('#previa')));
  }

  // mudar a largura da coluna redesenha as páginas
  let ultimaLargura = 0;
  new ResizeObserver(() => {
    const w = $('#previa').clientWidth;
    if (Math.abs(w - ultimaLargura) > 2) { ultimaLargura = w; if (App.ata) atualizar(); }
  }).observe(document.getElementById('previa'));

  App.previa = { atualizar, paginarAgora: () => paginar(Ata.montar(App.ata, App.cfg), App.cfg, $('#previa')) };
})(window.App);
