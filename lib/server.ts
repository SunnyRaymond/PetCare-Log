import { createHmac, timingSafeEqual } from "node:crypto";
import type { Role, Workspace } from "./domain";

export class AppError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function secret(name: string) {
  const value = process.env[name];
  if (!value) throw new AppError("应用连接尚未配置。", 503);
  return value;
}

export function same(a: string, b: string) {
  const hmac = (value: string) => createHmac("sha256", secret("PETCARE_DB_SECRET")).update(value).digest();
  return timingSafeEqual(hmac(a), hmac(b));
}

const roles = ["manager", "staff", "owner"];
type Session = { id: string; role: Role; expires: number };

function sign(payload: string) {
  return createHmac("sha256", secret("PETCARE_DB_SECRET")).update("session:" + payload).digest("base64url");
}

export function makeSession(id: string, role: Role) {
  const payload = Buffer.from(JSON.stringify({ id, role, expires: Date.now() + 604800000 })).toString("base64url");
  return payload + "." + sign(payload);
}

export function readSession(cookie?: string): Session | undefined {
  if (!cookie) return;
  const [payload, signature] = cookie.split(".");
  if (!signature || !same(sign(payload), signature)) return;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (roles.includes(session.role) && session.expires > Date.now()) return session;
  } catch { return; }
}

type Record = { revision: number; state: Workspace };
export async function database(operation: "read" | "create" | "update", id: string, record?: Record): Promise<Record | null>;
export async function database(operation: "model", id: string): Promise<{ allowed: boolean }>;
export async function database(operation: string, id: string, record?: Record) {
  const key = secret("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  const result = await fetch(secret("NEXT_PUBLIC_SUPABASE_URL") + "/rest/v1/rpc/petcare_workspace", {
    method: "POST", cache: "no-store",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({
      p_secret: secret("PETCARE_DB_SECRET"), p_operation: operation, p_id: id,
      p_revision: record?.revision, p_state: record?.state,
    }), signal: AbortSignal.timeout(12000),
  });
  if (!result.ok) {
    const issue = await result.json().catch(() => ({}));
    if (issue.code === "40001") throw new AppError("页面数据刚刚更新。已刷新，请重试。", 409);
    throw new AppError("暂时无法连接照护数据，请稍后重试。", 503);
  }
  return result.json();
}
