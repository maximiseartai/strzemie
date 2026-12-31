import { taSama } from '../co-zmienia.ts';
import { Liczba, nieDecyduje, podstaw, takze, wpisz, zrodlaKroku, type Czlon } from '../liczba.ts';
import type { Model } from '../model.ts';
import type { OpisStanuGranicznego, PunktGraniczny } from '../przekroj/ukosnie.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { momentW } from '../statyka/moment-podporowy.ts';
import { opisUkladu } from '../statyka/opis-ukladu.ts';
import type { Projekt } from '../schemat.ts';
import type { Krok, Tablica } from '../wyniki.ts';
import { krokRamienia, krokSilyWPretach } from './kroki-ramienia.ts';
import { jestZPrawej, kotwica } from './miejsce.ts';
import { MOMENT, MOMENT_W_BOK, najgorszyUklad, rozloz, rozpisz, SILA_PODLUZNA, tyleSamo, type ObciazonaBelka, type Skutek } from './skutek-obciazen.ts';
import { LiczbyStanu, przekrojWStacji } from './stan-ukosny-liczby.ts';
import { opiszMimosrody } from './sciskanie-kroki.ts';
import { materialyGraniczne, wypadkowy, type Miarodajny, type ZginanieUkosne } from './ukosnie.ts';
import { fcd, fyd, tex } from './wspolne.ts';
import { zeSladu } from './zrodla.ts';

export interface OpisywaneZginanie {
  readonly model: Model;
  readonly przypadki: readonly Przypadek[];
  readonly zginanie: ZginanieUkosne;
  readonly i: number;
  readonly miarodajny: Miarodajny;
  readonly wytezenie: number;
  readonly al: number;
  readonly policzNosnosc: (projekt: Projekt) => number;
}

function miejsceWModelu({ x }: Pick<Model, 'x'>, stacja: number): number {
  const miejsce = x[stacja];

  if (miejsce === undefined) throw new Error(`Belka nie ma stacji ${stacja}.`);

  return miejsce;
}

function wartoscW(x: Tablica, wartosci: Tablica, v: number, zPrawej: boolean): number | undefined {
  const stacja = zPrawej ? x.lastIndexOf(v) : x.indexOf(v);

  return stacja < 0 ? undefined : wartosci[stacja];
}

type Pole = 'M' | 'Mbok' | 'N';

const WIELKOSCI = { M: MOMENT, Mbok: MOMENT_W_BOK, N: SILA_PODLUZNA } as const;

const jednakowaWszedzie = (przypadki: readonly Przypadek[]): boolean => przypadki.every(({ sily: { N } }) => !N || N.every((v) => tyleSamo(v, N[0] ?? 0)));

function wPrzekroju({ model, przypadki }: ObciazonaBelka, stacja: number, pole: Pole): Skutek {
  const x = miejsceWModelu(model, stacja);
  const zPrawej = jestZPrawej(model, stacja);
  const gdzie = kotwica(model, x);

  return {
    wielkosc: WIELKOSCI[pole], przekroj: pole === 'N' && jednakowaWszedzie(przypadki) ? null : { gdzie, x }, udzial: null,
    wModelu: (m) => {
      const v = gdzie.wModelu(m);

      return ({ sily }) => {
        const [wartosci, nachylenie] = pole === 'M' ? [sily.M, sily.V] : pole === 'Mbok' ? [sily.bok?.M, sily.bok?.V] : [sily.N, null];

        if (!wartosci) return 0;

        return wartoscW(m.x, wartosci, v, zPrawej) ?? (nachylenie ? momentW(m.x, wartosci, nachylenie, v) : Number.NaN);
      };
    },
  };
}

const odwrotnie = (skutek: Skutek): Skutek => ({ ...skutek, wModelu: (m) => (p) => -skutek.wModelu(m)(p) });

function suma({ model, przypadki, miarodajny }: OpisywaneZginanie, stacja: number, pole: Pole, wynik: number): Czlon {
  const belka = { model, przypadki };
  const skutek = wPrzekroju(belka, stacja, pole);
  const uklady = pole === 'N' ? [odwrotnie(skutek), skutek].map((q) => najgorszyUklad(belka, q)) : [miarodajny.mnozniki];
  const rozlozony = uklady.map((mnozniki) => rozloz(belka, skutek, mnozniki)).find(({ razem }) => tyleSamo(razem, wynik));
  const rozpisany = rozlozony && rozpisz(belka, rozlozony);

  if (rozpisany) return rozpisany;

  return wpisz(tyleSamo(wynik, 0) ? Liczba.przyjeta('W tym układzie obciążenia nic tu nie dają', 0, skutek.wielkosc.jednostka) : Liczba.zRachunku(`${skutek.wielkosc.nazwa} od wszystkich obciążeń`, wynik, skutek.wielkosc.jednostka, () => []), 2);
}

interface KrokiObciazen {
  readonly M: Liczba;
  readonly Mbok: Liczba | null;
  readonly N: Liczba | null;
}

function opiszObciazenia(r: OpisywaneZginanie, slad: Krok[]): KrokiObciazen {
  const { model, przypadki, i, al, miarodajny: { skutek: { N, Mbok }, odObciazen, mnozniki, stacja } } = r;
  const zBoku = model.przestrzen?.bok === true;

  const M: Krok = {
    symbol: `M_{Ed${zBoku || Mbok !== 0 ? ',y' : ''}}`, punkt: '9.2.1.3(2)', jednostka: 'kNm', wynik: odObciazen.M,
    opis: `Moment w pionie w układzie, który decyduje, z odcinka ${tex(al, 0)} mm w obie strony od przekroju, bo ukośna rysa przenosi rozciąganie o a_l. ${opisUkladu(model, przypadki, mnozniki)}`,
    wzor: String.raw`M_{Ed${zBoku || Mbok !== 0 ? ',y' : ''}} = \sum \gamma \cdot M_k`, ...podstaw`${suma(r, stacja, 'M', odObciazen.M)}`,
  };

  const wBok: Krok | null = zBoku ? {
    symbol: 'M_{Ed,z}', punkt: '9.2.1.3(2)', jednostka: 'kNm', wynik: odObciazen.Mbok,
    opis: 'Moment w bok w tym samym układzie i miejscu. Dodatni rozciąga przednią stronę belki.',
    wzor: String.raw`M_{Ed,z} = \sum \gamma \cdot M_{k,z}`, ...podstaw`${suma(r, stacja, 'Mbok', odObciazen.Mbok)}`,
  } : null;

  const podluzna: Krok | null = N === 0 ? null : {
    symbol: 'N_{Ed}', punkt: '6.1(1)', jednostka: 'kN', wynik: N,
    opis: `Siła podłużna. ${N > 0 ? 'Dodatnia rozciąga belkę, więc zabiera część nośności prętów.' : 'Ujemna ściska belkę. Do pewnej wielkości to pomaga, bo odciąża pręty.'}`,
    wzor: String.raw`N_{Ed} = \sum \gamma \cdot N_k`, ...podstaw`${suma(r, i, 'N', N)}`,
  };

  slad.push(M, ...(wBok ? [wBok] : []), ...(podluzna ? [podluzna] : []));

  return { M: Liczba.zKroku(M), Mbok: wBok && Liczba.zKroku(wBok), N: podluzna && Liczba.zKroku(podluzna) };
}

function zDrugimRzedem(r: OpisywaneZginanie, kroki: KrokiObciazen, granica: Liczba, slad: Krok[]): KrokiObciazen {
  const { model, przypadki, zginanie: { sciskanie }, i, miarodajny: { skutek } } = r;
  const { M, Mbok, N } = kroki;

  if (!sciskanie || !N || N.wartosc >= 0) return kroki;
  const wspolne = { belka: { model, przypadki }, i, N, najwiekszeSciskanie: najwiekszeSciskanie(r) ?? N };

  return {
    N, M: opiszMimosrody({ ...wspolne, mimosrody: sciskanie.pion, plaszczyzna: 'pion' }, { odObciazen: M, calkowity_kNm: skutek.M }, slad, granica),
    Mbok: sciskanie.bok ? opiszMimosrody({ ...wspolne, mimosrody: sciskanie.bok, plaszczyzna: 'bok' }, { odObciazen: Mbok ?? Liczba.przyjeta('Obciążenia nie zginają belki w bok', 0, 'kNm'), calkowity_kNm: skutek.Mbok }, slad, granica) : Mbok,
  };
}

function opiszStan(r: OpisywaneZginanie, { stan, opis, stal }: { stan: PunktGraniczny; opis: OpisStanuGranicznego; stal: Liczba }, liczby: LiczbyStanu, kroki: KrokiObciazen, slad: Krok[]): void {
  const { model } = r;
  const zBoku = model.przestrzen?.bok === true;
  const wBok = r.miarodajny.skutek.Mbok !== 0;
  const [y, z] = zBoku || wBok ? [',y', ',z'] : ['', ''];
  const stopnie = (stan.kat * 180) / Math.PI;
  const zSila = kroki.N !== null;

  if (zBoku && kroki.Mbok) {
    slad.push({
      symbol: String.raw`\alpha`, punkt: '6.1(2)', jednostka: '°', wynik: ((((stopnie + 90) % 180) + 180) % 180) - 90,
      opis: 'Pochylenie osi obojętnej do poziomu. Tak ustawia się ona wtedy, gdy przekrój wyczerpuje się pod momentem o tym kierunku. Zwykle pochyla się dużo mocniej niż sam moment.',
      wzor: String.raw`\frac{M_{Rd,z}(\alpha)}{M_{Rd,y}(\alpha)} = \frac{M_{Ed,z}}{M_{Ed,y}}`,
      ...(wBok ? podstaw`\frac{${wpisz(liczby.liczba('Mbok'), 2)}}{${wpisz(liczby.liczba('M'), 2)}} = \frac{${wpisz(kroki.Mbok, 2)}}{${wpisz(kroki.M, 2)}}`
        : podstaw`\frac{${nieDecyduje(liczby.liczba('Mbok'), 2)}}{${nieDecyduje(liczby.liczba('M'), 2)}} = \frac{${wpisz(kroki.Mbok, 2)}}{${nieDecyduje(kroki.M, 2)}}`),
    });
  }

  const zasieg = Number.isFinite(opis.x) ? opis.x : null;

  if (zasieg !== null) {
    const polozenie = takze([liczby.liczba('x')]);

    slad.push({
      symbol: 'x', punkt: '6.1(2), 3.1.7(1)', jednostka: 'mm', wynik: zasieg,
      opis: `Wysokość strefy ściskanej, mierzona prostopadle do osi obojętnej. Siła ściskająca równoważy ${zSila ? 'pręty i siłę podłużną' : 'rozciągane pręty'}, kN.`,
      wzor: `F_c(x) = F_s(x)${zSila ? ' - N' : ''}`, ...(zSila ? podstaw`${liczby.liczba('Fc')} = ${liczby.liczba('Fs')} - (${liczby.liczba('N')})${polozenie}` : podstaw`${liczby.liczba('Fc')} = ${liczby.liczba('Fs')}${polozenie}`),
    });
  }

  const x = zasieg === null ? null : zeSladu(slad, 'x');

  slad.push({
    symbol: String.raw`\varepsilon_{s1}`, punkt: '6.1(3)', jednostka: '‰', wynik: opis.epsStali * 1e3,
    opis: opis.epsStali >= fyd(model) / model.stal.Es ? 'Odkształcenie najbardziej rozciąganego pręta. Stal płynie, zanim beton się zmiażdży.' : 'Odkształcenie najdalszego pręta. Stal nie osiąga granicy plastyczności, więc beton miażdży się pierwszy, bez ostrzeżenia.',
    wzor: String.raw`\varepsilon_{s1} = \varepsilon_c \cdot \frac{d_1 - x}{x}`,
    ...(x ? podstaw`${wpisz(liczby.liczba('epsBetonu'), 2)} \cdot \frac{${liczby.liczba('d1')} - ${x}}{${x}}` : podstaw`${wpisz(liczby.liczba('epsStali'), 2)}`),
  });

  if (opis.Fs > 0) {
    const naprezenie = liczby.liczba('sigma');

    slad.push(
      krokSilyWPretach(opis.Fs / 1e3, liczby.liczba('As'), taSama(naprezenie.wartosc, stal.wartosc) ? stal : naprezenie),
      krokRamienia({ y: liczby.liczba('rozciaganieY'), z: liczby.liczba('rozciaganieZ') }, { y: liczby.liczba('sciskanieY'), z: liczby.liczba('sciskanieZ') }),
    );
  }

  const [Fs, Fc] = [opis.Fs > 0 ? zeSladu(slad, 'F_{s1}') : liczby.liczba('Fs'), liczby.liczba('Fc')];

  slad.push({
    symbol: `M_{Rd${y}}`, punkt: '6.1', jednostka: 'kNm', wynik: stan.M / 1e6,
    opis: 'Moment w pionie, przy którym przekrój się wyczerpuje: siły w betonie i prętach razy ich odległości od środka ciężkości.',
    wzor: String.raw`M_{Rd${y}} = F_c \cdot y_c - F_s \cdot y_s`,
    ...podstaw`(${Fc} \cdot (${liczby.liczba('sciskanieY')}) - ${Fs} \cdot (${liczby.liczba('rozciaganieY')})) \cdot 10^{-3}`,
  });

  if (zBoku) {
    slad.push({
      symbol: `M_{Rd${z}}`, punkt: '6.1', jednostka: 'kNm', wynik: wBok ? stan.Mbok / 1e6 : 0, opis: 'Moment w bok w tym samym stanie granicznym.',
      wzor: String.raw`M_{Rd,z} = F_s \cdot z_s - F_c \cdot z_c`,
      ...(wBok ? podstaw`(${Fs} \cdot (${liczby.liczba('rozciaganieZ')}) - ${Fc} \cdot (${liczby.liczba('sciskanieZ')})) \cdot 10^{-3}`
        : podstaw`(${nieDecyduje(Fs)} \cdot (${liczby.liczba('rozciaganieZ')}) - ${nieDecyduje(Fc)} \cdot (${liczby.liczba('sciskanieZ')})) \cdot 10^{-3}`),
    });
  }
}

function najwiekszeSciskanie(r: OpisywaneZginanie): Liczba | null {
  const { model, zginanie, miarodajny: { skutek: { N } } } = r;
  const min = zginanie.zakresSily?.min ?? 0;

  if (min === 0 || tyleSamo(min, N)) return null;
  const zrodla = zrodlaKroku(podstaw`${suma(r, model.x.findIndex((_, i) => zginanie.sila(i).min === min), 'N', min)}`);

  return zrodla && Liczba.zRachunku('Największe ściskanie na całej belce', min, 'kN', zrodla);
}

export function opiszZginanie(r: OpisywaneZginanie, slad: Krok[]): void {
  const { model, zginanie, i, miarodajny: { skutek, stan, opis }, wytezenie } = r;
  const zBoku = model.przestrzen?.bok === true;
  const odObciazen = opiszObciazenia(r, slad);
  const materialowe: Krok[] = [];
  fcd(model, materialowe);
  fyd(model, materialowe);
  const stal = zeSladu(materialowe, 'f_{yd}');
  const kroki = zDrugimRzedem(r, odObciazen, stal, slad);
  slad.push(...materialowe);
  const liczby = new LiczbyStanu({ model, miejsce: przekrojWStacji(model, i), skutek, materialy: materialyGraniczne(model), zakresSily: zginanie.zakresSily }, { fcd: zeSladu(slad, 'f_{cd}'), fyd: stal, ...kroki, najwiekszeSciskanie: najwiekszeSciskanie(r) });

  if (stan && opis) opiszStan(r, { stan, opis, stal }, liczby, kroki, slad);
  const razem = wypadkowy(skutek);
  const nosnosc_kNm = Number.isFinite(wytezenie) && wytezenie > 0 ? razem / wytezenie : 0;

  const nosnosc: Krok = {
    symbol: 'M_{Rd}', punkt: '6.1', jednostka: 'kNm', wynik: nosnosc_kNm,
    opis: `Nośność w kierunku działającego momentu${skutek.N === 0 ? '' : ', gdy siła podłużna rośnie razem z nim'}. ${liczby.jestZObwiedni(nosnosc_kNm) ? 'Moment w każdym kierunku jest wzięty z najgorszego miejsca w zasięgu a_l, więc bywa o kilka procent mniejsza niż w pojedynczym stanie powyżej.' : 'Odczytana z krzywej, w której policzone punkty łączą odcinki, więc bywa o ułamek procenta mniejsza niż w pojedynczym stanie powyżej.'}`,
    wzor: String.raw`M_{Rd} = \min_i \frac{d_i}{\vec{n}_i \cdot \vec{m}}`, ...podstaw`${wpisz(liczby.nosnosc(nosnosc_kNm, r.policzNosnosc), 2)}`,
  };

  const wypadkowyMoment = skutek.Mbok === 0 || !kroki.Mbok ? kroki.M : Liczba.zRachunku('Moment wypadkowy', razem, 'kNm', [kroki.M, kroki.Mbok]);

  slad.push(nosnosc, {
    symbol: String.raw`\frac{M_{Ed}}{M_{Rd}}`, punkt: '6.1', jednostka: '', wynik: wytezenie,
    opis: zBoku ? 'Wykorzystanie nośności: wypadkowy moment względem nośności w tym samym kierunku. Wartość 1 oznacza wyczerpanie.' : 'Wykorzystanie nośności na zginanie. Wartość 1 oznacza wyczerpanie.',
    wzor: zBoku ? String.raw`\frac{\sqrt{M_{Ed,y}^2 + M_{Ed,z}^2}}{M_{Rd}} \le 1` : String.raw`\frac{M_{Ed}}{M_{Rd}} \le 1`,
    ...podstaw`\frac{${wpisz(wypadkowyMoment, 2, wypadkowyMoment.wartosc < 0 ? -1 : 1)}}{${wpisz(Liczba.zKroku(nosnosc), 2)}}`,
  });
}
