import { memo } from 'react';
import { bezResztek } from '@strzemie/uklady';
import {
  aksjator,
  dewiator,
  dwaCzysteScinania,
  glowne,
  hipotezaHubera,
  hipotezaTreski,
  modulScinaniaMPa,
  naPlaszczyznie,
  niezmienniki,
  odksztalceniaZNaprezen,
  OSIE,
  rozwiazanieTrygonometryczne,
  skladowa,
  SKLADOWE,
  sredniaTensora,
  type Tensor,
  type Wektor3,
} from '@strzemie/silnik';
import { tex4 } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Kroki, type KrokMetody } from '../przemieszczenia/Krok.tsx';
import { Szeroki } from '../przemieszczenia/KrokiMacierzy.tsx';
import { Tabela } from '../przemieszczenia/Skladniki.tsx';
import { W4 } from '../przemieszczenia/liczby.ts';
import { materialTensora, useTensor, type StanTensora } from './stan.ts';
import { kolumnaTex, liczbaTex, macierzWpisow, tensorTex } from './zapis.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const RZYMSKIE = ['I', 'II', 'III'] as const;

const MPA = '\\;\\text{MPa}';

const przekatnaTex = (v: Wektor3): string => macierzWpisow((_s, i, j) => (i === j ? tex4(wymagane(v[i], 'wartość')) : '0'));

function scinaniaTex(t: Tensor): string {
  const [pierwsze, drugie] = dwaCzysteScinania(t);
  const wierzch: Wektor3 = [pierwsze.tau, -pierwsze.tau, 0];
  const spod: Wektor3 = [0, -drugie.tau, drugie.tau];

  return `${przekatnaTex([wierzch[0], wierzch[1] + spod[1], spod[2]])} = ${przekatnaTex(wierzch)} + ${przekatnaTex(spod)}${MPA}`;
}

function krokAksjatora(t: Tensor): KrokMetody {
  const srednia = sredniaTensora(t);

  return {
    id: 'aksjator',
    tytul: 'Aksjator i dewiator',
    wynik: `\\sigma_a = ${tex4(srednia)}${MPA}`,
    pytanie: { co: '\\sigma_a', wartosc: srednia, jednostka: 'MPa' },
    tresc: (
      <>
        <Wzor tex={`\\sigma_a = \\frac{\\sigma_{11} + \\sigma_{22} + \\sigma_{33}}{3} = \\frac{${tex4(t['11'])} + ${liczbaTex(t['22'])} + ${liczbaTex(t['33'])}}{3} = ${tex4(srednia)}${MPA}`} />
        <Szeroki opis="Rozkład tensora" tex={`${tensorTex(t)} = ${tensorTex(aksjator(t))} + ${tensorTex(dewiator(t))}`} />
        <p>Aksjator zmienia samą objętość, a dewiator sam kształt. Metal zniszczy tylko dewiator.</p>
        <h4>Dewiator to dwa czyste ścinania</h4>
        <Szeroki opis="Dewiator w kierunkach głównych jako dwa czyste ścinania" tex={scinaniaTex(t)} />
        <p>W kierunkach głównych każda z dwóch ostatnich macierzy ma dwie liczby równe co do wartości i przeciwne. Tak wygląda czyste ścinanie obrócone o 45°.</p>
      </>
    ),
  };
}

function krokNiezmiennikow(t: Tensor): KrokMetody {
  const { I1, I2, I3, minory } = niezmienniki(t);
  const minor = (a: 0 | 1 | 2, b: 0 | 1 | 2) => `\\begin{vmatrix} ${tex4(t[skladowa(a, a)])} & ${tex4(t[skladowa(a, b)])} \\\\ ${tex4(t[skladowa(b, a)])} & ${tex4(t[skladowa(b, b)])} \\end{vmatrix}`;

  return {
    id: 'niezmienniki',
    tytul: 'Niezmienniki',
    wynik: `I = ${[I1, I2, I3].map((v) => tex4(v)).join(';\\, ')}`,
    pytanie: { co: 'I_1', wartosc: I1, jednostka: 'MPa' },
    tresc: (
      <>
        <Wzor tex={`I_1 = \\sigma_{11} + \\sigma_{22} + \\sigma_{33} = ${tex4(I1)}${MPA}`} />
        <Szeroki opis="Drugi niezmiennik" tex={`I_2 = ${minor(1, 2)} + ${minor(0, 2)} + ${minor(0, 1)} = ${liczbaTex(minory[0])} + ${liczbaTex(minory[1])} + ${liczbaTex(minory[2])} = ${tex4(I2)}${MPA}^2`} />
        <Szeroki opis="Trzeci niezmiennik" tex={`I_3 = \\det[\\sigma] = \\begin{vmatrix}${OSIE.map((i) => OSIE.map((j) => tex4(t[skladowa(i, j)])).join(' & ')).join(' \\\\ ')}\\end{vmatrix} = ${tex4(I3)}${MPA}^3`} />
        <p>Te trzy liczby są takie same w każdym układzie osi. Obróć kostkę, a się nie zmienią.</p>
      </>
    ),
  };
}

const zeZnakiem = (v: number, reszta: string): string => `${v < 0 ? '+' : '-'} ${tex4(Math.abs(v))}${reszta}`;

function krokGlownych(t: Tensor): KrokMetody {
  const { I1, I2, I3 } = niezmienniki(t);
  const { wartosci: [a, b, c] } = glowne(t);
  const { J2, promien, katStopnie } = rozwiazanieTrygonometryczne(t);

  return {
    id: 'glowne',
    tytul: 'Naprężenia główne',
    wynik: `\\sigma = ${[a, b, c].map((v) => tex4(v)).join(';\\, ')}${MPA}`,
    pytanie: { co: '\\sigma_1', wartosc: a, jednostka: 'MPa' },
    tresc: (
      <>
        <Wzor tex="\sigma^3 - I_1\,\sigma^2 + I_2\,\sigma - I_3 = 0" />
        <Szeroki opis="Równanie z liczbami" tex={`\\sigma^3 ${zeZnakiem(I1, '\\,\\sigma^2')} ${zeZnakiem(-I2, '\\,\\sigma')} ${zeZnakiem(I3, '')} = 0`} />
        <p>Równanie trzeciego stopnia ma zawsze trzy pierwiastki rzeczywiste. Na kartce najszybciej wychodzą z kąta:</p>
        <Wzor tex={`R = 2\\sqrt{\\frac{J_2}{3}} = 2\\sqrt{\\frac{${tex4(J2)}}{3}} = ${tex4(promien)}${MPA}, \\qquad J_2 = \\frac{I_1^2}{3} - I_2`} />
        <Wzor tex={`\\cos 3\\theta = \\frac{3\\sqrt3}{2}\\cdot\\frac{J_3}{J_2^{3/2}} \\;\\Rightarrow\\; \\theta = ${tex4(katStopnie)}^\\circ, \\qquad J_3 = \\det[\\sigma^{(d)}]`} />
        <Szeroki opis="Trzy pierwiastki" tex={`\\sigma = \\sigma_a + R\\cos\\theta,\\quad \\sigma_a + R\\cos(\\theta - 120^\\circ),\\quad \\sigma_a + R\\cos(\\theta + 120^\\circ)`} />
        <Wzor tex={`\\sigma_1 = ${tex4(a)}, \\quad \\sigma_2 = ${tex4(b)}, \\quad \\sigma_3 = ${tex4(c)}${MPA}`} />
        <p>Sprawdzenie: suma ma dać I₁, a iloczyn I₃.</p>
        <Wzor tex={`${tex4(a)} + ${liczbaTex(b)} + ${liczbaTex(c)} = ${tex4(a + b + c)}, \\qquad ${tex4(a)}\\cdot ${liczbaTex(b)}\\cdot ${liczbaTex(c)} = ${tex4(a * b * c)}`} />
      </>
    ),
  };
}

function krokKierunkow(t: Tensor): KrokMetody {
  const { wartosci, kierunki } = glowne(t);

  return {
    id: 'kierunki',
    tytul: 'Kierunki główne',
    tresc: (
      <>
        <Wzor tex="\bigl([\sigma] - \sigma_i\,[\mathbf 1]\bigr)\,\{n\} = \{0\}, \qquad n_1^2 + n_2^2 + n_3^2 = 1" />
        {OSIE.map((i) => (
          <Szeroki key={i} opis={`Kierunek ${i + 1}`} tex={`${macierzWpisow((s, w, k) => tex4(t[s] - (w === k ? wartosci[i] : 0)))}\\begin{bmatrix}n_1\\\\n_2\\\\n_3\\end{bmatrix} = \\mathbf 0 \\;\\Rightarrow\\; n^{(${RZYMSKIE[i]})} = ${kolumnaTex(kierunki[i])}`} />
        ))}
        <p>Kierunki są do siebie prostopadłe. Na ściankach ustawionych w tych kierunkach nie ma ścinania.</p>
      </>
    ),
  };
}

const roznica = (p: number, q: number): string => `(${tex4(p)} - ${liczbaTex(q)})^2`;

function krokHipotez(t: Tensor, granicaMPa: number): KrokMetody {
  const [huber, treska] = [hipotezaHubera(t), hipotezaTreski(t)];
  const [a, , c] = glowne(t).wartosci;
  const ocena = (v: number) => `${tex4(v)}${MPA} ${v <= granicaMPa ? '\\le' : '>'} ${tex4(granicaMPa)}${MPA}`;

  return {
    id: 'hipotezy',
    tytul: 'Naprężenia zredukowane',
    wynik: `\\sigma_H = ${tex4(huber)},\\; \\sigma_T = ${tex4(treska)}${MPA}`,
    pytanie: { co: '\\sigma_H', wartosc: huber, jednostka: 'MPa' },
    tresc: (
      <>
        <h4>Huber, Mises i Hencky</h4>
        <Szeroki opis="Wzór Hubera" tex="\sigma_{red}^H = \frac{1}{\sqrt2}\sqrt{(\sigma_{11}-\sigma_{22})^2 + (\sigma_{22}-\sigma_{33})^2 + (\sigma_{33}-\sigma_{11})^2 + 6\,(\sigma_{12}^2 + \sigma_{23}^2 + \sigma_{13}^2)}" />
        <Szeroki opis="Huber z liczbami" tex={`= \\frac{1}{\\sqrt2}\\sqrt{${roznica(t['11'], t['22'])} + ${roznica(t['22'], t['33'])} + ${roznica(t['33'], t['11'])} + 6\\,(${liczbaTex(t['12'])}^2 + ${liczbaTex(t['23'])}^2 + ${liczbaTex(t['13'])}^2)} = ${ocena(huber)}`} />
        <p>Materiał przechodzi w stan plastyczny, gdy energia zmiany kształtu osiągnie tę samą wartość co przy zwykłym rozciąganiu.</p>
        <h4>Treska i Guest</h4>
        <Wzor tex={`\\sigma_{red}^T = \\sigma_1 - \\sigma_3 = ${tex4(a)} - ${liczbaTex(c)} = ${ocena(treska)}`} />
        <p>Tutaj decyduje największe naprężenie styczne. Treska nigdy nie daje mniej niż Huber, najwyżej o 15% więcej.</p>
        <h4>Samo ścinanie</h4>
        <Wzor tex={`\\tau_{pl}^H = \\frac{f}{\\sqrt3} = ${tex4(granicaMPa / Math.sqrt(3))}${MPA}, \\qquad \\tau_{pl}^T = \\frac{f}{2} = ${tex4(granicaMPa / 2)}${MPA}`} />
        <p>Tyle τ wystarcza, żeby materiał się uplastycznił, gdy innych naprężeń nie ma. Wychodzi to z obu wzorów po wstawieniu samego τ.</p>
      </>
    ),
  };
}

function krokPlaszczyzny(t: Tensor, normalna: StanTensora['normalna']): KrokMetody[] {
  const q = naPlaszczyznie(t, normalna);

  if (!q) return [];

  const n = q.normalna;

  return [{
    id: 'plaszczyzna',
    tytul: 'Naprężenie na płaszczyźnie',
    wynik: `\\sigma_n = ${tex4(q.sigma)},\\; \\tau_n = ${tex4(q.tau)}${MPA}`,
    pytanie: { co: 'f_1', wartosc: q.wektor[0], jednostka: 'MPa' },
    tresc: (
      <>
        <Wzor tex={`n = [${n.map((v) => tex4(v)).join(';\\; ')}], \\qquad f_i^{(n)} = \\sigma_{ji}\\,n_j`} />
        {OSIE.map((i) => <Szeroki key={i} opis={`Składowa f${i + 1}`} tex={`f_${i + 1} = ${OSIE.map((j) => `\\sigma_{${j + 1}${i + 1}}n_${j + 1}`).join(' + ')} = ${OSIE.map((j) => `${liczbaTex(t[skladowa(j, i)])}\\cdot ${liczbaTex(n[j])}`).join(' + ')} = ${tex4(q.wektor[i])}${MPA}`} />)}
        <Wzor tex={`\\sigma_n = f_i\\,n_i = ${tex4(q.sigma)}${MPA}`} />
        <Wzor tex={`\\tau_n = \\sqrt{|f|^2 - \\sigma_n^2} = \\sqrt{${tex4(Math.hypot(...q.wektor) ** 2)} - ${tex4(q.sigma ** 2)}} = ${tex4(q.tau)}${MPA}`} />
      </>
    ),
  }];
}

function krokHookea(t: Tensor, s: StanTensora): KrokMetody {
  const material = materialTensora(s);
  const eps = odksztalceniaZNaprezen(t, material);
  const G = modulScinaniaMPa(material) / 1000;
  const E = tex4(material.EMPa);
  const najwieksze = Math.max(...SKLADOWE.map((k) => Math.abs(eps[k])));
  const promile = (v: number) => tex4(1000 * bezResztek(v, najwieksze));

  const doNaprezen = (
    <>
      <Wzor tex="\sigma_{ij} = 2G\left(\varepsilon_{ij} + \frac{\nu}{1-2\nu}\,\varepsilon_{kk}\,\delta_{ij}\right), \qquad G = \frac{E}{2(1+\nu)}" />
      <Wzor tex={`G = \\frac{${tex4(s.EGPa)}}{2(1 + ${tex4(s.nu)})} = ${tex4(G)}\\;\\text{GPa}, \\qquad \\varepsilon_{kk} = ${promile(eps['11'] + eps['22'] + eps['33'])}\\cdot 10^{-3}`} />
      <Szeroki opis="Naprężenia z odkształceń" tex={`[\\sigma] = ${tensorTex(t)}${MPA}`} />
    </>
  );

  const [a, b, c] = [t['11'], t['22'], t['33']];

  const doOdksztalcen = (
    <>
      <Wzor tex="\varepsilon_{11} = \frac{1}{E}\bigl[\sigma_{11} - \nu(\sigma_{22} + \sigma_{33})\bigr], \qquad \varepsilon_{12} = \frac{\sigma_{12}}{2G}, \qquad G = \frac{E}{2(1+\nu)}" />
      <Wzor tex={`G = \\frac{${tex4(s.EGPa)}}{2(1 + ${tex4(s.nu)})} = ${tex4(G)}\\;\\text{GPa}`} />
      {([['11', a, b, c], ['22', b, a, c], ['33', c, a, b]] as const).map(([k, swoje, x, y]) => <Szeroki key={k} opis={`Odkształcenie ${k}`} tex={`\\varepsilon_{${k}} = \\frac{${tex4(swoje)} - ${tex4(s.nu)}\\,(${tex4(x)} + ${liczbaTex(y)})}{${E}} = ${promile(eps[k])}\\cdot 10^{-3}`} />)}
      <Szeroki opis="Tensor odkształcenia" tex={`[\\varepsilon] = ${macierzWpisow((k) => promile(eps[k]))}\\cdot 10^{-3}`} />
    </>
  );

  return {
    id: 'hooke',
    tytul: s.wpisane === 'naprezenia' ? 'Odkształcenia z prawa Hooke’a' : 'Naprężenia z prawa Hooke’a',
    tresc: (
      <>
        <p>Materiał jest tu izotropowy, czyli ma te same właściwości w każdym kierunku. Dlatego wystarczą dwie liczby: E i ν.</p>
        {s.wpisane === 'naprezenia' ? doOdksztalcen : doNaprezen}
        <Tabela nazwa="Kąty odkształcenia postaciowego">
          <thead><tr><th scope="col">Kąt</th><th scope="col">2ε, ‰</th></tr></thead>
          <tbody>{(['12', '13', '23'] as const).map((k) => <tr key={k}><th scope="row"><Wzor tex={`\\gamma_{${k}} = 2\\varepsilon_{${k}}`} /></th><td><b>{W4(2000 * bezResztek(eps[k], najwieksze))}</b></td></tr>)}</tbody>
        </Tabela>
      </>
    ),
  };
}

export const KrokiNaprezen = memo(function KrokiNaprezen({ t }: { t: Tensor }) {
  const s = useTensor();
  const hooke = krokHookea(t, s);
  const zPlaszczyzna = krokPlaszczyzny(t, s.normalna);
  const reszta = [krokAksjatora(t), krokNiezmiennikow(t), krokGlownych(t), krokKierunkow(t), krokHipotez(t, s.granicaMPa), ...zPlaszczyzna];

  return <Kroki kroki={s.wpisane === 'naprezenia' ? [...reszta, hooke] : [hooke, ...reszta]} />;
});
