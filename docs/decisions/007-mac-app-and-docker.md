# 7. A Mac app through Homebrew, and Docker for servers

**Decision.** On a Mac, people install an app: `brew install --cask`, or a download. For Linux and servers there is a Docker image. We do not offer a Homebrew formula that runs the server in the background.

**Why.** A service that is started and stopped with `brew services` is one more thing to understand. An app you open and quit is not. The app and the server program share all their code, so keeping both costs little.

**Consequences.** Releases need an Apple Developer account for signing. Agents can connect only while the app is open; closing its window keeps it in the menu bar.
