import { FIRST_WGSL } from './program';

/** The set-up half of the lesson's program, for figures that already have a device. */
export function createTrianglePipeline(
  device: GPUDevice,
  format: GPUTextureFormat,
  code = FIRST_WGSL,
): GPURenderPipeline {
  const module = device.createShaderModule({ code });
  return device.createRenderPipeline({
    layout: 'auto',
    vertex: { module },
    fragment: { module, targets: [{ format }] },
  });
}

/** The per-frame half. Without a pipeline, it only clears. */
export function drawFrame(
  device: GPUDevice,
  target: GPUTexture,
  background: GPUColor,
  pipeline?: GPURenderPipeline,
): void {
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [
      { view: target.createView(), clearValue: background, loadOp: 'clear', storeOp: 'store' },
    ],
  });
  if (pipeline) {
    pass.setPipeline(pipeline);
    pass.draw(3);
  }
  pass.end();
  device.queue.submit([encoder.finish()]);
}
