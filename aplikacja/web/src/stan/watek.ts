export const zNaszegoWatku =
  <Wiadomosc>(odbierz: (wiadomosc: Wiadomosc) => void) =>
  ({ data }: MessageEvent<Wiadomosc>): void =>
    odbierz(data);
