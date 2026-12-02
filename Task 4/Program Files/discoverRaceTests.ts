import ts from "typescript";
import fs from "node:fs";

const files: string[] = JSON.parse(
    fs.readFileSync(process.argv[2], "utf8")
);

for (const file of files) {

    try {

        const source = ts.createSourceFile(
            file,
            fs.readFileSync(file, "utf8"),
            ts.ScriptTarget.Latest,
            true
        );

        function visit(node: ts.Node) {

            if (ts.isClassDeclaration(node) && node.name) {

                const exported = node.modifiers?.some(
                    modifier =>
                        modifier.kind === ts.SyntaxKind.ExportKeyword
                );

                if (exported) {

                    const methods = node.members
                        .filter(ts.isMethodDeclaration)
                        .map(method => method.name.getText(source));

                    const name = node.name.text;

                    let pattern = "";

                    if (name === "DataItemCache") {
                        pattern = "dataCache";
                    }

                    else if (name === "TaskQueue") {
                        pattern = "taskQueue";
                    }

                    else if (
                        methods.includes("queue") ||
                        methods.includes("enqueue")
                    ) {
                        pattern = "queue";
                    }

                    else if (
                        methods.includes("acquire") &&
                        methods.includes("release")
                    ) {
                        pattern = "lock";
                    }

                    else if (
                        methods.includes("get") &&
                        methods.includes("set") &&
                        /cache/i.test(name)
                    ) {
                        pattern = "cache";
                    }

                    else if (
                        methods.includes("getData") &&
                        methods.includes("resetCache")
                    ) {
                        pattern = "dataCache";
                    }

                    if (pattern) {

                        console.log(JSON.stringify({
                            file,
                            pattern,
                            className: name,
                            methods,
                            line: source.getLineAndCharacterOfPosition(
                                node.getStart(source)
                            ).line + 1
                        }));
                    }
                }
            }

            ts.forEachChild(node, visit);
        }

        visit(source);

    } catch (error) {

        console.error(file, String(error));
    }
}
