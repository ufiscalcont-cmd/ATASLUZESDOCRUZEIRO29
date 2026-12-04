// Histórico: atas do Google Drive e deste aparelho.
(function (App) {
  const { $, $$, toast, horaAgora } = App;
  let aba = 'drive';
  let cacheDrive = null;

  function item({ id, titulo, sub, drive }) {
    return `
      <li>
        <div class="info"><b>${titulo}</b><span>${sub}</span></div>
        <div class="acoes">
          ${drive ? `<button type="button" class="btn pequeno" data-abrir-drive="${Ata.esc(drive)}">Abrir</button>
                     <button type="button" class="btn fantasma pequeno" data-lixeira="${Ata.esc(drive)}" title="Mover para a lixeira do Drive">🗑</button>`
    : `<button type="button" class="btn pequeno" data-abrir="${Ata.esc(id)}">Abrir</button>
                     <button type="button" class="btn fantasma pequeno" data-duplicar="${Ata.esc(id)}" title="Usar como base para uma nova ata">Duplicar</button>
                     <button type="button" class="btn fantasma pequeno" data-excluir="${Ata.esc(id)}" title="Excluir deste aparelho">🗑</button>`}
        </div>
      </li>`;
  }

  async function desenhar(recarregar = false) {
    $$('[data-hist]').forEach((b) => b.classList.toggle('ativa', b.dataset.hist === aba));
    $('#hist-acoes-drive').hidden = aba !== 'drive';
    if (aba === 'drive') return desenharDrive(recarregar);
    return desenharLocal();
  }

  async function desenharDrive(recarregar) {
    const ul = $('#lista-hist'), st = Drive.estado();
    if (!st.configurado || !st.conectado) {
      ul.innerHTML = `<li class="vazia">${st.configurado ? 'Conecte o Google Drive para ver as atas guardadas na nuvem.' : 'O Google Drive ainda não foi configurado (Configurações → Google Drive).'}
        <button type="button" class="btn pequeno primario" data-conectar>${st.configurado ? 'Conectar Drive' : 'Abrir Configurações'}</button></li>`;
      $('#link-pasta').hidden = true; $('#btn-enviar-locais').hidden = true;
      return;
    }
    if (!cacheDrive || recarregar) {
      ul.innerHTML = '<li class="carregando">Carregando as atas do Drive…</li>';
      try { cacheDrive = await Drive.listarAtas(); } catch (e) { ul.innerHTML = `<li class="vazia">${Ata.esc(e.message)}</li>`; return; }
      Drive.linkPasta().then((u) => { $('#link-pasta').href = u; $('#link-pasta').hidden = false; }).catch(() => {});
    }
    const semDrive = App.atas.filter((a) => !a.driveId).length;
    $('#btn-enviar-locais').hidden = !semDrive;
    $('#btn-enviar-locais').textContent = `Enviar ${semDrive} ata(s) deste aparelho para o Drive`;
    const termo = $('#busca-hist').value.toLowerCase().trim();
    const lista = cacheDrive.filter((f) => /^[A-Za-z0-9_-]{10,200}$/.test(f.id || '') && (!termo || String(f.name).toLowerCase().includes(termo)));
    if (!lista.length) { ul.innerHTML = `<li class="vazia">${termo ? 'Nada encontrado.' : 'Nenhuma ata no Drive ainda. Salve uma ata para ela aparecer aqui.'}</li>`; return; }
    ul.innerHTML = lista.map((f) => {
      const loc = App.atas.find((a) => a.id === f.appProperties?.ataId);
      return item({
        drive: f.id,
        titulo: Ata.esc(String(f.name).replace(/\.json$/i, '')) + (loc ? '<span class="tag">também neste aparelho</span>' : ''),
        sub: `Alterada em ${Ata.esc(new Date(f.modifiedTime).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}${loc ? ' · ' + (loc.status === 'final' ? 'finalizada' : 'rascunho') : ''}`,
      });
    }).join('');
  }

  function desenharLocal() {
    $('#btn-enviar-locais').hidden = true;
    const termo = $('#busca-hist').value.toLowerCase().trim();
    const ul = $('#lista-hist');
    const lista = App.atas.filter((a) => !termo || JSON.stringify(a).toLowerCase().includes(termo))
      .sort((a, b) => String(b.data).localeCompare(String(a.data)));
    if (!lista.length) { ul.innerHTML = '<li class="vazia">Nenhuma ata salva ainda.</li>'; return; }
    ul.innerHTML = lista.map((a) => item({
      id: a.id,
      titulo: `Sessão ${Ata.esc(a.tipo || '').toLowerCase()} de ${Ata.esc((a.grau || '').toLowerCase())} nº ${Ata.esc(a.numero)}${a.driveId ? '<span class="tag">☁ no Drive</span>' : ''}`,
      sub: `${Extenso.dataCurta(a.data)} · ${a.status === 'final' ? 'finalizada' : 'rascunho'} · ${Ata.esc((a.ordemDoDia || '').slice(0, 70))}${(a.ordemDoDia || '').length > 70 ? '…' : ''}`,
    })).join('');
  }

  async function acao(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-conectar')) {
      if (!Drive.estado().configurado) { $('#dlg-historico').close(); return App.configUI.abrir(); }
      await App.driveUI.conectar(); return desenhar(true);
    }
    if (b.dataset.abrirDrive) {
      b.disabled = true; b.textContent = 'Abrindo…';
      try {
        const remota = await Drive.abrirAta(b.dataset.abrirDrive);
        App.salvar(true);
        App.ata = Ata.normalizarAta(remota, App.cfg);
        App.salvarLocal();
        App.trocarAta(App.ata);
        $('#dlg-historico').close();
        App.driveUI.status(`☁ Aberta do Drive às ${horaAgora()}`, 'ok'); toast('Ata aberta do Google Drive.');
      } catch (err) { toast(err.message, true); b.disabled = false; b.textContent = 'Abrir'; }
      return;
    }
    if (b.dataset.lixeira) {
      if (!confirm('Mover esta ata para a lixeira do Google Drive? (dá para recuperar pela lixeira do Drive por 30 dias)')) return;
      try {
        await Drive.lixeira(b.dataset.lixeira);
        App.atas.forEach((a) => { if (a.driveId === b.dataset.lixeira) delete a.driveId; });
        if (App.ata.driveId === b.dataset.lixeira) delete App.ata.driveId;
        App.gravarAtas(); desenhar(true);
      } catch (err) { toast(err.message, true); }
      return;
    }
    if (b.dataset.abrir) {
      App.salvar(true);
      App.trocarAta(Ata.normalizarAta(App.atas.find((a) => a.id === b.dataset.abrir), App.cfg));
      $('#dlg-historico').close(); toast('Ata aberta.');
    } else if (b.dataset.duplicar) {
      App.salvar(true);
      const base = App.atas.find((a) => a.id === b.dataset.duplicar);
      App.trocarAta(App.sessao.duplicar(base));
      App.sessao.sugerirBalaustre(); App.previa.atualizar();
      $('#dlg-historico').close(); toast('Cópia criada com os mesmos oficiais e tipo de sessão.');
    } else if (b.dataset.excluir) {
      if (!confirm('Excluir esta ata definitivamente deste aparelho?')) return;
      App.atas = App.atas.filter((a) => a.id !== b.dataset.excluir); App.gravarAtas(); desenhar();
    }
  }

  function abrir(qual) {
    $('#busca-hist').value = '';
    aba = qual || (Drive.estado().configurado ? 'drive' : 'local');
    desenhar(true);
    $('#dlg-historico').showModal();
  }

  function ligar() {
    $('#btn-historico').onclick = () => abrir();
    $('#busca-hist').oninput = () => desenhar();
    App.$$('[data-hist]').forEach((b) => { b.onclick = () => { aba = b.dataset.hist; desenhar(); }; });
    $('#lista-hist').onclick = acao;
    $('#btn-enviar-locais').onclick = async () => {
      const lista = App.atas.filter((a) => !a.driveId);
      $('#btn-enviar-locais').disabled = true;
      for (const a of lista) await App.driveUI.salvarNoDrive(a);
      $('#btn-enviar-locais').disabled = false; desenhar(true); toast(`${lista.length} ata(s) enviada(s) para o Drive.`);
    };
  }

  App.historico = { abrir, desenhar, ligar };
})(window.App);
