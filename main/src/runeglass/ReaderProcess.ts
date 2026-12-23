import { spawn, type ChildProcess } from "child_process";
import type { PanelErrorCode, PanelLine, PanelRect } from "../../../ipc/types";

const REPLY_TIMEOUT = 2000;
const OP_FRAME = 1;
const OP_REGION = 2;

export class ReaderError extends Error {
  constructor(
    public readonly code: PanelErrorCode,
    detail = "",
  ) {
    super(`${code} ${detail}`.trim());
  }
}

interface Reply {
  id: number;
  lines?: PanelLine[];
  error?: string;
}

interface Pending {
  id: number;
  resolve: (lines: PanelLine[]) => void;
  reject: (error: ReaderError) => void;
  timer: NodeJS.Timeout;
}

/**
 * Talks to the text reader, a separate program so that a crash or hang in text recognition cannot
 * take the overlay down. It is started when first needed and again after any failure.
 */
export class ReaderProcess {
  private child?: ChildProcess;
  private pending?: Pending;
  private output = "";
  private lastId = 0;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private exePath: string,
    private timeout = REPLY_TIMEOUT,
  ) {}

  /** Starts the program ahead of time so the first scan is not slower than the rest. */
  warmUp() {
    this.start();
  }

  async read(
    frame: { width: number; height: number; data: Uint8Array },
    scale: number,
    { x, y, w, h }: PanelRect = { x: 0, y: 0, w: frame.width, h: frame.height },
  ): Promise<PanelLine[]> {
    const { width, height, data } = frame;
    if (data.byteLength !== width * height * 4) {
      return await Promise.reject(new ReaderError("failed", "unexpected frame size"));
    }
    return await this.ask(
      OP_FRAME,
      [width, height, x, y, w, h, scale],
      data,
    );
  }

  /** Reads part of the last frame again. */
  async reread({ x, y, w, h }: PanelRect, scale: number): Promise<PanelLine[]> {
    return await this.ask(OP_REGION, [0, 0, x, y, w, h, scale]);
  }

  dispose() {
    this.stop(new ReaderError("failed", "stopped"));
  }

  /** One request at a time: a new scan can start while a cancelled one is still being read. */
  private async ask(op: number, values: number[], data?: Uint8Array) {
    const answer = this.queue.then(async () => await this.send(op, values, data));
    this.queue = answer.catch(() => {});
    return await answer;
  }

  private async send(op: number, values: number[], data?: Uint8Array) {
    return await new Promise<PanelLine[]>((resolve, reject) => {
      const child = this.start();
      const id = ++this.lastId;
      this.pending = {
        id,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.stop(new ReaderError("timeout"));
        }, this.timeout),
      };
      const header = Buffer.alloc(36);
      [op, id, ...values].forEach((v, i) => header.writeUInt32LE(v, i * 4));
      child.stdin!.write(header);
      if (data) child.stdin!.write(data);
    });
  }

  private start(): ChildProcess {
    if (this.child) return this.child;

    const child = spawn(this.exePath, [], {
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
    });
    this.child = child;
    this.output = "";
    // Events of a program that was already replaced must not touch the new one.
    const fail = (error: ReaderError) => {
      if (this.child === child) this.stop(error);
    };
    child.on("error", (e: NodeJS.ErrnoException) => {
      fail(new ReaderError(e.code === "ENOENT" ? "missing" : "failed", e.message));
    });
    child.on("exit", (code) => {
      fail(new ReaderError("failed", `exited with ${code}`));
    });
    child.stdin.on("error", () => {});
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      if (this.child === child) this.receive(chunk);
    });
    return child;
  }

  private receive(chunk: string) {
    this.output += chunk;
    let end: number;
    while ((end = this.output.indexOf("\n")) !== -1) {
      const line = this.output.slice(0, end);
      this.output = this.output.slice(end + 1);
      let reply: Reply;
      try {
        reply = JSON.parse(line) as Reply;
      } catch {
        this.stop(new ReaderError("failed", "unexpected answer"));
        return;
      }
      if (reply.id !== this.pending?.id) continue;
      const { resolve, reject, timer } = this.pending;
      clearTimeout(timer);
      this.pending = undefined;
      if (reply.lines) {
        resolve(reply.lines);
      } else {
        reject(
          new ReaderError(
            reply.error === "no-english" ? "no-english" : "failed",
            reply.error,
          ),
        );
      }
    }
  }

  private stop(reason: ReaderError) {
    const { child, pending } = this;
    this.child = undefined;
    this.pending = undefined;
    child?.kill();
    if (pending) {
      clearTimeout(pending.timer);
      pending.reject(reason);
    }
  }
}
