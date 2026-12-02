import fs from "node:fs";
import fc from "fast-check";
import { pathToFileURL } from "node:url";

import { createQueueTest } from "./race_adapters/genericQueue";

async function main() {

    const matches = JSON.parse(
        fs.readFileSync("race_discovered.json", "utf8")
    );

    const adapters = JSON.parse(
        fs.readFileSync("race_adapters.json", "utf8")
    );

    const supported = [
        "Limiter",
        "Sequencer",
        "SequencerByKey"
    ];

    for (const match of matches) {

        const file = match.file;
        const className = match.className;

        // Retain the existing reviewed adapters.
        if (adapters[file]) {
            continue;
        }

        if (!supported.includes(className)) {

            console.log(JSON.stringify({
                file,
                className,
                status: "Skipped",
                reason: "Unsupported implementation pattern"
            }));

            continue;
        }

        try {

            const module = await import(
                pathToFileURL(file).href
            );

            const Implementation = module[className];

            if (
                typeof Implementation !== "function" ||
                typeof Implementation.prototype.queue !== "function"
            ) {

                console.log(JSON.stringify({
                    file,
                    className,
                    status: "Skipped",
                    reason: "Incompatible interface"
                }));

                continue;
            }

            const result = await fc.check(

                fc.asyncProperty(

                    fc.scheduler(),

                    fc.integer({
                        min: 1,
                        max: 100000
                    }),

                    async (scheduler, value) => {

                        const scenario = createQueueTest(
                            scheduler,
                            value,
                            Implementation,
                            className
                        );

                        const outcome = scenario.run();

                        await scheduler.waitFor(outcome);

                        return await outcome;
                    }
                ),

                {
                    numRuns: 50,
                    seed: 42,
                    endOnFailure: true,
                    interruptAfterTimeLimit: 5000
                }
            );

            if (result.failed || result.interrupted) {

                console.log(JSON.stringify({
                    file,
                    className,
                    line: match.line,
                    status: "Review",
                    reason: String(
                        result.errorInstance ??
                        result.error ??
                        "Interrupted or failed property"
                    ),
                    seed: result.seed,
                    path: result.counterexamplePath
                }));

            } else {

                console.log(JSON.stringify({
                    file,
                    className,
                    status: "Passed",
                    runs: result.numRuns
                }));
            }

        } catch (error) {

            console.log(JSON.stringify({
                file,
                className,
                status: "Skipped",
                reason: String(error)
            }));
        }
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
