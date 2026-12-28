(() => {
  const $ = id => document.getElementById(id);
  const { regioes: REG, generos: GEN, paises, artistas: ART, pastas, finais, musicas } = CATALOGO;
  const calmo = matchMedia("(prefers-reduced-motion: reduce)");
  let sujo = true, destino = null, voo = null, chamada = null, mira = null, arrasto = null, parado = 0;
  const RAD = Math.PI / 180, num = n => n.toLocaleString("pt-BR");
  const um = l => l[Math.floor(Math.random() * l.length)];

  /* ---------- catálogo ---------- */
  const P = paises.map(([iso, nome, art, reg, lon, lat], i) => ({ i, iso, nome, de: `${art} ${nome}`, reg, lon, lat }));
  const caixa = document.querySelector(".globo"), tela = $("globo"), placa = $("placa");
  const G = criarGlobo({ tela, riscos: $("riscos"), caixa, paises: P, calmo });
  const lerVetos = () => { try { return JSON.parse(localStorage.vetos) } catch { return null } };
  const curadoria = new URLSearchParams(location.search).has("curadoria");
  const V = (curadoria && lerVetos()) || VETOS;
  const vm = new Set(V.musicas), va = new Set(V.artistas), vd = new Set(V.albuns);
  /* cada item tem uma chave curta (k), usada na rota: id em base 36, com "A" na frente quando é álbum */
  const b36 = id => id.toString(36);
  let modo = "musicas", TODAS = musicas.map(([p, id, nome, a, ano, gen, voz, x, uuid, mz, fim]) => ({ k: b36(id), p, id, nome, art: ART[a].split("\t")[0], dono: ART[a].split("\t").at(-1), ano, gen, voz, previa: uuid === undefined ? x : [x, uuid, mz, fim] }));
  const porId = new Map(TODAS.map(m => [m.k, m])), LISTAS = { musicas: TODAS };
  const vetada = m => (m.album ? vd : vm).has(m.id) || va.has(m.dono);
  let M = TODAS.filter(m => !vetada(m));
  /* os álbuns ficam em outro arquivo, que só é baixado quando alguém abre esse modo ou uma rota com álbum */
  let pedidoAlbuns;
  const baixarAlbuns = () => pedidoAlbuns ||= new Promise((ok, erro) => {
    const s = document.createElement("script"); s.src = "musica-albuns.js"; s.onerror = () => { pedidoAlbuns = null; s.remove(); erro(); };
    s.onload = () => {
      const { artistas: aa, albuns } = ALBUNS;
      LISTAS.albuns = albuns.map(([p, id, nome, a, ano, gen, voz, n]) => ({ k: "A" + b36(id), album: n, p, id, nome, art: aa[a].split("\t")[0], dono: aa[a].split("\t").at(-1), ano, gen, voz }));
      for (const m of LISTAS.albuns) porId.set(m.k, m); ok();
    };
    document.head.append(s);
  });
  const urlPrevia = ({ previa: v }) => {
    if (typeof v === "string") return v;
    const u = v[1], g = [u.slice(0, 8), u.slice(8, 12), u.slice(12, 16), u.slice(16, 20), u.slice(20)].join("-");
    return `https://audio-ssl.itunes.apple.com/itunes-assets/${pastas[v[0]]}/v4/${u.slice(0, 2)}/${u.slice(2, 4)}/${u.slice(4, 6)}/${g}/mzaf_${v[2]}.${finais[v[3]]}`;
  };

  /* ---------- filtros: cada opção mostra quantas músicas restam com as outras três ---------- */
  const A0 = 1960, A1 = 2026, ano = a => Math.max(A0, Math.min(A1, a));
  const decada = a => Math.floor(ano(a) / 10) * 10;
  const F = { genero: "", lugar: "", voz: "", epoca: null };
  const FILTRO = {
    genero: m => m.gen === +F.genero,
    lugar: m => F.lugar[0] === "r" ? P[m.p].reg === +F.lugar.slice(1) : m.p === +F.lugar.slice(1),
    voz: m => m.voz === +F.voz,
    epoca: m => ano(m.ano) >= F.epoca[0] && ano(m.ano) <= F.epoca[1],
  };
  const nomes = Object.keys(FILTRO), ligado = n => F[n] !== "" && F[n] !== null;
  const passa = (m, pular) => nomes.every(n => n === pular || !ligado(n) || FILTRO[n](m));
  const alfa = (a, b) => a.nome.localeCompare(b.nome, "pt-BR");
  const OPCOES = {
    voz: [["", "qualquer uma"], ["0", "mulheres"], ["1", "homens"], ["2", "bandas"]],
    genero: [["", "qualquer um"], ...GEN.map((g, i) => [i, g])],
    lugar: [["", "o mundo todo"], ["região", REG.map((r, i) => ["r" + i, r])], ...REG.map((r, i) => [r, P.filter(p => p.reg === i).sort(alfa).map(p => ["p" + p.i, p.nome])])],
  };
  for (const n in OPCOES) {
    const op = ([v, t]) => { const o = new Option(t, v), q = document.createElement("span"); o.nome = t; o.append(q); return o; };
    for (const o of OPCOES[n]) {
      if (Array.isArray(o[1])) { const g = document.createElement("optgroup"); g.label = o[0]; g.append(...o[1].map(op)); $(n).append(g); }
      else $(n).append(op(o));
    }
    $(n).addEventListener("change", () => { F[n] = $(n).value; atualizar(); if (n === "lugar") olharLugar(); });
  }
  $("limpar").onclick = () => {
    for (const n of nomes) { F[n] = n === "epoca" ? null : ""; if ($(n)) $(n).value = ""; }
    atualizar(); $("genero").focus();
  };
  const nomeEpoca = e => !e ? "qualquer uma" : e[0] === e[1] ? (e[0] === A0 ? "até 1960" : "" + e[0]) : e[0] === A0 ? "até " + e[1] : e[0] % 10 === 0 && (e[1] === e[0] + 9 || e[1] === A1 && e[0] === 2020) ? "anos " + (e[0] < 2000 ? e[0] - 1900 : e[0]) : `de ${e[0]} a ${e[1]}`;

  /* régua: um risco por ano, com altura pela quantidade de músicas */
  const regua = $("regua"), riscosAno = [];
  for (let a = A0; a <= A1; a++) { const i = document.createElement("i"); regua.append(i); riscosAno.push(i); }
  for (let d = A0; d <= 2020; d += 10) {
    const b = document.createElement("button"), f = Math.min(A1, d + 9);
    b.type = "button"; b.textContent = String(d % 100).padStart(2, "0"); b.style.flexGrow = f - d + 1; b.d = d;
    b.setAttribute("aria-label", nomeEpoca([d, f]));
    b.onclick = () => { F.epoca = F.epoca && F.epoca[0] === d && F.epoca[1] === f ? null : [d, f]; atualizar(); };
    $("decadas").append(b);
  }
  let porAno = [], dedo = null, puxa = null;
  const anoEm = e => { const r = regua.getBoundingClientRect(); return Math.max(A0, Math.min(A1, A0 + Math.floor((e.clientX - r.left) / r.width * (A1 - A0 + 1)))); };
  function pintarRegua() {
    const mx = Math.max(1, [...porAno].sort((a, b) => b - a)[2]); /* o terceiro maior: um ano fora da curva não achata os outros */
    riscosAno.forEach((i, k) => {
      const a = A0 + k, lupa = dedo === null ? 0 : Math.exp(-((a - dedo) ** 2) / 9);
      i.style.height = 2 + 14 * Math.min(1, (porAno[k] || 0) / mx) ** .8 + 8 * lupa + "px";
      i.className = (F.epoca && a >= F.epoca[0] && a <= F.epoca[1] ? "sim" : "") + (a === dedo ? " dedo" : "");
    });
    $("epoca-valor").textContent = nomeEpoca(dedo !== null && puxa === null && !F.epoca ? [dedo, dedo] : F.epoca);
  }
  regua.addEventListener("pointerdown", e => { if (e.button) return; puxa = anoEm(e); dedo = puxa; F.epoca = [puxa, puxa]; try { regua.setPointerCapture(e.pointerId); } catch {} atualizar(); });
  regua.addEventListener("pointermove", e => { const a = anoEm(e); if (a === dedo) return; dedo = a; if (puxa !== null) { F.epoca = [Math.min(puxa, a), Math.max(puxa, a)]; atualizar(); } else pintarRegua(); });
  regua.addEventListener("pointerup", () => { puxa = null; }); regua.addEventListener("pointercancel", () => { puxa = null; });
  regua.addEventListener("pointerleave", () => { if (puxa === null) { dedo = null; pintarRegua(); } });
  regua.addEventListener("keydown", e => {
    const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key]; if (!d) return;
    e.preventDefault(); const a = Math.max(A0, Math.min(A1, F.epoca ? F.epoca[1] + d : A1)); F.epoca = [a, a]; atualizar();
  });

  let combina = new Set();
  function atualizar() {
    const conta = n => { const c = new Map(); for (const m of M) if (passa(m, n)) for (const k of n === "genero" ? ["", m.gen] : n === "voz" ? ["", m.voz] : n === "lugar" ? ["", "r" + P[m.p].reg, "p" + m.p] : [ano(m.ano)]) c.set("" + k, (c.get("" + k) || 0) + 1); return c; };
    for (const n in OPCOES) {
      const c = conta(n);
      for (const o of $(n).options) { const q = c.get(o.value) || 0; o.lastChild.textContent = " " + num(q); o.disabled = !q && !o.selected; }
      $(n).parentElement.querySelector(".valor").textContent = $(n).selectedOptions[0].nome;
    }
    const ce = conta("epoca"); porAno = riscosAno.map((_, k) => ce.get("" + (A0 + k)) || 0); pintarRegua();
    regua.setAttribute("aria-valuenow", F.epoca ? F.epoca[1] : A1); regua.setAttribute("aria-valuetext", nomeEpoca(F.epoca));
    for (const b of $("decadas").children) b.setAttribute("aria-pressed", !!F.epoca && F.epoca[0] <= b.d && F.epoca[1] >= Math.min(A1, b.d + 9));
    for (const n of nomes) document.querySelector(`[data-campo=${n}]`).classList.toggle("ligado", ligado(n));
    $("limpar").hidden = !nomes.some(ligado);
    const l = M.filter(m => passa(m)); combina = new Set(l.map(m => m.p)); const np = combina.size;
    $("conta").textContent = l.length ? `${num(l.length)} ${modo === "albuns" ? l.length === 1 ? "álbum" : "álbuns" : l.length === 1 ? "música" : "músicas"}, ${np} ${np === 1 ? "país" : "países"}` : "nada com essa combinação. tire um filtro.";
    document.querySelector(".sortear").disabled = $("outra").disabled = !l.length;
    sujo = true;
  }

  /* ---------- sorteio: primeiro o país, com chance igual; depois o artista; depois a música ---------- */
  let rota = [], atual = -1;
  function sortearDe(lista) {
    const ouvidas = new Set(rota), novas = lista.filter(m => !ouvidas.has(m.k));
    if (novas.length) lista = novas;
    if (!lista.length) return;
    const ultimo = rota.length ? porId.get(rota.at(-1)).p : -1;
    let ps = [...new Set(lista.map(m => m.p))];
    if (ps.length > 1) ps = ps.filter(p => p !== ultimo);
    const p = um(ps), doPais = lista.filter(m => m.p === p), a = um([...new Set(doPais.map(m => m.dono))]);
    ir(um(doPais.filter(m => m.dono === a)), true);
  }
  const sortear = () => sortearDe(M.filter(m => passa(m)));
  $("frase").addEventListener("submit", e => { e.preventDefault(); sortear(); });
  $("outra").onclick = sortear;

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let temMusica;
  const vizinhos = () => { temMusica = new Set(M.map(m => m.p)); P.forEach(p => p.viz = P.filter(q => q !== p && temMusica.has(q.i)).sort((a, b) => dot(b.v, p.v) - dot(a.v, p.v)).slice(0, 4).map(q => q.i)); };
  vizinhos();
  const botoesModo = document.querySelectorAll("[data-modo]");
  function usar(novo) {
    modo = novo; TODAS = LISTAS[novo]; M = TODAS.filter(m => !vetada(m)); vizinhos(); atualizar();
    botoesModo.forEach(b => b.setAttribute("aria-pressed", b.dataset.modo === novo));
  }
  let querModo = modo;
  botoesModo.forEach(b => b.onclick = async () => {
    const novo = querModo = b.dataset.modo; if (novo === modo) return;
    if (novo === "albuns" && !LISTAS.albuns) { $("conta").textContent = "abrindo os álbuns"; try { await baixarAlbuns(); } catch { $("conta").textContent = "os álbuns não carregaram. tente de novo."; return; } }
    if (querModo === novo) usar(novo);
  });

  /* ---------- tocar ---------- */
  const audio = $("audio");
  /* álbum: toca 30 segundos de cada faixa, em ordem. o silêncio segura a permissão de som até a lista chegar */
  const SILENCIO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  let vez = 0, pousou = true, tentouDeNovo = false, faixas = null, faixa = 0;
  let ic = "tocar";
  function estado() {
    const t = !audio.paused && pousou;
    const n = t ? "pausar" : "tocar"; if (n !== ic) trocarIcone($("tocar"), ic = n); sujo = true;
    $("tocar").setAttribute("aria-label", t ? "pausar" : "tocar");
  }
  const avisar = t => $("aviso").textContent = t;
  function comecar() {
    audio.muted = false;
    if (audio.readyState) audio.currentTime = 0;
    audio.play().then(() => avisar(""), e => { if (e.name === "NotAllowedError") avisar("clique em tocar para ouvir."); }).finally(estado);
  }
  function ir(m, nova, comSom = true) {
    const eu = ++vez, p = P[m.p];
    if (nova) { rota.push(m.k); atual = rota.length - 1; } else atual = rota.indexOf(m.k);
    pousou = false; tentouDeNovo = false; avisar("");
    faixas = null; audio.pause(); audio.src = m.album ? SILENCIO : urlPrevia(m);
    if (m.album && LISTAS[modo] !== LISTAS.albuns || !m.album && modo !== "musicas") usar(querModo = m.album ? "albuns" : "musicas");
    /* toca mudo dentro do clique, porque o navegador só libera som a partir de um gesto */
    if (comSom) { audio.muted = true; audio.play().catch(() => {}); }
    if (scrollY > 40 && matchMedia("(max-width: 860px)").matches) scrollTo({ top: 0, behavior: calmo.matches ? "instant" : "smooth" });
    desenharRota(); gravar();
    if (nova) mostrarVista(1); /* sorteando: o globo vira letras */
    voarPara(p, nova ? 1 : 0, () => {
      if (eu !== vez) return;
      pousou = true; mostrar(m);
      if (nova) { mostrarVista(escolhida === null ? 2 : base); voltaEm = performance.now() + 2600; }
      if (m.album) abrirDisco(m, eu, comSom);
      else if (comSom) comecar(); else avisar("clique em tocar para ouvir a primeira parada.");
      $("anuncio").textContent = `${m.nome}, de ${m.art}, ${p.nome}`;
    });
  }
  async function abrirDisco(m, eu, comSom) {
    let l = [];
    try { l = (await ficha(m)).faixas; } catch {}
    if (eu !== vez) return;
    if (!l.length) return avisar("sem prévia deste disco. ouça no spotify ou na apple music.");
    faixas = l; tocarFaixa(0, comSom); if (!comSom) avisar("clique em tocar para ouvir a primeira parada.");
  }
  function tocarFaixa(n, som = true) {
    faixa = n; tentouDeNovo = false; audio.src = faixas[n].previewUrl;
    $("faixa").hidden = false; $("faixa").firstChild.textContent = `${n + 1} de ${faixas.length}: ${faixas[n].trackName}`; $("faixa").firstChild.title = faixas[n].trackName;
    $("proxima").disabled = n === faixas.length - 1;
    if (som) comecar();
  }
  $("proxima").onclick = () => { if (faixas && faixa < faixas.length - 1) tocarFaixa(faixa + 1); };
  function mostrar(m) {
    const p = P[m.p];
    $("tocando").hidden = false; $("como").hidden = true;
    $("titulo").textContent = m.nome; $("artista").textContent = m.art;
    $("origem").textContent = `${p.nome}, ${m.ano}${m.album ? `, ${m.album} faixas` : ""}`; $("faixa").hidden = true;
    $("spotify").href = "https://open.spotify.com/search/" + encodeURIComponent(`${m.nome} ${m.art}`) + (m.album ? "/albums" : "");
    $("apple").href = `https://music.apple.com/br/${m.album ? "album" : "song"}/${m.id}`;
    $("barra").style.transform = "scaleX(0)"; $("tempo").textContent = "0:00";
    const o = opcoes(m);
    $("outro-pais").lastChild.textContent = `${GEN[m.gen]} de outro país`;
    $("outra-decada").lastChild.textContent = `outra década ${p.de}`;
    $("vizinho").lastChild.textContent = `um país perto ${p.de}`;
    $("outro-pais").disabled = !o.pais.length; $("outra-decada").disabled = !o.decada.length; $("vizinho").disabled = !o.vizinho.length;
    capa(m); estado();
  }
  const opcoes = m => ({
    pais: M.filter(x => x.gen === m.gen && x.p !== m.p),
    decada: M.filter(x => x.p === m.p && decada(x.ano) !== decada(m.ano)),
    vizinho: M.filter(x => P[m.p].viz.includes(x.p)),
  });
  const daVez = () => porId.get(rota[atual]);
  $("outro-pais").onclick = () => sortearDe(opcoes(daVez()).pais);
  $("outra-decada").onclick = () => sortearDe(opcoes(daVez()).decada);
  $("vizinho").onclick = () => sortearDe(opcoes(daVez()).vizinho);
  $("tocar").onclick = () => {
    if (audio.error) { tentouDeNovo = false; return buscarDeNovo(); }
    if (audio.paused) audio.play().then(() => avisar(""), () => {}); else audio.pause();
  };
  audio.addEventListener("play", estado); audio.addEventListener("pause", estado);
  audio.addEventListener("timeupdate", () => {
    if (!pousou || daVez()?.album && !faixas) return;
    const d = audio.duration || 30, t = audio.currentTime;
    $("barra").style.transform = `scaleX(${Math.min(1, t / d)})`;
    $("tempo").textContent = "0:" + String(Math.floor(t)).padStart(2, "0");
  });
  /* rota pronta segue sozinha até o fim */
  audio.addEventListener("ended", () => {
    if (!pousou || daVez()?.album && !faixas) return;
    if (faixas && faixa < faixas.length - 1) return tocarFaixa(faixa + 1);
    if (atual < rota.length - 1) ir(porId.get(rota[atual + 1]), false); });
  /* prévia fora do ar: pede o endereço novo uma vez */
  const guardadas = new Map();
  function ficha(m) {
    if (!guardadas.has(m.k)) guardadas.set(m.k, fetch(`https://itunes.apple.com/lookup?id=${m.id}${m.album ? "&entity=song&limit=60" : ""}`).then(r => r.json()).then(({ results: [f, ...l] }) => ({ ...f, faixas: l.filter(t => t.previewUrl).sort((a, b) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber) })));
    const f = guardadas.get(m.k); f.catch(() => guardadas.delete(m.k)); return f;
  }
  async function buscarDeNovo() {
    const m = daVez(), eu = vez;
    if (!m || tentouDeNovo) return;
    tentouDeNovo = true;
    if (m.album) { if (faixas && faixa < faixas.length - 1) tocarFaixa(faixa + 1); else if (faixas) { avisar("a prévia não carregou."); estado(); } return; }
    try {
      guardadas.delete(m.k); const f = await ficha(m);
      if (eu !== vez) return;
      if (!f?.previewUrl) throw 0;
      audio.src = f.previewUrl; if (pousou) comecar();
    } catch { if (eu === vez) { avisar("a prévia não carregou. tente de novo ou sorteie outra."); estado(); } }
  }
  audio.addEventListener("error", () => { if (audio.getAttribute("src")) buscarDeNovo(); });

  /* capa do disco no mesmo dither do globo */
  function capa(m) { const eu = vez; pontilhar($("capa"), $("capa-cor"), ficha(m).then(f => f.artworkUrl100.replace("100x100", "600x600")), () => eu === vez); }

  /* ---------- rota ---------- */
  function gravar() { history.replaceState(null, "", rota.length ? "#rota=" + rota.join(".") : location.pathname + location.search); }
  function desenharRota() {
    $("vazia").hidden = !!rota.length; $("copiar").disabled = $("zerar").disabled = !rota.length;
    $("paradas").replaceChildren(...rota.map((id, k) => {
      const m = porId.get(id), li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.textContent = P[m.p].iso; b.title = `${P[m.p].nome}: ${m.nome}, ${m.art}`;
      b.setAttribute("aria-label", `parada ${k + 1}, ${P[m.p].nome}: ${m.nome}, ${m.art}`);
      if (k === atual) b.setAttribute("aria-current", "true");
      b.onclick = () => ir(m, false);
      li.append(b); return li;
    }));
    const l = $("paradas"), a = l.children[atual];
    if (a) l.scrollTo({ left: a.offsetLeft - l.clientWidth / 2 + a.offsetWidth / 2, behavior: calmo.matches ? "instant" : "smooth" });
  }
  async function copiar(texto, botao) {
    const alvo = botao.querySelector("span") || botao, antes = botao.dataset.nome ||= alvo.textContent;
    /* dentro de nitdsgn.com.br/musica alguns navegadores negam a área de transferência; a cópia por seleção ainda passa */
    const porSelecao = () => { const c = document.createElement("textarea"); c.value = texto; c.readOnly = true; c.style.cssText = "position:fixed;top:0;opacity:0;font-size:16px"; document.body.append(c); c.select(); c.setSelectionRange(0, texto.length); let ok = false; try { ok = document.execCommand("copy"); } catch {} c.remove(); botao.focus({ preventScroll: true }); return ok; };
    let ok = true; try { await navigator.clipboard.writeText(texto); } catch { ok = porSelecao(); }
    if (ok) alvo.textContent = "copiado"; else prompt("copie daqui:", texto);
    clearTimeout(botao.t); botao.t = setTimeout(() => alvo.textContent = antes, 2000);
  }
  $("copiar").onclick = e => copiar(window.ENDERECO?.() || location.href.replace(/[?]curadoria=?/, ""), e.currentTarget);
  $("zerar").onclick = () => {
    vez++; rota = []; faixas = null; atual = -1; pousou = true; audio.pause(); audio.removeAttribute("src");
    $("tocando").hidden = true; $("como").hidden = false; destino = null; voo = null; chamada = null; sujo = true; $("placa").hidden = true;
    desenharRota(); gravar(); scrollTo({ top: 0, behavior: "instant" }); (document.querySelector(".sortear").offsetParent ? document.querySelector(".sortear") : $("outra")).focus();
  };
  const lerRota = () => [...new Set((location.hash.match(/^#rota=([\da-zA.]+)/)?.[1] || "").split("."))].filter(i => porId.has(i));
  async function abrirRota() {
    if (/^#rota=.*A/.test(location.hash) && !LISTAS.albuns) try { await baixarAlbuns(); } catch {}
    const r = lerRota(); if (!r.length) return; rota = r; ir(porId.get(r[0]), false, false); }
  addEventListener("hashchange", abrirRota);

  /* ---------- curadoria (musica.html?curadoria) ---------- */
  if (curadoria) {
    $("curadoria").hidden = false;
    $("curadoria").onclick = e => {
      const t = e.target.dataset.veto, m = daVez(); if (!t) return;
      if (t === "copiar") return copiar(`window.VETOS = ${JSON.stringify({ musicas: [...vm], artistas: [...va], albuns: [...vd] })};`, e.target);
      t === "musica" ? (m.album ? vd : vm).add(m.id) : va.add(m.dono);
      localStorage.vetos = JSON.stringify({ musicas: [...vm], artistas: [...va], albuns: [...vd] });
      M = TODAS.filter(x => !vetada(x)); atualizar(); avisar(t === "musica" ? m.album ? "álbum vetado." : "música vetada." : `${m.dono} fora do sorteio.`);
    };
  }

  /* ---------- globo ---------- */
  /* aparência: volta sempre para a base. sem escolha da pessoa, ele dá um glitch de tempos em tempos */
  let base = 0, escolhida = null, voltaEm = 0, proximo = performance.now() + 9000, vezVista = 0;
  function mostrarVista(v) { G.mudar(v); sujo = true; }
  document.querySelectorAll("[data-vista]").forEach(b => b.onclick = () => {
    base = escolhida = +b.dataset.vista; voltaEm = 0; mostrarVista(base);
    document.querySelectorAll("[data-vista]").forEach(o => o.setAttribute("aria-pressed", o === b));
  });
  const nivel = p => p === destino && !voo ? 3 : p === mira ? 4 : naRota.has(p) ? 2 : combina.has(p.i) ? 1 : 0;
  let naRota = new Set();
  const grau = (v, a, b) => `${Math.abs(v).toFixed(1).replace(".", ",")}° ${v < 0 ? b : a}`;
  function pintar(agora) {
    const r = rota.map(i => P[porId.get(i).p]); naRota = new Set(r);
    G.rota = r; G.traco = voo?.traca ? voo.f : 1; G.atual = voo ? null : destino; G.mira = mira;
    G.onda = destino && !voo && !audio.paused && pousou && !calmo.matches ? destino : null;
    G.estados(nivel); G.pintar(agora);
    const quem = mira || (voo || G.vista === 2 ? null : destino); /* no vetor, só o nome sob o cursor */
    if (!quem) { placa.hidden = true; return; }
    const { x, y, z, m } = G.quadroMira(quem); placa.hidden = z < .05 || !G.dentro(x, y, 4); if (placa.hidden) return;
    if (placa.dataset.p !== quem.iso) { placa.dataset.p = quem.iso; placa.firstChild.textContent = quem.nome; placa.lastChild.textContent = `${grau(quem.lat, "n", "s")}  ${grau(quem.lon, "l", "o")}`; }
    placa.classList.toggle("rubi", quem === destino);
    const px = Math.min(G.cx + G.R0 - placa.offsetWidth, Math.max(G.cx - G.R0, x - m)), cima = y - m - placa.offsetHeight - 4;
    placa.style.transform = `translate(${Math.round(px)}px, ${Math.round(cima > 8 ? cima : y + m + 4)}px)`;
  }
  const freia = t => 1 - Math.pow(1 - t, 4);
  function voarPara(p, voltas, fim) {
    destino = p; mira = null; girar(p.lon, p.lat, voltas, fim);
  }
  function girar(lon, lat, voltas, fim) {
    chamada = fim; sujo = true;
    const la = Math.max(-50, Math.min(55, lat));
    if (calmo.matches) { G.lon = lon; G.lat = la; voo = null; return fim(); }
    let d = ((lon - G.lon) % 360 + 540) % 360 - 180;
    if (voltas) d += d < 0 ? -360 : 360;
    voo = { ini: performance.now(), dur: voltas ? 2400 : 1100, lon: G.lon, lat: G.lat, dlon: d, dlat: la - G.lat, f: 0, traca: !!voltas };
    /* se a aba ficar escondida a animação para; o relógio garante a chegada */
    const este = voo; setTimeout(() => { if (voo === este) { G.lon = este.lon + este.dlon; G.lat = este.lat + este.dlat; pousar(); } }, voo.dur + 400);
  }
  /* escolher um lugar já mostra onde ele fica */
  function olharLugar() {
    if (!F.lugar || (voo && !pousou)) return;
    const l = F.lugar[0] === "r" ? P.filter(p => p.reg === +F.lugar.slice(1)) : [P[+F.lugar.slice(1)]];
    const s = l.reduce((a, p) => a.map((v, i) => v + p.v[i]), [0, 0, 0]);
    girar(Math.atan2(s[1], s[0]) * 180 / Math.PI, Math.atan2(s[2], Math.hypot(s[0], s[1])) * 180 / Math.PI, 0, () => {}); parado = performance.now() + 6000;
  }
  function pousar() { voo = null; sujo = true; const f = chamada; chamada = null; f?.(); }
  /* zoom: rolagem, pinça e botões. o sorteio nunca mexe nele */
  let zoomAlvo = 1;
  function aproximar(z, x, y) {
    G.aproximar(z, voo ? undefined : x, y); parado = performance.now(); sujo = true;
    const perto = G.zoom > 1.01; caixa.classList.toggle("perto", perto);
    $("menos").disabled = zoomAlvo <= 1.01; $("mais").disabled = zoomAlvo >= 5.99;
  }
  $("mais").onclick = () => { zoomAlvo = Math.min(6, zoomAlvo * 1.6); aproximar(calmo.matches ? zoomAlvo : G.zoom); };
  $("menos").onclick = () => { zoomAlvo = Math.max(1, zoomAlvo / 1.6); aproximar(calmo.matches ? zoomAlvo : G.zoom); };
  tela.addEventListener("wheel", e => {
    /* se a página rola, a rolagem é dela; pinça no trackpad sempre aproxima */
    if (!e.ctrlKey && document.documentElement.scrollHeight > innerHeight + 4) return;
    const r = tela.getBoundingClientRect(); if (!G.dentro(e.clientX - r.left, e.clientY - r.top)) return;
    e.preventDefault();
    const d = e.deltaY * (e.deltaMode ? 16 : 1);
    zoomAlvo = Math.max(1, Math.min(6, G.zoom * Math.exp(-Math.max(-60, Math.min(60, d)) * (e.ctrlKey ? .012 : .004))));
    aproximar(zoomAlvo, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  const dedos = new Map(); let pinca = null;
  const medirPinca = () => { const [a, b] = [...dedos.values()], r = tela.getBoundingClientRect(); return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }; };

  let ultimo = 0, lentos = 0, dpr = devicePixelRatio;
  G.refeito = () => { sujo = true; };
  if (!G.temGL) caixa.classList.add("sem-gl");
  function laco(agora) {
    requestAnimationFrame(laco);
    if (agora - ultimo < 30) return;
    const real = agora - ultimo, dt = Math.min(100, real); ultimo = agora;
    if (devicePixelRatio !== dpr) { dpr = devicePixelRatio; G.medir(); sujo = true; } /* janela foi para outro monitor */
    /* aparelho lento: desenha o globo com menos resolução */
    if (!G.teto && real < 400 && document.hasFocus()) { lentos = real > 55 ? lentos + 1 : Math.max(0, lentos - 1); if (lentos > 14) { G.teto = 1; G.medir(); sujo = true; } }
    if (voo) {
      const t = Math.min(1, Math.max(0, (agora - voo.ini) / voo.dur)); voo.f = freia(t);
      G.lon = voo.lon + voo.dlon * voo.f; G.lat = voo.lat + voo.dlat * voo.f; sujo = true;
      if (t === 1) pousar();
    } else if (!destino && !arrasto && !calmo.matches && G.zoom < 1.05 && agora - parado > 2500) { G.lon += dt * .006; sujo = true; }
    if (Math.abs(zoomAlvo - G.zoom) > .004) aproximar(Math.abs(zoomAlvo - G.zoom) < .02 ? zoomAlvo : G.zoom + (zoomAlvo - G.zoom) * .28);
    if (G.andar(agora)) sujo = true;
    if (voltaEm && agora > voltaEm && !voo) { voltaEm = 0; mostrarVista(base); proximo = agora + 11000; }
    if (escolhida === null && !voo && !voltaEm && !arrasto && !calmo.matches && G.zoom < 1.05 && agora > proximo) { mostrarVista(vezVista++ % 2 ? 1 : 2); voltaEm = agora + 3200; }
    if (!calmo.matches && destino && !audio.paused && (G.vista !== 2 || G.passo < 1)) sujo = true;
    if (sujo) { sujo = false; pintar(agora); }
  }
  function paisEm(e) {
    const r = tela.getBoundingClientRect(), p = G.paisEm(e.clientX - r.left, e.clientY - r.top);
    return p && temMusica.has(p.i) ? p : null;
  }
  tela.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") { dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (dedos.size === 2) { arrasto = null; pinca = { ...medirPinca(), z: G.zoom }; return; } if (dedos.size > 2) return; }
    { const r = tela.getBoundingClientRect(); if (!G.dentro(e.clientX - r.left, e.clientY - r.top)) return; }
    if (voo || e.button) return; arrasto = { x: e.clientX, y: e.clientY, lon: G.lon, lat: G.lat, andou: false };
  });
  /* os botões de zoom só aparecem com o cursor sobre o globo ou perto dele */
  const botoesZoom = document.querySelector(".zoom");
  addEventListener("pointermove", e => {
    if (e.pointerType === "mouse") { const r = tela.getBoundingClientRect(); botoesZoom.classList.toggle("sobre", G.dentro(e.clientX - r.left, e.clientY - r.top, 48)); }
    if (dedos.has(e.pointerId)) dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinca) { if (dedos.size === 2) { const p = medirPinca(); zoomAlvo = Math.max(1, Math.min(6, pinca.z * p.d / pinca.d)); aproximar(zoomAlvo, p.x, p.y); } return; }
    if (arrasto) {
      const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
      if (!arrasto.andou && Math.hypot(dx, dy) < 6) return;
      if (!arrasto.andou) { arrasto.andou = true; tela.setPointerCapture?.(e.pointerId); tela.classList.add("pega"); }
      const g = 57.3 / G.R;
      G.lon = arrasto.lon - dx * g; G.lat = Math.max(-80, Math.min(80, arrasto.lat + (e.pointerType === "touch" && G.zoom < 1.05 ? 0 : dy * g))); mira = null; sujo = true;
    } else if (e.target === tela && e.pointerType === "mouse" && !voo) {
      { const r = tela.getBoundingClientRect(); tela.classList.toggle("pode", G.dentro(e.clientX - r.left, e.clientY - r.top)); }
      const p = paisEm(e); if (p !== mira) { mira = p; tela.classList.toggle("alvo", !!p); sujo = true; }
      if (p) parado = performance.now();
    } else if (mira) { mira = null; sujo = true; }
  });
  const soltar = e => {
    dedos.delete(e.pointerId); if (pinca) { if (!dedos.size) pinca = null; return; }
    if (!arrasto) return;
    const clicou = !arrasto.andou && e.type === "pointerup" && e.target === tela; arrasto = null; tela.classList.remove("pega"); parado = performance.now();
    if (!clicou) return;
    const p = paisEm(e); if (!p) return;
    /* no país clicado valem os outros filtros; se não sobrar nada, vale o país inteiro */
    const f = M.filter(m => m.p === p.i && passa(m, "lugar"));
    sortearDe(f.length ? f : M.filter(m => m.p === p.i));
  };
  addEventListener("pointerup", soltar); addEventListener("pointercancel", soltar);
  new ResizeObserver(() => { G.medir(); pintar(performance.now()); }).observe(caixa);

  /* no toque não há cursor: tocar na capa mostra a original */
  document.querySelector(".disco").onclick = e => { if (!matchMedia("(hover: hover)").matches) e.currentTarget.classList.toggle("cor"); };

  G.medir(); atualizar(); requestAnimationFrame(laco); abrirRota();
  if (location.hash === "#albuns") document.querySelector("[data-modo=albuns]").click();
})();
