import type { RozdzialZPozycji } from '../stan/rozdzial.ts';
import { Tok } from './Slad.tsx';
import { KrokPoKroku, type Props } from './Studia.tsx';
import { Tekst } from './Tekst.tsx';
import { Zwiniete } from './Zwiniete.tsx';
import studia from './studia.module.css';

export function RozdzialyZPozycji({ rozdzialy, nauka, onNauka }: Pick<Props, 'nauka' | 'onNauka'> & { rozdzialy: readonly RozdzialZPozycji[] }) {
  return rozdzialy.map(({ tytul, czesci }) => (
    <Zwiniete key={tytul} nazwa={tytul}>
      <div className={studia.czesc}>
        <KrokPoKroku nauka={nauka} onNauka={onNauka} />
        {czesci.map((c) => (
          <section key={c.nazwa}>
            {c.nazwa === null ? null : <h5>{c.nazwa}</h5>}
            {c.zdanie === null ? null : <p><Tekst>{c.zdanie}</Tekst></p>}
            <Tok kroki={c.kroki} nauka={nauka} />
          </section>
        ))}
      </div>
    </Zwiniete>
  ));
}
