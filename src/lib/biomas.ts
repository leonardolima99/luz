/** Paisagens além do deserto. Cada uma define relevo e cor; a marcha dos raios é comum. */

/** Marcha, luz e bruma compartilhadas. Espera ALTO, PASSO, BRUMA, relevo(), fino() e materia(). */
const BASE = `
uniform int uAmostras;
uniform float uLado, uCamera;

float relevo(vec2 p);              // altura usada na marcha
float fino(vec2 p);                // altura com detalhe, para as normais
vec3 materia(vec3 p, vec3 n, float t);
float penumbra(vec2 p);            // sombra das árvores avulsas, 1 = sol pleno
float gCopa;                       // altura relativa dentro da última árvore visitada, 0 = chão

vec3 direcaoDaLuz(){
  // Acompanha o lado e a altura do astro; o z vem um pouco para cá, senão tudo ficaria em contraluz.
  return normalize(vec3(uLado * .62 + .30, clamp(uAstro.y, .2, .85) + .05, -.22));
}
float marchar(vec3 ro, vec3 rd, float t){
  float ant = t;
  for (int i = 0; i < PASSOS; i++){
    vec3 p = ro + rd * t;
    if (rd.y > 0. && p.y > ALTO) return -1.;
    float d = p.y - relevo(p.xz);
    if (d < .0012 * t){
      float a = ant, b = t;
      for (int j = 0; j < 6; j++){
        float m = .5 * (a + b);
        vec3 q = ro + rd * m;
        if (q.y < relevo(q.xz)) b = m; else a = m;
      }
      return b;
    }
    ant = t;
    t += max(d * PASSO, .005 * t);
    if (t > 1400.) return -1.;
  }
  // Passos esgotados: só vale como chão se o raio está mesmo rente a ele.
  vec3 p = ro + rd * t;
  return t > 250. && p.y - relevo(p.xz) < .01 * t ? t : -1.;
}
float sombra(vec3 p, vec3 l){
  float s = 1., t = .5;
  for (int i = 0; i < 26; i++){
    vec3 q = p + l * t;
    float d = q.y - relevo(q.xz);
    s = min(s, 8. * d / t + .3);
    if (s < 0. || q.y > ALTO) break;
    t += max(.45 + t * .06, d * .7);
  }
  return clamp(s, 0., 1.);
}
vec3 bruma(vec3 c, vec3 rd, float t){
  vec3 ar = ceuBase(normalize(vec3(rd.x, .012, rd.z)));
  return mix(c, ar, (1. - exp(-pow(t * BRUMA, 1.2))) * .94);
}
vec3 iluminar(vec3 ro, vec3 rd, float t){
  vec3 p = ro + rd * t;
  float e = .03 + .0022 * t;
  vec3 n = normalize(vec3(fino(p.xz - vec2(e,0)) - fino(p.xz + vec2(e,0)), 2.*e,
                          fino(p.xz - vec2(0,e)) - fino(p.xz + vec2(0,e))));
  vec3 l = direcaoDaLuz();
  float vis = sombra(p + n * .1 + vec3(0., .0015 * t, 0.), l);
  float dif = max(dot(n, l), 0.) * vis * penumbra(p.xz);
  vec3 c = materia(p, n, t) * (luzAmbiente() * (.62 + .38 * n.y) + luzDireta() * dif * 1.15);
  return bruma(c, rd, t);
}
// Dois números por célula, para espalhar árvores sem padrão visível.
vec2 sorteio(vec2 c){ return vec2(hash(c + 3.7), hash(c.yx + 19.1)); }

/** Mata distante como relevo: copas que se encostam, onde cada árvore tem poucos pixels. */
float bosque(vec2 p, float densidade){
  gCopa = 0.;
  if (densidade <= 0.) return 0.;
  float h = 0.;
  p += 1.6 * vec2(ruido(p * .5), ruido(p * .5 + 40.));
  for (int g = 0; g < 2; g++){
    float lado = g == 0 ? 4.2 : 6.1;
    vec2 q = (g == 0 ? p : mat2(.8, .6, -.6, .8) * p + 21.8) / lado, c0 = floor(q - .5);
    for (int i = 0; i < 4; i++){
      vec2 c = c0 + vec2(float(i & 1), float(i >> 1)), s = sorteio(c + float(g) * 31.);
      if (hash(c + 51.3) > densidade) continue;
      vec2 d = q - c - .5 - (s - .5) * .7;
      float r2 = dot(d, d) / mix(.16, .42, s.y);
      if (r2 >= 1.) continue;
      float k = sqrt(1. - r2), topo = 2.2 + lado * (.40 * s.x + .34 * k);
      if (topo > h){ h = topo; gCopa = k; }
    }
  }
  return h + (ruido(p * 1.4) - .5) * 1.5 * smoothstep(0., .4, gCopa);
}
vec3 folhagemDistante(vec3 p){
  vec3 c = mix(vec3(.10, .17, .065), vec3(.23, .28, .095), ruido(p.xz * .21 + 3.));
  // A altura entra no sorteio, senão a frente da mata ganha riscos verticais.
  float folhas = ruido(vec2(p.x + p.z * .37, p.y * 1.2) * 1.5) * .6 + ruido(vec2(p.x - p.z * .61, p.y) * 3.3) * .4;
  return c * (.35 + 1.25 * folhas) * mix(.45, 1.1, gCopa);
}
/** Cristas com erosão: cada oitava só aparece onde a anterior já é alta. */
float serra(vec2 p, int oitavas){
  float v = 0., a = .5, w = 1.;
  for (int i = 0; i < oitavas; i++){
    float r = 1. - abs(2. * ruido(p) - 1.);
    r *= r;
    v += a * r * w;
    w = clamp(r * 1.7, 0., 1.);
    p = mat2(1.62, 1.22, -1.22, 1.62) * p + 5.1;
    a *= .5;
  }
  return v;
}
/** Relva miúda para as normais; some antes de virar chuvisco na distância. */
float relva(vec2 p){
  float perto = 1. - smoothstep(12., 62., p.y);
  return perto <= 0. ? 0. : perto * (.045 * ruido(p * vec2(11., 5.)) + .05 * ruido(p * 3.7 + 4.) + .10 * ruido(p * .8));
}
vec3 rochaENeve(vec3 p, vec3 n, float linhaDaNeve){
  float manchas = ruido(p.xz * .06) * .6 + ruido(p.xz * .23) * .4;
  vec3 rocha = mix(vec3(.25, .23, .24), vec3(.40, .36, .33), manchas);
  float neve = smoothstep(linhaDaNeve - 6., linhaDaNeve + 14., p.y + (manchas - .5) * 34.);
  neve *= smoothstep(.42, .66, n.y + (manchas - .5) * .16);
  return mix(rocha, vec3(.74, .77, .83), neve);
}
`

/**
 * Árvores avulsas, desenhadas de perfil em fileiras de profundidade irregular.
 * Espera FILAS, FILA[], solo() e plantio() (chance de haver árvore no ponto).
 */
const ARVORES = `
float solo(vec2 p);
float plantio(vec2 p);

float galho(vec2 q, vec2 a, vec2 b, float ra, float rb){
  vec2 d = b - a;
  float u = clamp(dot(q - a, d) / dot(d, d), 0., 1.);
  return length(q - a - d * u) - mix(ra, rb, u);
}
/** q com a árvore em altura 1 e origem no pé; borda é o tamanho do pixel. Devolve cor e cobertura. */
vec4 arvore(vec2 q, vec2 s, float borda, vec3 l){
  // Três portes: copa redonda, copa larga e baixa, copa alta.
  float porte = fract(s.x * 7.31);
  vec2 abre = porte < .45 ? vec2(.37, .23) : porte < .75 ? vec2(.47, .15) : vec2(.28, .29);
  vec2 meio = vec2((s.y - .5) * .08, porte < .45 ? .60 : porte < .75 ? .68 : .56);
  vec3 amb = luzAmbiente(), dir = luzDireta();
  vec4 r = vec4(0.);

  // Tronco levemente torto, que se divide em galhos.
  float torto = (s.y - .5) * .12 * q.y * (1. - q.y);
  vec2 qt = q - vec2(torto, 0.), forca = vec2(0., meio.y - abre.y * 1.25);
  float raiz = .012 * exp(-max(q.y, 0.) * 28.);
  float tr = galho(qt, vec2(0., -.05), forca, .032 + raiz, .022);
  tr = min(tr, galho(qt, forca, meio + abre * vec2(-.62, .15), .014, .004));
  tr = min(tr, galho(qt, forca, meio + abre * vec2(.66, .05), .013, .004));
  tr = min(tr, galho(qt, forca, meio + abre * vec2(.08, .55), .014, .004));
  float at = smoothstep(borda, -borda, tr);
  if (at > 0.){
    float casca = ruido(q * vec2(130., 26.) + s * 40.);
    vec3 cor = mix(vec3(.13, .10, .075), vec3(.30, .25, .19), casca);
    r = vec4(cor * (amb * .7 + dir * (.25 + .45 * smoothstep(-.02, .02, qt.x * sign(l.x)))), at);
  }

  // Copa: vários tufos, cada um com sua luz.
  float melhor = -9.;
  vec2 no = vec2(0.);
  for (int i = 0; i < 13; i++){
    float f = float(i), v = hash(vec2(f + .5, s.x * 91.));
    float a = f * 2.4 + s.y * 6.283, d = sqrt((f + .4) / 13.);
    vec2 c = meio + abre * d * vec2(cos(a), sin(a));
    float raioTufo = .115 + .080 * v;
    vec2 e = (q - c) / raioTufo;
    float k = 1. - length(e);
    if (k > melhor){ melhor = k; no = e; }
  }
  if (melhor < -.75) return r;
  vec2 qs = q + s * 17.;
  float n1 = ruido(qs * 15.), n2 = ruido(qs * 38. + 5.), n3 = ruido(qs * 92. + 9.);
  float campo = melhor + (n1 - .5) * .85 + (n2 - .5) * .75 + (n3 - .5) * .40;
  float ac = smoothstep(.02 - borda * 9., .10 + borda * 9., campo);
  if (ac <= 0.) return r;
  vec2 geral = (q - meio) / (abre + .11);
  vec3 n = normalize(vec3(mix(no, geral, .45) + (vec2(n2, n3) - .5) * 1.1, -.55));
  float luz = smoothstep(-.35, .95, dot(n, l));
  // As folhas de cima tapam as de baixo.
  float oculta = mix(.38, 1., smoothstep(-1., .7, geral.y)) * (.45 + .75 * n2 + .35 * (n3 - .5));
  float tom = hash(s * 53.);
  vec3 folha = mix(vec3(.105, .185, .060), vec3(.25, .31, .095), tom);
  folha = mix(folha, vec3(.30, .27, .09), step(.90, fract(tom * 9.7)) * .5);
  vec3 cor = folha * oculta * (amb * (.75 + .35 * geral.y) + dir * luz * 1.55);
  return vec4(mix(r.rgb, cor, ac), max(r.a, ac));
}
// Dados de uma árvore: posição, altura e sorteios. Altura 0 quando não há árvore.
vec3 muda(int fila, float cel, float lado, out vec2 s){
  float fk = float(fila);
  s = sorteio(vec2(cel, fk * 5. + 3.));
  float folga = fila == 0 ? 8. : (FILA[fila - 1] - FILA[fila]) * .9;
  vec2 pos = vec2((cel + .5 + (s.x - .5) * .85) * lado, FILA[fila] + (s.y - .5) * folga);
  return vec3(pos, mix(5.2, 9.4, hash(vec2(cel, fk) + 7.7)));
}
float espaco(int fila){ return 5.4 + FILA[fila] * .008; }
vec4 arvoredo(vec3 ro, vec3 rd, float limite){
  vec4 r = vec4(0.);
  if (rd.z <= 0.) return r;
  vec3 l = direcaoDaLuz();
  for (int k = 0; k < FILAS; k++){
    float tk = (FILA[k] - ro.z) / rd.z;
    if (tk < 0. || tk > limite * 1.2 + 6.) continue;
    float lado = espaco(k), base = floor((ro.x + rd.x * tk) / lado);
    for (int i = -1; i <= 1; i++){
      vec2 s;
      float cel = base + float(i);
      vec3 m = muda(k, cel, lado, s);
      float t = (m.y - ro.z) / rd.z;
      if (t <= 0. || t > limite) continue;
      vec3 p = ro + rd * t;
      float x = p.x - m.x;
      if (abs(x) > m.z * .74 || hash(vec2(cel, float(k)) + 91.) > plantio(m.xy)) continue;
      float y = p.y - solo(m.xy) + .15;
      if (y < -.4 || y > m.z * 1.15) continue;
      vec4 a = arvore(vec2(x, y) / m.z, s, t * .0006 / m.z, l);
      if (a.a > 0.) r = mix(r, vec4(bruma(a.rgb / max(a.a, .001) * a.a, rd, t), 1.), a.a);
    }
  }
  return r;
}
float penumbra(vec2 p){
  vec3 rumo = rumoDaSombra();
  float s = 1.;
  for (int k = 0; k < FILAS; k++){
    // As sombras vêm na direção da câmera: só fileiras mais ao fundo alcançam este ponto.
    float dz = FILA[k] - p.y;
    if (dz < -12. || dz > 14. + 9. * rumo.z) continue;
    float lado = espaco(k), base = floor((p.x + rumo.x / rumo.y * dz) / lado);
    for (int i = -2; i <= 2; i++){
      vec2 v;
      float cel = base + float(i);
      vec3 m = muda(k, cel, lado, v);
      vec2 d = (p - m.xy) / m.z;
      vec2 q = vec2(d.x * rumo.y - d.y * rumo.x, dot(d, rumo.xy));
      if (abs(q.x) > .62 || q.y < -.6 || q.y > 1.2 * rumo.z + .6) continue;
      if (hash(vec2(cel, float(k)) + 91.) > plantio(m.xy)) continue;
      // Copa projetada, esticada conforme o sol baixa, e a linha do tronco até ela.
      vec2 e = vec2(q.x / .46, (q.y - .60 * rumo.z) / (.30 * rumo.z + .32));
      float copa = smoothstep(1.35, .35, dot(e, e) + (ruido(p * 1.7) - .5) * 1.1);
      float tronco = smoothstep(.055, .02, abs(q.x)) * step(0., q.y) * step(q.y, .6 * rumo.z);
      s *= 1. - .78 * max(copa, tronco);
    }
  }
  return s;
}`

/** Laço final dos biomas sem água. */
const SECO = `
vec4 cena(vec2 px, out float molhado){
  molhado = 0.;
  vec3 rd = raio(px), ro = vec3(0., uCamera, -9.);
  float t = marchar(ro, rd, 1.);
  vec4 r = t < 0. ? vec4(0) : vec4(iluminar(ro, rd, t), 1.);
  vec4 a = arvoredo(ro, rd, t < 0. ? 1e5 : t);
  return r * (1. - a.a) + vec4(a.rgb, a.a);
}`

const PRINCIPAL = `
void main(){
  vec4 s = vec4(0);
  float m = 0.;
  for (int i = 0; i < uAmostras; i++){
    vec2 o = uAmostras == 1 ? vec2(0) : vec2(float(i & 1), float(i >> 1)) * .5 - .25;
    float a;
    s += cena(gl_FragCoord.xy + o, a);
    m += a;
  }
  cor = s / float(uAmostras); // alfa pré-multiplicado
  agua = vec4(m / float(uAmostras));
}`

const constantes = (alto: number, passo: number, bruma: number, passos: number) => `
#define ALTO ${alto.toFixed(1)}
#define PASSO ${passo.toFixed(3)}
#define BRUMA ${bruma.toFixed(5)}
#define PASSOS ${passos}
`

const MONTANHAS = `
float chao(vec2 p, int oitavas){
  float vale = -3. + 9. * ruido(p * .016 + 4.) * smoothstep(4., 90., p.y);
  float morros = 34. * ruido(p * .0085 + 11.) * smoothstep(70., 260., p.y);
  float s = serra(p * .0034 + vec2(1.7, 4.2), oitavas);
  return vale + morros + 128. * pow(s, 1.35) * smoothstep(130., 470., p.y);
}
float plantio(vec2 p){ return smoothstep(.42, .66, ruido(p * .021 + 8.)) * .85 + .05; }
float solo(vec2 p){ return chao(p, 3); }
float mata(vec2 p, float h){
  gCopa = 0.;
  if (p.y < 168. || p.y > 420.) return 0.;
  return bosque(p, smoothstep(.40, .60, ruido(p * .021 + 8.)) * smoothstep(58., 36., h));
}
float relevo(vec2 p){ float h = chao(p, 5); return h + mata(p, h); }
float fino(vec2 p){ float h = chao(p, 9); return h + mata(p, h) + relva(p); }
vec3 materia(vec3 p, vec3 n, float t){
  relevo(p.xz);
  if (gCopa > .02) return folhagemDistante(p);
  float m = ruido(p.xz * .09) * .6 + ruido(p.xz * .9) * .4;
  vec3 pasto = mix(vec3(.21, .27, .10), vec3(.38, .37, .16), m);
  float alto = smoothstep(26., 52., p.y + (m - .5) * 22.);
  alto = max(alto, smoothstep(.72, .55, n.y) * smoothstep(10., 26., p.y));
  return mix(pasto, rochaENeve(p, n, 50.), alto);
}`

/**
 * Mata tropical vista de dentro, na altura dos olhos. Não há relevo para marchar:
 * são planos em profundidade, do fundo para a frente, com troncos, folhas e samambaias.
 * As frestas entre as folhas ficam transparentes e mostram o céu de verdade.
 */
const FLORESTA = `
uniform int uAmostras;
uniform float uLado, uCamera;

#define PLANOS 9
const float FUNDO[PLANOS] = float[PLANOS](62., 47., 36., 27.5, 20.5, 15., 10.8, 7.4, 4.9);
const vec2 CLAREIRA = vec2(3., 33.);

vec2 sorteio(vec2 c){ return vec2(hash(c + 3.7), hash(c.yx + 19.1)); }
float camadas(vec2 p){ return ruido(p) * .55 + ruido(p * 2.3 + 7.) * .30 + ruido(p * 5.1 + 3.) * .15; }
float clareira(vec2 p){ vec2 d = (p - CLAREIRA) / vec2(8., 11.); return exp(-dot(d, d)); }
float chao(vec2 p){ return .55 * ruido(p * .13 + 2.) - .25 + min(.010 * max(abs(p.x) - 2., 0.) * abs(p.x) / (1. + p.y * .06), .55) * smoothstep(60., 25., p.y); }

// Folhas inteiras, cada uma com posição, giro e tom próprios.
// Devolve cobertura, tom e quanto a folha está de frente para a luz.
vec3 folhagem(vec2 p, float lado, float semente, float limiar, float fino, float nivel){
  vec3 r = vec3(0.);
  for (int g = 0; g < 3; g++){
    vec2 q = (g == 0 ? p : g == 1 ? mat2(.8, .6, -.6, .8) * p + 5.3 : mat2(.28, -.96, .96, .28) * p + 11.7) / lado;
    vec2 c0 = floor(q - .5);
    for (int i = 0; i < 4; i++){
      vec2 c = c0 + vec2(float(i & 1), float(i >> 1));
      vec2 s = sorteio(c + semente * 17. + float(g) * 41.);
      vec2 centro = c + .5 + (s - .5) * .7;
      // Quem decide se a folha existe é o galho em que ela está.
      if (camadas(centro * lado * .8 + semente * 9.) + nivel + (s.x - .5) * .07 < limiar) continue;
      float a = s.y * 6.283;
      vec2 d = q - centro;
      d = vec2(d.x * cos(a) + d.y * sin(a), d.y * cos(a) - d.x * sin(a));
      float u = d.x / .78 + .5;
      if (u < 0. || u > 1.) continue;
      float larg = fino * sin(3.1416 * pow(u, .75));
      float dentro = smoothstep(larg, larg * .7, abs(d.y));
      if (dentro > .4){
        float tom = hash(c + 9.1 + semente);
        r = vec3(max(r.x, dentro), tom, .80 + .20 * sign(d.y) * (tom - .3) + .12 * smoothstep(.04, .0, abs(d.y)));
      }
    }
  }
  return r;
}

// Tufo de frondes arqueadas, com folíolos em pente. A origem é o pé da planta.
vec2 samambaia(vec2 q, float semente, float tam){
  if (abs(q.x) > tam * 1.15 || q.y < -.5 || q.y > tam * 1.1) return vec2(0.);
  vec2 r = vec2(0.);
  for (int i = 0; i < 11; i++){
    float f = float(i), v = hash(vec2(f + .5, semente * 91.));
    // Sem frondes a prumo: de perfil elas virariam um borrão.
    float ang = mix(.22, 1.12, fract((f + v) * .37));
    if (i % 2 == 1) ang = 3.1416 - ang;
    float comp = tam * mix(.75, 1.1, v), cx = cos(ang);
    float dir = cx < 0. ? -1. : 1., alcance = max(abs(cx), .18) * comp;
    float u = q.x * dir / alcance;
    if (u < 0. || u > 1.) continue;
    float ny = comp * sin(ang) * u * (1.75 - u) * .95 - comp * .42 * u * u * abs(cx);
    float inclina = comp * (sin(ang) * (1.75 - 2. * u) * .95 - .84 * u * abs(cx)) / alcance;
    float dy = (q.y - ny) / sqrt(1. + inclina * inclina);
    float larg = tam * .17 * pow(1. - u, .7) * smoothstep(0., .18, u);
    float n = 26., w = u * n - abs(dy) / tam * n * .55;
    float pente = abs(fract(w) - .5) * 2.;
    float foliolo = step(abs(dy), larg) * smoothstep(1., .72, pente + .35 * abs(dy) / max(larg, .001));
    foliolo = max(foliolo, smoothstep(.016, .006, abs(dy)));
    if (foliolo > .35) r = vec2(max(r.x, foliolo), .55 + .5 * v + .25 * step(0., dy) - .3 * (1. - u));
  }
  return r;
}

// Troncos de cada plano; o chão usa os mesmos para saber de onde vêm as sombras.
bool tronco(int k, float n, out float cx, out float grosso, out vec2 s){
  float z = FUNDO[k];
  vec2 cel = vec2(n, float(k) * 7. + 2.);
  s = sorteio(cel);
  cx = (n + .5 + (s.x - .5) * .7) * (2.5 + z * .035);
  float livre = exp(-pow((cx - z * .09) / (1.0 + z * .07), 2.)) + clareira(vec2(cx, z));
  grosso = mix(.085, .40, s.y * s.y * s.y) * (z < 6. ? .8 : 1.);
  return hash(cel + 77.) <= .74 - livre * 1.1;
}
float sombraDosTroncos(vec2 p){
  vec3 rumo = rumoDaSombra();
  float s = 1., alcance = 7. * rumo.z;
  for (int k = 0; k < PLANOS; k++){
    float dz = FUNDO[k] - p.y;
    if (dz < 0. || dz > alcance) continue;
    float x = p.x + rumo.x / rumo.y * dz, base = floor(x / (2.5 + FUNDO[k] * .035));
    for (int i = -1; i <= 1; i++){
      float cx, grosso; vec2 v;
      if (!tronco(k, base + float(i), cx, grosso, v)) continue;
      // A borda amolece longe do tronco, como numa sombra de verdade.
      float mole = .03 + dz * .018;
      float faixa = smoothstep(grosso + mole, grosso - mole, abs(cx - x) * -rumo.y);
      s *= 1. - .75 * faixa * smoothstep(alcance, alcance * .4, dz);
    }
  }
  return s;
}
vec4 cena(vec2 px, out float feixe){
  vec3 rd = raio(px);
  vec2 d = rd.xy / rd.z;
  vec2 sol = vec2(uAstro.x / uAstro.z, min(uAstro.y / uAstro.z, .62));
  float ladoDoSol = sign(sol.x - d.x);
  // Claridade que vem do sol e da clareira, e que o ar úmido espalha.
  float perto = exp(-length((d - sol) * vec2(1., .8)) * 2.6);
  float aberto = exp(-dot((d - vec2(.09, -.01)) / vec2(.26, .17), (d - vec2(.09, -.01)) / vec2(.26, .17)));
  vec3 amb = luzAmbiente() * mix(1.12, 1.6, uNoite), dir = luzDireta();
  vec3 ar = amb * vec3(.30, .40, .27) + dir * vec3(.62, .68, .34) * (.16 + .70 * aberto + .50 * perto);

  // Fundo: ar claro entre os troncos distantes, que abre para o céu lá em cima.
  float opaco = 1. - smoothstep(.10, .24, d.y + (camadas(d * 9.) - .5) * .16);
  vec4 r = vec4(ar, 1.) * opaco;
  float prof = 70.;

  float tChao = d.y < 0. ? uCamera / -d.y : 1e5;
  if (tChao < 64.){
    vec2 p = vec2(d.x * tChao, tChao);
    tChao = max((uCamera - chao(p)) / -d.y, .5);
    p = vec2(d.x * tChao, tChao);
    float m = camadas(p * .55), miudo = ruido(p * 7.) * .5 + ruido(p * 17.) * .5;
    vec3 c = mix(vec3(.24, .165, .095), vec3(.13, .19, .065), smoothstep(.40, .58, m));
    c *= .55 + .9 * miudo;
    // Folhas caídas, só onde dá para distinguir.
    if (tChao < 17.){
      vec3 f = folhagem(p * vec2(1., .8), .17, 3., .40, .20, 0.);
      vec3 seca = mix(vec3(.25, .15, .065), vec3(.36, .27, .11), f.y);
      c = mix(c, seca * f.z, f.x * .8 * smoothstep(17., 9., tChao));
    }
    float cl = clareira(p);
    // A luz chega ao chão em manchas, do tamanho das frestas da copa.
    // As frestas ficam no alto: conforme o sol anda, as manchas correm pelo chão.
    vec3 rumo = rumoDaSombra();
    vec2 f = p - rumo.xy * rumo.z * 5.;
    float manchas = smoothstep(.53, .66, ruido(f * vec2(1.5, .8) + 4.) * .5 + ruido(f * vec2(3.7, 2.2)) * .3 + ruido(f * .35 + 8.) * .2) * .85 + .1;
    float escuro = sombraDosTroncos(p);
    manchas *= escuro;
    vec3 luz = amb * .85 + dir * (.05 + manchas * 1.15 + cl * 1.3 * escuro);
    c = mix(c, c * vec3(.9, 1.35, .7), cl);
    r = vec4(mix(c * luz, ar, 1. - exp(-tChao * .021)), 1.);
    prof = tChao;
  }

  for (int k = 0; k < PLANOS; k++){
    float z = FUNDO[k], fk = float(k);
    // Pé das plantas irregular, para o plano não terminar numa linha reta.
    if (z * (.80 + .20 * ruido(vec2(d.x * 26., fk * 3.))) > tChao) continue;
    vec2 p = vec2(d.x * z, uCamera + d.y * z);
    float g = chao(vec2(p.x, z)), h = p.y - g, borda = z * .0011;
    float cl = clareira(vec2(p.x, z));
    // Trilha livre no meio, para a vista não ficar fechada.
    float trilha = exp(-pow((p.x - z * .09) / (1.1 + z * .085), 2.));
    vec3 c = vec3(0.);
    float a = 0.;
    float mancha = smoothstep(.50, .74, ruido((p + sol * 5.) * vec2(.9, .55) + fk * 13.));
    float claro = mancha * .55 + perto * .75 + cl * .6;

    // Troncos.
    float passo = 2.5 + z * .035;
    float base = floor(p.x / passo);
    for (int i = -1; i <= 1; i++){
      float cx, grosso; vec2 s;
      if (!tronco(k, base + float(i), cx, grosso, s)) continue;
      cx += (s.x - .5) * .09 * h + grosso * .5 * sin(h * .55 + s.y * 30.);
      float meia = grosso * (1. - .018 * h);
      // Sapopemas: raízes que se abrem em abas junto do chão.
      meia += grosso * (1.1 + .9 * s.x) * exp(-max(h, 0.) * 1.9 / (.5 + grosso * 3.)) * step(.13, grosso);
      float e = (p.x - cx) / meia;
      float dentro = smoothstep(1. + borda / meia, 1. - borda / meia, abs(e)) * step(-.06 - .3 * ruido(vec2(p.x * 9., fk)), h);
      if (dentro <= 0.) continue;
      e = clamp(e, -1., 1.);
      float volta = asin(e);
      float casca = ruido(vec2(volta * 3.5 + s.x * 50., h * 1.3)) * .5 + ruido(vec2(volta * 10. + s.y * 50., h * 4.5)) * .5;
      vec3 cor = mix(vec3(.13, .105, .08), vec3(.38, .33, .265), casca);
      float musgo = smoothstep(.45, .7, ruido(vec2(volta * 1.6 + s.x * 9., h * .7)) + .22 * exp(-h * .5));
      cor = mix(cor, vec3(.10, .155, .05) * (.6 + .8 * casca), musgo * .75);
      float frente = sqrt(1. - e * e);
      float contra = pow(max(e * ladoDoSol, 0.), 2.5);
      vec3 luz = amb * (.38 + .50 * frente) + dir * (contra * (.40 + .9 * claro) + mancha * frente * .38 + cl * .35);
      c = mix(c, cor * luz, dentro);
      a = max(a, dentro);
    }
    // Cipós.
    if (z < 40. && h > .4){
      float w = 4.4, n = floor(p.x / w);
      vec2 s = sorteio(vec2(n, fk + 31.));
      float x = (n + .3 + .4 * s.x) * w + .35 * sin(h * .42 + s.y * 6.) + .06 * sin(h * 2.3 + s.x * 9.);
      float dentro = smoothstep(.030 + borda, .030, abs(p.x - x)) * step(.35, s.y) * smoothstep(.5 + 2.5 * s.x, .9 + 2.5 * s.x, h);
      c = mix(c, vec3(.13, .115, .07) * (amb * .5 + dir * claro * .6), dentro);
      a = max(a, dentro);
    }
    // Vegetação baixa.
    float moita = .25 + 2.7 * pow(camadas(vec2(p.x * .42, fk * 5.3)), 1.6) * (1. - .85 * trilha) * (1. - .7 * cl) * smoothstep(5., 13., z);
    vec3 verde = mix(vec3(.060, .125, .040), vec3(.17, .25, .060), hash(vec2(fk, 4.)));
    if (z > 7. && h < moita + .5 && h > -.5){
      vec3 f = folhagem(p, z < 25. ? .20 + z * .006 : .42, fk + 50., .50, .25, clamp((moita - h) * .5, -.4, .2) - .06);
      vec3 alb = mix(verde, vec3(.21, .29, .075), f.y * .6);
      vec3 luz = amb * (.65 + .75 * smoothstep(0., moita, h)) + dir * claro * f.z * smoothstep(-.1, moita, h);
      c = mix(c, alb * f.z * luz * 1.25, f.x);
      a = max(a, f.x);
    }
    if (z < 22.){
      float w = 1.9 + z * .05, n = floor(p.x / w - .5);
      for (int i = 0; i < 2; i++){
        vec2 cel = vec2(n + float(i), fk * 3. + 11.), s = sorteio(cel);
        float cx = (cel.x + .5 + (s.x - .5) * .6) * w;
        float meio = exp(-pow((cx - z * .09) / (.8 + z * .07), 2.));
        if (hash(cel + 5.) > .82 - meio) continue;
        vec2 f = samambaia(vec2(p.x - cx, p.y - chao(vec2(cx, z)) + .05), s.y, mix(.9, 1.7, s.y));
        vec3 luz = amb * .9 + dir * (claro * 1.1 + .08);
        c = mix(c, mix(vec3(.080, .170, .045), vec3(.20, .30, .075), s.x) * f.y * luz * 1.35, f.x);
        a = max(a, f.x);
      }
    }
    // Copa: desce em galhos irregulares e fecha para o alto, com frestas.
    float pe = 2.7 + z * .125 + 3.2 * (ruido(vec2(p.x * .23, fk * 3.7)) - .5) + 2.6 * cl + 1.1 * trilha;
    if (h > pe - 1.6){
      float nivel = clamp((h - pe) * .22, -.4, .13);
      vec3 f = folhagem(p, .17 + min(z, 40.) * .0085, fk, .50, .25, nivel);
      // Contra a luz, a folha acende por dentro em verde-amarelado.
      vec3 sombra = mix(vec3(.050, .105, .035), vec3(.12, .19, .055), f.y) * amb;
      vec3 acesa = mix(vec3(.17, .28, .045), vec3(.46, .50, .10), f.y) * dir;
      c = mix(c, (sombra * 1.65 + acesa * claro * (.45 + .5 * f.y)) * f.z * 1.2, f.x);
      a = max(a, f.x);
    }
    if (a <= 0.) continue;
    c = mix(c, ar, (1. - exp(-pow(z * .027, 1.25))) * .93);
    r = mix(r, vec4(c, 1.), a);
    prof = mix(prof, z, a);
  }
  // Quanto ar iluminado há entre o olho e este ponto: é onde os feixes aparecem.
  feixe = 1. - exp(-prof * .045);
  return r;
}`

const CAMPOS = `
float colina(vec2 p){
  float h = -3. + 13. * ruido(p * .0165 + 6.2) * smoothstep(0., 80., p.y);
  h += 40. * ruido(p * .0062 + 1.4) * smoothstep(70., 330., p.y);
  return h + 34. * ruido(p * .0031 + 9.) * smoothstep(300., 800., p.y);
}
// Bosques e renques, com árvores soltas entre eles.
float plantio(vec2 p){ return smoothstep(.56, .70, ruido(p * .017 + 3.)) * .9 + .07; }
float solo(vec2 p){ return colina(p); }
float arvores(vec2 p){
  gCopa = 0.;
  if (p.y < 230. || p.y > 700.) return 0.;
  return bosque(p, smoothstep(.56, .68, ruido(p * .017 + 3.)) * .95 + .02);
}
float relevo(vec2 p){ return colina(p) + arvores(p); }
float fino(vec2 p){
  return relevo(p) + (gCopa > 0. ? 0. : relva(p));
}
vec3 materia(vec3 p, vec3 n, float t){
  relevo(p.xz);
  if (gCopa > .02) return folhagemDistante(p);
  // Talhões: a cor muda por campo, com bordas suaves.
  float a = ruido(p.xz * .016 + 12.), b = ruido(p.xz * .028 + 31.);
  vec3 c = mix(vec3(.25, .37, .11), vec3(.40, .45, .15), smoothstep(.3, .7, a));
  c = mix(c, vec3(.58, .49, .20), smoothstep(.56, .66, b) * .85 * smoothstep(50., 90., p.z));
  float fio = ruido(p.xz * vec2(9., 3.)) * .5 + ruido(p.xz * vec2(2.3, .8)) * .5;
  c *= mix(1., .72 + .5 * fio, exp(-t * .012));
  // Flores perto da câmera, em manchas.
  vec2 g = p.xz * 3.2;
  float flor = step(.80, hash(floor(g))) * smoothstep(.46, .2, length(fract(g) - .5));
  flor *= smoothstep(.42, .62, ruido(p.xz * .13 + 2.)) * exp(-t * .014);
  vec3 petala = hash(floor(g) + 9.) > .5 ? vec3(.86, .74, .30) : vec3(.80, .72, .84);
  return mix(c, petala, flor);
}`

const LAGO = `
float chao(vec2 p, int oitavas){
  float margem = 128. + 46. * (ruido(vec2(p.x * .012, 3.)) - .5) + 10. * ruido(p * .06);
  float h = -3. + smoothstep(margem - 14., margem + 60., p.y) * 14.;
  // Braços de terra que entram pelos lados.
  float lado = smoothstep(26., 74., abs(p.x + 6.) - p.y * .16 + 22. * ruido(p * .022 + 2.));
  h = max(h, -3. + 13. * lado * smoothstep(20., 70., p.y));
  float s = serra(p * .0037 + vec2(8.3, 2.1), oitavas);
  h += 122. * pow(s, 1.4) * smoothstep(margem + 20., 470., p.y);
  // Um pouco de margem no canto, junto da câmera.
  float canto = (p.x * .9 + 4. - p.y * .42) + 4. * ruido(p * .2);
  return max(h, -1.6 + 2.6 * smoothstep(1., 9., canto) * smoothstep(40., 20., p.y));
}
float plantio(vec2 p){
  float h = chao(p, 2);
  return smoothstep(.5, 1.5, h) * (.35 + .65 * smoothstep(.35, .6, ruido(p * .03)));
}
float solo(vec2 p){ return chao(p, 3); }
float mata(vec2 p, float h){
  gCopa = 0.;
  if (h < 1.5 || p.y < 150. || p.y > 380.) return 0.;
  return bosque(p, smoothstep(1.5, 5., h) * smoothstep(56., 34., h));
}
float relevo(vec2 p){ float h = chao(p, 5); return h + mata(p, h); }
float fino(vec2 p){ float h = chao(p, 8); return h + mata(p, h) + relva(p); }
vec3 materia(vec3 p, vec3 n, float t){
  relevo(p.xz);
  if (gCopa > .02) return folhagemDistante(p);
  float m = ruido(p.xz * .11) * .5 + ruido(p.xz * 1.6) * .5;
  vec3 pasto = mix(vec3(.20, .25, .10), vec3(.37, .36, .17), m);
  pasto = mix(vec3(.30, .27, .23), pasto, smoothstep(.1, .9, p.y + m * .5));
  float alto = smoothstep(24., 48., p.y + (m - .5) * 20.);
  return mix(pasto, rochaENeve(p, n, 48.), alto);
}
vec4 cena(vec2 px, out float molhado){
  molhado = 0.;
  vec3 rd = raio(px), ro = vec3(0., uCamera, -9.);
  float t = marchar(ro, rd, 1.);
  float tAgua = rd.y < 0. ? -ro.y / rd.y : 1e6;
  if (tAgua < (t < 0. ? 1e5 : t)){
    molhado = 1.;
    vec3 p = ro + rd * tAgua, rr = vec3(rd.x, -rd.y, rd.z);
    float tr = marchar(p, rr, .4);
    vec3 reflexo = tr < 0. ? ceuBase(rr) : iluminar(p, rr, tr);
    vec4 ar = arvoredo(p, rr, tr < 0. ? 1e5 : tr);
    reflexo = mix(reflexo, ar.rgb / max(ar.a, .001), ar.a);
    float fresnel = .28 + .72 * pow(1. - rr.y, 5.);
    vec3 fundo = vec3(.05, .15, .17) * (luzAmbiente() + luzDireta() * .5);
    vec3 c = bruma(mix(fundo, reflexo * .94, fresnel), rd, tAgua * .7);
    vec4 a = arvoredo(ro, rd, tAgua);
    molhado = 1. - a.a;
    return vec4(c * (1. - a.a) + a.rgb, 1.);
  }
  vec4 r = t < 0. ? vec4(0) : vec4(iluminar(ro, rd, t), 1.);
  vec4 a = arvoredo(ro, rd, t < 0. ? 1e5 : t);
  return r * (1. - a.a) + vec4(a.rgb, a.a);
}`

/** Linha da praia, usada pelo relevo e pelo mar em movimento. Positivo é mar adentro. */
export const COSTA = `
float costa(vec2 p){
  return (p.y - 24.) * .5 + (p.x + 3.) * .82 + 7. * (ruido(p * .035 + 4.) - .5);
}`

const PRAIA = COSTA + `
float falesia(vec2 p, int oitavas){
  // Pontal ao fundo, à esquerda, que desce para o mar.
  float m = smoothstep(-20., -210., p.x + p.y * .06) * smoothstep(210., 330., p.y) * smoothstep(720., 520., p.y);
  return -4. + m * (34. + 62. * serra(p * .011 + 2., oitavas));
}
float areia(vec2 p){
  float d = costa(p);
  float h = .035 * max(-d, 0.);
  // Dunas baixas com restinga, atrás da faixa de areia.
  return h + 3.4 * smoothstep(9., 26., -d) * (.45 + .75 * ruido(p * .11));
}
float relevo(vec2 p){ return p.y > 180. ? falesia(p, 4) : areia(p); }
float fino(vec2 p){
  if (p.y > 180.) return falesia(p, 7);
  float seco = smoothstep(3., 9., -costa(p));
  return areia(p) + seco * (.03 * ruido(p * 2.2) + .022 * ruido(p * vec2(7., 4.)));
}
vec3 materia(vec3 p, vec3 n, float t){
  float m = ruido(p.xz * .13), g = ruido(p.xz * 1.9);
  if (p.z > 180.) return mix(vec3(.34, .28, .22), vec3(.17, .25, .11), smoothstep(.45, .75, n.y + (m - .5) * .3));
  float d = costa(p.xz);
  vec3 c = vec3(.66, .57, .43) * (.92 + .12 * g);
  c = mix(c, vec3(.42, .35, .28), smoothstep(-5.5, -1.5, d));
  float mato = smoothstep(.50, .66, m * .6 + g * .4) * smoothstep(13., 19., -d);
  return mix(c, vec3(.24, .30, .13) * (.7 + .5 * g), mato);
}
vec4 cena(vec2 px, out float molhado){
  molhado = 0.;
  vec3 rd = raio(px), ro = vec3(0., uCamera, -9.);
  float t = marchar(ro, rd, 1.);
  float tAgua = rd.y < 0. ? -ro.y / rd.y : -1.;
  vec3 alvo = ro + rd * t;
  if (t > 0. && alvo.z > 180. && falesia(alvo.xz, 4) > 0. && (tAgua < 0. || t < tAgua)) return vec4(iluminar(ro, rd, t), 1.);
  if (tAgua < 0.) return vec4(0);
  // O mar em si é desenhado a cada quadro, por cima desta areia.
  molhado = 1.;
  if (t < 0. || t > tAgua) t = tAgua;
  return vec4(iluminar(ro, rd, t), 1.);
}`

/** Distância das fileiras de árvores, da mais funda para a mais próxima. */
const filas = (...z: number[]) => `
#define FILAS ${z.length}
const float FILA[FILAS] = float[FILAS](${z.map((v) => v.toFixed(1)).join(', ')});
`

const montar = (relevo: string, constantesDoBioma: string, final = SECO) =>
  constantesDoBioma + BASE + relevo + final + PRINCIPAL

export const PAISAGENS = {
  montanhas: montar(ARVORES + MONTANHAS, filas(168, 150, 133, 118, 104, 92, 81, 71, 62, 53, 45, 37) + constantes(150, 0.42, 0.0017, 240)),
  floresta: FLORESTA + PRINCIPAL,
  campos: montar(ARVORES + CAMPOS, filas(228, 206, 185, 166, 148, 131, 116, 102, 89, 76, 63, 50) + constantes(76, 0.38, 0.0021, 240)),
  lago: montar(ARVORES + LAGO, filas(190, 178, 167, 157, 148, 139, 130, 119, 106, 92, 78, 64) + constantes(140, 0.4, 0.0016, 220), ''),
  praia: montar(PRAIA + 'float penumbra(vec2 p){ return 1.; }', constantes(100, 0.5, 0.0019, 200), ''),
}

export type Bioma = 'deserto' | keyof typeof PAISAGENS

/** Ordem da tela de opções. `agua`: 0 seco, 1 espelho d'água, 2 mar com ondas, 3 feixes de luz na mata.
 * `rascunho`: resolução durante o arrasto (padrão 0.5), menor onde o cálculo pesa. */
export const BIOMAS: { id: Bioma; nome: string; camera: number; agua: number; rascunho?: number }[] = [
  { id: 'deserto', nome: 'Deserto', camera: 10.2, agua: 0 },
  { id: 'montanhas', nome: 'Montanhas', camera: 12, agua: 0, rascunho: 0.42 },
  { id: 'floresta', nome: 'Floresta', camera: 1.75, agua: 3 },
  { id: 'lago', nome: 'Lago', camera: 7, agua: 1, rascunho: 0.35 },
  { id: 'praia', nome: 'Praia', camera: 8, agua: 2 },
  { id: 'campos', nome: 'Campos', camera: 11, agua: 0 },
]
