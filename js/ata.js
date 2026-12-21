// Modelo de dados e montagem do texto da ata
(function (global) {
  const E = global.Extenso;

  const GRAUS = {
    APRENDIZ: { titulo: 'APRENDIZ DE MAÇOM', corpo: 'Aprendiz de Maçom' },
    COMPANHEIRO: { titulo: 'COMPANHEIRO MAÇOM', corpo: 'Companheiro Maçom' },
    MESTRE: { titulo: 'MESTRE MAÇOM', corpo: 'Mestre Maçom' },
  };

  const TIPOS = ['ECONÔMICA', 'MAGNA DE INICIAÇÃO', 'MAGNA DE ELEVAÇÃO', 'MAGNA DE EXALTAÇÃO',
    'MAGNA DE POSSE', 'MAGNA CONJUNTA', 'ECONÔMICA CONJUNTA', 'EXTRAORDINÁRIA', 'BRANCA'];

  const CONFIG_PADRAO = {
    loja: {
      nome: 'Luzes do Cruzeiro',
      numero: '29',
      fundacao: '23 de agosto de 2023',
      jurisdicao: 'Grande Loja do Estado de Sergipe',
      oriente: 'Simão Dias',
      uf: 'SE',
      estado: 'SERGIPE',
      endereco: 'Rua Arivaldo Chagas Silva nº 605, Centro',
      padroeiro: 'São João',
    },
    oficiais: { vm: '', vig1: '', vig2: '', orador: '', secretario: '' },
    contadores: { APRENDIZ: 0, COMPANHEIRO: 0, MESTRE: 0 },
    documento: { fonte: 'Cambria', tamanho: 12, timbre: 'nenhum', paragrafoUnico: true },
    ia: { chave: '', modelo: 'gemini-flash-latest' },
    drive: { clientId: '', salvarDocumentos: true, salvarConfig: true, salvarChave: false },
    quadro: [], // [{ id, nome, cargo, grau }]
    seguranca: { bloqueioMin: 15 }, // tranca sozinho após N minutos parado (0 = nunca); só vale com senha
  };

  function hojeISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function novaAta(cfg) {
    const grau = 'APRENDIZ';
    return {
      id: 'ata_' + Date.now().toString(36),
      status: 'rascunho',
      criadoEm: new Date().toISOString(),
      atualizadoEm: new Date().toISOString(),
      tipo: 'ECONÔMICA',
      grau,
      numero: (Number(cfg.contadores[grau]) || 0) + 1,
      data: hojeISO(),
      horaInicio: '20:00',
      horaFim: '22:00',
      presentesQuadro: '',
      visitantesQtd: '',
      visitantesNomes: '',
      oficiais: { ...cfg.oficiais, vmAdHoc: false, vig1AdHoc: false, vig2AdHoc: false, oradorAdHoc: false, secAdHoc: false },
      balaustre: { modo: 'aprovado', data: '', texto: '' },
      atos: '',
      expedientes: '',
      propostas: '',
      ordemDoDia: '',
      tronco: { houve: true, valor: '' },
      saudacao: '',
      palavra: { sul: '', norte: '', oriente: '' },
      dataLavratura: hojeISO(),
      sinteseManual: '',
      observacoesIA: '',
      transcricao: '',      // notas do que a IA ouviu (ou a transcrição colada)
      presentes: [],        // ids dos irmãos do quadro marcados na lista de presença
      balaustreAuto: true,  // data do balaústre segue a última sessão do grau até o usuário mexer
      driveModificado: '',  // data da versão do Drive que este aparelho conhece (detecta conflito)
    };
  }

  const limpo = (s) => String(s || '').trim();
  const comPonto = (s) => { s = limpo(s); return s && !/[.!?…:;]$/.test(s) ? s + '.' : s; };
  const ou = (s, alt) => limpo(s) ? comPonto(s) : alt;

  function cargo(sigla, nome, adHoc) {
    const n = limpo(nome) || '______________________';
    return `${sigla}${adHoc ? ' ad hoc' : ''} ${n}`;
  }

  function textoTronco(ata) {
    if (!ata.tronco.houve) return 'Não houve.';
    const n = parseInt(String(ata.tronco.valor || '').replace(/\D/g, ''), 10);
    const valor = isNaN(n) ? '___ (_____)' : `${n} (${E.extenso(n)})`;
    return `Depois do anúncio feito pelo V∴ M∴ e VVig∴, o Ir∴ Hosp∴ circulou com a Bolsa para o Tronco de Solidariedade. Após sua conferência pelo Ir∴ Tes∴, arrecadou ${valor} quilos de medalhas cunhadas, que serão debitados a Tes∴ e creditados a Hosp∴.`;
  }

  function listaVisitantes(ata) {
    return limpo(ata.visitantesNomes).split(/[\n;]+/).map(limpo)
      .map((n) => n.replace(/^(IIr∴|Ir∴|Ir\.|Irmão|Irmaos|Irmãos)\s*/i, '')).filter(Boolean);
  }

  function qtdVisitantes(ata) {
    const q = parseInt(ata.visitantesQtd, 10);
    return isNaN(q) ? listaVisitantes(ata).length : q;
  }

  function textoSaudacao(ata) {
    if (limpo(ata.saudacao)) return comPonto(ata.saudacao);
    const nomes = listaVisitantes(ata);
    const q = qtdVisitantes(ata);
    if (!q && !nomes.length) return 'Não houve visita.';
    if (!nomes.length) return `O Ir∴ Or∴ saudou ${q > 1 ? 'os IIr∴ visitantes' : 'o Ir∴ visitante'} na forma ritualística.`;
    const juntar = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0];
    return `O Ir∴ Or∴ saudou ${nomes.length > 1 ? 'os IIr∴ visitantes' : 'o Ir∴ visitante'} ${juntar} na forma ritualística.`;
  }

  function textoBalaustre(ata) {
    const b = ata.balaustre;
    if (b.modo === 'suprimido') return 'Foi suprimido.';
    if (b.modo === 'texto') return ou(b.texto, 'Foi suprimido.');
    const data = b.data ? ` do dia ${E.dataCurta(b.data)}` : ' da sessão anterior';
    return `Foi decifrado e submetido à apreciação da Assembleia o Balaústre${data}, sendo aprovado por unanimidade.`;
  }

  function textoPalavra(ata) {
    const p = ata.palavra;
    const partes = [];
    if (limpo(p.sul)) partes.push(`No Sul, ${comPonto(p.sul)}`);
    if (limpo(p.norte)) partes.push(`No Norte, ${comPonto(p.norte)}`);
    if (limpo(p.oriente)) partes.push(`No Oriente, ${comPonto(p.oriente)}`);
    return partes.length ? partes.join(' ') : 'Ninguém fez uso da palavra.';
  }

  // Estrutura neutra usada por todos os formatos de saída
  function montar(ata, cfg) {
    const L = cfg.loja, O = ata.oficiais;
    const grau = GRAUS[ata.grau] || GRAUS.APRENDIZ;
    const num = String(ata.numero || '').padStart(2, '0');

    const cabecalho = [
      'À G∴ D∴ G∴ A∴ D∴ U∴',
      `Loja Maçônica ${L.nome} Nº ${L.numero}`,
      `Fundada em ${L.fundacao}`,
      `Jurisdicionada à ${L.jurisdicao}`,
      `OR∴ DE ${L.oriente.toUpperCase()} - ${L.estado.toUpperCase()}`,
    ];
    const titulo = [
      `SESSÃO ${limpo(ata.tipo).toUpperCase()} DE ${grau.titulo} Nº ${num}`,
      `REALIZADA NO DIA ${E.dataTitulo(ata.data)}`,
    ];

    const ordem = ou(ata.ordemDoDia, '______________________________.');
    const sintese = [];
    if (limpo(ata.sinteseManual)) sintese.push({ rotulo: null, texto: comPonto(ata.sinteseManual) });
    else {
      sintese.push({ rotulo: 'ORDEM DO DIA', texto: ordem });
      if (ata.tronco.houve) sintese.push({ rotulo: 'BOLSA DE BENEFICÊNCIA PARA O TRONCO DE SOLIDARIEDADE', texto: textoTronco(ata) });
    }

    const qV = qtdVisitantes(ata);
    const pq = parseInt(ata.presentesQuadro, 10);
    const presenca = `contando com a presença de ${isNaN(pq) ? '__ (____)' : E.numComExtenso(pq)} ${pq === 1 ? 'Ir∴' : 'IIr∴'} do quadro` +
      (qV ? ` e ${E.numComExtenso(qV)} ${qV === 1 ? 'Ir∴ visitante' : 'IIr∴ visitantes'}` : '') +
      ' que assinaram o Livro de Presença';

    const abertura = `À Glória do G∴A∴D∴U∴ e de ${L.padroeiro}, nosso Padroeiro, ${E.dataAbertura(ata.data)}, às ${E.hora(ata.horaInicio)}, ` +
      `reuniu-se em seu Templo situado na ${L.endereco}, Oriente de ${L.oriente}–${L.uf}, a Loja Maçônica ${L.nome} nº ${L.numero}, ` +
      `no grau de ${grau.corpo}, ${presenca}. Os trabalhos foram dirigidos pelo ${cargo('V∴ M∴', O.vm, O.vmAdHoc)}, ` +
      `${cargo('1º Vig∴', O.vig1, O.vig1AdHoc)}, e ${cargo('2º Vig∴', O.vig2, O.vig2AdHoc)}. ` +
      `Tendo como ${cargo('Or∴', O.orador, O.oradorAdHoc)} e ${cargo('Sec∴', O.secretario, O.secAdHoc)}.`;

    const sec = limpo(O.secretario) || '______________________';
    const encerramento = `O encerramento ocorreu às ${E.hora(ata.horaFim)}, na sua forma ritualística, e eu, ${sec}, Sec∴${O.secAdHoc ? ' ad hoc' : ''}, ` +
      `lavrei o presente balaústre longe das vistas e indiscrições profanas, que depois de decifrado e aprovado pela Augusta Assembleia, ` +
      `será assinado por quem de direito. Or∴ de ${L.oriente}, ${E.dataLavratura(ata.dataLavratura || ata.data)}.`;

    const corpo = [
      { rotulo: null, texto: abertura },
      { rotulo: 'BALAÚSTRE', texto: textoBalaustre(ata) },
      { rotulo: 'ATOS E DECRETOS', texto: ou(ata.atos, 'Não houve.') },
      { rotulo: 'EXPEDIENTES', texto: ou(ata.expedientes, 'Não houve.') },
      { rotulo: 'PROPOSTAS E INFORMAÇÕES', texto: ou(ata.propostas, 'Não houve.') },
      { rotulo: 'ORDEM DO DIA', texto: ordem },
      { rotulo: 'BOLSA DE BENEFICÊNCIA PARA O TRONCO DE SOLIDARIEDADE', texto: textoTronco(ata) },
      { rotulo: 'SAUDAÇÃO AOS IRMÃOS VISITANTES', texto: textoSaudacao(ata) },
      { rotulo: 'PALAVRA A BEM DA ORDEM GERAL E DO QUADRO EM PARTICULAR', texto: textoPalavra(ata) },
      { rotulo: 'ENCERRAMENTO DOS TRABALHOS', texto: encerramento },
    ];

    const assinaturas = [
      { cargo: `V∴M∴${O.vmAdHoc ? ' ad hoc' : ''}`, nome: limpo(O.vm) },
      { cargo: `Or∴${O.oradorAdHoc ? ' ad hoc' : ''}`, nome: limpo(O.orador) },
      { cargo: `Sec∴${O.secAdHoc ? ' ad hoc' : ''}`, nome: limpo(O.secretario) },
    ];

    const nomeArquivo = `ATA SESSAO DE ${ata.grau} ${num} ${E.dataCurta(ata.data).replace(/\//g, ' ')}`.trim();
    return { cabecalho, titulo, sintese, corpo, assinaturas, nomeArquivo };
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));

  // ---------- validação de dados vindos de fora (backup, Google Drive, navegador) ----------
  // Só entram os campos conhecidos, com o tipo certo e tamanho limitado.
  const PROIBIDAS = new Set(['__proto__', 'constructor', 'prototype']);
  const LIM_TEXTO = 60000;
  const txt = (v, max = LIM_TEXTO) => (v == null ? '' : String(v)).slice(0, max);
  const bool = (v) => v === true || v === 'true';
  const dataISO = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
  const horaHM = (v) => (/^\d{2}:\d{2}$/.test(String(v || '')) ? String(v) : '');
  const idSeguro = (v) => (/^[A-Za-z0-9_-]{1,80}$/.test(String(v || '')) ? String(v) : '');
  const umDe = (v, lista, padrao) => (lista.includes(v) ? v : padrao);
  const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

  // copia só as chaves de "modelo", recursivamente, convertendo cada valor para o tipo do modelo
  function moldar(modelo, valor) {
    const v = objeto(valor), out = {};
    for (const k of Object.keys(modelo)) {
      if (PROIBIDAS.has(k)) continue;
      const m = modelo[k];
      if (!(k in v)) { out[k] = typeof m === 'object' && m ? moldar(m, {}) : m; continue; }
      if (typeof m === 'boolean') out[k] = bool(v[k]);
      else if (typeof m === 'number') { const n = Number(v[k]); out[k] = Number.isFinite(n) && n >= 0 && n < 1e6 ? Math.floor(n) : m; }
      else if (m && typeof m === 'object') out[k] = moldar(m, v[k]);
      else out[k] = txt(v[k], 2000);
    }
    return out;
  }

  function normalizarConfig(c) {
    const out = moldar(CONFIG_PADRAO, c);
    out.documento.timbre = umDe(objeto(c).documento?.timbre === true ? 'moderno' : out.documento.timbre, ['nenhum', 'moderno', 'classico'], 'nenhum');
    out.documento.tamanho = Math.min(16, Math.max(9, Number(out.documento.tamanho) || 12));
    out.documento.fonte = umDe(out.documento.fonte, ['Cambria', 'Times New Roman', 'Arial', 'Calibri', 'Georgia'], 'Cambria');
    out.ia.modelo = /^[A-Za-z0-9._-]{1,80}$/.test(out.ia.modelo) ? out.ia.modelo : 'gemini-flash-latest';
    out.ia.chave = out.ia.chave.trim().slice(0, 200);
    out.seguranca.bloqueioMin = [0, 5, 15, 30, 60].includes(Number(out.seguranca.bloqueioMin)) ? Number(out.seguranca.bloqueioMin) : 15;
    out.drive.clientId = /^[A-Za-z0-9._-]{1,200}$/.test(out.drive.clientId.trim()) ? out.drive.clientId.trim() : '';
    const quadro = Array.isArray(objeto({ q: objeto(c).quadro }).q) ? objeto(c).quadro : [];
    const vistos = new Set();
    out.quadro = quadro.slice(0, 400).map((i, n) => {
      const o = objeto(i);
      let id = idSeguro(o.id) || `ir_${n}_${Math.random().toString(36).slice(2, 7)}`;
      while (vistos.has(id)) id += 'x';
      vistos.add(id);
      return { id, nome: txt(o.nome, 120).trim(), cargo: txt(o.cargo, 40).trim(), grau: umDe(o.grau, Object.keys(GRAUS), 'MESTRE') };
    }).filter((i) => i.nome);
    return out;
  }

  function normalizarAta(a, cfg) {
    const v = objeto(a), base = novaAta(cfg);
    const out = moldar(base, v);
    out.id = idSeguro(v.id) || base.id;
    out.status = umDe(v.status, ['rascunho', 'final'], 'rascunho');
    out.grau = umDe(v.grau, Object.keys(GRAUS), 'APRENDIZ');
    out.tipo = txt(v.tipo || base.tipo, 80);
    out.numero = String(parseInt(v.numero, 10) > 0 ? parseInt(v.numero, 10) : base.numero);
    ['data', 'dataLavratura'].forEach((k) => { out[k] = k in v ? dataISO(v[k]) : base[k]; });
    out.balaustre.data = dataISO(out.balaustre.data);
    out.balaustre.modo = umDe(out.balaustre.modo, ['aprovado', 'suprimido', 'texto'], 'aprovado');
    ['horaInicio', 'horaFim'].forEach((k) => { out[k] = horaHM(v[k]) || base[k]; });
    ['presentesQuadro', 'visitantesQtd'].forEach((k) => { const n = parseInt(v[k], 10); out[k] = n >= 0 && n < 10000 ? String(n) : ''; });
    out.tronco.valor = String(out.tronco.valor).replace(/\D/g, '').slice(0, 7);
    // campos longos (textos da ata) podem ter até LIM_TEXTO caracteres
    ['atos', 'expedientes', 'propostas', 'ordemDoDia', 'saudacao', 'visitantesNomes', 'sinteseManual', 'observacoesIA'].forEach((k) => { out[k] = txt(v[k]); });
    ['sul', 'norte', 'oriente'].forEach((k) => { out.palavra[k] = txt(objeto(v.palavra)[k]); });
    out.balaustre.texto = txt(objeto(v.balaustre).texto);
    out.pdfResumido = { atos: bool(objeto(v.pdfResumido).atos), expedientes: bool(objeto(v.pdfResumido).expedientes) };
    out.transcricao = txt(v.transcricao, 150000);
    out.presentes = Array.isArray(v.presentes) ? [...new Set(v.presentes.map(idSeguro).filter(Boolean))].slice(0, 400) : [];
    out.balaustreAuto = 'balaustreAuto' in v ? bool(v.balaustreAuto) : !out.balaustre.data;
    out.driveModificado = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z?$/.test(String(v.driveModificado || '')) ? String(v.driveModificado) : '';
    const drive = String(v.driveId || '');
    if (/^[A-Za-z0-9_-]{10,200}$/.test(drive)) out.driveId = drive;
    out.criadoEm = txt(v.criadoEm || base.criadoEm, 40);
    out.atualizadoEm = txt(v.atualizadoEm || base.atualizadoEm, 40);
    return out;
  }
  const bloco = (b) => (b.rotulo ? `<b>${esc(b.rotulo)}:</b> ` : '') + esc(b.texto).replace(/\n+/g, ' ');

  function paraHTML(est, cfg) {
    const unico = cfg.documento.paragrafoUnico;
    const corpo = unico
      ? `<p class="j">${est.corpo.map(bloco).join(' ')}</p>`
      : est.corpo.map((b) => `<p class="j">${bloco(b)}</p>`).join('');
    return `
      <div class="ata-titulo">${est.titulo.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
      <p class="ata-sintese-rot">Síntese</p>
      ${est.sintese.map((b) => `<p class="j">${bloco(b)}</p>`).join('')}
      <p class="ata-sec">ATA</p>
      ${corpo}
      <div class="ata-assin">${est.assinaturas.map((a) => `<div><span class="linha"></span><p>${esc(a.cargo)} ${esc(a.nome)}</p></div>`).join('')}</div>`;
  }

  function paraTexto(est) {
    const b = (x) => (x.rotulo ? `${x.rotulo}: ` : '') + x.texto;
    return [
      ...est.cabecalho, '',
      ...est.titulo, '',
      'Síntese', '',
      ...est.sintese.map(b).flatMap((t) => [t, '']),
      'ATA', '',
      est.corpo.map(b).join(' '), '',
      ...est.assinaturas.flatMap((a) => ['________________________________________', `${a.cargo} ${a.nome}`, '']),
    ].join('\n');
  }

  global.Ata = { GRAUS, TIPOS, CONFIG_PADRAO, novaAta, montar, paraHTML, paraTexto, hojeISO, esc, normalizarAta, normalizarConfig, idSeguro };
})(window);
