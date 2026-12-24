export type ThemeColors = {
  foreground: number;
  background: number;
  fontFamily: string;
};

const FALLBACK_FOREGROUND = 0x000000;
const FALLBACK_BACKGROUND = 0xffffff;

let colorContext: CanvasRenderingContext2D | null | undefined;

/** Resolves any CSS color (including oklch) to a 0xRRGGBB number via the canvas. */
export function cssColorToNumber(value: string, fallback: number): number {
  if (colorContext === undefined) {
    colorContext = document.createElement('canvas').getContext('2d');
  }
  if (!colorContext || !value) return fallback;
  colorContext.fillStyle = '#000000';
  colorContext.fillStyle = value;
  colorContext.clearRect(0, 0, 1, 1);
  colorContext.fillRect(0, 0, 1, 1);
  const [r, g, b] = colorContext.getImageData(0, 0, 1, 1).data;
  return (r << 16) | (g << 8) | b;
}

export function readThemeColors(element: HTMLElement): ThemeColors {
  const style = getComputedStyle(element);
  return {
    foreground: cssColorToNumber(style.color, FALLBACK_FOREGROUND),
    background: cssColorToNumber(style.getPropertyValue('--background'), FALLBACK_BACKGROUND),
    fontFamily: style.fontFamily,
  };
}
