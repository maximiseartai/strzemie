import { najgorszePrzekroje, tex4, WSPOLCZYNNIKI_DRGAN, type Drgania, type PrzekrojDrgan, type ProfilePretow } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { KrokMetody } from './Krok.tsx';
import { wzorNaprezenia } from './KrokiProfili.tsx';
import { W4 } from './liczby.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

function momentTex({ statyczneM, dynamiczneM, M }: PrzekrojDrgan): string {
  const { statyczny, dynamiczny } = WSPOLCZYNNIKI_DRGAN;
  const [st, d] = [Math.abs(statyczneM), Math.abs(dynamiczneM)];
  const dodajaSie = Math.abs(statyczny * st + dynamiczny * d - Math.abs(M)) < 1e-6 * Math.max(Math.abs(M), 1);

  return `M = ${tex4(statyczny)}\\,M_{st} ${dodajaSie ? '+' : '-'} ${tex4(dynamiczny)}\\,M_d = ${tex4(statyczny)}\\cdot ${tex4(st)} ${dodajaSie ? '+' : '-'} ${tex4(dynamiczny)}\\cdot ${tex4(d)} = ${tex4(Math.abs(M))}\\;\\text{kNm}`;
}

const nazwaPreta = ({ uklad }: Drgania, { pret }: PrzekrojDrgan): string => `pręt ${wymagane(uklad.prety[pret], 'pręt').id}`;

export function krokNaprezenDrgan(d: Drgania, silyDynamiczneKN: readonly number[], profile: ProfilePretow | null): KrokMetody {
  const przekroje = najgorszePrzekroje(d, silyDynamiczneKN, profile);
  const najwiekszeMPa = Math.max(...przekroje.map((q) => q.sigma));
  const dobrze = profile !== null && najwiekszeMPa <= profile.sigmaDop;

  return {
    id: 'naprezeniaDrgan',
    tytul: profile ? 'Naprężenia' : 'Moment do naprężeń',
    wynik: profile
      ? `\\sigma = ${tex4(najwiekszeMPa)}\\;\\text{MPa} ${dobrze ? '\\le' : '>'} ${tex4(profile.sigmaDop)}\\;\\text{MPa}`
      : `M = ${tex4(Math.abs(przekroje[0]?.M ?? 0))}\\;\\text{kNm}`,
    pytanie: profile ? { co: '\\sigma_{max}', wartosc: najwiekszeMPa, jednostka: 'MPa' } : undefined,
    tresc: (
      <>
        {przekroje.map((q) => (
          <div key={q.grupa} className={css.naprezenieGrupy}>
            <h4>{profile ? `${wymagane(profile.grupy[q.grupa], 'grupa').profil.nazwa}, ${nazwaPreta(d, q)}` : `Najgorszy przekrój, ${nazwaPreta(d, q)}`}</h4>
            <Wzor tex={momentTex(q)} />
            {profile ? <Wzor tex={wzorNaprezenia(q, wymagane(profile.grupy[q.grupa], 'grupa'), false)} /> : null}
          </div>
        ))}
        <p>Ciężar mas mnoży się przez {W4(WSPOLCZYNNIKI_DRGAN.statyczny)}, a siły dynamiczne przez {W4(WSPOLCZYNNIKI_DRGAN.dynamiczny)}, bo tak podaje <a className={css.odnosnik} href={WSPOLCZYNNIKI_DRGAN.url} target="_blank" rel="noreferrer">{WSPOLCZYNNIKI_DRGAN.zrodlo}</a>.</p>
        {profile
          ? <p data-dobrze={dobrze || undefined}>{dobrze ? 'Naprężenie nie przekracza dopuszczalnego.' : 'Profil jest za słaby. Większy zmieni częstości, więc rachunek trzeba powtórzyć.'}</p>
          : <p>Naprężenie zależy od wskaźnika W, a zadanie podaje samą sztywność. Wybierz profil w grupie „Sztywność prętów”.</p>}
      </>
    ),
  };
}
