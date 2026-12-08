import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { dateOffset, demoDay, roles, seed, taskStatus, type Role, type Workspace } from "@/lib/domain";
import { actionSchema, type Action } from "@/lib/inputs";
import { createPlan, summarize } from "@/lib/model";
import { AppError, database, makeSession, readSession, same, secret } from "@/lib/server";

export const runtime = "nodejs";
export const maxDuration = 60;
const cookie = "petcare_session";
const cookieOptions = { httpOnly: true, sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production", path: "/", maxAge: 604800 };

function board(state: Workspace, role: Role) {
  if (role === "owner") {
    return { ...state, stays: [], tasks: [], issues: [], handoffs: [],
      reports: state.reports.filter(report => report.publishedAt), role };
  }
  return { ...state, role };
}

function reply(value: unknown) {
  return NextResponse.json(value, { headers: { "Cache-Control": "no-store" } });
}

function fail(error: unknown) {
  if (error instanceof AppError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("PetCare request failed", error instanceof Error ? error.name : "unknown");
  return NextResponse.json({ error: "请求暂未完成，请稍后重试。" }, { status: 500 });
}

function need<T>(value: T | undefined, message = "这条记录不存在。"): T {
  if (!value) throw new AppError(message, 404);
  return value;
}

const permission: Partial<Record<Action["action"], Role[]>> = {
  reset: ["manager"], stay: ["manager"], plan: ["manager"], approve: ["manager"],
  complete: ["staff"], overdue: ["staff", "manager"], issue: ["staff", "manager"],
  resolve: ["staff", "manager"], handoff: ["manager", "staff"], accept: ["staff"],
  report: ["manager"], publish: ["manager"],
};

export async function GET(request: NextRequest) {
  try {
    const session = readSession(request.cookies.get(cookie)?.value);
    if (!session) return reply({ board: null });
    const saved = await database("read", session.id);
    return reply({ board: saved ? board(saved.state, session.role) : null });
  } catch (error) { return fail(error); }
}

async function processAction(state: Workspace, request: Action, id: string, role: Role) {
  const stayFor = (key: string) => need(state.stays.find(stay => stay.id === key), "找不到寄养档案。");
  const now = new Date().toISOString();
  const day = state.day;
  const actor = roles[role];
  switch (request.action) {
    case "stay": {
      if (request.end < request.start || request.end > dateOffset(request.start, 29))
        throw new AppError("请填写有效的寄养日期，最长 30 天。", 400);
      const existing = request.id ? stayFor(request.id) : undefined;
      if (state.stays.some(stay => stay.id !== request.id && stay.room === request.room &&
        stay.start <= request.end && stay.end >= request.start))
        throw new AppError("该房间在所选日期已有寄养订单。", 409);
      const { name, breed, room, start, end, requirements } = request;
      if (existing?.draft && (existing.requirements !== requirements || existing.start !== start || existing.end !== end))
        throw new AppError("计划已生成。请在 AI 照护计划页调整未确认的照护要求。", 400);
      const details = { name, breed, room, start, end, requirements };
      if (existing) Object.assign(existing, details);
      else {
        if (state.stays.length >= 15) throw new AppError("本演示最多支持 15 份档案。", 400);
        state.stays.push({ id: randomUUID(), ...details });
      }
      break;
    }
    case "plan": {
      const stay = stayFor(request.id);
      if (stay.approved) throw new AppError("该计划已经确认。", 409);
      stay.draft = await createPlan(id, request.requirements);
      stay.requirements = request.requirements;
      break;
    }
    case "approve": {
      const stay = stayFor(request.id);
      if (stay.approved) throw new AppError("该计划已经确认。", 409);
      need(stay.draft, "请先生成 AI 草稿。");
      if (!request.plan.items.length || request.plan.questions.length)
        throw new AppError("请至少保留一项任务，并处理完待确认项。", 400);
      stay.approved = request.plan;
      for (let date = stay.start; date <= stay.end; date = dateOffset(date, 1)) {
        for (const item of request.plan.items) state.tasks.push({ id: randomUUID(), stayId: stay.id, day: date, ...item });
      }
      break;
    }
    case "complete":
    case "overdue": {
      const task = need(state.tasks.find(item => item.id === request.id));
      if (task.completion) throw new AppError("任务已完成。", 409);
      if (task.day > day) throw new AppError("未来的任务尚未到执行日期。", 400);
      if (request.action === "complete") task.completion = { at: now, by: actor, note: request.note };
      else task.simulated = true;
      break;
    }
    case "issue": {
      stayFor(request.id);
      if (state.issues.length >= 100) throw new AppError("本演示的异常记录已达上限。", 400);
      state.issues.unshift({ id: randomUUID(), stayId: request.id, day, title: request.title,
        detail: request.detail, assignee: request.assignee, createdAt: now });
      break;
    }
    case "resolve": {
      const issue = need(state.issues.find(item => item.id === request.id));
      if (issue.resolvedAt) throw new AppError("该异常已经处理。", 409);
      issue.resolvedAt = now;
      issue.resolvedBy = actor;
      break;
    }
    case "handoff": {
      const stay = stayFor(request.id);
      const tasks = state.tasks.filter(item => item.stayId === stay.id && item.day <= day && (!item.completion || item.day === day));
      const issues = state.issues.filter(item => item.stayId === stay.id && !item.resolvedAt);
      const facts = { pet: stay.name, tasks: tasks.map(task => ({ date: task.day, time: task.time,
        task: task.title, status: taskStatus(task, demoDay()), result: task.completion?.note })), issues };
      const text = await summarize(id, "handoff", facts);
      state.handoffs.unshift({ id: randomUUID(), stayId: stay.id, day, text, createdAt: now, createdBy: actor });
      break;
    }
    case "accept": {
      const handoff = need(state.handoffs.find(item => item.id === request.id));
      if (handoff.acceptedAt) throw new AppError("交班已确认。", 409);
      handoff.acceptedAt = now;
      handoff.acceptedBy = actor;
      break;
    }
    case "report": {
      const stay = stayFor(request.id);
      if (request.day < stay.start || request.day > stay.end || request.day > day)
        throw new AppError("请选择入住期间已经到来的日期。", 400);
      const tasks = state.tasks.filter(task => task.stayId === stay.id && task.day === request.day)
        .sort((a, b) => a.time.localeCompare(b.time));
      const evidence = tasks.flatMap(task => task.completion ? [{ id: task.id, time: task.time,
        title: task.title, note: task.completion.note, at: task.completion.at }] : []);
      const pending = tasks.filter(task => !task.completion).map(task => ({ id: task.id,
        time: task.time, title: task.title, status: taskStatus(task, demoDay()) }));
      const text = await summarize(id, "report", { pet: stay.name, day: request.day, evidence, pending });
      state.reports = state.reports.filter(item => item.publishedAt || item.stayId !== stay.id || item.day !== request.day);
      state.reports.unshift({ id: randomUUID(), stayId: stay.id, name: stay.name, day: request.day,
        text, evidence, pending, createdAt: now });
      break;
    }
    case "publish": {
      const report = need(state.reports.find(item => item.id === request.id));
      if (report.publishedAt) throw new AppError("该版本已发布。", 409);
      if (report.pending.some(item => state.tasks.some(task => task.id === item.id && task.completion)))
        throw new AppError("有任务刚完成，请重新生成日报后发布。", 409);
      state.reports = state.reports.filter(item => item.id === report.id || item.day !== report.day || item.stayId !== report.stayId);
      report.text = request.text;
      report.publishedAt = now;
      break;
    }
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      throw new AppError("请求格式无效。", 415);
    const raw = await request.text();
    if (raw.length > 25000) throw new AppError("输入过长。", 413);
    const input = actionSchema.safeParse(JSON.parse(raw));
    if (!input.success) throw new AppError("请检查必填项、日期、时间和字数。", 400);
    const action = input.data;
    const session = readSession(request.cookies.get(cookie)?.value);
    if (action.action === "logout") {
      const response = reply({ board: null });
      response.cookies.delete(cookie);
      return response;
    }
    if (action.action === "login") {
      if (!same(action.code, secret("PETCARE_DEMO_CODE"))) throw new AppError("演示访问码不正确。", 401);
      const id = randomUUID();
      const saved = need((await database("create", id, { state: seed(), revision: 0 })) ?? undefined);
      const response = reply({ board: board(saved.state, "manager") });
      response.cookies.set(cookie, makeSession(id, "manager"), cookieOptions);
      return response;
    }
    if (!session) throw new AppError("请先进入演示工作台。", 401);
    const saved = await database("read", session.id);
    if (!saved) throw new AppError("演示已过期，请重新进入。", 401);
    if (action.action === "role") {
      const response = reply({ board: board(saved.state, action.role) });
      response.cookies.set(cookie, makeSession(session.id, action.role), cookieOptions);
      return response;
    }
    if (!permission[action.action]?.includes(session.role)) throw new AppError("当前角色没有这个操作权限。", 403);
    if (action.action === "reset") saved.state = seed();
    else await processAction(saved.state, action, session.id, session.role);
    const updated = need((await database("update", session.id, saved)) ?? undefined);
    return reply({ board: board(updated.state, session.role) });
  } catch (error) {
    if (error instanceof SyntaxError) return fail(new AppError("请求格式无效。", 400));
    return fail(error);
  }
}
