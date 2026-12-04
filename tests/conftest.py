"""Infraestrutura dos testes: servidor local, navegador e simuladores do Gemini e do Google Drive.

Rodar:  pip install pytest playwright && playwright install chromium && pytest -q tests
"""
import functools
import http.server
import json
import os
import re
import threading
import urllib.parse
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
FIXTURES = Path(__file__).resolve().parent / 'fixtures'
CHAVE = 'AQ.chave-de-teste'


class _Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@pytest.fixture(scope='session')
def site():
    handler = functools.partial(_Silencioso, directory=str(RAIZ))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{srv.server_address[1]}/'
    srv.shutdown()


@pytest.fixture(scope='session')
def navegador():
    with sync_playwright() as p:
        caminho = os.environ.get('CHROME_PATH')
        b = p.chromium.launch(executable_path=caminho or None, args=['--no-sandbox'])
        yield b
        b.close()


class Gemini:
    """Simula a API do Gemini. `respostas` decide o que devolver para cada modelo."""

    def __init__(self):
        self.chamadas = []  # (modelo, url, cabeçalho da chave, corpo)
        self.ocupados = set()  # modelos que respondem 503
        self.inexistentes = set()  # modelos que respondem 404
        self.modelos = ['gemini-flash-latest']
        self.resposta_ata = {
            'ordemDoDia': 'Instrução do grau e o que houver.', 'expedientes': '', 'palavraSul': 'o Ir∴ Marcio agradeceu.',
            'palavraNorte': '', 'palavraOriente': '', 'observacoes': '', 'troncoHouve': True, 'troncoValor': '80',
            'balaustreModo': 'suprimido', 'transcricao': 'O V∴ M∴ abriu os trabalhos. O Ir∴ Marcio agradeceu.',
        }
        self.resposta_pdf = {'texto': 'Prancha nº 12/2026 da Loja Harmonia e Concórdia nº 28, convidando para Sessão Magna', 'observacoes': ''}

    def __call__(self, route, req):
        url = req.url
        if '/models?' in url:
            return route.fulfill(status=200, content_type='application/json', body=json.dumps(
                {'models': [{'name': 'models/' + m, 'displayName': m, 'supportedGenerationMethods': ['generateContent']} for m in self.modelos]}))
        corpo = json.loads(req.post_data or '{}')
        modelo = url.split('/models/')[1].split(':')[0] if '/models/' in url else ''
        self.chamadas.append((modelo, url, req.headers.get('x-goog-api-key'), corpo))
        if modelo in self.ocupados:
            return route.fulfill(status=503, content_type='application/json', body=json.dumps({'error': {'code': 503, 'message': 'This model is currently experiencing high demand.'}}))
        if modelo in self.inexistentes:
            return route.fulfill(status=404, content_type='application/json', body=json.dumps({'error': {'code': 404, 'message': 'no longer available to new users'}}))
        partes = corpo.get('contents', [{}])[0].get('parts', [])
        texto = partes[0].get('text', '') if partes else ''
        if any(p.get('inlineData', {}).get('mimeType') == 'application/pdf' for p in partes):
            out = self.resposta_pdf
        elif '"ok":"sim"' in texto:
            out = {'ok': 'sim'}
        elif 'Revise a ortografia' in texto:
            campos = json.loads(texto[texto.index('{'):])
            out = {k: (v.upper() if v else v) for k, v in campos.items()}
        elif 'REESCREVER' in texto:
            out = {'texto': 'Texto reescrito pela IA.'}
        else:
            out = self.resposta_ata
        route.fulfill(status=200, content_type='application/json',
                      body=json.dumps({'candidates': [{'content': {'parts': [{'text': json.dumps(out, ensure_ascii=False)}]}}]}))

    def partes_midia(self, i=-1):
        return [p for p in self.chamadas[i][3]['contents'][0]['parts'] if 'inlineData' in p or 'fileData' in p]


class DriveFalso:
    """Simula o Google Drive v3 (arquivos em memória)."""

    def __init__(self):
        self.arquivos = {}
        self.n = 0
        self.modificar_por_fora = None  # id de arquivo cuja data muda "em outro aparelho"

    def _id(self):
        self.n += 1
        return '1Ab%030d' % self.n

    def _bate(self, f, q):
        if 'trashed=false' in q and f.get('trashed'):
            return False
        m = re.search(r"'([\w-]+)' in parents", q)
        if m and m.group(1) not in f.get('parents', []):
            return False
        if "mimeType='application/vnd.google-apps.folder'" in q and f['mimeType'] != 'application/vnd.google-apps.folder':
            return False
        for k, v in re.findall(r"key='(\w+)' and value='([^']*)'", q):
            if f.get('appProperties', {}).get(k) != v:
                return False
        return True

    def _hora(self):
        return '2026-12-03T23:%02d:%02d.000Z' % (self.n // 60 % 60, self.n % 60)

    def __call__(self, route, req):
        u = urllib.parse.urlparse(req.url)
        qs = urllib.parse.parse_qs(u.query)
        path = u.path

        def J(o, st=200):
            route.fulfill(status=st, content_type='application/json', body=json.dumps(o))

        if 'userinfo' in path:
            return J({'email': 'marcio.teste@gmail.com'})
        if path.startswith('/upload/drive/v3/files'):
            bnd = req.headers['content-type'].split('boundary=')[1]
            partes = req.post_data_buffer.split(b'--' + bnd.encode())
            meta = json.loads(partes[1].split(b'\r\n\r\n', 1)[1].strip())
            conteudo = partes[2].split(b'\r\n\r\n', 1)[1][:-2]
            if req.method == 'POST':
                fid = self._id()
                self.arquivos[fid] = {'id': fid, **meta}
            else:
                fid = path.rsplit('/', 1)[1]
                self.arquivos[fid].update(meta)
            self.n += 1
            self.arquivos[fid]['content'] = conteudo
            self.arquivos[fid]['modifiedTime'] = self._hora()
            f = self.arquivos[fid]
            return J({'id': fid, 'name': f['name'], 'modifiedTime': f['modifiedTime']})
        if path == '/drive/v3/files' and req.method == 'GET':
            q = qs.get('q', [''])[0]
            return J({'files': [{k: v for k, v in f.items() if k != 'content'} for f in self.arquivos.values() if self._bate(f, q)]})
        if path == '/drive/v3/files' and req.method == 'POST':
            meta = json.loads(req.post_data)
            fid = self._id()
            self.arquivos[fid] = {'id': fid, 'modifiedTime': self._hora(), **meta}
            return J({'id': fid})
        m = re.match(r'/drive/v3/files/([\w-]+)', path)
        if m and m.group(1) in self.arquivos:
            f = self.arquivos[m.group(1)]
            if req.method == 'PATCH':
                f.update(json.loads(req.post_data))
                return J({'id': f['id']})
            if qs.get('alt') == ['media']:
                return route.fulfill(status=200, content_type='application/json', body=f['content'])
            if self.modificar_por_fora == f['id']:
                f['modifiedTime'] = '2030-01-01T00:00:00.000Z'
            return J({k: v for k, v in f.items() if k != 'content'})
        J({'error': {'message': 'rota não simulada ' + path}}, 404)

    def por_tipo(self, tipo):
        return [f for f in self.arquivos.values() if f.get('appProperties', {}).get('tipo') == tipo]


# login do Google simulado (o script real não é carregado nos testes)
STUB_GOOGLE = """window.google={accounts:{oauth2:{initTokenClient:(o)=>({requestAccessToken:()=>{setTimeout(()=>o.callback({access_token:'tok123',expires_in:3600}),30)}}),revoke:()=>{}}}};"""
# acelera esperas longas (novas tentativas da IA)
ACELERA = "const __st=window.setTimeout; window.setTimeout=(f,ms,...a)=>__st(f,Math.min(ms||0,30),...a);"


class Pagina:
    def __init__(self, page, gemini, drive):
        self.p = page
        self.gemini = gemini
        self.drive = drive
        self.console = []
        self.dialogos = []
        self.responder = lambda mensagem: True  # True = OK, False = Cancelar

    def erros(self):
        ruido = ('ERR_TUNNEL', 'ERR_NAME', 'fonts.g', 'net::ERR', 'Failed to load resource')
        return [c for c in self.console if (c.startswith('error') or c.startswith('PAGEERR') or 'Content Security' in c or 'Refused' in c)
                and not any(r in c for r in ruido)]


@pytest.fixture
def pagina(navegador, site):
    def abrir(config=None, acelerar=False, google=True, viewport=None, armazenamento=None, csp=False):
        # csp=False: a ferramenta de teste precisa avaliar expressões na página, o que a CSP proíbe.
        # Os testes com csp=True usam só seletores e conferem que nada foi bloqueado.
        ctx = navegador.new_context(accept_downloads=True, viewport=viewport or {'width': 1440, 'height': 1000},
                                    service_workers='block', bypass_csp=not csp)
        page = ctx.new_page()
        gem, drv = Gemini(), DriveFalso()
        pg = Pagina(page, gem, drv)
        page.on('console', lambda m: pg.console.append(f'{m.type}: {m.text}'))
        page.on('pageerror', lambda e: pg.console.append(f'PAGEERR: {e}'))
        def dialogo(d):
            pg.dialogos.append(d.message)
            if d.type == 'prompt':
                r = pg.responder(d.message)
                return d.accept(r) if isinstance(r, str) else d.dismiss()
            return d.accept() if pg.responder(d.message) else d.dismiss()
        page.on('dialog', dialogo)
        page.route('https://generativelanguage.googleapis.com/**', gem)
        page.route('https://www.googleapis.com/**', drv)
        page.route(re.compile(r'https://(fonts\.googleapis|fonts\.gstatic|accounts\.google)\.com/.*'), lambda r, q: r.fulfill(status=200, body=''))
        if google:
            page.add_init_script(STUB_GOOGLE)
        if acelerar:
            page.add_init_script(ACELERA)
        page.goto(site)
        cfg = {'ia': {'chave': CHAVE, 'modelo': 'gemini-flash-latest'},
               'oficiais': {'vm': 'AUGUSTO CESAR SANTIAGO TEIXEIRA', 'vig1': 'ELISEU RIBEIRO DE OLIVEIRA NETO', 'vig2': 'LUCAS RAPHAEL DE ANDRADE SANTANA',
                            'orador': 'RAFAEL SOARES CARVALHO', 'secretario': 'MARCIO ALVES DE ANDRADE'},
               'drive': {'clientId': '123-abc.apps.googleusercontent.com'}}
        cfg.update(config or {})
        page.evaluate('c => localStorage.setItem("atas.config.v1", JSON.stringify(c))', cfg)
        for k, v in (armazenamento or {}).items():
            page.evaluate('([k, v]) => localStorage.setItem(k, JSON.stringify(v))', [k, v])
        page.reload()
        page.wait_for_selector('body[data-pronto]', state='attached', timeout=10000)
        page.wait_for_selector('.pg-cab p', state='attached', timeout=10000)
        return pg
    yield abrir
