# Discovery options

- `--discover` can reroute one selected source to the first adjacent phrase. Review `--private --dry-run` before sharing public terms. Check `queryPlan` and `requests` for actual coverage.
- `--show-hn` and `--wiki-lists` each use one request from the same budget. Include `hn` and `wiki` respectively. Show HN requires an explicit `-m`.
- `--object` and `--action` are local reading hints that require explicit `--discover` (MCP `discover: true`). The `discovery` view does not change the adoption decision.
- Check `phrases` and `unwrap` relations against the original source. Preview and authorize any new search separately.
- `--brief` accepts `external` entries with `title`, `url` and `origin` (`host` or `manual`). Use up to 12 plain public HTTPS URLs without queries or fragments. Imports stay in the local report. Opening a link contacts its destination.
- MCP fields are `discover`, `showHN`, `wikiLists`, `objects`, `actions` and `external`. Use `srtw_plan` before `srtw_retrieve`.
