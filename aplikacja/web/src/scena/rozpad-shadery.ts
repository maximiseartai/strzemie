import { zKropka } from '@strzemie/silnik/zapis';

/**
 * Belka, która pękła, na karcie graficznej. Geometria jest stała: każdy wierzchołek zna swoje miejsce w prostej belce i numer części,
 * a w każdej klatce zmienia się tylko kilkanaście liczb. Skąd biorą się te liczby: research/15-animacja-zniszczenia.md, rozdział 3.
 */

/** Na ile części może się rozpaść belka. Przęsło pęka najwyżej w środku i przy podporach, a do tego dochodzi najwyżej osiem przegubów. */
export const NAJWIECEJ_CZESCI = 24;
/** Próbek wygięcia na długości belki, osobno dla każdej części. */
export const PROBKI_CZESCI = 256;

/** Ruch części i wszystko, co na nich leży. Dołączone do każdego shadera wierzchołków, bo obciążenia i podpory są te same co przed pęknięciem. */
export const RUCH = /* glsl */ `
uniform highp sampler2D uKsztalt; /* wygięcie części: ugięcie m, pochylenie, skręcenie rad */
uniform vec4 uPoza[${NAJWIECEJ_CZESCI}];   /* dx, dy, obrót, skręcenie */
uniform vec4 uSrodek[${NAJWIECEJ_CZESCI}]; /* środek masy x i y, jaka część wygięcia jeszcze została, czy ciężar jeszcze leży */
uniform float uGranice[${NAJWIECEJ_CZESCI}]; /* x na górnej krawędzi, od którego zaczyna się część */
uniform float uRozpad; /* 1 od chwili pęknięcia */
uniform vec2 uPodpory[8]; /* x podpory i jak nisko jest teraz jej wierzch, m */

vec4 ksztaltCzesci(int i, float x) {
  float u = clamp(x / uL, 0.0, 1.0) * ${zKropka(PROBKI_CZESCI - 1)};
  int k = min(int(u), ${PROBKI_CZESCI - 2});
  return mix(texelFetch(uKsztalt, ivec2(k, i), 0), texelFetch(uKsztalt, ivec2(k + 1, i), 0), u - float(k));
}

/* Punkt prostej belki po ruchu części i. Najpierw skręcenie, potem wygięcie, na końcu położenie sztywnej części. */
vec3 ruszony(int i, vec3 p, inout vec3 n) {
  vec4 k = ksztaltCzesci(i, p.x) * uSrodek[i].z;
  float a = k.z + uPoza[i].w;
  vec2 r = przekrec(vec2(p.y - uYc, p.z), a);
  n.yz = przekrec(n.yz, a);
  vec3 q = vec3(p.x + k.y * r.x, uYc + r.x - k.x, r.y);
  n = vec3(n.x + k.y * n.y, n.y - k.y * n.x, n.z);
  float c = cos(uPoza[i].z), s = sin(uPoza[i].z);
  vec2 d = q.xy - uSrodek[i].xy;
  n = vec3(c * n.x - s * n.y, s * n.x + c * n.y, n.z);
  return vec3(uSrodek[i].xy + uPoza[i].xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y), q.z);
}

int czescPod(float x) {
  int i = 0;
  for (int k = 1; k < ${NAJWIECEJ_CZESCI}; k++) if (x >= uGranice[k]) i = k;
  return i;
}

/* Tuż przy pęknięciu ciężar leży na obu częściach, dopóki się nie rozejdą. */
vec3 naDwoch(vec3 tu, vec3 obok, float odGranicy) {
  float e = 0.08 * uH;
  return mix(tu, obok, max(0.5 - 0.5 * odGranicy / e, 0.0) * (1.0 - smoothstep(0.1 * uH, 0.35 * uH, distance(tu, obok))));
}

/* Gdzie jest teraz miejsce belki, do którego przyczepione jest obciążenie. */
vec3 zaczepiony(vec3 p) {
  if (uRozpad < 0.5) return odksztalc(p);
  int i = czescPod(p.x);
  vec3 n = vec3(0.0), tu = ruszony(i, p, n);
  if (i > 0) tu = naDwoch(tu, ruszony(i - 1, p, n), p.x - uGranice[i]);
  if (i < ${NAJWIECEJ_CZESCI - 1} && uGranice[i + 1] < uL) tu = naDwoch(tu, ruszony(i + 1, p, n), uGranice[i + 1] - p.x);
  return tu;
}

float trzymaSie(float x) { return uRozpad < 0.5 ? 1.0 : uSrodek[czescPod(x)].w; }

float opadla(float x) {
  for (int k = 0; k < 8; k++) if (abs(uPodpory[k].x - x) < 1e-3) return uPodpory[k].y;
  return 0.0;
}

/* Blacha, sworzeń albo rolka przykręcone do części belki: jadą z nią i obracają się razem z nią. */
vec3 przykreconePoPeknieciu(vec3 p, float x, inout vec3 n) { return ruszony(czescPod(x), p, n); }

/* Podpora stoi, a sprężysta i łyżwa jadą razem z belką. Płyta przesuwa się razem ze spodem belki, a gdy belka pękła, przechyla się razem z końcem, który na niej został. */
vec3 podSpodem(vec3 p, float x, bool stoi) {
  if (uRozpad < 0.5) {
    vec4 a = pole(0, x);
    return p - uSkala * vec3(stoi ? 0.0 : a.y * uYc, a.x, 0.0);
  }
  float w = opadla(x);
  if (stoi) return p - vec3(0.0, w, 0.0);
  int i = czescPod(x);
  vec3 n = vec3(0.0);
  float spadla = abs(ruszony(i, vec3(x, 0.0, 0.0), n).y + w);
  float a = clamp(uPoza[i].z, -0.35, 0.35) * (1.0 - smoothstep(0.1 * uH, 0.3 * uH, spadla));
  float c = cos(a), s = sin(a);
  vec2 d = vec2(p.x - x, p.y);
  return vec3(x + c * d.x - s * d.y, s * d.x + c * d.y - w, p.z);
}
`;

const WYJSCIE = '#include <colorspace_fragment>';

export const BETON_ROZPADU_V = /* glsl */ `
attribute float aCzesc, aPrzelom;
varying vec3 vMat, vN, vNm, vSwiat;
varying float vPrzelom;
void main() {
  vMat = position;
  vNm = normal;
  vPrzelom = aPrzelom;
  vN = normal;
#ifdef LUZNY
  vSwiat = (modelMatrix * vec4(position, 1.0)).xyz;
  vN = mat3(modelMatrix) * normal;
#else
  vSwiat = ruszony(int(aCzesc + 0.5), position, vN);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

export const BETON_ROZPADU_F = /* glsl */ `
uniform vec3 uBeton;
uniform float uZiarno;
varying vec3 vMat, vN, vNm, vSwiat;
varying float vPrzelom;

/* Przecięte ziarna kruszywa na przełomie: jaśniejsze i ciemniejsze kamienie w szarej zaprawie. */
vec3 kamienie(vec2 p, vec3 zaprawa) {
  vec2 g = p / (1.5 * uZiarno), i = floor(g), f = g - i;
  float naj = 9.0, barwa = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), k = vec2(hasz(i + o), hasz(i + o + 17.3));
    float r = 0.22 + 0.26 * hasz(i + o + 5.1);
    float d = length((o + k - f) * vec2(1.0, 0.8 + 0.5 * k.x)) - r;
    if (d < naj) { naj = d; barwa = hasz(i + o + 9.7); }
  }
  float px = fwidth(g.x) + fwidth(g.y);
  vec3 kamien = zaprawa * mix(vec3(0.72, 0.70, 0.66), vec3(1.12, 1.09, 1.03), barwa);
  return mix(kamien, zaprawa * (0.86 + 0.14 * smoothstep(0.0, 0.25, naj)), smoothstep(-px, px, naj));
}

void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 kolor = uBeton * faktura(vec2(vMat.x + vMat.z, vMat.y + vMat.z * 0.7));
  if (vPrzelom > 0.5) {
    vec3 k = abs(vNm);
    kolor = kamienie(k.x > k.y && k.x > k.z ? vMat.zy : k.y > k.z ? vMat.xz : vMat.xy, uBeton * 0.72);
  }
  gl_FragColor = vec4(oswietl(kolor, n, normalize(cameraPosition - vSwiat), 0.0, 1.0), 1.0);
  ${WYJSCIE}
}`;

export const LINIE_ROZPADU_V = /* glsl */ `
attribute float aCzesc;
varying float vX;
void main() {
  vec3 n = vec3(0.0);
  vX = position.x;
  vec3 swiat = ruszony(int(aCzesc + 0.5), position, n);
  gl_Position = projectionMatrix * viewMatrix * vec4(swiat + normalize(cameraPosition - swiat) * 0.003, 1.0);
}`;

/**
 * Rysa, która niszczy belkę. Zanim się otworzy, jest tak gruba jak najszersza rysa obok, bo to na nią trzeba patrzeć. Gdy widać już szparę,
 * wstęga cieńczeje do zwykłej krawędzi, żeby przełom nie miał komiksowego obrysu.
 */
export const PEKNIECIE_V = /* glsl */ `
attribute float aCzesc;
attribute vec4 aWstega; /* kierunek rysy i bok wstęgi */
attribute float aObok;  /* część po drugiej stronie rysy */
uniform vec2 uEkran;
varying float vBok, vPol;
void main() {
  int i = int(aCzesc + 0.5);
  vec3 n = vec3(0.0), dalej = aWstega.xyz;
  vec3 swiat = ruszony(i, position, n);
  float szpara = distance(swiat, ruszony(int(aObok + 0.5), position, n));
  ruszony(i, position, dalej);
  swiat += normalize(cameraPosition - swiat) * 0.004;
  mat4 m = projectionMatrix * viewMatrix;
  vec4 a = m * vec4(swiat, 1.0), b = m * vec4(swiat + normalize(dalej) * 0.02, 1.0);
  vec2 kierunek = normalize((b.xy / b.w - a.xy / a.w) * uEkran + 1e-6);
  float naMetr = 0.5 * projectionMatrix[1][1] * uEkran.y / a.w;
  /* Na małym obrazie belka ma kilkadziesiąt pikseli wysokości, więc rysa też jest cieńsza. */
  vPol = mix(mix(0.8, 1.25, smoothstep(17.0, 108.0, naMetr)), 0.5, smoothstep(1.0, 5.0, szpara * naMetr));
  vBok = aWstega.w * (vPol + 1.0);
  a.xy += vec2(-kierunek.y, kierunek.x) * vBok * 2.0 / uEkran * a.w;
  gl_Position = a;
}`;

export const PEKNIECIE_F = /* glsl */ `
uniform vec3 uRysa;
varying float vBok, vPol;
void main() {
  gl_FragColor = vec4(uRysa, 0.75 * (1.0 - smoothstep(vPol - 0.5, vPol + 0.5, abs(vBok))));
  ${WYJSCIE}
}`;

/** Cień kawałka na podłodze, tam gdzie kawałek naprawdę jest. Oś y płaskiego kwadratu niesie trzy liczby: rozmycie i połowy boków. */
export const CIEN_KAWALKA_V = /* glsl */ `
varying vec2 vP;
varying vec4 vC; /* rozmycie, połowy boków, siła */
uniform float uPodloga;
void main() {
  vC = vec4(modelMatrix[1].xyz, modelMatrix[3].y);
  vP = position.xz * vec2(modelMatrix[0].x, modelMatrix[2].z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP.x + modelMatrix[3].x, uPodloga, vP.y + modelMatrix[3].z, 1.0);
}`;

export const CIEN_KAWALKA_F = /* glsl */ `
uniform vec3 uCien;
varying vec2 vP;
varying vec4 vC;
float krawedz(float d) { return 0.5 + 0.5 * tanh(1.2 * d / vC.x); }
void main() {
  float c = krawedz(vP.x + vC.y) * krawedz(vC.y - vP.x) * krawedz(vP.y + vC.z) * krawedz(vC.z - vP.y);
  gl_FragColor = vec4(uCien, 0.42 * vC.w * c);
  ${WYJSCIE}
}`;

/** Punkt osi pręta należy do części A, B albo leży w szczelinie między nimi i wtedy układa się w łuk styczny do obu końców. */
export const STAL_ROZPADU_V = /* glsl */ `
attribute vec4 aOd, aDo;  /* punkty zaczepienia w częściach A i B, w = numer części, -1 = leży na podporze */
attribute vec4 aOs;       /* 0 do 1 wzdłuż odcinka, kąt wokół osi, promień, średnica */
attribute vec4 aChwile;   /* zerwanie, wysunięcie, strona wysunięta (-1, 1), długość odcinka */
attribute vec3 aStyczna;
uniform float uCzas;
varying vec3 vN, vSwiat, vOs;
varying vec2 vRura;
varying float vFi;

vec3 zaczep(vec4 p, inout vec3 t) {
  return p.w < -0.5 ? p.xyz : ruszony(int(p.w + 0.5), p.xyz, t);
}
void main() {
  float s = aOs.x, r = aOs.z, dl = aChwile.w;
  vec3 ta = aStyczna, tb = aStyczna, a = zaczep(aOd, ta), b = zaczep(aDo, tb), os, t;
  bool zerwany = uCzas > aChwile.x, wysuniety = uCzas > aChwile.y;
  if (aOd.w == aDo.w) {
    /* Odcinek w betonie idzie za wygięciem części, a nie za prostą. */
    t = aStyczna;
    os = ruszony(int(aOd.w + 0.5), mix(aOd.xyz, aDo.xyz, s), t);
  } else if (zerwany || wysuniety) {
    /* Dwa kikuty: każdy trzyma się swojej części i jest trochę zagięty w stronę, w którą ciągnęła go druga. */
    bool pierwszy = s < 0.5;
    float u = pierwszy ? s * 2.0 : (1.0 - s) * 2.0;
    float zostaje = zerwany ? 0.46 : (pierwszy ? aChwile.z > 0.0 : aChwile.z < 0.0) ? 0.96 : 0.0;
    vec3 ku = normalize((pierwszy ? b - a : a - b) + 1e-6);
    vec3 zgiety = normalize(mix(pierwszy ? ta : -tb, ku, 0.35 * u));
    os = (pierwszy ? a : b) + zgiety * u * zostaje * dl;
    t = pierwszy ? zgiety : -zgiety;
    /* Przed zerwaniem stal się przewęża. */
    if (zerwany) r *= mix(1.0, 0.55, smoothstep(0.75, 1.0, u));
    r *= step(0.001, zostaje);
  } else {
    float s2 = s * s, s3 = s2 * s;
    vec3 m0 = ta * dl, m1 = tb * dl;
    os = (2.0 * s3 - 3.0 * s2 + 1.0) * a + (s3 - 2.0 * s2 + s) * m0 + (3.0 * s2 - 2.0 * s3) * b + (s3 - s2) * m1;
    t = normalize((6.0 * s2 - 6.0 * s) * a + (3.0 * s2 - 4.0 * s + 1.0) * m0 + (6.0 * s - 6.0 * s2) * b + (3.0 * s2 - 2.0 * s) * m1);
  }
  vec3 bok = normalize(cross(t, abs(t.x) > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)));
  vN = bok * cos(aOs.y) + cross(t, bok) * sin(aOs.y);
  vOs = t;
  vFi = aOs.w;
  vRura = vec2(s * dl + aOd.x + aOd.y, aOs.y);
  vSwiat = os + vN * r;
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

export const STAL_ROZPADU_F = /* glsl */ `
#ifdef STRZEMIE
uniform vec3 uStrzemie;
uniform float uZebraStrzemion;
#define STAL uStrzemie
#define ZEBRA uZebraStrzemion
#else
uniform vec3 uStal;
uniform float uZebra;
#define STAL uStal
#define ZEBRA uZebra
#endif
varying vec3 vN, vSwiat, vOs;
varying vec2 vRura;
varying float vFi;
void main() {
  float krok = vRura.x / (0.62 * vFi), faza = krok + 1.1 * sin(vRura.y);
  float ostrosc = ZEBRA * (1.0 - smoothstep(0.18, 0.5, fwidth(krok)));
  float bok = smoothstep(0.1, 0.45, abs(sin(vRura.y)));
  float cien = 1.0 - 0.16 * ostrosc * bok * (1.0 - smoothstep(-0.7, 0.2, cos(6.2831853 * faza)));
  vec3 n = normalize(normalize(vN) + normalize(vOs) * sin(6.2831853 * faza) * 0.55 * ostrosc * bok);
  gl_FragColor = vec4(oswietl(STAL, n, normalize(cameraPosition - vSwiat), 0.26, 34.0) * cien, 1.0);
  ${WYJSCIE}
}`;
