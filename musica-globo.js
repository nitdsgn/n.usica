/* o globo: três aparências (pontos, letras, vetor) e o glitch em faixas entre elas.
   o "vetor" é liso: cor chapada, fronteira fina e borda suavizada, sem dither, luz, anéis nem textura. */
window.criarGlobo = ({ tela, riscos, caixa, paises, calmo }) => {
  const RAD = Math.PI / 180, { w: GW, h: GH, cod } = MAPA;
  const terra = new Uint8Array(GW * GH);
  { let k = 0; for (const t of MAPA.g.split(" ")) { const [v, n] = t.split("."), q = parseInt(n, 36); if (v) terra.fill(parseInt(v, 36), k, k + q); else copiarDeCima(k, q); k += q; } }
  function copiarDeCima(k, q) { for (let f = k + q; k < f; k++) terra[k] = terra[k - GW]; }
  const porIso = new Map(paises.map(p => [p.iso, p])), doMapa = cod.map(c => porIso.get(c));
  const noMapa = new Set(cod), pontos = paises.filter(p => !noMapa.has(p.iso));
  const v3 = (lon, lat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
  paises.forEach(p => { p.v = v3(p.lon, p.lat); p.raio = .02; });
  /* tamanho aproximado de cada país, para a mira */
  const area = new Float64Array(256);
  for (let j = 0; j < GH; j++) { const c = Math.cos((.5 - (j + .5) / GH) * Math.PI); for (let i = 0; i < GW; i++) area[terra[j * GW + i]] += c; }
  doMapa.forEach((p, k) => { if (p) p.raio = Math.sqrt(area[k] * (2 * Math.PI / GW) * (Math.PI / GH) / Math.PI); });

  const gl = tela.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false });
  const g = { lon: -30, lat: 8, vista: 0, zoom: 1, de: 0, passo: 1, semente: 1, onda: null, W: 1, H: 1, cx: 0, cy: 0, R: 1, rota: [], traco: 1, atual: null, mira: null, temGL: !!gl };

  const FRAG = `
precision highp float;
uniform vec2 uR,uC; uniform float uD,uT,uB,uL,uZ,uL0,uP,uS,uDe,uPara; uniform vec3 uG; uniform vec4 uO;
uniform sampler2D uTerra,uEstado,uGlifo;
const float PI=3.14159265;
const vec3 PRETO=vec3(.0745),VERDE=vec3(.737,.871,.275),GERUDO=vec3(.827,.110,.094),GRADE=vec3(.247),ZORA=vec3(.231,.282,1.),CLARO=vec3(.945);
float h1(float n){return fract(sin(n*127.1+uS*3.7)*43758.5453);}
float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
float bayer(vec2 a){return ((b2(.25*a)*.25+b2(.5*a))*.25+b2(a))+.0078;}
/* tela -> esfera. devolve z<0 fora do disco */
vec3 esfera(vec2 p){if(length(p-uG.xy)>uL0)return vec3(9.,9.,-1.);vec2 q=vec2(p.x-uG.x,uG.y-p.y)/uG.z;float d=dot(q,q);return d<1.?vec3(q,sqrt(1.-d)):vec3(q,-1.);}
vec3 mundo(vec3 n){float c=cos(uC.y),s=sin(uC.y);float f=n.z*c-n.y*s,z=n.y*c+n.z*s;float a=cos(uC.x),b=sin(uC.x);return vec3(f*a-n.x*b,f*b+n.x*a,z);}
vec2 uv(vec3 m){return vec2(fract(atan(m.y,m.x)/(2.*PI)+.5),.5-asin(clamp(m.z,-1.,1.))/PI);}
float pais(vec2 p){vec3 n=esfera(p);return n.z<0.?-1.:floor(texture2D(uTerra,uv(mundo(n))).r*255.+.5);}
/* de perto, vale o país com mais peso entre os 4 pontos vizinhos do mapa: arredonda os degraus */
float suave(vec2 p){
 if(uZ<1.4)return pais(p);vec3 n=esfera(p);if(n.z<0.)return -1.;
 vec2 g=vec2(4096.,2048.),w=uv(mundo(n))*g-.5,i=floor(w),f=w-i;i=(i+.5)/g;vec2 d=1./g;
 vec4 v=floor(vec4(texture2D(uTerra,i).r,texture2D(uTerra,i+vec2(d.x,0.)).r,texture2D(uTerra,i+vec2(0.,d.y)).r,texture2D(uTerra,i+d).r)*255.+.5);
 vec4 k=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);
 vec4 s=vec4(dot(k,vec4(equal(v,vec4(v.x)))),dot(k,vec4(equal(v,vec4(v.y)))),dot(k,vec4(equal(v,vec4(v.z)))),dot(k,vec4(equal(v,vec4(v.w)))));
 float m=max(max(s.x,s.y),max(s.z,s.w));return s.x>=m?v.x:s.y>=m?v.y:s.z>=m?v.z:v.w;}
vec4 estado(float id){return texture2D(uEstado,vec2((id+.5)/256.,.5));}
float luz(vec3 n){return max(0.,dot(n,normalize(vec3(-.45,.5,.74))));}
/* 1 dentro da linha entre dois países; "costa" inclui a beira do mar */
float linha(vec2 p,float id,float e,float costa){float a=pais(p+vec2(e,0.)),b=pais(p+vec2(0.,e));
 return (a>=0.&&a!=id&&(costa>.5||(a>0.&&id>0.)))||(b>=0.&&b!=id&&(costa>.5||(b>0.&&id>0.)))?1.:0.;}
float borda(vec2 p){return smoothstep(0.,1.,1.6-(uL0-length(p-uG.xy)));}
/* som: dois anéis finos que saem do país */
float anel(vec3 n){if(uO.w<.5)return 0.;float d=acos(clamp(dot(n,uO.xyz),-1.,1.)),s=0.;
 for(int i=0;i<2;i++){float f=fract(uT*.28+float(i)*.5),r=f*.75;s=max(s,step(abs(d-r)*uG.z,.8)*(1.-f));}return s;}
vec3 dither(vec2 p){
 vec2 c=floor(p/uB),q=(c+.5)*uB;vec3 n=esfera(q);if(n.z<0.)return PRETO;
 float id=pais(q),t=bayer(c),l=luz(n);
 if(id<.5){if(borda(q)>.5)return VERDE*.75;return anel(n)>t?ZORA:PRETO;}
 if(linha(q,id,uL,0.)>.5)return PRETO;
 float e=floor(estado(id).r*255.+.5),v=mix(.42,1.06,smoothstep(.05,.86,l));vec3 cor=VERDE;
 if(e>3.5)cor=CLARO;else if(e>2.5){cor=GERUDO;v=2.;}else if(e>1.5)cor=mix(VERDE,CLARO,.55);else if(e<.5)v*=.38;
 return v>t?cor:PRETO;}
float malha(vec2 p){vec3 a=esfera(p),b=esfera(p+vec2(1.,0.)),c=esfera(p+vec2(0.,1.));if(a.z<0.||b.z<0.||c.z<0.)return 0.;
 vec2 g=vec2(24.,12.),x=floor(uv(mundo(a))*g),y=floor(uv(mundo(b))*g),z=floor(uv(mundo(c))*g);return (x!=y||x!=z)&&abs(mundo(a).z)<.985?1.:0.;}
vec3 letras(vec2 p){
 vec3 n0=esfera(p);if(n0.z<0.)return PRETO;
 float b=borda(p),aqui=pais(p);vec3 fundo=PRETO;
 if(aqui<.5){fundo=mix(PRETO,GRADE,malha(p));fundo=mix(fundo,ZORA,anel(n0));}
 fundo=mix(fundo,VERDE*.75,b);
 if(linha(p,aqui,1.,1.)>.5)return VERDE*.62;
 /* cada palavra é a sigla do país; só entra se couber inteira dentro dele */
 vec2 t=vec2(6.,10.),c=floor(p/t);float k=mod(c.x,3.);vec2 q=vec2((c.x-k+.5)*t.x,(c.y+.5)*t.y);
 float id=pais(q);if(k>1.5||id<.5||aqui!=id)return fundo;
 vec2 o=q-t*.5+vec2(-.5,1.5),m=vec2(t.x*2.+.5,t.y-2.5);
 if(pais(o)!=id||pais(o+m)!=id||pais(o+vec2(m.x,0.))!=id||pais(o+vec2(0.,m.y))!=id||pais(o+m*.5)!=id)return fundo;
 vec4 e=estado(id);float g=floor((k<.5?e.g:e.b)*255.+.5),s=floor(e.r*255.+.5);
 vec3 cor=VERDE*mix(.72,1.06,luz(n0));if(s<.5)cor*=.45;if(s>1.5)cor=mix(VERDE,CLARO,.55);if(s>2.5)cor=vec3(.898,.329,.278);if(s>3.5)cor=CLARO;
 vec2 f=fract(p/t);return mix(fundo,cor,texture2D(uGlifo,vec2((g+f.x)/32.,f.y)).r);}
/* cada ponto da tela é a média de 9 amostras, por isso as linhas saem lisas em qualquer zoom */
vec3 chapado(vec2 p){
 float id=suave(p);if(id<.5)return PRETO;
 float e=floor(estado(id).r*255.+.5),a=suave(p+vec2(uL*.8,0.)),b=suave(p+vec2(0.,uL*.8));
 if((a>.5&&a!=id)||(b>.5&&b!=id))return PRETO;
 return e>3.5?CLARO:e>2.5?GERUDO:e>1.5?mix(VERDE,CLARO,.55):e<.5?mix(PRETO,VERDE,.34):VERDE;}
vec3 vetor(vec2 p){
 vec3 s=vec3(0.);for(int i=0;i<3;i++)for(int j=0;j<3;j++)s+=chapado(p+(vec2(float(i),float(j))-1.)/(3.*uD));
 float d=abs(length(p-uG.xy)-uL0+.6);return mix(s/9.,VERDE*.75,clamp(1.1-d,0.,1.));}
vec3 cena(float m,vec2 p){return m<.5?dither(p):m<1.5?letras(p):vetor(p);}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uR.y*uD-gl_FragCoord.y)/uD;
 float a=uP<1.?sin(PI*uP):0.,m=uPara;vec3 tinta=vec3(0.);float pinta=0.;
 if(a>0.){
  float q=floor(uT*16.),f1=floor(p.y/26.),f2=floor(p.y/7.);
  m=h1(f1)<uP?uPara:uDe;
  float s=h1(f1*1.9+q*.37);if(s>1.-.62*a)p.x+=(h1(f1*3.1+q)-.5)*150.*a;
  if(h1(f2*2.3+q*.71)>1.-.22*a)p.x+=(h1(f2+q)-.5)*60.*a;
  float c=h1(f2*5.3+floor(uT*8.));if(c>1.-.09*a){pinta=1.;tinta=h1(f2)>.5?GERUDO:ZORA*1.25;}
 }
 vec3 cor=cena(m,p);
 if(pinta>.5)cor=PRETO+tinta*smoothstep(.1,.8,dot(cor,vec3(.33)));
 gl_FragColor=vec4(cor,1.);}`;
  let U = {}, estadoTex;
  const iniciar = () => {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    const programa = f => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); gl.useProgram(p); return p; };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const pr = programa(FRAG);
    for (const n of ["uR", "uC", "uD", "uT", "uB", "uL", "uZ", "uL0", "uP", "uS", "uDe", "uPara", "uG", "uO", "uTerra", "uEstado", "uGlifo"]) U[n] = gl.getUniformLocation(pr, n);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const tex = (u, f) => { gl.activeTexture(gl.TEXTURE0 + u); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const e of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, e, gl.CLAMP_TO_EDGE); for (const e of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, e, f); return t; };
    tex(0, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, GW, GH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, terra); gl.uniform1i(U.uTerra, 0);
    estadoTex = tex(1, gl.NEAREST); gl.uniform1i(U.uEstado, 1);
    const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 32 * 14; c.height = 22; x.fillStyle = "#000"; x.fillRect(0, 0, c.width, 22);
    x.fillStyle = "#fff"; x.font = "600 19px ui-monospace, Menlo, Consolas, monospace"; x.textAlign = "center"; x.textBaseline = "middle";
    [..." ABCDEFGHIJKLMNOPQRSTUVWXYZ.:~+"].forEach((l, i) => x.fillText(l, i * 14 + 7, 12));
    tex(3, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, c); gl.uniform1i(U.uGlifo, 3);
  };
  if (gl) {
    iniciar();
    /* o celular pode descartar o desenho com a aba em segundo plano; aqui ele é refeito */
    tela.addEventListener("webglcontextlost", e => e.preventDefault());
    tela.addEventListener("webglcontextrestored", () => { iniciar(); g.refeito?.(); });
  }
  /* 0 fora da busca, 1 dentro, 2 já ouvido, 3 da vez, 4 sob o cursor */
  g.estados = nivel => {
    if (!gl) return;
    const e = new Uint8Array(1024);
    cod.forEach((c, k) => { const p = doMapa[k]; e[k * 4] = p ? nivel(p) : 0; e[k * 4 + 1] = c ? c.charCodeAt(0) - 64 : 0; e[k * 4 + 2] = c ? c.charCodeAt(1) - 64 : 0; e[k * 4 + 3] = 255; });
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, estadoTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, e);
    g.nivel = nivel;
  };
  const ctx = riscos.getContext("2d");
  g.medir = () => {
    const r = caixa.getBoundingClientRect(), d = Math.min(g.teto || 3, devicePixelRatio || 1);
    g.W = r.width; g.H = r.height; g.D = d;
    tela.width = Math.round(r.width * d); tela.height = Math.round(r.height * d);
    riscos.width = tela.width; riscos.height = tela.height; ctx.setTransform(d, 0, 0, d, 0, 0);
    g.B = Math.max(1, Math.round(d)) / d; /* grão de 1 px, sempre em pixels inteiros da tela */
    const v = n => parseFloat(getComputedStyle(caixa).getPropertyValue(n));
    g.R0 = Math.min(r.width * v("--raio-l"), r.height * v("--raio-a")); g.cx = r.width / 2; g.cy = r.height * v("--meio"); g.R = g.R0 * g.zoom;
  };
  g.dentro = (px, py, folga = 0) => Math.hypot(px - g.cx, py - g.cy) <= g.R0 + folga;
  g.lugarEm = (px, py) => {
    if (!g.dentro(px, py)) return null;
    const x = (px - g.cx) / g.R, y = (g.cy - py) / g.R, q = x * x + y * y; if (q >= .98) return null;
    const z = Math.sqrt(1 - q), c = Math.cos(g.lat * RAD), s = Math.sin(g.lat * RAD);
    return [g.lon + Math.atan2(x, z * c - y * s) / RAD, Math.asin(Math.max(-1, Math.min(1, y * c + z * s))) / RAD];
  };
  /* aproxima mantendo parado o lugar que está sob o ponto */
  g.aproximar = (z, px, py) => {
    const antes = px === undefined ? null : g.lugarEm(px, py);
    g.zoom = Math.max(1, Math.min(6, z)); g.R = g.R0 * g.zoom;
    if (antes) for (let k = 0; k < 3; k++) { const d = g.lugarEm(px, py); if (!d) break; g.lon += antes[0] - d[0]; g.lat = Math.max(-80, Math.min(80, g.lat + antes[1] - d[1])); }
  };
  g.projetar = v => {
    const a = Math.cos(g.lon * RAD), b = Math.sin(g.lon * RAD), c = Math.cos(g.lat * RAD), s = Math.sin(g.lat * RAD), f = v[0] * a + v[1] * b;
    return [v[1] * a - v[0] * b, v[2] * c - f * s, f * c + v[2] * s];
  };
  g.naTela = v => { const [x, y, z] = g.projetar(v); return [g.cx + x * g.R, g.cy - y * g.R, z]; };
  g.paisEm = (px, py) => {
    const perto = pontos.find(p => { const [a, b, z] = g.naTela(p.v); return z > 0 && g.dentro(px, py) && Math.hypot(a - px, b - py) < 14; });
    if (perto) return perto;
    const l = g.lugarEm(px, py); if (!l) return null;
    let i = Math.floor((l[0] / 360 + .5) * GW) % GW; if (i < 0) i += GW;
    const achou = doMapa[terra[Math.min(GH - 1, Math.floor((.5 - l[1] / 180) * GH)) * GW + i]];
    /* folga para países pequenos: vale o mais próximo em até 9 px */
    if (!achou || achou.raio * g.R > 14) { let m = null, dm = 9; for (const p of paises) if (p.raio * g.R < 9 && noMapa.has(p.iso)) { const [a, b, z] = g.naTela(p.v), d = Math.hypot(a - px, b - py); if (z > 0 && d < dm) { m = p; dm = d; } } if (m) return m; }
    return achou || null;
  };
  const quad = (v, t, cor) => { const [x, y, z] = g.naTela(v); if (z < .02 || x < -9 || y < -9 || x > g.W + 9 || y > g.H + 9) return; ctx.fillStyle = cor; ctx.fillRect(Math.round(x - t / 2), Math.round(y - t / 2), t, t); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function trecho(a, b, ate) {
    const w = Math.acos(Math.max(-1, Math.min(1, dot(a, b)))); if (w < .001) return;
    const n = Math.min(2400, Math.ceil(w * g.R)), s = Math.sin(w) || 1e-6;
    for (const [r, cor] of [[6, "#131313"], [2, "#3b48ff"]]) for (let k = 0; k <= n * ate; k++) { const p = Math.sin((1 - k / n) * w) / s, q = Math.sin(k / n * w) / s; quad([a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q], r, cor); }
  }
  /* no vetor, a rota é um traço contínuo e fino */
  function tracoLiso(a, b, ate) {
    const w = Math.acos(Math.max(-1, Math.min(1, dot(a, b)))); if (w < .001) return;
    const n = Math.min(240, Math.ceil(w * 60 * g.zoom)), s = Math.sin(w) || 1e-6; let solto = true; ctx.beginPath();
    for (let k = 0; k <= n; k++) { const f = k / n * ate, p = Math.sin((1 - f) * w) / s, q = Math.sin(f * w) / s, [x, y, z] = g.naTela([a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]); if (z < .02) { solto = true; continue; } solto ? ctx.moveTo(x, y) : ctx.lineTo(x, y); solto = false; }
    ctx.strokeStyle = "#3b48ff"; ctx.lineWidth = 2; ctx.lineCap = ctx.lineJoin = "round"; ctx.stroke();
  }
  /* cantos de mira em volta do país, como num visor */
  g.quadroMira = p => { const [x, y, z] = g.naTela(p.v); return { x, y, z, m: Math.max(9, Math.min(g.R0 * .55, p.raio * g.R * 1.35)) }; };
  function mira(p, cor) {
    const { x, y, z, m } = g.quadroMira(p); if (z < .05) return;
    const a = Math.round(x - m), b = Math.round(y - m), t = Math.round(m * 2), c = Math.max(4, Math.min(12, Math.round(t * .2)));
    for (const [e, k] of [[1, "#131313"], [0, cor]]) { ctx.fillStyle = k; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const X = a + i * t, Y = b + j * t; ctx.fillRect((i ? X - c + 1 : X) - e, Y - e, c + 2 * e, 1 + 2 * e); ctx.fillRect(X - e, (j ? Y - c + 1 : Y) - e, 1 + 2 * e, c + 2 * e); } }
  }
  g.pintar = agora => {
    if (gl) {
      gl.viewport(0, 0, tela.width, tela.height);
      gl.uniform2f(U.uR, tela.width / g.D, tela.height / g.D); gl.uniform1f(U.uD, g.D); gl.uniform1f(U.uT, agora / 1000 % 1000); gl.uniform1f(U.uB, g.B); gl.uniform1f(U.uZ, g.zoom); gl.uniform1f(U.uL0, g.R0); gl.uniform1f(U.uL, Math.min(2, 1 + (g.zoom - 1) * .25));
      gl.uniform2f(U.uC, g.lon * RAD, g.lat * RAD); gl.uniform3f(U.uG, g.cx, g.cy, g.R); gl.uniform1f(U.uP, g.passo); gl.uniform1f(U.uS, g.semente); gl.uniform1f(U.uDe, g.de); gl.uniform1f(U.uPara, g.vista);
      const o = g.onda ? g.projetar(g.onda.v) : [0, 0, 1]; gl.uniform4f(U.uO, o[0], o[1], o[2], g.onda ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    ctx.clearRect(0, 0, g.W + 1, g.H + 1); const liso = g.vista === 2; ctx.save(); ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R0 + (g.zoom > 1.01 ? 0 : 6), 0, 7); ctx.clip();
    for (const p of pontos) { const n = g.nivel ? g.nivel(p) : 1, t = Math.round(4 + g.zoom); quad(p.v, t + 2, "#131313"); quad(p.v, t, n === 3 ? "#d31c18" : n ? "#bcde46" : "#4e5f05"); }
    const r = g.rota; for (let i = 1; i < r.length; i++) (liso ? tracoLiso : trecho)(r[i - 1].v, r[i].v, i === r.length - 1 ? g.traco : 1);
    for (const p of r) if (p !== g.atual) { if (!liso) quad(p.v, 7, "#131313"); quad(p.v, 5, "#f1f1f1"); }
    if (g.atual && !liso) mira(g.atual, "#f1f1f1");
    if (g.mira && g.mira !== g.atual && !liso) mira(g.mira, "#bcde46");
    ctx.restore();
  };
  /* troca de aparência com glitch */
  let troca = null;
  g.mudar = (para, dur = 750) => {
    if (para === g.vista && g.passo === 1) return;
    g.de = g.vista; g.vista = para; g.semente = Math.random() * 50;
    if (calmo.matches) { g.passo = 1; return; }
    g.passo = 0; troca = { ini: performance.now(), dur };
  };
  g.andar = agora => { if (!troca) return false; g.passo = Math.min(1, (agora - troca.ini) / troca.dur); if (g.passo === 1) troca = null; return true; };
  return g;
};
