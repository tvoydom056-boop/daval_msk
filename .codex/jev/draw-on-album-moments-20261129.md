# Draw-on album moments - 29.11.2026

Workspace: repository root; absolute workspace supplied privately to MCP. Task: draw-on-album-moments-20261129.

User request: «Смотри, я хочу, чтобы ты добавил больше вот моментов на то, как вот эта крокозябра рисуется. Звездочки чуть двигаются, рисунки какие-то появляются. Потому что то, что ты добавил, пока этого как-то маловато. Давай побольше». On the blue hero screenshot the user marked the stars on the book, the title underline and the wave below it. The result must be more visible while remaining gentle and finite.

Work stays local in site/unified-work, HEAD 5af1c8e43ac7c8182efcc88456fc01e7bf37e3b4 plus existing untracked/unstaged work. Only GPT/Codex and built-in OpenAI imagegen are allowed. No new branch, commits, push, publication, external profiles or personal browser. The root agent owns implementation and IAB. This document and private review receipts are the reviewer scope; no runtime edits by the plan reviewer.

The new effects are decoration, not text or controls. Three themes, all original artwork and reader pages 5/5/5, local note/TXT, keyboard/focus, mobile zoom, FAQ and no-network-write/no-storage contracts remain. A hero-only clean plate must not replace night01 in albums.js or the reader. Scene coordinates use a common 3:2 frame: SVG viewBox 0 0 1536 1024 maps proportionally onto 1440x960/600x400 WebP without crop mismatch.

## clean-plate

Requirement: preserve materials and functions; make animated stars belong to the night book rather than float over unrelated photos.

Paths: concepts/online-albums/assets/albums/originals, concepts/online-albums/assets/hero, concepts/online-albums/prepare_hero.py, concepts/online-albums/hero-manifest.json. Existing source PNG, album-manifest.json and albums.js are inputs, not replacement targets.

Operations: save a private before snapshot and SHA inventory including untracked files. Inspect the real night01 source. Use built-in OpenAI imagegen for one narrow edit: remove only the selected red/cream stars and selected underline from the night hero artwork, reconstructing matching blue/paper ground while preserving photographs, faces, lettering, collage geometry and untouched details. Keep the generated original PNG as assets/hero/night-clean.png separately from the old original. Encode hero-only night-clean.webp 1440x960 and night-clean-small.webp 600x400 without distortion. Store the exact prompt, reference relative path, generated-source provenance, dimensions, byte sizes and SHA in a relative-path manifest. No new asset may overwrite a reader original or existing derived book page. If a faithful clean plate cannot be produced, keep the original and use an honestly reported limited overlay instead of silently degrading faces or layout.

Observable check: decode new PNG/WebP, verify 3:2 dimensions and hashes, visually compare selected erased regions and all faces/layout against the reference. Verify the previous original/derived media inventory remains byte-identical. Confirm reader data still points at original night01 and all three books retain five entries.

## hero-layers

Requirement: more draw-on handwriting/wave moments, slightly moving stars on the blue book and appearing child drawings in the existing scrapbook direction.

Paths: concepts/online-albums/index.html, concepts/online-albums/styles.css, concepts/online-albums/hero-moments.js, concepts/online-albums/assets/hero. app.js setTheme is the integration point; albums.js/reader art remain unchanged.

Operations: add a clipped, pointer-transparent decorative layer inside the same transformed hero-book-figure as its image. SVG paths, star artwork and anchor positions share viewBox 1536x1024 or its exact percentage equivalent. Night selects the hero clean plate only and restores a matching static composition through red/cream stars, title underline and drawn wave. Sunny/home use their own small pencil/cut-paper paths in clear space outside photographs. Add a few purposeful lower-section draw/reveal details using current art and scoped data attributes. Keep decoration away from faces, text, CTA, focus outlines, FAQ and form fields. Decorative SVG/span/img use aria-hidden, empty alt where applicable, and no pointer events. Provide the full completed static composition by default before enhancement, under reduced motion, with no JS and without WAAPI. Do not hide semantic content. Preserve hero aspect ratio, intrinsic image dimensions, theme switching and ordinary page flow. Add the real HTML button «Повторить рисунок» with data-replay-moment for explicit finite replay; show it only when enhancement is available and disable it under reduced motion without changing focus.

Observable check: inspect all three themes at 1440/375 plus intermediate/narrow viewports. Overlay coordinates stay aligned under scale and existing CSS rotations, with no overflow, duplicate stars, visible erasure scars or faces/text covered. Validate relative asset URLs, tab order, button label/focus and no-JS/reduced static completeness. A static final frame must still be a coherent composition rather than an empty clean plate.

## finite-controller

Requirement: visibly richer but gentle finite motion, accessible stop behavior and preserved reader/form interaction.

Paths: concepts/online-albums/app.js, concepts/online-albums/hero-moments.js, concepts/online-albums/styles.css. A single controller in hero-moments.js replaces setupSpriteMotion. The root owns HTML/CSS/app integration and asset preparation; the motion agent owns the module, and the QA agent owns check.mjs after the contract is frozen.

Operations: choreograph short scene phases using SVG stroke draw-on, reveal and small individual rotate/translate gestures over the static CSS transform. Each new scene completes in 2-4 seconds; preserve the existing 1100ms/2px/0.9-degree sway as a smaller gesture. Use a shared coordinator/budget for new scene children and existing sprite sway, at most three simultaneously moving objects globally and at most two legacy sways; hero has priority and lower scenes do not pile up with it. A short priority queue may retain only still-visible, still-eligible work; do not accumulate repeat triggers, and clear pending work on every stop condition. Trigger once on meaningful visible entry (IntersectionObserver >=25%), on a real theme change while visible, explicit replay, or fine-pointer hover after a 5-second cooldown. Avoid duplicate first-entry/theme starts, accidental replays on pointer movement, stale work from rapidly changed themes and queued surprises. Track animations/timers and remove them on completion or cancellation; attach rejection handling immediately to each WAAPI finished promise. Cancel and settle to the complete static final state immediately for offscreen, hidden document, reduced-motion changes and reader opening. An explicit reader-open signal stops already running scenes; checking reader.open only before starting is insufficient. Resume only through a new valid trigger. If an animation API is unavailable, keep the full still and hide unavailable replay behavior. Do not animate photographs/faces, alter reader art or loop indefinitely. A continuous-motion pause control is unnecessary because no scene exceeds four seconds or auto-repeats.

Observable check: runtime instrumentation verifies actual WAAPI properties/duration/iterations, total concurrency <=3, visible entry and replay/theme/hover cooldowns. Capture beginning/middle/final states, including a nonzero draw progress and final disappearance of active effects. Rapid theme changes cannot leave stale stars/dashes. During active motion test offscreen, reduced toggle, hidden event (state exact verification limit) and actual reader opening; each cancels and restores a complete still without unhandledrejection, lost CSS transform or focus movement. Confirm reader 1-5, keyboard, zoom and note draft/TXT remain functional.

## verify-and-show

Requirement: current-version verification, preserved originals/functions, local-only result shown in IAB through Codex.

Paths: concepts/online-albums/qa/check.mjs, concepts/online-albums/qa/RESULTS.md, concepts/online-albums/qa/TASTE.md, concepts/online-albums/README.md, HANDOFF.md, HANDOFF_HISTORY.md. Review scope includes all task additions and untracked/unstaged changes against the private before snapshot, not only base...HEAD.

Operations: freeze and hash runtime/media before executing a fresh full native QA on the current version. Keep all existing 37 groups meaningful and add coverage for the new hero/lower scenes and clean plate. Test landing at 1440/1024/820/768/390/375/320 and the actual IAB viewport; all three themes and all fifteen reader pages on desktop/phone, mobile two-leaf zoom without changing the counter, direct paging and keyboard boundaries, Escape/focus return, nav/skip/FAQ, note validation/draft preservation/real TXT download, no-JS and reduced motion. Verify no console/resource errors, unhandledrejection, network writes or browser storage. Existing motion tests should be extended for the new finite choreography/cap, not disabled to obtain PASS. Verify new manifests/assets and every old source SHA after the run. Record exact code hashes, commands, metrics and limitations, including any controlled hidden event rather than a native OS switch. Inspect all motion phase frames at 1440/375 for all three themes, and obtain independent GPT/Codex code/visual review. If runtime changes after tests, rerun affected full QA before final claims. Update current docs and archive prior state without relabelling historical PASS.

Observable check: completed fresh report has no unexplained FAIL or masked regression, all fifteen pages stay intact, every intended visual moment is actually visible and returns to its final still, old assets match the before inventory and new hero assets match their manifest. Root opens/reloads the final local result in the right-side IAB and demonstrates three themes and finite replay, without personal Chrome. Confirm site/unified-work and unchanged HEAD/main; report what was verified and any unresolved limits. No push/deploy/new branch.

## Execution result

qa-8 passed all 40 checks with 61 unchanged source hashes and 81 PNG. Runtime SHA ce10e96cd9ebabbaba5696c69546666e268c18ad0ada234448f556f535a9aabd; QA SHA 42d7a057d639db501794e3566f7037a5eadf055996e450728a364e3b8e445750. Independent GPT source and final six-frame visual review found no remaining defects.

Concurrent stitched-UI work changed the live HTML/reader CSS during qa-6. It was preserved. The final audit and right-side IAB use an isolated local preview whose 61 fixtures exactly match the animation version before those external edits. PASS does not cover the later stitched UI. See [scoped report](../../concepts/online-albums/qa/DRAW-ON-RESULTS-20261129.md). Source branch/HEAD unchanged; no publication or new branch.

Codex Jev requirements were supported but the aggregate verdict remained inconclusive. Outline/detail/finalize were not completed and formal plan approval is not claimed; the executed QA and independent reviews are separate evidence.
