import json
import subprocess
from pathlib import Path

base = Path(__file__).resolve().parent
dataset = base.parent / "dataset"

repositories = [
    line[2:].strip()
    for line in (base.parent / "RUNNABLE.md").read_text().splitlines()
    if line.startswith("- ")
]

files = []

for repo in repositories:

    root = dataset / repo

    result = subprocess.run(
        ["git", "ls-files", "-z"],
        cwd=root,
        capture_output=True,
        text=True,
        check=True
    )

    for file in result.stdout.split("\0"):

        if not file.endswith((".ts", ".tsx", ".cts", ".mts")):
            continue

        if file.endswith((".d.ts", ".d.cts", ".d.mts")):
            continue

        if "node_modules" in Path(file).parts:
            continue

        path = root / file

        if path.is_file():
            files.append(str(path.resolve()))

manifest = base / "race_all_files.json"

manifest.write_text(json.dumps(files))

print("Repositories:", len(repositories), flush=True)
print("Files:", len(files), flush=True)

result = subprocess.run(
    [
        str(base / "node_modules/.bin/tsx"),
        str(base / "discoverRaceTests.ts"),
        str(manifest)
    ],
    cwd=base,
    capture_output=True,
    text=True,
    check=True
)

matches = [
    json.loads(line)
    for line in result.stdout.splitlines()
    if line.strip()
]

(base / "race_discovered.json").write_text(
    json.dumps(matches, indent=4)
)

(base / "race_discovery_errors.txt").write_text(
    result.stderr
)

print("Matching files:", len(matches))

for match in matches:
    print(match["pattern"], match["file"])
