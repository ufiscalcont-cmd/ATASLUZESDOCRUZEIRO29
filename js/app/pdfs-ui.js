// Importação de PDFs em Atos e Decretos / Expedientes, com resumo pela IA.
(function (App) {
  const { $, $$, toast } = App;
  const pdfs = { atos: [], expedientes: [] };

  function desenhar(secao) {
    const box = $(`.pdfs[data-secao="${secao}"]`);
    box.querySelector('.lista-pdfs').innerHTML = pdfs[secao].map((f, i) =>
      `<li><span title="${Ata.esc(f.name)}">📄 ${Ata.esc(f.name)}</span><button type="button" data-tirar="${i}" title="Remover">×</button></li>`).join('');
    const btn = box.querySelector('[data-resumir]');
    btn.hidden = !pdfs[secao].length;
    btn.textContent = pdfs[secao].length > 1 ? `Ler ${pdfs[secao].length} documentos e resumir com IA` : 'Ler documento e resumir com IA';
  }

  function adicionar(secao, lista) {
    const novos = [...lista].filter((f) => /pdf|image\//i.test(f.type) || /\.(pdf|jpe?g|png|webp|heic)$/i.test(f.name));
    if (!novos.length) return toast('Escolha arquivos PDF (ou fotos dos documentos).', true);
    pdfs[secao].push(...novos);
    desenhar(secao);
  }

  async function resumir(secao) {
    if (!pdfs[secao].length || !App.iaUI.exigirChave()) return;
    const box = $(`.pdfs[data-secao="${secao}"]`);
    const btn = box.querySelector('[data-resumir]'), status = box.querySelector('.pdf-status');
    const st = (t) => { status.hidden = false; status.classList.remove('erro'); status.textContent = t; };
    btn.disabled = true;
    App.desfazer.guardar(`resumo dos PDFs de ${secao === 'atos' ? 'Atos e Decretos' : 'Expedientes'}`);
    try {
      const r = await IA.resumirDocumentos({ chave: App.cfg.ia.chave, modelo: App.cfg.ia.modelo || 'gemini-flash-latest', arquivos: pdfs[secao], secao, contexto: { loja: App.cfg.loja }, onStatus: st });
      let texto = String(r.texto || (r.itens || []).join('; ')).trim();
      if (!texto) throw new Error('A IA não conseguiu extrair conteúdo dos documentos.');
      if (!/[.!?]$/.test(texto)) texto += '.';
      const atual = (App.ata[secao] || '').trim();
      if (atual && !confirm(`Já existe texto em ${secao === 'atos' ? 'Atos e Decretos' : 'Expedientes'}.\n\nOK = SUBSTITUIR pelo resumo dos PDFs\nCancelar = ACRESCENTAR ao final`)) {
        texto = atual.replace(/\.\s*$/, '') + '; ' + texto;
      }
      App.ata[secao] = texto;
      App.ata.pdfResumido = { ...(App.ata.pdfResumido || {}), [secao]: true };
      App.ata = Ata.normalizarAta(App.ata, App.cfg);
      App.salvar(true); App.form.preencher();
      st(`Pronto: ${pdfs[secao].length} documento(s) resumido(s).` + (r.observacoes ? ` Conferir: ${r.observacoes}` : ''));
      pdfs[secao] = []; desenhar(secao);
      App.desfazer.oferecer('Resumo inserido na ata. Revise o texto.');
    } catch (e) {
      App.desfazer.descartarUltima();
      status.hidden = false; status.classList.add('erro'); status.textContent = 'Erro: ' + e.message; console.error(e);
    } finally { btn.disabled = false; }
  }

  function ligar() {
    $$('.pdfs').forEach((box) => {
      const secao = box.dataset.secao, zona = box.querySelector('.soltar'), inp = box.querySelector('input[type=file]');
      inp.onchange = (e) => { adicionar(secao, e.target.files); e.target.value = ''; };
      ['dragenter', 'dragover'].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add('arrastando'); }));
      ['dragleave', 'drop'].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.remove('arrastando'); }));
      zona.addEventListener('drop', (e) => adicionar(secao, e.dataTransfer.files));
      box.querySelector('.lista-pdfs').onclick = (e) => { const b = e.target.closest('[data-tirar]'); if (b) { pdfs[secao].splice(+b.dataset.tirar, 1); desenhar(secao); } };
      box.querySelector('[data-resumir]').onclick = () => resumir(secao);
    });
  }

  App.pdfsUI = { ligar };
})(window.App);
