/**
 * Ścinanie i skręcanie w pożarze, załącznik D. Wzory są te same co na zimno i z tym samym kątem krzyżulców.
 * Zmienia się przekrój: beton gorętszy niż 500°C odpada, a stal liczy się tyle, ile zostało z jej wytrzymałości.
 *
 * Norma zastrzega, że tych metod w pełni nie sprawdzono, a takie zniszczenia w pożarze są bardzo rzadkie.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Przekroj } from '../schemat.ts';
import { geometriaPrzekroju } from '../przekroj/geometria.ts';
import { nosnoscScinania, nosnoscSkrecania, silaWSciance, type NosnoscSkrecania, type Strona } from '../sgn/index.ts';
import { polePretow, polozeniePreta, tex, wysokoscUzyteczna } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import { KCT, odczytaj } from './materialy.ts';
import { KROK_KLATKI } from './pole.ts';
import { ramionaStrzemion, srodekSrodnika, type PrzekrojWOgniu, type PrzekrojZredukowany, type RamieStrzemienia } from './przekroj.ts';
import { nosnoscZginania } from './zginanie.ts';
import { pl } from '../zapis.ts';

/** Miejsce, w którym norma każe odczytać temperaturę strzemienia, rys. D.2. */
export interface PunktStrzemienia {
  /** Od spodu, mm. */
  y: number;
  /** Ramiona strzemienia. Bez strzemion dwa miejsca, w których by stały. */
  ramiona: RamieStrzemienia[];
}

/**
 * Punkt P leży na górnej granicy strefy, w której pręty rozciągają beton, h_c,ef. Mierzymy ją zawsze od spodu, bo spód się grzeje.
 * Nad podporą rozciągana jest chłodna góra, więc tam to założenie jest po bezpiecznej stronie.
 * W belce z grubą dolną półką punkt P chowa się w chłodnym betonie, a strzemię w cienkim środniku jest gorętsze. Wtedy liczy się środnik.
 */
export function punktStrzemienia(o: PrzekrojWOgniu, sekcja: Sekcja, strona: Strona): PunktStrzemienia {
  const { h } = o.model.geometria;
  const d = wysokoscUzyteczna(o.model, sekcja, strona);
  const { x } = nosnoscZginania(o, sekcja.prety, strona, 0);
  const [wPunkcieP, wSrodniku] = [d > 0 ? Math.min(2.5 * (h - d), (h - x) / 3, h / 2) : h / 2, srodekSrodnika(o.model.geometria)]
    .map((y) => ({ y, ramiona: ramionaStrzemion(o, sekcja.strzemiona ?? { srednica: 8, ramiona: 2 }, y) })) as [PunktStrzemienia, PunktStrzemienia];
  // Miejsce wybieramy raz, po dwóch godzinach. Zmiana w trakcie pożaru dałaby skok na wykresie.
  const PO_DWOCH_GODZINACH = 120 / KROK_KLATKI;
  const T = ({ ramiona }: PunktStrzemienia) => najgoretsze(ramiona, PO_DWOCH_GODZINACH).T[PO_DWOCH_GODZINACH]!;
  return T(wSrodniku) > T(wPunkcieP) ? wSrodniku : wPunkcieP;
}

const najgoretsze = (ramiona: readonly RamieStrzemienia[], klatka: number): RamieStrzemienia =>
  ramiona.reduce((a, r) => (r.T[klatka]! > a.T[klatka]! ? r : a));

/**
 * Przekrój po odcięciu betonu gorętszego niż 500°C. Ścinanie i skręcanie przenosi środnik, więc półki pomijamy.
 * Skrzynkę ogień grzeje z zewnątrz, dlatego ścianki cienieją, a otwór zostaje. Gdy wypali się cała płyta, zostają same ścianki.
 */
function poWypaleniu({ projekt: { przekroj: p }, geometria: { bw, h, otwor } }: Model, r: PrzekrojZredukowany): Przekroj {
  const ubytek = (bw - r.b) / 2;
  const wysokosc = h - r.dol - r.gora;
  if (p.ksztalt === 'trapezowy') return { ...p, bd: p.bd - 2 * ubytek, bg: p.bg - 2 * ubytek, h: wysokosc };
  if (p.ksztalt === 'skrzynkowy' && otwor && r.b > 0 && r.dol < p.td && r.gora < p.tg) {
    return { ...p, b: p.b - 2 * ubytek, h: wysokosc, tw: p.tw - ubytek, td: p.td - r.dol, tg: p.tg - r.gora, wspornik: 0 };
  }
  return { ksztalt: 'prostokat', b: r.b, h: wysokosc };
}

/** Ten sam przekrój po odcięciu gorącego betonu, ze współczynnikami materiałowymi równymi 1. Pole stali zmniejszone tak jak jej wytrzymałość. */
function wOgniu(o: PrzekrojWOgniu, sekcja: Sekcja, r: PrzekrojZredukowany, klatka: number, { ramiona }: PunktStrzemienia, cotTheta: number): { model: Model; sekcja: Sekcja } {
  const { model } = o;
  const przekroj = poWypaleniu(model, r);
  const { T, reszta } = najgoretsze(ramiona, klatka);
  const s = sekcja.strzemiona;
  // Ramiona w środku belki są chłodniejsze, więc każde słabnie inaczej.
  const srednio = ramiona.reduce((suma, q) => suma + q.reszta[klatka]!, 0) / ramiona.length;
  return {
    model: {
      ...model,
      geometria: geometriaPrzekroju(przekroj),
      projekt: {
        ...model.projekt, przekroj,
        parametry: { ...model.projekt.parametry, gammaC: 1, gammaS: 1, alfaCC: 1, alfaCT: odczytaj(KCT, T[klatka]!), cotTheta },
      },
    },
    sekcja: {
      ...sekcja,
      prety: sekcja.prety.map((p) => ({ ...p, y: p.y - r.dol })),
      strzemiona: s && {
        ...s,
        Asw: s.Asw * srednio,
        // Lity przekrój skręca skrajne ramię, a ściankę skrzynki wszystkie jej ramiona.
        Asw1: s.Asw1 * (model.geometria.otwor ? srednio : reszta[klatka]!),
      },
    },
  };
}

export interface NosnoscScinaniaWOgniu {
  /** Sam beton, kN. */
  VRdc: number;
  VRds: number;
  VRdmax: number;
  /** Miarodajna z betonu i strzemion, kN. */
  VRd: number;
}

/** Ta sama nośność przy innym kącie niż 45°. Kąt jest inny w każdej stacji, a reszta wzorów od niego nie zależy. */
export const scinaniePrzyKacie = ({ VRdc, VRds, VRdmax }: NosnoscScinaniaWOgniu, cot: number, strzemiona: boolean): NosnoscScinaniaWOgniu => {
  if (!strzemiona) return { VRdc, VRds, VRdmax, VRd: VRdc };
  const [s, max] = [VRds * cot, (VRdmax * 2) / (cot + 1 / cot)];
  return { VRdc, VRds: s, VRdmax: max, VRd: Math.max(VRdc, Math.min(s, max)) };
};

export interface NosnoscSkrecaniaWOgniu extends Pick<NosnoscSkrecania, 'TRdc' | 'TRdmax' | 'TRdsStrzemiona' | 'TRdsPodluzne'> {
  /** Siła poprzeczna w jednej ściance skrzynki od momentu 1 kNm, kN. null = przekrój lity. */
  sciance: number | null;
}

export const skrecaniePrzyKacie = (t: NosnoscSkrecaniaWOgniu, cot: number): NosnoscSkrecaniaWOgniu => ({
  sciance: t.sciance, TRdc: t.TRdc, TRdmax: (t.TRdmax * 2) / (cot + 1 / cot), TRdsStrzemiona: t.TRdsStrzemiona * cot, TRdsPodluzne: t.TRdsPodluzne / cot,
});

export interface UstawieniaScinania {
  /** Kąt krzyżulców z obliczeń na zimno. */
  cotTheta: number;
  /** Jaka część prętów rozciąganych jest zakotwiona za tym przekrojem. */
  zakotwione: number;
}

export function nosnoscScinaniaWOgniu(
  o: PrzekrojWOgniu, sekcja: Sekcja, strona: Strona, klatka: number, r: PrzekrojZredukowany, punkt: PunktStrzemienia,
  { cotTheta, zakotwione }: UstawieniaScinania, slad?: Krok[],
): NosnoscScinaniaWOgniu {
  const f = wOgniu(o, sekcja, r, klatka, punkt, cotTheta);
  const { T } = najgoretsze(punkt.ramiona, klatka);
  const kct = odczytaj(KCT, T[klatka]!);
  if (slad) sladPrzekroju(o, sekcja, klatka, r, punkt, f.sekcja, slad);
  const Asl = zakotwione * polePretow(f.model, sekcja, strona);
  const kroki: Krok[] = [];
  const n = nosnoscScinania(f.model, f.sekcja, { VEd: 0, MEd: strona === 'dol' ? 1 : -1, TEd: 0, Asl }, slad && kroki);
  const kratownica = sekcja.strzemiona ? Math.min(n.VRds, n.VRdmax) : 0;
  const VRdc = kct * n.VRdc;
  const VRd = Math.max(VRdc, kratownica);
  if (slad) {
    slad.push(...naPozar(kroki), {
      symbol: 'V_{Rd,c,fi}', punkt: 'D.2(3), rys. 3.2', jednostka: 'kN', wynik: VRdc,
      opis: 'Sam beton trzyma ścinanie dzięki wytrzymałości na rozciąganie, a ta w 600°C znika. Temperaturę bierzemy przy strzemieniu, co jest ostrożne.',
      wzor: String.raw`V_{Rd,c,fi} = k_{ct}(\theta_P) \cdot V_{Rd,c}`, podstawienie: String.raw`${tex(kct, 3)} \cdot ${tex(n.VRdc)}`,
    }, {
      symbol: 'V_{Rd,fi}', punkt: 'załącznik D, 6.2.3(3)', jednostka: 'kN', wynik: VRd,
      opis: `Nośność na ścinanie po ${o.pole.czasy[klatka]} minutach pożaru.`,
      wzor: sekcja.strzemiona ? String.raw`V_{Rd,fi} = \max(V_{Rd,c,fi}; \min(V_{Rd,s}; V_{Rd,max}))` : 'V_{Rd,fi} = V_{Rd,c,fi}',
      podstawienie: sekcja.strzemiona ? String.raw`\max(${tex(VRdc)}; \min(${tex(n.VRds)}; ${tex(n.VRdmax)}))` : tex(VRdc),
    });
  }
  return { VRdc, VRds: n.VRds, VRdmax: n.VRdmax, VRd };
}

export function nosnoscSkrecaniaWOgniu(
  o: PrzekrojWOgniu, sekcja: Sekcja, klatka: number, r: PrzekrojZredukowany, punkt: PunktStrzemienia, cotTheta: number, slad?: Krok[],
): NosnoscSkrecaniaWOgniu {
  const f = wOgniu(o, sekcja, r, klatka, punkt, cotTheta);
  // Pręty podłużne też słabną. Przy ścinaniu ich pole służy tylko do położenia środka ciężkości, więc tam go nie zmieniamy.
  // Grubość ścianki rury zależy od odległości prętów od krawędzi. Zostaje ta sprzed pożaru, bo inaczej wypalona otulina
  // dawałaby cieńszą ściankę, większe pole A_k i pozornie mocniejszą belkę.
  const bok = (o.model.geometria.bw - r.b) / 2;
  const oslabiona = {
    ...f.sekcja,
    prety: sekcja.prety.map((p) => {
      const strona = polozeniePreta(o.model, p);
      return {
        ...p, As: p.As * o.pret(p).reszta[klatka]!,
        y: strona === 'dol' ? p.y : strona === 'gora' ? p.y - r.dol - r.gora : p.y - r.dol,
        z: Math.sign(p.z) * (Math.abs(p.z) - bok),
      };
    }),
  };
  if (slad) sladPrzekroju(o, sekcja, klatka, r, punkt, f.sekcja, slad);
  const kroki: Krok[] = [];
  const n = nosnoscSkrecania(f.model, oslabiona, cotTheta, slad && kroki);
  slad?.push(...naPozar(kroki));
  // Skrzynka bez płyty jest otwarta i dwie cienkie ścianki skręcania nie przeniosą.
  if (o.model.geometria.otwor && !f.model.geometria.otwor) return { sciance: null, TRdc: 0, TRdmax: 0, TRdsStrzemiona: 0, TRdsPodluzne: 0 };
  return { ...n, sciance: n.lity || n.Ak === 0 ? null : silaWSciance(n.rury[0]!, 0, 1) };
}

/** Ślad wzorów z sytuacji zwykłej pasuje do pożaru, poza krokami, które mówią o kącie z ustawień i o nośności na zimno. */
const naPozar = (kroki: readonly Krok[]): Krok[] => kroki
  .filter((k) => !['V_{Rd}', 'a_l'].includes(k.symbol))
  .map((k) => (k.symbol === String.raw`\cot\theta`
    ? { ...k, punkt: 'D.1, 6.2.3(2)', opis: 'Pochylenie krzyżulców to samo co w obliczeniach bez pożaru.' }
    : k));

function sladPrzekroju(o: PrzekrojWOgniu, sekcja: Sekcja, klatka: number, r: PrzekrojZredukowany, punkt: PunktStrzemienia, goraca: Sekcja, slad: Krok[]): void {
  const { bw, h, otwor } = o.model.geometria;
  const { T, reszta } = najgoretsze(punkt.ramiona, klatka);
  slad.push(
    {
      symbol: 'b_{fi}', punkt: 'D.2(2), B.1', jednostka: 'mm', wynik: r.b,
      opis: `${otwor ? 'Łączna grubość ścianek chłodniejsza' : 'Szerokość środnika chłodniejsza'} niż 500°C. Gorętszy beton przy bokach odrzucamy.`,
      wzor: String.raw`b_{fi} = b_w - 2 \cdot a_{500}`, podstawienie: String.raw`${tex(bw)} - 2 \cdot ${tex((bw - r.b) / 2)}`,
    },
    {
      symbol: 'h_{fi}', punkt: 'D.2(2), B.1', jednostka: 'mm', wynik: h - r.dol - r.gora,
      opis: 'Wysokość przekroju bez betonu gorętszego niż 500°C.',
      wzor: String.raw`h_{fi} = h - a_{500,dol} - a_{500,gora}`, podstawienie: `${tex(h)} - ${tex(r.dol)} - ${tex(r.gora)}`,
    },
    {
      symbol: String.raw`\theta_P`, punkt: 'D.2, rys. D.2', jednostka: '°C', wynik: T[klatka]!,
      opis: `Temperatura skrajnego ramienia strzemienia ${tex(punkt.y, 0)} mm nad spodem: na granicy strefy rozciąganej h_c,ef albo w środniku, zależnie od tego, gdzie jest goręcej.`,
      wzor: String.raw`\theta_P = \theta(y_P; t)`, podstawienie: String.raw`\theta(${tex(punkt.y)}; ${tex(o.pole.czasy[klatka]!, 0)})`,
    },
  );
  const s = sekcja.strzemiona;
  if (s && goraca.strzemiona) {
    slad.push({
      symbol: 'A_{sw,fi}', punkt: '4.2.4.3, krzywa 3', jednostka: 'mm²', wynik: goraca.strzemiona.Asw,
      opis: `Pole ramion pomniejszone o utraconą wytrzymałość. Skrajnemu ramieniu zostaje ${pl(reszta[klatka]! * 100)}%.`,
      wzor: String.raw`A_{sw,fi} = \sum k_s(\theta_P) \cdot \frac{\pi \cdot \phi_w^2}{4}`,
      podstawienie: String.raw`(${punkt.ramiona.map((q) => tex(q.reszta[klatka]!, 3)).join(' + ')}) \cdot ${tex(s.Asw / punkt.ramiona.length, 2)}`,
    });
  }
}
