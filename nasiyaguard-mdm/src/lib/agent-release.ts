/**
 * The published Android agent: ANDROID_AGENT_DIR holds agent.apk and agent.json. Read on each use, so a new
 * version is published by copying two files, without a deploy or restart.
 */
import * as fs from "node:fs/promises";
import * as path from "node:path";

export interface AgentRelease {
  versionCode: number;
  versionName: string;
  /** URL-safe base64 SHA-256 of the signing certificate: what the Android setup wizard checks. */
  signatureChecksum: string;
}

const dir = () => process.env.ANDROID_AGENT_DIR || "";

export async function getAgentRelease(): Promise<AgentRelease | null> {
  if (!dir()) return null;
  try {
    const r = JSON.parse(await fs.readFile(path.join(dir(), "agent.json"), "utf8")) as Partial<AgentRelease>;
    await fs.access(path.join(dir(), "agent.apk"));
    if (!Number.isInteger(r.versionCode) || !/^[\w-]{43}$/.test(r.signatureChecksum ?? "")) throw new Error("agent.json is not valid");
    return { versionCode: r.versionCode!, versionName: r.versionName ?? "", signatureChecksum: r.signatureChecksum! };
  } catch (err) {
    console.error("[agent-release]", err);
    return null;
  }
}

export const readAgentApk = () => fs.readFile(path.join(dir(), "agent.apk"));

export const agentApkUrl = (serverUrl: string) => `${serverUrl.replace(/\/$/, "")}/api/agent/apk`;
