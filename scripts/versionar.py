#!/usr/bin/env python3
"""Carimba a versão do site antes de publicar.

- Calcula uma "impressão digital" (hash) de todos os arquivos do site.
- Coloca ?v=<hash do arquivo> nos <script> e <link> do index.html, para o navegador
  buscar a versão nova sem precisar de Ctrl+F5.
- Atualiza a versão do service worker (sw.js) e js/versao.js, o que dispara o aviso
  "Nova versão disponível" para quem estiver com o sistema aberto.

Uso:  python3 scripts/versionar.py      (rodar sempre antes do commit)
      python3 scripts/versionar.py --conferir   (só confere se está tudo carimbado; para o CI)
"""
import datetime
import hashlib
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
INDEX = RAIZ / 'index.html'
SW = RAIZ / 'sw.js'
VERSAO_JS = RAIZ / 'js' / 'versao.js'


def hash_arquivo(caminho: Path) -> str:
    return hashlib.sha256(caminho.read_bytes()).hexdigest()[:10]


def carimbar_index(html: str) -> str:
    def troca(m):
        atributo, caminho = m.group(1), m.group(2)
        arquivo = RAIZ / caminho
        if not arquivo.exists():
            return m.group(0)
        return f'{atributo}="{caminho}?v={hash_arquivo(arquivo)}"'
    return re.sub(r'(src|href)="((?:js|css|lib)/[^"?]+\.(?:js|css))(?:\?v=[^"]*)?"', troca, html)


def hash_geral() -> str:
    h = hashlib.sha256()
    for p in sorted(RAIZ.rglob('*')):
        rel = p.relative_to(RAIZ).as_posix()
        if (not p.is_file() or rel.startswith(('tests/', 'scripts/')) or rel.split('/')[0].startswith('.')
                or '__pycache__' in rel or rel in ('sw.js', 'js/versao.js', 'README.md')):
            continue
        h.update(rel.encode())
        conteudo = p.read_bytes()
        if rel == 'index.html':  # ignora os próprios carimbos
            conteudo = re.sub(rb'\?v=[0-9a-f]+', b'', conteudo)
        h.update(conteudo)
    return h.hexdigest()[:8]


def main():
    conferir = '--conferir' in sys.argv
    html_antigo = INDEX.read_text(encoding='utf-8')
    html_novo = carimbar_index(html_antigo)
    codigo = hash_geral()
    sw_antigo = SW.read_text(encoding='utf-8')
    sw_novo = re.sub(r"const VERSAO = '[^']*';", f"const VERSAO = '{codigo}';", sw_antigo)
    atual = VERSAO_JS.read_text(encoding='utf-8') if VERSAO_JS.exists() else ''
    if f"codigo: '{codigo}'" in atual:
        versao_nova = atual
    else:
        hoje = datetime.date.today().strftime('%d/%m/%Y')
        versao_nova = f"// Gerado por scripts/versionar.py — não editar à mão.\nwindow.VERSAO_APP = {{ codigo: '{codigo}', data: '{hoje}' }};\n"

    if conferir:
        ok = html_novo == html_antigo and sw_novo == sw_antigo and versao_nova == atual
        print('versões em dia' if ok else 'rode: python3 scripts/versionar.py')
        sys.exit(0 if ok else 1)

    INDEX.write_text(html_novo, encoding='utf-8')
    SW.write_text(sw_novo, encoding='utf-8')
    VERSAO_JS.write_text(versao_nova, encoding='utf-8')
    # o index.html carimbado muda o hash do versao.js; passa de novo para ficar estável
    INDEX.write_text(carimbar_index(INDEX.read_text(encoding='utf-8')), encoding='utf-8')
    print('versão', codigo)


if __name__ == '__main__':
    main()
