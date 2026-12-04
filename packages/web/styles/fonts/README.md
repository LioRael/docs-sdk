# Geist Latin subsets

Regenerate these assets from the adjacent original WOFF2 files using FontTools 4.61.1 with WOFF2 support. Both the built-in Site theme and embedded Web consumers use the same font-face definitions in `../fonts.css`.

```sh
for family in Geist Geist-Mono; do
  pyftsubset "$family.woff2" --output-file="$family-Latin.woff2" \
    --flavor=woff2 --layout-features='*' \
    --unicodes='U+0000-017F,U+0300-036F,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+FEFF,U+FFFD'
done
```

When replacing either font, read each WOFF2 file’s Unicode character map (for example, `fc-scan --format '%{charset}\n'`). Set the Latin face range to its actual coverage and the full face range to the full character map minus the Latin coverage. The disjoint ranges let the browser use the system fallback directly for scripts Geist does not contain. Both variants are distributed under the adjacent SIL Open Font License.
