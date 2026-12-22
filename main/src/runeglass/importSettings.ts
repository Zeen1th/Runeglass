import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";

/**
 * Starts from the player's EE2 settings the first time. EE2's file is only ever read, and settings
 * that already exist here are never replaced.
 */
export async function importSettings(ownFile: string, ee2File: string) {
  try {
    const contents = await fs.readFile(ee2File, "utf8");
    JSON.parse(contents);
    await fs.mkdir(path.dirname(ownFile), { recursive: true });
    await fs.writeFile(ownFile, contents, { flag: "wx" });
    return true;
  } catch {
    // No EE2 settings, unusable ones, or settings of our own already in place.
    return false;
  }
}

/** Both apps answer the same hotkeys, so they should not run together. */
export async function isEe2Running(): Promise<boolean> {
  if (process.platform !== "win32") return await Promise.resolve(false);
  const image = "Exiled Exchange 2.exe";
  return await new Promise((resolve) => {
    execFile(
      "tasklist",
      ["/FI", `IMAGENAME eq ${image}`, "/NH", "/FO", "CSV"],
      { windowsHide: true },
      (error, stdout) => {
        resolve(!error && stdout.includes(image));
      },
    );
  });
}
