# T3 Code Fork Changelog

All notable changes against the [upstream repo](https://github.com/pingdotgg/t3code) will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.18-jardo.1] - Unreleased

### Changed

- GitHub Copilot providers can count towards custom usage limits.

## [0.1.17-jardo.1] - 2026-12-26

### Changed

- The **Disk** row in thread details shows free space again, instead of used / total.
- A browser opened on `localhost` can share pairing links by QR code, using the server's local network and Tailscale addresses (also proposed upstream in [#46617](https://github.com/pingdotgg/t3code/pull/46617)).

## [0.1.14-jardo.1] - 2026-12-19

### Added

- [#24](https://github.com/Jardo-51/t3code/issues/24) Scheduled tasks in web and desktop Settings now have a weekly calendar. Select an upcoming run to manage its task.
- [#23](https://github.com/Jardo-51/t3code/pull/23) Scheduled tasks can run on a five-field cron expression (e.g. every 30 minutes during business hours on weekdays), read in the environment's local time (adopted upstream PR [#32964](https://github.com/pingdotgg/t3code/pull/32964)).

### Changed

- Sidebar ticket badges sit with the pull request badge in the **Pull request** item of upstream's customizable sidebar thread rows, so moving or hiding that item moves or hides them too. The **Pull requests in sidebar** and **Tickets in sidebar** toggles still apply.
- The fork's UI is translated into Polish, which upstream added.
- A browser on the server's own machine stays signed in while it is used, instead of asking for a pairing code again 30 days after pairing. Browsers on other devices still pair again every 30 days.

### Removed

- Grok providers can no longer count towards custom usage limits, as upstream retired the Grok CLI provider.

## [0.1.11-jardo.1] - 2026-12-06

### Changed

- The fork's UI (ticket links, sidebar badge settings, custom usage limits and build info) is translated into every language upstream supports.

### Fixed

- [#21](https://github.com/Jardo-51/t3code/pull/21) A click outside the scheduled task editor no longer discards the draft (promoted to upstream PR [#40708](https://github.com/pingdotgg/t3code/pull/40708)).

## [0.1.9-jardo.1] - 2026-11-21

### Changed

- [#18](https://github.com/Jardo-51/t3code/issues/18) Muse Code providers can count towards custom usage limits.

## [0.1.6-jardo.1] - 2026-11-14

### Changed

- [#11](https://github.com/Jardo-51/t3code/issues/11) Ticket keys and URLs are matched by upstream's new ranked thread search in the sidebar and command palette; a result found by its ticket says so.
- One-line sidebar rows keep their pull request and ticket badges, which upstream dropped from one-line rows. The **Pull requests in sidebar** and **Tickets in sidebar** toggles now sit in the Sidebar section of Settings → General.

## [0.1.2-jardo.1] - 2026-10-31

### Added

- [#18](https://github.com/Jardo-51/t3code/issues/18) Custom usage limits: a monthly USD limit with a markup, counting the spend of chosen providers across environments, shown on the Limits tab. See [docs](custom-usage-limits.md).

## [0.1.1-nightly.20261017.3238-jardo.1] - 2026-10-23

Version with Orchestrator V2.

### Changed

- [#11](https://github.com/Jardo-51/t3code/issues/11) Ticket links re-implemented on upstream's V2 orchestration. Existing links carry over when you update. See [docs](ticket-links.md).

### Removed

- [#13625](https://github.com/pingdotgg/t3code/issues/13625) False completion sound/notification fix (due to Orchestrator V2).

## [0.0.43-nightly.20260926.2282-jardo.1] - 2026-10-02

### Added

- [#9](https://github.com/Jardo-51/t3code/issues/9) Custom DB migration track for this fork to avoid conflicts with upstream. See [docs](forking-strategy.md#custom-database-migrations).
- [#11](https://github.com/Jardo-51/t3code/issues/11) Link issue-tracker tickets (Jira, GitHub, etc.) to threads. Partly resolves [#11785](https://github.com/pingdotgg/t3code/discussions/11785). See [docs](ticket-links.md). Likely conflicts with [orchestrator V2](https://github.com/pingdotgg/t3code/pull/2829).

### Changed

- Default T3 home is `~/.t3-jardo` instead of `~/.t3`, so the fork and upstream keep separate data. See [docs](forking-strategy.md#separate-t3-home) for how to keep existing data.

### Fixed

- [#13625](https://github.com/pingdotgg/t3code/issues/13625) False completion sound/notification when subagents or monitors finish after the agent's turn has ended and it resumes working (promoted to upstream PR [#14073](https://github.com/pingdotgg/t3code/pull/14073)).
- Misaligned PR link in sidebar (promoted to upstream PR [#14007](https://github.com/pingdotgg/t3code/pull/14007)).

## [0.0.41-nightly.20260908.1377-jardo.1] - 2026-09-11

This version is functionally equivalent to upstream (contains no additional fixes/functionality).

### Changed

- Reverted adoption of upstream PR [#4062](https://github.com/pingdotgg/t3code/pull/4062), which was superseded by [#4169](https://github.com/pingdotgg/t3code/pull/4169)

## [0.0.39-nightly.20260903.1273-jardo.1] - 2026-09-08

### Added

- Fork build info in the About section (git ref + sha, build time)

## [0.0.34-nightly.20260815.1098-jardo.1] - 2026-08-19

### Added

- [#4431](https://github.com/pingdotgg/t3code/issues/4431) Agent question prompt can be collapsed (promoted to upstream PR [#6773](https://github.com/pingdotgg/t3code/pull/6773))

## [0.0.31-jardo.1] - 2026-08-08

### Fixed

- [#3594](https://github.com/pingdotgg/t3code/issues/3594) Duplicate prompt execution by title text generation (adopted upstream PR [#4062](https://github.com/pingdotgg/t3code/pull/4062), superseded by [#4169](https://github.com/pingdotgg/t3code/pull/4169))
