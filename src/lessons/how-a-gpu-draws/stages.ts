export interface Stage {
  /** What the list beside the image calls it. */
  label: string;
  /** For the CPU's stages, whether `label` is code. */
  code?: boolean;
  /** For the GPU's stages, whether the reader writes a program for it. */
  yours?: boolean;
}

export const CPU_STAGES: Stage[] = [
  { label: 'beginRenderPass(…)', code: true },
  { label: 'setPipeline(…)', code: true },
  { label: 'draw(3)', code: true },
  { label: 'submit(…)', code: true },
];

export const GPU_STAGES: Stage[] = [
  { label: 'Clear' },
  { label: 'Vertex shader', yours: true },
  { label: 'Rasterizer' },
  { label: 'Fragment shader', yours: true },
  { label: 'Show' },
];

/** The demo's steps. Step 0 comes before anything has happened. */
export const STEP = {
  start: 0,
  begin: 1,
  pipeline: 2,
  draw: 3,
  submit: 4,
  clear: 5,
  vertex: 6,
  rasterize: 7,
  fragment: 8,
  show: 9,
} as const;
