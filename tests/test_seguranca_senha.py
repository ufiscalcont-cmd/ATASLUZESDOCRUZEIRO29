"""Senha do sistema (dados cifrados no aparelho), backup protegido, gravações cifradas e bloqueio de moldura."""
import json

from conftest import FIXTURES

SENHA = 'Acacia e Esquadro 29'
SEGREDO = 'Texto reservado da Ordem do Dia'


def criar_senha(pg, senha=SENHA):
    p = pg.p
    p.click('#btn-config')
    p.click('#btn-senha-criar')
    p.fill('#senha-nova', senha)
    p.fill('#senha-confirma', senha)
    p.click('#senha-ok')
    p.wait_for_selector('#btn-senha-trocar:not([hidden])', timeout=20000)
    p.keyboard.press('Escape')


def armazenamento_bruto(p):
    return p.evaluate('JSON.stringify(Object.fromEntries(Object.entries(localStorage)))')


def entrar(p, senha=SENHA):
    p.wait_for_selector('#tela-cofre:not([hidden])')
    p.fill('#cofre-senha', senha)
    p.click('#cofre-entrar')


def test_senha_cifra_os_dados_e_tranca_ao_abrir(pagina):
    pg = pagina()
    p = pg.p
    p.fill('[data-f="ordemDoDia"]', SEGREDO)
    p.click('#btn-salvar')
    criar_senha(pg)
    p.wait_for_timeout(500)
    bruto = armazenamento_bruto(p)
    assert SEGREDO not in bruto and 'chave-de-teste' not in bruto and 'AUGUSTO' not in bruto  # nada legível no aparelho
    guardado = json.loads(bruto)
    for ch in ('atas.lista.v1', 'atas.config.v1'):
        assert json.loads(guardado[ch])['c'] == 1  # cifrado com AES-GCM

    p.reload()
    assert p.is_visible('#tela-cofre') and p.is_hidden('#app')
    assert SEGREDO not in p.content()  # nada da ata aparece antes de destrancar
    entrar(p, 'senha errada')
    p.wait_for_selector('#cofre-erro:has-text("incorreta")', timeout=20000)
    assert p.is_hidden('#app')
    entrar(p)
    p.wait_for_selector('body[data-pronto]', state='attached', timeout=20000)
    p.wait_for_function(f"document.querySelector('[data-f=ordemDoDia]').value === '{SEGREDO}'")
    assert p.is_hidden('#tela-cofre')
    assert p.is_visible('#btn-trancar')


def test_trancar_agora_e_encerrar_sessao_do_drive(pagina):
    pg = pagina()
    p = pg.p
    criar_senha(pg)
    p.evaluate("sessionStorage.setItem('atas.drive.sessao', JSON.stringify({access_token: 'tok', expira: Date.now() + 3e6}))")
    p.click('#btn-trancar')
    p.wait_for_selector('#tela-cofre:not([hidden])')
    assert p.evaluate("sessionStorage.getItem('atas.drive.sessao')") is None


def test_trocar_e_remover_senha(pagina):
    pg = pagina()
    p = pg.p
    p.fill('[data-f="ordemDoDia"]', SEGREDO)
    p.click('#btn-salvar')
    criar_senha(pg)
    # trocar
    p.click('#btn-config')
    p.click('#btn-senha-trocar')
    p.fill('#senha-atual', SENHA)
    p.fill('#senha-nova', 'outra senha forte')
    p.fill('#senha-confirma', 'outra senha forte')
    p.click('#senha-ok')
    p.wait_for_timeout(2500)
    p.keyboard.press('Escape')
    p.reload()
    entrar(p, SENHA)
    p.wait_for_selector('#cofre-erro:has-text("incorreta")', timeout=20000)
    entrar(p, 'outra senha forte')
    p.wait_for_selector('body[data-pronto]', state='attached', timeout=20000)
    # remover: senha errada não remove
    p.click('#btn-config')
    p.click('#btn-senha-remover')
    p.fill('#senha-atual', 'errada')
    p.click('#senha-ok')
    p.wait_for_timeout(2000)
    assert p.evaluate("!!localStorage.getItem('atas.cofre.v1')")
    p.click('#btn-senha-remover')
    p.fill('#senha-atual', 'outra senha forte')
    p.click('#senha-ok')
    p.wait_for_selector('#btn-senha-criar:not([hidden])', timeout=20000)
    p.wait_for_timeout(300)
    assert SEGREDO in armazenamento_bruto(p)  # voltou a ficar em texto, como pedido
    p.keyboard.press('Escape')
    p.reload()
    p.wait_for_selector('body[data-pronto]', state='attached')
    assert p.is_hidden('#tela-cofre')


def test_senha_curta_ou_diferente_e_recusada(pagina):
    pg = pagina()
    p = pg.p
    p.click('#btn-config')
    p.click('#btn-senha-criar')
    p.fill('#senha-nova', 'curta')
    p.fill('#senha-confirma', 'curta')
    p.click('#senha-ok')
    assert 'pelo menos 8' in p.inner_text('#senha-erro')
    p.fill('#senha-nova', 'senha boa 123')
    p.fill('#senha-confirma', 'senha boa 124')
    p.click('#senha-ok')
    assert 'não bate' in p.inner_text('#senha-erro')
    assert not p.evaluate("!!localStorage.getItem('atas.cofre.v1')")


def test_backup_protegido_ida_e_volta(pagina, tmp_path):
    pg = pagina()
    p = pg.p
    p.fill('[data-f="ordemDoDia"]', SEGREDO)
    p.click('#btn-salvar')
    criar_senha(pg)
    p.click('#btn-config')
    with p.expect_download() as d:
        p.click('#btn-exportar')
    arquivo = tmp_path / 'backup.json'
    d.value.save_as(arquivo)
    conteudo = arquivo.read_text(encoding='utf-8')
    assert 'protegido' in d.value.suggested_filename
    assert SEGREDO not in conteudo and json.loads(conteudo)['protegido'] == 1

    # outro aparelho, sem senha: importa digitando a senha do backup
    pg2 = pagina()
    pg2.p.click('#btn-config')
    pg2.p.set_input_files('#arq-importar', str(arquivo))
    pg2.p.wait_for_selector('#dlg-senha[open]')
    pg2.p.fill('#senha-atual', SENHA)
    pg2.p.click('#senha-ok')
    pg2.p.wait_for_function(f"(JSON.parse(localStorage.getItem('atas.lista.v1')) || []).some(a => a.ordemDoDia === '{SEGREDO}')", timeout=20000)


def test_backup_sem_senha_avisa_antes(pagina):
    pg = pagina()
    pg.responder = lambda m: False if 'SEM proteção' in m else True
    pg.p.click('#btn-config')
    pg.p.click('#btn-exportar')
    pg.p.wait_for_timeout(300)
    assert any('SEM proteção' in m for m in pg.dialogos)


def test_gravacoes_guardadas_ficam_cifradas(pagina):
    pg = pagina()
    p = pg.p
    audio = list((FIXTURES / 'audio.mp3').read_bytes())
    p.evaluate("""async (bytes) => {
      const db = await new Promise((ok) => { const r = indexedDB.open('atas-gravacoes', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('gravacoes', { keyPath: 'id' }); r.result.createObjectStore('pedacos', { keyPath: ['grav', 'seq'] }); };
        r.onsuccess = () => ok(r.result); });
      const tx = db.transaction(['gravacoes', 'pedacos'], 'readwrite');
      tx.objectStore('gravacoes').put({ id: 'g1', mime: 'audio/mpeg', criadaEm: new Date().toISOString(), duracaoMs: 60000, estado: 'gravando', seq: 1 });
      tx.objectStore('pedacos').put({ grav: 'g1', seq: 0, blob: new Blob([new Uint8Array(bytes)], { type: 'audio/mpeg' }) });
      await new Promise((ok) => { tx.oncomplete = ok; });
      db.close();
    }""", audio)
    criar_senha(pg)
    p.wait_for_timeout(500)
    formato = p.evaluate("""async () => {
      const db = await new Promise((ok) => { const r = indexedDB.open('atas-gravacoes', 1); r.onsuccess = () => ok(r.result); });
      const ps = await new Promise((ok) => { const r = db.transaction('pedacos').objectStore('pedacos').getAll(); r.onsuccess = () => ok(r.result); });
      return ps.map((x) => ({ blob: !!x.blob, cif: !!x.cif }));
    }""")
    assert formato == [{'blob': False, 'cif': True}]
    # depois de trancar e destrancar, a gravação é recuperada e enviada normalmente
    p.reload()
    entrar(p)
    p.wait_for_selector('#aviso-recuperar:not([hidden])', timeout=20000)
    p.click('#btn-recuperar')
    p.wait_for_selector('#gravacao-pronta:not([hidden])')
    p.click('#btn-gerar-ia')
    p.wait_for_selector('#progresso-txt:has-text("Pronto")', timeout=30000)
    enviado = pg.gemini.partes_midia()[0]['inlineData']['data']
    assert len(enviado) > 1000


def test_nao_funciona_dentro_de_moldura_de_outro_site(pagina, site):
    pg = pagina()
    p = pg.p
    # página "de outro site" que tenta embutir o sistema escondido (sem permissão para sair da moldura)
    p.set_content(f'<iframe id="f" sandbox="allow-scripts allow-same-origin allow-forms" src="{site}" width="800" height="600"></iframe>')
    frame = p.frame_locator('#f')
    p.wait_for_timeout(1500)
    display = p.evaluate("document.getElementById('f').contentDocument?.documentElement ? getComputedStyle(document.getElementById('f').contentDocument.documentElement).display : 'inacessível'")
    assert display in ('none', 'inacessível')
    assert frame.locator('#btn-salvar').is_hidden()
