/** Wiatr na ramę hali wg PN-EN 1991-1-4: ściany, dach płaski i dwuspadowy, z obu stron i wzdłuż, razem z ciśnieniem w środku. */
import { wgNormy, type KrokRachunku } from '@strzemie/silnik';
import { cisnienieSzczytowe } from './cisnienie.ts';
import { bryla, type Bryla, type DaneHali } from './dane.ts';
import { rozpisz, zTablicy, type Wiersze } from './interpolacja.ts';
import {
  DACH_PLASKI, DWUSPADOWY_W_POPRZEK, DWUSPADOWY_WZDLUZ, KORELACJA, odbijX, odbijY, polaBoku, polaDwuspadowego, polaPlaskiego, polaWzdluz, SCIANA, zbierz, type Kawalek, type Pole,
} from './pola.ts';
import type { Czesc, Pasmo, Rozdzial, Schemat } from './wynik.ts';
import { pl, plZnak, tex, texNawias, texZnak } from './zapis.ts';
import { zKropka } from '@strzemie/silnik/zapis';

const NORMA = 'PN-EN 1991-1-4';

/** c_s·c_d = 1 wolno przyjąć dla budynku niższego niż tyle, m, 6.2(1)a. */
const NAJWYZSZA = 15;

/** Od tego spadku dach nie jest już płaski, 7.2.3(1). */
const PLASKI_DO = 5;

type NazwaPola = 'F' | 'G' | 'H' | 'I' | 'J';

/** Jeden możliwy układ ciśnień na zewnątrz przy jednym kierunku wiatru. */
interface Uklad {
  nazwa: string;
  scianaLewa: Kawalek;
  scianaPrawa: Kawalek;
  dach: Kawalek[];
}

/** Dlaczego tej hali nie wolno policzyć tymi wzorami. null = wolno. */
function pozaZakresem({ h, attyka, spadek, rozpietosc }: Bryla, dach: DaneHali['hala']['dach']['rodzaj']): string | null {
  if (h + attyka >= NAJWYZSZA) return `Hala ma ${pl(h + attyka)} m wysokości. Od 15 m norma każe sprawdzić, czy budynek nie zacznie drgać na wietrze (6.2), a tego program nie liczy.`;

  if (h / rozpietosc > 5) return 'Budynek jest ponad pięć razy wyższy niż szeroki. Tablica 7.1 takich nie obejmuje.';

  if (dach === 'jednospadowy' && spadek >= PLASKI_DO) return `Dach jednospadowy o spadku ${pl(spadek, 1)}° ma w normie osobne pola i tablicę (7.2.4). Program liczy na razie wiatr na dach płaski i dwuspadowy.`;

  if (spadek > 75) return 'Tablica 7.4 kończy się na spadku 75°.';

  return null;
}

function wysokoscOdniesienia({ h, attyka, spadek }: Bryla, okap: number): number {
  return spadek < PLASKI_DO ? h + attyka : Math.max(h, okap + attyka);
}

export function cisnienieZNormy(dane: DaneHali): number {
  const { wlasneQp: _, ...wiatr } = dane.wiatr;

  return cisnienieSzczytowe(wiatr, dane.wysokoscNpm, wysokoscOdniesienia(bryla(dane), dane.hala.okap));
}

export function policzWiatr(dane: DaneHali): Czesc {
  const { wiatr, hala, wysokoscNpm: A } = dane;
  const b = bryla(dane);
  const powod = pozaZakresem(b, hala.dach.rodzaj);

  if (powod !== null) return { ok: false, powod };
  const { rozpietosc: d, dlugosc: L, h, attyka, spadek, pasmo, a } = b;
  const plaski = spadek < PLASKI_DO;
  const uwagi: string[] = [];

  const cisnienie: KrokRachunku[] = [];
  const ze = wysokoscOdniesienia(b, hala.okap);
  cisnienie.push({
    symbol: 'z_e', nazwa: 'Wysokość odniesienia', wynik: ze, jednostka: 'm', punkt: `${NORMA}, 7.2.2(1), ${plaski ? '7.2.3(3)' : '7.2.5(2)'}`,
    opis: `Najwyższy punkt hali${attyka > 0 && ze > h ? ' razem z attyką' : ''}. Jedno ciśnienie dla ścian i dachu.`,
    wzor: attyka > 0 && ze > h ? (plaski ? 'z_e = h + h_p' : 'z_e = h_{okapu} + h_p') : 'z_e = h', podstawienie: attyka > 0 && ze > h ? `${tex(ze - attyka)} + ${tex(attyka)}` : tex(h),
  });
  const qp = cisnienieSzczytowe(wiatr, A, ze, cisnienie);
  cisnienie.push({
    symbol: 'c_s c_d', nazwa: 'Współczynnik konstrukcyjny', wynik: 1, jednostka: '', punkt: `${NORMA}, 6.2(1)a`, opis: 'Hala niższa niż 15 m nie drga na wietrze tak, żeby trzeba było to liczyć.',
    wzor: 'c_s c_d = 1', podstawienie: '1',
  }, {
    symbol: 'a', nazwa: 'Szerokość, z której zbiera rama', wynik: a, jednostka: 'm', punkt: '', opis: 'Po pół odległości do sąsiednich ram. Rama skrajna zbiera tylko z jednej strony.',
    wzor: 'a = y_2 - y_1', podstawienie: `${tex(pasmo[1])} - ${tex(pasmo[0])}`,
  });

  const krokE = (szerokosc: number, opis: string): [number, KrokRachunku] => {
    const e = Math.min(szerokosc, 2 * h);

    return [e, { symbol: 'e', nazwa: 'Wymiar, od którego zależą pola', opis, wynik: e, jednostka: 'm', punkt: `${NORMA}, rys. 7.5 do 7.8`, wzor: String.raw`e = \min(b;\ 2 \cdot h)`, podstawienie: String.raw`\min(${tex(szerokosc)};\ 2 \cdot ${tex(h)})` }];
  };

  /** Wartość pola z tablicy z krokiem. Kroki stoją w rozdziale tylko dla pól, które trafiają na tę ramę. */
  const cpe = (kroki: KrokRachunku[], nazwa: string, x: number, wiersze: Wiersze, tablica: string, argument: string, opis: string, uzyte: boolean): number => {
    const c = zTablicy(x, wiersze);
    const symbol = `c_{pe,${nazwa}}`;

    if (uzyte && !kroki.some((q) => q.symbol === symbol && q.opis === opis)) {
      kroki.push({
        symbol, nazwa: `Pole ${nazwa}`, opis, wynik: c, jednostka: '', punkt: `${NORMA}, ${tablica}`,
        wzor: argument ? `${symbol} = f(${argument})` : symbol, podstawienie: rozpisz(x, wiersze, (v) => tex(v, 3)),
      });
    }

    return c;
  };

  // Wiatr w poprzek hali.
  const [eP, krokEP] = krokE(L, 'Wiatr wieje na ścianę podłużną, więc b to długość hali.');

  const poprzek: KrokRachunku[] = [krokEP, {
    symbol: 'h/d', nazwa: 'Wysokość do szerokości', wynik: h / d, jednostka: '', punkt: `${NORMA}, 7.2.2(2)`, opis: 'Im hala wyższa i węższa, tym mocniejsze ssanie za nią.', wzor: String.raw`\frac{h}{d}`, podstawienie: String.raw`\frac{${tex(h)}}{${tex(d)}}`,
  }];

  const k = wiatr.brakKorelacji ? zTablicy(h / d, KORELACJA) : 1;

  const sciana = (nazwa: 'D' | 'E'): Kawalek => {
    const c = cpe(poprzek, nazwa, h / d, SCIANA[nazwa], 'tabl. 7.1', 'h/d', nazwa === 'D' ? 'Ściana, w którą wieje.' : 'Ściana z tyłu, ssana.', true);

    return { od: 0, do: Infinity, c: k * c, skladniki: [{ nazwa, c, b: a }] };
  };

  const [D, E] = [sciana('D'), sciana('E')];

  if (wiatr.brakKorelacji) {
    poprzek.push({
      symbol: 'k', nazwa: 'Brak korelacji', wynik: k, jednostka: '', punkt: `${NORMA}, 7.2.2(3)`,
      opis: 'Największe parcie z przodu i największe ssanie z tyłu nie zdarzają się w tej samej chwili, więc zewnętrzne ciśnienie na obie ściany wolno zmniejszyć. Dachu i ciśnienia w środku to nie dotyczy.',
      wzor: 'k = f(h/d)', podstawienie: rozpisz(h / d, KORELACJA, (v) => tex(v, 3)),
    });
  }

  const wspolczynnikiPlaskiego = (kroki: KrokRachunku[], uzyte: (n: string) => boolean): Record<'F' | 'G' | 'H', number> => {
    const stosunek = attyka / h;
    // Między ostrą krawędzią a najniższą attyką z tablicy zostaje ostra krawędź, po bezpiecznej stronie.
    const zAttyka = stosunek >= DACH_PLASKI.attyka.F[0][0];

    const jeden = (n: 'F' | 'G' | 'H') => (zAttyka ? cpe(kroki, n, stosunek, DACH_PLASKI.attyka[n], 'tabl. 7.2', 'h_p/h', 'Dach płaski z attyką.', uzyte(n))
      : cpe(kroki, n, 0, [[0, DACH_PLASKI.ostre[n]]], 'tabl. 7.2', '', attyka > 0 ? 'Attyka jest niższa niż 2,5% wysokości hali, więc jak przy ostrej krawędzi.' : 'Dach płaski, ostre krawędzie.', uzyte(n)));

    return { F: jeden('F'), G: jeden('G'), H: jeden('H') };
  };

  /** Pole I dachu płaskiego: dalej od krawędzi dach bywa lekko ssany albo lekko dociskany i trzeba sprawdzić oba. */
  const poleI = (kroki: KrokRachunku[], uzyte: boolean): [number, number] => [
    cpe(kroki, 'I', 0, [[0, -0.2]], 'tabl. 7.2, uwaga 3', '', 'Dalej od krawędzi, dach ssany.', uzyte), cpe(kroki, 'I', 0, [[0, 0.2]], 'tabl. 7.2, uwaga 3', '', 'Dalej od krawędzi, dach dociskany.', uzyte),
  ];

  /** Których pól dotyka pasmo ramy. Układ pól nie zależy od współczynników, więc wystarczą zera. */
  const trafione = (pola: readonly Pole[]) => {
    const n = new Set(zbierz(pola, pasmo).flatMap((q) => q.skladniki.map((p) => p.nazwa)));

    return (nazwa: string) => n.has(nazwa);
  };

  const ZERA = { F: 0, G: 0, H: 0, I: 0, J: 0 };

  const uklady: Uklad[] = [];
  const zLewej: { nazwa: string; pola: Pole[] }[] = [];

  if (plaski) {
    const uzyte = trafione(polaPlaskiego(d, L, eP, ZERA));
    const c = wspolczynnikiPlaskiego(poprzek, uzyte);

    for (const I of poleI(poprzek, uzyte('I'))) zLewej.push({ nazwa: uzyte('I') ? `pole I ${I < 0 ? 'ssane' : 'dociskane'}` : 'dach ssany', pola: polaPlaskiego(d, L, eP, { ...c, I }) });
  } else {
    const uzyte = trafione(polaDwuspadowego(d, L, eP, ZERA));
    const { nawietrzna, zawietrzna } = DWUSPADOWY_W_POPRZEK;

    const zPolaci = <N extends NazwaPola>(t: Record<N, Wiersze>, opis: string) =>
      Object.fromEntries((Object.keys(t) as N[]).map((n) => [n, cpe(poprzek, n, spadek, t[n], 'tabl. 7.4a', String.raw`\alpha`, opis, uzyte(n))])) as Record<N, number>;

    const przod = [
      ...(spadek <= 45 ? [{ nazwa: 'nawietrzna ssana', c: zPolaci(nawietrzna.ssanie, 'Połać nawietrzna, ssanie.') }] : []),
      { nazwa: 'nawietrzna dociskana', c: zPolaci(nawietrzna.parcie, 'Połać nawietrzna, parcie.') },
    ];

    const tyl = [
      { nazwa: 'zawietrzna ssana', c: zPolaci(zawietrzna.ssanie, 'Połać zawietrzna, ssanie.') },
      ...(spadek <= 45 ? [{ nazwa: 'zawietrzna bez ssania', c: zPolaci(zawietrzna.parcie, 'Połać zawietrzna, bez ssania.') }] : []),
    ];

    for (const p of przod) for (const t of tyl) zLewej.push({ nazwa: `${p.nazwa}, ${t.nazwa}`, pola: polaDwuspadowego(d, L, eP, { ...p.c, ...t.c }) });
  }

  for (const { nazwa, pola } of zLewej) uklady.push({ nazwa: `Z lewej, ${nazwa}`, scianaLewa: D, scianaPrawa: E, dach: zbierz(pola, pasmo) });

  for (const { nazwa, pola } of zLewej) uklady.push({ nazwa: `Z prawej, ${nazwa}`, scianaLewa: E, scianaPrawa: D, dach: zbierz(odbijX(pola, d), pasmo) });

  // Wiatr wzdłuż hali, od bliższego i od dalszego szczytu.
  const [eW, krokEW] = krokE(d, 'Wiatr wieje na szczyt, więc b to rozpiętość hali.');
  const wzdluz: KrokRachunku[] = [krokEW];
  const boki = polaBoku(L, eW);
  const odSzczytow = [{ nazwa: 'Wzdłuż hali', odbij: (p: readonly Pole[]) => [...p] }, { nazwa: 'Wzdłuż od dalszego szczytu', odbij: (p: readonly Pole[]) => odbijY(p, L) }];

  for (const { odbij } of odSzczytow) for (const { nazwa, c } of zbierz(odbij(boki), pasmo)[0]!.skladniki) cpe(wzdluz, nazwa, 0, [[0, c]], 'tabl. 7.1', '', 'Ściana równoległa do wiatru, ssana.', true);
  const uzyteWzdluz = (n: string) => odSzczytow.some(({ odbij }) => trafione(odbij(polaWzdluz(d, L, eW, ZERA)))(n));
  const dachy: { nazwa: string; pola: Pole[] }[] = [];

  if (plaski) {
    const c = wspolczynnikiPlaskiego(wzdluz, uzyteWzdluz);

    for (const I of poleI(wzdluz, uzyteWzdluz('I'))) dachy.push({ nazwa: `, pole I ${I < 0 ? 'ssane' : 'dociskane'}`, pola: polaWzdluz(d, L, eW, { ...c, I }) });
  } else {
    const c = Object.fromEntries((['F', 'G', 'H', 'I'] as const).map((n) => [n, cpe(wzdluz, n, spadek, DWUSPADOWY_WZDLUZ[n], 'tabl. 7.4b', String.raw`\alpha`, 'Dach przy wietrze wzdłuż kalenicy.', uzyteWzdluz(n))])) as Record<'F' | 'G' | 'H' | 'I', number>;
    dachy.push({ nazwa: '', pola: polaWzdluz(d, L, eW, c) });
  }

  for (const { nazwa, odbij } of odSzczytow) {
    const bok = { ...zbierz(odbij(boki), pasmo)[0]!, od: 0, do: Infinity };

    for (const { nazwa: wariant, pola } of dachy) {
      const naPasmie = odbij(pola);
      uklady.push({ nazwa: `${nazwa}${trafione(naPasmie)('I') ? wariant : ''}`, scianaLewa: bok, scianaPrawa: bok, dach: zbierz(naPasmie, pasmo) });
    }
  }

  const wewnetrzne = wiatr.wewnetrzne ?? [0.2, -0.3];

  const wSrodku: KrokRachunku[] = wewnetrzne.map((c) => ({
    symbol: 'c_{pi}', nazwa: c > 0 ? 'Nadciśnienie w środku' : c < 0 ? 'Podciśnienie w środku' : 'W środku jak na zewnątrz', wynik: c, jednostka: '', punkt: `${NORMA}, 7.2.9(6)${wiatr.wewnetrzne ? '' : ', uwaga 2'}`,
    opis: `${wiatr.wewnetrzne ? 'Wartość podana w danych.' : 'Nie znamy otworów w ścianach, więc trzeba sprawdzić +0,2 i −0,3.'} ${c > 0 ? 'Pcha ściany i dach na zewnątrz.' : c < 0 ? 'Ciągnie ściany i dach do środka.' : ''}`.trim(),
    wzor: 'c_{pi}', podstawienie: texZnak(c),
  }));

  const schematy: Schemat[] = [];
  const widziane = new Set<string>();

  for (const u of uklady) {
    for (const cpi of wewnetrzne) {
      const q = (c: number) => (c - cpi) * qp * a;
      const pasma: Pasmo[] = [];
      const kroki: KrokRachunku[] = [];

      const dodaj = (powierzchnia: Pasmo['powierzchnia'], wysokosc: number | null, w: Kawalek, opis: string) => {
        const pole = w.skladniki.map((s) => s.nazwa).join(' i ');
        const [od, dokad] = [w.od, wysokosc ?? w.do];
        pasma.push({ powierzchnia, pole, od, do: dokad, q1: q(w.c), q2: q(w.c) });
        const indeks = w.skladniki.map((s) => s.nazwa).join('');
        const jeden = w.skladniki.length === 1 ? w.skladniki[0]! : null;
        const zmniejszone = wiatr.brakKorelacji === true && (indeks === 'D' || indeks === 'E');
        const zewnetrzne = jeden ? `${zmniejszone ? String.raw`k \cdot ` : ''}c_{pe,${indeks}}` : String.raw`\frac{${w.skladniki.map((s) => String.raw`c_{pe,${s.nazwa}} \cdot b_{${s.nazwa}}`).join(' + ')}}{a}`;
        const liczby = jeden ? `${zmniejszone ? String.raw`${tex(k, 3)} \cdot ` : ''}${texNawias(jeden.c, 3)}` : String.raw`\frac{${w.skladniki.map((s) => String.raw`${texNawias(s.c, 3)} \cdot ${tex(s.b)}`).join(' + ')}}{${tex(a)}}`;
        kroki.push({
          symbol: `q_{${indeks}}`, wynik: q(w.c), jednostka: 'kN/m', punkt: `${NORMA}, 5.2 (5.1) i (5.2), 5.3(3)`,
          opis: `${opis} ${q(w.c) > 1e-9 ? 'Wiatr pcha do środka hali.' : q(w.c) < -1e-9 ? 'Wiatr odrywa.' : 'Ciśnienie z obu stron się znosi.'}`,
          wzor: String.raw`q = \left(${zewnetrzne} - c_{pi}\right) \cdot q_p \cdot a`, podstawienie: String.raw`\left(${liczby} - ${texNawias(cpi)}\right) \cdot ${tex(qp, 3)} \cdot ${tex(a)}`,
        });
      };

      dodaj('scianaLewa', b.scianaLewa, u.scianaLewa, 'Lewa ściana.');
      dodaj('scianaPrawa', b.scianaPrawa, u.scianaPrawa, 'Prawa ściana.');

      for (const w of u.dach) dodaj('dach', null, w, `Dach od ${pl(w.od)} do ${pl(w.do)} m od lewego okapu.`);
      // Rama w środku hali ma tak samo przy wietrze od obu szczytów, a wąski dach nie ma pola I.
      const klucz = pasma.map((p) => [p.powierzchnia, p.od, p.do, p.q1].map((v) => (typeof v === 'number' ? zKropka(v, 6) : v)).join()).join(';');

      if (widziane.has(klucz)) continue;
      widziane.add(klucz);
      const id = `WIATR${schematy.length + 1}`;
      schematy.push({ id, nazwa: `${u.nazwa}, c_pi = ${plZnak(cpi)}`, grupa: 'wiatr', dzialanie: 'wiatr', pasma, kroki: wgNormy(null, kroki) });
    }
  }

  if (h > L) uwagi.push('Hala jest wyższa niż dłuższa. Norma pozwala dać na dole ściany mniejsze ciśnienie (rys. 7.4), a program bierze wszędzie największe.');

  if (attyka > 0) uwagi.push(`Parcia na samą attykę nie policzono (7.4).${plaski ? '' : ' Tablica dachu dwuspadowego nie zna attyki, więc dach liczy się tak, jakby jej nie było.'}`);
  const [szczyty, dachPola, podluzne] = [d * (hala.okap + h), (L * d) / Math.cos((spadek * Math.PI) / 180), L * (b.scianaLewa + b.scianaPrawa)];

  if (szczyty + dachPola > 4 * podluzne) uwagi.push('Hala jest tak szeroka, że wiatr w poprzek wyraźnie trze o dach i szczyty (5.3(4)). Tej siły program nie dodał.');

  const rozdzialy: Rozdzial[] = [
    { tytul: 'Ciśnienie wiatru', kroki: wgNormy(null, cisnienie) }, { tytul: 'Wiatr w poprzek hali', kroki: wgNormy(null, poprzek) }, { tytul: 'Wiatr wzdłuż hali', kroki: wgNormy(null, wzdluz) }, { tytul: 'Ciśnienie w środku', kroki: wgNormy(null, wSrodku) },
  ];

  return { ok: true, schematy, rozdzialy, uwagi };
}
