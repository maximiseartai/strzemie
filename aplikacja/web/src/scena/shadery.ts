/**
 * Materiały sceny. Wszystkie czytają te same uniformy, a ugięcie, kolor, rysy i cięcie liczą z tablicy pól (pola.ts).
 * Współrzędna `vMat` to miejsce w belce przed ugięciem. Od niej zależy wszystko poza światłem.
 */
import {
  BackSide, Color, DataTexture, DoubleSide, FloatType, RedFormat, RGBAFormat, ShaderMaterial, Vector2, Vector3,
  type ShaderMaterialParameters,
} from 'three';
import { KOLUMNY, WIERSZE, WIERSZ_GRUP } from './pola.ts';

export const PROBKI_PRZEKROJU = 128;
/** Położenie cięcia, gdy belka jest cała. */
export const BEZ_CIECIA = 1e6;

const WSPOLNE = /* glsl */ `
uniform highp sampler2D uPola;
uniform float uL, uH, uYc, uSkala, uCiecie, uX;

vec4 pole(int wiersz, float x) {
  float u = clamp(x / uL, 0.0, 1.0) * ${(KOLUMNY - 1).toFixed(1)};
  int i = min(int(u), ${KOLUMNY - 2});
  return mix(texelFetch(uPola, ivec2(i, wiersz), 0), texelFetch(uPola, ivec2(i + 1, wiersz), 0), u - float(i));
}

/* Przekroje zostają płaskie i prostopadłe do osi, więc oprócz ugięcia obracają się o jej pochylenie. */
vec3 odksztalc(vec3 p) {
  vec4 a = pole(0, p.x);
  return vec3(p.x + uSkala * a.y * (p.y - uYc), p.y - uSkala * a.x, p.z);
}

vec3 obroc(vec3 n, float x) {
  float s = uSkala * pole(0, x).y;
  return normalize(vec3(n.x + s * n.y, n.y - s * n.x, n.z));
}
`;

const SWIATLO = /* glsl */ `
/* Światło prawie nie zmienia barwy, bo barwa niesie wartość, którą użytkownik porównuje z legendą. */
vec3 oswietl(vec3 kolor, vec3 n, vec3 v, float polysk, float ostrosc) {
  const vec3 LAMPA = vec3(0.36, 0.80, 0.48);
  float d = dot(n, LAMPA) * 0.5 + 0.5;
  float jasnosc = 0.50 + 0.46 * d * d + 0.13 * (n.y * 0.5 + 0.5);
  float s = pow(max(dot(n, normalize(LAMPA + v)), 0.0), ostrosc) * polysk;
  return kolor * jasnosc + s;
}
`;

const KOLORY = /* glsl */ `
uniform vec3 uMapa[3], uNaprezenia[3], uZle;
uniform float uFc, uFct, uFy, uFyw;
uniform int uTryb;

vec3 zOklab(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return max(vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s), 0.0);
}

vec3 naRampie(vec3 k[3], float u) {
  return zOklab(u < 0.5 ? mix(k[0], k[1], u * 2.0) : mix(k[1], k[2], u * 2.0 - 1.0));
}

vec3 kolorMapy(float t) { return t > 1.0 ? uZle : naRampie(uMapa, clamp(t, 0.0, 1.0)); }
vec3 kolorNaprezenia(float t) { return abs(t) > 1.0 ? uZle : naRampie(uNaprezenia, t * 0.5 + 0.5); }
float wzgledneBetonu(float s) { return s > 0.0 ? s / uFct : s / uFc; }
`;

const SZUM = /* glsl */ `
float hasz(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float szum(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hasz(i), hasz(i + vec2(1, 0)), f.x), mix(hasz(i + vec2(0, 1)), hasz(i + vec2(1, 1)), f.x), f.y);
}
/* Faktura matowego betonu: plamy i drobne pory. Znika, gdy ziarno jest mniejsze od piksela. */
float faktura(vec2 p) {
  float px = max(fwidth(p.x), fwidth(p.y));
  float plamy = szum(p * 14.0) * 0.6 + szum(p * 47.0) * 0.4;
  float ziarno = szum(p * 420.0);
  return 1.0 + (plamy - 0.5) * 0.055 + (ziarno - 0.5) * 0.07 * (1.0 - smoothstep(0.0008, 0.003, px));
}
`;

const WYJSCIE = '#include <colorspace_fragment>';

const BETON_V = /* glsl */ `
attribute float aObwod;
varying vec3 vMat, vN, vSwiat;
varying float vObwod;
void main() {
  vMat = position;
  vObwod = aObwod;
  vN = obroc(normal, position.x);
  vSwiat = odksztalc(position);
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const BETON_F = /* glsl */ `
uniform vec3 uBeton, uRysa;
uniform float uSilaRys;
varying vec3 vMat, vN, vSwiat;
varying float vObwod;

float naprezenieBetonu(vec3 p) {
  vec4 a = pole(1, p.x);
  if (a.z < 0.0) return mix(a.y, a.x, p.y / uH);
  return a.x < a.y
    ? a.x * clamp((p.y - a.z) / max(uH - a.z, 1e-4), 0.0, 1.0)
    : a.y * clamp((a.z - p.y) / max(a.z, 1e-4), 0.0, 1.0);
}

/* Rysa to linia stałej fazy. Wyrasta z rozciąganej krawędzi, ścinanie ją pochyla, a skręcanie prowadzi spiralą po obwodzie. */
float rysy(vec3 p) {
  if (vObwod < 0.0) return 0.0;
  float odV = pole(2, p.x).w;
  float odT = pole(3, p.x).x;
  float odKrawedzi = pole(2, p.x).z >= 0.0 ? p.y : p.y - uH;
  float drzenie = (szum(vec2(p.x * 11.0, vObwod * 16.0)) - 0.5) * 0.12 * uH;
  float korzen = clamp(p.x - odV * odKrawedzi - odT * vObwod + drzenie * 0.35, 0.0, uL);
  vec4 r = pole(2, korzen);
  float px = fwidth(r.y);
  float odleglosc = abs(fract(r.y) - 0.5);
  float zasieg = mix(abs(r.z) * (0.62 + 0.36 * hasz(vec2(floor(r.y), 7.0))), 10.0, smoothstep(0.35, 0.75, abs(odT)));
  float dokad = clamp(abs(odKrawedzi) / max(zasieg, 1e-4), 0.0, 1.2);
  float grubosc = px * (0.35 + 1.1 * clamp(r.x, 0.0, 1.6)) * (1.0 - 0.6 * min(dokad, 1.0));
  float linia = 1.0 - smoothstep(grubosc, grubosc + px, odleglosc);
  float jest = step(0.5, pole(0, korzen).w) * (1.0 - smoothstep(0.86, 1.0, dokad));
  return linia * jest * (1.0 - smoothstep(0.14, 0.4, px));
}

void main() {
  vec3 n = normalize(vN) * PRZOD;
  vec3 v = normalize(cameraPosition - vSwiat);
  bool duch = vMat.x > uCiecie;
  vec3 kolor = uBeton;
  /* Barwę niosą głównie tylne ściany, a przednie są prawie jak szkło. Pręty stoją wtedy na tle koloru, a nie za nim. */
  float tyl = 0.80, przod = 0.12;
  if (uTryb == 1) {
    kolor = kolorMapy(pole(0, vMat.x).z);
    tyl = 0.94;
    przod = 0.26;
  } else if (uTryb == 2) {
    float t = wzgledneBetonu(naprezenieBetonu(vMat));
    float waga = smoothstep(0.0, 0.5, abs(t));
    kolor = kolorNaprezenia(t);
    tyl = mix(0.60, 0.96, waga);
    przod = mix(0.10, 0.50, waga);
  }
  float krycie = PRZOD > 0.0 ? przod + (1.0 - przod) * 0.45 * pow(1.0 - abs(dot(n, v)), 3.0) : tyl;
  kolor = oswietl(kolor, n, v, 0.0, 1.0) * faktura(vec2(vMat.x + vMat.z, vMat.y + vMat.z * 0.7));
  if (duch) {
    kolor = uBeton;
    krycie = 0.05;
  } else {
    float r = rysy(vMat) * uSilaRys * (PRZOD > 0.0 ? 1.0 : 0.3);
    kolor = mix(kolor, uRysa, r);
    krycie = max(krycie, r * 0.92);
  }
  gl_FragColor = vec4(kolor, krycie);
  ${WYJSCIE}
}`;

const LINIE_V = /* glsl */ `
uniform float uWPrzekroju;
varying float vX;
void main() {
  vec3 p = position;
  if (uWPrzekroju > 0.5) p.x += uX;
  vX = p.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(odksztalc(p), 1.0);
}`;

const LINIE_F = /* glsl */ `
uniform vec3 uLinia;
uniform float uWPrzekroju;
varying float vX;
void main() {
  bool duch = uWPrzekroju < 0.5 && vX > uCiecie;
  gl_FragColor = vec4(uLinia, duch ? 0.16 : 0.62);
  ${WYJSCIE}
}`;

/* Wspólne dla prętów i strzemion: żebra jako odchylenie normalnej, wygaszane, gdy są drobniejsze od piksela. */
const STAL = /* glsl */ `
uniform vec3 uStal;
varying vec3 vMat, vN, vSwiat, vOs;
varying vec2 vRura;

vec3 zebruj(vec3 n, float zebra, float fi, out float cien) {
  float faza = vRura.x / (0.62 * fi) + 1.1 * sin(vRura.y);
  float ostrosc = zebra * (1.0 - smoothstep(0.18, 0.5, fwidth(vRura.x / (0.62 * fi))));
  float bok = smoothstep(0.1, 0.45, abs(sin(vRura.y)));
  float garb = cos(6.2831853 * faza);
  cien = 1.0 - 0.16 * ostrosc * bok * (1.0 - smoothstep(-0.7, 0.2, garb));
  return normalize(n + vOs * sin(6.2831853 * faza) * 0.55 * ostrosc * bok);
}
`;

const PRET_ATRYBUTY = /* glsl */ `
attribute vec4 aOs;
attribute vec4 aPret; /* indeks grupy, numer pręta w belce, od x, do x */
varying float vGrupa, vNumer, vFi;
`;

const PRET_V = /* glsl */ `
${PRET_ATRYBUTY}
varying vec3 vMat, vN, vSwiat, vOs;
varying vec2 vRura;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vMat = p.xyz;
  vGrupa = aPret.x;
  vNumer = aPret.y;
  vFi = 2.0 * length(instanceMatrix[1].xyz);
  vOs = vec3(1.0, 0.0, 0.0);
  vRura = vec2(p.x, atan(normal.z, normal.y));
  vN = obroc(normal, p.x);
  vSwiat = odksztalc(p.xyz);
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const SIGMA_PRETA = /* glsl */ `
float sigmaPreta(float grupa, float x) {
  int g = int(grupa + 0.5);
  return pole(${WIERSZ_GRUP} + g / 4, x)[g % 4];
}`;

const PRET_F = /* glsl */ `
${SIGMA_PRETA}
uniform float uZebra;
varying float vGrupa, vNumer, vFi;
void main() {
  if (vMat.x > uCiecie) discard;
  float cien;
  vec3 n = zebruj(normalize(vN), uZebra, vFi, cien);
  vec3 v = normalize(cameraPosition - vSwiat);
  vec3 kolor = uTryb == 3 ? kolorNaprezenia(sigmaPreta(vGrupa, vMat.x) / uFy) : uStal;
  gl_FragColor = vec4(oswietl(kolor, n, v, uTryb == 3 ? 0.05 : 0.26, 34.0) * cien, 1.0);
  ${WYJSCIE}
}`;

const STRZEMIE_V = /* glsl */ `
attribute vec4 aOs;
attribute float aNumer;
uniform float uFi;
varying vec3 vMat, vN, vSwiat, vOs;
varying vec2 vRura;
varying float vNumer;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vMat = p.xyz;
  vNumer = aNumer;
  vOs = aOs.xyz;
  /* Kąt wokół osi pręta: składowa normalnej wzdłuż belki i w płaszczyźnie strzemienia. */
  vRura = vec2(aOs.w, atan(normal.x, dot(normal, cross(aOs.xyz, vec3(1.0, 0.0, 0.0)))));
  vN = obroc(normal, p.x);
  vSwiat = odksztalc(p.xyz);
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const STRZEMIE_F = /* glsl */ `
uniform vec3 uStrzemie;
uniform float uZebraStrzemion, uFi;
varying float vNumer;
void main() {
  if (vMat.x > uCiecie) discard;
  float cien;
  vec3 n = zebruj(normalize(vN), uZebraStrzemion, uFi, cien);
  vec3 v = normalize(cameraPosition - vSwiat);
  vec3 kolor = uStrzemie;
  if (uTryb == 3) {
    float s = pole(1, vMat.x).w;
    kolor = s > uFyw ? uZle : kolorNaprezenia(s / uFy);
  }
  gl_FragColor = vec4(oswietl(kolor, n, v, uTryb == 3 ? 0.04 : 0.2, 30.0) * cien, 1.0);
  ${WYJSCIE}
}`;

/* Obrys wskazanego elementu: ta sama bryła odwrócona na lewą stronę i pogrubiona o stałą liczbę pikseli. */
const obrysV = (atrybuty: string, wybrany: string) => /* glsl */ `
${atrybuty}
uniform vec2 uEkran;
uniform vec4 uWybor; /* wskazany pręt, zaznaczona grupa, wskazane strzemię, zaznaczona strefa */
varying float vX, vMoc;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vX = p.x;
  vMoc = ${wybrany};
  vec4 k = projectionMatrix * viewMatrix * vec4(odksztalc(p.xyz), 1.0);
  vec2 n = (projectionMatrix * viewMatrix * vec4(obroc(normal, p.x), 0.0)).xy * uEkran;
  k.xy += normalize(n + 1e-6) * 5.0 * vMoc / uEkran * k.w;
  gl_Position = vMoc > 0.0 ? k : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const OBRYS_F = /* glsl */ `
uniform vec3 uChwyt;
varying float vX, vMoc;
void main() {
  if (vX > uCiecie) discard;
  gl_FragColor = vec4(uChwyt, 1.0);
  ${WYJSCIE}
}`;

const PRZEKROJ_V = /* glsl */ `
varying vec3 vMat, vN, vSwiat;
void main() {
  vMat = vec3(uX, position.yz);
  vN = obroc(vec3(1.0, 0.0, 0.0), uX);
  vSwiat = odksztalc(vMat);
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const PRZEKROJ_F = /* glsl */ `
uniform highp sampler2D uRozklad;
uniform float uYOsi;
uniform vec3 uLinia;
varying vec3 vMat, vN, vSwiat;
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  float u = clamp(vMat.y / uH, 0.0, 1.0) * ${(PROBKI_PRZEKROJU - 1).toFixed(1)};
  int i = min(int(u), ${PROBKI_PRZEKROJU - 2});
  float s = mix(texelFetch(uRozklad, ivec2(i, 0), 0).r, texelFetch(uRozklad, ivec2(i + 1, 0), 0).r, u - float(i));
  vec3 kolor = kolorNaprezenia(wzgledneBetonu(s));
  kolor = oswietl(kolor, mix(n, vec3(0.36, 0.80, 0.48), 0.45), normalize(cameraPosition - vSwiat), 0.0, 1.0);
  kolor *= mix(1.0, faktura(vMat.zy), 1.5);
  /* Oś obojętna kreską przerywaną. */
  float px = fwidth(vMat.y);
  float kreska = step(fract(vMat.z / (px * 11.0)), 0.6) * (1.0 - smoothstep(0.6, 1.4, abs(vMat.y - uYOsi) / px));
  gl_FragColor = vec4(mix(kolor, uLinia, uYOsi < 0.0 ? 0.0 : kreska * 0.8), 1.0);
  ${WYJSCIE}
}`;

const KOLO_V = /* glsl */ `
attribute vec4 aPret;
varying float vGrupa, vR;
varying vec2 vKolo;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vGrupa = aPret.x;
  vKolo = position.yz;
  /* Tuż przed powierzchnią betonu, żeby oba koła nie walczyły o ten sam piksel. */
  vec3 s = odksztalc(vec3(uX, p.yz)) + vec3(0.0015, 0.0, 0.0);
  bool jest = aPret.z <= uX && uX <= aPret.w;
  gl_Position = jest ? projectionMatrix * viewMatrix * vec4(s, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const KOLO_F = /* glsl */ `
${SIGMA_PRETA}
uniform vec3 uLinia;
varying float vGrupa;
varying vec2 vKolo;
void main() {
  float r = length(vKolo);
  float brzeg = smoothstep(1.0 - 1.6 * fwidth(r), 1.0 - 0.6 * fwidth(r), r);
  gl_FragColor = vec4(mix(kolorNaprezenia(sigmaPreta(vGrupa, uX) / uFy), uLinia, brzeg * 0.75), 1.0);
  ${WYJSCIE}
}`;

const WYPOSAZENIE_V = /* glsl */ `
attribute vec4 aCecha; /* x i y zaczepu, numer elementu, 1 = neutralny */
varying vec3 vN, vSwiat;
varying float vZaczep, vElement, vNeutralny;
void main() {
  vec3 zaczep = vec3(aCecha.xy, 0.0);
  vSwiat = (instanceMatrix * vec4(position, 1.0)).xyz + odksztalc(zaczep) - zaczep;
  vN = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz),
    dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));
  vZaczep = aCecha.x;
  vElement = aCecha.z;
  vNeutralny = aCecha.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const WYPOSAZENIE_F = /* glsl */ `
uniform vec3 uChwyt, uChwytMocny, uCokol;
uniform vec2 uElement; /* wskazany i zaznaczony */
varying vec3 vN, vSwiat;
varying float vZaczep, vElement, vNeutralny;
void main() {
  bool wybrany = abs(vElement - uElement.x) < 0.5 || abs(vElement - uElement.y) < 0.5;
  vec3 kolor = vNeutralny > 0.5 ? uCokol : wybrany ? uChwytMocny : uChwyt;
  vec3 v = normalize(cameraPosition - vSwiat);
  kolor = oswietl(kolor, normalize(vN), v, vNeutralny > 0.5 ? 0.0 : 0.12, 24.0);
  gl_FragColor = vec4(kolor, vZaczep > uCiecie ? 0.22 : 1.0);
  ${WYJSCIE}
}`;

const PAS_V = /* glsl */ `
attribute vec2 aPas;
varying float vElement, vWysokosc, vX;
void main() {
  vElement = aPas.x;
  vWysokosc = aPas.y;
  vX = position.x;
  vec3 zaczep = vec3(position.x, uH, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(position + odksztalc(zaczep) - zaczep, 1.0);
}`;

const PAS_F = /* glsl */ `
uniform vec3 uChwyt, uChwytMocny;
uniform vec2 uElement;
varying float vElement, vWysokosc, vX;
void main() {
  bool wybrany = abs(vElement - uElement.x) < 0.5 || abs(vElement - uElement.y) < 0.5;
  float px = fwidth(vWysokosc);
  float krawedz = smoothstep(1.0 - 2.4 * px, 1.0 - 1.4 * px, vWysokosc);
  float krycie = mix(wybrany ? 0.24 : 0.08, 1.0, krawedz) * (vX > uCiecie ? 0.25 : 1.0);
  gl_FragColor = vec4(wybrany ? uChwytMocny : uChwyt, krycie);
  ${WYJSCIE}
}`;

const RAMKA_V = /* glsl */ `
varying vec3 vN, vSwiat;
void main() {
  vN = obroc(normal, uX);
  vSwiat = odksztalc(position + vec3(uX, 0.0, 0.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const RAMKA_F = /* glsl */ `
uniform vec3 uChwyt;
varying vec3 vN, vSwiat;
void main() {
  gl_FragColor = vec4(oswietl(uChwyt, normalize(vN), normalize(cameraPosition - vSwiat), 0.0, 1.0), 1.0);
  ${WYJSCIE}
}`;

const CIEN_V = /* glsl */ `
varying vec2 vP;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vP = p.xz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

/* Cień prostokąta oświetlonego miękko z góry ma wzór zamknięty, więc nie trzeba mapy cieni. */
const CIEN_F = /* glsl */ `
uniform vec3 uCien;
uniform vec2 uCienBelki; /* połowa szerokości, rozmycie */
uniform vec3 uStopy[8]; /* x środka, połowa długości, połowa szerokości */
uniform int uIleStop;
varying vec2 vP;
float krawedz(float d, float s) { return 0.5 + 0.5 * tanh(1.2 * d / s); }
float prostokat(vec2 p, vec2 a, vec2 b, float s) {
  return krawedz(p.x - a.x, s) * krawedz(b.x - p.x, s) * krawedz(p.y - a.y, s) * krawedz(b.y - p.y, s);
}
void main() {
  float c = 0.42 * prostokat(vP, vec2(0.0, -uCienBelki.x), vec2(uL, uCienBelki.x), uCienBelki.y);
  for (int i = 0; i < uIleStop; i++) {
    vec3 s = uStopy[i];
    c = max(c, c * 0.5 + 0.40 * prostokat(vP, vec2(s.x - s.y, -s.z), vec2(s.x + s.y, s.z), 0.22 * uCienBelki.y));
  }
  gl_FragColor = vec4(uCien, c);
  ${WYJSCIE}
}`;

const kolor = () => ({ value: new Color() });
const trojka = () => ({ value: [new Vector3(), new Vector3(), new Vector3()] });

function tekstura(szer: number, wys: number, format: typeof RGBAFormat | typeof RedFormat) {
  const t = new DataTexture(new Float32Array(szer * wys * (format === RGBAFormat ? 4 : 1)), szer, wys, format, FloatType);
  t.needsUpdate = true;
  return t;
}

export type Zasoby = ReturnType<typeof utworzZasoby>;

export function utworzZasoby() {
  const pola = tekstura(KOLUMNY, WIERSZE, RGBAFormat);
  const rozklad = tekstura(PROBKI_PRZEKROJU, 1, RedFormat);
  const u = {
    uPola: { value: pola }, uRozklad: { value: rozklad },
    uL: { value: 1 }, uH: { value: 1 }, uYc: { value: 0 }, uSkala: { value: 1 }, uX: { value: 0 }, uCiecie: { value: BEZ_CIECIA },
    uYOsi: { value: -1 }, uTryb: { value: 0 }, uSilaRys: { value: 1 },
    uFc: { value: 1 }, uFct: { value: 1 }, uFy: { value: 1 }, uFyw: { value: 1 },
    uMapa: trojka(), uNaprezenia: trojka(),
    uZle: kolor(), uBeton: kolor(), uRysa: kolor(), uLinia: kolor(), uStal: kolor(), uStrzemie: kolor(), uCokol: kolor(),
    uChwyt: kolor(), uChwytMocny: kolor(), uCien: kolor(),
    uZebra: { value: 1 }, uZebraStrzemion: { value: 1 },
    uEkran: { value: new Vector2(1, 1) }, uElement: { value: new Vector2(-1, -1) },
    uWybor: { value: [-1, -1, -1, -1] },
    uCienBelki: { value: new Vector2(1, 1) }, uStopy: { value: Array.from({ length: 8 }, () => new Vector3()) }, uIleStop: { value: 0 },
  };
  const material = (vertexShader: string, fragmentShader: string, opcje: ShaderMaterialParameters = {}, wlasne = {}) =>
    new ShaderMaterial({
      uniforms: { ...u, ...wlasne },
      vertexShader: WSPOLNE + vertexShader,
      fragmentShader: WSPOLNE + SWIATLO + KOLORY + SZUM + fragmentShader,
      ...opcje,
    });
  const szklo: ShaderMaterialParameters = { transparent: true, depthWrite: false };

  const materialy = {
    // Tylne ściany rysujemy przed przednimi. W jednym materiale kolejność trójkątów zmieniałaby kolor bryły.
    betonTyl: material(BETON_V, BETON_F, { ...szklo, side: BackSide, defines: { PRZOD: '-1.0' } }),
    betonPrzod: material(BETON_V, BETON_F, { ...szklo, defines: { PRZOD: '1.0' } }),
    krawedzie: material(LINIE_V, LINIE_F, szklo, { uWPrzekroju: { value: 0 } }),
    obwodka: material(LINIE_V, LINIE_F, szklo, { uWPrzekroju: { value: 1 } }),
    prety: material(PRET_V, STAL + PRET_F),
    obrysPretow: material(
      obrysV(PRET_ATRYBUTY, 'abs(aPret.y - uWybor.x) < 0.5 ? 1.0 : abs(aPret.x - uWybor.y) < 0.5 ? 0.7 : 0.0'),
      OBRYS_F, { side: BackSide, transparent: true },
    ),
    obrysStrzemion: material(
      obrysV('attribute float aNumer, aStrefa;', 'abs(aNumer - uWybor.z) < 0.5 ? 1.0 : abs(aStrefa - uWybor.w) < 0.5 ? 0.6 : 0.0'),
      OBRYS_F, { side: BackSide, transparent: true },
    ),
    przekroj: material(PRZEKROJ_V, PRZEKROJ_F, { side: DoubleSide }),
    kola: material(KOLO_V, KOLO_F, { side: DoubleSide }),
    wyposazenie: material(WYPOSAZENIE_V, WYPOSAZENIE_F, { transparent: true }),
    pasy: material(PAS_V, PAS_F, { ...szklo, side: DoubleSide }),
    ramka: material(RAMKA_V, RAMKA_F),
    cien: material(CIEN_V, CIEN_F, szklo),
  };
  return {
    uniformy: u,
    pola,
    rozklad,
    materialy,
    /** Materiał strzemion zna swoją średnicę, bo od niej zależy rozstaw żeber. */
    materialStrzemion: (srednica: number) => material(STRZEMIE_V, STAL + STRZEMIE_F, {}, { uFi: { value: srednica / 1000 } }),
    zwolnij(): void {
      pola.dispose();
      rozklad.dispose();
      for (const m of Object.values(materialy)) m.dispose();
    },
  };
}

/** Kolor CSS (#rrggbb) w przestrzeni OKLab. */
export function naOklab(css: string, wynik = new Vector3()): Vector3 {
  const { r, g, b } = new Color(css);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return wynik.set(
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  );
}
