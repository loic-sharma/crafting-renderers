import type { FillState } from '../../renderer/stencil-state';

/** The exercise as the reader first sees it: it runs, but fills two rectangles. */
export const STARTER_STATE = `// Draw 1: the fan triangles, stencil only.
stencilFront: {
  compare: "always",
  // TODO: what should a front face do?
  passOp: "keep",
},
stencilBack: {
  compare: "always",
  // TODO: what should a back face do?
  passOp: "keep",
},

// Draw 2: the rectangle, painted in color.
cover: {
  // TODO: which pixels should be painted?
  compare: "always",
  // TODO: what does the next path need?
  passOp: "keep",
},
`;

/** Points at the first thing still wrong. Only called when the picture is wrong. */
export function hintFor({ cover, stencilFront, stencilBack }: FillState): string {
  if (cover.compare === 'always') {
    return 'The cover draw paints its whole rectangle. Which stencil values mean “inside”?';
  }
  if (stencilFront.passOp === 'keep' || stencilBack.passOp === 'keep') {
    return 'At least one kind of triangle leaves the stencil unchanged. Front and back faces need to cancel out.';
  }
  if (cover.passOp !== 'replace' && cover.passOp !== 'zero') {
    return 'Look where the shapes overlap. What did the first path leave in the stencil for the second?';
  }
  if (`${stencilFront.passOp}${stencilBack.passOp}`.includes('clamp')) {
    return 'If a back face comes first, clamping stops it at 0 and the subtraction is lost.';
  }
  return 'Step through the demo above and compare what each draw does to the stencil.';
}
