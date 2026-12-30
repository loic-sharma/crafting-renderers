struct Draw {
  transform: mat4x4f, // Used by the vertex shader.
  color: vec4f, // Premultiplied by its alpha.
}

@group(0) @binding(0) var<uniform> draw: Draw;

@fragment
fn fragmentMain(
  @builtin(position) pixel: vec4f,
) -> @location(0) vec4f {
  return draw.color;
}
