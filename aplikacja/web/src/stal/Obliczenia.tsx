import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronDown, GraduationCap } from 'lucide-react';
import type { Sprawdzenie } from '@strzemie/silnik';
import { krokiUproszczone, zwichrzenieUproszczone, type GrupaKrokow } from '@strzemie/stal';
import type { BelkaStalowaUkladu } from '@strzemie/uklady';
import { wykorzystanie, zJednostka } from '../format.ts';
import { stopkaKartki } from '../obliczenia/norma.ts';
import { Tok } from '../obliczenia/Slad.tsx';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { relacja, zapiszPare } from '../obliczenia/zapis.ts';
import { nazwaOceny } from '../powloka/werdykt.ts';
import { pokazPanel, useWidok } from '../stan/widok.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ListaZwijanych } from '../ui/Zwijane.tsx';
import css from '../obliczenia/obliczenia.module.css';

export function Obliczenia({ b }: { b: BelkaStalowaUkladu }) {
  const [nauka, ustawNauke] = useState(false);
  const wskazane = useWidok((s) => s.sprawdzenie);
  const [otwarte, ustawOtwarte] = useState<string[]>(() => (wskazane === null ? [] : [wskazane]));
  const lista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (wskazane === null) return;
    ustawOtwarte((o) => (o.includes(wskazane) ? o : [...o, wskazane]));
    lista.current?.querySelector(`[data-rozdzial="${CSS.escape(wskazane)}"]`)?.scrollIntoView({ block: 'start' });
  }, [wskazane]);

  const uproszczona = zwichrzenieUproszczone(b.belka, b.wynik);
  const kroki = b.kroki.flatMap((g) => (g.id === 'stal-zwichrzenie' ? [g, krokiUproszczone(b.belka, b.wynik)!] : [g]));

  return (
    <div className={css.arkusz} ref={lista}>
      <h2 className="tylko-czytnik">Obliczenia</h2>
      <ListaZwijanych.Calosc multiple value={otwarte} onValueChange={ustawOtwarte}>
        {kroki.map((g) => <Rozdzial key={g.id} g={g} s={b.sprawdzenia.find((q) => q.id === g.id) ?? null} sama={g.id === 'zwichrzenie-uproszczone' && uproszczona ? zJednostka(uproszczona.MbRdKNm, 'moment') : null} nauka={nauka} onNauka={ustawNauke} />)}
      </ListaZwijanych.Calosc>
      <div className={css.norma}>
        <p>{stopkaKartki(['stal'])}</p>
        <Przycisk znak={BookOpen} onClick={() => pokazPanel('norma')}>Założenia</Przycisk>
      </div>
    </div>
  );
}

function Rozdzial({ g, s, sama, nauka, onNauka }: { g: GrupaKrokow; s: Sprawdzenie | null; sama: string | null; nauka: boolean; onNauka: (tak: boolean) => void }) {
  return (
    <ListaZwijanych.Pozycja value={g.id} className={css.pozycja} data-status={s?.status} data-rozdzial={g.id}>
      <ListaZwijanych.Tytul render={<h3 />}>
        <ListaZwijanych.Naglowek className={css.naglowek}>
          <span className={css.nazwa}>{g.nazwa}</span>
          {s ? <Porownanie s={s} /> : null}
          {sama ? <span className={css.porownanie}>{sama}</span> : null}
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </ListaZwijanych.Naglowek>
      </ListaZwijanych.Tytul>
      <ListaZwijanych.Tresc className={css.rozwiniecie}>
        <div className={css.tresc}>
          {s && s.status !== 'przekroczone' ? <p className={css.podstawa}><Tekst>{s.opis}</Tekst> <span className={css.punkt}>{s.punkt}</span></p> : null}
          <Przyciski><Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => onNauka(!nauka)}>Krok po kroku</Przycisk></Przyciski>
          <Tok kroki={g.kroki} nauka={nauka} />
        </div>
      </ListaZwijanych.Tresc>
    </ListaZwijanych.Pozycja>
  );
}

function Porownanie({ s }: { s: Sprawdzenie }) {
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);

  return (
    <>
      {s.status === 'przekroczone' ? <span className={css.opis}><Tekst>{s.opis}</Tekst> <span className={css.punkt}>{s.punkt}</span></span> : null}
      <span className={css.porownanie}>{para.wartosc} <i>{relacja(s.wartosc, s.granica, s.warunek)}</i> {para.granica}</span>
      <span className={css.wykorzystanie}>
        <span className="tylko-czytnik">{nazwaOceny(s)}, </span>{wykorzystanie(s.wytezenie)}
        <span className={css.miernik}><span style={{ transform: `scaleX(${Math.min(Math.max(s.wytezenie, 0), 1)})` }} /></span>
      </span>
    </>
  );
}
