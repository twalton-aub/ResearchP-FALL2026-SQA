export function createQueueTest(
    scheduler: any,
    value: number,
    Implementation: any,
    className: string
) {

    const taskCount = 5 + value % 6;

    const limit = className === "Limiter"
        ? 2 + value % 3
        : 1;

    const queue = className === "Limiter"
        ? new Implementation(limit)
        : new Implementation();

    let active = 0;
    let maxActive = 0;

    const completed: number[] = [];

    return {
        async run() {

            const promises: Promise<number>[] = [];

            try {

                for (let i = 0; i < taskCount; i++) {

                    const task = async () => {

                        active++;
                        maxActive = Math.max(maxActive, active);

                        const result = await scheduler.schedule(
                            Promise.resolve(i),
                            `Task ${i}`
                        );

                        completed.push(result);
                        active--;

                        return result;
                    };

                    const promise =
                        className === "SequencerByKey"
                            ? queue.queue("same-key", task)
                            : queue.queue(task);

                    promises.push(promise);
                }

                const results = await Promise.all(promises);

                return (
                    maxActive <= limit &&
                    active === 0 &&
                    completed.length === taskCount &&
                    results.every((item, index) => item === index) &&
                    (
                        limit !== 1 ||
                        completed.every(
                            (item, index) => item === index
                        )
                    )
                );

            } finally {

                if (typeof queue.dispose === "function") {
                    queue.dispose();
                }
            }
        }
    };
}
