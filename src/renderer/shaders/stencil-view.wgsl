// Shows the stencil buffer as colors. Keep these in step with the --stencil-*
// colors in styles/global.css, which the legend uses.

@group(0) @binding(0) var stencil: texture_multisampled_2d<u32>;

const POSITIVE = array(
  vec3f(0.565, 0.761, 1.0),   // +1
  vec3f(0.161, 0.451, 0.878), // +2
  vec3f(0.063, 0.208, 0.518), // +3 and above
);
const NEGATIVE = array(
  vec3f(1.0, 0.710, 0.522),   // -1
  vec3f(0.863, 0.333, 0.094), // -2
  vec3f(0.478, 0.149, 0.024), // -3 and below
);

@vertex
fn vertexMain(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  // One triangle large enough to cover the whole screen.
  return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}

fn colorOf(value: u32) -> vec4f {
  if (value == 0u) {
    return vec4f(0.0);
  }
  // The buffer holds 0 to 255. Reading 255 as -1 shows what wrapping means.
  if (value < 128u) {
    return vec4f(POSITIVE[min(value, 3u) - 1u], 1.0);
  }
  return vec4f(NEGATIVE[min(256u - value, 3u) - 1u], 1.0);
}

@fragment
fn fragmentMain(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  var sum = vec4f(0.0);
  for (var i = 0u; i < 4u; i++) {
    sum += colorOf(textureLoad(stencil, vec2u(pixel.xy), i).r);
  }
  return sum / 4.0;
}
