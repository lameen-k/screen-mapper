# Changelog

What changed for people who use Screen Mapper. Versions follow [semantic versioning](https://semver.org).

## 0.2.0 (2027-01-02)

- An [online demo](https://screenmapper.lameen.co) with the sample app
- The panel on the right can be made wider by dragging its edge, and the screenshot in it grows along. A double-click goes back to the normal width

## 0.1.0 (2026-12-27)

The first version:

- A zoomable map of an app's screens with real screenshots, grouped by feature, with a simplified and a detailed flow to switch between without losing your place
- An MCP server through which a coding agent creates the map, uploads screenshots and keeps both current
- Agents can also get the screenshots back, one, some or all, to look at a screen or use the images elsewhere
- Tours, tips, small sheets and empty or error views kept inside their screen as states: a count on the map, and a way to step through them in play mode
- Several devices per app, side by side comparison, a site map, a path finder and a mode to click through the app
- Editing by hand that a sync never overwrites, with undo and a history of what changed
- Sharing as an image, an offline web page or JSON
- A sample app to look around in, from the first page
- Export a project to one file, with its screenshots and notes, and import it on another computer
- Settings that show where your data is, with a button to open the folder in the Mac app. On a Mac, ⌘, opens them
- Links to the project, its releases and a form to report a problem, in the settings and the Help menu of the Mac app
- Steps to connect 17 coding agents, from Amp to Zed, and any other one that supports MCP over HTTP, with a prompt that can also keep the map up to date
- A sign that connecting an agent worked, and a list of your agents with when each was last active
- A quiet notice when there is a new version. The Mac app updates itself when you say so; other systems get the download or the command
- An advanced setting in the Mac app to keep your data in another folder. Everything is copied and checked first
- A Mac app, one program for Linux and Windows that you use in the browser, and a Docker image for servers
