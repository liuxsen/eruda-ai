# Upstream Eruda sync

`eruda-ai` wires AI bridge around the npm `eruda` package (v3.4.3 baseline).

To merge a newer upstream release:

1. Bump `eruda` in `package.json` and run `npm install`.
2. Re-run integration tests and `examples/playground`.
3. If API breaks, adjust `src/eruda/init.ts` and `src/bridge/instrument.ts`.
4. Record the upstream version in this file.

A full vendor copy under `src/eruda/` can replace the dependency when you need Network-panel hooks inside Eruda internals.
