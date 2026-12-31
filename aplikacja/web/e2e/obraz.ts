import type { Page } from '@playwright/test';

export const zajetaCzescObrazu = (page: Page, png: string): Promise<number> => page.evaluate(async (obraz) => {
  const mapa = await createImageBitmap(await (await fetch(`data:image/png;base64,${obraz}`)).blob());
  const pedzel = new OffscreenCanvas(mapa.width, mapa.height).getContext('2d')!;
  pedzel.drawImage(mapa, 0, 0);
  const { data } = pedzel.getImageData(0, 0, mapa.width, mapa.height);
  const TLO = 245;
  let ciemniejsze = 0;

  for (let i = 0; i < data.length; i += 4) if (Math.min(data[i]!, data[i + 1]!, data[i + 2]!) < TLO) ciemniejsze++;

  return ciemniejsze / (mapa.width * mapa.height);
}, png);
