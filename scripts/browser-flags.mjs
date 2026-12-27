/**
 * Runs WebGPU on the CPU, for headless Chromium on a machine without a GPU.
 * Without the Vulkan flags, drawing to a WebGPU canvas there crashes the GPU process.
 */
export const SOFTWARE_WEBGPU_FLAGS = [
  '--enable-unsafe-webgpu',
  '--enable-features=Vulkan',
  '--use-vulkan=swiftshader',
  '--use-angle=swiftshader',
];
