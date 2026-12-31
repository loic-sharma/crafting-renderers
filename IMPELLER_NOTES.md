# What Impeller does today

The default renderer is 4x MSAA plus triangles tessellated on the CPU. These findings come from reading
Flutter commit `df2f99c347cf048153998a8066f9884c18d8ab36`. Links are pinned to it so that line numbers
stay valid. No Impeller code was run.

## Easy to get wrong

- **SDF shapes are off by default.** The path for rects, ovals, rounded rects and superellipses sits
  behind [`use_sdfs = false`](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/base/flags.h). Simple solid-color circles use an SDF-style shader
  either way.
- **Clips live in the depth buffer.** Stencil is only a temporary step. A clip writes its depth into the
  excluded pixels, and later draws there fail the depth test until the clip's scope ends.
- **Text is not SDF.** Glyphs are rasterized on the CPU into a bitmap atlas.
- **Compute is unused** in the production 2D path, as far as a source search shows.
- **The raster thread waits for the GPU, but not always for the last frame.** On Vulkan it waits for the
  frame before last, since [two may be in flight](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/renderer/backend/vulkan/swapchain/khr/khr_swapchain_impl_vk.cc#L342-L357).
  On Metal it waits in [`nextDrawable`](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/renderer/backend/metal/surface_mtl.mm#L38-L42) for a free
  image. Lesson 1 simplifies this; lesson 28 should explain it.
- **`FilterQuality.high` is the same as `medium`.** [`ToSamplerDescriptor`](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/display_list/skia_conversions.cc#L24-L46)
  gives both linear filtering with mipmaps. There is no bicubic filter for images.
- **`drawImageRect` can bleed.** The dispatcher [drops the strict constraint](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L725-L741),
  so linear filtering can read half a texel outside `src`. Nine-patch draws do use the strict shader.
- **Opaque draw reordering is not wired up.** `DrawOrderResolver` is referenced only by its own tests.
  Teach it as a general technique.

## Techniques and where to find them

| Area | Technique | Source |
| --- | --- | --- |
| Curves | Wang's formula picks the segment count for flattening | [wangs_formula.h](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/geometry/wangs_formula.h) |
| Convex fills | Triangle strip or fan, drawn directly | [fill_path_geometry.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/geometry/fill_path_geometry.cc) |
| Concave fills | Stencil-then-cover | [color_source_contents.h](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/contents/color_source_contents.h#L125) |
| Strokes | Expanded to strips; the depth test prevents double-blending | [stroke_path_geometry.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/geometry/stroke_path_geometry.cc) |
| Clips | Scissor for pixel-aligned rects, otherwise depth | [clip_contents.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/contents/clip_contents.cc) |
| Shape SDFs | One "uber" shader for several shapes | [uber_sdf_common.glsl](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/shaders/uber_sdf_common.glsl) |
| Blending | Porter-Duff in fixed-function hardware; 15 advanced modes in shaders | [blending.md](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/docs/engine/impeller/docs/blending.md) |
| Gradients | Linear, radial, sweep, conical; dithered in some shaders | [gradients](https://github.com/flutter/flutter/tree/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/shaders/gradients) |
| Gaussian blur | Downsample, then two 1D passes with paired linear samples | [gaussian_blur_filter_contents.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/contents/filters/gaussian_blur_filter_contents.cc#L754) |
| Rounded-rect shadows | Closed-form approximation in one shader | [rrect_blur.frag](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/shaders/rrect_blur.frag) |
| Convex path shadows | Umbra and penumbra mesh | [shadow_path_geometry.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/geometry/shadow_path_geometry.cc) |
| Text | Glyph atlas, skyline packing, quarter-pixel positions | [typographer](https://github.com/flutter/flutter/tree/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/typographer) |
| Layers | Offscreen passes, opacity folding, clear-color folding | [canvas.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/display_list/canvas.cc#L1850) |
| Backdrop reads | End the pass, redraw the backdrop, replay clips (`FlipBackdrop`) | [canvas.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/display_list/canvas.cc#L2589) |
| Pipelines | Defaults built up front, variants per blend and stencil state | [content_context.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/contents/content_context.cc) |
| Stencil modes | The state for each stencil-then-cover draw | [content_context.cc](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/contents/content_context.cc#L459-L501) |

Start with the [display list README](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/display_list/README.md). It explains pass splitting and depth
clipping better than the code does.

## Licensing

Write original WGSL rather than copying Impeller's shaders. If code is adapted, keep its notices: Flutter
is BSD-licensed, and [sdf_functions.glsl](https://github.com/flutter/flutter/blob/df2f99c347cf048153998a8066f9884c18d8ab36/engine/src/flutter/impeller/entity/shaders/sdf_functions.glsl) includes MIT-licensed
code by Inigo Quilez.
