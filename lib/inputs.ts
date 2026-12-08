import { z } from "zod";

const id = z.string().min(1).max(80);
const day = z.iso.date();
const text = (limit: number) => z.string().trim().min(1).max(limit);

export const planSchema = z.object({
  items: z.array(z.object({
    title: text(48), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), note: z.string().max(250),
  })).max(20),
  restrictions: z.array(text(150)).max(12),
  questions: z.array(text(150)).max(12),
});

const role = z.enum(["manager", "staff", "owner"]);

export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("login"), role }),
  z.object({ action: z.literal("role"), role }),
  z.object({ action: z.literal("logout") }),
  z.object({ action: z.literal("reset") }),
  z.object({ action: z.literal("stay"), id: id.optional(), name: text(28), breed: text(35),
    room: text(12), start: day, end: day, requirements: z.string().trim().max(1600) }),
  z.object({ action: z.literal("plan"), id, requirements: text(1600) }),
  z.object({ action: z.literal("approve"), id, plan: planSchema }),
  z.object({ action: z.literal("complete"), id, note: text(500) }),
  z.object({ action: z.literal("overdue"), id }),
  z.object({ action: z.literal("issue"), id, title: text(60), detail: text(500), assignee: text(30) }),
  z.object({ action: z.literal("resolve"), id }),
  z.object({ action: z.literal("handoff"), id }),
  z.object({ action: z.literal("accept"), id }),
  z.object({ action: z.literal("report"), id, day }),
  z.object({ action: z.literal("publish"), id, text: text(1600) }),
]);
export type Action = z.infer<typeof actionSchema>;
