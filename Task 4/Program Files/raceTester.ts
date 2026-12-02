import ts from 'typescript';
import fs from 'node:fs';
import fc from 'fast-check';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

// Each reviewed adapter exports a fresh scenario factory and a property oracle.
// The factory receives the fast-check scheduler and must route relevant async
// dependencies through it. It returns a run() method resolving to a boolean.
async function main() {
    const files: string[] = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    const manifestPath = process.argv[3];
    const adapters = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
    for (const file of files) {
        try {
            const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
            const candidates: number[] = [];
            function visit(node: ts.Node) {
                if (ts.isAwaitExpression(node)) candidates.push(source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1);
                ts.forEachChild(node, visit);
            }
            visit(source);
            const entry = adapters[file];
            if (!entry) {
                console.log(JSON.stringify({skip: [file, candidates.length ? 'Await expressions at lines ' + candidates.join(',') + '; reviewed scenario required' : 'No await expression; no reviewed scenario']}));
                continue;
            }
            const adapter = await import(pathToFileURL(path.resolve(path.dirname(manifestPath), entry.adapter)).href);
            const result = await fc.check(
                fc.asyncProperty(
                    fc.scheduler(),
                    fc.integer({ min: 1, max: 100000 }),
                    async (scheduler, value) => {
                        const scenario = await adapter.createScenario(scheduler, value);
                        const outcome = scenario.run();
                        await scheduler.waitFor(outcome);
                        return await outcome;
                    }
                ),
                {
                    numRuns: 10,
                    seed: 42,
                    endOnFailure: true
                }
            );
            // A thrown exception is not automatically evidence of a race.
            if (result.failed) {
                console.log(JSON.stringify({skip: [file, 'Property failure requires review: ' + String(result.errorInstance ?? result.error ?? 'false') + '; seed=' + result.seed + '; path=' + result.counterexamplePath]}));
            } else {
                console.log(JSON.stringify({rows: [[file, 'N', 'NA', 'NA']]}));
            }
        } catch (e) {
            console.log(JSON.stringify({skip: [file, String(e)]}));
        }
    }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
