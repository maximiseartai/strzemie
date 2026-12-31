/**
 * Belka widziana przez kamerę: co ma się mieścić i z której strony się patrzy. Zasady ruchu są wspólne dla wszystkich konstrukcji, w `kamera/prawo.ts`.
 * Kamera krąży wokół belki zawsze w tej samej odległości, a przybliża obiektywem, więc perspektywa się nie zmienia i nie da się wjechać w beton.
 */
import { Box3, MathUtils, Matrix4, type PerspectiveCamera, Vector3 } from 'three';
import { zamocowana, type Model } from '@strzemie/silnik';
import type { Katy, Ogladane, Okno as OknoKamery, P2, P3, Pole, Ujecie } from '../kamera/prawo.ts';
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
  ciasno?: boolean;
  /** Prawda, gdy ktoś właśnie ciągnie krawędź paska. Obraz idzie wtedy za ręką, a każda inna zmiana jest płynna, w czasie i krzywej paska. */
  wReku?: boolean;
}

/** Obraz i to, co go w tej chwili zasłania, px. */
export interface Okno extends OknoKamery {
  pasek: boolean;
  /** Czy za końcem belki stoją wartości obciążeń rozłożonych. */
  podpisy: boolean;
  ciasno?: boolean;
}

const katy = (obrot: number, wzniesienie: number): Katy => ({ obrot: MathUtils.degToRad(obrot), wzniesienie: MathUtils.degToRad(wzniesienie) });

/** Odległość kamery jako wielokrotność przekątnej belki z podporami i obciążeniami. Bliżej jej koniec puchnie, a dużo dalej belka traci głębię. */
const ODLEGLOSC = 2.4;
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
/** Naciągnięty kadr całej belki zatrzymuje się tyle przed krawędzią, więc belka zostaje w nim cała także w trakcie, px. */
const PRZED_KRAWEDZIA = 4;
/** Miejsce na podpis siły, px. */
const NAD_BELKA = 36;

const CIASNO = { nad: 40, pod: 12 } as const;
/** W bardzo niskim albo wąskim obrazie odstępy zabierają najwyżej taką jego część. */
const NAJWYZEJ_ODSTEPOW = 0.6;

/** Wysokość, z której patrzymy z ukosa, stopnie. Gdy belka zgina się też w bok, z niższej drugi wykres zasłaniałby całą przednią ścianę. */
const WZNIESIENIE = { zwykle: 17, dwaKierunki: 32, dwaKierunkiWaskie: 24 } as const;

/** Jak daleko od belki sięga wykres na bryle, jako część wysokości podpór. Mniej niż cała, więc nie przebija podłogi. */
export const WYKRES_DO_PODLOGI = 0.8;

// ---------------------------------------------------------------- co ma być widać

/** Belka z podporami i obciążeniami, widziana przez kamerę. Rzut to tangensy kątów od osi obrazu, a punkty obejmują razem wszystko, m. */
export interface Obiekt extends Ogladane<Okno> {
  /** Punkt, wokół którego krąży kamera. */
  srodek: Vector3;
  odleglosc: number;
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
  const zaKoncem = (x: number) => (podpory.some((p) => zamocowana(p) && p.x === x) ? 0.65 : 0.2) * h;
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
  const miejsce = { srodek: calosc.getCenter(new Vector3()), odleglosc: ODLEGLOSC * calosc.getSize(new Vector3()).length() };
  const xs = punkty.map((p) => rzut(miejsce, { obrot: 0, wzniesienie: 0 }, p).x);
  return {
    ...miejsce, punkty, jednostekNaMetr: 1 / miejsce.odleglosc, szerokoscZBoku: Math.max(...xs) - Math.min(...xs), najwiekszaSkala: Infinity,
    najmniejszyWycinek: (NAJMNIEJSZY_WYCINEK * h) / miejsce.odleglosc,
    rzut: (k, p) => rzut(miejsce, k, p), wolne: wolneMiejsce, naciagniecie: (okno) => brzeg(okno) - PRZED_KRAWEDZIA,
    przyciagnij: (_, p) => naBelke(wektor(p)), naLinii: (k, gdzie) => miejsceNaBelce({ ...miejsce, naBelke }, k, gdzie),
  };
}
const wektor = ({ x, y, z }: P3): Vector3 => new Vector3(x, y, z);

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

// ---------------------------------------------------------------- wolne miejsce i rzut

/** Osie kamery: w prawo, w górę i od belki do kamery. Policzone wprost, więc widok dokładnie z góry niczym się nie wyróżnia. */
function osie({ obrot: a, wzniesienie: w }: Katy): [prawo: Vector3, gora: Vector3, tyl: Vector3] {
  return [
    new Vector3(Math.cos(a), 0, -Math.sin(a)),
    new Vector3(-Math.sin(a) * Math.sin(w), Math.cos(w), -Math.cos(a) * Math.sin(w)),
    new Vector3(Math.sin(a) * Math.cos(w), Math.sin(w), Math.cos(a) * Math.cos(w)),
  ];
}

/** Gdzie kamera widzi punkt: tangensy kątów od osi obrazu, y w górę. */
function rzut({ srodek, odleglosc }: Pick<Obiekt, 'srodek' | 'odleglosc'>, k: Katy, p: P3): P2 {
  const [prawo, gora, tyl] = osie(k);
  const d = wektor(p).sub(srodek);
  const glebokosc = odleglosc - d.dot(tyl);
  return { x: d.dot(prawo) / glebokosc, y: d.dot(gora) / glebokosc };
}

/** Odstęp od krawędzi wolnego miejsca, px. */
const brzeg = ({ szer, lewo, prawo }: Okno) => MathUtils.lerp(BRZEG.waskie, BRZEG.szerokie, MathUtils.smoothstep(szer - lewo - prawo, OD_WASKIEGO, DO_SZEROKIEGO));

/** Część obrazu, której nic nie zasłania, bez odstępów od krawędzi, px. */
export function wolneMiejsce(okno: Okno, k: Katy): Pole {
  const { szer, wys, lewo, prawo, dol, pasek, podpisy, ciasno } = okno;
  const szerokie = MathUtils.smoothstep(szer - lewo - prawo, OD_WASKIEGO, DO_SZEROKIEGO);
  // Wartości stoją za tym końcem belki, który jest dalej od środka. Widać je z obu stron, ale nie wtedy, gdy patrzy się wzdłuż belki albo z góry.
  const zBoku = Math.cos(k.obrot) * Math.cos(k.wzniesienie);
  const naPodpis = podpisy && !ciasno ? MathUtils.lerp(PODPIS.waskie, PODPIS.szerokie, szerokie) * MathUtils.smoothstep(Math.abs(zBoku), 0.1, 0.3) : 0;
  const pod = MathUtils.lerp(!pasek ? POD_BELKA.zLegenda : wys >= PASEK_OD ? POD_BELKA.zPaskiem : POD_BELKA.bezNiczego, POD_BELKA.szerokie, szerokie);
  const os = (od: number, calosc: number, przed: number, za: number) => {
    const u = Math.min(1, (NAJWYZEJ_ODSTEPOW * calosc) / (przed + za));
    return [od + przed * u, calosc - (przed + za) * u] as const;
  };
  const b = brzeg(okno);
  const [lewa, wolnaSzer] = os(lewo, szer - lewo - prawo, b + (zBoku < 0 ? naPodpis : 0), b + (zBoku > 0 ? naPodpis : 0));
  const [gora, wolnaWys] = ciasno ? os(0, wys - dol, CIASNO.nad, CIASNO.pod) : os(0, wys - dol, NAD_BELKA, pod);
  return { lewa, gora, szer: wolnaSzer, wys: wolnaWys };
}

/** Miejsce na belce, które kamera widzi najbliżej punktu rzutu. */
function miejsceNaBelce(o: Pick<Obiekt, 'srodek' | 'odleglosc'> & { naBelke: (p: Vector3) => Vector3 }, k: Katy, { x, y }: P2): Vector3 {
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
const PRAWIE_Z_BOKU = { obrot: 14, wzniesienie: 11 } as const;

export function katyWidoku(widok: IdWidoku, model: Model, { szer, wys, lewo, prawo, ciasno }: Okno, dwaKierunki: boolean, przeciety: boolean): Katy {
  switch (widok) {
    case 'start': {
      // Im bardziej wzdłuż belki, tym większa jest powierzchnia cięcia. Jeszcze dalej zasłaniałaby ją odcięta część.
      if (przeciety) return katy(62, 16);

      if (ciasno) return katy(PRAWIE_Z_BOKU.obrot, PRAWIE_Z_BOKU.wzniesienie);
      // Smukła belka z boku byłaby kreską, więc im smuklejsza i im węższe okno, tym bardziej patrzymy wzdłuż niej.
      const { dlugosc: L, podpory } = model.projekt.belka;
      const wolna = szer - lewo - prawo;
      const najdalej = MathUtils.clamp(26 + (1.6 * L) / modul(model) - 13 * (wolna / wys - 1.6), 28, 68);
      // Ściana przy prawym końcu zasłania to, co jest tuż za nią, a tam belka pęka najczęściej. Im bardziej z boku patrzymy, tym mniej zasłania.
      // Z wyższego miejsca smukła belka nie jest już kreską, a patrząc wzdłuż niej nie widać, w którą stronę wychodzi wykres w bok.
      const sciana = podpory.some((p) => zamocowana(p) && p.x === L);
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

// ---------------------------------------------------------------- kamera three.js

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
