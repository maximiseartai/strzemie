/** Prawy pasek stopy: co jest na bryle, która kombinacja i skąd patrzymy. Układ taki sam jak przy belce. */
import type { ReactNode } from 'react';
import { Check, TriangleAlert } from 'lucide-react';
import { WIDOKI_KAMERY, type IdWidoku } from '../scena/kadr.ts';
import { zJednostka } from '../format.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Dymek, KRESKA, Segmenty } from '../ui/index.tsx';
import { ZnakGruntu, ZnakPrzebicia, ZnakStopy, ZnakWykresow, ZnakZBoku, ZnakZGory, ZnakZPrzodu, ZnakZUkosa, type Znak } from '../ui/znaki.tsx';
import { patrz } from './kadr.ts';
import { ktoreSily, policzona, stopaZ } from '@strzemie/edycja/stopa';
import { numerKombinacji, ustaw, useStopa, type Pokaz } from './stan.ts';
import css from '../scena/widok.module.css';

const POKAZ: readonly { id: Pokaz; nazwa: string; Znak: Znak }[] = [
  { id: 'nacisk', nazwa: 'Nacisk gruntu', Znak: ZnakGruntu }, { id: 'przebicie', nazwa: 'Przebicie', Znak: ZnakPrzebicia }, { id: 'zginanie', nazwa: 'Zginanie i pręty', Znak: ZnakWykresow },
];
const ZNAK_KAMERY: Record<IdWidoku, Znak> = { start: ZnakZUkosa, bok: ZnakZBoku, przod: ZnakZPrzodu, gora: ZnakZGory };
const naBryle = (): void => useWidok.setState({ widok: '3d' });

export default function WidokStopy() {
  const u = useUklad((s) => s.uklad)!;
  const { pokaz, kombinacja, kierunek, przechyl, widok } = useStopa();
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
            const nazwa = `${r.dane.zestawy.length > 1 ? `${r.dane.zestawy[k.zestaw]!.nazwa}, ` : ''}${k.nazwa}`;
            return <Pozycja key={nazwa} rodzaj="radio" grupa="kombinacja" nazwa={nazwa} Znak={ZnakGruntu} dopisek={odpor ? zJednostka(odpor.max, 'nacisk') : 'przewraca się'} wybrana={kombinacja === nr} onWybor={() => ustaw({ kombinacja: nr })} />;
          })}
        </Czesc>
      ) : null}
      <div role="group" aria-label="Patrz">
        <h3>Patrz</h3>
        <div className={css.kamery}>
          {WIDOKI_KAMERY.map(({ id, nazwa, klawisz }) => {
            const Kierunek = ZNAK_KAMERY[id];
            return (
              <Dymek key={id} tresc={`Klawisz ${klawisz}`}>
                <button type="button" aria-pressed={widok === id} aria-keyshortcuts={klawisz} onClick={() => { naBryle(); patrz(id); }}><Kierunek strokeWidth={KRESKA} />{nazwa}</button>
              </Dymek>
            );
          })}
        </div>
      </div>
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
