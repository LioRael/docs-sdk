# Geist Latin subsets

Regenerate these assets from the adjacent original WOFF2 files using FontTools 4.61.1 with WOFF2 support. Both the built-in Site theme and embedded Web consumers use the same font-face definitions in `../fonts.css`.

```sh
for family in Geist Geist-Mono; do
  pyftsubset "$family.woff2" --output-file="$family-Latin.woff2" \
    --flavor=woff2 --layout-features='*' \
    --unicodes='U+0000-00FF,U+2010-2015,U+2018-201F,U+2022,U+2026,U+202F,U+2032-2033,U+2190-2195,U+2212,U+FEFF,U+FFFD'
done
```

When replacing either font, read each WOFF2 file’s Unicode character map (for example, `fc-scan --format '%{charset}\n'`). Set the Latin face range to its actual coverage and the full face range to the full character map minus the Latin coverage. The disjoint ranges let the browser use the system fallback directly for scripts Geist does not contain. Both variants are distributed under the adjacent SIL Open Font License.

## Local fallback metrics

The built-in theme's Geist stack names a local Latin fallback between Geist and the system font. The sizes use the regular Geist and Arial metrics from Next 16.4.6's bundled Capsize table (`next/dist/server/capsize-font-metrics.json`) and its weighting formula in `next/dist/server/font-utils.js`. The width adjustment is `(467 / 1000) / (913 / 2048) = 104.76%`. Geist ascent and descent are 1005 and 295 units per 1000 em. Dividing those proportions by the unrounded width adjustment gives 95.94% and 28.16%. Geist's line-gap override is zero.

The face uses locally installed Arial or its metrically compatible Liberation Sans fallback, with a matching local bold face available at heavier weights. The overrides use the same approximation for both ranges. No fallback font is downloaded. If neither local face is available, the stack continues to the system font. The local face is limited to Latin text and common marks. The Latin faces use `font-display: optional` so a late response does not replace the text already on screen. Other Geist faces use `swap` and have disjoint Unicode ranges.

The smaller Latin subsets reduce the bytes fetched by the browser. The monospace stack uses a locally available Courier New or Liberation Mono fallback, with metrics matched to Geist Mono.

## Sketch heading font

`sketch/Caveat-Latin.woff2` is `files/caveat-latin-wght-normal.woff2` from `@fontsource-variable/caveat` 5.3.1, a variable Latin subset with weights 400 to 700. Its `@font-face` in `../sketch.css` repeats the package's Latin `unicode-range`, so other scripts fall through to the next heading font. The font is distributed under the adjacent SIL Open Font License.
