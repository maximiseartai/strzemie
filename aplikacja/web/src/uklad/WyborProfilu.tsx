import { profileSerii, SERIE } from '@strzemie/silnik';
import { nazwaProfilu } from '../klocki/uklad.ts';
import { Segmenty } from '../ui/index.tsx';
import { PoleWyboruUkladu } from './Pola.tsx';
import { najblizszyWSerii, PROFIL_NA_START, SERIE_PRETOW, seriaProfilu } from './profil.ts';

const Z_CZEGO = [{ wartosc: 'beton', etykieta: 'Żelbet' }, { wartosc: 'stal', etykieta: 'Stal' }] as const;

const OPCJE_SERII = SERIE_PRETOW.map((id) => {
  const { przedrostek, nazwa } = SERIE[id];

  return { wartosc: id as string, etykieta: przedrostek, opis: nazwa.startsWith('Rura') ? nazwa : nazwa.split(' ')[0]! };
});

export function WyborProfilu({ profil, zBetonem, onZmiana }: { profil: string | null; zBetonem: boolean; onZmiana: (profil: string | null) => void }) {
  return (
    <>
      {zBetonem ? <Segmenty nazwa="Z czego jest pręt" wartosc={profil === null ? 'beton' : 'stal'} opcje={Z_CZEGO} onZmiana={(z) => onZmiana(z === 'stal' ? PROFIL_NA_START : null)} /> : null}
      {profil === null ? null : (
        <>
          <PoleWyboruUkladu nazwa="Rodzaj" wartosc={seriaProfilu(profil) as string} opcje={OPCJE_SERII} onZmiana={(seria) => onZmiana(najblizszyWSerii(profil, SERIE_PRETOW.find((id) => id === seria)!))} />
          <PoleWyboruUkladu nazwa="Profil" wartosc={profil} opcje={profileSerii(seriaProfilu(profil)).map(({ nazwa }) => ({ wartosc: nazwa, etykieta: nazwaProfilu(nazwa) }))} onZmiana={onZmiana} />
        </>
      )}
    </>
  );
}
