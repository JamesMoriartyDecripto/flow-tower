# 208 01: a local fallback font for the 3D text

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no `@ts-ignore`; no comments beyond the one-line doc of an exported symbol; change no existing expectation.
Read src/app/theme.ts (`FONTS`), src/app/scene/TextBatch.tsx, src/app/scene/Layer.tsx (its `Text` of drei uses the same troika module), src/types/troika-three-text.d.ts, bin/vite-config.js, e2e/fixtures.ts (`openProject`), e2e/tooltip.spec.ts for the style of a spec.
Reuse: `configureTextBuilder({ defaultFontURL })` of troika-three-text: a text uses its own font first, then the default one for the characters its font lacks, and only then the CDN. The package `@fontsource/dejavu-mono` is already installed; its file is `@fontsource/dejavu-mono/files/dejavu-mono-latin-400-normal.woff` (3322 characters, despite the name). Write no character map and no new font loader.
Verify: `run check`; `finish` with the output and a `Known gaps:` line. The browser test is run by the lead.
Skills: tests

Why (#208): Rajdhani and JetBrains Mono (latin) lack `→ ≥ ≠ ✕ Δ Σ θ` and others. troika then fetches them from cdn.jsdelivr.net: offline they are missing and the page logs `Failed to fetch`.

1. src/app/theme.ts: import the file with `?url` like the other three; export it as `FALLBACK_FONT`, apart from `FONTS`, which the settings use for the interface.
2. src/types/troika-three-text.d.ts: declare `configureTextBuilder(config: { defaultFontURL?: string }): void`.
3. src/app/scene/TextBatch.tsx: call `configureTextBuilder({ defaultFontURL: FALLBACK_FONT })` once at module level, before any text is made. troika ignores it after the first text, so it cannot be in a component.
4. bin/vite-config.js: add `@fontsource/dejavu-mono` to `INSTALLED_ASSET_PACKAGES`, or an installed copy refuses the file.
5. New e2e/symbols-offline.spec.ts, two cases, one for the project whose id starts with `model-benchmark/` (a node label with `≥`) and one for `physics-notes/` (Greek): collect every request to a host other than 127.0.0.1 and abort it with `page.context().route`; open the project with `openProject`; wait until the response of a url that contains `dejavu-mono` has arrived; wait one more second; expect the collected list to be empty.

Files: src/app/theme.ts, src/types/troika-three-text.d.ts, src/app/scene/TextBatch.tsx, bin/vite-config.js, e2e/symbols-offline.spec.ts+
