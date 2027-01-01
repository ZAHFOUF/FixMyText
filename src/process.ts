import { spawn } from "node:child_process";
import { join } from "node:path";

export class Operations {
  private current?: AbortController;
  get busy() {
    return !!this.current;
  }
  cancel() {
    this.current?.abort();
  }
  async exclusive<T>(job: (signal: AbortSignal) => Promise<T>) {
    if (this.current) throw Error("Une opération est déjà en cours.");
    this.current = new AbortController();
    try {
      return await job(this.current.signal);
    } finally {
      this.current = undefined;
    }
  }
}

export interface Command {
  file: string;
  prefix: string[];
}
export function run(
  command: Command,
  args: string[],
  cwd: string,
  signal: AbortSignal,
  timeout = 15000,
  input = "",
) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>(
    (resolve, reject) => {
      if (signal.aborted) throw Error("Opération annulée.");
      const child = spawn(command.file, [...command.prefix, ...args], {
        cwd,
        shell: false,
        windowsHide: true,
      });
      let stdout = "",
        stderr = "",
        failure = "";
      child.stdout
        .setEncoding("utf8")
        .on("data", (s) => (stdout = (stdout + s).slice(-6000)));
      child.stderr
        .setEncoding("utf8")
        .on("data", (s) => (stderr = (stderr + s).slice(-6000)));
      child.stdin.on("error", (e) => {
        if ((e as NodeJS.ErrnoException).code !== "EPIPE") failure = e.message;
      });
      child.on("error", (e) => {
        failure = e.message;
      });
      function stop(message: string) {
        if (failure || child.exitCode !== null || !child.pid) return;
        failure = message;
        if (process.platform !== "win32") {
          child.kill("SIGKILL");
          return;
        }
        const killer = spawn(
          join(
            process.env.SystemRoot || "C:/Windows",
            "System32",
            "taskkill.exe",
          ),
          ["/PID", String(child.pid), "/T", "/F"],
          { windowsHide: true, shell: false, stdio: "ignore" },
        );
        killer
          .on("error", () => child.kill())
          .on("exit", (code) => {
            if (code) child.kill();
          });
      }
      const cancel = () => stop("Opération annulée.");
      signal.addEventListener("abort", cancel, { once: true });
      const timer = setTimeout(
        () =>
          stop(
            "Délai dépassé. Augmentez le délai dans Configuration ou réessayez.",
          ),
        timeout,
      );
      child.on("close", (code) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        if (failure) reject(Error(failure));
        else resolve({ code, stdout, stderr });
      });
      child.stdin.end(input, "utf8");
    },
  );
}
