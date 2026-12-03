---
dimensions: { locale: en }
description: "Verify public semantic promises, coverage, revisions and example evidence on the delivered publication."
---

# Validate a documentation release

A documentation release can make three kinds of promises: a public export resolves, the resolved facts agree with an implementation revision, and a target carries the content readers need. Review each with the check that can see it.

| Promise                                          | Inspect                                                                                                          |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| The selected document, section or edition exists | Read it through the pinned Reader or resolve the named module export from an installed consumer.                 |
| A documented fact has a matching revision        | Check the reference's fact pin and use `auditReferenceCoverage` for the selected semantic targets.               |
| A generated section carries the expected facts   | Validate the project's [contracts](/sdk/contracts/) and review the index's provenance.                           |
| An output keeps required content                 | Inspect projection losses and run the `projection-complete` contract.                                            |
| A reader can reach an answer                     | Audit links and published headings and run the [retrieval evaluation](/site/search/#keep-a-regression-question). |
| A change affects only expected documents         | Run `docs impact` against the previous successful build and inspect dependent sections.                          |

## Review a claim

A claim ties authored content to facts whose source or revision can be checked. Use `defineClaim` from the authoring entry when an instruction needs an explicit assertion contract. Attach source evidence and read diagnostics at the referencing section. A matched API name alone establishes no revision relationship.

## Validate the installed delivery

Pack the software and its documentation the same way a consumer receives them. Open the exact artifact inventory from a separate directory, then read one normal export, one edition-specific export and one missing name. Report the software version and inventory revision. Keep recorded states for missing, ambiguous and incompatible resolutions so automation cannot quietly choose the latest plausible answer.
