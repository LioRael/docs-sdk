---
tags: [search]
---

# Search

The first site search loads a small routing index and fetches matching section shards on demand. After a content change, run `docs eval` in CI to check that retrieval still finds the expected sections.
