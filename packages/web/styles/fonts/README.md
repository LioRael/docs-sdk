# Geist Latin subsets

Regenerate these assets from the adjacent original WOFF2 files using FontTools 4.61.1 with WOFF2 support. The range matches `geistLatin` in `packages/site/src/adapter-theme.ts`.

```sh
for family in Geist Geist-Mono; do
  pyftsubset "$family.woff2" --output-file="$family-Latin.woff2" \
    --flavor=woff2 --layout-features='*' \
    --unicodes='U+0000-017F,U+0300-036F,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+FEFF,U+FFFD'
done
```

The original fonts cover characters outside the subset. Both variants are distributed under the adjacent SIL Open Font License.
