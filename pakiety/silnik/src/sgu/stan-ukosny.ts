/** Pełny obraz jednego przekroju przy zginaniu w dwóch płaszczyznach albo z siłą podłużną: pochylona oś obojętna, naroża i każdy pręt osobno. */
import type { Model, Sekcja } from '../model.ts';
import { wysokoscUzyteczna } from '../sgn/wspolne.ts';
import type { StanPreta, StanPrzekroju } from '../wyniki.ts';
import type { PrawoMaterialu } from './odpowiedz.ts';
import { przekrojUzytkowy } from './przekroj-ukosny.ts';

const PODZIAL_WYSOKOSCI = 24;
/** Siatka do wypadkowej ściskania. Służy tylko do rysunku, a przy tej gęstości położenie wypadkowej ma błąd poniżej milimetra. */
const SIATKA = 60;

/**
 * @param sily kN i kNm
 * @param zarysowany rysa z wcześniejszego, większego obciążenia zostaje, więc trzeba ją podać
 */
export function stanPrzekrojuUkosnie(
  model: Model, sekcja: Sekcja, sily: { N: number; M: number; Mbok: number }, prawo: PrawoMaterialu, zarysowany: boolean,
): Omit<StanPrzekroju, 'tau'> {
  const { geometria: g, przestrzen } = model;
  const q = przekrojUzytkowy(model, sekcja, prawo);
  const o = { N: sily.N * 1e3, M: sily.M * 1e6, Mbok: sily.Mbok * 1e6 };
  const s = q.stan(o, 0, null, zarysowany);
  const rysa = s.zarysowany && s.sztywnosc !== null;
  const eps = (y: number, z: number) => s.e0 + s.ky * (y - g.yc) + s.kz * (z - g.zc);
  const punkt = (y: number, z: number) => ({ y, epsilon: eps(y, z) * 1e3, sigma: q.sigmaBetonu(eps(y, z), rysa) });
  const naroza = g.obrys.map(({ y, z }) => ({ z, ...punkt(y, z) }));

  // Oś obojętna to prosta ε = 0. Najbliższy środkowi ciężkości jest jej rzut wzdłuż gradientu odkształceń.
  const k2 = s.ky ** 2 + s.kz ** 2;
  const przecina = naroza.some((n) => n.epsilon > 0) && naroza.some((n) => n.epsilon < 0);
  const os = przecina && k2 > 0 ? {
    kat: katOsi(s.ky, s.kz), punkt: { y: g.yc - (s.e0 * s.ky) / k2, z: g.zc - (s.e0 * s.kz) / k2 },
  } : null;
  const wOsi = s.ky === 0 ? NaN : g.yc - (s.e0 - s.kz * g.zc) / s.ky;
  const yOsi = wOsi > 0 && wOsi < g.h ? wOsi : null;
  const wysokosci = new Set(Array.from({ length: PODZIAL_WYSOKOSCI + 1 }, (_, i) => (g.h * i) / PODZIAL_WYSOKOSCI));
  for (const { y1 } of g.pasma) wysokosci.add(y1);
  if (yOsi !== null) wysokosci.add(yOsi);

  let [F, S] = [0, 0];
  for (const kaw of g.kawalki) {
    const dy = (kaw.y1 - kaw.y0) / SIATKA;
    for (let i = 0; i < SIATKA; i++) {
      const t = (i + 0.5) / SIATKA;
      const y = kaw.y0 + t * (kaw.y1 - kaw.y0);
      const [od, dokad] = [kaw.dol.od + t * (kaw.gora.od - kaw.dol.od), kaw.dol.do + t * (kaw.gora.do - kaw.dol.do)];
      const dz = (dokad - od) / SIATKA;
      for (let j = 0; j < SIATKA; j++) {
        const sigma = -q.sigmaBetonu(Math.min(0, eps(y, od + (j + 0.5) * dz)), rysa);
        F += sigma * dy * dz;
        S += sigma * dy * dz * y;
      }
    }
  }
  let sciskaneF = 0;
  const prety = sekcja.prety.map((p): StanPreta => {
    const e = eps(p.y, p.z);
    const sigma = q.stal.s(e);
    if (e < 0) {
      // Beton nie pracuje tam, gdzie jest pręt.
      const wyparty = -q.sigmaBetonu(e, rysa) * p.As;
      F -= wyparty;
      S -= wyparty * p.y;
      sciskaneF -= sigma * p.As;
    }
    return {
      idGrupy: model.projekt.zbrojenie.prety[p.indeksGrupy]!.id, nr: p.nr, y: p.y, z: p.z, srednica: p.srednica,
      epsilon: e * 1000, sigma, sila: (sigma * p.As) / 1000,
      stan: e > q.stal.epsGr ? 'zerwany' : Math.abs(e) >= Math.min(q.stal.epsY, model.stal.fyk / model.stal.Es) ? 'uplastyczniony' : e < 0 ? 'sciskany' : 'rozciagany',
    };
  });
  const sciskanie = F + sciskaneF;
  return {
    x: (sekcja.odX + sekcja.doX) / 2, M: sily.M, zarysowany: s.zarysowany, yOsi, krzywizna: -s.ky * 1000,
    beton: [...wysokosci].sort((a, b) => a - b).map((y) => punkt(y, 0)),
    prety, silaBetonu: F / 1000, yBetonu: F > 0 ? S / F : 0,
    ramie: sciskanie > 0 ? Math.hypot(o.M, o.Mbok) / sciskanie : 0,
    d: wysokoscUzyteczna(model, sekcja, sily.M < 0 ? 'gora' : 'dol'),
    Mbok: przestrzen!.bok ? sily.Mbok : null, N: przestrzen!.N ? sily.N : null, krzywiznaBok: przestrzen!.bok ? s.kz * 1000 : null,
    os, naroza,
  };
}

/** Kąt osi obojętnej od poziomu, stopnie, od -90 do 90, dodatni, gdy oś wznosi się w stronę dodatniego z. */
export function katOsi(ky: number, kz: number): number {
  const kat = (Math.atan2(-kz, ky) * 180) / Math.PI;
  return ((((kat + 90) % 180) + 180) % 180) - 90;
}
