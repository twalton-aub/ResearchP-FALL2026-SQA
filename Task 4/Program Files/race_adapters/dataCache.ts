import { DataItemCache } from
    "../../dataset/Microsoft-azuredatastudio/extensions/mssql/src/util/dataCache";

export function createScenario(scheduler: any, value: number) {

    let fetchCount = 0;

    const getValue = scheduler.scheduleFunction(
        async () => {
            fetchCount++;
            return value;
        }
    );

    const cache = new DataItemCache(getValue, 60);

    return {
        async run() {

            const first = cache.getData();
            const second = cache.getData();

            const results = await Promise.all([
                first,
                second
            ]);

            const cached = await cache.getData();

            return (
                results[0] === value &&
                results[1] === value &&
                cached === value
            );
        }
    };
}
