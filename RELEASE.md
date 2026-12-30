# Release process (manual)

There is no CI release pipeline. Every release — including Windows-only alphas — is built and published
by hand, from a Windows machine, following the steps below. This is the process the `v0.1.0-alpha.1`
release actually followed; keep it up to date if the process changes.

## Prerequisites

- Windows machine (NSIS packaging only works from Windows; see `package.json`'s `build.win` target).
- `pnpm toolchain:fetch` has been run for Windows at some point (it also runs automatically via
  `postinstall` on `pnpm install`) — see `TOOLCHAIN.md` for what that downloads and why it must be redone
  per OS/arch being packaged.
- Logged in to GitHub CLI as the account that should own the release: `gh auth status`.
- Clean working tree on `main`, up to date with `origin/main`. If the release includes work from a feature
  branch, merge that branch into `main` first (see "Branching" below) — releases are always built from a
  commit on `main`, never from a feature branch.

## Branching

Releases are cut from `main`. If the change set to release lives on a feature branch:

1. Confirm the branch has no unmerged divergence from `main` that needs a PR/review — check with
   `git log origin/main..<branch>` (commits only on the branch) and `git log <branch>..origin/main`
   (commits only on `main`; if this is non-empty, rebase or merge `main` into the branch first and re-test).
2. Merge (or fast-forward) the branch into `main` and push.

## Steps

1. **Decide the version number.** `package.json`'s `version` is the single source of truth
   (semantic versioning — `<Major>.<Minor>.<Patch>`, with `-alpha.N` / `-beta.N` pre-release suffixes while
   the project is pre-1.0). Bump it in `package.json`.

   The in-app updater moves installs up through `alpha` → `beta` → `rc` → release, and never back. `rc`
   comes from our patch to `electron-updater` (`patches/`), which first shipped in 1.0.0-beta.2: stock
   `electron-updater` neither offers an `rc` to a beta install nor moves an `rc` install to the release. So
   keep that patch when upgrading `electron-updater` (`tests/main/updater-release-channels.test.ts` fails
   without it), and don't use any other pre-release name.

2. **Quality gates** — all must pass before building an installer:
   ```shell
   pnpm typecheck
   pnpm test
   pnpm test:e2e
   ```
   (`pnpm lint` does not currently work in this repo — ESLint isn't installed — so it's not part of the
   gate; see `CLAUDE.md`.)

3. **Commit the version bump** on `main`, e.g. `Version this build as 0.1.0-alpha.2`. Do this as its own
   commit, not mixed with feature work — the release tag will point at this commit.

4. **Build the installer:**
   ```shell
   pnpm release
   ```
   This one command (`scripts/build-release.mjs`) checks the Node version, runs `pnpm install` (which
   re-fetches the toolchain via `postinstall` if it's missing/stale for this OS/arch), runs `pnpm build`,
   then runs `electron-builder`, and finally prints the path of the produced installer(s). For Windows this
   produces the **x64 NSIS installer only**. Add `--arm64` (below) to build and publish the native ARM64
   installer too; the x64 installer also runs on ARM64 PCs under Windows' emulation.

   Alongside the installer it writes the files the in-app updater needs, both of which must be uploaded in
   step 7: its `.blockmap` (lets the updater download only the changed parts) and the channel file,
   `latest.yml`, or `alpha.yml`/`beta.yml` for a prerelease version.

   `pnpm release --arm64` also builds the ARM64 installer (electron-builder downloads the matching Electron
   runtime; see `TOOLCHAIN.md`'s "Windows ARM64" section) and merges the two runs' channel files into one
   that lists both. Don't publish that channel file without the ARM64 installer it names.

   It first compiles a patched serialport addon, which needs Visual Studio Build Tools with the C++ ARM64
   component (install once; the compiler also runs on an x64 PC):
   ```powershell
   winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --add Microsoft.VisualStudio.Component.VC.Tools.ARM64"
   ```
   node-gyp also downloads the Node headers and `node.lib` the first time.

   The ARM64 build passed this test for 0.1.0-beta.1, the first release to ship it. Before publishing
   an ARM64 installer after a change to the serialport patch or the Electron version, test it on an ARM64 PC with a board: the app starts, the board is
   listed, the serial monitor gets a reply to `<s>` (also after disconnecting and reconnecting), and a
   firmware upload works.

   Each run writes into its own timestamped subfolder under `release/` (e.g.
   `release/2026-09-23_17-45-12/DCC-Rail-Commander-Setup-<version>-x64.exe`) instead of
   overwriting the previous run's output in place — packaging never has to delete a prior build's files, so
   it isn't blocked by a file that's transiently locked (antivirus scanning a freshly-written `.exe`, an
   editor's file watcher, etc.). Old subfolders aren't cleaned up automatically; use the printed output
   paths for the exact filenames to pass to `gh release create` in step 7 below, and clear out old
   subfolders under `release/` yourself periodically.

   (Equivalent manual steps, if you need to run them individually: `pnpm install`, `pnpm build`, then
   `pnpm exec electron-builder --win --x64 -c.directories.output=release/<subfolder> --publish never`.)

5. **Smoke-test the installer(s)** on a clean-ish Windows machine/VM before publishing:
   - Run the installer, launch the app.
   - Confirm the app reports the correct version (About / title bar).
   - Run through at least one real device flow (e.g. `--mock-device`/`--mock-upload` is for automated
     tests only — for a release smoke test, use a real board if available, or at minimum open the New
     Device Wizard and a config editor).

6. **Push `main`** (with the version-bump commit) to `origin`:
   ```shell
   git push origin main
   ```

7. **Publish the GitHub release**, tagging the version-bump commit pushed in step 6. Using `gh` creates
   the tag and the release together:
   ```shell
   gh release create v<version> \
     release/<subfolder>/DCC-Rail-Commander-Setup-<version>-x64.exe \
     release/<subfolder>/DCC-Rail-Commander-Setup-<version>-x64.exe.blockmap \
     release/<subfolder>/DCC-Rail-Commander-Setup-<version>-arm64.exe \   # only if built with --arm64
     release/<subfolder>/<channel>.yml \
     --title "<version>" \
     --notes-file <release-notes.md> \
     --prerelease   # while the project is pre-1.0 / alpha / beta
   ```
   (`<subfolder>` is the timestamped folder name `pnpm release` printed in step 4, and `<channel>.yml` is
   the channel file it listed — copy the exact paths from that output rather than retyping them. Leaving
   out the `.yml` means installed copies never see this release; leaving out a `.blockmap` only makes
   that arch's update a full download.)

   **The release notes are shown inside the app** — the update dialog displays them to every user being
   offered this version (and the notes of any versions they skipped over), so write them for that reader.
   Write the release notes as user-facing highlights (see prior releases with
   `gh release view v0.1.0-alpha.1` for the tone/format to match), not a raw commit log. Include the
   "not an official DCC-EX project" disclaimer per `CLAUDE.md`'s guidance on user-facing copy, and note
   which platform(s) the attached installers cover (Windows x64 and, with `--arm64`, Windows ARM64 — no
   macOS/Linux yet, see the Notes section below).

8. **Verify the published release:**
   ```shell
   gh release view v<version>
   ```
   Confirm the tag, asset, and notes look right, and that the tag (`git tag --list`, or
   `git log -1 v<version>`) points at the version-bump commit from step 3.

   Then confirm the update path end to end: on a machine with the *previous* release installed, open
   Settings → Updates → **Check for updates**. The update dialog should offer the new version with the
   notes you just published, and Download → Restart & install should come back up on the new version.
   (`v0.1.0-alpha.2` and earlier have no updater, so users on those must install the first release that
   ships it by hand; this check works from the release after that one.)

## Notes

- `README.md`'s "Versioning" section states the convention in one line: build and publish first, then the
  tag exists against that exact commit (which `gh release create` does in one step above).
- macOS/Linux targets (`dmg`, `AppImage`/`deb`) are defined in `package.json`'s `build` config but are not
  currently part of the release process — only Windows builds have been published so far. Building those
  requires running `pnpm toolchain:fetch` and `pnpm release` on a machine of that OS.
- Never edit or amend a tag/release after publishing to "fix" it — if something is wrong, ship a new
  patch/alpha release instead. Existing users may have already downloaded the asset.
