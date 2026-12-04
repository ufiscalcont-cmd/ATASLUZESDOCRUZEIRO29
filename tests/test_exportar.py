"""Word (.docx) e impressão/PDF."""
import io
import re
import zipfile


def baixar_docx(p, botao='#btn-docx'):
    with p.expect_download() as d:
        p.click(botao)
    caminho = d.value.path()
    return d.value.suggested_filename, zipfile.ZipFile(io.BytesIO(open(caminho, 'rb').read()))


def test_word_tem_cabecalho_e_simbolo_em_cambria_math(pagina):
    pg = pagina({'documento': {'timbre': 'moderno'}})
    pg.p.fill('[data-f="ordemDoDia"]', 'Instrução')
    nome, z = baixar_docx(pg.p)
    assert re.match(r'ATA SESSAO DE APRENDIZ \d+ \d\d \d\d \d{4}\.docx', nome)
    cab = z.read('word/header1.xml').decode()
    doc = z.read('word/document.xml').decode()
    assert 'Loja Maçônica Luzes do Cruzeiro Nº 29' in cab
    assert any(n.startswith('word/media/') for n in z.namelist())  # timbre
    runs = re.findall(r'<w:r>(.*?)</w:r>', cab + doc, re.S)
    com_simbolo = [r for r in runs if '∴' in r]
    assert com_simbolo and all('Cambria Math' in r for r in com_simbolo)


def test_impressao_monta_area_de_impressao(pagina):
    pg = pagina()
    pg.p.evaluate('window.print = () => { window.__imprimiu = true }')
    pg.p.click('#btn-pdf')
    pg.p.wait_for_function('window.__imprimiu === true')
    assert 'À G∴ D∴ G∴ A∴ D∴ U∴' in pg.p.inner_html('#area-impressao')
