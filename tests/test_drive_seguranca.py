"""Google Drive (simulado) e proteções contra dados maliciosos."""
from conftest import FIXTURES


def conectar(pg):
    pg.p.click('#btn-drive')
    pg.p.wait_for_function("document.querySelector('#btn-drive').classList.contains('on')")
    pg.p.wait_for_function("/conectado|Salvo/.test(document.querySelector('#status-drive').textContent)")


def test_salva_no_drive_sem_duplicar_e_abre_em_outro_aparelho(pagina):
    pg = pagina()
    conectar(pg)
    pg.p.fill('[data-f="ordemDoDia"]', 'Instrução de Aprendiz')
    pg.p.click('#btn-salvar')
    pg.p.wait_for_function("document.querySelector('#status-drive').textContent.includes('Salvo no Drive')")
    pg.p.click('#btn-salvar')
    pg.p.wait_for_timeout(600)
    assert len(pg.drive.por_tipo('ata')) == 1
    config = pg.drive.por_tipo('config')
    assert config and b'chave-de-teste' not in config[0]['content']  # chave só vai com opção marcada

    # "outro aparelho": navegador limpo, mesmo Drive
    pg2 = pagina()
    pg2.drive.arquivos = pg.drive.arquivos
    pg2.drive.n = pg.drive.n
    conectar(pg2)
    pg2.p.click('#btn-historico')
    pg2.p.wait_for_selector('[data-abrir-drive]')
    pg2.p.click('[data-abrir-drive]')
    pg2.p.wait_for_function("document.querySelector('[data-f=ordemDoDia]').value === 'Instrução de Aprendiz'")


def test_backup_malicioso_nao_executa_codigo(pagina):
    pg = pagina()
    pg.p.click('#btn-config')
    pg.p.set_input_files('#arq-importar', str(FIXTURES / 'evil.json'))
    pg.p.wait_for_timeout(500)
    pg.p.click('#dlg-config footer button')
    pg.p.click('#btn-historico')
    pg.p.click('[data-hist="local"]')
    pg.p.locator('[data-abrir]').last.click()
    pg.p.wait_for_timeout(300)
    assert pg.p.evaluate('window.__xss') is None
    assert pg.p.evaluate('({}).x') is None
    assert pg.erros() == []
