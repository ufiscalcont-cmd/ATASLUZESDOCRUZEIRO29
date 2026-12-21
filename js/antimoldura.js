// Impede que outro site mostre o Gerador de Atas dentro de uma moldura (iframe) escondida
// para induzir cliques ("clickjacking"). Fora de moldura, a página aparece normalmente.
(function () {
  if (window.self === window.top) {
    var s = document.getElementById('anti-moldura');
    if (s) s.parentNode.removeChild(s);
  } else {
    try { window.top.location.replace(window.self.location.href); } catch (e) { /* bloqueado: a página continua escondida */ }
  }
})();
