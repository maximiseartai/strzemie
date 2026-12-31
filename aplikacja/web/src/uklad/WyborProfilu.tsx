import { profileSerii, SERIE } from '@strzemie/silnik';
import { nazwaProfilu } from '../klocki/uklad.ts';
import { Segmenty } from '../ui/index.tsx';
import { PoleWyboruUkladu } from './Pola.tsx';
import { najblizszyWSerii, PROFIL_NA_START, SERIE_PRETOW, seriaProfilu } from '@strzemie/edycja/profil-stalowy';

const Z_CZEGO = {
  rama: [{ wartosc: 'bezProfilu', etykieta: 'Żelbet' }, { wartosc: 'profil', etykieta: 'Stal' }],
  kratownica: [{ wartosc: 'bezProfilu', etykieta: 'Rura 80 × 80 × 4' }, { wartosc: 'profil', etykieta: 'Inny profil' }],
} as const;

const OPCJE_SERII = SERIE_PRETOW.map((id) => {
  const { przedrostek, nazwa } = SERIE[id];

  return { wartosc: id, etykieta: przedrostek, opis: nazwa.startsWith('Rura') ? nazwa : nazwa.split(' ')[0]! };
});

const WLASNY = { wartosc: 'wlasny', etykieta: 'Własny' } as const;

interface Props {
  profil: string | null;
  kratownica: boolean;
  wlasnyMaterial: boolean;
  onZwykly: (profil: string | null) => void;
  onProfil: (profil: string) => void;
}

export function PolaProfilu({ profil, onProfil }: { profil: string; onProfil: (profil: string) => void }) {
  const seria = seriaProfilu(profil);

  return (
    <>
      <PoleWyboruUkladu nazwa="Rodzaj" wartosc={seria} opcje={OPCJE_SERII} onZmiana={(nowa) => onProfil(najblizszyWSerii(profil, SERIE_PRETOW.find((id) => id === nowa) ?? seria))} />
      <PoleWyboruUkladu nazwa="Profil" wartosc={profil} opcje={profileSerii(seria).map(({ nazwa }) => ({ wartosc: nazwa, etykieta: nazwaProfilu(nazwa) }))} onZmiana={onProfil} />
    </>
  );
}

export function WyborProfilu({ profil, kratownica, wlasnyMaterial, onZwykly, onProfil }: Props) {
  const wlasny = wlasnyMaterial && !kratownica;
  const opcje: readonly { wartosc: 'bezProfilu' | 'profil' | 'wlasny'; etykieta: string }[] = wlasny ? [...Z_CZEGO.rama, WLASNY] : Z_CZEGO[kratownica ? 'kratownica' : 'rama'];

  const wybierz = (z: 'bezProfilu' | 'profil' | 'wlasny') => {
    if (z !== 'wlasny') onZwykly(z === 'profil' ? (profil ?? PROFIL_NA_START) : null);
  };

  return (
    <>
      <Segmenty nazwa="Z czego jest pręt" wartosc={wlasny ? 'wlasny' : profil === null ? 'bezProfilu' : 'profil'} opcje={opcje} onZmiana={wybierz} />
      {profil === null ? null : (
        <PolaProfilu profil={profil} onProfil={onProfil} />
      )}
    </>
  );
}
