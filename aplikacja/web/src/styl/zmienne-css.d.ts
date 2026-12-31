export type ZmiennaCss = `--${string}`;

declare module 'react' {
  interface CSSProperties {
    [zmienna: ZmiennaCss]: string | number | undefined;
  }
}
