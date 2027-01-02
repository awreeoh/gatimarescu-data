# Recipes

Put the recipe file(s) for the app here, plus a licence/attribution note for every source.
Everything in this folder is published to `https://raw.githubusercontent.com/awreeoh/gatimarescu-data/data/recipes/`
by `.github/workflows/recipes.yml` on every change, and is kept (never overwritten) by the daily price job.

Don't edit the files here by hand: they are made by `npm run data:recipes` in the app's repository. The app takes a file
only when its `updatedAt` is newer than the one it has. A recipe keeps its `id` for good, and a withdrawn one stays
in the file with `"off": true`, so saved lists that use it still open.
