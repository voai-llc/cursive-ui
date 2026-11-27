# Publishing Cursive (for maintainers)

This file stays in the project; it is not part of the npm package.

Run these from `packages/cursive`.

1. Check the name is free: `npm view cursive-ui`. A "404 Not Found" reply means
   no package has it. If it is taken, change `name` in `package.json` (for
   example `@voai/cursive`, which needs a `voai` organisation on npm) and update
   the names in `README.md`.
2. `npm login`
3. `npm publish --dry-run` and read the list of files.
4. `npm publish`

A published version cannot be replaced. For the next release, raise `version` in
`package.json` first.
