/** Sterowanie kamerą: obrót, przybliżanie do kursora, przesuwanie i przejścia między widokami. */
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { CameraControlsImpl } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Box3, MathUtils, Matrix4, type PerspectiveCamera, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4,
} from 'three';
import type { Model } from '@strzemie/silnik';
import { kierunekObciazenia } from '../stan/kierunki.ts';
import { kadrWidoku, krzywa, type IdWidoku, type Zaslonieta } from './kadr.ts';
import type { Most } from './most.ts';

CameraControlsImpl.install({
  THREE: { Box3, MathUtils: { clamp: MathUtils.clamp }, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4 },
});

const CZAS_PRZEJSCIA = 400;
/** O tyle razy dłuższa albo krótsza belka to dla oka inna belka. */
const INNA_BELKA = 1.25;

interface Ujecie {
  kula: Spherical;
  cel: Vector3;
}

export const mniejRuchu = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Props {
  most: Most;
  model: Model;
  x: number;
  przeciety: boolean;
  zaslonieta: Zaslonieta;
  /** Odległość od spodu belki do podłogi, m. Belka spadnie właśnie tam, więc podłoga zawsze jest w kadrze i kamera nie musi za nią jechać. */
  podloga: number;
  /** Czy belka zgina się też w bok. Kamera patrzy wtedy z wyższego miejsca. */
  dwaKierunki: boolean;
}

export function Kamera({ most, model, x, przeciety, zaslonieta, podloga, dwaKierunki }: Props) {
  const kamera = useThree((s) => s.camera) as PerspectiveCamera;
  const plotno = useThree((s) => s.gl.domElement);
  const { width, height } = useThree((s) => s.size);
  const { prawo, dol, pasek = false } = zaslonieta;
  const invalidate = useThree((s) => s.invalidate);
  const kontrolki = useMemo(() => new CameraControlsImpl(kamera), [kamera]);
  const przejscie = useMemo(() => ({ trwa: null as { od: Ujecie; do_: Ujecie; start: number } | null, wybor: '', dlugosc: model.projekt.belka.dlugosc }), []);

  useEffect(() => {
    const { ACTION } = CameraControlsImpl;
    kontrolki.connect(plotno);
    kontrolki.dollyToCursor = true;
    kontrolki.dollySpeed = 0.8;
    kontrolki.smoothTime = mniejRuchu() ? 0 : 0.12;
    kontrolki.draggingSmoothTime = mniejRuchu() ? 0 : 0.05;
    kontrolki.mouseButtons.right = ACTION.SCREEN_PAN;
    kontrolki.mouseButtons.middle = ACTION.SCREEN_PAN;
    kontrolki.touches.two = ACTION.TOUCH_DOLLY_TRUCK;
    const odUzytkownika = () => {
      przejscie.trwa = null;
      most.widok = null;
      invalidate();
    };
    const odswiez = () => invalidate();
    kontrolki.addEventListener('controlstart', odUzytkownika);
    kontrolki.addEventListener('control', odUzytkownika);
    kontrolki.addEventListener('transitionstart', odswiez);
    kontrolki.addEventListener('update', odswiez);
    return () => {
      kontrolki.disconnect();
      kontrolki.removeAllEventListeners();
    };
  }, [kontrolki, plotno, invalidate, most, przejscie]);

  // Kadr zależy od wymiarów belki i okna, ale nie od wartości obciążeń, więc kamera stoi w czasie przeciągania siły.
  const wymiary = [
    model.projekt.belka.dlugosc, ...Object.values(model.projekt.przekroj),
    model.projekt.obciazenia.map((o) => `${o.rodzaj} ${'mimosrod' in o ? o.mimosrod : 0}${kierunekObciazenia(o) === 'wzdluz' && 'x' in o ? ` ${[0, model.projekt.belka.dlugosc].indexOf(o.x)}` : ''}`).sort().join(),
  ].join();
  useLayoutEffect(() => {
    const ustaw = (widok: IdWidoku, natychmiast: boolean) => {
      const { pozycja, cel } = kadrWidoku(widok, model, x, przeciety, width, height, zaslonieta, podloga, dwaKierunki);
      const h = model.geometria.h / 1000;
      const r = pozycja.distanceTo(cel);
      kontrolki.minDistance = 0.2 * h;
      kontrolki.maxDistance = 4 * (r + model.projekt.belka.dlugosc);
      kamera.near = Math.max(0.01, 0.05 * h);
      kamera.far = 12 * (r + model.projekt.belka.dlugosc);
      kamera.updateProjectionMatrix();
      most.widok = widok;
      if (natychmiast || mniejRuchu()) {
        przejscie.trwa = null;
        void kontrolki.setLookAt(pozycja.x, pozycja.y, pozycja.z, cel.x, cel.y, cel.z, false);
      } else {
        const od = { kula: kontrolki.getSpherical(new Spherical(), false), cel: kontrolki.getTarget(new Vector3(), false) };
        const do_ = { kula: new Spherical().setFromVector3(pozycja.clone().sub(cel)), cel };
        // Kamera obraca się krótszą drogą.
        od.kula.theta = do_.kula.theta + MathUtils.euclideanModulo(od.kula.theta - do_.kula.theta + Math.PI, 2 * Math.PI) - Math.PI;
        przejscie.trwa = { od, do_, start: performance.now() };
      }
      invalidate();
    };
    most.kamera = kamera;
    most.kontrolki = kontrolki;
    most.ustawWidok = (widok) => ustaw(widok, false);
    // Przecięcie i otwarcie panelu to decyzje użytkownika, więc kamera podjeżdża. Zmiana okna lub wymiarów przestawia ją od razu.
    const wybor = `${przeciety} ${prawo} ${dol} ${pasek} ${dwaKierunki}`;
    // Kamera ustawiona ręcznie zostaje, ale nie po otwarciu innej belki, bo tamtej mogłoby w ogóle nie być w kadrze.
    const { dlugosc } = model.projekt.belka;
    if (Math.max(dlugosc / przejscie.dlugosc, przejscie.dlugosc / dlugosc) > INNA_BELKA) most.widok ??= 'start';
    przejscie.dlugosc = dlugosc;
    if (most.widok) ustaw(most.widok, przejscie.wybor === '' || przejscie.wybor === wybor);
    przejscie.wybor = wybor;
    // `x` zmienia się przy każdym ruchu kursora i nie może ruszać kamery. Bierzemy je dopiero przy zmianie widoku.
  }, [kamera, kontrolki, most, przejscie, invalidate, width, height, wymiary, przeciety, prawo, dol, pasek, podloga, dwaKierunki]);

  const latwo = useMemo(() => krzywa(getComputedStyle(plotno).getPropertyValue('--ease-in-out')), [plotno]);
  useFrame((_, dt) => {
    const p = przejscie.trwa;
    if (p) {
      const t = Math.min((performance.now() - p.start) / CZAS_PRZEJSCIA, 1);
      const u = latwo(t);
      const kula = new Spherical(
        MathUtils.lerp(p.od.kula.radius, p.do_.kula.radius, u),
        MathUtils.lerp(p.od.kula.phi, p.do_.kula.phi, u),
        MathUtils.lerp(p.od.kula.theta, p.do_.kula.theta, u),
      );
      const cel = new Vector3().lerpVectors(p.od.cel, p.do_.cel, u);
      const pozycja = new Vector3().setFromSpherical(kula).add(cel);
      void kontrolki.setLookAt(pozycja.x, pozycja.y, pozycja.z, cel.x, cel.y, cel.z, false);
      if (t === 1) przejscie.trwa = null;
      invalidate();
    }
    // Po bezczynności pierwsza klatka miałaby przyrost liczony w sekundach i obrót przeskoczyłby na koniec.
    kontrolki.update(Math.min(dt, 1 / 30));
    kamera.updateMatrixWorld();
    for (const przesun of most.nakladki) przesun();
  }, -1);
  return null;
}
