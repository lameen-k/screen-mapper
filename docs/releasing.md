# Releasing

1. Set the new version in `Cargo.toml` under `[workspace.package]`, run `cargo check`, and in `CHANGELOG.md` rename Unreleased to the version and date. Merge that.
2. Tag it and push the tag: `git tag v0.1.0 && git push origin v0.1.0`. The [release workflow](../.github/workflows/release.yml) builds the Mac app, the programs for Linux and Windows, and the Docker image.
3. Open the draft release on GitHub. Download the Mac app and try it on a Mac that has not run Screen Mapper before. Then publish.
4. Update the version and `sha256` of the cask in `lameen-k/homebrew-tap`. The checksum is in `checksums.txt`, attached to the release.

The first time, also:

- Make the repository public before you publish the release. Nobody else can download from a private one.
- Make the `screen-mapper` package public in the GitHub package settings.
- Create the public repository `lameen-k/homebrew-tap` with the cask below.
- Try every install command in the README, then remove the note above them.

## Signing the Mac app

macOS blocks downloaded apps that Apple has not checked. The workflow signs and notarizes the app when these repository secrets exist (Settings, Secrets and variables, Actions). Without them it still builds, but the app is not fit to publish.

| Secret | What it is |
|---|---|
| `APPLE_CERTIFICATE` | A "Developer ID Application" certificate exported as `.p12`, then `base64 -i certificate.p12` |
| `APPLE_CERTIFICATE_PASSWORD` | The password chosen for that export |
| `APPLE_SIGNING_IDENTITY` | The certificate's name: `Developer ID Application: Name (TEAMID)` |
| `APPLE_ID` | The email address of the Apple account |
| `APPLE_PASSWORD` | An app-specific password from account.apple.com, not the account's own |
| `APPLE_TEAM_ID` | The ten characters in the brackets above |

## The Homebrew cask

`Casks/screen-mapper.rb` in the tap:

```ruby
cask "screen-mapper" do
  version "0.1.0"
  sha256 "from checksums.txt"

  url "https://github.com/lameen-k/screen-mapper/releases/download/v#{version}/Screen-Mapper.dmg"
  name "Screen Mapper"
  desc "Map of a mobile app's screens and navigation"
  homepage "https://github.com/lameen-k/screen-mapper"

  app "Screen Mapper.app"

  uninstall quit: "dev.screenmapper.desktop"
  zap trash: "~/Library/Application Support/screen-mapper"
end
```
