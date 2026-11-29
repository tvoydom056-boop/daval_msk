# Project source preservation - 2026-11-29

This inventory preserves project generations, drafts, source variants and provenance before removal of three separately verified duplicate checkouts.

- Generated binary originals outside embedded repositories remain at their original project paths. Git records those individual ignored paths explicitly.
- Unique binary material from embedded repositories is copied into this archive without Git internals.
- Text is archived as cleaned copies: local machine paths are replaced with markers and long dashes are normalized to a simple hyphen. Original local text is preserved.
- User reference images stay local. Cleaned provenance metadata can record their relative identifiers without publishing the images.
- `manifest.json` maps each source to its Git path and records original/published SHA-256 values. Duplicate aliases point to retained content.
- Repeated ZIP packaging, dependencies, model caches and operational logs are excluded. Existing tracked packs remain available.

This is a preservation snapshot. Archived scripts, old interface versions and earlier QA reports are historical material; this operation does not establish that they currently run or pass browser checks. No website deployment is performed.

The base manifest is pinned to its immutable `content_commit`. Generated files can receive later versions at the same paths; read their earlier bytes at that commit. New material captured during upload is recorded under `updates/`.
