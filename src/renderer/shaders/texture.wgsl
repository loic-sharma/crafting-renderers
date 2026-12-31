struct Draw {
  transform: mat4x4f, // From the rectangle's own coordinates to clip space.
  color: vec4f, // Not used here: the color comes from the image.
}

@group(0) @binding(0) var<uniform> draw: Draw;
@group(1) @binding(0) var imageSampler: sampler;
@group(1) @binding(1) var image: texture_2d<f32>; // Premultiplied by its alpha.

struct Corner {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f, // From 0 to 1 across the image.
}

@vertex
fn vertexMain(
  @location(0) position: vec2f,
  @location(1) uv: vec2f,
) -> Corner {
  return Corner(draw.transform * vec4f(position, 0.0, 1.0), uv);
}

@fragment
fn fragmentMain(@location(0) uv: vec2f) -> @location(0) vec4f {
  return textureSample(image, imageSampler, uv);
}
