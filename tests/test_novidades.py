"""Recursos novos: desfazer IA, gravação recuperável, conflito no Drive, balaústre automático,
quadro de obreiros, notas da sessão, refazer seção, Livro de Atas, prévia em páginas e versionamento."""
import io
import json
import re
import subprocess
import sys
import zipfile
from pathlib import Path

from conftest import FIXTURES, RAIZ
from test_ia import esperar_fim
from test_drive_seguranca import conectar

OF = {'vm': 'AUGUSTO CESAR SANTIAGO TEIXEIRA', 'vig1': 'ELISEU', 'vig2': 'LUCAS', 'orador': 'RAFAEL', 'secretario': 'MARCIO ALVES DE ANDRADE'}


def ata(id, grau='APRENDIZ', data='2026-11-20', numero='60', status='final', **extra):
    base = {'id': id, 'grau': grau, 'data': data, 'numero': numero, 'status': status, 'tipo': 'ECONÔMICA', 'ordemDoDia': f'Pauta da ata {id}.', 'oficiais': OF}
    base.update(extra)
    return base


def test_desfazer_o_que_a_ia_fez(pagina):
    pg = pagina()
    pg.p.fill('[data-f="ordemDoDia"]', 'Texto escrito à mão.')
    pg.p.set_input_files('#arq-audio', str(FIXTURES / 'audio.mp3'))
    pg.p.click('#btn-gerar-ia')
    esperar_fim(pg.p)
    assert pg.p.input_value('[data-f="ordemDoDia"]') == 'Instrução do grau e o que houver.'
    assert pg.p.is_visible('#btn-desfazer-ia')
    pg.p.click('#btn-desfazer-ia')
    assert pg.p.input_value('[data-f="ordemDoDia"]') == 'Texto escrito à mão.'
    assert pg.p.is_hidden('#btn-desfazer-ia')


def test_notas_da_sessao_ficam_guardadas(pagina):
    pg = pagina()
    pg.p.set_input_files('#arq-audio', str(FIXTURES / 'audio.mp3'))
    pg.p.click('#btn-gerar-ia')
    esperar_fim(pg.p)
    assert 'Ir∴ Marcio agradeceu' in pg.p.input_value('[data-f="transcricao"]')
    salvo = pg.p.evaluate('JSON.parse(localStorage.getItem("atas.lista.v1"))[0].transcricao')
    assert 'abriu os trabalhos' in salvo


def test_gravacao_interrompida_pode_ser_recuperada(pagina):
    pg = pagina()
    audio = list((FIXTURES / 'audio.mp3').read_bytes())
    # simula uma gravação que estava em andamento quando a página fechou
    pg.p.evaluate("""async (bytes) => {
      const db = await new Promise((ok) => { const r = indexedDB.open('atas-gravacoes', 1); r.onsuccess = () => ok(r.result); });
      const tx = db.transaction(['gravacoes', 'pedacos'], 'readwrite');
      tx.objectStore('gravacoes').put({ id: 'g1', mime: 'audio/mpeg', criadaEm: new Date().toISOString(), duracaoMs: 4321000, estado: 'gravando', seq: 2 });
      const u = new Uint8Array(bytes), meio = Math.floor(u.length / 2);
      tx.objectStore('pedacos').put({ grav: 'g1', seq: 0, blob: new Blob([u.slice(0, meio)], { type: 'audio/mpeg' }) });
      tx.objectStore('pedacos').put({ grav: 'g1', seq: 1, blob: new Blob([u.slice(meio)], { type: 'audio/mpeg' }) });
      await new Promise((ok) => { tx.oncomplete = ok; });
    }""", audio)
    pg.p.reload()
    pg.p.wait_for_selector('#aviso-recuperar:not([hidden])')
    assert '01:12:01' in pg.p.inner_text('#aviso-recuperar-txt') and 'interrompida' in pg.p.inner_text('#aviso-recuperar-txt')
    pg.p.click('#btn-recuperar')
    pg.p.wait_for_selector('#gravacao-pronta:not([hidden])')
    pg.p.click('#btn-gerar-ia')
    assert 'Pronto' in esperar_fim(pg.p)
    enviado = pg.gemini.partes_midia()[0]['inlineData']
    assert len(enviado['data']) > 1000
    pg.p.wait_for_timeout(300)
    restantes = pg.p.evaluate("""async () => {
      const db = await new Promise((ok) => { const r = indexedDB.open('atas-gravacoes', 1); r.onsuccess = () => ok(r.result); });
      return new Promise((ok) => { const r = db.transaction('gravacoes').objectStore('gravacoes').count(); r.onsuccess = () => ok(r.result); });
    }""")
    assert restantes == 0  # depois de virar ata, a gravação sai do aparelho


def _preparar_conflito(pagina):
    pg = pagina()
    conectar(pg)
    pg.p.fill('[data-f="ordemDoDia"]', 'Versão inicial')
    pg.p.click('#btn-salvar')
    pg.p.wait_for_function("document.querySelector('#status-drive').textContent.includes('Salvo no Drive')")
    fid = pg.drive.por_tipo('ata')[0]['id']
    pg.drive.modificar_por_fora = fid  # outro aparelho mexeu no Drive
    pg.p.fill('[data-f="ordemDoDia"]', 'Versão deste aparelho')
    return pg, fid


def test_conflito_no_drive_substituir(pagina):
    pg, fid = _preparar_conflito(pagina)
    pg.p.click('#btn-salvar')
    pg.p.wait_for_function("document.querySelector('#status-drive').textContent.includes('Salvo no Drive')")
    assert any('alterada no Google Drive' in m for m in pg.dialogos)
    assert b'Vers\\u00e3o deste aparelho' in pg.drive.arquivos[fid]['content'] or 'Versão deste aparelho'.encode() in pg.drive.arquivos[fid]['content']


def test_conflito_no_drive_guardar_as_duas(pagina):
    pg, fid = _preparar_conflito(pagina)
    pg.responder = lambda m: 'alterada no Google Drive' not in m
    pg.p.click('#btn-salvar')
    pg.p.wait_for_function("document.querySelector('#status-drive').textContent.includes('duas versões')")
    atas_drive = pg.drive.por_tipo('ata')
    assert len(atas_drive) == 2
    assert any('cópia deste aparelho' in f['name'] for f in atas_drive)


def test_balaustre_pega_a_ultima_sessao_do_grau(pagina):
    pg = pagina(armazenamento={'atas.lista.v1': [ata('ata_a', data='2026-11-20', numero='60'), ata('ata_b', data='2026-11-06', numero='59'),
                                                  ata('ata_c', grau='COMPANHEIRO', data='2026-11-13', numero='16')]})
    pg.p.click('#btn-nova')
    pg.p.wait_for_function("document.querySelector('[data-f=\"balaustre.data\"]').value === '2026-11-20'")
    assert 'nº 60' in pg.p.inner_text('#dica-balaustre')
    pg.p.select_option('[data-f="grau"]', 'COMPANHEIRO')
    assert pg.p.input_value('[data-f="balaustre.data"]') == '2026-11-13'
    # mexeu à mão: o sistema para de mudar
    pg.p.fill('[data-f="balaustre.data"]', '2026-10-01')
    pg.p.select_option('[data-f="grau"]', 'APRENDIZ')
    assert pg.p.input_value('[data-f="balaustre.data"]') == '2026-10-01'


def test_quadro_de_obreiros_e_lista_de_presenca(pagina):
    quadro = [{'id': 'ir_1', 'nome': 'José Aprendiz', 'cargo': '', 'grau': 'APRENDIZ'},
              {'id': 'ir_2', 'nome': 'João Companheiro', 'cargo': 'Hosp∴', 'grau': 'COMPANHEIRO'},
              {'id': 'ir_3', 'nome': 'Pedro Mestre', 'cargo': 'Tes∴', 'grau': 'MESTRE'}]
    pg = pagina({'quadro': quadro})
    assert pg.p.eval_on_selector_all('[data-presente]', 'e => e.length') == 3
    pg.p.select_option('[data-f="grau"]', 'COMPANHEIRO')
    assert pg.p.eval_on_selector_all('[data-presente]', 'e => e.length') == 2  # aprendiz não entra em sessão de companheiro
    pg.p.click('#btn-presenca-todos')
    assert pg.p.input_value('[data-f="presentesQuadro"]') == '2'
    pg.p.uncheck('[data-presente="ir_3"]')
    assert pg.p.input_value('[data-f="presentesQuadro"]') == '1'
    pg.p.wait_for_function("document.querySelector('#previa').innerText.includes('01 (um) Ir∴ do quadro')")
    # a IA recebe a grafia dos nomes
    pg.p.set_input_files('#arq-audio', str(FIXTURES / 'audio.mp3'))
    pg.p.click('#btn-gerar-ia')
    esperar_fim(pg.p)
    prompt = pg.gemini.chamadas[-1][3]['contents'][0]['parts'][0]['text']
    assert 'Pedro Mestre (Tes∴)' in prompt


def test_cadastro_do_quadro_em_configuracoes(pagina):
    pg = pagina()
    pg.responder = lambda m: 'Ana Souza - Tes∴\nBruno Lima' if 'Cole os nomes' in m else True
    pg.p.click('#btn-config')
    pg.p.click('#btn-quadro-colar')
    pg.p.click('#btn-quadro-add')
    pg.p.fill('#quadro-lista tr:last-child input', 'Carlos Dias')
    pg.p.click('#dlg-config footer button.primario')
    pg.p.wait_for_function('(JSON.parse(localStorage.getItem("atas.config.v1")).quadro || []).length === 3')
    cfg = pg.p.evaluate('JSON.parse(localStorage.getItem("atas.config.v1")).quadro')
    assert [i['nome'] for i in cfg] == ['Ana Souza', 'Bruno Lima', 'Carlos Dias']
    assert cfg[0]['cargo'] == 'Tes∴'


def test_refazer_uma_secao_com_ia(pagina):
    pg = pagina()
    pg.p.fill('[data-f="expedientes"]', 'texto original dos expedientes')
    pg.p.click('label:has(textarea[data-f="expedientes"]) .mini-ia')
    pg.p.click('[data-sugestao^="Deixe mais resumido"]')
    pg.p.click('#reescrever-ok')
    pg.p.wait_for_function("document.querySelector('[data-f=expedientes]').value === 'Texto reescrito pela IA.'")
    prompt = pg.gemini.chamadas[-1][3]['contents'][0]['parts'][0]['text']
    assert 'Expedientes' in prompt and 'mais resumido' in prompt and 'texto original dos expedientes' in prompt
    pg.p.click('#btn-desfazer-ia')
    assert pg.p.input_value('[data-f="expedientes"]') == 'texto original dos expedientes'


def test_livro_de_atas(pagina):
    atas = [ata('ata_1', data='2026-03-04', numero='45'), ata('ata_2', grau='COMPANHEIRO', data='2026-05-10', numero='9'),
            ata('ata_3', data='2026-09-01', numero='58', status='rascunho'), ata('ata_4', data='2025-12-01', numero='40')]
    pg = pagina(armazenamento={'atas.lista.v1': atas})
    pg.p.click('#btn-historico')
    pg.p.click('#btn-livro')
    pg.p.fill('#livro-de', '2026-01-01')
    pg.p.fill('#livro-ate', '2026-12-31')
    pg.p.dispatch_event('#livro-ate', 'change')
    assert '2 ata(s)' in pg.p.inner_text('#livro-contagem')  # a de 2025 e o rascunho ficam fora
    with pg.p.expect_download() as d:
        pg.p.click('#livro-ok')
    assert d.value.suggested_filename.startswith('LIVRO DE ATAS')
    z = zipfile.ZipFile(io.BytesIO(open(d.value.path(), 'rb').read()))
    doc = z.read('word/document.xml').decode()
    texto = re.sub(r'<[^>]+>', '', doc)
    assert 'LIVRO DE ATAS' in texto and 'SUMÁRIO' in texto
    assert texto.index('Pauta da ata ata_1') < texto.index('Pauta da ata ata_2')
    assert 'ata_3' not in texto and 'ata_4' not in texto
    assert doc.count('<w:sectPr') == 3  # capa/sumário + 2 atas, cada uma em página nova


def test_previa_em_paginas(pagina):
    pg = pagina({'documento': {'timbre': 'moderno'}})
    pg.p.fill('[data-f="ordemDoDia"]', 'Após a leitura, o Ir∴ comentou os pontos principais e os irmãos debateram. ' * 70)
    pg.p.wait_for_timeout(400)
    n = pg.p.eval_on_selector_all('.pagina', 'e => e.length')
    assert n >= 2
    assert pg.p.inner_text('#previa-paginas') == f'{n} páginas'
    estouro = pg.p.evaluate("Math.max(...[...document.querySelectorAll('.pg-corpo')].map(c => c.scrollHeight - c.clientHeight))")
    assert estouro <= 1
    assert pg.p.eval_on_selector_all('.pg-timbre', 'e => e.length') == n


def test_versao_carimbada_e_app_instalavel():
    r = subprocess.run([sys.executable, str(RAIZ / 'scripts' / 'versionar.py'), '--conferir'], capture_output=True, text=True)
    assert r.returncode == 0, 'Rode python3 scripts/versionar.py antes de publicar'
    html = (RAIZ / 'index.html').read_text(encoding='utf-8')
    assert re.search(r'src="js/app/main\.js\?v=[0-9a-f]{10}"', html)
    manifesto = json.loads((RAIZ / 'manifest.webmanifest').read_text(encoding='utf-8'))
    assert manifesto['display'] == 'standalone' and len(manifesto['icons']) >= 2
    sw = (RAIZ / 'sw.js').read_text(encoding='utf-8')
    for arq in re.findall(r"'((?:js|css|lib|assets)/[^']+)'", sw):
        assert (RAIZ / arq).exists(), f'sw.js lista arquivo inexistente: {arq}'
