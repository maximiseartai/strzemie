/**
 * Ustawienie kamery. Kamera krąży wokół belki zawsze w tej samej odległości, a przybliża obiektywem, więc perspektywa się nie zmienia i nie da się
 * wjechać w beton. Wszystko liczy się od kadru, w którym przy bieżącym kącie widać całą belkę: przybliżenie 1 to ten kadr, a przesunięcie działa
 * tylko w granicach belki. Dlatego belki nie da się zgubić.
 */
import { Box3, MathUtils, Matrix4, type PerspectiveCamera, Vector3 } from 'three';
import type { Model } from '@strzemie/silnik';
import type { StanObrazu } from './most.ts';
import { modul, rozstawWyposazenie, szczytObciazen, wysokoscPodpor } from './obciazenia.ts';
import { odksztalc, przechyl } from './wskazanie.ts';

export type IdWidoku = 'start' | 'bok' | 'przod' | 'gora';

export const WIDOKI_KAMERY: readonly { id: IdWidoku; nazwa: string; klawisz: string }[] = [
  { id: 'start', nazwa: 'Z ukosa', klawisz: '0' },
  { id: 'bok', nazwa: 'Z boku', klawisz: '1' },
  { id: 'przod', nazwa: 'Z przodu', klawisz: '2' },
  { id: 'gora', nazwa: 'Z góry', klawisz: '3' },
];

/** Ile obrazu zasłaniają paski, px, i czy pod belką stoi pasek pękania. */
export interface Zaslonieta {
  lewo?: number;
  prawo: number;
  dol: number;
  pasek?: boolean;
  /** Prawda, gdy ktoś właśnie ciągnie krawędź paska. Obraz idzie wtedy za ręką, a każda inna zmiana jest płynna, w czasie i krzywej paska. */
  wReku?: boolean;
}

/** Obraz i to, co go w tej chwili zasłania, px. */
export interface Okno {
  szer: number;
  wys: number;
  lewo: number;
  prawo: number;
  dol: number;
  pasek: boolean;
  /** Czy za końcem belki stoją wartości obciążeń rozłożonych. */
  podpisy: boolean;
}

/** Radiany. Obrót wokół pionu od widoku z boku w stronę prawego końca belki i wzniesienie nad poziom. */
export interface Katy {
  obrot: number;
  wzniesienie: number;
}

interface Punkt {
  x: number;
  y: number;
}

const katy = (obrot: number, wzniesienie: number): Katy => ({ obrot: MathUtils.degToRad(obrot), wzniesienie: MathUtils.degToRad(wzniesienie) });

/** Odległość kamery jako wielokrotność przekątnej belki z podporami i obciążeniami. Bliżej jej koniec puchnie, a dużo dalej belka traci głębię. */
const ODLEGLOSC = 2.4;
/** Ile razy większa niż z boku może być belka widziana wzdłuż. Bez tego smukła belka przy obracaniu rzucałaby się na patrzącego. */
const NAJWYZEJ_WIEKSZA = 2;
/** Przejście między kadrem ograniczonym szerokością a ograniczonym wysokością. Im więcej, tym ciaśniejszy kadr i ostrzejsza zmiana tempa. */
const LAGODNOSC = 12;
/** Od takiego przybliżenia środek obrazu leży dokładnie na wybranym miejscu belki. Bliżej 1 wraca do środka całości. */
const PELNE_SKUPIENIE = 2;
/** Najmniejszy wycinek, jaki da się obejrzeć, jako część wysokości belki. Widać w nim pojedynczy pręt i strzemię. */
const NAJMNIEJSZY_WYCINEK = 0.35;

/**
 * Miejsce pod belką, px. W szerokim oknie zawsze takie samo, żeby kamera stała, gdy pasek pękania zastępuje legendę. W wąskim pasek jest
 * dwa razy wyższy od legendy, a jego miejsce, trzymane na zapas, zmniejszałoby belkę na każdym innym ekranie.
 */
const POD_BELKA = { zPaskiem: 148, zLegenda: 64, bezNiczego: 24, szerokie: 104 } as const;
/** Odstęp od krawędzi i miejsce na wartość za końcem belki, px. */
const BRZEG = { waskie: 16, szerokie: 24 } as const;
const PODPIS = { waskie: 48, szerokie: 72 } as const;
/** Między tymi szerokościami odstępy rosną płynnie, bo krawędź paska da się przeciągnąć przez całe to miejsce, px. */
const OD_WASKIEGO = 480;
const DO_SZEROKIEGO = 640;
/** W niższym obrazie pasek zakryłby samą belkę, więc go nie ma (`scena.module.css`), px. */
export const PASEK_OD = 224;
/** Miejsce na podpis siły, px. */
const NAD_BELKA = 36;
/** W bardzo niskim albo wąskim obrazie odstępy zabierają najwyżej taką jego część. */
const NAJWYZEJ_ODSTEPOW = 0.6;

/** Wysokość, z której patrzymy z ukosa, stopnie. Gdy belka zgina się też w bok, z niższej drugi wykres zasłaniałby całą przednią ścianę. */
const WZNIESIENIE = { zwykle: 17, dwaKierunki: 32, dwaKierunkiWaskie: 24 } as const;

/** Jak daleko od belki sięga wykres na bryle, jako część wysokości podpór. Mniej niż cała, więc nie przebija podłogi. */
export const WYKRES_DO_PODLOGI = 0.8;

// ---------------------------------------------------------------- co ma być widać

/** Belka z podporami i obciążeniami, widziana przez kamerę. */
export interface Obiekt {
  /** Punkty, które razem obejmują wszystko, m. */
  punkty: readonly Vector3[];
  /** Punkt, wokół którego krąży kamera. */
  srodek: Vector3;
  odleglosc: number;
  /** Szerokość widziana z boku, jako tangens kąta. */
  zBoku: number;
  wysokoscBelki: number;
  /** Najbliższe miejsce na samej belce, ugiętej tak, jak ją widać. */
  naBelke: (p: Vector3) => Vector3;
}

const naroza = ({ min, max }: Box3): Vector3[] => [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new Vector3(x, y, z))));
const pudlo = (x0: number, x1: number, y0: number, y1: number, zz: number) => new Box3(new Vector3(x0, y0, -zz), new Vector3(x1, y1, zz));
const szerokoscBelki = ({ geometria }: Model) => Math.max(...geometria.pasma.map((p) => p.b)) / 1000;

/**
 * Wszystko, co ma się mieścić w obrazie. Miejsce nad belką i pod nią nie zależy od wartości obciążeń, więc kadr stoi, gdy ktoś przeciąga siłę.
 * Rzeczy, które wystają poza to miejsce, na przykład płyta balkonu obok belki, dochodzą z tego, co naprawdę stoi na obrazie.
 */
export function obiektZBelki(model: Model, podloga = wysokoscPodpor(model), dwaKierunki = false, naBelke = przyciagnij(model)): Obiekt {
  const { dlugosc: L, podpory } = model.projekt.belka;
  const h = model.geometria.h / 1000;
  const b = szerokoscBelki(model);
  // Ściana, w której belka jest utwierdzona, sięga dalej niż podpora.
  const zaKoncem = (x: number) => (podpory.some((p) => p.rodzaj === 'utwierdzenie' && p.x === x) ? 0.65 : 0.2) * h;
  const glowne = pudlo(-zaKoncem(0), L + zaKoncem(L), -podloga, szczytObciazen(model), b / 2);
  const { elementy, pudla } = rozstawWyposazenie(model, podloga);
  const kostka = naroza(pudlo(-0.5, 0.5, -0.5, 0.5, 0.5));
  const stoi = [...elementy.flatMap((e) => e.punkty.map((p) => p.clone())), ...pudla.flatMap(({ macierz }) => kostka.map((p) => p.clone().applyMatrix4(macierz)))];
  // Belka na spadku dachu jest przechylona razem z obciążeniami, a podpory stoją prosto.
  const belka = [...naroza(pudlo(0, L, 0, h, b / 2)), ...stoi].map((p) => przechyl(model, p.clone()));
  const poza = [...stoi, ...belka].filter((p) => !glowne.containsPoint(p));
  const punkty = [
    ...naroza(glowne), ...(poza.length > 0 ? naroza(new Box3().setFromPoints(poza)) : []),
    // Wykres w bok wychodzi przed belkę, a siła z boku stoi za nią.
    ...(dwaKierunki ? naroza(pudlo(0, L, 0, h, b / 2 + Math.max(0.7 * modul(model), WYKRES_DO_PODLOGI * podloga))) : []),
  ];
  const calosc = new Box3().setFromPoints(punkty);
  const bezSzerokosci = { punkty, srodek: calosc.getCenter(new Vector3()), odleglosc: ODLEGLOSC * calosc.getSize(new Vector3()).length() };
  const xs = punkty.map((p) => rzut(bezSzerokosci, { obrot: 0, wzniesienie: 0 }, p).x);
  return { ...bezSzerokosci, zBoku: Math.max(...xs) - Math.min(...xs), wysokoscBelki: h, naBelke };
}

/** Najbliższe miejsce na belce do podanego punktu. Bez `obraz` belka jest prosta. `doX` to miejsce, w którym belka jest przecięta. */
export function przyciagnij(model: Model, obraz?: StanObrazu, doX = model.projekt.belka.dlugosc): (p: Vector3) => Vector3 {
  const { h, yc, szerokoscCalkowita: { od, do: do_ } } = model.geometria;
  return (p) => {
    const q = przechyl(model, p.clone(), true);
    q.x = MathUtils.clamp(q.x, 0, doX);
    const os = new Vector3(q.x, yc / 1000, 0);
    const ruch = obraz ? przechyl(model, odksztalc({ model, obraz }, os), true).sub(os) : new Vector3();
    q.y = MathUtils.clamp(q.y, ruch.y, ruch.y + h / 1000);
    q.z = MathUtils.clamp(q.z, ruch.z + od / 1000, ruch.z + do_ / 1000);
    return przechyl(model, q);
  };
}

// ---------------------------------------------------------------- kadr całej belki

/** Osie kamery: w prawo, w górę i od belki do kamery. Policzone wprost, więc widok dokładnie z góry niczym się nie wyróżnia. */
function osie({ obrot: a, wzniesienie: w }: Katy): [prawo: Vector3, gora: Vector3, tyl: Vector3] {
  return [
    new Vector3(Math.cos(a), 0, -Math.sin(a)),
    new Vector3(-Math.sin(a) * Math.sin(w), Math.cos(w), -Math.cos(a) * Math.sin(w)),
    new Vector3(Math.sin(a) * Math.cos(w), Math.sin(w), Math.cos(a) * Math.cos(w)),
  ];
}

/** Gdzie kamera widzi punkt: tangensy kątów od osi obrazu, y w górę. */
function rzut({ srodek, odleglosc }: Pick<Obiekt, 'srodek' | 'odleglosc'>, k: Katy, p: Vector3): Punkt {
  const [prawo, gora, tyl] = osie(k);
  const d = p.clone().sub(srodek);
  const glebokosc = odleglosc - d.dot(tyl);
  return { x: d.dot(prawo) / glebokosc, y: d.dot(gora) / glebokosc };
}

/** Ile pikseli ma jednostka rzutu i jakie jego miejsce wypada na jakim pikselu. */
interface Kadr {
  skala: number;
  srodek: Punkt;
  px: Punkt;
}

/** Odstęp od krawędzi wolnego miejsca, px. */
const brzeg = ({ szer, lewo, prawo }: Okno) => MathUtils.lerp(BRZEG.waskie, BRZEG.szerokie, MathUtils.smoothstep(szer - lewo - prawo, OD_WASKIEGO, DO_SZEROKIEGO));

/** Część obrazu, której nic nie zasłania, bez odstępów od krawędzi, px. */
export function wolneMiejsce(okno: Okno, k: Katy): { lewa: number; gora: number; szer: number; wys: number } {
  const { szer, wys, lewo, prawo, dol, pasek, podpisy } = okno;
  const szerokie = MathUtils.smoothstep(szer - lewo - prawo, OD_WASKIEGO, DO_SZEROKIEGO);
  // Wartości stoją za tym końcem belki, który jest dalej od środka. Widać je z obu stron, ale nie wtedy, gdy patrzy się wzdłuż belki albo z góry.
  const zBoku = Math.cos(k.obrot) * Math.cos(k.wzniesienie);
  const naPodpis = podpisy ? MathUtils.lerp(PODPIS.waskie, PODPIS.szerokie, szerokie) * MathUtils.smoothstep(Math.abs(zBoku), 0.1, 0.3) : 0;
  const pod = MathUtils.lerp(!pasek ? POD_BELKA.zLegenda : wys >= PASEK_OD ? POD_BELKA.zPaskiem : POD_BELKA.bezNiczego, POD_BELKA.szerokie, szerokie);
  const os = (od: number, calosc: number, przed: number, za: number) => {
    const u = Math.min(1, (NAJWYZEJ_ODSTEPOW * calosc) / (przed + za));
    return [od + przed * u, calosc - (przed + za) * u] as const;
  };
  const b = brzeg(okno);
  const [lewa, wolnaSzer] = os(lewo, szer - lewo - prawo, b + (zBoku < 0 ? naPodpis : 0), b + (zBoku > 0 ? naPodpis : 0));
  const [gora, wolnaWys] = os(0, wys - dol, NAD_BELKA, pod);
  return { lewa, gora, szer: wolnaSzer, wys: wolnaWys };
}

/** Największy kadr, w którym cała belka mieści się w wolnym miejscu, ze środkiem w jego środku. Przy obracaniu zmienia się płynnie, bez załamań. */
function kadrCalosci(o: Obiekt, okno: Okno, k: Katy): Kadr {
  const xy = o.punkty.map((p) => rzut(o, k, p));
  const [x0, x1] = [Math.min(...xy.map((p) => p.x)), Math.max(...xy.map((p) => p.x))];
  const [y0, y1] = [Math.min(...xy.map((p) => p.y)), Math.max(...xy.map((p) => p.y))];
  const w = wolneMiejsce(okno, k);
  const potrzeby = [(x1 - x0) / w.szer, (y1 - y0) / w.wys, o.zBoku / (NAJWYZEJ_WIEKSZA * w.szer)];
  // Norma jest nie mniejsza od żadnej z potrzeb, więc całość mieści się zawsze. Liczona względem największej, żeby nie zniknęła w zaokrągleniach.
  const naj = Math.max(...potrzeby);
  const skala = 1 / (naj * potrzeby.reduce((s, v) => s + (v / naj) ** LAGODNOSC, 0) ** (1 / LAGODNOSC));
  return { skala, srodek: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, px: { x: w.lewa + w.szer / 2, y: w.gora + w.wys / 2 } };
}

/** Miejsce na belce, które kamera widzi najbliżej punktu rzutu. */
function miejsceNaBelce(o: Obiekt, k: Katy, { x, y }: Punkt): Vector3 {
  const [prawo, gora, tyl] = osie(k);
  const kamera = o.srodek.clone().addScaledVector(tyl, o.odleglosc);
  const promien = new Vector3().addScaledVector(prawo, x).addScaledVector(gora, y).sub(tyl).normalize();
  let p = kamera.clone().addScaledVector(promien, o.odleglosc);
  let naBelce = o.naBelke(p);
  // Na przemian najbliższy punkt belki i najbliższy punkt promienia. Oba zbiory są wypukłe, więc ciąg dochodzi do najbliższej pary.
  for (let i = 0; i < 40 && naBelce.distanceToSquared(p) > 1e-14; i++) {
    const nowy = kamera.clone().addScaledVector(promien, naBelce.clone().sub(kamera).dot(promien));
    if (nowy.distanceToSquared(p) < 1e-14) break;
    p = nowy;
    naBelce = o.naBelke(p);
  }
  return naBelce;
}

// ---------------------------------------------------------------- gotowe widoki

/** Z której strony patrzy kamera. Zawsze na całą belkę, także przeciętą. */
export function katyWidoku(widok: IdWidoku, model: Model, { szer, wys, lewo, prawo }: Okno, dwaKierunki: boolean, przeciety: boolean): Katy {
  switch (widok) {
    case 'start': {
      // Im bardziej wzdłuż belki, tym większa jest powierzchnia cięcia. Jeszcze dalej zasłaniałaby ją odcięta część.
      if (przeciety) return katy(62, 16);
      // Smukła belka z boku byłaby kreską, więc im smuklejsza i im węższe okno, tym bardziej patrzymy wzdłuż niej.
      const { dlugosc: L, podpory } = model.projekt.belka;
      const wolna = szer - lewo - prawo;
      const najdalej = MathUtils.clamp(26 + (1.6 * L) / modul(model) - 13 * (wolna / wys - 1.6), 28, 68);
      // Ściana przy prawym końcu zasłania to, co jest tuż za nią, a tam belka pęka najczęściej. Im bardziej z boku patrzymy, tym mniej zasłania.
      // Z wyższego miejsca smukła belka nie jest już kreską, a patrząc wzdłuż niej nie widać, w którą stronę wychodzi wykres w bok.
      const sciana = podpory.some((p) => p.rodzaj === 'utwierdzenie' && p.x === L);
      const obrot = sciana ? Math.min(najdalej, 30) : dwaKierunki ? Math.min(najdalej, 40) : najdalej;
      // Obciążenie przed belką z góry wygląda, jakby wisiało na jej boku. Z niskiego punktu widać je nad nią.
      const przedBelka = model.projekt.obciazenia.some((o) => (o.rodzaj === 'sila' || o.rodzaj === 'liniowe') && o.mimosrod > 500 * szerokoscBelki(model));
      const zDwoma = wolna < DO_SZEROKIEGO ? WZNIESIENIE.dwaKierunkiWaskie : WZNIESIENIE.dwaKierunki;
      return katy(obrot, dwaKierunki ? zDwoma : przedBelka ? 6 : WZNIESIENIE.zwykle);
    }
    case 'bok':
      return katy(0, 0);
    case 'gora':
      return katy(0, 90);
    case 'przod':
      return katy(90, 0);
    default:
      return widok satisfies never;
  }
}

// ---------------------------------------------------------------- ruch

const PRZEJSCIE = 0.4;
const POWROT = 0.3;
/** Jak długo wygasa puszczony ruch, s. */
const WYGASANIE = 0.2;
/** Kółko daje skoki, więc przybliżenie dochodzi do nich przez tyle, s. */
const DOJAZD = 0.06;
/** Tyle ciszy po ostatnim obrocie kółka znaczy, że gest się skończył, s. */
const KONIEC_KOLKA = 0.14;
/** Naciągnięty kadr całej belki zatrzymuje się tyle przed krawędzią, więc belka zostaje w nim cała także w trakcie, px. */
const PRZED_KRAWEDZIA = 4;
/** O tyle da się oddalić poza całość, jako logarytm przybliżenia. */
const GUMA_ODDALENIA = 0.1;
const NAJDALEJ = -0.6;
/** Tak małe przybliżenie to dla oka cała belka, więc po geście znika, logarytm. */
const PRAWIE_CALA = 0.06;

/** Sprężyna z tłumieniem krytycznym, policzona dokładnie, więc długa klatka jej nie rozchwieje. */
function sprezyna(x: number, v: number, cel: number, dt: number, odpowiedz: number): [x: number, v: number] {
  const w = (2 * Math.PI) / odpowiedz;
  const d = x - cel;
  const t = (v + w * d) * dt;
  const e = Math.exp(-w * dt);
  return [cel + (d + t) * e, (v - w * t) * e];
}

/** Opór: na początku idzie za ręką, potem coraz słabiej i nigdy dalej niż `granica`. */
const guma = (v: number, granica: number) => (granica * v) / (granica + v);
const bezGumy = (v: number, granica: number) => (granica * v) / Math.max(granica - v, 1e-3);
const zDlugoscia = ({ x, y }: Punkt, f: (dl: number) => number): Punkt => {
  const dl = Math.hypot(x, y);
  return dl < 1e-6 ? { x: 0, y: 0 } : { x: (x * f(dl)) / dl, y: (y * f(dl)) / dl };
};

/** Jaką część drogi od środka całości do wybranego miejsca przebył środek obrazu. */
const skupienie = (s: number) => MathUtils.clamp((1 - 1 / s) / (1 - 1 / PELNE_SKUPIENIE), 0, 1);

interface Cel extends Katy {
  z: number;
}

const KRAWEDZIE = ['lewo', 'prawo', 'dol'] as const;
type Krawedzie = Pick<Okno, (typeof KRAWEDZIE)[number]>;
const krawedzie = ({ lewo, prawo, dol }: Krawedzie): Krawedzie => ({ lewo, prawo, dol });

/** To, czego potrzebuje kamera three.js. `srodek` to miejsce rzutu na środku obrazu. */
export interface Ujecie extends Katy {
  skala: number;
  srodek: Punkt;
}

/**
 * Stan kamery i jego ruch. Bez przeglądarki: dostaje przesunięcia w pikselach i czas, oddaje ujęcie. Każdy ruch rusza z tego, co widać, więc da się
 * go przerwać i zawrócić w dowolnej chwili.
 */
export class RuchKamery {
  obiekt: Obiekt;
  okno: Okno;
  /** Bez rozpędu, sprężyn i przejść (`prefers-reduced-motion`). */
  bezRuchu = false;
  /** Ruch paska, który zasłania obraz: ile trwa, s, i jak przyspiesza. */
  ruchPaska: { czas: number; krzywa: (t: number) => number } = { czas: 0.24, krzywa: (t) => t };
  katy: Katy = { obrot: 0, wzniesienie: 0 };
  private predkosc: Punkt = { x: 0, y: 0 };
  /** Logarytm przybliżenia. Zero to cała belka, mniej to naciągnięta guma. */
  private z = 0;
  private vz = 0;
  /** Miejsce na belce, na które patrzy przybliżona kamera. */
  private punkt: Vector3;
  /** Naciągnięcie kadru poza belkę, px na ekranie. */
  private naciag: Punkt = { x: 0, y: 0 };
  private vNaciagu: Punkt = { x: 0, y: 0 };
  /** Rozpęd puszczonego przesunięcia, px/s. */
  private rozped: Punkt = { x: 0, y: 0 };
  /** Różnica między tym, co było widać przed skokiem układu, a nowym kadrem. Znika płynnie. */
  private reszta = { x: 0, y: 0, ln: 0, vx: 0, vy: 0, vln: 0 };
  /** Paski w drodze: skąd i dokąd jadą ich krawędzie i jak dawno ruszyły. */
  private paski: { od: Krawedzie; do_: Krawedzie; t: number } | null = null;
  private cel: Cel | null = null;
  private dojazd: { z: number; px: Punkt; cisza: number } | null = null;
  private trzymana = false;

  constructor(obiekt: Obiekt, okno: Okno) {
    this.obiekt = obiekt;
    this.okno = okno;
    this.punkt = obiekt.naBelke(obiekt.srodek);
  }

  /** Ile razy bliżej niż cała belka. */
  get przyblizenie(): number {
    return Math.exp(this.z >= 0 ? this.z : -guma(-this.z, GUMA_ODDALENIA));
  }

  /** Czy widać tylko część belki. W przejściu liczy się to, dokąd zmierza. */
  get czesc(): boolean {
    return (this.cel?.z ?? this.dojazd?.z ?? this.z) > PRAWIE_CALA;
  }

  get wPrzejsciu(): boolean {
    return this.cel !== null;
  }

  // -------------------------------------------------------------- to, co widać

  private kadr(): Kadr {
    const calosc = kadrCalosci(this.obiekt, this.okno, this.katy);
    const s = this.przyblizenie;
    const u = skupienie(s);
    const a = rzut(this.obiekt, this.katy, this.punkt);
    const { x, y, ln } = this.reszta;
    return {
      skala: calosc.skala * s * Math.exp(ln),
      srodek: { x: calosc.srodek.x + (a.x - calosc.srodek.x) * u, y: calosc.srodek.y + (a.y - calosc.srodek.y) * u },
      px: { x: calosc.px.x + this.naciag.x + x, y: calosc.px.y + this.naciag.y + y },
    };
  }

  ujecie(): Ujecie {
    const { skala, srodek, px } = this.kadr();
    return { ...this.katy, skala, srodek: { x: srodek.x + (this.okno.szer / 2 - px.x) / skala, y: srodek.y - (this.okno.wys / 2 - px.y) / skala } };
  }

  /** Wybiera miejsce na belce tak, żeby środkiem obrazu był podany punkt rzutu. Gdy leży poza belką, bierze najbliższe. */
  private skieruj(srodek: Punkt): void {
    const u = skupienie(this.przyblizenie);
    if (u === 0) return;
    const calosc = kadrCalosci(this.obiekt, this.okno, this.katy).srodek;
    this.punkt = miejsceNaBelce(this.obiekt, this.katy, { x: calosc.x + (srodek.x - calosc.x) / u, y: calosc.y + (srodek.y - calosc.y) / u });
  }

  // -------------------------------------------------------------- gesty

  /** Ręka złapała obraz. Wszystko, co się ruszało, staje w miejscu. */
  chwyc(): void {
    this.trzymana = true;
    this.zatrzymaj();
  }

  private zatrzymaj(): void {
    this.cel = null;
    this.dojazd = null;
    this.predkosc = { x: 0, y: 0 };
    this.rozped = { x: 0, y: 0 };
    this.vNaciagu = { x: 0, y: 0 };
    this.vz = 0;
  }

  /** Prędkości z chwili puszczenia, px/s. */
  pusc(obrot?: Punkt, przesuniecie?: Punkt): void {
    this.trzymana = false;
    if (this.bezRuchu) return;
    if (obrot) {
      const k = this.czulosc();
      this.predkosc = { x: -obrot.x * k, y: obrot.y * k };
    }
    if (przesuniecie && this.czesc) this.rozped = { ...przesuniecie };
  }

  /** Radiany na piksel. Przeciągnięcie przez krótszy bok obrazu obraca belkę trochę ponad pół obrotu. */
  private czulosc(): number {
    return (1.2 * Math.PI) / MathUtils.clamp(Math.min(this.okno.szer, this.okno.wys), 320, 800);
  }

  obroc(dx: number, dy: number): void {
    const k = this.czulosc();
    this.obrocO(-dx * k, dy * k);
  }

  /** Najniżej kamera stoi na wysokości środka belki z podporami, więc nigdy nie patrzy spod podłogi. */
  private obrocO(obrot: number, wzniesienie: number): void {
    this.katy = { obrot: this.katy.obrot + obrot, wzniesienie: MathUtils.clamp(this.katy.wzniesienie + wzniesienie, 0, Math.PI / 2) };
  }

  przesun(dx: number, dy: number): void {
    const { skala, srodek } = this.kadr();
    const granica = brzeg(this.okno) - PRZED_KRAWEDZIA;
    const nadmiar = zDlugoscia(this.naciag, (d) => bezGumy(d, granica));
    const chciany = { x: srodek.x - (nadmiar.x + dx) / skala, y: srodek.y + (nadmiar.y + dy) / skala };
    this.skieruj(chciany);
    // To, czego belka nie pozwoliła przesunąć, naciąga kadr.
    const { srodek: jest } = this.kadr();
    this.naciag = zDlugoscia({ x: (jest.x - chciany.x) * skala, y: (chciany.y - jest.y) * skala }, (d) => guma(d, granica));
  }

  /** Przybliża tak, że punkt pod palcami zostaje pod nimi, o ile pozwalają na to granice belki. */
  przybliz(px: Punkt, ile: number): void {
    const przed = this.kadr();
    this.z = MathUtils.clamp(this.z + ile, NAJDALEJ, this.najblizej());
    const { skala } = this.kadr();
    const od = { x: px.x - przed.px.x, y: px.y - przed.px.y };
    const zmiana = 1 / przed.skala - 1 / skala;
    this.skieruj({ x: przed.srodek.x + od.x * zmiana, y: przed.srodek.y - od.y * zmiana });
  }

  /** Obrót kółka: to samo co `przybliz`, tylko rozłożone na kilka klatek. */
  kolko(px: Punkt, ile: number): void {
    if (this.bezRuchu) {
      this.przybliz(px, ile);
      this.z = Math.max(this.z, 0);
      return;
    }
    const z = this.dojazd?.z ?? this.z;
    this.zatrzymaj();
    this.dojazd = { z: MathUtils.clamp(z + ile, NAJDALEJ, this.najblizej()), px, cisza: 0 };
  }

  private najblizej(): number {
    const { skala } = kadrCalosci(this.obiekt, this.okno, this.katy);
    const wycinek = NAJMNIEJSZY_WYCINEK * this.obiekt.wysokoscBelki;
    return Math.max(Math.log((wolneMiejsce(this.okno, this.katy).wys * this.obiekt.odleglosc) / (skala * wycinek)), 0);
  }

  // -------------------------------------------------------------- przejścia

  /** Pokazuje całą belkę z podanej strony. Podjeżdża krótszą drogą. */
  pokaz({ obrot, wzniesienie }: Katy, natychmiast = false): void {
    const pelny = 2 * Math.PI;
    this.jedz({ obrot: obrot + Math.round((this.katy.obrot - obrot) / pelny) * pelny, wzniesienie, z: 0 });
    if (natychmiast) this.stan();
  }

  /** Nowy cel przejmuje prędkość z poprzedniego ruchu, więc przytrzymany klawisz nie szarpie. */
  private jedz(cel: Cel): void {
    this.dojazd = null;
    this.rozped = { x: 0, y: 0 };
    this.cel = cel;
  }

  /** Staje od razu tam, dokąd jechała. */
  private stan(): void {
    if (!this.cel) return;
    this.katy = { obrot: this.cel.obrot, wzniesienie: this.cel.wzniesienie };
    this.z = this.cel.z;
    this.zatrzymaj();
  }

  /** Wraca do całej belki, nie zmieniając kąta. */
  calosc(): void {
    this.pokaz(this.cel ?? this.katy);
  }

  /** Obrót o krok z klawiatury. Przytrzymany klawisz dokłada kroki do celu. */
  krokObrotu(obrot: number, wzniesienie: number): void {
    const od = this.cel ?? { ...this.katy, z: this.z };
    this.jedz({ ...od, obrot: od.obrot + obrot, wzniesienie: MathUtils.clamp(od.wzniesienie + wzniesienie, 0, Math.PI / 2) });
  }

  /** Przybliżenie o krok z klawiatury, w środek wolnego miejsca. */
  krokPrzyblizenia(ile: number): void {
    this.kolko(kadrCalosci(this.obiekt, this.okno, this.katy).px, ile);
  }

  /**
   * Nowe wymiary okna, pasków albo belki. Okno i belka zmieniają obraz od razu, a paski płynnie, chyba że ich krawędź jest `wReku`.
   * `skok` to zmiana samej belki naraz: obraz rusza z tego, co widać, i dochodzi do nowego kadru.
   */
  ustaw(okno: Okno, obiekt: Obiekt, { wReku = false, skok = false } = {}): void {
    const na = (): Punkt & { skala: number } => {
      const { skala, srodek, px } = this.kadr();
      const s = rzut(this.obiekt, this.katy, this.obiekt.srodek);
      return { x: px.x + (s.x - srodek.x) * skala, y: px.y - (s.y - srodek.y) * skala, skala: skala / this.obiekt.odleglosc };
    };
    const przed = na();
    const dokad = this.paski?.do_ ?? this.okno;
    if (wReku || this.bezRuchu) this.paski = null;
    else if (KRAWEDZIE.some((k) => dokad[k] !== okno[k])) this.paski = { od: krawedzie(this.okno), do_: krawedzie(okno), t: 0 };
    const { lewo, prawo, dol } = this.paski ? this.okno : okno;
    this.okno = { ...okno, lewo, prawo, dol };
    this.obiekt = obiekt;
    this.punkt = obiekt.naBelke(this.punkt);
    this.z = Math.min(this.z, this.najblizej());
    if (!skok || this.bezRuchu) return;
    this.reszta.ln += Math.log(przed.skala / na().skala);
    const po = na();
    this.reszta.x += przed.x - po.x;
    this.reszta.y += przed.y - po.y;
  }

  // -------------------------------------------------------------- czas

  private dojedz(): void {
    this.stan();
    if (this.paski) this.okno = { ...this.okno, ...krawedzie(this.paski.do_) };
    this.paski = null;
    this.reszta = { x: 0, y: 0, ln: 0, vx: 0, vy: 0, vln: 0 };
    if (!this.trzymana) {
      this.naciag = { x: 0, y: 0 };
      if (this.z < PRAWIE_CALA) this.z = 0;
    }
    this.zatrzymaj();
  }

  /** Przesuwa czas o `dt` sekund. Prawda, gdy coś się jeszcze rusza. */
  krok(dt: number): boolean {
    if (this.bezRuchu) {
      this.dojedz();
      return false;
    }
    return [this.krokPaskow(dt), this.krokReszty(dt), this.cel ? this.krokPrzejscia(this.cel, dt) : this.krokRozpedu(dt), this.krokPowrotu(dt)].some(Boolean);
  }

  private krokPaskow(dt: number): boolean {
    const p = this.paski;
    if (!p) return false;
    p.t += dt;
    const t = Math.min(p.t / this.ruchPaska.czas, 1);
    const u = t === 1 ? 1 : this.ruchPaska.krzywa(t);
    const [lewo, prawo, dol] = KRAWEDZIE.map((k) => MathUtils.lerp(p.od[k], p.do_[k], u)) as [number, number, number];
    this.okno = { ...this.okno, lewo, prawo, dol };
    if (t === 1) this.paski = null;
    return t < 1;
  }

  private krokPrzejscia(cel: Cel, dt: number): boolean {
    [this.katy.obrot, this.predkosc.x] = sprezyna(this.katy.obrot, this.predkosc.x, cel.obrot, dt, PRZEJSCIE);
    [this.katy.wzniesienie, this.predkosc.y] = sprezyna(this.katy.wzniesienie, this.predkosc.y, cel.wzniesienie, dt, PRZEJSCIE);
    this.katy.wzniesienie = MathUtils.clamp(this.katy.wzniesienie, 0, Math.PI / 2);
    [this.z, this.vz] = sprezyna(this.z, this.vz, cel.z, dt, PRZEJSCIE);
    if (Math.abs(this.katy.obrot - cel.obrot) + Math.abs(this.katy.wzniesienie - cel.wzniesienie) + Math.abs(this.z - cel.z) > 5e-4) return true;
    this.stan();
    return false;
  }

  private krokRozpedu(dt: number): boolean {
    let trwa = false;
    // Droga z wygasającej prędkości policzona dokładnie, więc nie zależy od długości klatek.
    const e = Math.exp(-dt / WYGASANIE);
    const droga = WYGASANIE * (1 - e);
    if (Math.hypot(this.predkosc.x, this.predkosc.y) > 0.01) {
      this.obrocO(this.predkosc.x * droga, this.predkosc.y * droga);
      this.predkosc = { x: this.predkosc.x * e, y: this.predkosc.y * e };
      trwa = true;
    }
    if (Math.hypot(this.rozped.x, this.rozped.y) > 8) {
      const punkt = this.punkt;
      const naciag = this.naciag;
      this.przesun(this.rozped.x * droga, this.rozped.y * droga);
      // Przy końcu belki rozpęd się kończy, zamiast naciągać gumę.
      this.rozped = this.punkt.distanceToSquared(punkt) < 1e-12 ? { x: 0, y: 0 } : { x: this.rozped.x * e, y: this.rozped.y * e };
      this.naciag = naciag;
      trwa = true;
    }
    const d = this.dojazd;
    if (d) {
      d.cisza += dt;
      // Granica mogła się tymczasem przysunąć, bo panel zabrał miejsce.
      const zostalo = Math.min(d.z, this.najblizej()) - this.z;
      this.przybliz(d.px, Math.abs(zostalo) < 1e-3 ? zostalo : zostalo * (1 - Math.exp(-dt / DOJAZD)));
      if (d.cisza > KONIEC_KOLKA && Math.abs(zostalo) < 1e-3) this.dojazd = null;
      trwa = true;
    }
    return trwa;
  }

  /** Naciągnięta guma wraca, gdy nikt jej nie trzyma. */
  private krokPowrotu(dt: number): boolean {
    if (this.trzymana) return false;
    let trwa = false;
    if (Math.hypot(this.naciag.x, this.naciag.y) > 0.05) {
      [this.naciag.x, this.vNaciagu.x] = sprezyna(this.naciag.x, this.vNaciagu.x, 0, dt, POWROT);
      [this.naciag.y, this.vNaciagu.y] = sprezyna(this.naciag.y, this.vNaciagu.y, 0, dt, POWROT);
      trwa = true;
    } else this.naciag = { x: 0, y: 0 };
    if (!this.cel && !this.dojazd && this.z !== 0 && this.z < PRAWIE_CALA) {
      [this.z, this.vz] = sprezyna(this.z, this.vz, 0, dt, POWROT);
      if (Math.abs(this.z) < 1e-4) this.z = 0;
      trwa = true;
    }
    return trwa;
  }

  private krokReszty(dt: number): boolean {
    const r = this.reszta;
    if (Math.abs(r.x) + Math.abs(r.y) < 0.05 && Math.abs(r.ln) < 1e-4) {
      this.reszta = { x: 0, y: 0, ln: 0, vx: 0, vy: 0, vln: 0 };
      return false;
    }
    [r.x, r.vx] = sprezyna(r.x, r.vx, 0, dt, PRZEJSCIE);
    [r.y, r.vy] = sprezyna(r.y, r.vy, 0, dt, PRZEJSCIE);
    [r.ln, r.vln] = sprezyna(r.ln, r.vln, 0, dt, PRZEJSCIE);
    return true;
  }
}

/** Przenosi ujęcie na kamerę three.js. Belkę ustawia w wolnym miejscu przesunięty kadr, a nie obrót kamery, więc perspektywa zostaje symetryczna. */
export function ustawKamere(kamera: PerspectiveCamera, u: Ujecie, { srodek, odleglosc }: Obiekt, { szer, wys }: Okno): void {
  const [prawo, gora, tyl] = osie(u);
  kamera.position.copy(srodek).addScaledVector(tyl, odleglosc);
  kamera.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(prawo, gora, tyl));
  kamera.near = 0.1 * odleglosc;
  kamera.far = 4 * odleglosc;
  kamera.fov = MathUtils.radToDeg(2 * Math.atan(wys / (2 * u.skala)));
  kamera.setViewOffset(szer, wys, u.srodek.x * u.skala, -u.srodek.y * u.skala, szer, wys);
  kamera.updateMatrixWorld();
}

/** Krzywa CSS `cubic-bezier` policzona w JavaScripcie, żeby kamera poruszała się tak samo jak reszta interfejsu. */
export function krzywa(css: string): (t: number) => number {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (css.match(/-?[\d.]+/g) ?? []).map(Number);
  const os = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  return (t) => {
    let [a, b] = [0, 1];
    for (let i = 0; i < 24; i++) {
      const s = (a + b) / 2;
      if (os(x1, x2, s) < t) a = s;
      else b = s;
    }
    return os(y1, y2, (a + b) / 2);
  };
}
