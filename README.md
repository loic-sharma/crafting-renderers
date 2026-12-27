# GPU graphics for UI engineers

An interactive course on how UI renderers draw, using WebGPU, with Flutter's Impeller as the case
study. Lesson 11 exists as a prototype of the lesson format. See [PLAN.md](PLAN.md) for the rest.

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # type-checks, then builds to dist/
npm test         # needs Chromium: npx playwright install chromium
```

After changing a figure, retake its fallback image: run `npm run dev`, then
`npm run capture-fallbacks` in another terminal.

## Credits

This course uses [Impeller](https://github.com/flutter/flutter/tree/master/engine/src/flutter/impeller),
Flutter's renderer, as its case study. Thanks to the Flutter authors for building it in the open. This
is not an official Flutter project.

## License

3-clause BSD, the same terms as Flutter. See [LICENSE](LICENSE).
