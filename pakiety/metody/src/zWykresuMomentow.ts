export interface PunktMomentu {
  xM: number;
  MkNm: number;
}

export interface OdcinekMomentu {
  odM: number;
  doM: number;
  wygiecieKNm: number;
  poprzecznaOdKN: number;
  poprzecznaDoKN: number;
  ciagleKNm: number;
}

export interface ObciazenieZMomentow {
  odcinki: OdcinekMomentu[];
  silyKN: { xM: number; P: number }[];
  momentyKNm: { poczatek: number; koniec: number };
}

const TO_SAMO_M = 1e-9;

export function obciazenieZMomentow(punkty: readonly PunktMomentu[], wygieciaKNm: readonly number[]): ObciazenieZMomentow | null {
  if (punkty.length < 2 || punkty.some((p, i) => i > 0 && p.xM - punkty[i - 1]!.xM < TO_SAMO_M)) return null;

  const odcinki = punkty.slice(1).map((b, i): OdcinekMomentu => {
    const a = punkty[i]!;
    const [dlugosc, wygiecieKNm] = [b.xM - a.xM, wygieciaKNm[i] ?? 0];
    const [srednia, zWygiecia] = [(b.MkNm - a.MkNm) / dlugosc, (4 * wygiecieKNm) / dlugosc];

    return { odM: a.xM, doM: b.xM, wygiecieKNm, poprzecznaOdKN: srednia + zWygiecia, poprzecznaDoKN: srednia - zWygiecia, ciagleKNm: (8 * wygiecieKNm) / dlugosc ** 2 };
  });

  const przed = (i: number): number => odcinki[i - 1]?.poprzecznaDoKN ?? 0;
  const za = (i: number): number => odcinki[i]?.poprzecznaOdKN ?? 0;

  return { odcinki, silyKN: punkty.map(({ xM }, i) => ({ xM, P: przed(i) - za(i) })), momentyKNm: { poczatek: punkty[0]!.MkNm, koniec: punkty.at(-1)!.MkNm } };
}

export function momentZWykresu(punkty: readonly PunktMomentu[], { odcinki }: ObciazenieZMomentow, xM: number): number {
  const i = Math.max(0, odcinki.findLastIndex((q) => q.odM <= xM + TO_SAMO_M));
  const { odM, doM, wygiecieKNm } = odcinki[i]!;
  const t = (xM - odM) / (doM - odM);

  return punkty[i]!.MkNm * (1 - t) + punkty[i + 1]!.MkNm * t + 4 * wygiecieKNm * t * (1 - t);
}
