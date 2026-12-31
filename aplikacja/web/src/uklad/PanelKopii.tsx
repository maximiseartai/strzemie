import { Check, Copy, X } from 'lucide-react';
import { zGranic } from '@strzemie/silnik';
import { odleglosc, type Punkt } from '@strzemie/edycja/uklad';
import { odmiana } from '../dane/opisy.ts';
import { odlozNiesiona } from '../gest/w-reku.ts';
import { useUklad } from '../stan/uklad.ts';
import { Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { oddajFokusPoKliknieciu } from './fokus.ts';
import { Grupa, KafelkiKierunku } from './Kierunek.tsx';
import { jakStanie, katKopii, kierunekKopii, laczyKopie, obrocKopie, odsunKopie, postawKopie, powielZaznaczone, rozstawKopii, skierujKopie, wybierzSposob, zPanelu } from './kopia.ts';
import { PoleNarzedzia, ZaznacznikUkladu } from './Pola.tsx';
import { useRysowanie } from './stan.ts';
import css from './pasek.module.css';

const SPOSOBY = [{ wartosc: 'przesun', etykieta: 'Przesuń' }, { wartosc: 'odbij', etykieta: 'Odbij' }, { wartosc: 'obroc', etykieta: 'Obróć' }] as const;

const ZERO: Punkt = { x: 0, y: 0, z: 0 };

function poKliknieciu(zrob: () => void): void {
  zrob();
  oddajFokusPoKliknieciu();
}

export function PrzyciskPowiel() {
  return <Przycisk znak={Copy} title="Klawisze Ctrl D" aria-keyshortcuts="Control+D Meta+D" onClick={powielZaznaczone}>Powiel</Przycisk>;
}

export function PowielCalosc() {
  const jest = useUklad((s) => (s.uklad?.prety.length ?? 0) > 0);
  const wolno = useRysowanie((s) => s.zaznaczone === null && s.kopia === null);

  return jest && wolno ? <div className={css.pod}><PrzyciskPowiel /></div> : null;
}

export function PanelKopii() {
  const s = useRysowanie();
  const { kopia, od, cel } = s;

  if (!kopia || !od) return null;
  const dokad = cel ?? od;
  const ile = kopia.kawalek.prety.length;
  const jak = jakStanie(s);
  const [pierwsze] = jak;

  return (
    <Grupa nazwa={`Kopia, ${ile} ${odmiana(ile, 'pręt', 'pręty', 'prętów')}`}>
      <Segmenty nazwa="Jak powielić" wartosc={kopia.sposob} opcje={SPOSOBY} onZmiana={(sposob) => poKliknieciu(() => wybierzSposob(sposob))} />
      {kopia.sposob === 'obroc' ? null : <KafelkiKierunku wPrzestrzeni wartosc={kierunekKopii(s)} onZmiana={(k) => poKliknieciu(() => skierujKopie(k, 'z panelu'))} />}
      {kopia.sposob === 'obroc'
        ? <PoleNarzedzia nazwa="Kąt" jednostka="°" krok={15} miejsca={1} {...zGranic('kat')} wartosc={katKopii(od, dokad)} onZmiana={obrocKopie} />
        : <PoleNarzedzia nazwa={kopia.sposob === 'odbij' ? 'Oś odbicia' : 'Co ile'} jednostka="m" krok={0.5} {...zGranic('rozstawKopii')} wartosc={pierwsze?.rodzaj === 'przesuniecie' ? odleglosc(ZERO, pierwsze.o) : rozstawKopii(kopia, od, dokad)} onZmiana={odsunKopie} />}
      {kopia.sposob === 'odbij' ? null : <PoleNarzedzia nazwa="Ile razy" jednostka="" miejsca={0} {...zGranic('ileKopii')} wartosc={jak.length || kopia.razy} onZmiana={(razy) => zPanelu({ razy })} />}
      {kopia.sposob === 'przesun' ? <ZaznacznikUkladu nazwa="Połącz prętami" wartosc={laczyKopie(kopia, jak)} onZmiana={(tak) => zPanelu({ polacz: tak ? 'tak' : 'nie' })} /> : null}
      <Przyciski>
        <Przycisk znak={Check} wariant="glowny" disabled={jak.length === 0} title="Klawisz Enter" onClick={() => poKliknieciu(() => postawKopie())}>Postaw</Przycisk>
        <Przycisk znak={X} title="Klawisz Esc" onClick={() => poKliknieciu(odlozNiesiona)}>Odłóż</Przycisk>
      </Przyciski>
    </Grupa>
  );
}
