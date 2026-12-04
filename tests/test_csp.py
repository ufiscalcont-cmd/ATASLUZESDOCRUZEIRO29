"""Com a política de segurança (CSP) ligada: nenhuma função pode ser bloqueada."""
from conftest import FIXTURES


def test_fluxo_completo_com_csp(pagina):
    pg = pagina(csp=True)
    p = pg.p
    p.set_input_files('#arq-audio', str(FIXTURES / 'video.mp4'))  # ffmpeg.wasm (WebAssembly + worker)
    p.click('#btn-gerar-ia')
    p.wait_for_selector('#progresso-txt:has-text("Pronto")', timeout=120000)
    with p.expect_download():
        p.click('#btn-docx')  # docx.js
    caixa = '.pdfs[data-secao="atos"]'
    p.set_input_files(f'{caixa} input[type=file]', str(FIXTURES / 'prancha.pdf'))
    p.click(f'{caixa} [data-resumir]')
    p.wait_for_selector(f'{caixa} .pdf-status:has-text("Pronto")')
    p.click('#btn-drive')
    p.wait_for_selector('#btn-drive.on')
    bloqueios = [c for c in pg.console if 'Content Security' in c or 'Refused' in c or 'PAGEERR' in c]
    assert bloqueios == []
