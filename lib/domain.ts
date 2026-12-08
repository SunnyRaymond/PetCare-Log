export const roles = { manager: "店长", staff: "照护员", owner: "宠主" } as const;
export type Role = keyof typeof roles;
export type Plan = {
  items: { title: string; time: string; note: string }[];
  restrictions: string[];
  questions: string[];
};
export type Stay = {
  id: string;
  name: string;
  breed: string;
  room: string;
  start: string;
  end: string;
  requirements: string;
  draft?: Plan;
  approved?: Plan;
};
export type Task = {
  id: string; stayId: string; day: string; time: string; title: string; note: string;
  simulated?: boolean;
  completion?: { at: string; by: string; note: string };
};
export type Issue = {
  id: string; stayId: string; day: string; title: string; detail: string;
  assignee: string; createdAt: string; resolvedAt?: string; resolvedBy?: string;
};
export type Handoff = {
  id: string; stayId: string; day: string; text: string; createdAt: string;
  createdBy: string; acceptedAt?: string; acceptedBy?: string;
};
export type Report = {
  id: string; stayId: string; name: string; day: string; text: string;
  evidence: { id: string; time: string; title: string; note: string; at: string }[];
  pending: { id: string; time: string; title: string; status: string }[];
  createdAt: string; publishedAt?: string;
};
export type Workspace = {
  day: string;
  stays: Stay[];
  tasks: Task[];
  issues: Issue[];
  handoffs: Handoff[];
  reports: Report[];
};
export type Board = Workspace & { role: Role };

export const demoRequirements = "每天上午8点、下午6点喂食，晚上7点散步，不吃鸡肉，出现拒食情况需记录并告知店长。";

export function dateOffset(date: string, days: number) {
  const result = new Date(date + "T00:00:00Z");
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function demoDay() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
}

export function seed(day = demoDay()): Workspace {
  return {
    day, stays: [{
      id: "cola", name: "可乐", breed: "金毛犬", room: "A01", start: day,
      end: dateOffset(day, 2), requirements: "",
    }], tasks: [], issues: [], handoffs: [], reports: [],
  };
}

export function taskStatus(task: Task, day: string) {
  if (task.completion) return "已完成";
  if (task.simulated) return "逾期";
  const now = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date());
  return task.day + task.time < day + now ? "逾期" : "待执行";
}

export function showDate(value: string) {
  return value.slice(5, 7).replace(/^0/, "") + "月" + value.slice(8, 10).replace(/^0/, "") + "日";
}

export function localTime(timestamp: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(timestamp));
}
