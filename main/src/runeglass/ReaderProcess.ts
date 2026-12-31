import { spawn, type ChildProcess } from "child_process";
import type {
  PanelErrorCode,
  PanelLine,
  PanelRect,
  RitualFavours,
} from "../../../ipc/types";

const REPLY_TIMEOUT = 2000;
const OP_FRAME = 1;
const OP_REGION = 2;
const OP_PICTURES = 3;
const OP_LOOK = 4;

interface Picture {
  width: number;
  height: number;
  data: Uint8Array;
}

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
  favours?: RitualFavours | null;
  error?: string;
}

interface Pending {
  id: number;
  resolve: (reply: Reply) => void;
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
  /** Goes up whenever the program starts afresh, without the pictures it was given. */
  starts = 0;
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
    frame: Picture,
    scale: number,
    { x, y, w, h }: PanelRect = { x: 0, y: 0, w: frame.width, h: frame.height },
  ): Promise<PanelLine[]> {
    const reply = await this.askAbout(OP_FRAME, frame, [x, y, w, h, scale]);
    return reply.lines ?? [];
  }

  /** Reads part of the last frame again. */
  async reread({ x, y, w, h }: PanelRect, scale: number): Promise<PanelLine[]> {
    const reply = await this.ask(OP_REGION, [0, 0, x, y, w, h, scale]);
    return reply.lines ?? [];
  }

  /** The items to look for, each as `w h watched family` and its pixels. */
  async usePictures(count: number, data: Uint8Array) {
    await this.ask(OP_PICTURES, [count, data.byteLength, 0, 0, 0, 0, 0], data);
  }

  /** Looks for those items in the window of ritual rewards. `null` when it is not open. */
  async look(frame: Picture): Promise<RitualFavours | null> {
    const reply = await this.askAbout(OP_LOOK, frame, [0, 0, 0, 0, 0]);
    return reply.favours ?? null;
  }

  dispose() {
    this.stop(new ReaderError("failed", "stopped"));
  }

  private async askAbout(op: number, frame: Picture, values: number[]) {
    const { width, height, data } = frame;
    if (data.byteLength !== width * height * 4) {
      throw new ReaderError("failed", "unexpected frame size");
    }
    return await this.ask(op, [width, height, ...values], data);
  }

  /** One request at a time: a new scan can start while a cancelled one is still being read. */
  private async ask(op: number, values: number[], data?: Uint8Array) {
    const answer = this.queue.then(async () => await this.send(op, values, data));
    this.queue = answer.catch(() => {});
    return await answer;
  }

  private async send(op: number, values: number[], data?: Uint8Array) {
    return await new Promise<Reply>((resolve, reject) => {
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
    this.starts += 1;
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
      if (!reply.error) {
        resolve(reply);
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
