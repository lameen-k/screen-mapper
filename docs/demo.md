# The online demo

The demo is Screen Mapper's own interface with the sample app, as a folder of plain files. It has no server, so there is nothing to keep running and nobody's data to look after.

```sh
pnpm demo:build     # makes ui/dist-demo
```

`scripts/build-demo.mjs` builds the interface in demo mode, starts a server with the sample app, and saves its answers and screenshots as files. The folder works at any address, also in a folder of a website.

What is different is in `ui/src/demo`:

- `server.ts` answers in place of the server, from the files. It refuses changes, except moving screens, which lasts until the page is loaded again.
- Addresses come after a `#`, because a plain web host only knows files.
- `AppOnly` leaves out controls that change something. **Put new ones inside it.** `EditableInApp` shows fields without letting people change them.
- `AboutPanel` says what Screen Mapper is and how to install it. The "Install" button in the header opens and closes it, and the browser remembers which. On a phone it is below the map.
- `demo.css` arranges the demo for a phone.

`isDemo` is known when the interface is built, so none of this ends up in the app. `ui/e2e/demo.spec.ts` tests the built demo as part of `pnpm e2e`.

## The website

The demo is the whole website, at https://screenmapper.lameen.co. The [website workflow](../.github/workflows/website.yml) builds it and puts it on GitHub Pages when a release is published. Start the workflow by hand to change the website without a release.

This needs, once: GitHub Pages with "GitHub Actions" as its source and the address above, the tags `v*` allowed to deploy in the `github-pages` environment, and a DNS record `CNAME screenmapper lameen-k.github.io`.
