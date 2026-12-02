# LazyCanvas documentation site

The site at the heart of the LazyCanvas docs: guides, live examples and the generated API reference. It is a [Next.js](https://nextjs.org) app built on [Magic Docs](https://once-ui.com/products/magic-docs) by Once UI (CC BY-NC 4.0, see [LICENSE](./LICENSE)).

## Layout

| Path | What it is |
| --- | --- |
| `src/content/docs/*.mdx` | The hand-written guides. Order is set in `src/content/docs/meta.json`. |
| `src/content/reference/` | The API reference. **Generated** and git-ignored — see below. |
| `src/examples/*.tsx` | Live examples. Each is a client component built on `@nmmty/adapter-react`. |
| `src/product/Example.tsx` | The `<Example name="…" />` MDX component: renders an example next to its own source. |
| `src/resources/once-ui.config.js` | Site name, metadata, theme, fonts. |
| `src/resources/icons.ts`, `once-ui.d.ts` | Icons added on top of Once UI's built-in set (register in both). |

## Working on it

From the repository root:

```bash
pnpm install
pnpm build                                   # the examples import the built packages
pnpm --filter @nmmty/lazycanvas docgen       # generate the API reference
pnpm docs:dev                                # http://localhost:3000
```

`pnpm docs:build` runs all of the above and produces a production build.

### Adding a guide

Create `src/content/docs/<slug>.mdx` with this front matter and add the slug to `meta.json`:

```mdx
---
title: "Title"
summary: "One sentence for search results and link previews."
updatedAt: "2026-10-09T12:00:00.000Z"
navIcon: "learn"
---
```

### Adding a live example

1. Create `src/examples/<name>.tsx`: a `"use client"` component that renders a `<Scene>` (import it from `./kit`, see below).
2. Register it by running the generator or adding it to `src/examples/index.ts`.
3. Use it in a guide with `<Example name="<name>" caption="…" />`. The code shown on the page is the file itself, so it cannot drift from what runs. The code is always shown under the example (a long one scrolls inside its box). `hideCode` shows only the result, and `noReplay` leaves out the replay button of an animated example.

Things to know:

- **`./kit` has the `Scene` for the examples.** It is the `<Scene>` of `@nmmty/adapter-react` drawn at the pixel ratio of the screen (the canvas is twice as big and everything in it is scaled), so that a canvas is sharp on a high-density display. The page shows it as `<Scene>` from the package: `Example.tsx` rewrites the import. Percentages are of the canvas, so an example that uses them passes `pixelRatio={1}` (that prop is also left out of the shown code).
- **`./ui` has the sliders, buttons and text box** (`Range`, `Choice`, `Action`, `TextInput`, `Controls`); a `Controls` row is a name on the left and the control on the right, so the sliders of one example line up. The page shows an import of it as a comment, because it is not part of LazyCanvas.
- **Draw with a single root `Group` and leaf layers.** A `Group` takes part in the layout of its parent, so several of them in a plain root stack up. Your own React components inside `<Scene>` are not drawn: use plain functions that return layers.
- **Canvases shrink with their box** (`.lc-live canvas { max-width: 100%; height: auto }`), so an example should look right at 390 px as well as 1280 px. Check it in the browser at both, with the sliders at their ends.
- **MDX here does not run `{…}` expressions** (`blockJS`): `<Example replay={false} />` does nothing. Use string or bare attributes.
- **Style:** flat colours, one accent (`#3b82f6`), neutral greys (`#18181b`, `#27272a`, `#a1a1aa`). No gradients unless the page is about gradients.

## Notes on Once UI 2

- `CodeBlock` is imported from `@once-ui-system/core/code` (it needs `prismjs`), and Once UI needs Next.js 15.5 or newer.
- Use Once UI components rather than raw HTML tags (`Column`/`Row`, `Text`, `Input`, `Select`, `Slider`, `Table`, `SmartLink`, …). The two exceptions are the `<head>` script in `layout.tsx` and the Open Graph image route, which is rendered by Satori and takes plain elements.
- `Select` (2.0.0) reopens itself right after a choice: closing the dropdown restores focus to the trigger, whose `onFocus` opens it again. The examples use `ToggleButton` rows instead; check the Select again before using it on the site.
- Fonts: Once UI's `tokens.css` declares `:root { --font-body: var(--font-body) }`, a self-reference that is invalid and leaves the font variables empty. Everything that inherits `html { font-family: var(--font-body) }` (lists, table cells, links) then falls back to Times. So `next/font` variables are named `--next-font-*` (`once-ui.config.js`) and `custom.css` maps them onto `--font-*` with `html:root`, which beats `:root` whatever the stylesheet order.

## Deployment

`vercel.json` in the repository root builds with `pnpm docs:build`. Set `NEXT_PUBLIC_SITE_URL` to the public address of the site; on Vercel the production domain is picked up automatically.

## License

The Magic Docs template is distributed under CC BY-NC 4.0 (attribution required, non-commercial). The LazyCanvas content — guides, examples — is MIT like the rest of the repository.
