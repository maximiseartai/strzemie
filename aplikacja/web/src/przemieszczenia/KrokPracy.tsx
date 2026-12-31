import { pracaUkladu, tex4, texNazwy, type PracaSily, type PracaUkladu, type RodzajEnergii } from '@strzemie/metody';
import type { Policzony } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { KrokMetody } from './Krok.tsx';
import { zPlusem } from './KrokiSil.tsx';
import css from './przemieszczenia.module.css';

const kJ = (v: number): string => `${tex4(v)}\\;\\text{kJ}`;

function wzorSily({ gdzie, rodzaj, obciazenie, ruch, pracaKJ }: PracaSily): string {
  const miejsce = texNazwy(gdzie);

  if (rodzaj === 'ciagle') return `L_{${miejsce}} = \\frac12 \\int q\\,w\\,dx = ${kJ(pracaKJ)}`;

  const [P, w, jednostki] = rodzaj === 'sila' ? ['P', 'w', '\\text{kN} \\cdot \\text{m}'] : ['M', '\\varphi', '\\text{kNm} \\cdot \\text{rad}'];

  return `L_{${miejsce}} = \\frac12\\,${P}\\,${w} = \\frac12 \\cdot ${tex4(obciazenie)} \\cdot ${ruch < 0 ? `(${tex4(ruch)})` : tex4(ruch)}\\;${jednostki} = ${kJ(pracaKJ)}`;
}

const wzorEnergii = (od: RodzajEnergii, kratownica: boolean, litery: string): string => ({
  zginanie: `\\sum\\!\\int \\frac{M^2}{2${litery}}\\,dx`, podluzna: kratownica ? '\\sum \\frac{N^2 l}{2EA}' : '\\sum\\!\\int \\frac{N^2}{2EA}\\,dx',
  skrecanie: '\\sum\\!\\int \\frac{M_s^2}{2GI_s}\\,dx', scinanie: '\\sum\\!\\int \\frac{T^2}{2GA_v}\\,dx', sprezyny: '\\sum \\frac{R^2}{2k}',
}[od]);

export function krokPracy(wynik: Policzony, kratownica: boolean, litery: string): KrokMetody[] {
  const praca = pracaUkladu(wynik);

  return praca.sily.length === 0 ? [] : [{
    id: 'praca', tytul: 'Praca obciążenia', wynik: `L = ${kJ(praca.zewnetrznaKJ)}`, pytanie: { co: 'L', wartosc: praca.zewnetrznaKJ, jednostka: 'kJ' },
    tresc: <Praca praca={praca} wzory={praca.energia.map((q) => wzorEnergii(q.od, kratownica, litery))} />,
  }];
}

function Praca({ praca: { sily, zewnetrznaKJ, wewnetrznaKJ, energia }, wzory }: { praca: PracaUkladu; wzory: readonly string[] }) {
  return (
    <>
      <p>Obciążenie rośnie od zera razem z przemieszczeniem, które samo wywołuje. Dlatego jego praca to połowa iloczynu siły i przemieszczenia w jej miejscu i kierunku.</p>
      <div className={css.uklad}>{sily.map((q, i) => <Wzor key={i} tex={wzorSily(q)} />)}</div>
      {sily.length > 1 ? <Wzor tex={`L = ${zPlusem(sily.map((q) => tex4(q.pracaKJ)))} = ${kJ(zewnetrznaKJ)}`} /> : null}
      <p>Tyle samo energii zostaje w odkształconej konstrukcji. To twierdzenie Clapeyrona.</p>
      <Wzor tex={`U = ${wzory.join(' + ')} = ${energia.length > 1 ? `${energia.map((q) => tex4(q.kJ)).join(' + ')} = ` : ''}${kJ(wewnetrznaKJ)}`} />
    </>
  );
}
