import path from "path";
import { app } from "electron";

const READER = "runeglass-reader.exe";

export const readerPath = () =>
  app.isPackaged
    ? path.join(process.resourcesPath, READER)
    : path.join(app.getAppPath(), "../reader/target/release", READER);
