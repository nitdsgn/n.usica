/* capa em dither (globo) e cartão de disco com a capa normal (página de lançamentos) */
(() => {
  const B8 = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21].map(v => (v + .5) / 64);
  const pintar = (x, n, f) => {
    const q = x.createImageData(n, n), o = new Uint32Array(q.data.buffer);
    for (let k = 0; k < n * n; k++) o[k] = f(k) > B8[(Math.floor(k / n) & 7) * 8 + (k % n & 7)] ? 0xff46debc : 0xff131313;
    x.putImageData(q, 0, 0);
  };
  /* desenha um degradê enquanto carrega e depois a capa pontilhada. "url" pode ser uma promessa */
  window.pontilhar = async (tela, img, url, vale = () => true) => {
    img.removeAttribute("src");
    const x = tela.getContext("2d", { willReadFrequently: true }), n = tela.width = tela.height = Math.round(tela.clientWidth) || 216;
    pintar(x, n, k => .12 + .3 * k / (n * n));
    try {
      const u = await url, i = new Image(); i.crossOrigin = "anonymous"; i.src = u; await i.decode();
      if (!vale()) return;
      x.drawImage(i, 0, 0, n, n);
      const d = x.getImageData(0, 0, n, n).data, l = Array.from({ length: n * n }, (_, k) => (.3 * d[k * 4] + .59 * d[k * 4 + 1] + .11 * d[k * 4 + 2]) / 255);
      const s = [...l].sort((a, b) => a - b), a = s[Math.floor(s.length * .03)], b = s[Math.floor(s.length * .97)];
      pintar(x, n, k => (l[k] - a) / (b - a || 1)); img.src = u;
    } catch {}
  };

  /* ---------- lançamentos ---------- */
  const nomes = new Intl.DisplayNames("pt-BR", { type: "region" });
  const nomePais = iso => { if (iso === "US") return "EUA"; try { return iso ? nomes.of(iso).toLowerCase() : "país não identificado"; } catch { return iso; } };
  /* idioma e presença na mídia: window.EXTRA = { id: [idiomas, matérias, veículos] } */
  const extra = d => (window.EXTRA || {})[d.id] || [[]], linguas = new Intl.DisplayNames("pt-BR", { type: "language" });
  const idiomas = d => extra(d)[0];
  const nomeIdioma = i => { if (i === "zxx") return "instrumental"; try { return linguas.of(i).toLowerCase(); } catch { return i; } };
  /* o nível conta veículos diferentes: dez textos do mesmo site valem um */
  const NIVEIS = [[5, "muito falado"], [3, "bem falado"], [2, "falado"], [1, "pouco falado"], [0, "sem matérias ainda"]];
  function midia(d) {
    const [, materias, veiculos] = extra(d), p = el("p", "midia"), i = NIVEIS.findIndex(([m]) => veiculos >= m);
    if (i < 0) { p.append(el("span", "", "mídia não medida")); return p; }
    const b = el("span", "nivel"); b.setAttribute("aria-hidden", "true"); for (let k = 0; k < 4; k++) b.append(el("i", k < 4 - i ? "sim" : ""));
    p.append(b, el("span", "", NIVEIS[i][1])); if (materias) { const q = veiculos + (veiculos === 1 ? " veículo" : " veículos"); p.append(el("span", "quantas", q)); p.title = `${materias} ${materias === 1 ? "matéria" : "matérias"} em ${q}`; }
    return p;
  }
  const TIPOS = ["álbuns", "eps", "singles", "relançamentos"];
  const curadoria = new URLSearchParams(location.search).has("curadoria");
  const vazio = () => ({ tirar: [], por: [] });
  const ajustes = () => { try { return curadoria && JSON.parse(localStorage.ajustes) || window.AJUSTES || vazio(); } catch { return window.AJUSTES || vazio(); } };
  const sextaDe = d => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 2) % 7); return t.toISOString().slice(0, 10); };
  const objeto = ([id, nome, art, iso, tipo, data, capa, peso, cit]) => ({ id, nome, art, iso, tipo, data, capa, peso, cit: cit || [] });
  /* semanas prontas, já com o que nilton tirou ou acrescentou. o que ele acrescenta vem primeiro */
  function semanas() {
    const a = ajustes(), fora = new Set(a.tirar), m = new Map(LANCAMENTOS.semanas.map(s => [s.sexta, s.discos.map(objeto)]));
    for (const d of a.por.map(objeto)) {
      const s = sextaDe(d.data), l = m.get(s) || []; m.set(s, [{ ...l.find(x => x.id === d.id), ...d, cit: l.find(x => x.id === d.id)?.cit || d.cit, peso: 99 }, ...l.filter(x => x.id !== d.id)]);
    }
    return [...m].sort((x, y) => x[0] < y[0] ? 1 : -1).map(([sexta, l]) => ({ sexta, discos: l.filter(d => !fora.has(d.id)).sort((x, y) => y.peso - x.peso) })).filter(s => s.discos.length);
  }
  const dia = s => new Date(s + "T12:00:00Z").toLocaleDateString("pt-BR", { day: "numeric", month: "long", ...(s.slice(0, 4) !== LANCAMENTOS.atualizado.slice(0, 4) && { year: "numeric" }), timeZone: "UTC" });
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const elo = (href, t) => { const a = el("a", "", t); a.href = href; a.target = "_blank"; a.rel = "noopener"; return a; };
  function cartao(d, comPais = true) {
    const li = el("li", "disco-novo"), q = el("div", "quadro"), img = el("img"), links = el("p", "links");
    img.alt = ""; img.loading = "lazy"; img.decoding = "async"; img.width = img.height = 500; img.src = d.capa + "/500x500bb.jpg"; img.onload = () => q.classList.add("pronta"); img.onerror = () => img.remove();
    links.append(elo(`https://open.spotify.com/search/${encodeURIComponent(d.nome + " " + d.art)}/albums`, "spotify"), elo("https://music.apple.com/br/album/" + d.id, "apple music"));
    [...links.children].forEach(a => a.setAttribute("aria-label", `${d.nome}, de ${d.art}, ${a.textContent}`));
    const faixa = el("div", "faixa"); faixa.append(midia(d), links); q.append(img, faixa);
    q.onclick = e => { if (e.target.tagName !== "A" && !matchMedia("(hover: hover)").matches) { const s = q.classList.contains("cor"); document.querySelectorAll(".quadro.cor").forEach(o => o.classList.remove("cor")); q.classList.toggle("cor", !s); } };
    const h = el("h3", "", d.nome), a = el("p", "", d.art), p = el("p", "resto"); if (comPais) p.append(el("span", "", nomePais(d.iso))); h.title = d.nome; a.title = d.art;
    if (idiomas(d).length) p.append(el("span", "idioma", idiomas(d).map(nomeIdioma).join(" e ")));
    d.cit.forEach(([site, url]) => p.append(elo(url, site)));
    li.append(q, h, a); if (p.childNodes.length) li.append(p); return li;
  }
  window.NOVOS = { semanas, cartao, dia, nomePais, idiomas, nomeIdioma, TIPOS, curadoria, ajustes, el, sextaDe };
})();
