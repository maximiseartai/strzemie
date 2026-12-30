/** Warunki konstrukcyjne słupa: 9.5, odstępy prętów z 8.2 i otulina z 4.4.1. Załącznik krajowy zostawia wartości zalecane. */
import { DOMYSLNE } from '../domyslne.ts';
import { minOdstepPretow } from '../przekroj/prety.ts';
import { MOCNY_BETON, OTULINA_TRWALOSC } from '../sgn/konstrukcja.ts';
import { pl, sprawdzenie, tex, texKrotko as t, wGore, zeroJedynkowe } from '../sgn/wspolne.ts';
import type { Krok, Sprawdzenie } from '../wyniki.ts';
import type { DaneSlupa } from './dane.ts';
import type { GeometriaSlupa, PretSlupa } from './przekroj.ts';

const FI_MIN = 8;
/** (9.12N) i 9.5.2(3). */
const [Z_SILY, RHO_MIN, RHO_MAX, RHO_MAX_ZAKLAD] = [0.1, 0.002, 0.04, 0.08];
/** 9.5.3(3), (4) i (6). */
const [ILE_SREDNIC, NAJWIEKSZY_ROZSTAW, PRZY_KONCACH, OD_TRZYMANEGO] = [20, 400, 0.6, 150];

const odleglosc = (a: PretSlupa, b: PretSlupa): number => Math.hypot(a.y - b.y, a.z - b.z);

export interface WarunkiSlupa {
  AsMin: number;
  AsMax: number;
  /** Największy rozstaw strzemion: na długości słupa i przy końcach, mm. */
  rozstaw: number;
  rozstawPrzyKoncach: number;
  odcinek: number;
  srednicaStrzemion: number;
  /** Z trwałości i z przyczepności, bez odchyłki, i razem z nią. */
  trwalosc: number;
  przyczepnosc: number;
  odchylka: number;
  otulina: number;
  odstep: number;
}

/** Same granice, bez pytania, czy słup je spełnia. Korzysta z nich też dobór. @param NEd największa siła ściskająca, kN */
export function granicePretow({ beton28: { fck }, zbrojenie, kruszywo, srodowisko, stal, parametry }: DaneSlupa, g: GeometriaSlupa, NEd: number): WarunkiSlupa {
  const srednice = g.prety.map((p) => p.srednica);
  const [najgrubszy, najcienszy] = [Math.max(...srednice), Math.min(...srednice)];
  const { ekspozycja, okresUzytkowania = DOMYSLNE.okresUzytkowania } = srodowisko;
  const klasa = (fck >= MOCNY_BETON[ekspozycja] ? 3 : 4) + (okresUzytkowania === 100 ? 2 : 0);
  const trwalosc = OTULINA_TRWALOSC[ekspozycja][klasa - 1]!;
  const odchylka = zbrojenie.odchylkaOtuliny ?? DOMYSLNE.odchylkaOtuliny;
  const fiS = zbrojenie.strzemiona.srednica;
  const gruby = kruszywo > 32 ? 5 : 0;
  const rozstaw = Math.min(ILE_SREDNIC * najcienszy, g.h, g.b, NAJWIEKSZY_ROZSTAW);
  return {
    AsMin: Math.max((Z_SILY * Math.max(0, NEd) * 1e3) / (stal.fyk / parametry.gammaS), RHO_MIN * g.A), AsMax: RHO_MAX * g.A, rozstaw, rozstawPrzyKoncach: PRZY_KONCACH * rozstaw, odcinek: Math.max(g.h, g.b),
    srednicaStrzemion: Math.max(6, najgrubszy / 4),
    trwalosc, przyczepnosc: Math.max(fiS, najgrubszy - fiS) + gruby, odchylka, otulina: Math.max(fiS + gruby, najgrubszy + gruby - fiS, trwalosc, 10) + odchylka,
    odstep: minOdstepPretow(najgrubszy, kruszywo),
  };
}

export function warunkiKonstrukcyjne(dane: DaneSlupa, g: GeometriaSlupa, NEd: number, slad?: Krok[]): Sprawdzenie[] {
  const { zbrojenie: { prety, strzemiona, otulina }, przekroj, srodowisko: { ekspozycja } } = dane;
  const w = granicePretow(dane, g, NEd);
  const wspolne = { grupa: 'konstrukcja', x: null } as const;
  const srednice = g.prety.map((p) => p.srednica);
  const [najgrubszy, najcienszy] = [Math.max(...srednice), Math.min(...srednice)];
  const cm2 = (mm2: number) => mm2 / 100;
  const krok = (k: Krok) => slad?.push(k);
  const wynik: Sprawdzenie[] = [];

  if (przekroj.ksztalt === 'prostokat') {
    const [dluzszy, krotszy] = [Math.max(g.h, g.b), Math.min(g.h, g.b)];
    wynik.push(zeroJedynkowe({
      ...wspolne, id: 'slupCzySciana', nazwa: 'Słup czy ściana', punkt: '9.5.1(1)', warunek: 'max', jednostka: '', wartosc: dluzszy / krotszy, granica: 4,
      opis: { dobrze: 'Przekrój jest dość krępy, więc obowiązują przepisy dla słupów.', zle: 'Dłuższy bok jest ponad 4 razy większy od krótszego, więc to ściana i obowiązuje ją 9.6. Pogrub przekrój.' },
    }));
  }

  krok({
    symbol: 'A_{s,min}', nazwa: 'Najmniejsze zbrojenie', punkt: '9.5.2(2) (9.12N)', jednostka: 'cm²', wynik: cm2(w.AsMin), opis: 'Pręty muszą przejąć co najmniej jedną dziesiątą siły i zajmować 0,2% przekroju.',
    wzor: String.raw`A_{s,min} = \max\left(\frac{0{,}10 \cdot N_{Ed}}{f_{yd}}; 0{,}002 \cdot A_c\right)`,
    podstawienie: String.raw`\max\left(\frac{0{,}10 \cdot ${tex(Math.max(0, NEd) * 1e3, 0)}}{${tex(dane.stal.fyk / dane.parametry.gammaS)}}; 0{,}002 \cdot ${tex(g.A, 0)}\right)`,
  });
  krok({
    symbol: 'A_{s,max}', nazwa: 'Największe zbrojenie', punkt: '9.5.2(3)', jednostka: 'cm²', wynik: cm2(w.AsMax), opis: 'Poza zakładami 4% przekroju, na zakładzie 8%. Gęściej beton nie wypełni formy.',
    wzor: String.raw`A_{s,max} = 0{,}04 \cdot A_c`, podstawienie: String.raw`0{,}04 \cdot ${tex(g.A, 0)}`,
  });
  wynik.push(sprawdzenie({
    ...wspolne, id: 'zbrojenieMinimalneSlupa', nazwa: 'Najmniejsze zbrojenie', punkt: '9.5.2(2) (9.12N)', warunek: 'min', jednostka: 'cm²', wartosc: cm2(g.As), granica: cm2(w.AsMin),
    opis: { dobrze: 'Prętów jest dość jak na siłę w słupie.', zle: `Za mało prętów: brakuje ${wGore(cm2(w.AsMin - g.As), 2)} cm².` },
  }), sprawdzenie({
    ...wspolne, id: 'zbrojenieMaksymalneSlupa', nazwa: 'Największe zbrojenie', punkt: '9.5.2(3)', warunek: 'max', jednostka: 'cm²', wartosc: cm2(g.As), granica: cm2(w.AsMax),
    opis: {
      dobrze: 2 * g.As > RHO_MAX_ZAKLAD * g.A ? 'Prętów nie jest za dużo. Na zakładzie jest ich dwa razy więcej i przekroczą 8%, więc nie łącz wszystkich w jednym miejscu.' : 'Prętów nie jest za dużo, także na zakładzie.',
      zle: `Prętów jest o ${wGore(cm2(g.As - w.AsMax), 1)} cm² za dużo. Powiększ przekrój.`,
    },
  }), zeroJedynkowe({
    ...wspolne, id: 'srednicaPretowSlupa', nazwa: 'Średnica prętów', punkt: '9.5.2(1)', warunek: 'min', jednostka: 'mm', wartosc: najcienszy, granica: FI_MIN,
    opis: { dobrze: 'Pręty nie są za cienkie.', zle: `Najcieńszy pręt słupa ma mieć co najmniej ${FI_MIN} mm.` },
  }));
  if (prety.uklad === 'okrag') {
    wynik.push(zeroJedynkowe({
      ...wspolne, id: 'liczbaPretowSlupa', nazwa: 'Liczba prętów', punkt: '9.5.2(4)', warunek: 'min', jednostka: '', wartosc: prety.liczba, granica: 4,
      opis: { dobrze: 'Prętów na okręgu jest dość.', zle: 'Okrągły słup musi mieć co najmniej 4 pręty.' },
    }));
  }

  let odstep = Infinity;
  g.prety.forEach((a, i) => g.prety.slice(i + 1).forEach((b) => { odstep = Math.min(odstep, odleglosc(a, b) - (a.srednica + b.srednica) / 2); }));
  krok({
    symbol: 's_{min}', nazwa: 'Najmniejszy odstęp prętów', punkt: '8.2(2)', jednostka: 'mm', wynik: w.odstep, opis: 'Tyle miejsca w świetle potrzebuje beton, żeby przejść między prętami.',
    wzor: String.raw`s_{min} = \max(\phi; d_g + 5; 20)`, podstawienie: String.raw`\max(${t(najgrubszy)}; ${t(dane.kruszywo)} + 5; 20)`,
  });
  wynik.push(sprawdzenie({
    ...wspolne, id: 'odstepPretowSlupa', nazwa: 'Odstęp prętów', punkt: '8.2(2)', warunek: 'min', jednostka: 'mm', wartosc: Math.max(0, odstep), granica: w.odstep,
    opis: { dobrze: 'Beton przejdzie między prętami.', zle: `Między prętami jest ${pl(Math.max(0, odstep))} mm, a potrzeba ${pl(w.odstep)} mm. Weź mniej grubszych prętów albo większy przekrój.` },
  }));

  krok({
    symbol: String.raw`\phi_{w,min}`, nazwa: 'Najcieńsze strzemię', punkt: '9.5.3(1)', jednostka: 'mm', wynik: w.srednicaStrzemion, opis: 'Strzemię trzyma pręty, żeby się nie wyboczyły, więc zależy od najgrubszego z nich.',
    wzor: String.raw`\phi_w \ge \max(6; \phi/4)`, podstawienie: String.raw`\max(6; ${t(najgrubszy)}/4)`,
  });
  krok({
    symbol: 's_{cl,tmax}', nazwa: 'Największy rozstaw strzemion', punkt: '9.5.3(3)', jednostka: 'mm', wynik: w.rozstaw, opis: 'Rzadziej pręt mógłby się wyboczyć między strzemionami.',
    wzor: String.raw`s_{cl,tmax} = \min(20 \cdot \phi_{min}; b; 400)`, podstawienie: String.raw`\min(20 \cdot ${t(najcienszy)}; ${t(Math.min(g.h, g.b))}; 400)`,
  });
  krok({
    symbol: String.raw`0{,}6 \cdot s_{cl,tmax}`, nazwa: 'Rozstaw przy końcach', punkt: '9.5.3(4)', jednostka: 'mm', wynik: w.rozstawPrzyKoncach,
    opis: `Na odcinku ${pl(w.odcinek)} mm od belki albo stropu, czyli na długości większego boku słupa, i na zakładzie prętów grubszych niż 14 mm.`,
    wzor: String.raw`0{,}6 \cdot s_{cl,tmax}`, podstawienie: String.raw`0{,}6 \cdot ${t(w.rozstaw)}`,
  });
  wynik.push(zeroJedynkowe({
    ...wspolne, id: 'srednicaStrzemionSlupa', nazwa: 'Średnica strzemion', punkt: '9.5.3(1)', warunek: 'min', jednostka: 'mm', wartosc: strzemiona.srednica, granica: w.srednicaStrzemion,
    opis: { dobrze: 'Strzemiona są dość grube, żeby trzymać pręty.', zle: `Pręty fi ${pl(najgrubszy)} potrzebują strzemion o średnicy co najmniej ${wGore(w.srednicaStrzemion)} mm.` },
  }), zeroJedynkowe({
    ...wspolne, id: 'rozstawStrzemionSlupa', nazwa: 'Rozstaw strzemion', punkt: '9.5.3(3)', warunek: 'max', jednostka: 'mm', wartosc: strzemiona.rozstaw, granica: w.rozstaw,
    opis: { dobrze: 'Strzemiona są dość gęsto, żeby pręty się nie wyboczyły.', zle: `Zmniejsz rozstaw strzemion do ${pl(Math.floor(w.rozstaw / 10) * 10)} mm.` },
  }), zeroJedynkowe({
    ...wspolne, id: 'rozstawPrzyKoncachSlupa', nazwa: 'Zagęszczenie strzemion', punkt: '9.5.3(4)', warunek: 'max', jednostka: 'mm', wartosc: strzemiona.rozstawPrzyKoncach, granica: w.rozstawPrzyKoncach,
    opis: { dobrze: 'Przy belce i na zakładzie strzemiona są zagęszczone.', zle: `Na odcinku ${pl(w.odcinek)} mm od belki i na zakładzie daj strzemiona co ${pl(Math.floor(w.rozstawPrzyKoncach / 10) * 10)} mm.` },
  }), zeroJedynkowe({
    ...wspolne, id: 'odcinekZageszczenia', nazwa: 'Długość zagęszczenia', punkt: '9.5.3(4)(i)', warunek: 'min', jednostka: 'mm', wartosc: strzemiona.odcinekPrzyKoncach ?? w.odcinek, granica: w.odcinek,
    opis: { dobrze: 'Zagęszczenie sięga na szerokość słupa od belki.', zle: `Strzemiona trzeba zagęścić na długości co najmniej ${pl(w.odcinek)} mm od każdego końca.` },
  }));

  if (prety.uklad === 'boki') {
    const trzymane = g.prety.filter((p) => p.narozny);
    const najdalej = strzemiona.spinki ? 0 : Math.max(0, ...g.prety.filter((p) => !p.narozny).map((p) => Math.min(...trzymane.map((q) => odleglosc(p, q)))));
    wynik.push(zeroJedynkowe({
      ...wspolne, id: 'pretyTrzymane', nazwa: 'Pręty trzymane strzemionami', punkt: '9.5.3(6)', warunek: 'max', jednostka: 'mm', wartosc: najdalej, granica: OD_TRZYMANEGO,
      opis: { dobrze: strzemiona.spinki ? 'Pręty między narożami trzymają spinki.' : 'Każdy pręt leży blisko naroża strzemienia, więc nie wyboczy się na zewnątrz.', zle: `Pręt leży ${pl(najdalej)} mm od najbliższego naroża strzemienia, a wolno 150 mm. Dodaj spinki albo drugie strzemię.` },
    }));
  }
  krok({
    symbol: 'c_{nom}', nazwa: 'Otulina', punkt: '4.4.1.1(2) (4.1)', jednostka: 'mm', wynik: w.otulina, opis: 'Otulina strzemienia potrzebna z powodu korozji i przyczepności, razem z odchyłką wykonania.',
    wzor: String.raw`c_{nom} = \max(c_{min,b}; c_{min,dur}; 10) + \Delta c_{dev}`, podstawienie: String.raw`\max(${t(w.przyczepnosc)}; ${t(w.trwalosc)}; 10) + ${t(w.odchylka)}`,
  });
  wynik.push(sprawdzenie({
    ...wspolne, id: 'otulinaSlupa', nazwa: 'Otulina', punkt: '4.4.1 (4.1)', warunek: 'min', jednostka: 'mm', wartosc: otulina, granica: w.otulina,
    opis: { dobrze: `Otulina wystarcza w klasie ekspozycji ${ekspozycja}.`, zle: `Zwiększ otulinę strzemion do co najmniej ${wGore(w.otulina)} mm.` },
  }));
  return wynik;
}
