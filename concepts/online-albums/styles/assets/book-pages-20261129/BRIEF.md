# Four additional spreads for each accepted album

Task: existing30 albums must contain5 unique spreads each. Existing30 originals/full/small are protected as spread01. Add4 new complete PNG spreads per album, pages02-05. This collection excludes the separate5 retro collage albums.

## Ownership

- Root: fabric, IDs first-stitches, striped-summer, threads-of-generations, lucky-loop, lace-sunday (20new accepted).
- project_album_context after UI: garden + travel, IDs good-round-day, sunny-windowsill, summer-pockets, dacha-calendar, summer-herbs, shore-between-pages, train-windows, open-air-morning, linen-suitcase, road-home (40new accepted); then archive20 using root-prepared prompts: photo-reverse, letter-between-years, inventory-of-precious, dark-velvet, family-date-ribbon.
- pinterest_archive_editorial after QA scaffold: childhood + celebrations, IDs paper-weekend, notebook-moments, evening-kite, quiet-denim, yellow-thread, apple-pie-day, our-long-table, celebration-in-folds, warm-evening-guests, together-again.

## Artwork

Read the specific first-spread PNG with view_image before using it as a reference. Source is assets/art-20261129/originals/<album-id>.png. Inspect only relevant existing materials before generating; an unrelated old image must not be inserted simply to meet a count.

Use built-in image_gen only, transparent_background=false. One independent whole3:2 book per call,1536x1024. A new interior of the same book, with identical camera, spine atx768, outer binding/light/table framing. Preserve material identity. Never rotate/crop/repaint source files in Python; technical resize/encoding is allowed. Do not run external generation CLIs/providers.

Every new spread changes macro-composition, number/scale of photographic scenes or montage. Plan a five-page sequence first; do not stamp four identical grids. Keep the original material and restrained ornament. Title is a short legible Russian phrase, wholly on one leaf. Important text and complete heads/hair stay at least60px from the center gutter. New ordinary photographs are rectangular; figurative child collages are explicitly allowed by latest attached reference. No new circular photo masks. Calm everyday expressions, neutral or small closed-lip smile; no toothy staged laughing or ecstatic poses. All people fictional. No voice/audio elements, UI or extraneous slogans. Breathing room matters.

Use the shared camera/reference constraints from prompts/first-stitches.json (text before NEW SPREAD DIRECTION), changing material/scene direction for your book. Do not transfer its blue quilt to other albums. Each reference is the relevant first spread, not the whole library. Where children are cut out, retain a printed-photo appearance and restrained expression rather than a mascot.

## Files and provenance

Save untouched PNG copies to originals/<album-id>--02.png through --05.png. Keep generator-default files. Each worker owns only its assigned filenames and prompts/<album-id>.json. Do not edit shared concepts.js, book-pages.js, assets-manifest.json, prepare_books.py or other workers' metadata.

Per-book prompt file: schemaVersion1, albumId, entries[4]. Each entry has id '<album-id>--02', albumId, page2, title, note, alt, source 'originals/<album-id>--02.png', references [project-relative path of actual input PNG], prompt (exact sent text), tool 'OpenAI built-in imagegen', fictional_people true, accepted true only after viewing the actual output. No absolute personal paths in repository JSON. Keep planned entries accepted=false until reviewed. Same contract for pages03-05.

Root alone runs prepare_books.py. It creates1440x960 full and600x400 small WebP, generated book-pages.js and manifest3. A partial manifest is never final acceptance. Your source PNGs must not change after root preparation without notification and a new build/QA.

## Review

View every new PNG separately, check title/whole-book framing/faces/anatomy/gutter/material. Compare all5 pages of your book on a technical contact sheet in ignored output/album-warm/five-spread-books-20261129/. Correct critical defects through image_gen edits, preserving revisions and exact edit prompt. Hash uniqueness does not establish visual independence.

Provide root a compact acceptance report: assigned IDs, generated/accepted counts, exact filenames, source hashes, actual photo-scene counts, any nonblocking geometry risks and contact-sheet paths. No browserPASS from art review. User approval is not implied by GPT review.
