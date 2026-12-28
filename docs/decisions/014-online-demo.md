# 014: The online demo is the real interface, with files instead of a server

**Choice.** The interface can be built as a demo, with the sample app in files and changes turned off. It is also the whole website: a panel beside the map says what Screen Mapper is and how to install it. Each release puts it online. This is an exception to "no hosted website" in [009](009-downloads-for-linux-and-windows.md): the website has the sample app only, never anybody's maps.

**Why.** People want to see a visual tool before they install it. A changed copy of the app in another repository would break with new versions, and a separate page in front of the demo would repeat the README. Here the demo changes together with the app, and the same tests cover it. A shared server would need limits, cleaning and watching, because anyone could upload pictures to it.

**Cost.** New controls that change something have to be disabled in the demo, with `appOnly`. They stay visible, so that people see everything the app can do. The demo cannot show editing or a connected agent. Doing that without a server would mean writing the rules of `crates/core` a second time.
