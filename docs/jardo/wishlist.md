# Wish List

## PRs

- [feat(web): add per-commit diff views](https://github.com/pingdotgg/t3code/pull/6102)
- [feat(usage): mark the even-pace point on pooled limit bars](https://github.com/pingdotgg/t3code/pull/11063)
- [fix(server): a Claude subagent waiting on its own background command stays running](https://github.com/pingdotgg/t3code/pull/34852) - stopgap in this fork: [#22](https://github.com/Jardo-51/t3code/pull/22)

## Issues

- [[Bug]: New threads in the same project do not preserve the last-used model and working-mode settings](https://github.com/pingdotgg/t3code/issues/6508)
- [[Bug]: Completion sound fires when subagents or monitors finish, even though the agent resumes working](https://github.com/pingdotgg/t3code/issues/13625) (fixed in this fork)
- [[Bug]: renaming a provider kills in-flight work in every thread using it](https://github.com/pingdotgg/t3code/issues/11043#issuecomment-5933411630) - requested to extend the scope to env. variables

## Discussions

- [[Feature]: Link threads to issues and auto-settle when the issue closes](https://github.com/pingdotgg/t3code/discussions/11785) (added in this fork)
- [Show separate charts and cost values for multiple configured Claude providers (do not combine them)](https://github.com/pingdotgg/t3code/discussions/11561)
- [Show token usage and estimated cost per thread](https://github.com/pingdotgg/t3code/discussions/13073)
- [[Feature]: Scheduled Prompts](https://github.com/pingdotgg/t3code/discussions/6748)
- [[Feature]: visual interface for subagents](https://github.com/pingdotgg/t3code/discussions/6858)
- [Mobile: long-press a link in a thread to copy its URL](https://github.com/pingdotgg/t3code/discussions/8205)
- [[Feature]: Model unsent drafts as real threads in a draft state, shown in Sidebar V2](https://github.com/pingdotgg/t3code/discussions/6895)
- [[Feature]: Add a Git history view](https://github.com/pingdotgg/t3code/discussions/6943)
- [[Feature]: Add supported retention and compaction for unbounded local SQLite growth](https://github.com/pingdotgg/t3code/discussions/6897)
- [Cron expressions for scheduled tasks](https://github.com/pingdotgg/t3code/discussions/19798) (added in this fork by adopting upstream PR [#32964](https://github.com/pingdotgg/t3code/pull/32964))
