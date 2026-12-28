(() => {
  const $ = id => document.getElementById(id), { cartao, dia, nomePais, idiomas, nomeIdioma, TIPOS, curadoria, el } = NOVOS;
  const POR_VEZ = 60;
  let S = NOVOS.semanas(), k = 0, tipo = 0, pais = "", lingua = "", limite = POR_VEZ;
  /* endereço: #2026-12-25/eps/BR/pt (sem país: #2026-12-25/eps//pt) */
  function ler() {
    const [s, t, p, i] = decodeURIComponent(location.hash.slice(1)).split("/");
    k = Math.max(0, S.findIndex(x => x.sexta === s)); tipo = Math.max(0, TIPOS.indexOf(t)); pais = /^[A-Z]{2}$/.test(p) ? p : ""; lingua = /^[a-z]{2,3}$/.test(i) ? i : "";
    limite = POR_VEZ; desenhar();
  }
  function ir(novo) { ({ k = k, tipo = tipo, pais = pais, lingua = lingua } = novo); limite = POR_VEZ; history.replaceState(null, "", `#${S[k].sexta}/${TIPOS[tipo]}${pais || lingua ? "/" + pais : ""}${lingua ? "/" + lingua : ""}`); desenhar(); }
  function desenhar() {
    if (!S.length) { $("nada").hidden = false; $("nada").textContent = "ainda não há lançamentos."; return; }
    const { sexta, discos } = S[k], naLingua = d => !lingua || idiomas(d).includes(lingua), noPais = d => !pais || d.iso === pais, doPais = discos.filter(d => noPais(d) && naLingua(d)), l = doPais.filter(d => d.tipo === tipo);
    $("sexta").textContent = `semana de sexta, ${dia(sexta)}`; $("antes").disabled = k >= S.length - 1; $("depois").disabled = k <= 0;
    $("tipos").replaceChildren(...TIPOS.map((t, i) => { const b = el("button", "", t); b.type = "button"; b.append(el("span", "", String(doPais.filter(d => d.tipo === i).length))); b.setAttribute("aria-pressed", i === tipo); b.onclick = () => { ir({ tipo: i }); $("tipos").children[i].focus({ preventScroll: true }); }; return b; }));
    /* cada lista conta o que sobra com a outra escolha já feita */
    const lista = (id, todos, atual, chaves, nome) => {
      const c = new Map(); for (const d of discos) if (d.tipo === tipo) for (const i of chaves(d)) c.set(i, (c.get(i) || 0) + 1); if (atual && !c.has(atual)) c.set(atual, 0);
      $(id).replaceChildren(new Option(todos, ""), ...[...c].map(([i, n]) => [nome(i), i, n]).sort((a, b) => a[0].localeCompare(b[0], "pt-BR")).map(([n, i, q]) => new Option(`${n} (${q})`, i))); $(id).value = atual;
    };
    lista("pais", "o mundo todo", pais, d => d.iso && naLingua(d) ? [d.iso] : [], nomePais);
    lista("idioma", "todos", lingua, d => noPais(d) ? idiomas(d) : [], nomeIdioma);
    $("grade").replaceChildren(...l.slice(0, limite).map(fazer));
    $("nada").hidden = !!l.length; $("nada").textContent = `nenhum disco deste tipo${pais ? ", " + nomePais(pais) : ""}${lingua ? ", " + nomeIdioma(lingua) : ""}, nesta semana.`;
    $("mais").hidden = l.length <= limite; $("mais").textContent = `ver mais ${Math.min(POR_VEZ, l.length - limite)}`;
    $("rodape").textContent = `atualizado em ${dia(LANCAMENTOS.atualizado)}.${window.EXTRA?.n ? ` “falado” é quantos, de ${EXTRA.n} veículos de música, citaram o disco.` : ""}`;
  }
  function fazer(d) {
    const li = cartao(d); if (!curadoria) return li;
    const b = el("button", "tirar", "tirar"); b.type = "button"; b.setAttribute("aria-label", `tirar ${d.nome}`);
    b.onclick = () => mudar(a => { a.por = a.por.filter(x => x[0] !== d.id); a.tirar.push(d.id); }); li.append(b); return li;
  }
  $("antes").onclick = () => ir({ k: k + 1 }); $("depois").onclick = () => ir({ k: k - 1 });
  $("pais").onchange = e => ir({ pais: e.target.value });
  $("idioma").onchange = e => ir({ lingua: e.target.value });
  $("mais").onclick = () => { const n = limite; limite += POR_VEZ; desenhar(); $("grade").children[n]?.querySelector("a").focus({ preventScroll: true }); };
  addEventListener("hashchange", ler);

  /* ---------- curadoria (lancamentos.html?curadoria) ---------- */
  function mudar(f) {
    const a = structuredClone(NOVOS.ajustes()), sexta = S[k]?.sexta; f(a); localStorage.ajustes = JSON.stringify(a);
    S = NOVOS.semanas(); k = Math.max(0, S.findIndex(s => s.sexta === sexta)); desenhar();
  }
  if (curadoria) {
    $("juntar").hidden = false;
    const paises = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].flatMap(a => [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map(b => a + b)).filter(i => { const n = nomePais(i); return n && n !== i.toLowerCase() && !/desconhecid|união europeia|nações unidas|zona do euro|pseudo/.test(n); }).sort((a, b) => nomePais(a).localeCompare(nomePais(b), "pt-BR"));
    $("juntar").onsubmit = async e => {
      e.preventDefault(); const q = $("nome").value.trim(); if (!q) return;
      $("retorno").textContent = "procurando"; $("achados").replaceChildren();
      try {
        /* a busca do itunes demora a conhecer disco novo; a lista de cada artista já vem com ele */
        const pega = async c => (await (await fetch("https://itunes.apple.com/" + c)).json()).results;
        const quem = (await pega(`search?entity=musicArtist&limit=3&term=${encodeURIComponent(q)}`)).map(a => a.artistId);
        const r = !quem.length ? [] : (await pega(`lookup?id=${quem}&entity=album&sort=recent&limit=8`)).filter(z => z.wrapperType === "collection" && z.releaseDate).sort((a, b) => a.releaseDate < b.releaseDate ? 1 : -1).filter((z, i, l) => l.findIndex(o => o.collectionName === z.collectionName && o.artistName === z.artistName) === i).slice(0, 12);
        $("retorno").textContent = r.length ? "escolha o país e o disco certo" : "nenhum artista com esse nome.";
        const conhecido = art => S.flatMap(s => s.discos).find(d => d.art === art && d.iso)?.iso || "";
        $("achados").replaceChildren(...r.map(z => {
          const li = el("li"), data = z.releaseDate.slice(0, 10), s = el("select"), b = el("button", "", "acrescentar"); b.type = "button"; s.setAttribute("aria-label", "país");
          s.append(new Option("país", ""), ...paises.map(i => new Option(nomePais(i), i))); s.value = conhecido(z.artistName);
          const n = z.collectionName, t = / - Single$/.test(n) ? 2 : / - EP$/.test(n) ? 1 : /remaster|anniversary|reissue|deluxe|expanded/i.test(n) ? 3 : 0;
          b.onclick = () => {
            if (!s.value) { s.focus(); $("retorno").textContent = "falta escolher o país."; return; }
            const d = [z.collectionId, n.replace(/ - (Single|EP)$/, ""), z.artistName, s.value, t, data, z.artworkUrl100.replace(/\/\d+x\d+bb\.\w+$/, ""), 99, []];
            mudar(a => { a.tirar = a.tirar.filter(i => i !== d[0]); a.por = [...a.por.filter(x => x[0] !== d[0]), d]; });
            k = Math.max(0, S.findIndex(x => x.sexta === NOVOS.sextaDe(data))); ir({ tipo: t, pais: "", lingua: "" });
            $("retorno").textContent = `${d[1]} entrou na semana de ${dia(S[k].sexta)}.`; $("achados").replaceChildren(); $("nome").value = "";
          };
          li.append(el("span", "", `${z.artistName}, ${n}, ${dia(data)}`), s, b); return li;
        }));
      } catch { $("retorno").textContent = "a busca não respondeu. tente de novo."; }
    };
    $("copiar").onclick = async () => { const t = `window.AJUSTES = ${JSON.stringify(NOVOS.ajustes())};`; try { await navigator.clipboard.writeText(t); $("retorno").textContent = "copiado. cole em lancamentos-ajustes.js."; } catch { prompt("copie daqui:", t); } };
  }
  ler();
})();
