/** Przykłady z książek: te same porównania, których pilnują testy silnika, z nazwami i źródłami do pokazania. */
import { analizuj, STALE, type KlasaBetonu, type Parametry } from '@strzemie/silnik';
import { projektBelki } from '../../aplikacja/web/src/sprawdzenie/projekt.ts';
import type { OpisBelki, Porownanie, Zrodlo } from '../../aplikacja/web/src/sprawdzenie/typy.ts';
import { najblizszaStal } from './materialy.ts';
import { policzPowody, temat, zaokraglij, type Pomiar } from './temat.ts';
import { zTestu } from './z-testow.ts';

type Liczby = Record<string, number>;
interface Zapis {
  id: string;
  opis?: string;
  tytul?: string;
  zrodlo: { tytul: string; url: string; strona?: string; miejsce?: string };
  wynik_zrodla: Liczby;
  uwagi: string;
}
interface Zadanie extends Zapis {
  zadanie: string;
  wspolczynniki: Liczby;
  dane: Liczby & { prety?: { A_s: number; y: number }[] };
  bledy_zrodla: Record<string, string>;
  tolerancja_proc: number;
}

/** Nazwa, jednostka i, gdy źródło podaje w innej, mnożnik. */
type Opis = readonly [nazwa: string, jednostka: string, mnoznik?: number];

/** Zadanie na wymiarowanie sprawdzamy odwrotnie: zbrojenie ze źródła ma przenieść siłę, na którą je tam dobrano. */
const M_DOBRANE: Opis = ['Nośność na zginanie z prętami ze źródła', 'kNm'];
const V_DOBRANE: Opis = ['Nośność na ścinanie ze strzemionami ze źródła', 'kN'];

const NOSNOSC: Record<string, Opis> = {
  M_Rd: ['Nośność na zginanie', 'kNm'], A_s1: M_DOBRANE, A_s2: M_DOBRANE,
  V_Rdc: ['Nośność na ścinanie bez strzemion', 'kN'], V_Rds: ['Nośność strzemion', 'kN'], V_Rdmax: ['Nośność betonu na ściskanie ukośne', 'kN'],
  s: V_DOBRANE, Asw_s: V_DOBRANE, Asw_s_V: V_DOBRANE,
  v_Ed: ['Ścinanie między półką a środnikiem', 'MPa'], v_Rdmax: ['Największe ścinanie półki', 'MPa'], Asf_s: ['Pręty łączące półkę', 'mm²/mm'],
  T_Rdmax: ['Największe skręcanie betonu', 'kNm'], T_Rdc: ['Skręcanie, przy którym pęka beton', 'kNm'],
  Asw_s_T: ['Nośność na skręcanie ze strzemionami ze źródła', 'kNm'], A_sl_T: ['Nośność na skręcanie z prętami ze źródła', 'kNm'],
  Asw_s_suma: ['Wykorzystanie strzemion ze źródła', ''], T_dop_przy_V: ['Wykorzystanie betonu przy skręcaniu ze źródła', ''],
  wyt_629: ['Wykorzystanie betonu, wzór (6.29)', ''], wyt_631: ['Potrzeba strzemion, wzór (6.31)', ''],
  l_bd: ['Długość zakotwienia', 'mm'], l_0: ['Długość zakładu', 'mm'],
};

const UZYTKOWANIE: Record<string, Opis> = {
  x: ['Wysokość strefy ściskanej', 'mm'], x_I: ['Oś obojętna przed zarysowaniem', 'mm'], x_II: ['Oś obojętna po zarysowaniu', 'mm'], x_u: ['Strefa ściskana przy zniszczeniu', 'mm'],
  sigma_c: ['Naprężenie w betonie', 'MPa'], sigma_s: ['Naprężenie w prętach', 'MPa'], sigma_s2: ['Naprężenie w prętach ściskanych', 'MPa'],
  As_min_srodnik: ['Najmniej prętów w środniku', 'mm²'], As_min_polka: ['Najmniej prętów w półce', 'mm²'],
  wk: ['Szerokość rysy', 'mm'], sr_max: ['Rozstaw rys', 'mm'], d_eps: ['Różnica odkształceń stali i betonu', '‰'], alfa_e_dl: ['Stosunek sztywności stali i betonu', ''],
  I_I: ['Bezwładność przed zarysowaniem', 'cm⁴', 1e-4], I_II: ['Bezwładność po zarysowaniu', 'cm⁴', 1e-4], Mcr: ['Moment rysujący', 'kNm'],
  v_I: ['Ugięcie bez rys', 'mm'], v: ['Ugięcie z rysami', 'mm'], f: ['Ugięcie z pełzaniem i skurczem', 'mm'], a: ['Ugięcie', 'mm'], zeta: ['Udział zarysowania', ''],
  kappa: ['Krzywizna', '1/km'], kappa_I: ['Krzywizna przed zarysowaniem', '1/km'], kappa_II: ['Krzywizna po zarysowaniu', '1/km'], kappa_u: ['Krzywizna przy zniszczeniu', '1/km'],
  EI_sieczna: ['Sztywność po zarysowaniu', 'MNm²'], M_Rd: ['Nośność na zginanie', 'kNm'], eps_s: ['Odkształcenie prętów', '‰'],
  phi: ['Współczynnik pełzania', ''], phi0: ['Pełzanie końcowe', ''], phi_90: ['Pełzanie po 90 dniach', ''], phi_RH: ['Wpływ wilgotności', ''], beta_fcm: ['Wpływ betonu', ''],
  beta_t0: ['Wpływ wieku', ''], beta_H: ['Wpływ wymiaru i wilgotności', ''], beta_c: ['Przebieg pełzania w czasie', ''], h0: ['Miarodajny wymiar', 'mm'], t0: ['Skorygowany wiek', 'dni'],
  eps_cd0: ['Skurcz od wysychania, podstawowy', '‰'], kh: ['Wpływ wymiaru na skurcz', ''], eps_cd: ['Skurcz od wysychania', '‰'], eps_ca: ['Skurcz autogeniczny', '‰'], eps_cs: ['Skurcz', '‰'],
  eps_cd_inf: ['Skurcz od wysychania, końcowy', '‰'], eps_cs_inf: ['Skurcz końcowy', '‰'], eps_cd_90: ['Skurcz od wysychania po 90 dniach', '‰'], eps_cs_90: ['Skurcz po 90 dniach', '‰'],
};

const POZAR: Record<string, Opis> = {
  T_naroze: ['Temperatura pręta w narożu', '°C'], T_srodek: ['Temperatura pręta środkowego', '°C'], T1: ['Temperatura pręta 1', '°C'], T2: ['Temperatura pręta 2', '°C'], T3: ['Temperatura pręta 3', '°C'],
  M_kNm: ['Nośność na zginanie', 'kNm'], ks_P: ['Reszta wytrzymałości strzemion', ''], VRds_kN: ['Nośność strzemion', 'kN'], VRdmax_kN: ['Nośność betonu na ściskanie ukośne', 'kN'],
  klasa: ['Klasa z tablicy', 'min'], a_wymagane_R120: ['Potrzebna odległość osi pręta, R 120', 'mm'], eta_fi: ['Obciążenie w pożarze do obliczeniowego', ''],
};

const PRZEKROJE: Record<string, Opis> = {
  A: ['Pole', 'mm²'], A_cal2: ['Pole', 'cal²'], A_polka_gorna: ['Pole półki górnej', 'mm²'], A_polka_dolna: ['Pole półki dolnej', 'mm²'],
  yc: ['Środek ciężkości od dołu', 'mm'], yc_cal: ['Środek ciężkości od dołu', 'cal'], y_od_gory: ['Środek ciężkości od góry', 'mm'],
  I: ['Bezwładność', 'mm⁴'], I_cm4: ['Bezwładność', 'cm⁴'], I_cal4: ['Bezwładność', 'cal⁴'], W_dol: ['Wskaźnik zginania dołu', 'mm³'],
  tau_max: ['Największe naprężenie styczne', 'MPa'], y_tau_max: ['Miejsce największego naprężenia stycznego', 'mm'], tau_os: ['Naprężenie styczne w osi', 'MPa'],
  tau_120_pod_osia: ['Naprężenie styczne 120 mm pod osią', 'MPa'], tau_srodnik: ['Naprężenie styczne w środniku', 'MPa'], tau_polka: ['Naprężenie styczne w półce', 'MPa'], tau_T: ['Naprężenie styczne od skręcania', 'MPa'],
  sigma_dol: ['Naprężenie na dole', 'MPa'], sigma_gora: ['Naprężenie na górze', 'MPa'], sigma_max: ['Największe naprężenie', 'MPa'],
  J_podzial_A: ['Sztywność skrętna, podział 1', 'mm⁴'], J_podzial_B: ['Sztywność skrętna, podział 2', 'mm⁴'], J_Bredt_cm4: ['Sztywność skrętna skrzynki', 'cm⁴'],
  T_polka: ['Skręcanie półki', 'kNm'], T_srodnik: ['Skręcanie środnika', 'kNm'], Ak: ['Pole wewnątrz osi ścianek', 'mm²'], uk: ['Obwód osi ścianek', 'mm'], u: ['Obwód', 'mm'], tef: ['Zastępcza grubość ścianki', 'mm'],
  As_plyta_dolna: ['Najmniej prętów w dolnej płycie', 'mm²'], As_scianka: ['Najmniej prętów w ściance', 'mm²'],
  V_scianka_kN: ['Siła w ściance', 'kN'], cot_theta: ['Kąt ściskanych pasm, cot θ', ''], VRdmax_scianka_kN: ['Nośność ścianki na ściskanie', 'kN'],
  Asw_s_pion: ['Strzemiona ścianki', 'mm²/mm'], Asw_s_poziom: ['Strzemiona płyty', 'mm²/mm'], Asl: ['Pręty podłużne na skręcanie', 'mm²'], Asw1_s_45: ['Strzemiona na skręcanie', 'mm²/mm'],
  v_Ed: ['Ścinanie między półką a środnikiem', 'MPa'], As_V: ['Pręty łączące półkę', 'cm²/m'], As_T: ['Pręty na skręcanie', 'cm²/m'], dF_kN: ['Siła w półce', 'kN'], VRdmax_kN: ['Największa siła w półce', 'kN'],
  ...Object.fromEntries([45, 35, 22].flatMap((kat) => [
    [`TRdmax_${kat}`, [`Największe skręcanie przy ${kat}°`, 'kNm']], [`VRdmax_${kat}`, [`Największe ścinanie przy ${kat}°`, 'kN']], [`Asl_${kat}`, [`Pręty podłużne przy ${kat}°`, 'mm²']],
  ] satisfies [string, Opis][])),
};

/** Nośność w pożarze ma w kluczu metodę i minuty. */
function opisz(slownik: Record<string, Opis>, klucz: string): Opis {
  const minuty = /^M_(odkszt_)?R(\d+)$/.exec(klucz);
  if (minuty) return [`Nośność po ${minuty[2]} min${minuty[1] ? ', metoda odkształceń' : ''}`, 'kNm'];
  const smuklosc = /^rho([\d.]+)_C(\d+)$/.exec(klucz);
  if (smuklosc) return [`Dopuszczalne L/d, ${smuklosc[1]!.replace('.', ',')}% prętów, f_ck = ${smuklosc[2]}`, ''];
  const opis = slownik[klucz];
  if (!opis) throw new Error(`Wielkość „${klucz}” nie ma nazwy do pokazania na ekranie.`);
  return opis;
}

/** Opisy w danych badawczych są zapisane klawiaturą. Na ekranie mają wyglądać jak w książce. */
const ZNAKI: readonly (readonly [RegExp, string])[] = [
  [/(\d)[x×](\d)/g, '$1 × $2'], [/(\d+) fi (\d)/g, '$1ø$2'], [/\bfi (\d)/g, 'ø$1'], [/\bgamma_/g, 'γ_'], [/\btheta\b/g, 'θ'], [/\brho_/g, 'ρ_'], [/\bnu =/g, 'ν ='],
  [/<=/g, '≤'], [/\*/g, ' · '], [/([cm]m)2\b/g, '$1²'], [/\bzle\b/g, 'złe'], [/^druk /, 's. '], [/^(?=\d)/, 's. '],
];
const czysto = (tekst: string, znaki: typeof ZNAKI = ZNAKI.slice(0, -2)): string => znaki.reduce((t, [wzor, na]) => t.replace(wzor, na), tekst);

// ---------------------------------------------------------------- belka do otwarcia

/** Przekrój z przykładu na zginanie jako belka 6 m z siłą w środku. Tylko wtedy, gdy program policzy dla niej tę samą nośność. */
function jakoBelka({ opis = '', dane: d, wspolczynniki: w }: Zadanie, As: number, MEd: number, MRd: number): OpisBelki | null {
  const beton = (['C20/25', 'C25/30', 'C30/37', 'C35/45'] as const satisfies readonly KlasaBetonu[]).find((k) => k.startsWith(`C${d.f_ck}/`));
  const stal = najblizszaStal(d.f_yk ?? 0);
  const b = d.b_w ?? d.b;
  if (!beton || STALE[stal].fyk !== d.f_yk || b === undefined || d.d === undefined || (d.prety && d.prety.length > 1)) return null;
  // Źródło często podaje do rachunku samo d, a całą wysokość tylko w opisie belki, na przykład „300x450”.
  const [, bOpisu, hOpisu] = (/(\d+)[x×](\d+)/.exec(opis) ?? []).map(Number);
  const h = d.h ?? (bOpisu === b && hOpisu! > d.d ? hOpisu! : d.d + 50);
  const parametry: Partial<Parametry> = {
    gammaC: w.gamma_c!, gammaS: w.gamma_s!, alfaCC: w.alpha_cc!, alfaCT: w.alpha_ct!, cotThetaMax: w.cot_theta_max!, kombinacja: '6.10', gammaQ: 1,
  };
  // Książka podaje gotową szerokość współpracującą, a belkę opisuje samym przekrojem. Bierzemy więc rozpiętość, przy której taka półka
  // współpracuje cała: wysięg najwyżej 0,2·L, 5.3.2.1(3).
  const wysieg = d.h_f && d.b_eff ? (d.b_eff - b) / 2 : 0;
  const L = Math.max(6, 2 * Math.ceil(wysieg / 0.2 / 2000));
  const belka: OpisBelki = {
    L, b, h, ...(d.h_f && d.b_eff ? { polka: { bf: d.b_eff, hf: d.h_f } } : {}), dol: { As, a: h - d.d }, strzemiona: { Asw: 100.5, s: 150 },
    beton, stal, sily: [{ x: L / 2, P: zaokraglij((4 * MEd) / L, 6) }], parametry,
  };
  const projekt = projektBelki(belka, 'próba');
  const wynik = projekt && analizuj(projekt);
  if (!wynik?.ok) return null;
  const srodek = wynik.analiza.x.indexOf(L / 2);
  return Math.abs(wynik.analiza.nosnosci.MRdDol[srodek]! / MRd - 1) <= 0.005 ? belka : null;
}

// ---------------------------------------------------------------- zebranie

export async function zbierzKsiazki(): Promise<Zrodlo> {
  const zrodla: Zrodlo['zrodla'] = [];
  const pominiete: string[] = [];
  const tematy = new Map<string, Pomiar[]>();
  const przyklady = new Set<string>();

  const skad = ({ zrodlo: { tytul, url, strona, miejsce } }: Zapis) => {
    // Ta sama książka bywa opisana w dwóch plikach różnymi słowami, więc poznajemy ją po adresie.
    let nr = zrodla.findIndex((z) => z.url === url);
    if (nr < 0) nr = zrodla.push({ tytul, url }) - 1;
    return { nr, strona: czysto(strona ?? miejsce ?? '', ZNAKI) };
  };
  const dodaj = (nazwaTematu: string, p: Zapis, [wielkosc, jednostka, mnoznik = 1]: Opis, zrodlo: number, program: number, tolerancja: number, reszta: Pick<Porownanie, 'poprawka' | 'belka'> = {}) => {
    przyklady.add(p.id);
    const lista = tematy.get(nazwaTematu) ?? [];
    tematy.set(nazwaTematu, lista);
    lista.push({ tolerancja, porownanie: { opis: czysto(p.opis ?? p.tytul!), wielkosc, jednostka, zrodlo: zrodlo * mnoznik, program: program * mnoznik, roznica: program / zrodlo - 1, skad: skad(p), ...reszta, ...(reszta.poprawka ? { poprawka: czysto(reszta.poprawka) } : {}) } });
  };

  const nosnosc = await zTestu<{
    ZADANIA: Record<string, (p: Zadanie) => [string, number, number][]>; PRZYKLADY: Zadanie[]; POMINIETE: Record<string, string>; POMINIETE_WIELKOSCI: Record<string, string>;
  }>('sgn-przyklady.test.ts', ['ZADANIA', 'PRZYKLADY', 'POMINIETE', 'POMINIETE_WIELKOSCI']);
  const TEMAT_ZADANIA: Record<string, string> = {
    zginanie_nosnosc: 'Zginanie', zginanie_wymiarowanie: 'Zginanie', v_rdc: 'Ścinanie', scinanie_nosnosc: 'Ścinanie', scinanie_wymiarowanie: 'Ścinanie', polka_srodnik: 'Ścinanie',
    skrecanie: 'Skręcanie', zakotwienie: 'Zakotwienie i zakłady',
  };
  // Przykład, który sprawdza inny plik testów, nie jest pominięty.
  pominiete.push(...[...Object.values(nosnosc.POMINIETE), ...Object.values(nosnosc.POMINIETE_WIELKOSCI)].filter((powod) => !powod.includes('.test.ts')));
  for (const p of nosnosc.PRZYKLADY) {
    if (p.id in nosnosc.POMINIETE) continue;
    const policzone = nosnosc.ZADANIA[p.zadanie]!(p);
    policzone.forEach(([klucz, program, oczekiwane], i) => {
      // Pręty dolne i górne dobrane razem dają jedną nośność, więc i jedno porównanie.
      if (policzone.slice(0, i).some(([, a, b]) => a === program && b === oczekiwane)) return;
      const zginanie = p.zadanie.startsWith('zginanie') && !('A_s2' in p.wynik_zrodla) && !(klucz in p.bledy_zrodla);
      const belka = zginanie ? jakoBelka(p, p.dane.prety?.[0]!.A_s ?? p.wynik_zrodla.A_s1!, oczekiwane, program) : null;
      dodaj(TEMAT_ZADANIA[p.zadanie]!, p, opisz(NOSNOSC, klucz), oczekiwane, program, p.tolerancja_proc / 100, {
        ...(p.bledy_zrodla[klucz] ? { poprawka: `Źródło podaje ${String(p.wynik_zrodla[klucz]).replace('.', ',')}. ${p.bledy_zrodla[klucz]}` } : {}), ...(belka ? { belka } : {}),
      });
    });
  }

  const uzytkowanie = await zTestu<{
    PRZELICZ: Record<string, (dane: object) => Liczby>; przyklady: (Zapis & { dane: object; kategoria: string; wynik_wlasny: Liczby; status: string })[]; TOLERANCJA_ZRODLA: number;
  }>('sgu-przyklady.test.ts', ['PRZELICZ', 'przyklady', 'TOLERANCJA_ZRODLA']);
  const TEMAT_KATEGORII: Record<string, string> = {
    naprezenia: 'Naprężenia i sztywność', charakterystyki: 'Naprężenia i sztywność', moment_krzywizna: 'Naprężenia i sztywność', rysy: 'Rysy', zbrojenie_minimalne: 'Rysy',
    ugiecie: 'Ugięcie', l_d: 'Ugięcie', pelzanie: 'Pełzanie i skurcz', skurcz: 'Pełzanie i skurcz',
  };
  for (const p of uzytkowanie.przyklady) {
    const wynik = uzytkowanie.PRZELICZ[p.id]!(p.dane);
    // Przy błędzie źródła albo innej normie punktem odniesienia jest niezależny skrypt w Pythonie, tak jak w teście.
    const zgodny = p.status === 'zgodny';
    for (const [klucz, wartosc] of Object.entries(zgodny ? p.wynik_zrodla : p.wynik_wlasny)) {
      dodaj(TEMAT_KATEGORII[p.kategoria]!, p, opisz(UZYTKOWANIE, klucz), wartosc, wynik[klucz]!, uzytkowanie.TOLERANCJA_ZRODLA, zgodny ? {} : { poprawka: p.uwagi });
    }
  }

  const pozar = await zTestu<{ LICZ: Record<string, () => Record<string, number | boolean>>; przyklady: (Zapis & { tolerancja_proc: number; status: string })[] }>('pozar-przyklady.test.ts', ['LICZ', 'przyklady']);
  for (const p of pozar.przyklady.filter((q) => q.status === 'zgodny')) {
    const wynik = pozar.LICZ[p.id]!();
    for (const [klucz, wartosc] of Object.entries(p.wynik_zrodla)) {
      if (typeof wartosc === 'number') dodaj('Pożar', p, opisz(POZAR, klucz), wartosc, Number(wynik[klucz]), p.tolerancja_proc / 100);
      else pominiete.push('odpowiedź tak albo nie zamiast liczby, zgodna');
    }
  }

  const przekroje = await zTestu<{
    PRZYKLADY: (Zapis & { obliczenie_wlasne: Liczby; wynik_wg_normy?: Liczby; bledy_zrodla: Record<string, string>; tolerancja_proc: number })[];
    policz: (p: Zapis, zrodlo: Liczby) => Liczby; powod: (id: string, klucz: string) => string | undefined;
  }>('przekroje-przyklady.test.ts', ['PRZYKLADY', 'policz', 'powod']);
  for (const p of przekroje.PRZYKLADY) {
    const klucze = Object.keys(p.wynik_zrodla).filter((k) => {
      const powod = przekroje.powod(p.id, k);
      // „Jak wyżej” znaczy coś tylko w pliku testu, na ekranie powtarzamy poprzedni powód.
      if (powod) pominiete.push(powod.startsWith('jak wyżej') ? pominiete.at(-1)! : powod);
      return !powod;
    });
    if (klucze.length === 0) continue;
    const wynik = przekroje.policz(p, p.wynik_zrodla);
    for (const k of klucze) {
      const wgNormy = p.id === 'SOF-25-skrzynka' ? p.wynik_wg_normy?.[k] : undefined;
      const blad = p.bledy_zrodla[k];
      dodaj('Przekroje złożone', p, opisz(PRZEKROJE, k), wgNormy ?? (blad ? p.obliczenie_wlasne[k]! : p.wynik_zrodla[k]!), wynik[k]!, p.tolerancja_proc / 100, blad ? { poprawka: blad } : {});
    }
  }

  return { liczba: przyklady.size, tematy: [...tematy].map(([nazwa, pomiary]) => temat(nazwa, pomiary)), zrodla, pominiete: policzPowody(pominiete) };
}

/** Dwie próby w prawdziwym piecu. Nie są przykładami, tylko miarą tego, jak daleko obliczenie jest od pomiaru. */
export async function probyWPiecu(): Promise<{ zmierzone: number; program: number }[]> {
  const { LICZ, przyklady } = await zTestu<{ LICZ: Record<string, () => Liczby>; przyklady: { id: string; status: string; wynik_zrodla: Liczby }[] }>('pozar-przyklady.test.ts', ['LICZ', 'przyklady']);
  return przyklady.filter((p) => p.status === 'porownanie').map((p) => {
    const klucz = Object.keys(p.wynik_zrodla).find((k) => k.startsWith('czas_'))!;
    return { zmierzone: p.wynik_zrodla[klucz]!, program: LICZ[p.id]!()[klucz]! };
  });
}
