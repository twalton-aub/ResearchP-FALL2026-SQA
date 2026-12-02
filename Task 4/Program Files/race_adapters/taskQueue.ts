import { Task, TaskQueue } from
    "../../dataset/misogi-vscode-ruby-rubocop/src/taskQueue";

export function createScenario(scheduler: any, value: number) {

    const queue = new TaskQueue();

    let active = 0;
    let maxActive = 0;

    const completed: number[] = [];
    const taskCount = 3 + value % 8;

    return {
        async run() {

            let finish!: () => void;

            const allFinished = new Promise<void>(resolve => {
                finish = resolve;
            });

            for (let i = 0; i < taskCount; i++) {

                const uri = {
                    toString: () => `test-task-${i}`
                } as any;

                const task = new Task(uri, token => {

                    active++;
                    maxActive = Math.max(maxActive, active);

                    scheduler.schedule(
                        Promise.resolve(i),
                        `Task ${i}`
                    ).then((result: number) => {

                        completed.push(result);
                        active--;

                        token.finished();

                        if (completed.length === taskCount) {
                            finish();
                        }
                    });

                    return () => {};
                });

                queue.enqueue(task);
            }

            await allFinished;

            return (
                maxActive === 1 &&
                active === 0 &&
                completed.length === taskCount &&
                completed.every((item, index) => item === index)
            );
        }
    };
}
