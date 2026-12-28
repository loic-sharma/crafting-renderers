/** One corner of the lesson's triangle, as WGSL and JavaScript numbers. */
export interface Corner {
  name: string;
  position: [x: string, y: string];
  color: [red: string, green: string, blue: string];
}

/** The triangle in every figure. Positions are in clip space. */
export const CORNERS: Corner[] = [
  { name: 'yellow', position: ['0.0', '0.8'], color: ['1.0', '0.8', '0.2'] },
  { name: 'pink', position: ['-0.8', '-0.8'], color: ['0.9', '0.2', '0.5'] },
  { name: 'blue', position: ['0.8', '-0.8'], color: ['0.2', '0.4', '0.9'] },
];
