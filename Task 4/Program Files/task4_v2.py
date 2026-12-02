import csv
import json
import subprocess
import time
from pathlib import Path

base = Path(__file__).resolve().parent
start = time.monotonic()

tsx = str(base / "node_modules/.bin/tsx")

tsconfig = str(
    base.parent / "dataset"
    / "Microsoft-azuredatastudio"
    / "src/tsconfig.json"
)


def run_program(command, output, errors, timeout):

    with open(base / output, "w") as out:
        with open(base / errors, "w") as err:

            result = subprocess.run(
                command,
                cwd=base,
                stdout=out,
                stderr=err,
                timeout=timeout
            )

    if result.returncode != 0:
        raise RuntimeError(
            f"Execution failed: {command}"
        )


def read_jsonl(filename):

    records = []

    for line in (base / filename).read_text().splitlines():

        try:
            records.append(json.loads(line))

        except json.JSONDecodeError:
            continue

    return records


# Step 1: Discover compatible implementations.

print("Discovering race condition candidates...", flush=True)

run_program(
    ["python3", "discoverRaceTests.py"],
    "race_discovery_output.txt",
    "race_discovery_driver_errors.txt",
    300
)

all_files = json.loads(
    (base / "race_all_files.json").read_text()
)

matches = json.loads(
    (base / "race_discovered.json").read_text()
)

adapters = json.loads(
    (base / "race_adapters.json").read_text()
)

(base / "race_pilot.json").write_text(
    json.dumps(list(adapters))
)


# Step 2: Execute existing reviewed adapters.

print("Executing existing adapters...", flush=True)

run_program(
    [
        tsx,
        "--tsconfig",
        tsconfig,
        "raceTester.ts",
        "race_pilot.json",
        "race_adapters.json"
    ],
    "race_adapter_results.jsonl",
    "race_adapter_errors.txt",
    120
)


# Step 3: Execute automatically discovered tests.

print("Executing automatic race tests...", flush=True)

run_program(
    [
        tsx,
        "--tsconfig",
        tsconfig,
        "automaticRaceTester.ts"
    ],
    "race_automatic_results.jsonl",
    "race_automatic_errors.txt",
    120
)


# Step 4: Consolidate testing results.

results = {}
skipped = {}
review = []

for record in read_jsonl("race_adapter_results.jsonl"):

    if "rows" in record:

        for row in record["rows"]:
            results[row[0]] = row

    elif "skip" in record:

        file, reason = record["skip"]
        skipped.setdefault(file, []).append(reason)

        if "Property failure" in reason:
            review.append([file, "Reviewed adapter", "NA", reason])


for record in read_jsonl("race_automatic_results.jsonl"):

    file = record["file"]
    className = record["className"]
    status = record["status"]

    if status == "Passed":

        results[file] = [
            file,
            "N",
            "NA",
            "NA"
        ]

    elif status == "Review":

        reason = record.get("reason", "Property failure")

        review.append([
            file,
            className,
            record.get("line", "NA"),
            reason
            + "; Seed: " + str(record.get("seed", "NA"))
            + "; Path: " + str(record.get("path", "NA"))
        ])

        skipped.setdefault(file, []).append(
            className + ": Property failure requires review"
        )

    else:

        skipped.setdefault(file, []).append(
            className + ": "
            + record.get("reason", "Unknown reason")
        )


# Do not classify unresolved property failures as N.

for row in review:
    results.pop(row[0], None)


# Record files without applicable dynamic tests.

for file in all_files:

    if file not in results and file not in skipped:

        skipped[file] = [
            "No supported race testing scenario"
        ]


# Step 5: Generate CSV files.

with open(base / "task4_results_v2.csv", "w", newline="") as f:

    writer = csv.writer(f)

    writer.writerow([
        "FilePath",
        "Found",
        "Location",
        "ObservedConsequence"
    ])

    writer.writerows(results.values())


with open(base / "task4_skipped_v2.csv", "w", newline="") as f:

    writer = csv.writer(f)

    writer.writerow([
        "FilePath",
        "Reason"
    ])

    for file, reasons in skipped.items():

        if file not in results:
            writer.writerow([file, "; ".join(reasons)])


with open(base / "task4_review_v2.csv", "w", newline="") as f:

    writer = csv.writer(f)

    writer.writerow([
        "FilePath",
        "ClassName",
        "Location",
        "Reason"
    ])

    writer.writerows(review)


# Step 6: Display summary.

found = sum(
    row[1] == "Y"
    for row in results.values()
)

not_found = sum(
    row[1] == "N"
    for row in results.values()
)

print("\nTask 4 Results")
print("------------------------------")
print("Files screened:", len(all_files))
print("Matching classes:", len(matches))
print("Matching files:", len({m["file"] for m in matches}))
print("Files with conclusive test results:", len(results))
print("Race conditions found:", found)
print("No race condition observed:", not_found)
print("Property failures requiring review:", len(review))
print("Files without conclusive results:",
      len(set(all_files) - set(results)))

print(
    f"Total execution time: "
    f"{time.monotonic() - start:.2f} seconds"
)
