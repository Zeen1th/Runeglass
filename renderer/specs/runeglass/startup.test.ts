import { describe, expect, it, vi } from "vitest";
import { StartupEntry } from "../../../main/src/runeglass/startup";

const EXE = "C:\\Apps\\Runeglass\\Runeglass.exe";

function setup(listed: string[] = []) {
  const set = vi.fn();
  const app = {
    // As Electron does: only entries for the path asked about.
    getLoginItemSettings: ({ path }: { path?: string } = {}) => ({
      launchItems: listed
        .filter((item) => item === path)
        .map((item) => ({ name: "Runeglass", path: item })),
    }),
    setLoginItemSettings: set,
  };
  return { set, entry: new StartupEntry(app as never, EXE) };
}

describe("StartupEntry", () => {
  it("adds the app when switched on and removes it when switched off", () => {
    const { set, entry } = setup();
    entry.update(true);
    entry.update(true);
    entry.update(false);
    expect(set.mock.calls.map(([o]) => o.openAtLogin)).toEqual([true, false]);
  });
  it("leaves an existing entry alone, so switching it off in Task Manager holds", () => {
    const { set, entry } = setup([`"${EXE}"`]);
    entry.update(true);
    expect(set).not.toHaveBeenCalled();
  });
  it("points the entry at this copy when an older one is listed", () => {
    const { set, entry } = setup(['"C:\\Old\\Runeglass.exe"']);
    entry.update(true);
    expect(set).toHaveBeenCalledOnce();
  });
});
