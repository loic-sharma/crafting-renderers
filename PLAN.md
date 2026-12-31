# Plan

A public, interactive course that teaches GPU graphics for UI renderers, using WebGPU only and
Flutter's Impeller as the case study.

**Status:** lessons 1, how a GPU draws, 2, first triangle, 3, vertex buffers, 4, uniforms, 5,
coordinates, 6, textures, and 12, stencil-then-cover, are published at
https://loic-sharma.github.io/crafting-renderers/. The course owner has approved lesson 12's format, and
the other lessons should follow it. None of the others has been started.

## Approved decisions

| Topic         | Decision                                                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| Audience      | Public; UI engineers who are new to graphics                                                                |
| Goal          | Teach UI rendering, with Impeller as the case study. Source links serve readers who want to contribute.     |
| Graphics API  | WebGPU and WGSL only. No WebGL, and no engine such as Three.js.                                             |
| Site          | TypeScript, static site, Astro with MDX                                                                     |
| Interactivity | Live WGSL editing in the page                                                                               |
| Math          | Assume rusty. Teach each piece when a lesson first needs it.                                                |
| Length        | 32 lessons of about 45–60 minutes each                                                                      |
| Hosting       | GitHub Pages, published from `main`                                                                         |
| License       | 3-clause BSD, the same terms as Flutter                                                                    |
| Location      | This repository, separate from Flutter                                                                      |

Every lesson goes in this order: the flaw, the idea in plain words, a demo, the details, an exercise, then
Impeller. An exercise can lead with pipeline settings when that is what the lesson teaches. The flaw is
optional, and can be text without a figure. Lesson 1 has none, because nothing comes before it.

Every lesson:

- extends one renderer, a mini Impeller, that grows through the whole course (lessons 1
  and 2 only have a small triangle of their own);
- opens with a flaw left by an earlier lesson, then fixes it, unless that adds nothing;
- has an interactive demo, a WGSL exercise and a "Where this lives in Impeller" link;
- shows a video or image when WebGPU is unavailable.

## Lesson 12: done when

- [x] All three shapes match a Canvas 2D reference under both fill rules, apart from edge pixels
- [x] Overlapping translucent paths blend correctly, with no stencil left over from the previous path
- [x] Demo and exercise work with mouse, touch and keyboard
- [x] The fallback appears when WebGPU is missing
- [x] The page is checked in a real browser with WebGPU, or the gap is reported. Checked in headless
      Chromium with a software GPU. The course owner also ran it locally. For the rest, see
      [Open items](#open-items).
- [x] The course owner approves the lesson format

## Curriculum

### Part 1: GPU foundations

| Lesson             | Covers                                                              |
| ------------------ | ------------------------------------------------------------------- |
| 1. How a GPU draws | CPU vs. GPU, the pipeline, a frame's lifecycle                      |
| 2. First triangle  | Device, pipeline, command encoding; points hard-coded in the shader |
| 3. Vertex buffers  | Sending points and colors to the GPU, interpolation                 |
| 4. Uniforms        | Values shared by a whole draw, memory alignment                     |
| 5. Coordinates     | Matrices, from logical pixels to clip space                         |
| 6. Textures        | Samplers, filtering, using ready-made mipmaps                       |
| 7. Color           | sRGB, premultiplied alpha, source-over                              |

Project: draw colored, transformed, textured rectangles.

### Part 2: Shapes and edges

| Lesson                           | Covers                                                |
| -------------------------------- | ----------------------------------------------------- |
| 8. Rasterization                 | Aliasing and MSAA                                     |
| 9. Signed distance fields (SDFs) | Circles, rounded rects, derivative-based antialiasing |
| 10. Curves                       | Béziers, flattening, Wang's formula                   |
| 11. Convex fills                 | Tessellation, winding, index buffers                  |
| 12. Stencil-then-cover           | Concave fills, nonzero and even-odd rules             |
| 13. Stroke shapes                | Joins and caps                                        |
| 14. Stroke overlaps              | The depth buffer, painting each pixel once, hairlines |

Project: an SVG path viewer.

### Part 3: Painting and compositing

| Lesson                   | Covers                                            |
| ------------------------ | ------------------------------------------------- |
| 15. Gradients            | Tile modes and dithering                          |
| 16. Clipping             | Scissor, then stencil, then depth                 |
| 17. Layers               | Offscreen passes, `saveLayer`, generating mipmaps |
| 18. Porter-Duff blending | Blend modes the hardware can do                   |
| 19. Advanced blends      | Splitting the pass to read what is already drawn  |
| 20. Filters              | Color filters and image filters                   |

Project: a card UI with clips, layers and blends.

### Part 4: Text and effects

| Lesson               | Covers                                                |
| -------------------- | ----------------------------------------------------- |
| 21. Glyph atlas      | Drawing glyphs, packing them, instancing              |
| 22. Sharp text       | Subpixel positioning and scaling                      |
| 23. Gaussian blur    | From naive to production quality                      |
| 24. Fast shadows     | Build the closed-form blur; only show the shadow mesh |
| 25. Backdrop filters | Frosted glass, reusing pass splitting, clip replay    |

Project: a scrolling frosted-glass app screen with text.

### Part 5: Renderer engineering

| Lesson                      | Covers                                                  |
| --------------------------- | ------------------------------------------------------- |
| 26. Architecture            | Display lists, entities, contents, geometry             |
| 27. Pipelines               | Variants, precompilation, shader jank                   |
| 28. Frame resources         | Per-frame buffers, frames in flight, texture reuse      |
| 29. Mobile GPUs             | Tiles, load/store, transient attachments, bandwidth     |
| 30. Profiling and overdraw  | Measuring a frame, finding wasted pixels                |
| 31. Batching and reordering | Fewer draws, opaque shapes front to back                |
| 32. Other designs           | A tour of SDF-first and compute renderers such as Vello |

Capstone: render a Flutter-like UI, then profile and optimize it.

## WebGPU constraints

WebGPU lacks several features Impeller uses. Each workaround can become an exercise.

| Impeller uses                         | In WebGPU                                          | Workaround                                                                       |
| ------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------- |
| Framebuffer fetch for advanced blends | Only an [experimental Chromium extension][fetch] found | Split the pass and sample a copy of the backdrop, as Impeller does without fetch |
| Triangle fans                         | Not available                                      | Triangle lists or strips                                                         |
| Decal sampling                        | Not available                                      | Check texture coordinates in the shader                                          |
| Built-in mipmap generation            | Not available                                      | Render each level from the previous one                                          |
| Transient attachments                 | [Added in Chrome 146][transient]                   | Detect `TRANSIENT_ATTACHMENT` and fall back to a normal attachment               |
| 16-bit shader floats                  | Optional `shader-f16` feature                      | Use `f32` by default                                                             |

Chrome, Safari 26 and Firefox [support WebGPU][support], but that late-2025 article listed gaps on
Linux and Android.

[fetch]: https://dawn.googlesource.com/dawn/+/refs/heads/main/docs/tint/extensions/chromium_experimental_framebuffer_fetch.md
[transient]: https://developer.chrome.com/blog/new-in-webgpu-146
[support]: https://web.dev/blog/webgpu-supported-major-browsers

## Open items

- **Next lesson:** don't start one until the course owner asks. Lesson 7 is the suggested next one. Lesson 6
  ends on the flaw it fixes: its icons have solid backgrounds, because the program ignores alpha and replaces what
  is behind them. All of lesson 6's texels are opaque, and it says nothing yet about premultiplied alpha or sRGB.
  `halve` averages the stored sRGB values, which lesson 7 can revisit. Its exercise is still the reader's own
  program, in `src/lessons/textures/program.ts`. The shared renderer now draws images with `renderImages`, and
  `src/renderer/texture.ts` makes mipmap levels on the CPU. Lesson 17 moves that to the GPU.
- **Index buffers:** lesson 11 teaches them, because a fan's triangles share corners and Impeller's convex
  fills use them. They were too hard as a "go further" task in lesson 3, where a rectangle gains little.
- **Browsers:** lesson 12 works well in Safari on iOS, says the course owner. Still open every lesson in Firefox,
  desktop Safari and on Android. In Safari, check that the cursor lines up
  with the letters in the exercise's editors, since the colored text is a separate copy behind them. In
  lesson 1, check that the enlarged pixels are crisp squares, on iOS too. In lessons 2 to 6, check that a
  typing mistake in the program shows its line number. In lessons 3 and 4, check that the color pickers work.
- **Security warnings:** `npm audit` reports 6 (2 high), all through Astro's dependencies. The only fix it
  offers is an older major version of Astro. The published site is static files, so these affect building
  it, not its readers. Check again when Astro updates.
- **Branch rule:** pull requests with failing checks can still be merged, though they won't be published.
  A rule on `main` that requires `build` and `test` would stop that.
- **Lesson 12's background notes:** they stand in for lessons 7–11. Replace them with links as those lessons
  are written.
- **Public name:** undecided. Ask the course owner when it matters.

## Not yet verified

- The Metal, Vulkan and OpenGL ES backends were only skimmed. Read them before writing lessons 27–29.
- WebGPU facts and browser support came from search summaries and general knowledge. Recheck
  them as each lesson uses them.
- No Impeller code was run. The findings come from reading source.
