import type { FillRule } from './path';

export interface FillState {
  stencilFront: GPUStencilFaceState;
  stencilBack: GPUStencilFaceState;
  cover: GPUStencilFaceState;
}

/** The stencil reference is 0 for every draw, so `replace` means "write 0". */
export const STENCIL_REFERENCE = 0;

const cover: GPUStencilFaceState = {
  compare: 'not-equal',
  passOp: 'replace',
  failOp: 'keep',
};

const evenOdd: GPUStencilFaceState = {
  compare: 'equal',
  passOp: 'increment-wrap',
  failOp: 'decrement-wrap',
};

export const FILL_STATES: Record<FillRule, FillState> = {
  nonzero: {
    stencilFront: { compare: 'always', passOp: 'increment-wrap', failOp: 'keep' },
    stencilBack: { compare: 'always', passOp: 'decrement-wrap', failOp: 'keep' },
    cover,
  },
  evenodd: { stencilFront: evenOdd, stencilBack: evenOdd, cover },
};
