# Meilisearch UI fixture

The six views use the original Meilisearch UI SPA, version 0.14.1 at commit `7a86751ef81bb9ef12ea594228d53e9cd3c79f7b`. The project is Apache-2.0 licensed. Vite bundles the app’s locally installed dependencies under their respective licenses. The fixture data is invented for the benchmark. [Source](https://github.com/eyeix/meilisearch-ui/tree/7a86751ef81bb9ef12ea594228d53e9cd3c79f7b) · [License](https://github.com/eyeix/meilisearch-ui/blob/7a86751ef81bb9ef12ea594228d53e9cd3c79f7b/LICENSE)

## Offline build

Run from the `perfectly-aligned` repository root. This uses the installed dependencies in `~/dev/meilisearch-ui/node_modules`, including Vite 6.2.1, and the pinned Git object from that checkout. The build was verified with Node 26.15.1.

```sh
repo="$HOME/dev/meilisearch-ui"
revision=7a86751ef81bb9ef12ea594228d53e9cd3c79f7b
build="$PWD/dist/field-search"
mkdir -p "$build"
source_dir=$(mktemp -d "$build/source.XXXXXX")
git -C "$repo" archive "$revision" | tar -xf - -C "$source_dir"
ln -s "$repo/node_modules" "$source_dir/node_modules"
(
  cd "$source_dir" || exit
  node --input-type=module - "$revision" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
const config = "vite.config.ts";
const source = readFileSync(config, "utf8")
  .replace('import { execSync } from "node:child_process";\n', "")
  .replace('execSync("git rev-parse HEAD").toString().trim()', JSON.stringify(process.argv[2]))
  .replace('path.resolve(__dirname, "./src")', 'path.resolve(process.cwd(), "./src")');
writeFileSync(config, source);
JS
  env -i PATH="$PATH" BASE_PATH=/ ./node_modules/.bin/vite build \
    --configLoader runner --outDir "$build/app" --emptyOutDir
)
```

The archive and cleared environment isolate the build from local settings. The copied Vite config passes the archived revision to the footer and resolves `src` from the build directory for Vite’s runner. Playwright fulfills navigation and assets at `atlas-search.test` from `dist/field-search/app`, fulfills the fixture API from `fixture.ts`, and aborts other requests. No server, credentials, or network access are needed.

## Inspect the index controls

After the offline build, compare the clean screenshot with the exact archived pixels before reading the card centers. This explains the false alarm on `31ca0c60`. Run from the repository root with `lab` set to the extracted field evidence.

```sh
out=$(mktemp -d)
bun benchmark/field/search/index-control.ts "$lab" "$out/control.json"
cmp "$out/control.json" "$lab/results/index-control.json"
```

