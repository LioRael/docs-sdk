# Versions and languages

## Translations

Put the French translation of a page in its `@locale=fr` folder. Keep the same document ID in both languages.

## Review

Run `docs derivations --context '{"locale":"fr"}'` to find missing or stale translations when the locale dimension declares a derivation policy. Review the reported source, verify the French edition, and use `docs derivations plan` followed by `docs derivations confirm` to record the review.
