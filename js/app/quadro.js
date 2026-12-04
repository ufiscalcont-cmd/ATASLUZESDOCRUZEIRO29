// Quadro de obreiros: cadastro dos irmãos (Configurações) e lista de presença (na ata).
(function (App) {
  const { $, toast } = App;
  const ORDEM_GRAU = { APRENDIZ: 1, COMPANHEIRO: 2, MESTRE: 3 };
  const CARGOS = ['', 'V∴ M∴', '1º Vig∴', '2º Vig∴', 'Or∴', 'Sec∴', 'Tes∴', 'Chanc∴', 'Hosp∴', 'M∴ de CCer∴', '1º Diac∴', '2º Diac∴',
    'Cob∴ Int∴', 'Arq∴', 'Bibl∴', 'Porta-Estandarte', 'Porta-Espada', 'Mestre de Harmonia', 'Mestre de Banquetes', 'Ex-V∴ M∴'];
  let rascunho = []; // cópia em edição dentro de Configurações
  const novoId = () => 'ir_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- cadastro (Configurações) ----------
  function desenharCadastro() {
    const tb = $('#quadro-lista');
    if (!rascunho.length) { tb.innerHTML = '<tr><td colspan="4" class="vazio-quadro">Nenhum irmão cadastrado ainda.</td></tr>'; return; }
    tb.innerHTML = rascunho.map((i, n) => `
      <tr data-i="${n}">
        <td><input data-q="nome" value="${Ata.esc(i.nome)}" placeholder="Nome completo" aria-label="Nome"></td>
        <td><select data-q="cargo" aria-label="Cargo">${CARGOS.map((c) => `<option value="${Ata.esc(c)}"${c === i.cargo ? ' selected' : ''}>${c ? Ata.esc(c) : '—'}</option>`).join('')}</select></td>
        <td><select data-q="grau" aria-label="Grau">${Object.keys(ORDEM_GRAU).map((g) => `<option value="${g}"${g === i.grau ? ' selected' : ''}>${g[0] + g.slice(1).toLowerCase()}</option>`).join('')}</select></td>
        <td><button type="button" class="btn fantasma pequeno" data-q-tirar title="Remover">×</button></td>
      </tr>`).join('');
    $('#quadro-total').textContent = `${rascunho.length} irmão(s)`;
  }

  function editarCadastro(e) {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const i = rascunho[+tr.dataset.i];
    if (e.target.closest('[data-q-tirar]')) { rascunho.splice(+tr.dataset.i, 1); desenharCadastro(); return; }
    const campo = e.target.dataset.q;
    if (campo) i[campo] = e.target.value;
  }

  function colarLista() {
    const txt = prompt('Cole os nomes dos irmãos, um por linha.\nOpcional: depois do nome, um traço e o cargo (ex.: "José da Silva - Tes∴").');
    if (!txt) return;
    let n = 0;
    for (const linha of txt.split(/\r?\n/)) {
      const [nome, cargo] = linha.split(/\s+[-–]\s+/);
      if (!nome || !nome.trim()) continue;
      const c = (cargo || '').trim();
      rascunho.push({ id: novoId(), nome: nome.trim(), cargo: CARGOS.includes(c) ? c : '', grau: 'MESTRE' });
      n++;
    }
    desenharCadastro(); toast(`${n} irmão(s) adicionados. Confira o grau de cada um e salve.`);
  }

  // ---------- lista de presença (na ata) ----------
  function elegiveis() {
    const g = ORDEM_GRAU[App.ata.grau] || 1;
    return App.cfg.quadro.filter((i) => (ORDEM_GRAU[i.grau] || 3) >= g);
  }

  function desenharPresenca() {
    const box = $('#presenca'), lista = elegiveis();
    $('#presenca-bloco').hidden = !App.cfg.quadro.length;
    $('#presenca-vazio').hidden = !!App.cfg.quadro.length;
    if (!App.cfg.quadro.length) return;
    const marcados = new Set(App.ata.presentes);
    box.innerHTML = lista.map((i) => `
      <label class="chk presente"><input type="checkbox" data-presente="${Ata.esc(i.id)}"${marcados.has(i.id) ? ' checked' : ''}>
        <span>${Ata.esc(i.nome)}${i.cargo ? ` <small>${Ata.esc(i.cargo)}</small>` : ''}</span></label>`).join('')
      || '<p class="dica">Nenhum irmão do quadro tem grau para esta sessão.</p>';
    contar(false);
    $('#lista-irmaos').innerHTML = App.cfg.quadro.map((i) => `<option value="${Ata.esc(i.nome.toUpperCase())}">`).join('');
  }

  function contar(gravar = true) {
    const validos = new Set(elegiveis().map((i) => i.id));
    App.ata.presentes = App.ata.presentes.filter((id) => validos.has(id));
    const n = App.ata.presentes.length;
    $('#presenca-total').textContent = n ? `${n} presente(s) marcados` : 'ninguém marcado';
    if (gravar || (n && String(App.ata.presentesQuadro) !== String(n))) {
      if (n) { App.ata.presentesQuadro = String(n); $('[data-f="presentesQuadro"]').value = n; }
      App.previa.atualizar();
      App.gravar(App.CH.rascunho, App.ata);
    }
  }

  function marcar(e) {
    const c = e.target.closest('[data-presente]'); if (!c) return;
    const id = c.dataset.presente;
    const s = new Set(App.ata.presentes);
    if (c.checked) s.add(id); else s.delete(id);
    App.ata.presentes = [...s];
    contar();
  }

  function todos(marcarTodos) {
    App.ata.presentes = marcarTodos ? elegiveis().map((i) => i.id) : [];
    desenharPresenca(); contar();
  }

  function ligar() {
    App.configUI.aoAbrir.push(() => { rascunho = structuredClone(App.cfg.quadro); desenharCadastro(); });
    App.configUI.aoSalvar.push(() => { App.cfg.quadro = rascunho.filter((i) => i.nome.trim()); });
    $('#quadro-lista').addEventListener('input', editarCadastro);
    $('#quadro-lista').addEventListener('change', editarCadastro);
    $('#quadro-lista').addEventListener('click', editarCadastro);
    $('#btn-quadro-add').onclick = () => { rascunho.push({ id: novoId(), nome: '', cargo: '', grau: 'MESTRE' }); desenharCadastro(); $('#quadro-lista tr:last-child input').focus(); };
    $('#btn-quadro-colar').onclick = colarLista;
    $('#presenca').addEventListener('change', marcar);
    $('#btn-presenca-todos').onclick = () => todos(true);
    $('#btn-presenca-nenhum').onclick = () => todos(false);
    $('#btn-presenca-config').onclick = () => App.configUI.abrir();
    App.form.aoPreencher.push(desenharPresenca);
    App.form.aoEditarCampo.push((campo) => { if (campo === 'grau') desenharPresenca(); });
  }

  App.quadro = { ligar, desenharPresenca };
})(window.App);
