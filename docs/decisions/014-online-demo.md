# 014: The online demo is the real interface, with files instead of a server

**Choice.** The interface can be built as a demo, with the sample app in files and changes turned off. Each release includes it, and a website in its own repository shows it as it is. This is an exception to "no hosted website" in [009](009-downloads-for-linux-and-windows.md): the website has the sample app only, never anybody's maps.

**Why.** People want to see a visual tool before they install it. A changed copy of the app in another repository would break with new versions. Here the demo changes together with the app, and the same tests cover it. A shared server would need limits, cleaning and watching, because anyone could upload pictures to it.

**Cost.** New controls that change something have to be left out of the demo, with `AppOnly`. The demo cannot show editing or a connected agent. Doing that without a server would mean writing the rules of `crates/core` a second time.
