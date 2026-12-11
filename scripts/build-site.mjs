// Builds the site into _site/ for Firebase Hosting. Pages that start with
// front matter are rendered with Liquid (includes from _includes/); every
// other file is copied. The sources keep the Jekyll layout they had when
// GitHub Pages built the site (until 2026-12-11), and this build produces the
// same output Jekyll did.
//
//   npm run build            build into _site/
//   npm run build:compare    build, then compare every built file with the
//                            copy https://hyu-audit.kr serves: after a
//                            deploy they must all match
//
// Only the parts of Jekyll this site uses are implemented: front matter with
// plain "key: value" lines, `site` and `page` variables, {% include %}, and
// the `absolute_url` filter. A page that needs more should fail the build
// rather than be published wrong, so unknown tags and filters are errors.
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Liquid } from "liquidjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "_site");

// Not part of the published site. _config.yml `exclude` is added to this.
const ALWAYS_EXCLUDED = ["node_modules", "firebase.json", "package-lock.json"];
const RENDERED = new Set([".html", ".xml", ".txt"]);
// Written with LF line endings whatever the checkout uses (Git on Windows
// checks text out as CRLF), so every machine publishes the same bytes.
const TEXT = new Set([".html", ".xml", ".txt", ".js", ".mjs", ".css", ".json", ".svg", ".webmanifest"]);
const toLf = text => text.replace(/\r\n/g, "\n");

function unquote(value) {
    const text = value.trim();

    return /^".*"$|^'.*'$/.test(text) ? text.slice(1, -1) : text;
}

// Top-level "key: value" lines and one-level "- item" lists.
function parseSimpleYaml(text) {
    const result = {};
    let listKey = null;

    for (const line of text.split(/\r?\n/)) {
        if (!line.trim() || line.trim().startsWith("#")) continue;

        const item = line.match(/^\s+-\s+(.*)$/);

        if (item && listKey) { result[listKey].push(unquote(item[1])); continue; }

        const pair = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);

        if (!pair) throw new Error(`Unsupported YAML line: ${line}`);

        if (pair[2] === "") { listKey = pair[1]; result[listKey] = []; }
        else { listKey = null; result[pair[1]] = unquote(pair[2]); }
    }

    return result;
}

async function listFiles(directory, excluded, prefix = "") {
    const files = [];

    for (const entry of await readdir(directory, { withFileTypes: true })) {
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;

        // Jekyll skips dot and underscore names; _site is our own output.
        if (/^[._]/.test(entry.name) || excluded.has(relative)) continue;

        if (entry.isDirectory()) files.push(...await listFiles(path.join(directory, entry.name), excluded, relative));
        else files.push(relative);
    }

    return files;
}

export async function build() {
    const site = parseSimpleYaml(await readFile(path.join(root, "_config.yml"), "utf8"));
    const excluded = new Set([...ALWAYS_EXCLUDED, ...(site.exclude ?? [])]);
    const engine = new Liquid({
        root: path.join(root, "_includes"),
        partials: path.join(root, "_includes"),
        jekyllInclude: true,
        dynamicPartials: false,
        strictFilters: true,
        // Jekyll keeps the newline after a tag; so must we.
        greedy: false
    });

    engine.registerFilter("absolute_url", value => `${site.url ?? ""}${site.baseurl ?? ""}${value ?? ""}`);

    await rm(out, { recursive: true, force: true });

    const files = await listFiles(root, excluded);
    let rendered = 0;

    for (const relative of files) {
        const source = path.join(root, relative);
        const target = path.join(out, relative);

        await mkdir(path.dirname(target), { recursive: true });

        const extension = path.extname(relative).toLowerCase();

        if (!TEXT.has(extension)) { await cp(source, target); continue; }

        const text = toLf(await readFile(source, "utf8"));
        const frontMatter = RENDERED.has(extension) ? text.match(/^---\n([\s\S]*?)\n?---\n/) : null;

        if (!frontMatter) { await writeFile(target, text); continue; }

        const page = { ...parseSimpleYaml(frontMatter[1]), url: `/${relative}`, path: relative };

        // Includes are read from disk by the engine, so normalize the result too.
        await writeFile(target, toLf(await engine.parseAndRender(text.slice(frontMatter[0].length), { site, page })));
        rendered += 1;
    }

    return { files, rendered };
}

// Text files are compared ignoring CRLF/LF, so a copy served with other line
// endings still counts as the same file.
async function compare(base, files) {
    const different = [];
    let lineEndingsOnly = 0;

    for (const relative of files) {
        const response = await fetch(`${base}/${relative}`, { cache: "no-store" });
        const built = await readFile(path.join(out, relative));

        if (!response.ok) { different.push(`${relative}: live answered ${response.status}`); continue; }

        const live = Buffer.from(await response.arrayBuffer());

        if (built.equals(live)) continue;

        if (TEXT.has(path.extname(relative).toLowerCase()) && toLf(live.toString("utf8")) === built.toString("utf8")) lineEndingsOnly += 1;
        else different.push(`${relative}: differs (built ${built.length} bytes, live ${live.length} bytes)`);
    }

    return { different, lineEndingsOnly };
}

const compareAt = process.argv.indexOf("--compare");
const { files, rendered } = await build();

console.log(`Built ${files.length} files into _site (${rendered} rendered, ${files.length - rendered} copied).`);

if (compareAt > 0) {
    const base = String(process.argv[compareAt + 1] ?? "").replace(/\/$/, "");

    if (!/^https:\/\//.test(base)) throw new Error("--compare needs an https address");

    const { different, lineEndingsOnly } = await compare(base, files);

    different.forEach(line => console.log(`DIFF ${line}`));
    console.log(`${files.length - different.length}/${files.length} files match ${base} (${lineEndingsOnly} of them differ only in line endings)`);
    process.exitCode = different.length ? 1 : 0;
}
