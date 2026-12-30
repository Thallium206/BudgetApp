import { parentPort, workerData } from "node:worker_threads";
import { trainModel } from "./model.mjs";
parentPort.postMessage(trainModel(workerData.bundle, workerData.revision));
