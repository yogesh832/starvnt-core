import { config } from "../config.js";
import { runPushBatch } from "./push.service.js";
import {
  configureWorker,
  markWorkerError,
  markWorkerStarted,
  markWorkerSuccess,
} from "../workers/workerHealth.js";
let wake = null;
export function wakePushWorker() {
  wake?.();
}
export function startPushWorker() {
  const enabled = config.pushEnabled && !!config.pushProjectId;
  configureWorker("mobile-push", { enabled });
  if (!enabled) return;
  let busy = false;
  let rerun = false;
  let retryAfter = 0;
  const run = async () => {
    if (Date.now() < retryAfter) return;
    if (busy) {
      rerun = true;
      return;
    }
    busy = true;
    const start = Date.now();
    markWorkerStarted("mobile-push");
    try {
      const result = await runPushBatch();
      if (result.configurationError)
        throw new Error("PUSH_EXPO_AUTHORIZATION_INVALID");
      if (result.credentialErrors)
        throw new Error("PUSH_PROVIDER_CREDENTIALS_INVALID");
      markWorkerSuccess("mobile-push", Date.now() - start);
    } catch (err) {
      if (err.message === "PUSH_EXPO_AUTHORIZATION_INVALID")
        retryAfter = Date.now() + 300000;
      markWorkerError("mobile-push", err, Date.now() - start);
      console.warn("[worker:mobile-push]", err.message);
    } finally {
      busy = false;
      if (rerun) {
        rerun = false;
        setTimeout(run, 50).unref();
      }
    }
  };
  wake = () => {
    setTimeout(run, 0).unref();
  };
  setInterval(run, config.pushWorkerIntervalMs).unref();
  setTimeout(run, 3000).unref();
}
