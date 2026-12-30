/** Zbrojenie do narysowania: gdzie stoją strzemiona i jaki mają kształt. Położenia prętów bierzemy wprost z modelu. */
import { strzemionaPolek, zakresSrodnika, type Model } from '@strzemie/silnik';

export interface TypStrzemienia {
  srednica: number;
  ramiona: number;
  /** Położenia wzdłuż belki, m, rosnąco. */
  x: number[];
  /** Indeks strefy w `projekt.zbrojenie.strzemiona` dla każdego strzemienia. */
  strefa: number[];
}

/** Strzemiona pogrupowane według kształtu. Jeden kształt to jedna geometria powielona na karcie graficznej. */
export function typyStrzemion(model: Model): TypStrzemienia[] {
  const typy = new Map<string, TypStrzemienia>();
  const { sekcje } = model;
  for (let i = 0; i < sekcje.length; i++) {
    const s = sekcje[i]!.strzemiona;
    if (!s) continue;
    // Zmiana prętów dzieli strefę na kilka sekcji, a strzemiona mają stać równo przez całą strefę.
    const odX = sekcje[i]!.odX;
    while (sekcje[i + 1]?.strzemiona?.indeksStrefy === s.indeksStrefy) i++;
    const dlugosc = sekcje[i]!.doX - odX;
    const rozstaw = s.rozstaw / 1000;
    const ile = Math.max(1, Math.floor(dlugosc / rozstaw + 1e-6));
    const start = odX + (dlugosc - (ile - 1) * rozstaw) / 2;
    const klucz = `${s.srednica}/${s.ramiona}`;
    const typ = typy.get(klucz) ?? { srednica: s.srednica, ramiona: s.ramiona, x: [], strefa: [] };
    typy.set(klucz, typ);
    for (let k = 0; k < ile; k++) {
      typ.x.push(start + k * rozstaw);
      typ.strefa.push(s.indeksStrefy);
    }
  }
  return [...typy.values()];
}

/** Punkt osi pręta strzemienia, m, w płaszczyźnie przekroju. `dx` odsuwa go wzdłuż belki. */
export interface PunktOsi {
  dx: number;
  y: number;
  z: number;
}

const LUK = 5;

/** Osie prętów strzemienia: pętle zamknięte hakami, a przy nieparzystej liczbie ramion jeszcze spinka w środku. */
export function osieStrzemienia(model: Model, srednica: number, ramiona: number): PunktOsi[][] {
  const fi = srednica / 1000;
  const doOsi = model.projekt.zbrojenie.otulina / 1000 + fi / 2;
  const y0 = doOsi;
  const y1 = model.geometria.h / 1000 - doOsi;
  const { srodniki, h } = model.geometria;
  return srodniki.flatMap((srodnik) => {
    /** Połowa odległości skrajnych ramion na wysokości `y`. W trapezie zmienia się z wysokością, więc ramiona są pochyłe. */
    const polowa = (y: number) => {
      const { od, do: dokad } = zakresSrodnika(srodnik, h, y * 1000, doOsi * 1000);
      return (dokad - od) / 2000;
    };
    const a = (polowa(y0) + polowa(y1)) / 2;
    const r = Math.min(1.5 * fi, a / 2, (y1 - y0) / 4);
    const osie: PunktOsi[][] = [];
    for (let k = 0; k < Math.floor(ramiona / 2); k++) {
      osie.push(petla(a * (1 - (2 * k) / (ramiona - 1)), y0, y1, r, fi, k * fi));
    }
    if (ramiona % 2 === 1) osie.push(spinka(y0, y1, r, fi, osie.length * fi));
    return osie.map((os) => os.map((p) => ({ ...p, z: srodnik.z / 1000 + (a > 0 ? (p.z * polowa(p.y)) / a : 0) })));
  });
}

/** Zbrojenie półek nie należy do żadnej strefy, więc nie zaznacza się razem z nią. Minus jeden znaczy w shaderze „nic nie zaznaczono”. */
export const POZA_STREFAMI = -1e6;

/** Zbrojenie w poprzek półek: zamknięte strzemię albo prosty pręt przy zewnętrznej krawędzi, na całej długości belki. */
export function zbrojeniePolek(model: Model): (TypStrzemienia & { osie: PunktOsi[][] }) | null {
  const { zbrojenie: { polki, otulina }, belka: { dlugosc } } = model.projekt;
  const { geometria } = model;
  if (!polki || geometria.polki.length === 0) return null;
  const fi = polki.srednica / 1000;
  // Obok strzemienia środnika, a nie w nim.
  const dx = 2 * fi;
  const osie = strzemionaPolek(geometria, otulina + polki.srednica / 2).flatMap(([a, b, c], i): PunktOsi[][] => {
    const [y0, y1, prawy, lewy] = [a!.y / 1000, b!.y / 1000, b!.z / 1000, c!.z / 1000];
    if (prawy <= lewy) return [];
    const y = geometria.polki[i]!.strona === 'dol' ? y0 : y1;
    if (!polki.zamkniete || y1 - y0 < 3 * fi) return [[{ dx, y, z: lewy }, { dx, y, z: prawy }]];
    const polowa = (prawy - lewy) / 2;
    return [petla(polowa, y0, y1, Math.min(1.5 * fi, polowa / 2, (y1 - y0) / 4), fi, dx).map((p) => ({ ...p, z: p.z + (lewy + prawy) / 2 }))];
  });
  const rozstaw = polki.rozstaw / 1000;
  const ile = Math.max(1, Math.floor(dlugosc / rozstaw + 1e-6));
  const start = (dlugosc - (ile - 1) * rozstaw) / 2;
  return { srednica: polki.srednica, ramiona: 0, x: Array.from({ length: ile }, (_, k) => start + k * rozstaw), strefa: Array<number>(ile).fill(POZA_STREFAMI), osie };
}

/** Łuk przeciwnie do ruchu wskazówek, kąty w stopniach, 0 = w stronę +z, 90 = w górę. */
const luk = (z: number, y: number, r: number, od: number, do_: number) =>
  Array.from({ length: LUK + 1 }, (_, i) => {
    const kat = ((od + ((do_ - od) * i) / LUK) * Math.PI) / 180;
    return { z: z + r * Math.cos(kat), y: y + r * Math.sin(kat) };
  });

function petla(a: number, y0: number, y1: number, rMax: number, fi: number, dx: number): PunktOsi[] {
  const r = Math.min(rMax, a * 0.9);
  const hak = Math.min(10 * fi, 0.6 * a, 0.3 * (y1 - y0)) * Math.SQRT1_2;
  const poczatek = luk(-a + r, y1 - r, r, 45, 180);
  const koniec = luk(-a + r, y1 - r, r, 90, 225);
  const punkty = [
    { z: poczatek[0]!.z + hak, y: poczatek[0]!.y - hak },
    ...poczatek,
    ...luk(-a + r, y0 + r, r, 180, 270),
    ...luk(a - r, y0 + r, r, 270, 360),
    ...luk(a - r, y1 - r, r, 0, 90),
    ...koniec,
    { z: koniec.at(-1)!.z + hak, y: koniec.at(-1)!.y - hak },
  ];
  // Oba haki leżą obok siebie, więc pętla przesuwa się wzdłuż belki o jedną średnicę.
  return punkty.map((p, i) => ({ ...p, dx: dx + fi * (i / (punkty.length - 1) - 0.5) }));
}

function spinka(y0: number, y1: number, r: number, fi: number, dx: number): PunktOsi[] {
  const hak = Math.min(8 * fi, 0.25 * (y1 - y0)) * Math.SQRT1_2;
  const gora = luk(r, y1 - r, r, 45, 180);
  const dol = luk(r, y0 + r, r, 180, 315);
  return [
    { z: gora[0]!.z + hak, y: gora[0]!.y - hak },
    ...gora,
    ...dol,
    { z: dol.at(-1)!.z + hak, y: dol.at(-1)!.y + hak },
  ].map((p) => ({ ...p, dx }));
}
