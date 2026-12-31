import { cechyMaterialu, type Material } from '@strzemie/uklady';
import { jestWlasny, materialPreta } from '@strzemie/edycja/material';
import { klockiPreta, naprezeniePreta, type NaprezeniePreta, type Ogladane } from '@strzemie/edycja/naprezenia-preta';
import { dlugosc, nazwaPreta, pret } from '@strzemie/edycja/uklad';
import { MATERIALY, pokazPret, przestawPret, schowajPret, type Material as MaterialKlockow, type PretWPrzekroju } from '../klocki/stan.ts';
import { useWidok } from '../stan/widok.ts';

const GPA = 1000;

function materialKlockow(m: Material): MaterialKlockow {
  if (!jestWlasny(m)) return MATERIALY.stal;
  const { eMPa, gMPa } = cechyMaterialu(m);

  return { rodzaj: 'wlasny', E: eMPa / GPA, nu: Math.min(Math.max(eMPa / (2 * gMPa) - 1, 0), 0.5), f: MATERIALY.stal.f };
}

export function otworzNaprezenia(o: Ogladane, id: string): void {
  const p = pret(o.u, id);
  const material = materialPreta(o.u, p)!;
  const klocki = klockiPreta(o.u, p);
  const najgorsze = naprezeniePreta(o, id, null);

  if (!klocki || !najgorsze) return;

  const opis = ({ x, sily, skad }: NaprezeniePreta, jestNajgorsze: boolean): PretWPrzekroju => ({
    nazwa: nazwaPreta(o.u, p), od: p.od, dlugoscM: dlugosc(o.u, p), xM: x, sily, skad, jestNajgorsze, nieznanaWytrzymalosc: jestWlasny(material),
    wMiejscu: (nowe) => {
      const tu = nowe === null ? najgorsze : naprezeniePreta(o, id, nowe);

      if (tu) przestawPret(opis(tu, nowe === null));
    },
  });

  pokazPret(opis(najgorsze, true), { klocki, sily: najgorsze.sily, material: materialKlockow(material), punkty: null, proba: null });
  useWidok.setState({ strona: 'klocki' });

  const koniec = useWidok.subscribe(({ strona }) => {
    if (strona === 'klocki') return;
    koniec();
    schowajPret();
  });
}
