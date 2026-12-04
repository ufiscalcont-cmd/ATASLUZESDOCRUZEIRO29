// Livro de Atas: junta as atas de um período num único Word, com capa e sumário.
(function (App) {
  const { $, toast } = App;

  function abrir() {
    const ano = new Date().getFullYear();
    const datas = App.atas.map((a) => a.data).filter(Boolean).sort();
    $('#livro-de').value = datas.find((d) => d.startsWith(String(ano))) || `${ano}-01-01`;
    $('#livro-ate').value = Ata.hojeISO();
    $('#livro-titulo').value = `Atas de ${ano}`;
    $('#livro-drive').closest('label').hidden = !Drive.estado().conectado;
    $('#livro-status').textContent = '';
    contar();
    $('#dlg-livro').showModal();
  }

  function filtrar(lista) {
    const de = $('#livro-de').value, ate = $('#livro-ate').value, grau = $('#livro-grau').value, soFinal = $('#livro-final').checked;
    return lista.filter((a) => a.data && (!de || a.data >= de) && (!ate || a.data <= ate) && (!grau || a.grau === grau) && (!soFinal || a.status === 'final'))
      .sort((a, b) => a.data.localeCompare(b.data) || String(a.grau).localeCompare(String(b.grau)) || Number(a.numero) - Number(b.numero));
  }

  function contar() {
    const n = filtrar(App.atas).length;
    $('#livro-contagem').textContent = n
      ? `${n} ata(s) deste aparelho entram no livro.`
      : 'Nenhuma ata deste aparelho no período (confira as datas ou desmarque "somente finalizadas").';
  }

  async function gerar() {
    const btn = $('#livro-ok'); btn.disabled = true;
    const st = (t) => { $('#livro-status').textContent = t; };
    try {
      let lista = [...App.atas];
      if ($('#livro-drive').checked && Drive.estado().conectado) {
        st('Buscando atas no Google Drive…');
        const locais = new Set(App.atas.map((a) => a.id));
        const doDrive = (await Drive.listarAtas()).filter((f) => !locais.has(f.appProperties?.ataId));
        for (let i = 0; i < doDrive.length; i++) {
          st(`Baixando do Drive ${i + 1} de ${doDrive.length}…`);
          try { lista.push(Ata.normalizarAta(await Drive.abrirAta(doDrive[i].id), App.cfg)); } catch (e) { console.warn(e); }
        }
      }
      lista = filtrar(lista);
      if (!lista.length) { st('Nenhuma ata encontrada com esses filtros.'); return; }
      st(`Montando o livro com ${lista.length} ata(s)…`);
      const ests = lista.map((a) => Ata.montar(a, App.cfg));
      const de = $('#livro-de').value, ate = $('#livro-ate').value;
      const periodo = `${de ? Extenso.dataCurta(de) : 'início'} a ${ate ? Extenso.dataCurta(ate) : 'hoje'}`;
      const blob = await Exportar.gerarLivro(ests, App.cfg, { titulo: $('#livro-titulo').value.trim(), periodo });
      const nome = `LIVRO DE ATAS ${App.cfg.loja.nome.toUpperCase()} ${periodo.replace(/\//g, '-')}.docx`;
      Exportar.baixar(blob, nome);
      if (Drive.estado().conectado && App.cfg.drive.salvarDocumentos) {
        App.driveUI.enfileirar(() => Drive.salvarDocumento(blob, nome, App.exportarUI.MIME_DOCX, 'livro_' + periodo.replace(/\W/g, '')).catch(() => {}));
      }
      st(`Pronto: livro com ${lista.length} ata(s) baixado.`);
      toast('Livro de Atas gerado.');
    } catch (e) { st('Erro: ' + e.message); console.error(e); }
    finally { btn.disabled = false; }
  }

  function ligar() {
    $('#btn-livro').onclick = () => { $('#dlg-historico').close(); abrir(); };
    ['#livro-de', '#livro-ate', '#livro-grau', '#livro-final'].forEach((s) => $(s).addEventListener('change', contar));
    $('#livro-ok').onclick = (e) => { e.preventDefault(); gerar(); };
  }

  App.livro = { ligar, abrir };
})(window.App);
