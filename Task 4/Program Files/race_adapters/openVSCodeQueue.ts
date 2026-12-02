import * as openVSCodeAsync from
    "../../dataset/gitpod-io-openvscode-server/src/vs/base/common/async";

import { createQueueScenario } from "./asyncQueue";

export function createScenario(scheduler: any, value: number) {

    return createQueueScenario(
        scheduler,
        value,
        openVSCodeAsync as unknown as
            Parameters<typeof createQueueScenario>[2]
    );
}
