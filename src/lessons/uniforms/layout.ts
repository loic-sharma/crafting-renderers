/** How WGSL places the types that the explorer offers, in bytes. */
export const TYPES = {
  f32: { size: 4, align: 4 },
  vec2f: { size: 8, align: 8 },
  vec3f: { size: 12, align: 16 },
  vec4f: { size: 16, align: 16 },
} as const;
export type FieldType = keyof typeof TYPES;

export interface Layout {
  /** The byte that each field starts at. */
  offsets: number[];
  /** The struct's size in bytes, with the padding at its end. */
  size: number;
}

const roundUp = (value: number, step: number) => Math.ceil(value / step) * step;

/** Places a struct's fields one after another, by WGSL's rules. */
export function layoutOf(fields: FieldType[]): Layout {
  let end = 0;
  const offsets = fields.map((type) => {
    const offset = roundUp(end, TYPES[type].align);
    end = offset + TYPES[type].size;
    return offset;
  });
  return { offsets, size: roundUp(end, Math.max(...fields.map((type) => TYPES[type].align))) };
}

/** What the explorer starts with. */
export const START: FieldType[] = ['vec2f', 'vec4f', 'f32'];

const nameOf = (field: number) => 'abc'[field]!;

export interface Cell {
  /** The name of the field that fills these 4 bytes, or "padding". */
  field: string;
  text: string;
}

/** The struct's memory, 4 bytes to a cell and 4 cells to a row. The last row can be shorter. */
export function rowsOf(fields: FieldType[]): Cell[][] {
  const { offsets, size } = layoutOf(fields);
  const cells = Array.from({ length: size / 4 }, (): Cell => ({ field: 'padding', text: '' }));
  fields.forEach((type, i) => {
    const count = TYPES[type].size / 4;
    for (let k = 0; k < count; k++) {
      const text = count === 1 ? nameOf(i) : `${nameOf(i)}.${'xyzw'[k]}`;
      cells[offsets[i]! / 4 + k] = { field: nameOf(i), text };
    }
  });
  return Array.from({ length: Math.ceil(cells.length / 4) }, (_, row) =>
    cells.slice(row * 4, row * 4 + 4),
  );
}

export function describeLayout(fields: FieldType[]): string {
  const { offsets, size } = layoutOf(fields);
  const padding = size - fields.reduce((sum, type) => sum + TYPES[type].size, 0);
  const starts = offsets.map((offset, i) => `${nameOf(i)} starts at byte ${offset}`).join(', ');
  return `${starts}. The struct takes ${size} bytes${padding ? `, and ${padding} of them are padding` : ', with no padding'}.`;
}
