/** An image as rows of texels, four bytes each: red, green, blue and alpha, premultiplied. */
export interface Texels {
  width: number;
  height: number;
  data: Uint8Array<ArrayBuffer>;
}

/** Makes a square image half as wide and high. Each new texel is the average of four. */
export function halve({ width: size, data }: Texels): Texels {
  const half = size / 2;
  const result = new Uint8Array(half * half * 4);
  for (let i = 0; i < result.length; i++) {
    const channel = i % 4;
    const x = ((i - channel) / 4) % half;
    const y = Math.floor(i / 4 / half);
    const at = (y * 2 * size + x * 2) * 4 + channel;
    const sum = data[at]! + data[at + 4]! + data[at + size * 4]! + data[at + size * 4 + 4]!;
    result[i] = Math.round(sum / 4);
  }
  return { width: half, height: half, data: result };
}

/** Every mipmap level of a square image whose width is a power of two, down to one texel. */
export function mipLevels(image: Texels): Texels[] {
  const levels = [image];
  while (levels.at(-1)!.width > 1) levels.push(halve(levels.at(-1)!));
  return levels;
}

/** Copies an image to the GPU, with one mipmap level for each entry of `levels`. */
export function uploadTexture(device: GPUDevice, levels: Texels[]): GPUTexture {
  const { width, height } = levels[0]!;
  const texture = device.createTexture({
    size: [width, height],
    format: 'rgba8unorm',
    mipLevelCount: levels.length,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  levels.forEach((level, mipLevel) =>
    device.queue.writeTexture(
      { texture, mipLevel },
      level.data,
      { bytesPerRow: level.width * 4 },
      [level.width, level.height],
    ),
  );
  return texture;
}
