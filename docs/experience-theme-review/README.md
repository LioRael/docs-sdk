# Default reading theme review

On December 2, 2026, the reviewer chose the existing UI SDK reading theme after comparing it with an opt-in original design. The [Experience Architecture RFC, §9 and implementation record](https://chatgpt.com/space/page_cf53bf7017b88191958a992c5da01ebd) records the verdict as “用户视觉评审认为原有 UI SDK 同款更好看”. The same record reports a 77-page build, light and dark rendering, keyboard search and narrow-screen navigation with JavaScript disabled.

The candidate stylesheet was `examples/reading-themes/review/style.css` in commit `8f5df713662fd7feec119efa69871f0f4c6d349f`. It supplied an indigo navigation panel, Georgia headings and dedicated light/dark tokens. Inspect that exact source with `git show 8f5df713:examples/reading-themes/review/style.css`. Commit `1b2bd198c832bacf058d3064b3cd54ada1354972` removed the stylesheet after the review. The UI SDK design remains the accepted baseline for upgrades, narrow-screen behavior and accessibility. Any future proposal to replace it has a separate visual approval step. [Hybrid RFC](https://chatgpt.com/space/page_8f2bc59bffc881918da0ee401b046d0d) · [Theme System RFC](https://chatgpt.com/space/page_eebd23d7a0c4819180aee90b9f462d15)

These original Chromium captures show the same Getting started route in the local review project. Desktop is 1440 × 900 and mobile is 390 × 900. The candidate captures predate its removal. The UI SDK captures were taken immediately after the preview returned to the selected design.

| Reviewed design               | Desktop                            | Mobile                           |
| ----------------------------- | ---------------------------------- | -------------------------------- |
| Selected UI SDK reading theme | [Open desktop](ui-sdk-desktop.png) | [Open mobile](ui-sdk-mobile.png) |
| Withdrawn original candidate  | [Open desktop](desktop.png)        | [Open mobile](mobile.png)        |
