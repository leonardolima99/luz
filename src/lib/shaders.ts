import { COSTA, PAISAGENS, type Bioma } from './biomas'

export const VERTICE = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`

const COMUM = `#version 300 es
precision highp float;
uniform vec2 uTela;
uniform vec3 uAstro;   // direção do sol (ou da lua) na cena
uniform vec3 uTopo, uMeio, uHorizonte, uBrilho, uLuz, uSombra, uFundo;
uniform float uForca;  // força da luz direta, 0 a 1
uniform float uNoite;
layout(location = 0) out vec4 cor;

float hash(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float ruido(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
vec3 raio(vec2 px){
  // Em telas em pé, abre o campo vertical em vez de cortar as laterais.
  vec2 q = (px * 2. - uTela) / uTela.x;
  float zoom = uTela.x < uTela.y ? .52 : .66;
  q.y -= .17 * uTela.y / uTela.x;
  return normalize(vec3(q * zoom, 1.));
}
vec3 ceuBase(vec3 rd){
  float e = max(rd.y, 0.);
  vec3 c = mix(uHorizonte, uMeio, smoothstep(0., .13, e));
  c = mix(c, uTopo, smoothstep(.06, .33, e));
  float a = max(dot(normalize(rd * vec3(1., .8, 1.)), normalize(uAstro * vec3(1., .8, 1.))), 0.);
  float halo = pow(a, 26.) * .62 + pow(a, 160.) * .38;
  return mix(c, uBrilho, halo * uForca * mix(1., .32, uNoite));
}
// A paleta descreve a areia iluminada; dividir pela cor da areia dá a cor da própria luz.
// O luar perde parte do azul, senão neve e espuma viram neon.
vec3 luar(vec3 c){ return mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(.88, .97, 1.2), uNoite * .65); }
vec3 luzDireta(){ return luar(uLuz / vec3(.93, .81, .61)) * uForca; }
/**
 * Para onde as sombras correm no chão (xz) e quanto se alongam por unidade de altura (z),
 * a partir do sol ou da lua que aparece na tela. O limite evita sombras sem fim no horizonte.
 */
vec3 rumoDaSombra(){
  return vec3(-normalize(uAstro.xz), clamp(length(uAstro.xz) / max(uAstro.y, .01), .12, 3.4));
}
vec3 luzAmbiente(){ return luar(mix(uSombra / vec3(.93, .81, .61), uMeio, .4) * .82); }
`

/** Dunas: caras de calcular, por isso vão para uma textura e só mudam com a luz. */
const MOLHADO = `
layout(location = 1) out vec4 agua; // onde há água, para o passo barato animar
`
const DUNAS = COMUM + MOLHADO + `
uniform int uAmostras;
uniform float uLado;    // de onde vem a luz: -1 esquerda, 1 direita

// Perfil de duna: subida longa pelo vento, queda curta, crista viva.
float duna(float x){
  x = fract(x);
  float s = x / .68, d = (1. - x) / .32;
  return x < .68 ? s*s*(1.6 - .6*s) : pow(d, 1.35);
}
float cristaX(float z){
  return -.5 - 8.2*smoothstep(-2., 21., z) + 3.6*smoothstep(26., 60., z) + .8*sin(z*.17);
}
float alturaPrincipal(vec2 p){
  float z = p.y;
  float topo = 8.6 * smoothstep(-14., 58., z) * (1. - smoothstep(60., 92., z)) - .6;
  float d = p.x - cristaX(z);
  // Lado do sol mais íngreme que o lado da sombra.
  float queda = d > 0. ? d * .62 : -d * .34;
  return topo - queda + .12 * queda * smoothstep(0., 24., queda);
}
float terreno(vec2 p){
  float n = ruido(p * .013 + 3.1);
  float m = ruido(p * .0061 + 9.7);
  float h = duna(p.x * .0085 + p.y * .0125 + 1.5*n) * 8.5 * (.25 + m);
  h += duna(p.x * .021 - p.y * .013 + 1.1*m + .3) * 3.2 * n;
  // Abre um vale à frente da câmera. A distância lateral é arredondada em x = 0:
  // com abs(), o relevo dobrava ali e aparecia uma linha vertical no meio da cena.
  float lateral = sqrt(p.x*p.x + 400.) - 20.;
  h *= smoothstep(8., 95., p.y + lateral * .75);
  h += 5. * m * smoothstep(150., 600., p.y);
  float a = alturaPrincipal(p);
  // União suave no pé da duna, sem arredondar a crista.
  float k = 1.6, u = clamp(.5 + .5*(a - h)/k, 0., 1.);
  return mix(h, a, u) + k*u*(1. - u);
}
vec3 normal(vec2 p, float e){
  return normalize(vec3(terreno(p - vec2(e,0)) - terreno(p + vec2(e,0)), 2.*e,
                        terreno(p - vec2(0,e)) - terreno(p + vec2(0,e))));
}
float sombraProjetada(vec3 p, vec3 l){
  float s = 1., t = .7;
  for (int i = 0; i < 28; i++){
    vec3 q = p + l * t;
    float d = q.y - terreno(q.xz);
    s = min(s, 7. * d / t + .35);
    if (s < 0. || q.y > 17.) break;
    t += max(.7, d * 1.1);
  }
  return clamp(s, 0., 1.);
}
vec4 cena(vec2 px){
  vec3 rd = raio(px);
  if (rd.y > .1) return vec4(0);
  vec3 ro = vec3(0., 10.2, -9.);
  float t = 1., ant = 1.;
  bool bateu = false;
  for (int i = 0; i < 170; i++){
    vec3 p = ro + rd * t;
    float d = p.y - terreno(p.xz);
    if (d < .0015 * t){ bateu = true; break; }
    ant = t;
    t += max(d * .46, .006 * t);
    if (t > 1500.) break;
  }
  if (!bateu) return vec4(0);
  float a = ant, b = t;
  for (int i = 0; i < 6; i++){
    float m = .5*(a + b);
    vec3 p = ro + rd * m;
    if (p.y < terreno(p.xz)) b = m; else a = m;
  }
  t = b;
  vec3 p = ro + rd * t;
  vec3 n = normal(p.xz, .04 + .004 * t);

  // Ondulações do vento: somem com a distância antes de virarem ruído.
  float lado = p.x - cristaX(p.z);
  float w = ruido(p.xz * .19) * 5. + ruido(p.xz * .7) * .9;
  float fase = (p.z * 1.0 + p.x * .42) * 8.5 + w * 2.2;
  float some = 1. - smoothstep(14., 62., t);
  float onda = cos(fase) + .28 * cos(fase * 2. + .7);
  // Só textura: finas, fracas e em manchas, como areia assentada pelo vento.
  float amp = mix(.03, .13, smoothstep(.25, .8, ruido(p.xz * .11 + 5.))) * some;
  vec3 nd = normalize(n + vec3(.42, 0., 1.) * onda * amp * .62);

  // Luz do sol rasante, puxada um pouco para cima para a areia não apagar.
  vec3 l = normalize(vec3(
    // A pino, a luz chapada apagaria o relevo: mantém um viés lateral.
    uLado * .80 + .64 * smoothstep(.3, .9, uAstro.y),
    clamp(uAstro.y, .16, .62) + .06, uAstro.z * .3));
  float dif = smoothstep(.02, .95, dot(nd, l));
  float vis = sombraProjetada(p + n * .12, normalize(vec3(uLado * .41, max(uAstro.y, .2), uAstro.z)));
  float direta = dif * mix(.12, 1., vis) * uForca;
  // Com o sol baixo, a face da duna principal é o centro da imagem.
  float direita = smoothstep(-.05, .25, lado) * smoothstep(15., 0., lado);
  float esquerda = smoothstep(-.05, .25, -lado) * smoothstep(15., 0., -lado);
  float face = mix(direita, esquerda, smoothstep(-.3, -.7, uLado)) * smoothstep(75., 55., p.z);
  float rasante = 1. - smoothstep(.12, .4, uAstro.y);
  direta *= mix(1., mix(.5, 1.45, face), rasante);
  // A luz varia de leve pela face, sem recortes.
  direta = min(direta, .94) * mix(1., .74 + .26 * ruido(p.xz * vec2(.16, .09) + 2.), face);

  float perto = exp(-t * .021);
  vec3 sombra = mix(uSombra, uFundo, clamp(perto * 1.25, 0., 1.));
  sombra *= .93 + .13 * n.y + .012 * onda * some;
  vec3 c = mix(sombra, uLuz, clamp(direta, 0., 1.));
  // Grãos que brilham contra a luz.
  float grao = hash(floor(p.xz * 26.));
  c += uBrilho * step(.9965, grao) * direta * .35 * some;

  // O ar puxa o horizonte para a cor do céu.
  vec3 ar = ceuBase(normalize(vec3(rd.x, .012, rd.z)));
  c = mix(c, ar, (1. - exp(-pow(t * .0031, 1.15))) * .93);
  return vec4(c, 1.);
}
void main(){
  vec4 s = vec4(0);
  for (int i = 0; i < uAmostras; i++){
    vec2 o = uAmostras == 1 ? vec2(0) : vec2(float(i & 1), float(i >> 1)) * .5 - .25;
    s += cena(gl_FragCoord.xy + o);
  }
  cor = s / float(uAmostras); // alfa pré-multiplicado
  agua = vec4(0);
}`

export const paisagem = (bioma: Bioma) => (bioma === 'deserto' ? DUNAS : COMUM + MOLHADO + PAISAGENS[bioma])

/** Céu, nuvens e chuva sobre a textura das dunas: barato, roda a cada quadro. */
export const COMPOSICAO = COMUM + COSTA + `
uniform sampler2D uDunas, uMolhado;
uniform float uCamera;
uniform int uAgua;      // 0 seco, 1 espelho d'água, 2 mar, 3 feixes de luz na mata
uniform float uTempo, uDeriva, uNuvens, uChuva;

float fbm(vec2 p){
  float v = 0., a = .5;
  for (int i = 0; i < 5; i++){
    v += a * ruido(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    a *= .5;
  }
  return v;
}
// Três camadas de ondinhas em direções diferentes, para não formar anéis nem grade.
vec2 inclinacao(vec2 q){
  float c = ruido(q);
  return vec2(ruido(q + vec2(.35, 0.)) - c, ruido(q + vec2(0., .35)) - c);
}
vec3 normalDaAgua(vec2 p, float t, float forca){
  vec2 q = p * vec2(.5, .95);
  vec2 s = inclinacao(q + vec2(uTempo * .45, uTempo * .3));
  // As camadas finas saem antes de ficarem menores que um pixel.
  s += .8 * (1. - smoothstep(60., 190., t)) * inclinacao(mat2(.8, .6, -.6, .8) * q * 2.1 - vec2(uTempo * .4, -uTempo * .55));
  s += .6 * (1. - smoothstep(25., 90., t)) * inclinacao(mat2(.6, -.8, .8, .6) * q * 4.7 + vec2(uTempo * .7, uTempo * .2));
  return normalize(vec3(s.x * forca, 1., s.y * forca));
}
float faiscas(vec3 rd, vec3 n){
  float s = max(dot(reflect(rd, n), uAstro), 0.);
  return (pow(s, 420.) * 1.1 + pow(s, 40.) * .16) * uForca * (1. - uChuva) * (1. - .7 * smoothstep(.6, 1., uNuvens));
}
vec4 espelho(vec2 uv, vec3 rd, float molhado){
  float t = uCamera / max(-rd.y, .004);
  vec2 p = vec2(0., -9.) + rd.xz * t;
  float some = 1. / (1. + t * .012);
  vec3 n = normalDaAgua(p, t, .5 * some * (1. + uChuva));
  vec2 alvo = uv + vec2(n.x * .035, n.z * .075);
  // Só empresta cor de outro ponto da água, nunca da margem.
  vec4 c = texture(uDunas, texture(uMolhado, alvo).r > .98 ? alvo : uv);
  c.rgb += uBrilho * faiscas(rd, n) * .8;
  return mix(texture(uDunas, uv), c, molhado);
}
// Luz coada pela copa: feixes que saem do sol e respiram devagar com as folhas.
vec3 feixes(vec3 rd, float ar){
  vec2 v = rd.xy / rd.z - vec2(uAstro.x / uAstro.z, clamp(uAstro.y / uAstro.z, .22, .85));
  float ang = atan(v.x, -v.y), longe = length(v);
  float f = ruido(vec2(ang * 17. + 4., uTempo * .05)) * .52 + ruido(vec2(ang * 47., 9. + uTempo * .09)) * .48;
  f = smoothstep(.44, .86, f) * smoothstep(.04, .22, longe) * exp(-longe * .85);
  f *= 1. - smoothstep(1.3, 2.2, abs(ang));
  float limpo = (1. - uChuva) * (1. - .75 * smoothstep(.5, 1., uNuvens));
  return mix(uBrilho, luzDireta(), .5) * f * ar * uForca * limpo * mix(.62, .30, uNoite);
}
vec3 mar(vec3 areia, vec3 rd){
  float t = uCamera / max(-rd.y, .0015);
  vec2 p = vec2(0., -9.) + rd.xz * t;
  float some = 1. / (1. + t * .010);
  float d = costa(p);
  float along = dot(p, vec2(-.82, .5));
  // A lâmina de água avança e recua na areia.
  float beira = d + 1.5 * sin(uTempo * .42 + 5. * ruido(vec2(along * .05, 1.))) - .4;
  float cobre = smoothstep(0., .5, beira);
  vec3 n = normalDaAgua(p, t, .5 / (1. + t * .022));
  vec3 rr = reflect(rd, n);
  rr.y = abs(rr.y);
  vec3 agua = mix(vec3(.24, .50, .46), vec3(.05, .19, .27), smoothstep(0., 45., d));
  agua *= luzAmbiente() * .8 + luzDireta() * .75;
  agua = mix(areia * .75, agua, smoothstep(-.5, 9., beira) * .85 + .1);
  float fresnel = .06 + .8 * pow(1. - max(dot(-rd, n), 0.), 4.);
  vec3 c = mix(agua, ceuBase(rr), fresnel);
  c += uBrilho * faiscas(rd, n);
  // Ondas quebrando em fileiras, cada vez mais fracas para fora.
  float fase = d * .42 + uTempo * .5 + 3.2 * ruido(vec2(along * .035, d * .02));
  float crista = pow(.5 + .5 * sin(fase), 9.);
  float renda = ruido(p * 1.6 + uTempo * .15) * .6 + ruido(p * 4.3) * .4;
  float espuma = crista * smoothstep(26., 8., d) * smoothstep(1., 4., beira) * smoothstep(.25, .6, renda + crista * .25);
  espuma = max(espuma, smoothstep(1.5, .1, beira) * smoothstep(.25, .55, renda + .12));
  espuma = max(espuma, .3 * smoothstep(.58, .75, renda) * smoothstep(12., 2., beira));
  c = mix(c, vec3(.92, .95, .96) * min(luzAmbiente() + luzDireta() * .6, vec3(1.1)), clamp(espuma, 0., 1.) * mix(.4, .9, some));
  c = mix(c, ceuBase(normalize(vec3(rd.x, .012, rd.z))), (1. - exp(-t * .0016)) * .8);
  return mix(areia, c, cobre);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uTela;
  vec3 rd = raio(gl_FragCoord.xy);
  vec4 dunas = texture(uDunas, uv);
  if (uAgua == 1 || uAgua == 2){
    float molhado = texture(uMolhado, uv).r;
    if (molhado > 0.){
      if (uAgua == 1) dunas = espelho(uv, rd, molhado);
      else {
        // A cor vem pré-multiplicada: sem desfazer isso, a linha do horizonte acende.
        vec3 areia = dunas.rgb / max(dunas.a, .001);
        dunas.rgb += (mar(areia, rd) - areia) * min(molhado, dunas.a);
      }
    }
  }
  vec3 c = ceuBase(rd);

  if (dunas.a < 1.){
    float e = max(rd.y, 0.);
    float ang = acos(clamp(dot(rd, uAstro), -1., 1.));

    vec2 g = rd.xy / rd.z * 210.;
    vec2 cel = floor(g);
    float h = hash(cel);
    float estrela = step(.975, h) * smoothstep(.32, .0, length(fract(g) - .5));
    estrela *= .5 + .5 * sin(uTempo * (1. + h * 2.) + h * 800.);
    c += estrela * uNoite * smoothstep(.02, .16, e) * .85;

    // Cirros esticados, projetados num plano alto.
    vec2 q = rd.xz / (e + .075);
    q = vec2(q.x * .55 + q.y * .1, q.y * .62) + vec2(uDeriva, uDeriva * .22);
    float f = fbm(q + 1.1 * fbm(q * .8 + 4.));
    float limiar = mix(.60, .28, uNuvens);
    float nuvem = smoothstep(limiar, limiar + .34, f) * smoothstep(0., .035, e);
    nuvem *= mix(.7, .9, uNuvens);
    float a = max(dot(rd, uAstro), 0.);
    vec3 cn = mix(mix(uMeio, uTopo, smoothstep(.1, .38, e) * .5), uBrilho, .16 + .5 * pow(a, 14.) * uForca);
    c = mix(c, cn, nuvem);

    float raioAstro = mix(.036, .021, uNoite);
    float disco = smoothstep(raioAstro, raioAstro * .9, ang);
    disco *= smoothstep(0., .3, uForca);
    c = mix(c, mix(uBrilho, vec3(1), .55), disco * (1. - uChuva) * (1. - .6 * nuvem));
  }
  c = c * (1. - dunas.a) + dunas.rgb;
  if (uAgua == 3) c += feixes(rd, texture(uMolhado, uv).r);

  if (uChuva > 0.){
    for (int i = 0; i < 3; i++){
      float k = float(i);
      vec2 r = gl_FragCoord.xy / uTela.y * vec2(90. + 45.*k, 5. + 1.5*k);
      r.x += r.y * (.9 + .2*k);
      float col = floor(r.x);
      r.y += uTempo * (9. + 2.*k) + hash(vec2(col, k)) * 20.;
      float gota = step(1. - .34 * uChuva, hash(vec2(col, floor(r.y)) + k * 17.));
      vec2 f = fract(r);
      gota *= smoothstep(.5, .1, abs(f.x - .5) * 2.) * smoothstep(0., .5, f.y) * smoothstep(1., .8, f.y);
      c += gota * (.05 + .1*uChuva) * (1. - .2*k) * mix(uBrilho, vec3(1), .4);
    }
  }
  c += (hash(gl_FragCoord.xy + fract(uTempo) * 61.) - .5) / 110.;
  cor = vec4(c, 1.);
}`
