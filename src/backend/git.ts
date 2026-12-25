import type { GitResult } from "@/host/contract";
import { host } from "@/host/transport";

export class Git {
  readonly #repo: string;

  constructor(repo: string) {
    this.#repo = repo;
  }

  /** git 을 실행하지 못했거나 끝나기 전에 끊겼으면 Error. */
  async run(args: string[]): Promise<GitResult> {
    const result = await host.call("git", { repo: this.#repo, args });
    if (result.code < 0) {
      throw new Error(result.stderr.trim() || `git ${args[0]}`);
    }
    return result;
  }

  /** 바이너리이거나 UTF-8 이 아니면 `null`. */
  readUntracked(path: string): Promise<string | null> {
    return host.call("readUntracked", { repo: this.#repo, path });
  }

  /** 종료 코드가 0 이 아니면 `null`. */
  async query(args: string[]): Promise<string | null> {
    const { code, stdout } = await this.run(args);
    return code === 0 ? stdout : null;
  }

  /** 종료 코드가 0 이 아니면 git 출력을 담은 Error. */
  async raw(args: string[]): Promise<string> {
    const { code, stdout, stderr } = await this.run(args);
    if (code !== 0) {
      throw new Error([stdout, stderr].map((text) => text.trim()).filter(Boolean).join("\n"));
    }
    return stdout;
  }
}