import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

const program = process.env.SCREEN_MAPPER_BIN ?? path.resolve(import.meta.dirname, "../../target/debug/screen-mapper");

export interface Server {
  url: string;
  stop: () => Promise<void>;
}

/** Starts a server of its own, on a free port and with an empty data folder that is removed afterwards. */
export async function startServer(env: Record<string, string> = {}): Promise<Server> {
  const folder = await mkdtemp(path.join(tmpdir(), "screen-mapper-e2e-"));
  const port = await freePort();
  const child = spawn(program, [], {
    env: { ...process.env, SCREEN_MAPPER_HOST: "127.0.0.1", SCREEN_MAPPER_PORT: String(port), SCREEN_MAPPER_DATA: folder, ...env },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const url = `http://127.0.0.1:${port}`;
  await answering(url, child);
  return {
    url,
    stop: async () => {
      const closed = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await closed;
      await rm(folder, { recursive: true, force: true });
    },
  };
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer().once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });
}

async function answering(url: string, child: ChildProcess) {
  let failure: Error | undefined;
  child.once("error", (error) => {
    failure = error;
  });
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (failure) throw failure;
    if (child.exitCode !== null) throw new Error(`The server stopped with code ${child.exitCode}`);
    const ready = await fetch(`${url}/api/status`).then((response) => response.ok, () => false);
    if (ready) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("The server did not start in time");
}
