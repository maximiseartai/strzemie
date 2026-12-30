/**
 * Co się dzieje z prętami za licem podpory. Belka w programie kończy się na podporze, więc to, jak daleko pręty wchodzą
 * w ścianę albo słup, wynika z szerokości podpory albo z pola `zakotwienie`.
 */
import { zaokraglijX, type Model, type Sekcja } from '../model.ts';
import { oparta, trzyma, zamocowana } from '../podpory.ts';
import { kawalkiW } from '../przekroj/kawalki.ts';
import { najwiekszeStrzemie, poleKola } from '../przekroj/prety.ts';
import type { Podpora } from '../schemat.ts';
import type { Analiza, Krok, Obwiednia, Sprawdzenie } from '../wyniki.ts';
import { podzialPretow } from './skrecanie.ts';
import { fyd, nieDotyczy, pl, sprawdzenie, tex, wysokoscUzyteczna, type Strona } from './wspolne.ts';
import { dlugoscZakotwienia, poleZaPrzekrojem, warunkiGrup, zakotwieniaGrup, type WarunkiZakotwienia } from './zakotwienie.ts';

/** O ile pręt doprowadzony do końca belki wchodzi za lico podpory, mm. Bez danych sięga drugiej krawędzi podpory minus otulina. */
export const dlugoscZaLicem = (podpora: Podpora, otulina: number): number => podpora.zakotwienie ?? podpora.szerokosc - otulina;

export interface KoniecPreta {
  /** Potrzebna długość, mm. */
  lbd: number;
  /** Długość, która jest, po osi pręta, mm. */
  dostepne: number;
  zagiety: boolean;
}

/** Najkrótszy odcinek prosty za łukiem, przy którym zagięcie coś daje, rys. 8.1, w średnicach. */
export const ZA_LUKIEM = 5;

/** Ile zagiętego pręta mieści się między górną a dolną otuliną, w osi, mm. */
export const najdluzszeRamie = ({ projekt, geometria: { h } }: Model, srednica: number): number =>
  h - 2 * (projekt.zbrojenie.otulina + najwiekszeStrzemie(projekt)) - srednica;

/**
 * Pręt prosty, a gdy się nie mieści, zagięty w głąb belki. Zagięcie skraca zakotwienie tylko przy c_d > 3φ (tablica 8.2),
 * a otulina od czoła go nie skraca wcale, więc przy zwykłej otulinie zysk to sama długość ramienia.
 * Gdy użytkownik podał długość za licem, jest to cała długość i zagięcia nie dodajemy.
 */
export function koniecPreta(model: Model, nrGrupy: number, warunki: WarunkiZakotwienia, sigmaSd: number, dostepne: number, podana: boolean, slad?: Krok[]): KoniecPreta {
  const { srednica } = model.projekt.zbrojenie.prety[nrGrupy]!;
  const prosty = dlugoscZakotwienia(model, srednica, { ...warunki, sigmaSd });
  const ramie = najdluzszeRamie(model, srednica);
  const zagiety = prosty.lbd > dostepne && !podana && dostepne > 0 && ramie >= ZA_LUKIEM * srednica;
  if (!zagiety) {
    if (slad) dlugoscZakotwienia(model, srednica, { ...warunki, sigmaSd }, slad);
    return { lbd: prosty.lbd, dostepne, zagiety };
  }
  const cd = warunki.cdZagietego ?? 0;
  const { lbd } = dlugoscZakotwienia(model, srednica, { ...warunki, sigmaSd, cd, zagiety: true }, slad);
  return { lbd, dostepne: dostepne + ramie, zagiety };
}

/** Pierwsza stacja przęsła po stronie `znak` od podpory: z pary podwojonej ta, która patrzy na przęsło. */
const stacjaPodpory = (model: Model, x: number, znak: 1 | -1): number =>
  (znak > 0 ? model.x.lastIndexOf(zaokraglijX(x)) : model.x.indexOf(zaokraglijX(x)));

const sekcjaW = (model: Model, i: number): Sekcja => model.sekcje[model.sekcjaStacji[i]!]!;

/** Strona, w którą od tej podpory biegnie belka, gdy się na niej kończy. null = belka biegnie w obie strony. */
export function koniecBelki({ projekt: { belka } }: Model, podpora: Podpora): 1 | -1 | null {
  const polowa = podpora.szerokosc / 2000;
  if (podpora.x <= polowa) return 1;
  return belka.dlugosc - podpora.x <= polowa ? -1 : null;
}

const dochodziDoKonca = ({ projekt: { belka } }: Model, g: { odX: number; doX: number }, znak: 1 | -1): boolean =>
  (znak > 0 ? g.odX <= 0 : g.doX >= belka.dlugosc);

// --- Redukcja β przy podporze, 6.2.2(6) i 6.2.3(8) ---

/** @param znak 1 = przęsło na prawo od podpory  @param a odległość siły od osi podpory, m  @param V siła poprzeczna w licu, kN */
export type WolnoBeta = (podpora: Podpora, znak: 1 | -1, a: number, V: number) => boolean;

/**
 * Siłę blisko podpory wolno zmniejszyć tylko wtedy, gdy pręty podłużne są przy tej podporze w pełni zakotwione. Siła schodzi wprost
 * ukośnym pasmem betonu, a jego poziomą składową V·a/z trzymają pręty aż za lico podpory. To więcej niż V·a_l/z z (9.3),
 * więc zwykłe sprawdzenie zakotwienia tego nie obejmuje.
 * Liczymy pręty proste. Kto je zagina, podaje długość razem z zagięciem przy podporze.
 */
export function warunekBeta(model: Model, { Mmin, Mmax }: Obwiednia): WolnoBeta {
  const { zbrojenie } = model.projekt;
  const warunki = warunkiGrup(model);
  const lbd = zakotwieniaGrup(model);
  return (podpora, znak, a, V) => {
    const i = stacjaPodpory(model, podpora.x, znak);
    const sekcja = sekcjaW(model, i);
    const przegubNaKoncu = koniecBelki(model, podpora) === znak && oparta(podpora);
    // Nad podporą, przez którą belka biegnie dalej, i w utwierdzeniu rozciągana jest góra.
    const strona: Strona = przegubNaKoncu || Mmax[i]! > -Mmin[i]! ? 'dol' : 'gora';
    const d = wysokoscUzyteczna(model, sekcja, strona);
    if (d === 0) return false;
    if (koniecBelki(model, podpora) !== znak) {
      return poleZaPrzekrojem(model, sekcja, strona, lbd, 0, podpora.x) >= sekcja.prety.reduce(
        (As, p) => (zbrojenie.prety[p.indeksGrupy]!.polozenie === strona ? As + p.As : As), 0) * (1 - 1e-9)
        && zbrojenie.prety.every((g, nr) => g.polozenie !== strona || !zaBliskoPrzegubu(model, nr, lbd[nr]!, podpora.x));
    }
    const wPodporze = zbrojenie.prety.flatMap((g, nr) => (g.polozenie === strona && dochodziDoKonca(model, g, znak) ? [{ g, nr }] : []));
    const As = wPodporze.reduce((s, { g }) => s + g.liczba * poleKola(g.srednica), 0);
    // W utwierdzeniu poziomą składową krzyżulca równoważy sam moment podporowy.
    const M = przegubNaKoncu ? V * a : Math.max(Mmax[i]!, -Mmin[i]!);
    const sigmaSd = (M * 1e6) / (0.9 * d * As);
    const dostepne = dlugoscZaLicem(podpora, zbrojenie.otulina);
    return As > 0 && sigmaSd <= fyd(model)
      && wPodporze.every(({ g, nr }) => dlugoscZakotwienia(model, g.srednica, { ...warunki[nr]!, sigmaSd }).lbd <= dostepne);
  };
}

/** Zagięty koniec przy przegubie kotwi tylko siłę z samego przegubu. Pełną siłę nad podporą obok pręt ma dopiero wtedy, gdy razem z zagięciem starcza na l_bd. */
const zaBliskoPrzegubu = (model: Model, nr: number, lbd: number, x: number): boolean => {
  const zaKoncem = najdluzszeRamie(model, model.projekt.zbrojenie.prety[nr]!.srednica) / 1000;
  return kawalkiW(model.kawalki[nr]!, x).some((k) => (k.lewy === 'przegub' && x - k.od + zaKoncem < lbd / 1000) || (k.prawy === 'przegub' && k.do - x + zaKoncem < lbd / 1000));
};

// --- Utwierdzenie ---

type Wyniki = Pick<Analiza, 'sgn' | 'sgnPrzesunieta' | 'nosnosci'>;

const NAZWA: Record<Strona, string> = { dol: 'dolne', gora: 'górne' };

/** Moment z utwierdzenia przejmują tylko te pręty, które wchodzą w ścianę na długość zakotwienia. Wspornik nie ma nic innego. */
export function zakotwienieWUtwierdzeniu(model: Model, { sgn, sgnPrzesunieta, nosnosci }: Wyniki, slad?: Krok[]): Sprawdzenie {
  const { projekt: { belka, zbrojenie } } = model;
  const opis = { id: 'zakotwienieWUtwierdzeniu', nazwa: 'Zakotwienie prętów w utwierdzeniu', grupa: 'nosnosc', punkt: '8.4.4 (8.4), 9.2.1.3', warunek: 'max', jednostka: 'mm' } as const;
  const warunki = warunkiGrup(model);
  interface Kandydat extends KoniecPreta { podpora: Podpora; strona: Strona; nr: number; MEd: number; MRd: number; naSkrecanie: number; sigmaSd: number; zaLicem: number }
  let n: Kandydat | undefined;
  for (const podpora of belka.podpory) {
    const znak = koniecBelki(model, podpora);
    // Łyżwa to oś symetrii: pręty biegną za nią dalej, więc nie ma czego kotwić.
    if (!zamocowana(podpora) || !trzyma(podpora.wiezy.pion) || znak === null) continue;
    const i = stacjaPodpory(model, podpora.x, znak);
    const zaLicem = Math.max(0, dlugoscZaLicem(podpora, zbrojenie.otulina));
    const TEd = Math.max(Math.abs(sgn.Tmin[i]!), Math.abs(sgn.Tmax[i]!));
    for (const strona of ['gora', 'dol'] as const) {
      const MEd = strona === 'gora' ? -sgnPrzesunieta.Mmin[i]! : sgnPrzesunieta.Mmax[i]!;
      if (MEd <= 1e-6) continue;
      const grupy = zbrojenie.prety.flatMap((g, nr) => (g.polozenie === strona && dochodziDoKonca(model, g, znak) ? [{ g, nr }] : []));
      // Bez prętów, które dochodzą do ściany, nie ma czego kotwić, a brak nośności pokazuje już zginanie.
      if (grupy.length === 0) continue;
      const MRd = (strona === 'gora' ? nosnosci.MRdGora : nosnosci.MRdDol)[i]!;
      const pas = podzialPretow(model, sekcjaW(model, i), strona, { MEd, MPrzesuniety: MEd, MRd, zSciskania: 0, TEd, cotTheta: nosnosci.cotTheta[i]! });
      const naSkrecanie = pas.skrecanie / pas.calkowite;
      const sigmaSd = fyd(model) * Math.min(1, MEd / MRd + naSkrecanie);
      for (const { nr } of grupy) {
        const k = koniecPreta(model, nr, warunki[nr]!, sigmaSd, zaLicem, podpora.zakotwienie !== undefined);
        if (!n || k.lbd / k.dostepne > n.lbd / n.dostepne) n = { ...k, podpora, strona, nr, MEd, MRd, naSkrecanie, sigmaSd, zaLicem };
      }
    }
  }
  if (!n) return nieDotyczy({ ...opis, opis: 'Belka nie kończy się w utwierdzeniu, które przenosi moment.' });
  const { podpora, strona, nr, lbd, dostepne, zagiety, zaLicem } = n;
  const { srednica } = zbrojenie.prety[nr]!;
  if (slad) {
    slad.push({
      symbol: String.raw`\sigma_{sd}`, punkt: '8.4.3(2)', jednostka: 'MPa', wynik: n.sigmaSd,
      opis: `Naprężenie w prętach w licu utwierdzenia ${podpora.id}${n.naSkrecanie > 0 ? ', razem ze skręcaniem, które zajmuje część prętów' : ''}. Tę siłę musi przejąć beton ściany.`,
      wzor: String.raw`\sigma_{sd} = f_{yd} \cdot \min(1; \frac{M_{Ed}}{M_{Rd}}${n.naSkrecanie > 0 ? String.raw` + \frac{A_{sl,T}}{A_{sl}}` : ''})`,
      podstawienie: String.raw`${tex(fyd(model), 2)} \cdot \min(1; \frac{${tex(n.MEd, 2)}}{${tex(n.MRd, 2)}}${n.naSkrecanie > 0 ? ` + ${tex(n.naSkrecanie, 4)}` : ''})`,
    });
    koniecPreta(model, nr, warunki[nr]!, n.sigmaSd, zaLicem, podpora.zakotwienie !== undefined, slad);
  }
  const prosty = dlugoscZakotwienia(model, srednica, { ...warunki[nr]!, sigmaSd: n.sigmaSd }).lbd;
  const potrzeba = pl(Math.ceil(prosty / 10) * 10);
  const wynik = sprawdzenie({
    ...opis, wartosc: lbd, granica: dostepne, x: podpora.x,
    opis: {
      dobrze: zagiety
        ? `Prosty pręt się nie mieści: potrzeba ${potrzeba} mm za licem podpory ${podpora.id}, a jest ${pl(zaLicem)} mm. Zagnij pręty ${NAZWA[strona]} w głąb ściany, odcinek za zagięciem co najmniej ${pl(Math.ceil(Math.max(lbd - zaLicem, 10 * srednica) / 10) * 10)} mm.`
        : `Pręty ${NAZWA[strona]} wchodzą w podporę ${podpora.id} na ${pl(dostepne)} mm, a potrzebują ${pl(lbd)} mm.`,
      zle: `${dostepne === 0 ? `Pręty ${NAZWA[strona]} kończą się w licu podpory ${podpora.id}, więc nic ich nie trzyma.` : `Pręty ${NAZWA[strona]} wchodzą w podporę ${podpora.id} za płytko, na ${pl(zaLicem)} mm.`} Wprowadź je za lico na co najmniej ${potrzeba} mm i wpisz tę długość przy podporze.`,
    },
  });
  // Zagięcie trzeba narysować, więc nie może wyglądać jak zwykłe „spełnione”. Tak samo robi sprawdzenie podpory skrajnej.
  return zagiety && wynik.status === 'spelnione' ? { ...wynik, status: 'blisko' } : wynik;
}
