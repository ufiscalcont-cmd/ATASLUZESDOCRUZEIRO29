"""Funções de texto (extenso, montagem da ata) e carregamento da página."""


def test_pagina_carrega_sem_erros(pagina):
    pg = pagina()
    assert 'Gerador de Atas' in pg.p.inner_text('header')
    assert 'À G∴ D∴ G∴ A∴ D∴ U∴' in pg.p.inner_text('#folha')
    assert pg.erros() == []


def test_extenso(pagina):
    pg = pagina()
    r = pg.p.evaluate("""() => [
        Extenso.extenso(2025), Extenso.extenso(6025), Extenso.extenso(175), Extenso.extenso(1250), Extenso.extenso(100),
        Extenso.ordinalDia(1), Extenso.ordinalDia(23), Extenso.ordinalDia(31), Extenso.numComExtenso(7),
        Extenso.dataLavratura('2026-11-19'), Extenso.hora('20:00'), Extenso.hora('21:45')]""")
    assert r == ['dois mil e vinte e cinco', 'seis mil e vinte e cinco', 'cento e setenta e cinco', 'mil duzentos e cinquenta', 'cem',
                 'primeiro', 'vigésimo terceiro', 'trigésimo primeiro', '07 (sete)',
                 'ao décimo nono dia do mês de novembro do ano de dois mil e vinte e seis da E∴ V∴ e seis mil e vinte e seis da V∴ L∴',
                 '20h', '21h45min']


def test_montagem_da_ata(pagina):
    pg = pagina()
    p = pg.p
    p.fill('[data-f="presentesQuadro"]', '9')
    p.fill('[data-f="visitantesNomes"]', 'Ir∴ João Silva; Pedro Lima')
    p.fill('[data-f="tronco.valor"]', '120')
    p.fill('[data-f="ordemDoDia"]', 'Segunda instrução e o que houver')
    p.wait_for_function("document.querySelector('#previa').innerText.includes('Segunda instrução')")  # a prévia redesenha no próximo quadro
    t = p.inner_text('#previa')
    assert '09 (nove) IIr∴ do quadro e 02 (dois) IIr∴ visitantes' in t
    assert 'saudou os IIr∴ visitantes João Silva e Pedro Lima na forma ritualística' in t
    assert '120 (cento e vinte) quilos de medalhas cunhadas' in t
    assert 'ORDEM DO DIA: Segunda instrução e o que houver.' in t
    assert 'V∴ M∴ AUGUSTO CESAR SANTIAGO TEIXEIRA' in t


def test_palavra_longa_nao_estoura_a_folha(pagina):
    pg = pagina()
    pg.p.fill('[data-f="ordemDoDia"]', 'V' * 300)
    estouro = pg.p.evaluate("Math.max(...[...document.querySelectorAll('#previa p')].map(p => p.scrollWidth - p.clientWidth))")
    assert estouro <= 1
