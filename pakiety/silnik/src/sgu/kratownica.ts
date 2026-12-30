/**
 * Ścinanie i skręcanie w jednym układzie sił: gdzie powstaje rysa ukośna, ile pracują strzemiona i kiedy kratownica się wyczerpuje.
 * Nośności liczy `sgn`. Ten moduł tylko podaje mu wytrzymałości i składa skutki siły poprzecznej z momentem skręcającym.
 */
import type { Model, Sekcja } from '../model.ts';
import { nosnoscScinania, type NosnoscScinania } from '../sgn/scinanie.ts';
import { krzyzulceUkosnie, nosnoscWBok, pasBoczny, regulaNaroza, type PasBoczny, type StronaBoczna } from '../sgn/scinanie-bok.ts';
import { nosnoscSkrecania, polePasa } from '../sgn/skrecanie.ts';
import { silaPrzyPodporach } from '../sgn/przypodporze.ts';
import { fyd, fywd, przeciwna, stosunek, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import type { SilyWewnetrzne, Tablica } from '../wyniki.ts';

/** Model, w którym wzory nośności liczą na średnich wytrzymałościach i bez współczynników bezpieczeństwa. */
export function modelSredni(model: Model): Model {
  const { beton, projekt } = model;
  return {
    ...model,
    beton: { ...beton, fck: beton.fcm, fctk005: beton.fctm },
    projekt: { ...projekt, parametry: { ...projekt.parametry, gammaC: 1, gammaS: 1, alfaCC: 1, alfaCT: 1 } },
  };
}

export interface StanScinania {
  /** Lewa strona (6.31). Powyżej 1 beton jest zarysowany ukośnie. */
  zarysowanie: Tablica;
  /** Wykorzystanie samych strzemion. Ma sens dopiero po zarysowaniu ukośnym, a bez strzemion jest nieskończone. */
  strzemiona: Tablica;
  /** Wykorzystanie ukośnych pasm betonu między rysami. */
  pasma: Tablica;
  /** Największe wykorzystanie z trzech: strzemion, krzyżulców i prętów podłużnych. */
  kratownica: Tablica;
  /** Część `zarysowanie`, która pochodzi od skręcania. */
  odSkrecania: Tablica;
  /** Naprężenie w strzemionach, MPa. NaN poza strefami. */
  sigma: Tablica;
  /** Cotangens kąta między rysą ukośną a osią belki. */
  cotTheta: Tablica;
  /** Odkształcenie postaciowe, rad, ze znakiem siły poprzecznej. Podaje je tylko przewidywanie zachowania prawdziwej belki. */
  gamma?: Tablica;
  /** Stacja, w której model ocenił ścinanie tej stacji. Przez nią przechodzi rysa ukośna. */
  krytyczny: Uint16Array;
}

/**
 * @param model z wytrzymałościami, na których mamy liczyć: obliczeniowymi albo z `modelSredni`
 * @param nosnoscM nośność na zginanie w stacji, kNm. Mówi, ile prętów zostaje na skręcanie.
 */
export function stanScinania(model: Model, { M, V, T, bok }: SilyWewnetrzne, nosnoscM: (stacja: number) => number): StanScinania {
  const n = model.x.length;
  const wynik: StanScinania = {
    zarysowanie: new Float64Array(n), strzemiona: new Float64Array(n), kratownica: new Float64Array(n),
    odSkrecania: new Float64Array(n), sigma: new Float64Array(n), pasma: new Float64Array(n),
    cotTheta: new Float64Array(n).fill(1), krytyczny: Uint16Array.from(M, (_, i) => i),
  };
  const sekcje = model.sekcje.map((s) => przygotujSekcje(model, s));
  const przyPodporach = silaPrzyPodporach(model, { Vmin: V, Vmax: V, Mmin: M, Mmax: M, Tmin: T, Tmax: T }, sekcje.map((s) => s.d));
  const fyw = fywd(model);
  const fy = fyd(model);

  for (let i = 0; i < n; i++) {
    const s = sekcje[model.sekcjaStacji[i]!]!;
    const strzemiona = s.sekcja.strzemiona;
    if (!strzemiona) wynik.sigma[i] = NaN;
    const strona = s.zPretami(M[i]! < 0 ? 'gora' : 'dol');
    // Bez prętów podłużnych belkę niszczy zginanie w chwili zarysowania, zanim ścinanie zacznie coś znaczyć.
    if (!strona) continue;
    const Vi = przyPodporach.zBeta[i]!;
    const Vpelna = przyPodporach.pelna[i]!;
    const Ti = Math.abs(T[i]!);
    const Vb = bok ? Math.abs(bok.V[i]!) : 0;
    if (Vi === 0 && Vpelna === 0 && Ti === 0 && Vb === 0) continue;

    const MR = nosnoscM(i);
    const o = s.nosnosc(strona, Ti === 0 ? null : { VEd: Vi, TEd: Ti, MEd: M[i]!, MRd: MR });
    const skrecanie = Ti === 0 ? null : nosnoscSkrecania(model, s.sekcja, o.cotTheta);
    const T_c = skrecanie ? stosunek(Ti, skrecanie.TRdc) : 0;
    // Siła boczna dokłada się tak samo jak w nośności: do rysy z elipsy, a do strzemion i betonu z reguły naroża.
    const zBoku = Vb > 0 ? wBok(model, s, bok!.M[i]! < 0 ? 'tyl' : 'przod', o, Vi, Vpelna, Vb) : null;
    // Siłę zmniejszoną przez β wolno porównać tylko z (6.2.a), 6.2.2(6). Zmniejszać nie trzeba, więc zostaje łagodniejsza z dwóch par, jak w nośności.
    const wPionie = Math.min(stosunek(Vi, o.VRdcA), stosunek(przyPodporach.wOdleglosciD[i]!, o.VRdc));
    const zarysowanie = (zBoku ? Math.hypot(wPionie, zBoku.rysa) : wPionie) + T_c;
    wynik.zarysowanie[i] = zarysowanie;
    wynik.odSkrecania[i] = T_c;
    const wStrzemionach = (zBoku ? zBoku.strzemiona : stosunek(Vi, o.VRds)) + (skrecanie ? stosunek(Ti, skrecanie.TRdsStrzemiona) : 0);
    const wBetonie = (zBoku ? zBoku.pasma : stosunek(Vpelna, o.VRdmax)) + (skrecanie ? stosunek(Ti, skrecanie.TRdmax) : 0);
    let wPretach = 0;
    if (skrecanie && skrecanie.Ak > 0) {
      const naPas = (Ti * 1e6 * skrecanie.uk * o.cotTheta) / (4 * skrecanie.Ak * fy);
      const Mi = Math.abs(M[i]!);
      const docisk = (Mi * 1e6) / (0.9 * o.d * fy);
      wPretach = Math.max(
        Mi / MR + stosunek(naPas, polePasa(model, s.sekcja, strona)),
        stosunek(naPas - docisk, polePasa(model, s.sekcja, przeciwna(strona))),
      );
    }
    wynik.strzemiona[i] = wStrzemionach;
    wynik.pasma[i] = wBetonie;
    wynik.cotTheta[i] = o.cotTheta;
    wynik.kratownica[i] = Math.max(wStrzemionach, wBetonie, wPretach);
    if (strzemiona && zarysowanie > 1) wynik.sigma[i] = fyw * Math.min(1, wStrzemionach);
  }
  return wynik;
}

/** Wykorzystanie betonu na rysę przez samą siłę w bok oraz ramion strzemion i krzyżulców przez siłę ukośną, 1 = wyczerpanie. */
function wBok(
  model: Model, { sekcja, pasy }: ReturnType<typeof przygotujSekcje>, strona: StronaBoczna, o: NosnoscScinania, Vz: number, VzPelna: number, Vy: number,
): { rysa: number; strzemiona: number; pasma: number } {
  const { otwor, bw, h } = model.geometria;
  const pas = (pasy[strona] ??= pasBoczny(model, sekcja, strona));
  const b = nosnoscWBok(model, sekcja, pas, { Asl: pas.As, cotTheta: o.cotTheta });
  const ukosnie = (sila: number) => (otwor ? { r: 0, glowny: 'pion' as const, pion: sila, bok: Vy, krzyzulce: 1 } : regulaNaroza(sila, Vy, bw, h));
  const [q, pelna] = [ukosnie(Vz), ukosnie(VzPelna)];
  return {
    rysa: stosunek(Vy, b.VRdc),
    strzemiona: Math.max(stosunek(q.pion, o.VRds), stosunek(q.bok, b.VRds)),
    pasma: otwor ? Math.max(stosunek(VzPelna, o.VRdmax), stosunek(Vy, b.VRdmax))
      : stosunek(Math.hypot(VzPelna, Vy) * pelna.krzyzulce, krzyzulceUkosnie(pelna, o.VRdmax, b.VRdmax)),
  };
}

/** Bez skręcania nośność na ścinanie zależy tylko od sekcji i strony rozciąganej, więc wystarczy policzyć ją raz. */
function przygotujSekcje(model: Model, sekcja: Sekcja) {
  const wysokosci = { dol: wysokoscUzyteczna(model, sekcja, 'dol'), gora: wysokoscUzyteczna(model, sekcja, 'gora') };
  const niezerowe = Object.values(wysokosci).filter((d) => d > 0);
  const gotowe: Partial<Record<Strona, NosnoscScinania>> = {};
  const znak = { dol: 1, gora: -1 };
  const pasy: Partial<Record<StronaBoczna, PasBoczny>> = {};
  return {
    sekcja, pasy,
    d: niezerowe.length > 0 ? Math.min(...niezerowe) : 0,
    /** Strona rozciągana, a gdy nie ma na niej prętów, przeciwna. null = przekrój bez głównych prętów. */
    zPretami: (strona: Strona): Strona | null =>
      wysokosci[strona] > 0 ? strona : wysokosci[przeciwna(strona)] > 0 ? przeciwna(strona) : null,
    nosnosc: (strona: Strona, zeSkrecaniem: { VEd: number; TEd: number; MEd: number; MRd: number } | null): NosnoscScinania =>
      zeSkrecaniem
        ? nosnoscScinania(model, sekcja, { ...zeSkrecaniem, MEd: znak[strona] * Math.max(Math.abs(zeSkrecaniem.MEd), 1e-9) })
        : (gotowe[strona] ??= nosnoscScinania(model, sekcja, { VEd: 0, MEd: znak[strona], TEd: 0 })),
  };
}
