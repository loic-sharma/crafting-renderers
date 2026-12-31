import { HOUSE_SIZE } from './house';

/** Width of the demo's canvases, in real pixels. */
export const PIXELS = 72;
/** How wide the picture can be on them. */
export const SMALLEST = 4;
export const LARGEST = 72;
export const START = 40;

/** How many texels lie between two neighboring pixels, and the level where that would be one. */
export function levelFor(width: number): { ratio: number; level: number } {
  const ratio = HOUSE_SIZE / width;
  return { ratio, level: Math.max(Math.log2(ratio), 0) };
}

/** Says which levels a sampler with linear mipmap filtering mixes. */
export function describe(width: number): { used: number[]; text: string } {
  const { ratio, level } = levelFor(width);
  const [low, high] = [Math.floor(level), Math.ceil(level)];
  const texels = `From one pixel to the next, the image moves on by ${Number(ratio.toFixed(1))} texels`;
  if (low === high) {
    return { used: [low], text: `${texels}. In level ${low}, that’s exactly 1 texel, so the GPU reads that level.` };
  }
  const share = Math.round((level - low) * 100);
  return {
    used: [low, high],
    text: `${texels}. That’s between levels ${low} and ${high}, so the GPU mixes ${100 - share}% of level ${low} and ${share}% of level ${high}.`,
  };
}
