/**
 * Pręty, które kończą się przy przegubie. Moment jest tam zerowy, ale siła poprzeczna przechodzi z jednej części na drugą przez pręty pionowe,
 * a z ich końca odchodzi ukośny ściskany pas betonu i to on ciągnie pręty podłużne, tak samo jak nad podporą skrajną, 9.2.1.4(2) i rys. 10.4.
 * Część, która leży na drugiej, ma rozciągany dół. Część, która ją niesie, jest wspornikiem, więc ma rozciąganą górę.
 *
 * Przy przegubie nie ma podpory, w którą pręt mógłby wejść. Program przyjmuje, że jest zagięty w głąb belki albo zrobiono z niego pętlę, i mówi o tym.
 */
import { zaokraglijX, type Model } from '../model.ts';
import { najwiekszeStrzemie, poleKola } from '../przekroj/prety.ts';
import type { PrzegubBelki } from '../schemat.ts';
import type { Krok, Obwiednia, Sprawdzenie } from '../wyniki.ts';
import { nosnoscScinania } from './scinanie.ts';
import { przekrojZastepczy } from './skrecanie.ts';
import { fyd, pl, sprawdzenie, tex, wGore, type Strona } from './wspolne.ts';
import { dlugoscZakotwienia, warunkiGrup, type WarunkiZakotwienia } from './zakotwienie.ts';
import { najdluzszeRamie, ZA_LUKIEM } from './zakotwienie-podpory.ts';

export interface KoniecPrzyPrzegubie {
  przegub: PrzegubBelki;
  /** Część belki: 1 = na prawo od przegubu, -1 = na lewo. */
  znak: 1 | -1;
  pas: Strona;
  /** Indeks grupy. null = po tej stronie nie ma prętów, które mogłyby wziąć siłę. */
  nr: number | null;
  /** kN. */
  VEd: number;
  odSkrecania: number;
  N: number;
  /** Miejsce, w którym pręt jest najbliżej wyrwania, mm od przegubu, i siła od momentu, który już tam jest, kN. */
  s: number;
  odMomentu: number;
  /** Siła w prętach w tym miejscu, kN, ich pole, mm², i naprężenie, MPa. */
  F: number;
  As: number;
  sigmaSd: number;
  /** a_l i z, mm. */
  al: number;
  z: number;
  lbd: number;
  /** Ile pręta siedzi w betonie za tym miejscem, mm. */
  dostepne: number;
  /** Ile z tego leży na prosto. Reszta to ramię. */
  prosto: number;
}

/** Część belki kończy się przy przegubie krzyżulcem, który nie bywa bardziej stromy niż 45°, więc ciągnie pręty co najmniej siłą V. */
const NAJMNIEJ_AL = 1;

const warunkiZagietego = (w: WarunkiZakotwienia, sigmaSd: number): WarunkiZakotwienia => ({ ...w, sigmaSd, cd: w.cdZagietego ?? 0, zagiety: true });

export function koncePrzyPrzegubach(model: Model, { Mmin, Mmax, Vmin, Vmax, Tmin, Tmax, N }: Obwiednia): KoniecPrzyPrzegubie[] {
  const { x, projekt: { belka, zbrojenie } } = model;
  const warunki = warunkiGrup(model);
  return (belka.przeguby ?? []).filter((g) => g.zwalnia.obrot).flatMap((przegub) => ([-1, 1] as const).flatMap((znak) => {
    const os = zaokraglijX(przegub.x);
    const i = znak > 0 ? x.lastIndexOf(os) : x.indexOf(os);
    const sekcja = model.sekcje[model.sekcjaStacji[i]!]!;
    const podpora = belka.podpory.find((p) => zaokraglijX(p.x) === os);
    // Gdy przegub stoi nad podporą, każda część leży na jej połowie.
    const prosto = podpora ? Math.max(0, podpora.szerokosc / 2 - zbrojenie.otulina) : 0;
    const TEd = Math.max(Math.abs(Tmin[i]!), Math.abs(Tmax[i]!));
    const rozciaga = Math.max(0, N?.max[i] ?? 0);
    return (['dol', 'gora'] as const).flatMap((pas): KoniecPrzyPrzegubie[] => {
      const VEd = Math.max(0, (pas === 'dol') === (znak > 0) ? Vmax[i]! : -Vmin[i]!);
      const { al, cotTheta, d } = nosnoscScinania(model, sekcja, { VEd, MEd: pas === 'dol' ? 0 : -1e-9, TEd });
      const { Ak, uk } = przekrojZastepczy(model, sekcja);
      const odSkrecania = Ak > 0 ? (TEd * uk * cotTheta * 1e3) / (4 * Ak) : 0;
      const z = 0.9 * d;
      const przyPrzegubie = VEd * Math.max(d > 0 ? al / z : 0, NAJMNIEJ_AL) + odSkrecania + rozciaga;
      if (przyPrzegubie < 1e-6) return [];
      const wspolne = { przegub, znak, pas, VEd, odSkrecania, N: rozciaga, al, z, prosto };
      const grupy = zbrojenie.prety.flatMap((g, nr) => (g.polozenie === pas
        && model.kawalki[nr]!.some((k) => (znak > 0 ? k.lewy === 'przegub' && k.od === przegub.x : k.prawy === 'przegub' && k.do === przegub.x)) ? [{ g, nr }] : []));
      const As = grupy.reduce((s, { g }) => s + g.liczba * poleKola(g.srednica), 0);
      if (As === 0) return [{ ...wspolne, nr: null, s: 0, odMomentu: 0, F: przyPrzegubie, As, sigmaSd: Infinity, lbd: Infinity, dostepne: 0 }];
      return grupy.map(({ g, nr }) => {
        const ramie = najdluzszeRamie(model, g.srednica);
        const zaKoncem = prosto + (ramie >= ZA_LUKIEM * g.srednica ? ramie : 0);
        const pelne = dlugoscZakotwienia(model, g.srednica, warunkiZagietego(warunki[nr]!, fyd(model))).lbd;
        let naj: KoniecPrzyPrzegubie | undefined;
        // Dalej od przegubu dochodzi moment, ale i pręt siedzi w betonie głębiej. Liczy się miejsce, w którym zapas jest najmniejszy.
        for (let j = i; j >= 0 && j < x.length; j += znak) {
          const s = Math.abs(x[j]! - os) * 1000;
          if (j !== i && zaKoncem + s >= pelne) break;
          const odMomentu = (Math.max(0, pas === 'dol' ? Mmax[j]! : -Mmin[j]!) * 1e3) / z;
          const F = przyPrzegubie + odMomentu;
          const sigmaSd = (F * 1e3) / As;
          const { lbd } = dlugoscZakotwienia(model, g.srednica, warunkiZagietego(warunki[nr]!, sigmaSd));
          const dostepne = zaKoncem + s;
          if (!naj || lbd / dostepne > naj.lbd / naj.dostepne) naj = { ...wspolne, nr, s, odMomentu, F, As, sigmaSd, lbd, dostepne };
        }
        return naj!;
      });
    });
  }));
}

/** Ramię zagiętego końca liczone w osi pręta, mm. Krótsze niż 10 średnic niczego by nie dało. */
export const ramiePrzyPrzegubie = (model: Model, { nr, lbd, prosto, s }: KoniecPrzyPrzegubie): number => {
  const { srednica } = model.projekt.zbrojenie.prety[nr!]!;
  return Math.min(najdluzszeRamie(model, srednica), Math.max(lbd - prosto - s, 10 * srednica));
};

const wykorzystanie = (model: Model, k: KoniecPrzyPrzegubie): number =>
  (k.nr === null || k.dostepne === 0 ? Infinity : Math.max(k.lbd / k.dostepne, k.sigmaSd / fyd(model)));

const NAZWA: Record<Strona, [dopelniacz: string, mianownik: string]> = { dol: ['dolnych', 'dolne'], gora: ['górnych', 'górne'] };

export function sprawdzKoncePrzyPrzegubach(model: Model, obwiednia: Obwiednia, slad?: Krok[]): Sprawdzenie | null {
  const konce = koncePrzyPrzegubach(model, obwiednia);
  const [pierwszy] = konce;
  if (!pierwszy) return null;
  const n = konce.reduce((a, b) => (wykorzystanie(model, b) > wykorzystanie(model, a) ? b : a), pierwszy);
  const gdzie = `przegubu w x = ${pl(n.przegub.x, 2)} m`;
  const strona = `po ${n.znak > 0 ? 'prawej' : 'lewej'} stronie ${gdzie}`;
  const naPlyniecie = (n.As * fyd(model)) / 1e3;
  if (slad) {
    const fy = fyd(model, slad);
    slad.push({
      symbol: 'F_{Ed}', punkt: '9.2.1.4(2) (9.3), rys. 10.4', jednostka: 'kN', wynik: n.F,
      opis: `Siła, którą pręty ${NAZWA[n.pas][1]} muszą mieć zakotwioną ${strona}, choć moment jest w nim zerowy. Bierze się z ukośnego krzyżulca, który przy przegubie nie jest bardziej stromy niż 45°, więc ciągnie je co najmniej siłą V${n.odSkrecania > 0 ? ', i ze skręcania' : ''}${n.N > 0 ? ', a do tego dochodzi siła, która rozciąga belkę' : ''}.${n.s > 0 ? ` Najgorzej jest ${pl(n.s)} mm dalej, gdzie działa już moment.` : ''}`,
      wzor: String.raw`F_{Ed} = |V_{Ed}| \cdot \max(\frac{a_l}{z}; 1)${n.odMomentu > 0 ? String.raw` + \frac{M_{Ed}}{z}` : ''}${n.odSkrecania > 0 ? String.raw` + \frac{T_{Ed} \cdot u_k \cdot \cot\theta}{4 \cdot A_k}` : ''}${n.N > 0 ? ' + N_{Ed}' : ''}`,
      podstawienie: String.raw`${tex(n.VEd, 2)} \cdot \max(${n.z > 0 ? String.raw`\frac{${tex(n.al)}}{${tex(n.z)}}` : '0'}; 1)${n.odMomentu > 0 ? ` + ${tex(n.odMomentu, 2)}` : ''}${n.odSkrecania > 0 ? ` + ${tex(n.odSkrecania, 2)}` : ''}${n.N > 0 ? ` + ${tex(n.N, 2)}` : ''}`,
    });
    if (n.nr !== null) {
      slad.push({
        symbol: String.raw`\sigma_{sd}`, punkt: '8.4.3(2)', jednostka: 'MPa', wynik: n.sigmaSd,
        opis: `Naprężenie w tych prętach. Nie może być większe niż ${pl(fy)} MPa, bo wtedy zaczynają płynąć.`,
        wzor: String.raw`\sigma_{sd} = \frac{F_{Ed}}{A_s}`, podstawienie: String.raw`\frac{${tex(n.F, 2)} \cdot 10^{3}}{${tex(n.As)}}`,
      });
      const { srednica } = model.projekt.zbrojenie.prety[n.nr]!;
      dlugoscZakotwienia(model, srednica, warunkiZagietego(warunkiGrup(model)[n.nr]!, n.sigmaSd), slad);
      const [ramie, strzemie, { otulina }] = [najdluzszeRamie(model, srednica), najwiekszeStrzemie(model.projekt), model.projekt.zbrojenie];
      slad.push({
        symbol: 'l_{jest}', punkt: '8.4.3(3), rys. 8.1', jednostka: 'mm', wynik: n.dostepne,
        opis: `Tyle pręta zagiętego w głąb belki mieści się między otulinami${n.prosto > 0 ? ', razem z odcinkiem nad podporą' : ''}. Długość mierzy się po osi pręta.`,
        wzor: String.raw`l_{jest} = h - 2 \cdot (c + \phi_w) - \phi${n.prosto + n.s > 0 ? ' + l_{prosto}' : ''}`,
        podstawienie: ramie >= ZA_LUKIEM * srednica
          ? String.raw`${tex(model.geometria.h)} - 2 \cdot (${tex(otulina)} + ${tex(strzemie)}) - ${tex(srednica)}${n.prosto + n.s > 0 ? ` + ${tex(n.prosto + n.s)}` : ''}` : tex(n.dostepne),
      });
    }
  }
  const zle = (): string => {
    if (n.nr === null) return `Pręty ${NAZWA[n.pas][1]} nie dochodzą do ${gdzie}, a ${strona} ciągnie je ${pl(n.F, 1)} kN, choć moment jest tam zerowy. Doprowadź je do samego przegubu.`;
    if (n.F > naPlyniecie) return `${strona[0]!.toUpperCase()}${strona.slice(1)} pręty ${NAZWA[n.pas][1]} ciągnie ${pl(n.F, 1)} kN, a przeniosą ${pl(naPlyniecie, 1)} kN. Dodaj tam pręty: brakuje ${wGore((n.F * 1e3) / fyd(model) / 100 - n.As / 100, 1)} cm².`;
    return `Pręty ${NAZWA[n.pas][1]} ${strona} nie mają gdzie się zakotwić: po zagięciu mieści się ich ${pl(n.dostepne)} mm, a potrzeba ${pl(n.lbd)} mm. Daj tam więcej cieńszych prętów ${NAZWA[n.pas][0]} albo zwiększ wysokość belki.`;
  };
  const ramiona = konce.flatMap((k) => (k.nr === null ? [] : [ramiePrzyPrzegubie(model, k)]));
  const wynik = sprawdzenie({
    id: 'zakotwieniePrzyPrzegubie', nazwa: 'Zakotwienie prętów przy przegubie', grupa: 'nosnosc', punkt: '9.2.1.4(2) (9.3), 10.9.4.6', warunek: 'max', jednostka: 'mm',
    wartosc: Number.isFinite(n.lbd) ? n.lbd : 10 * (model.projekt.zbrojenie.prety[0]?.srednica ?? 16), granica: n.dostepne, x: n.przegub.x, wytezenie: wykorzystanie(model, n),
    opis: {
      dobrze: `Zagnij pręty przy ${konce.some((k) => k.przegub !== n.przegub) ? 'przegubach' : 'przegubie'} w głąb belki na co najmniej ${pl(Math.ceil(Math.max(...ramiona) / 10) * 10)} mm albo zrób z nich pętle. Moment jest tam zerowy, ale siła poprzeczna i tak ciągnie je do ${pl(Math.max(...konce.map((k) => k.F)), 1)} kN.`,
      zle: n.nr === null || wykorzystanie(model, n) > 1 ? zle() : '',
    },
  });
  // Zagięcie trzeba narysować, więc nie może wyglądać jak zwykłe „spełnione”. Tak samo robi sprawdzenie podpory skrajnej.
  return wynik.status === 'spelnione' ? { ...wynik, status: 'blisko' } : wynik;
}
