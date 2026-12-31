/**
 * Materiały sceny. Wszystkie czytają te same uniformy, a ugięcie, skręcenie, kolor, rysy i cięcie liczą z tablicy pól (pola.ts).
 * Współrzędna `vMat` to miejsce w belce przed ugięciem. Od niej zależy wszystko poza światłem.
 * Belka, która zgina się w dwóch płaszczyznach albo ma siłę podłużną, dostaje te same materiały z definicją PRZESTRZEN. Zwykła jej nie ma,
 * więc jej shadery nie liczą niczego dodatkowego i obraz jest co do piksela taki sam jak bez drugiego kierunku.
 * Belkę, która pękła, rysują osobne materiały (rozpad-shadery.ts), a jej obciążenia, podpory i cień te same co całą.
 */
import {
  BackSide, Color, DataTexture, DoubleSide, FloatType, RedFormat, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4,
  type ShaderMaterialParameters,
} from 'three';
import { KOLUMNY, W_BOK, W_PLASZCZYZNA, W_PRZESUWU, W_SKRAJNE, WIERSZE, WIERSZ_GRUP } from './pola.ts';
import {
  BETON_ROZPADU_F, BETON_ROZPADU_V, LINIE_ROZPADU_V, NAJWIECEJ_CZESCI, PROBKI_CZESCI, RUCH, STAL_ROZPADU_F, STAL_ROZPADU_V,
} from './rozpad-shadery.ts';
import { PUNKTY, ZAKRES } from '../pozar/obraz.ts';
import { zKropka } from '@strzemie/silnik/zapis';

export const PROBKI_PRZEKROJU = 128;
/** Położenie cięcia, gdy belka jest cała. */
export const BEZ_CIECIA = 1e6;
export const NAJWIECEJ_BRYL_CIENIA = 24;

const WSPOLNE = /* glsl */ `
uniform highp sampler2D uPola;
uniform float uL, uH, uYc, uSkala, uSkret, uCiecie, uX;

vec4 pole(int wiersz, float x) {
  float u = clamp(x / uL, 0.0, 1.0) * ${zKropka(KOLUMNY - 1)};
  int i = min(int(u), ${KOLUMNY - 2});
  return mix(texelFetch(uPola, ivec2(i, wiersz), 0), texelFetch(uPola, ivec2(i + 1, wiersz), 0), u - float(i));
}

/* Obrót w płaszczyźnie przekroju. Dodatni przechyla górę ku patrzącemu, tak samo jak dodatni moment skręcający. */
vec2 przekrec(vec2 r, float a) {
  float c = cos(a), s = sin(a);
  return vec2(r.x * c - r.y * s, r.x * s + r.y * c);
}

#ifdef PRZESTRZEN
uniform vec2 uObrot; /* cosinus i sinus kąta, o który cała belka jest przechylona na spadku dachu */
/* Z osi przekroju do świata. Podniesiona jest strona bliższa patrzącemu. */
vec3 przechyl(vec3 p) { return vec3(p.x, p.y * uObrot.x + p.z * uObrot.y, p.z * uObrot.x - p.y * uObrot.y); }
/* Odkształcenie w punkcie przekroju, promile. */
float odksztalcenie(vec4 plaszczyzna, vec2 yz) { return plaszczyzna.x + dot(plaszczyzna.yz, yz); }
#endif

/* Przekroje zostają płaskie: najpierw skręcają się wokół środka ciężkości, potem ugięcie w pionie i w bok obraca je o pochylenie osi. */
vec3 odksztalc(vec3 p) {
  vec4 a = pole(0, p.x);
#ifdef PRZESTRZEN
  vec4 b = pole(${W_BOK}, p.x);
#endif
  p.x += uSkala * pole(${W_PRZESUWU}, p.x).z;
  vec2 r = przekrec(vec2(p.y - uYc, p.z), uSkret * a.w);
#ifdef PRZESTRZEN
  return przechyl(vec3(p.x + uSkala * (a.y * r.x - b.y * r.y), uYc + r.x - uSkala * a.x, r.y + uSkala * b.x));
#else
  return vec3(p.x + uSkala * a.y * r.x, uYc + r.x - uSkala * a.x, r.y);
#endif
}

/* Rzecz przykręcona do belki w miejscu x: idzie prosto dalej, tak jak szedłby tam beton, więc wystaje poza przegub bez załamania. */
vec3 przykrecone(vec3 p, float x) {
  vec4 a = pole(0, x);
  vec2 r = przekrec(vec2(p.y - uYc, p.z), uSkret * a.w);
  float dx = p.x - x, u = uSkala * pole(${W_PRZESUWU}, x).z;
#ifdef PRZESTRZEN
  vec4 b = pole(${W_BOK}, x);
  return przechyl(vec3(p.x + u + uSkala * (a.y * r.x - b.y * r.y), uYc + r.x - uSkala * (a.x + a.y * dx), r.y + uSkala * (b.x + b.y * dx)));
#else
  return vec3(p.x + u + uSkala * a.y * r.x, uYc + r.x - uSkala * (a.x + a.y * dx), r.y);
#endif
}

vec3 obroc(vec3 n, float x) {
  vec4 a = pole(0, x);
  float s = uSkala * a.y;
  n.yz = przekrec(n.yz, uSkret * a.w);
#ifdef PRZESTRZEN
  float t = uSkala * pole(${W_BOK}, x).y;
  return przechyl(normalize(vec3(n.x + s * n.y - t * n.z, n.y - s * n.x, n.z + t * n.x)));
#else
  return normalize(vec3(n.x + s * n.y, n.y - s * n.x, n.z));
#endif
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

/* Pożar: temperatura w przekroju jest taka sama na całej długości belki. */
uniform highp sampler2D uTemperatura;
uniform vec4 uPoleT; /* spód i lewy brzeg obrazu, m, i odwrotności jego wysokości i szerokości */
vec3 kolorTemperatury(vec2 yz) {
  vec2 p = clamp((yz.yx - uPoleT.yx) * uPoleT.wz, 0.0, 1.0) * ${zKropka(PUNKTY - 1)};
  ivec2 i = min(ivec2(p), ivec2(${PUNKTY - 2}));
  vec2 f = p - vec2(i);
  float T = mix(
    mix(texelFetch(uTemperatura, i, 0).r, texelFetch(uTemperatura, i + ivec2(1, 0), 0).r, f.x),
    mix(texelFetch(uTemperatura, i + ivec2(0, 1), 0).r, texelFetch(uTemperatura, i + ivec2(1, 1), 0).r, f.x), f.y);
  return kolorMapy(clamp((T - ${zKropka(ZAKRES.od)}) / ${zKropka(ZAKRES.do - ZAKRES.od)}, 0.0, 1.0));
}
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
varying vec3 vMat, vN, vSwiat;
void main() {
  vMat = position;
  vN = obroc(normal, position.x);
  vSwiat = odksztalc(position);
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const BETON_F = /* glsl */ `
uniform vec3 uBeton;
uniform float uPelny; /* 0 = szkło, przez które widać pręty, 1 = prawdziwy, nieprzezroczysty beton */
varying vec3 vMat, vN, vSwiat;

float naprezenieBetonu(vec3 p) {
#ifdef PRZESTRZEN
  vec4 q = pole(${W_PLASZCZYZNA}, p.x), s = pole(${W_SKRAJNE}, p.x);
  float e = odksztalcenie(q, p.yz);
  return e > 0.0 ? s.z * e / max(s.x, 1e-6) : s.w * e / min(s.y, -1e-6);
#else
  vec4 a = pole(1, p.x);
  if (a.z < 0.0) return mix(a.y, a.x, p.y / uH);
  return a.x < a.y
    ? a.x * clamp((p.y - a.z) / max(uH - a.z, 1e-4), 0.0, 1.0)
    : a.y * clamp((a.z - p.y) / max(a.z, 1e-4), 0.0, 1.0);
#endif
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
  } else if (uTryb == 4) {
    /* Ściany są gorące, więc ciemne. Bledsze nie zagłuszają tego, co widać na przecięciu. */
    kolor = kolorTemperatury(vMat.yz);
    tyl = 0.60;
    przod = 0.12;
  }
  float krycie = PRZOD > 0.0 ? przod + (1.0 - przod) * 0.45 * pow(1.0 - abs(dot(n, v)), 3.0) : tyl;
  kolor = mix(kolor, uBeton, uPelny);
  krycie = mix(krycie, 1.0, uPelny);
  kolor = oswietl(kolor, n, v, 0.0, 1.0) * faktura(vec2(vMat.x + vMat.z, vMat.y + vMat.z * 0.7));
  if (duch) {
    kolor = uBeton;
    krycie = 0.05;
  }
  gl_FragColor = vec4(kolor, krycie);
  ${WYJSCIE}
}`;

/**
 * Rysa to wstęga rozsuwana na ekranie, więc ma stałą grubość i gładki brzeg z każdej odległości. Geometria zna całą drogę rysy,
 * a tablica pól mówi, czy w tym miejscu beton już pękł i jak wysoko.
 */
const RYSY_V = /* glsl */ `
attribute vec3 aKier;
attribute vec4 aRysa; /* x rysy, rodzaj, strona razem z długością krótkiej, bok wstęgi */
uniform vec2 uEkran;
uniform float uPelny;
varying float vBok, vPol, vDo, vMoc, vX;
#ifdef ROZPAD
attribute float aCzesc;
#endif
void main() {
  bool odZginania = aRysa.y < 1.5, krotka = aRysa.y > 0.5 && odZginania, spirala = aRysa.y > 2.5;
  float kier = 1.0;
#ifndef ROZPAD
  if (!odZginania) kier = spirala ? sign(pole(3, aRysa.x).z) : sign(pole(3, aRysa.x).y);
#endif
  vec3 p = vec3(aRysa.x + kier * position.x, position.yz);
  vec4 r = pole(2, spirala ? p.x : aRysa.x), sk = pole(3, spirala ? p.x : aRysa.x);
  float strona = sign(aRysa.z), odKrawedzi = strona > 0.0 ? p.y : uH - p.y;
#ifdef PRZESTRZEN
  /* Rysa kończy się przed pochyloną osią obojętną, więc na każdej ścianie sięga gdzie indziej. */
  vec4 q = pole(${W_PLASZCZYZNA}, aRysa.x);
  if (q.w > 1.5) odKrawedzi = (pole(${W_SKRAJNE}, aRysa.x).x - odksztalcenie(q, p.yz)) / max(length(q.yz), 1e-6);
#endif
  /* Tam, gdzie beton pęka ukośnie, rysy od zginania zostają niskie, a dalej w górę idą już ukośne. */
  float zasieg = krotka ? min(abs(aRysa.z), 0.8 * abs(r.y)) : abs(r.y) * (abs(sk.y) > 0.5 ? 0.5 : 1.0);
  bool jest = odZginania ? r.y * strona > 0.0 : abs(spirala ? sk.z : sk.y) > 0.5;
  /* Zwój spirali może zaczynać się za końcem belki i za miejscem, w którym moment zmienia znak. */
  if (spirala && sk.z * pole(3, clamp(aRysa.x, 0.0, uL)).z < 0.0) jest = false;
  /* Rysy z obu stron siły schodzą się pod nią, ale się nie krzyżują. */
  if (!odZginania && !spirala && sk.y * pole(3, clamp(p.x, 0.0, uL)).y < -0.5) jest = false;
  vDo = odZginania ? odKrawedzi / max(zasieg, 1e-4) : 0.0;
  vX = p.x;
  vec3 k = vec3(kier * aKier.x, aKier.yz), n;
#ifdef ROZPAD
  int i = int(aCzesc + 0.5);
  n = normal;
  vec3 swiat = ruszony(i, p, n), dalej = k;
  ruszony(i, p, dalej);
#else
  n = obroc(normal, p.x);
  vec3 swiat = odksztalc(p), dalej = odksztalc(p + k * 0.02) - swiat;
#endif
  vec3 ku = normalize(cameraPosition - swiat);
  /* Tylną ścianę widać tylko przez szkło. */
  vMoc = jest && p.x >= 0.0 && p.x <= uL ? (dot(n, ku) > 0.0 ? 1.0 : 0.3 * (1.0 - uPelny)) : 0.0;
  swiat += ku * 0.004;
  vec4 a = projectionMatrix * viewMatrix * vec4(swiat, 1.0), b = projectionMatrix * viewMatrix * vec4(swiat + normalize(dalej) * 0.02, 1.0);
  vec2 kierunek = normalize((b.xy / b.w - a.xy / a.w) * uEkran + 1e-6);
  float szer = clamp(odZginania ? r.x : sk.x, 0.0, 2.2);
  /* Z daleka rysy zlałyby się w szarą plamę, więc cienieją razem z odstępem między nimi. */
  float zblizenie = smoothstep(4.0, 26.0, 0.12 * projectionMatrix[1][1] * uEkran.y / a.w);
  vPol = 0.5 * (0.7 + 0.8 * szer) * (krotka ? 0.75 : 1.0) * mix(0.55, 1.0, zblizenie) * (1.0 - 0.6 * clamp(vDo, 0.0, 1.0));
  vBok = aRysa.w * (vPol + 1.0);
  a.xy += vec2(-kierunek.y, kierunek.x) * vBok * 2.0 / uEkran * a.w;
  /* Także niewidoczny punkt zostaje na swoim miejscu, bo trójkąt z jednym końcem gdzie indziej przeciąłby cały obraz. */
  gl_Position = a;
}`;

const RYSY_F = /* glsl */ `
uniform vec3 uRysa;
uniform float uSilaRys;
varying float vBok, vPol, vDo, vMoc, vX;
void main() {
  if (vX > uCiecie || vMoc < 0.004) discard;
  /* Rysa cieńsza od piksela nie znika, tylko blednie. */
  float linia = min(vPol * 2.0, 1.0) * (1.0 - smoothstep(max(vPol, 0.5) - 0.5, max(vPol, 0.5) + 0.5, abs(vBok)));
  gl_FragColor = vec4(uRysa, linia * vMoc * uSilaRys * (1.0 - smoothstep(0.9, 1.0, vDo)));
  ${WYJSCIE}
}`;

const LINIE_V = /* glsl */ `
uniform float uWPrzekroju;
varying float vX;
void main() {
  vec3 p = position;
  if (uWPrzekroju > 0.5) p.x += uX;
  vX = p.x;
  /* Trochę przed betonem, bo pełny zasłaniałby połowę kreski. */
#ifdef PRZED_RUCHEM
  /* Ślad po belce, która właśnie jedzie: tak stała na rysunku. */
  vec3 swiat = p;
#else
  vec3 swiat = odksztalc(p);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(swiat + normalize(cameraPosition - swiat) * 0.003, 1.0);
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

const EKRAN = `
#ifdef WYROZNIONY
uniform vec2 uEkran;
uniform float uPogrubPx;
#endif
`;

const POGRUB = `
#ifdef WYROZNIONY
  vec2 wBok = (projectionMatrix * viewMatrix * vec4(obroc(normal, p.x), 0.0)).xy * uEkran;
  float widoczny = step(1e-4, length(instanceMatrix[1].xyz));
  gl_Position.xy += widoczny * normalize(wBok + 1e-6) * uPogrubPx / uEkran * gl_Position.w;
#endif
`;

const PRET_ATRYBUTY = /* glsl */ `
attribute vec4 aOs;
attribute vec4 aPret; /* indeks grupy, numer pręta w belce, od x, do x */
varying float vGrupa, vNumer, vFi;
varying vec2 vSrodek;
`;

const PRET_V = /* glsl */ `
${PRET_ATRYBUTY}
${EKRAN}
varying vec3 vMat, vN, vSwiat, vOs;
varying vec2 vRura;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vMat = p.xyz;
  vGrupa = aPret.x;
  vNumer = aPret.y;
  vFi = 2.0 * length(instanceMatrix[1].xyz);
  vSrodek = instanceMatrix[3].yz;
  vOs = vec3(1.0, 0.0, 0.0);
  vRura = vec2(p.x, atan(normal.z, normal.y));
  vN = obroc(normal, p.x);
  vSwiat = odksztalc(p.xyz);
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
  ${POGRUB}
}`;

/* Przy zginaniu ukośnym każdy pręt grupy pracuje inaczej, więc liczy się jego miejsce, a nie grupa. Powyżej granicy pręt płynie. */
const SIGMA_PRETA = /* glsl */ `
#ifdef PRZESTRZEN
uniform float uEs;
#endif
float sigmaPreta(float grupa, float x, vec2 srodek) {
#ifdef PRZESTRZEN
  return uEs * odksztalcenie(pole(${W_PLASZCZYZNA}, x), srodek);
#endif
  int g = int(grupa + 0.5);
  return pole(${WIERSZ_GRUP} + g / 4, x)[g % 4];
}`;

const PRET_F = /* glsl */ `
${SIGMA_PRETA}
uniform float uZebra;
varying float vGrupa, vNumer, vFi;
varying vec2 vSrodek;
void main() {
  if (vMat.x > uCiecie) discard;
  float cien;
  vec3 n = zebruj(normalize(vN), uZebra, vFi, cien);
  vec3 v = normalize(cameraPosition - vSwiat);
  vec3 kolor = uTryb == 3 ? kolorNaprezenia(sigmaPreta(vGrupa, vMat.x, vSrodek) / uFy) : uTryb == 4 ? kolorTemperatury(vSrodek) : uStal;
  gl_FragColor = vec4(oswietl(kolor, n, v, uTryb >= 3 ? 0.05 : 0.26, 34.0) * cien, 1.0);
  ${WYJSCIE}
}`;

const STRZEMIE_V = /* glsl */ `
${EKRAN}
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
  ${POGRUB}
}`;

const STRZEMIE_F = /* glsl */ `
uniform vec3 uStrzemie;
uniform float uZebraStrzemion, uFi, uPolki;
varying float vNumer;
void main() {
  if (vMat.x > uCiecie) discard;
  float cien;
  vec3 n = zebruj(normalize(vN), uZebraStrzemion, uFi, cien);
  vec3 v = normalize(cameraPosition - vSwiat);
  vec3 kolor = uStrzemie;
  /* Naprężeń w zbrojeniu półek silnik nie podaje, więc na mapie stali zostaje ono szare. */
  if (uTryb == 3 && uPolki < 0.5) {
    float s = pole(1, vMat.x).w;
    kolor = s > uFyw ? uZle : kolorNaprezenia(s / uFy);
  } else if (uTryb == 4) kolor = kolorTemperatury(vMat.yz);
  gl_FragColor = vec4(oswietl(kolor, n, v, uTryb >= 3 ? 0.04 : 0.2, 30.0) * cien, 1.0);
  ${WYJSCIE}
}`;

const WYROZNIENIE_F = `
uniform vec3 uWyroznienie;
uniform float uKreska;
void main() {
  if (vMat.x > uCiecie) discard;
  vec3 kolor = uWyroznienie;
#ifdef PRZERYWANY
  if (fract(vRura.x / uKreska) > 0.6) discard;
#endif
  vec3 v = normalize(cameraPosition - vSwiat);
  gl_FragColor = vec4(oswietl(kolor, normalize(vN), v, 0.1, 30.0), 1.0);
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
#ifdef PRZESTRZEN
uniform vec3 uPlaszczyzna; /* odkształcenie przy spodzie w osi i jego przyrost na metr w górę i ku patrzącemu, promile */
uniform vec2 uSkrajne; /* zakres odkształceń, w którym uRozklad ma naprężenia. Równe = tablica idzie po wysokości */
#endif
varying vec3 vMat, vN, vSwiat;
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
#ifdef PRZESTRZEN
  bool ukosnie = uSkrajne.y > uSkrajne.x;
  float e = uPlaszczyzna.x + dot(uPlaszczyzna.yz, vMat.yz);
  float u = clamp(ukosnie ? (e - uSkrajne.x) / (uSkrajne.y - uSkrajne.x) : vMat.y / uH, 0.0, 1.0) * ${zKropka(PROBKI_PRZEKROJU - 1)};
#else
  float u = clamp(vMat.y / uH, 0.0, 1.0) * ${zKropka(PROBKI_PRZEKROJU - 1)};
#endif
  int i = min(int(u), ${PROBKI_PRZEKROJU - 2});
  float s = mix(texelFetch(uRozklad, ivec2(i, 0), 0).r, texelFetch(uRozklad, ivec2(i + 1, 0), 0).r, u - float(i));
  vec3 kolor = uTryb == 4 ? kolorTemperatury(vMat.yz) : kolorNaprezenia(wzgledneBetonu(s));
  kolor = oswietl(kolor, mix(n, vec3(0.36, 0.80, 0.48), 0.45), normalize(cameraPosition - vSwiat), 0.0, 1.0);
  kolor *= mix(1.0, faktura(vMat.zy), 1.5);
  /* Oś obojętna kreską przerywaną. */
  float px = fwidth(vMat.y);
  float kreska = step(fract(vMat.z / (px * 11.0)), 0.6) * (1.0 - smoothstep(0.6, 1.4, abs(vMat.y - uYOsi) / px));
#ifdef PRZESTRZEN
  if (ukosnie) {
    vec2 k = uPlaszczyzna.yz / max(length(uPlaszczyzna.yz), 1e-6);
    kreska = uSkrajne.x > 0.0 || uSkrajne.y < 0.0 ? 0.0
      : step(fract(dot(vMat.yz, vec2(-k.y, k.x)) / (px * 11.0)), 0.6) * (1.0 - smoothstep(0.6, 1.4, abs(e) / max(fwidth(e), 1e-9)));
    gl_FragColor = vec4(mix(kolor, uLinia, uTryb == 4 ? 0.0 : kreska * 0.8), 1.0);
  } else
#endif
  gl_FragColor = vec4(mix(kolor, uLinia, uYOsi < 0.0 || uTryb == 4 ? 0.0 : kreska * 0.8), 1.0);
  ${WYJSCIE}
}`;

const KOLO_V = /* glsl */ `
attribute vec4 aPret;
varying float vGrupa, vR;
varying vec2 vKolo, vSrodek;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vGrupa = aPret.x;
  vSrodek = instanceMatrix[3].yz;
  vKolo = position.yz;
  /* Tuż przed powierzchnią betonu, żeby oba koła nie walczyły o ten sam piksel. */
  vec3 s = odksztalc(vec3(uX, p.yz)) + vec3(0.0015, 0.0, 0.0);
  bool jest = aPret.z <= uX && uX <= aPret.w;
  gl_Position = jest ? projectionMatrix * viewMatrix * vec4(s, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const KOLO_F = /* glsl */ `
${SIGMA_PRETA}
uniform vec3 uLinia, uBeton;
varying float vGrupa;
varying vec2 vKolo, vSrodek;
void main() {
  float r = length(vKolo);
  float brzeg = smoothstep(1.0 - 1.6 * fwidth(r), 1.0 - 0.6 * fwidth(r), r);
  /* Pręt ma temperaturę betonu wokół siebie, więc w jej kolorze byłby niewidoczny. */
  vec3 kolor = uTryb == 4 ? uBeton : kolorNaprezenia(sigmaPreta(vGrupa, uX, vSrodek) / uFy);
  gl_FragColor = vec4(mix(kolor, uLinia, brzeg * 0.75), 1.0);
  ${WYJSCIE}
}`;

const WYPOSAZENIE_V = /* glsl */ `
attribute vec3 aJazda; /* do jakiej wysokości stoi, od jakiej idzie za belką, 1 = przykręcone do belki */
attribute vec4 aCecha; /* x i y zaczepu, numer elementu, 1 = neutralny. Podpora ma y = 0, utwierdzenie poniżej zera, a obciążenie jest wyżej. */
varying vec3 vN, vSwiat;
varying float vZaczep, vElement, vNeutralny, vWidac;
void main() {
  bool podpora = aCecha.y <= 0.0;
  vSwiat = (instanceMatrix * vec4(position, 1.0)).xyz;
  vWidac = 1.0;
  bool przykrecona = aJazda.z > 0.5;
  vec3 obrocona = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz),
    dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));
  if (przykrecona && uRozpad < 0.5) vSwiat = przykrecone(vSwiat, aCecha.x);
  else if (przykrecona && !podpora) vSwiat = przykreconePoPeknieciu(vSwiat, aCecha.x, obrocona);
  else if (podpora) vSwiat = mix(vSwiat, podSpodem(vSwiat, aCecha.x, aCecha.w > 0.5 || aCecha.y < 0.0), clamp((vSwiat.y - aJazda.x) / (aJazda.y - aJazda.x), 0.0, 1.0));
  else {
    /* Siła na wsporniku stoi obok belki i przy skręcaniu idzie z nim w dół, więc liczy się też jej odległość od osi. */
    vec3 zaczep = vec3(aCecha.xy, instanceMatrix[3].z);
#ifdef PRZESTRZEN
    vSwiat = zaczepiony(zaczep) + przechyl(vSwiat - zaczep);
#else
    vSwiat += zaczepiony(zaczep) - zaczep;
#endif
    vWidac = trzymaSie(aCecha.x);
  }
  vN = obrocona;
#ifdef PRZESTRZEN
  /* Cokół stoi prosto także pod belką przechyloną, a płyta, wałek i obciążenia są w jej osiach. */
  if (podpora && aCecha.w < 0.5 && !przykrecona) vSwiat = przechyl(vSwiat);
  if (aCecha.w < 0.5 && !przykrecona) vN = przechyl(vN);
#endif
  if (przykrecona && uRozpad < 0.5) vN = obroc(vN, aCecha.x);
  vZaczep = aCecha.x;
  vElement = aCecha.z;
  vNeutralny = aCecha.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const WYPOSAZENIE_F = /* glsl */ `
uniform vec3 uChwyt, uChwytMocny, uCokol;
uniform vec2 uElement; /* wskazany i zaznaczony */
varying vec3 vN, vSwiat;
varying float vZaczep, vElement, vNeutralny, vWidac;
void main() {
  if (vWidac < 0.01) discard;
  bool wybrany = abs(vElement - uElement.x) < 0.5 || abs(vElement - uElement.y) < 0.5;
  vec3 kolor = vNeutralny > 0.5 ? uCokol : wybrany ? uChwytMocny : uChwyt;
  vec3 v = normalize(cameraPosition - vSwiat);
  kolor = oswietl(kolor, normalize(vN), v, vNeutralny > 0.5 ? 0.0 : 0.12, 24.0);
  gl_FragColor = vec4(kolor, vWidac * (vZaczep > uCiecie ? 0.22 : 1.0));
  ${WYJSCIE}
}`;

const PAS_V = /* glsl */ `
attribute vec2 aPas;
varying float vElement, vWysokosc, vX, vWidac, vCzesc;
void main() {
  vWidac = trzymaSie(position.x);
  vCzesc = uRozpad < 0.5 ? 0.0 : float(czescPod(position.x));
  vElement = aPas.x;
  vWysokosc = aPas.y;
  vX = position.x;
  vec3 zaczep = vec3(position.x, uH, position.z);
#ifdef PRZESTRZEN
  gl_Position = projectionMatrix * viewMatrix * vec4(zaczepiony(zaczep) + przechyl(position - zaczep), 1.0);
#else
  gl_Position = projectionMatrix * viewMatrix * vec4(position + zaczepiony(zaczep) - zaczep, 1.0);
#endif
}`;

const PAS_F = /* glsl */ `
uniform vec3 uChwyt, uChwytMocny;
uniform vec2 uElement;
varying float vElement, vWysokosc, vX, vWidac, vCzesc;
void main() {
  /* Między dwiema częściami pasmo jest przerwane, a nie rozciągnięte. */
  if (abs(vCzesc - round(vCzesc)) > 0.001) discard;
  bool wybrany = abs(vElement - uElement.x) < 0.5 || abs(vElement - uElement.y) < 0.5;
  float px = fwidth(vWysokosc);
  float krawedz = smoothstep(1.0 - 2.4 * px, 1.0 - 1.4 * px, vWysokosc);
  float krycie = mix(wybrany ? 0.24 : 0.08, 1.0, krawedz) * vWidac * (vX > uCiecie ? 0.25 : 1.0);
  gl_FragColor = vec4(wybrany ? uChwytMocny : uChwyt, krycie);
  ${WYJSCIE}
}`;

const RAMKA_V = /* glsl */ `
varying vec3 vN, vSwiat;
void main() {
  vSwiat = position + vec3(uX, 0.0, 0.0);
  vN = normal;
  /* Gdy belka pękła, ramka stoi tam, gdzie wskazał ją użytkownik, a nie jedzie z kawałkiem. */
  if (uRozpad < 0.5) {
    vN = obroc(normal, uX);
    vSwiat = odksztalc(vSwiat);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vSwiat, 1.0);
}`;

const RAMKA_F = /* glsl */ `
uniform vec3 uChwyt;
varying vec3 vN, vSwiat;
void main() {
  gl_FragColor = vec4(oswietl(uChwyt, normalize(vN), normalize(cameraPosition - vSwiat), 0.0, 1.0), 1.0);
  ${WYJSCIE}
}`;

/**
 * Wykres na bryle wychodzi z tej ściany, która jest rozciągana: w pionie od spodu albo od góry, w bok od przodu albo od tyłu.
 * Wysokość czyta z tablicy pól, więc przeciąganie obciążenia nie rusza geometrii. Linie są wstęgami o stałej grubości na ekranie.
 */
const WYKRES_V = /* glsl */ `
attribute vec4 aWykres; /* płaszczyzna (0 = pion, 1 = bok), 0 przy ścianie i 1 na wykresie, bok wstęgi, grubość w pikselach (0 = wypełnienie) */
uniform vec3 uSciany; /* przód, tył i wysokość, na której wykres wychodzi ze ściany bocznej, m */
uniform vec2 uEkran;
varying float vStrona, vPol, vBok;
#ifndef PRZESTRZEN
vec3 przechyl(vec3 p) { return p; }
#endif
vec3 miejsce(float x, float t, out float v) {
  vec4 b = pole(${W_BOK}, x);
  bool wBok = aWykres.x > 0.5;
  v = wBok ? b.w : b.z;
  vec3 sciana = wBok ? vec3(x, uSciany.z, v < 0.0 ? uSciany.y : uSciany.x) : vec3(x, v < 0.0 ? uH : 0.0, 0.0);
  return odksztalc(sciana) + przechyl(wBok ? vec3(0.0, 0.0, v * t) : vec3(0.0, -v * t, 0.0));
}
void main() {
  float v, obok, x = position.x, t = aWykres.y;
  vec3 swiat = miejsce(x, t, v);
  vStrona = v < 0.0 ? -1.0 : 1.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(swiat, 1.0);
  vPol = 0.5 * aWykres.w;
  vBok = aWykres.z * (vPol + 1.0);
  if (aWykres.w > 0.0) {
    /* Kreska stoi w poprzek, a wykres i jego podstawa biegną wzdłuż belki. */
    bool kreska = aWykres.w < 1.25;
    float e = x > 0.5 * uL ? -0.002 * uL : 0.002 * uL;
    vec3 dalej = kreska ? przechyl(aWykres.x > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0)) : miejsce(x + e, t, obok) - swiat;
    vec4 b = projectionMatrix * viewMatrix * vec4(swiat + dalej * (kreska ? 0.01 : 1.0), 1.0);
    vec2 k = normalize((b.xy / b.w - gl_Position.xy / gl_Position.w) * uEkran + 1e-6);
    gl_Position.xy += vec2(-k.y, k.x) * vBok * 2.0 / uEkran * gl_Position.w;
  }
}`;

const WYKRES_F = /* glsl */ `
uniform vec3 uTlo, uWykres;
varying float vStrona, vPol, vBok;
void main() {
  /* Tam, gdzie wartość zmienia znak, wykres przechodzi na drugą ścianę. Łącznik przez beton nic by nie znaczył. */
  if (abs(vStrona) < 0.999) discard;
  if (vPol <= 0.0) gl_FragColor = vec4(uTlo, 0.72);
  else gl_FragColor = vec4(uWykres, (vPol < 0.7 ? 0.6 : 1.0) * (1.0 - smoothstep(vPol - 0.5, vPol + 0.5, abs(vBok))));
  ${WYJSCIE}
}`;

const CIEN_V = /* glsl */ `
varying vec2 vP;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vP = p.xz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

/* Cień prostokąta oświetlonego miękko z góry ma wzór zamknięty, więc nie trzeba mapy cieni. Im niżej wisi bryła, tym ostrzejszy. */
const CIEN_F = /* glsl */ `
uniform vec3 uCien;
uniform vec4 uBryly[${NAJWIECEJ_BRYL_CIENIA}]; /* x od, x do, połowa szerokości, wysokość nad podłogą */
uniform vec3 uStopy[8]; /* x środka, połowa długości, połowa szerokości */
uniform int uIleBryl, uIleStop;
varying vec2 vP;
float krawedz(float d, float s) { return 0.5 + 0.5 * tanh(1.2 * d / s); }
float prostokat(vec2 p, vec2 a, vec2 b, float s) {
  return krawedz(p.x - a.x, s) * krawedz(b.x - p.x, s) * krawedz(p.y - a.y, s) * krawedz(b.y - p.y, s);
}
void main() {
  float c = 0.0;
  for (int i = 0; i < uIleBryl; i++) {
    vec4 b = uBryly[i];
    /* Cienie sąsiednich części dodają się na styku do cienia całej belki. */
    c = min(c + 0.42 * prostokat(vP, vec2(b.x, -b.z), vec2(b.y, b.z), 0.03 + 0.75 * b.w), 0.5);
  }
  for (int i = 0; i < uIleStop; i++) {
    vec3 s = uStopy[i];
    c = max(c, c * 0.5 + 0.40 * prostokat(vP, vec2(s.x - s.y, -s.z), vec2(s.x + s.y, s.z), 0.06 * uH + 0.03));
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
  const temperatura = tekstura(PUNKTY, PUNKTY, RedFormat);
  const ksztalt = tekstura(PROBKI_CZESCI, NAJWIECEJ_CZESCI, RGBAFormat);
  const czworki = (ile: number) => ({ value: Array.from({ length: ile }, () => new Vector4()) });
  const u = {
    uPola: { value: pola }, uRozklad: { value: rozklad },
    uTemperatura: { value: temperatura }, uPoleT: { value: new Vector4(0, 0, 1, 1) },
    uL: { value: 1 }, uH: { value: 1 }, uYc: { value: 0 }, uSkala: { value: 1 }, uSkret: { value: 1 }, uX: { value: 0 }, uCiecie: { value: BEZ_CIECIA },
    uObrot: { value: new Vector2(1, 0) }, uPlaszczyzna: { value: new Vector3() }, uSkrajne: { value: new Vector2() }, uSciany: { value: new Vector3() },
    uYOsi: { value: -1 }, uTryb: { value: 0 }, uSilaRys: { value: 1 }, uPelny: { value: 0 },
    uFc: { value: 1 }, uFct: { value: 1 }, uFy: { value: 1 }, uFyw: { value: 1 }, uEs: { value: 200 },
    uMapa: trojka(), uNaprezenia: trojka(),
    uZle: kolor(), uBeton: kolor(), uRysa: kolor(), uLinia: kolor(), uStal: kolor(), uStrzemie: kolor(), uCokol: kolor(),
    uChwyt: kolor(), uChwytMocny: kolor(), uCien: kolor(), uTlo: kolor(), uWykres: kolor(),
    uZebra: { value: 1 }, uZebraStrzemion: { value: 1 },
    uEkran: { value: new Vector2(1, 1) }, uElement: { value: new Vector2(-1, -1) },
    uWybor: { value: [-1, -1, -1, -1] },
    uBryly: czworki(NAJWIECEJ_BRYL_CIENIA), uIleBryl: { value: 0 }, uStopy: { value: Array.from({ length: 8 }, () => new Vector3()) }, uIleStop: { value: 0 },
    // Belka, która pękła: 1 od chwili pęknięcia, położenie i wygięcie części oraz czas do zerwania prętów.
    uPodpory: { value: Array.from({ length: 8 }, () => new Vector2(BEZ_CIECIA, 0)) },
    uRozpad: { value: 0 }, uKsztalt: { value: ksztalt }, uPoza: czworki(NAJWIECEJ_CZESCI), uSrodek: czworki(NAJWIECEJ_CZESCI),
    uGranice: { value: new Float32Array(NAJWIECEJ_CZESCI).fill(BEZ_CIECIA) }, uCzas: { value: 0 }, uZiarno: { value: 0.016 },
  };
  const material = (vertexShader: string, fragmentShader: string, opcje: ShaderMaterialParameters = {}, wlasne = {}) =>
    new ShaderMaterial({
      uniforms: { ...u, ...wlasne },
      vertexShader: WSPOLNE + RUCH + vertexShader,
      fragmentShader: WSPOLNE + SWIATLO + KOLORY + SZUM + fragmentShader,
      ...opcje,
    });
  const szklo: ShaderMaterialParameters = { transparent: true, depthWrite: false };

  const materialy = {
    // Tylne ściany rysujemy przed przednimi. W jednym materiale kolejność trójkątów zmieniałaby kolor bryły.
    betonTyl: material(BETON_V, BETON_F, { ...szklo, side: BackSide, defines: { PRZOD: '-1.0' } }),
    betonPrzod: material(BETON_V, BETON_F, { ...szklo, defines: { PRZOD: '1.0' } }),
    krawedzie: material(LINIE_V, LINIE_F, szklo, { uWPrzekroju: { value: 0 } }),
    slad: material(LINIE_V, LINIE_F, { ...szklo, defines: { PRZED_RUCHEM: '1' } }, { uWPrzekroju: { value: 0 } }),
    obwodka: material(LINIE_V, LINIE_F, szklo, { uWPrzekroju: { value: 1 } }),
    rysy: material(RYSY_V, RYSY_F, { ...szklo, side: DoubleSide }),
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
    wykres: material(WYKRES_V, WYKRES_F, { ...szklo, side: DoubleSide }),
    cien: material(CIEN_V, CIEN_F, szklo),
  };
  const rozpad = {
    beton: material(BETON_ROZPADU_V, BETON_ROZPADU_F, { side: DoubleSide }),
    /** Kawałek, który odpadł i leci sam. Jego położenie to macierz siatki. */
    luzny: material(BETON_ROZPADU_V, BETON_ROZPADU_F, { side: DoubleSide, defines: { LUZNY: '1' } }),
    krawedzie: material(LINIE_ROZPADU_V, LINIE_F, szklo, { uWPrzekroju: { value: 1 } }),
    rysy: material(RYSY_V, RYSY_F, { ...szklo, side: DoubleSide, defines: { ROZPAD: '1' } }),
    prety: material(STAL_ROZPADU_V, STAL_ROZPADU_F),
    strzemiona: material(STAL_ROZPADU_V, STAL_ROZPADU_F, { defines: { STRZEMIE: '1' } }),
  };
  /** Materiały, które mają drugi wariant. Pęknięta belka go nie potrzebuje, bo próba bada tylko zginanie w pionie. */
  const dwoiste: ShaderMaterial[] = Object.values(materialy);
  let przestrzen = false;
  const zWariantem = (m: ShaderMaterial, tak: boolean): ShaderMaterial => {
    const { PRZESTRZEN: _, ...reszta } = m.defines ?? {};
    m.defines = tak ? { ...reszta, PRZESTRZEN: '1' } : reszta;
    m.needsUpdate = true;
    return m;
  };
  return {
    uniformy: u,
    /** Przełącza wszystkie materiały na belkę zginaną w dwóch płaszczyznach albo z powrotem na zwykłą. */
    ustawPrzestrzen(tak: boolean): void {
      if (tak === przestrzen) return;
      przestrzen = tak;
      for (const m of dwoiste) zWariantem(m, tak);
    },
    /** Kopia w drugim wariancie, tylko po to, żeby karta graficzna przygotowała program, zanim będzie potrzebny. */
    blizniak: (m: ShaderMaterial): ShaderMaterial | null => (dwoiste.includes(m) ? zWariantem(m.clone(), !przestrzen) : null),
    pola,
    rozklad,
    temperatura,
    ksztalt,
    materialy,
    rozpad,
    /** Materiał strzemion zna swoją średnicę, bo od niej zależy rozstaw żeber. */
    materialStrzemion(srednica: number, polki: boolean): ShaderMaterial {
      const m = zWariantem(material(STRZEMIE_V, STAL + STRZEMIE_F, {}, { uFi: { value: srednica / 1000 }, uPolki: { value: polki ? 1 : 0 } }), przestrzen);
      dwoiste.push(m);
      m.addEventListener('dispose', () => { if (dwoiste.includes(m)) dwoiste.splice(dwoiste.indexOf(m), 1); });
      return m;
    },
    materialWyrozniony(co: 'pret' | 'strzemie', kolorWyroznienia: Color, pogrubPx: number, kreska: { value: number } | null = null): ShaderMaterial {
      const m = zWariantem(material(co === 'pret' ? PRET_V : STRZEMIE_V, STAL + WYROZNIENIE_F, kreska ? { defines: { WYROZNIONY: '1', PRZERYWANY: '1' }, depthTest: false, transparent: true } : { defines: { WYROZNIONY: '1' } }, { uPogrubPx: { value: pogrubPx }, uWyroznienie: { value: kolorWyroznienia }, uFi: { value: 0 }, uKreska: kreska ?? { value: 1 } }), przestrzen);
      dwoiste.push(m);
      m.addEventListener('dispose', () => { if (dwoiste.includes(m)) dwoiste.splice(dwoiste.indexOf(m), 1); });

      return m;
    },
    zwolnij(): void {
      pola.dispose();
      rozklad.dispose();
      temperatura.dispose();
      ksztalt.dispose();
      for (const m of [...Object.values(materialy), ...Object.values(rozpad)]) m.dispose();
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
