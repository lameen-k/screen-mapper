# The online demo

The demo is Screen Mapper's own interface with the sample app, as a folder of plain files. It has no server, so there is nothing to keep running and nobody's data to look after.

```sh
pnpm demo:build     # makes ui/dist-demo
```

`scripts/build-demo.mjs` builds the interface in demo mode, starts a server with the sample app, and saves its answers and screenshots as files. The settings are those of the Mac app, with a made-up data folder, and "Report a problem" says that it was the online demo. The folder works at any address, also in a folder of a website.

What is different is in `ui/src/demo`:

- `server.ts` answers in place of the server, from the files. It refuses changes, except moving screens, which lasts until the page is loaded again.
- Addresses come after a `#`, because a plain web host only knows files. Without one, the map of the sample app opens.
- Every page, menu and dialog of the app is there. Controls that change something are shown, but disabled. **Give new ones `{...appOnly}`.** `EditableInApp` does the same for a group of fields.
- The steps to connect an agent have the address of an installed app.
- `AboutPanel` says what Screen Mapper is and how to install it. The "Install" button in the header opens and closes it, and the browser remembers which. On a phone it is below the map.
- `demo.css` arranges the demo for a phone.

`isDemo` is known when the interface is built, so none of this ends up in the app. `ui/e2e/demo.spec.ts` tests the built demo as part of `pnpm e2e`.

## The website

The demo is the whole website, at https://screenmapper.lameen.co. The [website workflow](../.github/workflows/website.yml) builds it and puts it on GitHub Pages when a release is published. Start the workflow by hand to change the website without a release.

This needs, once: GitHub Pages with "GitHub Actions" as its source and the address above, the tags `v*` allowed to deploy in the `github-pages` environment, and a DNS record `CNAME screenmapper lameen-k.github.io`.
