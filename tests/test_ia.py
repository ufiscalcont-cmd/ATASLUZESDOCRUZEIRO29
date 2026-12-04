"""Geração da ata pela IA (Gemini simulado): áudio, vídeo, novas tentativas, PDFs e revisão."""
from conftest import CHAVE, FIXTURES


def esperar_fim(p, seletor='#progresso-txt', tempo=60000):
    p.wait_for_function(f"/Pronto|Erro/.test(document.querySelector('{seletor}').textContent)", timeout=tempo)
    return p.inner_text(seletor)


def test_audio_preenche_a_ata_e_chave_vai_no_cabecalho(pagina):
    pg = pagina()
    pg.p.set_input_files('#arq-audio', str(FIXTURES / 'audio.mp3'))
    pg.p.click('#btn-gerar-ia')
    assert 'Pronto' in esperar_fim(pg.p)
    assert pg.p.input_value('[data-f="ordemDoDia"]') == 'Instrução do grau e o que houver.'
    assert pg.p.input_value('[data-f="tronco.valor"]') == '80'
    modelo, url, cab, corpo = pg.gemini.chamadas[-1]
    assert cab == CHAVE and CHAVE not in url
    assert pg.gemini.partes_midia()[0]['inlineData']['mimeType'].startswith('audio/')
    assert pg.erros() == []


def test_video_mp4_vira_audio_antes_de_enviar(pagina):
    pg = pagina()
    pg.p.set_input_files('#arq-audio', str(FIXTURES / 'video.mp4'))
    pg.p.click('#btn-gerar-ia')
    assert 'Pronto' in esperar_fim(pg.p, tempo=120000)
    midia = pg.gemini.partes_midia()[0]['inlineData']
    assert midia['mimeType'] == 'audio/ogg'
    assert pg.erros() == []


def test_google_ocupado_tenta_de_novo_e_troca_de_modelo(pagina):
    pg = pagina(acelerar=True)
    pg.gemini.modelos = ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-flash-latest']
    pg.gemini.ocupados = {'gemini-flash-latest', 'gemini-3.8-flash'}
    pg.p.set_input_files('#arq-audio', str(FIXTURES / 'audio.mp3'))
    pg.p.click('#btn-gerar-ia')
    assert 'Pronto' in esperar_fim(pg.p)
    usados = [c[0] for c in pg.gemini.chamadas]
    assert usados[-1] == 'gemini-3.7-flash'
    assert 'gemini-2.5-flash' not in usados


def test_todos_ocupados_mostra_aviso_claro(pagina):
    pg = pagina(acelerar=True)
    pg.gemini.ocupados = {'gemini-flash-latest', 'gemini-pro-latest', 'gemini-flash-lite-latest'}
    pg.gemini.modelos = []
    pg.p.set_input_files('#arq-audio', str(FIXTURES / 'audio.mp3'))
    pg.p.click('#btn-gerar-ia')
    assert 'sobrecarregados' in esperar_fim(pg.p)


def test_pdf_de_expedientes_vira_resumo(pagina):
    pg = pagina()
    caixa = '.pdfs[data-secao="expedientes"]'
    pg.p.set_input_files(f'{caixa} input[type=file]', str(FIXTURES / 'prancha.pdf'))
    pg.p.click(f'{caixa} [data-resumir]')
    pg.p.wait_for_function(f"document.querySelector('{caixa} .pdf-status').textContent.includes('Pronto')")
    assert pg.p.input_value('[data-f="expedientes"]').startswith('Prancha nº 12/2026')
    # gerar pelo áudio depois não apaga o que veio do PDF
    pg.p.set_input_files('#arq-audio', str(FIXTURES / 'audio.mp3'))
    pg.p.click('#btn-gerar-ia')
    esperar_fim(pg.p)
    assert pg.p.input_value('[data-f="expedientes"]').startswith('Prancha nº 12/2026')


def test_revisar_redacao(pagina):
    pg = pagina()
    pg.p.fill('[data-f="ordemDoDia"]', 'texto com erro')
    pg.p.click('#btn-revisar-ia')
    pg.p.wait_for_function("document.querySelector('[data-f=ordemDoDia]').value === 'TEXTO COM ERRO'")
