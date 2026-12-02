import * as azureAsync from
    "../../dataset/Microsoft-azuredatastudio/src/vs/base/common/async";

export function createScenario(scheduler: any, value: number) {
    return createQueueScenario(scheduler, value, azureAsync);
}

export function createQueueScenario(
    scheduler: any,
    value: number,
    implementations: typeof azureAsync
) {

    const {
        Sequencer,
        SequencerByKey,
        Limiter,
        Queue
    } = implementations;

    const taskCount = 5 + value % 6;
    const limit = 2 + value % 3;

    async function testQueue(
        submit: (task: () => Promise<number>) => Promise<number>,
        maxAllowed: number,
        checkOrder: boolean
    ) {

        let active = 0;
        let maxActive = 0;

        const completed: number[] = [];
        const promises: Promise<number>[] = [];

        for (let i = 0; i < taskCount; i++) {

            promises.push(submit(async () => {

                active++;
                maxActive = Math.max(maxActive, active);

                const result = await scheduler.schedule(
                    Promise.resolve(i),
                    `Task ${i}`
                );

                completed.push(result);
                active--;

                return result;
            }));
        }

        const results = await Promise.all(promises);

        return (
            maxActive <= maxAllowed &&
            active === 0 &&
            completed.length === taskCount &&
            results.every((item, index) => item === index) &&
            (!checkOrder ||
                completed.every((item, index) => item === index))
        );
    }

    return {
        async run() {

            const sequencer = new Sequencer();
            const keyed = new SequencerByKey<string>();
            const limiter = new Limiter<number>(limit);
            const queue = new Queue<number>();

            try {

                const test1 = await testQueue(
                    task => sequencer.queue(task),
                    1,
                    true
                );

                const test2 = await testQueue(
                    task => keyed.queue("same-key", task),
                    1,
                    true
                );

                const test3 = await testQueue(
                    task => limiter.queue(task),
                    limit,
                    false
                );

                const test4 = await testQueue(
                    task => queue.queue(task),
                    1,
                    true
                );

                return test1 && test2 && test3 && test4;

            } finally {
                limiter.dispose();
                queue.dispose();
            }
        }
    };
}
