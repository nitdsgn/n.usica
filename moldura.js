/* quando a página abre dentro de nitdsgn.com.br/musica, avisa o site a cada mudança de endereço.
   lá fora o endereço fica: /musica#rota=…, /musica#albuns ou /musica#lancamentos/2026-12-25/eps */
(() => {
  if (window.parent === window) return;
  const novos = /\/lancamentos\.html$/.test(location.pathname);
  const parte = () => novos ? "#lancamentos" + (location.hash.length > 1 ? "/" + location.hash.slice(1) : "") : location.hash;
  const avisar = () => parent.postMessage({ nusica: parte() }, "*");
  const trocar = history.replaceState;
  history.replaceState = function (...a) { trocar.apply(this, a); avisar(); };
  addEventListener("hashchange", avisar); addEventListener("pageshow", avisar);
  window.ENDERECO = () => "https://nitdsgn.com.br/musica" + parte();
})();
