/** Prawy pasek stopy: co jest na bryle, która kombinacja i skąd patrzymy. Układ taki sam jak przy belce. */
import type { ReactNode } from 'react';
import { Check, TriangleAlert } from 'lucide-react';
import { zJednostka } from '../format.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { KRESKA, Segmenty } from '../ui/index.tsx';
import { ZnakGruntu, ZnakPrzebicia, ZnakStopy, ZnakWykresow, type Znak } from '../ui/znaki.tsx';
import { ktoreSily, policzona, stopaZ } from './model.ts';
import { numerKombinacji, ustaw, useStopa, type Pokaz } from './stan.ts';
import { UstawieniaSiatki } from '../siatka/UstawieniaSiatki.tsx';
import css from '../scena/widok.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const POKAZ: readonly { id: Pokaz; nazwa: string; Znak: Znak }[] = [
  { id: 'nacisk', nazwa: 'Nacisk gruntu', Znak: ZnakGruntu }, { id: 'przebicie', nazwa: 'Przebicie', Znak: ZnakPrzebicia }, { id: 'zginanie', nazwa: 'Zginanie i pręty', Znak: ZnakWykresow },
];
const naBryle = (): void => useWidok.setState({ widok: '3d' });

export default function WidokStopy() {
  const u = wymagane(useUklad((s) => s.uklad), 'otwarta rama');
  const { pokaz, kombinacja, kierunek, przechyl } = useStopa();
  const e = stopaZ(u);
  const lawa = e.stopa.rodzaj === 'lawa';
  const r = policzona(u);
  return (
    <div className={css.widok}>
      <Czesc tytul="Na stopie">
        {POKAZ.filter((p) => !lawa || p.id !== 'przebicie').map(({ id, nazwa, Znak: Z }) => <Pozycja key={id} rodzaj="radio" grupa="pokaz" nazwa={nazwa} Znak={Z} wybrana={pokaz === id} onWybor={() => { ustaw({ pokaz: id }); naBryle(); }} />)}
        {pokaz === 'zginanie' && !lawa ? <Segmenty nazwa="Kierunek zginania" wartosc={kierunek} opcje={[{ wartosc: 'L', etykieta: 'Wzdłuż L' }, { wartosc: 'B', etykieta: 'Wzdłuż B' }]} onZmiana={(k) => ustaw({ kierunek: k })} /> : null}
        <Pozycja rodzaj="checkbox" grupa="przechyl" nazwa="Przechył, bez skali" Znak={ZnakStopy} wybrana={przechyl} onWybor={(tak) => { ustaw({ przechyl: tak }); naBryle(); }} />
      </Czesc>
      {r.ok ? (
        <Czesc tytul="Kombinacja">
          <Pozycja rodzaj="radio" grupa="kombinacja" nazwa="Najgorsza dla gruntu" Znak={TriangleAlert} wybrana={kombinacja === null || numerKombinacji(u, kombinacja) !== kombinacja} onWybor={() => ustaw({ kombinacja: null })} />
          {r.wynik.kombinacje.map((k, nr) => {
            const { odpor } = k[ktoreSily(e)].efektywne;
            const nazwa = `${r.dane.zestawy.length > 1 ? `${wymagane(r.dane.zestawy[k.zestaw], 'zestaw sił').nazwa}, ` : ''}${k.nazwa}`;
            return <Pozycja key={nazwa} rodzaj="radio" grupa="kombinacja" nazwa={nazwa} Znak={ZnakGruntu} dopisek={odpor ? zJednostka(odpor.max, 'nacisk') : 'przewraca się'} wybrana={kombinacja === nr} onWybor={() => ustaw({ kombinacja: nr })} />;
          })}
        </Czesc>
      ) : null}
      <UstawieniaSiatki />
    </div>
  );
}

const Czesc = ({ tytul, children }: { tytul: string; children: ReactNode }) => <fieldset className={css.czesc}><legend>{tytul}</legend>{children}</fieldset>;

function Pozycja({ rodzaj, grupa, nazwa, Znak: Z, dopisek, wybrana, onWybor }: { rodzaj: 'radio' | 'checkbox'; grupa: string; nazwa: string; Znak: Znak; dopisek?: string; wybrana: boolean; onWybor: (tak: boolean) => void }) {
  return (
    <label className={css.pozycja}>
      <input type={rodzaj} name={grupa} className="tylko-czytnik" checked={wybrana} onChange={(e) => onWybor(e.target.checked)} />
      <Z strokeWidth={KRESKA} /><span>{nazwa}</span>{dopisek ? <small>{dopisek}</small> : null}{wybrana ? <Check size={16} /> : null}
    </label>
  );
}
