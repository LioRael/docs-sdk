# Reading benchmark

The fixture builds a complete Fumadocs site and a default Docs Site from the same three documents. The two products receive identical frontmatter, prose, headings and shell commands. Only the filename extensions and framework content roots differ.

## Reproduction

From a built checkout, with Git, Node, npm, Bun and Playwright Chromium available:

```sh
bun install --frozen-lockfile
bun run build:packages
bunx playwright install chromium
node scripts/competitive/reading-setup.mjs
node scripts/competitive/reading.mjs <directory-printed-by-setup>
```

The setup command fetches the official Next minimal starter at a pinned commit and installs its UI, MDX integration and search API. It removes the Google-hosted font request and pins Node declarations for standalone type checking. Docs Site installs workspace tarballs with local overrides for unpublished packages and builds with zero site configuration. Both builds run production commands. The starter uses Next's server. Docs Site serves the generated directory over loopback HTTP. The fixture leaves the results, installations and exact lockfiles in the printed directory. [Official starter](https://github.com/fuma-nama/fumadocs/tree/910b8486cb0ff87ff443e35fd6e604b881698ddb/examples/next-min) · [Fumadocs installation guide](https://www.fumadocs.dev/docs/next/manual-installation)

## Tasks

The driver repeats each task three times at 1280 × 900 and 390 × 844. Each product and viewport starts a fresh Chromium context on every trial. Each task starts on the same corresponding page. The five-second action timeout applies equally to both sites.

| Task      | Successful observable outcome                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Navigate  | From Overview, use the visible navigation to open the Recovery page, opening the mobile menu when needed.                                                    |
| Find      | From Maintenance, open Search, type `retry window` at 80 ms per character, choose a matching result and find the answer “The retry window lasts 45 seconds.” |
| Copy      | Use the code block's copy button. Read the system clipboard in Chromium and check the complete command `relay replay --safe`.                                |
| Permalink | Click a visible link to Replay command, open its resulting URL in another tab, and verify the targeted element is the intended heading.                      |

These tasks exercise accessible roles, controls and observable navigation. The mobile trials use a touch-enabled Chromium viewport. Scripted action times exclude initial page loading and human decision time. The benchmark covers local English-language reading, includes warm package caches, and does not measure screen-reader proficiency, physical-device behavior or subjective visual preference.

## Baseline before the mobile reading fix

On detached Docs SDK commit `8ed6a92`, Fumadocs completed 24 of 24 task attempts. Docs Site completed 21 of 24. All three failures were mobile permalinks. The page displayed the target heading, but the phone layout offered no visible heading link or table-of-contents control. Both sites passed every navigation, clipboard and search attempt. A separate exploratory mixed-version SDK install intermittently lost the beginning of a search typed immediately after opening the dialog. The scored builds used local tarballs for every SDK package.

| Baseline cost                                        | Fumadocs | Docs Site |
| ---------------------------------------------------- | -------: | --------: |
| Cached install, seconds                              |    0.598 |     0.293 |
| Allocated `node_modules`, MiB                        |    545.0 |     135.2 |
| Dependency entries from `bun pm ls --all`            |      263 |       176 |
| Clean production build, seconds                      |    9.895 |     0.712 |
| Non-content starter files including package manifest |       12 |         1 |

Fumadocs ships those files in its starter. Docs Site takes a Markdown directory and the site dependency. Installing unpublished workspace tarballs requires benchmark-only overrides. Installation and build measurements are single runs with populated package download caches. Git fetch, SDK compilation/packing and Chromium installation are outside those timings. The measured machine ran macOS 27.2.1 on an M2 Pro, Node 26.10.0, Bun 1.4.4 and Chromium 159.0.8154.6.

## Results after the mobile fix

At detached commit `b33430b`, each site completed all 24 attempts. Docs Site now exposes a mobile page outline with heading links. All three fresh mobile contexts could open the outline and share the exact heading. The same run measured a 9.734 s Fumadocs build and a 0.944 s Docs Site build. Cache-warm installs took 1.376 s and 0.384 s respectively.

| Product   | Viewport | Navigate |    Find |   Copy | Permalink |
| --------- | -------- | -------: | ------: | -----: | --------: |
| Fumadocs  | 1280 px  |    68 ms | 1195 ms | 105 ms |    222 ms |
| Fumadocs  | 390 px   |   464 ms | 1176 ms |  93 ms |    191 ms |
| Docs Site | 1280 px  |    52 ms | 1103 ms |  98 ms |    208 ms |
| Docs Site | 390 px   |   104 ms | 1087 ms |  88 ms |    175 ms |

Each cell is the median scripted interaction time across three successful attempts. Search includes paced typing of the same query. The install footprint and build measurements favor Docs Site for this small corpus. Task completion alone provides no evidence of a user preference for either reading interface. [Per-trial timings and build receipts](../scripts/competitive/reading-results.json)

## Browser-engine regression

The site regression suite also exercises live search, edition context, browser history, copy and paste, keyboard-only navigation and a 320 CSS pixel viewport. From the checkout, run:

```sh
bunx playwright install chromium firefox webkit
bun run build
bunx playwright test tests/site.spec.ts --browser=all --workers=3
```

On macOS, WebKit uses Option+Tab to include links in tab navigation with default keyboard preferences. Firefox clipboard checks use a native paste into a test field. These tests run on desktop browser engines, including narrow and touch-enabled contexts.

## Facilitated reader session

Use the same production fixtures as the automated comparison. Save the directory printed by setup in `fixture`. Start the sites in separate terminals on the test machine.

```sh
python3 -m http.server 4174 --bind 127.0.0.1 --directory "$fixture/site/dist/site"
```

```sh
cd "$fixture/fumadocs"
./node_modules/.bin/next start --hostname 127.0.0.1 --port 4175
```

The starting pages are `http://127.0.0.1:4174/guide/overview/` and `http://127.0.0.1:4175/docs/overview`. For optional phone testing on a trusted LAN, bind both servers to the computer’s LAN address and use that address on the phone. Browser clipboard access can require HTTPS on a phone. Record an unavailable clipboard as an environment limitation, or serve the fixture over trusted HTTPS before timing copy.

Give each participant the following prompts on each site. Alternate which product goes first across participants. Use a fresh browser session for each product and the same device, text size and input method throughout. Keep the expected answers in the Tasks table with the facilitator. Record the participant's first unaided attempt before offering help.

1. Starting on Overview, find the instructions for recovery after an interruption.
2. Starting on Maintenance, find out how long retries continue.
3. Starting on Recovery, copy the command for resuming the relay. Paste it into a blank local text field.
4. Send yourself to the exact command heading in a fresh tab using a URL you could give another reader.

For a keyboard session, ask the participant to repeat navigation and search without a pointer and dismiss search back to its trigger. For a screen-reader session, let a participant who uses that setup locate the main heading, page outline, search results and selected section with their usual controls. Record the browser, OS, assistive technology, zoom or text scale, and any switch in input method.

| Participant ID | Product and order | Task | Done unaided / with help / abandoned | Seconds | Wrong turns | Reader's own words |
| -------------- | ----------------- | ---- | ------------------------------------ | ------: | ----------: | ------------------ |
|                |                   |      |                                      |         |             |                    |

After both sites, ask which they would choose for reading, which task shaped that choice, and what they found difficult on either site. Keep individual observations alongside totals, report the number of participants, and publish only feedback participants agree to share. No participant responses have been collected for this benchmark.
