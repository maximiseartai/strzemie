/** Wymiary wstępne: przy każdej szerokości widać wysokość, którą trzeba do niej dołożyć. Wybrany wiersz ma rachunek i wstawia się do belki. */
import { useMemo, useState } from 'react';
import { bezWymiarowWstepnych, momentDoWymiarow, propozycjeWymiarow, RO_EKONOMICZNE, wymiaryWstepne, type WymiaryWstepne as Wymiary } from '@strzemie/silnik';
import { zmienRaz } from '../dane/edycja.ts';
import { zapis, zJednostka } from '../format.ts';
import { Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { ZnakKsztaltu } from '../ui/znaki.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { useZapis, wZapisie } from './oznaczenia.ts';
import { Pojecie } from './Pojecie.tsx';
import { Tok } from './Slad.tsx';
import { Dana, KrokPoKroku, type Props } from './Studia.tsx';
import studia from './studia.module.css';
import css from './wymiarowanie.module.css';
import { plKrotko } from '@strzemie/silnik/zapis';

const STOPNIE = [RO_EKONOMICZNE.od, 0.01, 0.0125, RO_EKONOMICZNE.do] as const;
const wymiary = ({ b, h }: Pick<Wymiary, 'b' | 'h'>): string => `${zapis(b, 0)} × ${zapis(h, 0)}\u202fmm`;

export function WymiaryWstepne({ wynik: { model, analiza }, nauka, onNauka }: Props) {
  const powod = bezWymiarowWstepnych(model);
  const MEd = momentDoWymiarow(analiza);
  const [ro, ustawRo] = useState<number>(0.01);
  const [szerokosc, wybierz] = useState<number | null>(null);
  const zapisLiter = useZapis((s) => s.zapis);
  const propozycje = useMemo(() => (powod || !(MEd > 1e-6) ? null : propozycjeWymiarow(model, MEd, ro)), [powod, model, MEd, ro]);
  if (powod) return <p className={studia.czesc}>{powod}</p>;
  if (!propozycje) return <p className={studia.czesc}>Nic tej belki nie zgina, więc nie ma na co dobrać wymiarów.</p>;
  const { wiersze, najlepsza } = propozycje;
  const w = szerokosc === null ? najlepsza : wiersze.find((q) => q.b === szerokosc) ?? wymiaryWstepne(model, MEd, szerokosc, ro);
  const { przekroj } = model.projekt;
  const jest = przekroj.ksztalt === 'prostokat' && przekroj.b === w.b && przekroj.h === w.h;
  return (
    <div className={studia.czesc}>
      <div className={css.wybor}>
        <Pojecie tytul="Założony stopień zbrojenia" tresc="Belka wychodzi zwykle najtaniej przy 0,8 do 1,5% stali. Więcej stali daje niższą belkę.">ρ, %</Pojecie>
        <Segmenty nazwa="Założony stopień zbrojenia, %" wartosc={String(ro)} opcje={STOPNIE.map((v) => ({ wartosc: String(v), etykieta: plKrotko(v * 100) }))} onZmiana={(v) => ustawRo(Number(v))} />
      </div>
      <table className={css.tabela} aria-label="Wysokość belki dla każdej szerokości">
        <thead>
          <tr>
            <th scope="col">Szerokość b <span>mm</span></th>
            <th scope="col"><Pojecie tytul="Potrzebna wysokość użyteczna" tresc="Przy takiej wysokości założone zbrojenie dokładnie wystarcza na moment.">d</Pojecie> <span>mm</span></th>
            <th scope="col">h <span>mm</span></th>
            <th scope="col"><Pojecie tytul="Proporcja belki" tresc="Zwykle od jednej trzeciej do połowy. Szersza jest niepotrzebnie ciężka, a węższa chwiejna i trudno w niej zmieścić pręty.">b/h</Pojecie></th>
          </tr>
        </thead>
        <tbody>
          {wiersze.map((q) => (
            <tr key={q.b} data-wybrany={q.b === w.b || undefined} data-slaba={!q.proporcjonalna || undefined} onClick={() => wybierz(q.b)}>
              <th scope="row"><Odnosnik aria-pressed={q.b === w.b} aria-label={`Szerokość ${q.b} mm`}>{zapis(q.b, 0)}</Odnosnik></th>
              <td>{nauka ? '?' : zapis(q.d, 0)}</td>
              <td>{nauka ? '?' : zapis(q.h, 0)}</td>
              <td>{nauka ? '?' : zapis(q.proporcja, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={studia.gora}>
        <h4>{nauka ? `b = ${zapis(w.b, 0)}\u202fmm` : wymiary(w)}</h4>
        <Przyciski>
          {jest || w.zaDuzoStali || nauka ? null : <Przycisk znak={ZnakKsztaltu} onClick={() => zmienRaz((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: w.b, h: w.h } }))}>Wstaw do belki</Przycisk>}
          <KrokPoKroku nauka={nauka} onNauka={onNauka} />
        </Przyciski>
      </div>
      <p>
        {w.zaDuzoStali ? 'Przy takim stopniu zbrojenia beton zmiażdżyłby się, zanim stal popłynie. Weź mniejszy albo mocniejszy beton.'
          : jest ? 'Belka ma już te wymiary.' : `Belka ma teraz ${przekroj.ksztalt === 'prostokat' ? wymiary(przekroj) : 'inny kształt'}.`}
      </p>
      <dl className={studia.dane}>
        <Dana symbol="M_Ed" nazwa="Największy moment obliczeniowy w belce, z ciężarem przy obecnych wymiarach" tekst={zJednostka(MEd, 'moment')} />
        <Dana symbol="ρ" nazwa="Założony stopień zbrojenia" tekst={`${zapis(ro * 100, 2)}%`} />
        <Dana symbol="b" nazwa="Założona szerokość belki" tekst={zJednostka(w.b, 'wymiar')} />
        <Dana symbol="c_nom" nazwa="Otulina strzemion" tekst={zJednostka(model.projekt.zbrojenie.otulina, 'wymiar')} />
      </dl>
      <Tok key={w.b} kroki={wZapisie(w.kroki, zapisLiter)} nauka={nauka} />
    </div>
  );
}
