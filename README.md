# GPU graphics for UI engineers

An interactive course on how UI renderers draw, using WebGPU, with Flutter's Impeller as the case
study. Lessons 1, 2, 3 and 12 are written so far. See [PLAN.md](PLAN.md) for the rest.

```sh
npm install
npm run dev      # http://localhost:4321/crafting-renderers/
npm run build    # type-checks, then builds to dist/
npm test         # needs Chromium: npx playwright install chromium
```

After changing a figure, retake its fallback image: run `npm run dev`, then
`npm run capture-fallbacks` in another terminal. Add `-- how-a-gpu-draws` to retake only that lesson's.

## Publishing

Every push to `main` that builds and passes the tests is published to
https://loic-sharma.github.io/crafting-renderers/, using `.github/workflows/deploy.yml`. Pull
requests are built and tested too, but not published. This needs **GitHub Actions** set as the source under Settings > Pages.

## Credits

This course uses [Impeller](https://github.com/flutter/flutter/tree/master/engine/src/flutter/impeller),
Flutter's renderer, as its case study. Thanks to the Flutter authors for building it in the open. This
is not an official Flutter project.

## License

3-clause BSD, the same terms as Flutter. See [LICENSE](LICENSE).
