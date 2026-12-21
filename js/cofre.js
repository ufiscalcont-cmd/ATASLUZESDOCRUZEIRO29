// Cofre: senha do sistema e criptografia dos dados guardados no aparelho.
//
// Sem senha, tudo funciona como antes (dados em texto no navegador).
// Com senha:
//   - a chave de criptografia é derivada da senha (PBKDF2-SHA256, 600 mil rodadas, sal aleatório)
//     e só existe na memória enquanto o sistema está destrancado; a senha nunca é guardada;
//   - atas, configurações (inclusive a chave da IA) e rascunho ficam cifrados com AES-GCM 256;
//   - as gravações e o backup exportado também são cifrados.
// Quem abrir o navegador, ou outro site no mesmo endereço, só vê dados embaralhados.
(function (global) {
  const META = 'atas.cofre.v1';
  const PROTEGIDAS = ['atas.config.v1', 'atas.lista.v1', 'atas.rascunho.v1'];
  const ITERACOES = 600000;
  const TESTE = 'gerador-de-atas';
  const enc = new TextEncoder(), dec = new TextDecoder();

  let chave = null;          // CryptoKey (não exportável), só em memória
  const memoria = new Map(); // valores já decifrados
  const pendentes = new Map(); // chave -> último valor a gravar
  let gravando = Promise.resolve();

  // ---------- utilidades ----------
  const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
  const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const meta = () => { try { return JSON.parse(localStorage.getItem(META)); } catch (_) { return null; } };
  const ehCifrado = (o) => o && typeof o === 'object' && o.c === 1 && typeof o.iv === 'string' && typeof o.d === 'string';

  async function derivar(senha, sal, iter = ITERACOES) {
    const base = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function cifrar(k, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes);
    return { c: 1, iv: b64(iv), d: b64(d) };
  }
  async function decifrar(k, o) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(o.iv) }, k, deB64(o.d));
  }
  const cifrarTexto = async (k, txt) => cifrar(k, enc.encode(txt));
  const decifrarTexto = async (k, o) => dec.decode(await decifrar(k, o));

  // ---------- estado ----------
  const ativo = () => !!meta();
  const aberto = () => !ativo() || !!chave;

  async function destrancar(senha) {
    const m = meta();
    if (!m) return true;
    try {
      const k = await derivar(senha, deB64(m.sal), m.iter);
      if (await decifrarTexto(k, m.teste) !== TESTE) return false;
      chave = k;
      await carregar();
      return true;
    } catch (_) { return false; } // senha errada: o AES-GCM recusa
  }

  // decifra os dados protegidos para a memória
  async function carregar() {
    memoria.clear();
    for (const ch of PROTEGIDAS) {
      const bruto = localStorage.getItem(ch);
      if (bruto == null) continue;
      let o; try { o = JSON.parse(bruto); } catch (_) { continue; }
      if (ehCifrado(o)) {
        try { memoria.set(ch, JSON.parse(await decifrarTexto(chave, o))); } catch (e) { console.error('Não foi possível decifrar', ch, e); }
      } else {
        memoria.set(ch, o); agendar(ch); // dado antigo em texto: cifra agora
      }
    }
  }

  function agendar(ch) {
    pendentes.set(ch, memoria.has(ch) ? memoria.get(ch) : undefined);
    gravando = gravando.then(async () => {
      if (!pendentes.has(ch)) return;
      const v = pendentes.get(ch); pendentes.delete(ch);
      if (v === undefined) { localStorage.removeItem(ch); return; }
      if (!chave) return;
      localStorage.setItem(ch, JSON.stringify(await cifrarTexto(chave, JSON.stringify(v))));
    }).catch((e) => console.error('Cofre: falha ao gravar', ch, e));
  }

  // ---------- leitura e gravação (mesma forma do localStorage, mas com objetos) ----------
  function ler(ch, padrao) {
    if (ativo() && PROTEGIDAS.includes(ch)) return memoria.has(ch) ? structuredClone(memoria.get(ch)) : padrao;
    try { const v = JSON.parse(localStorage.getItem(ch)); return v ?? padrao; } catch (_) { return padrao; }
  }
  function gravar(ch, v) {
    if (ativo() && PROTEGIDAS.includes(ch)) {
      if (!chave) throw new Error('O sistema está trancado.');
      memoria.set(ch, structuredClone(v)); agendar(ch); return;
    }
    localStorage.setItem(ch, JSON.stringify(v));
  }
  function remover(ch) {
    if (ativo() && PROTEGIDAS.includes(ch)) { memoria.delete(ch); agendar(ch); return; }
    localStorage.removeItem(ch);
  }
  const terminarGravacoes = () => gravando;

  // ---------- criar, trocar, remover a senha ----------
  async function criar(senha) {
    if (ativo()) throw new Error('Já existe uma senha. Use "Trocar senha".');
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const k = await derivar(senha, sal);
    const valores = PROTEGIDAS.map((ch) => [ch, ler(ch, undefined)]);
    chave = k;
    localStorage.setItem(META, JSON.stringify({ v: 1, sal: b64(sal), iter: ITERACOES, teste: await cifrarTexto(k, TESTE) }));
    memoria.clear();
    for (const [ch, v] of valores) if (v !== undefined) { memoria.set(ch, v); agendar(ch); }
    await gravando;
  }

  async function trocar(atual, nova) {
    const m = meta();
    const kAtual = await derivar(atual, deB64(m.sal), m.iter);
    try { if (await decifrarTexto(kAtual, m.teste) !== TESTE) throw new Error(); } catch (_) { throw new Error('Senha atual incorreta.'); }
    await gravando;
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const k = await derivar(nova, sal);
    chave = k;
    localStorage.setItem(META, JSON.stringify({ v: 1, sal: b64(sal), iter: ITERACOES, teste: await cifrarTexto(k, TESTE) }));
    for (const ch of memoria.keys()) agendar(ch);
    await gravando;
    return true;
  }

  async function removerSenha(atual) {
    const m = meta();
    const k = await derivar(atual, deB64(m.sal), m.iter);
    try { if (await decifrarTexto(k, m.teste) !== TESTE) throw new Error(); } catch (_) { throw new Error('Senha incorreta.'); }
    await gravando;
    const valores = [...memoria.entries()];
    localStorage.removeItem(META);
    for (const [ch, v] of valores) localStorage.setItem(ch, JSON.stringify(v));
    memoria.clear(); chave = null;
  }

  async function trancar() {
    await gravando;
    chave = null; memoria.clear();
  }

  // Apaga tudo o que está protegido neste aparelho (para quem esqueceu a senha)
  function apagarTudo() {
    [...PROTEGIDAS, META, 'atas.atual.v1'].forEach((ch) => localStorage.removeItem(ch));
    memoria.clear(); chave = null;
  }

  // ---------- bytes (gravações) ----------
  async function cifrarBytes(buf) { if (!chave) throw new Error('O sistema está trancado.'); return cifrar(chave, buf); }
  async function decifrarBytes(o) { if (!chave) throw new Error('O sistema está trancado.'); return decifrar(chave, o); }

  // ---------- backup protegido ----------
  // Usa o mesmo sal e a mesma senha do cofre: em outro aparelho, basta digitar a senha
  async function protegerBackup(objeto) {
    const m = meta();
    if (!m || !chave) throw new Error('Crie uma senha do sistema primeiro.');
    return { app: 'gerador-de-atas', protegido: 1, sal: m.sal, iter: m.iter, dados: await cifrarTexto(chave, JSON.stringify(objeto)) };
  }
  const backupProtegido = (j) => !!(j && j.protegido === 1 && j.sal && ehCifrado(j.dados));
  async function abrirBackup(j, senha) {
    const k = await derivar(senha, deB64(j.sal), Number(j.iter) || ITERACOES);
    try { return JSON.parse(await decifrarTexto(k, j.dados)); } catch (_) { throw new Error('Senha incorreta para este backup.'); }
  }

  global.Cofre = {
    ativo, aberto, destrancar, carregar, ler, gravar, remover, terminarGravacoes,
    criar, trocar, removerSenha, trancar, apagarTudo, cifrarBytes, decifrarBytes,
    protegerBackup, backupProtegido, abrirBackup, ehCifrado,
  };
})(window);
