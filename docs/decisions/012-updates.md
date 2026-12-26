# 012: A quiet notice about new versions, and only the Mac app updates itself

**Choice.** Screen Mapper asks GitHub at most once a day for `latest.json`, a small file in every release. A newer version shows as a line above the projects and a dot on the logo in a project. There is no pop-up, except the answer to "Check for updates…" in the Mac menu, because somebody asked.

The Mac app downloads the update, checks its signature and replaces itself, but only when a person says so, and it restarts only when they say so. Linux and Windows get a link, and Docker the command to run.

**Why.** Without a notice, people stay on the first version they installed. A pop-up interrupts them in the middle of something, and an agent may be at work. The program for Linux and Windows is a single file that people put anywhere, so replacing it while it runs could go wrong in many ways, and a container cannot replace itself.

**Safety.** An update has to be signed with our own key, whose public half is in `tauri.conf.json`. The signature also covers the version, so nobody can offer an old release as a new one. The requests that install and restart take no address or version. Before a new version changes the format of the database, it keeps a copy in `backups/` in the data folder.

**Privacy.** The request says nothing about the person or their maps, but GitHub does see that one was made. There is no switch for it in the settings, because a check changes nothing by itself. Whoever wants no requests at all can start Screen Mapper with `SCREEN_MAPPER_UPDATES=off`. Builds for development never check.

**Cost.** If the private key is lost, installed apps can no longer update themselves, and people have to download the next version by hand. An older version cannot open data that a newer one has changed, so going back means using the backup.
