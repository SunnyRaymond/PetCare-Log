"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, ArrowDownRight, ArrowLeft, ArrowRight, Bell, CalendarDays, Check, CheckCircle2,
  ChevronDown, ChevronRight, ClipboardList, Clock3, Dog, FileText, House, LayoutDashboard,
  LoaderCircle, LogOut, PawPrint, Plus, RotateCcw, Sparkles, TriangleAlert, Users, X,
} from "lucide-react";
import { dateOffset, demoDay, demoRequirements, localTime, roles, showDate, taskStatus,
  type Board, type Plan, type Report, type Role, type Stay, type Task } from "@/lib/domain";
import type { Action } from "@/lib/inputs";

const navigation = [
  { key: "dashboard", label: "门店工作台", icon: LayoutDashboard },
  { key: "stays", label: "寄养档案", icon: Dog },
  { key: "plan", label: "AI 照护计划", icon: Sparkles },
  { key: "tasks", label: "照护任务", icon: ClipboardList },
  { key: "handoff", label: "异常与交班", icon: Users },
  { key: "reports", label: "宠主日报", icon: FileText },
] as const;
type Screen = typeof navigation[number]["key"];
type Run = (action: Action) => Promise<Board | null | undefined>;

function Brand() {
  return <div className="brand"><span className="brand-icon"><PawPrint size={23} /></span>
    <div><strong>宠护记</strong><small>PETCARE LOG</small></div></div>;
}

function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={"badge " + tone}>{children}</span>;
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><PawPrint size={21} />{children}</div>;
}

function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <section className="panel"><div className="panel-head"><h2>{title}</h2>{action}</div>{children}</section>;
}

function Forms({ children, onSubmit, className }: {
  children: ReactNode; onSubmit: (data: FormData) => void; className?: string;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  }
  return <form onSubmit={submit} className={className}>{children}</form>;
}
const val = (data: FormData, key: string) => String(data.get(key) ?? "");

function TaskRow({ task, pet, children }: { task: Task; pet?: string; children?: ReactNode }) {
  const status = taskStatus(task, demoDay());
  return <div className="task-row">
    <span className={"task-icon " + (task.completion ? "done" : status === "逾期" ? "late" : "")}>
      {task.completion ? <Check size={17} /> : <Clock3 size={17} />}
    </span>
    <div className="task-main"><strong>{task.time} · {task.title}</strong>
      <small>{[pet, task.completion ? task.completion.note : task.note].filter(Boolean).join(" · ")}</small>
      {task.completion && <small>{task.completion.by}于 {localTime(task.completion.at)} 打卡</small>}
    </div>
    <Badge tone={task.completion ? "green" : status === "逾期" ? "red" : "neutral"}>{status}</Badge>
    {children}
  </div>;
}

function Dashboard({ board, go }: { board: Board; go: (screen: Screen) => void }) {
  const tasks = board.tasks.filter(task => task.day === board.day).sort((a, b) => a.time.localeCompare(b.time));
  const staying = board.stays.filter(stay => stay.start <= board.day && stay.end >= board.day);
  const late = board.tasks.filter(task => taskStatus(task, demoDay()) === "逾期");
  const issues = board.issues.filter(item => !item.resolvedAt);
  const stats = [
    { label: "在住宠物", value: staying.length, sub: "当前入住", icon: PawPrint, tone: "mint", to: "stays" },
    { label: "今日任务", value: tasks.length, sub: "已完成 " + tasks.filter(t => t.completion).length + " 项", icon: ClipboardList, tone: "sand", to: "tasks" },
    { label: "逾期任务", value: late.length, sub: "需要尽快跟进", icon: Clock3, tone: "rose", to: "tasks" },
    { label: "待处理异常", value: issues.length, sub: "跟进与交班", icon: Activity, tone: "lilac", to: "handoff" },
  ] as const;
  const rooms = [...new Set(["A01", "A02", "A03", "B01", "B02", "B03", ...board.stays.map(s => s.room)])];
  return <>
    <div className="hero">
      <div className="hero-copy"><div className="hero-label"><PawPrint size={14} /> 青禾宠物旅馆</div>
        <h1>今天的照护，<br />有条不紊。</h1>
        <p>从入住到交班，把每一项照护记录下来。</p>
        <button className="hero-button" onClick={() => go(board.role === "manager" ? "plan" : "tasks")}>
          {board.role === "manager" ? <Sparkles size={16} /> : <ClipboardList size={16} />}
          {board.role === "manager" ? "打开 AI 照护计划" : "查看今日任务"}<ArrowRight size={16} />
        </button>
      </div>
      <div className="hero-image" role="img" aria-label="躺在软垫上的金毛犬" />
    </div>
    <div className="stats">{stats.map(({ icon: Icon, ...item }) => <button className="stat-card" key={item.label} onClick={() => go(item.to)}>
      <span className={"stat-icon " + item.tone}><Icon size={19} /></span><ArrowDownRight className="stat-arrow" size={16} />
      <span>{item.label}</span><strong>{item.value}</strong><small>{item.sub}</small>
    </button>)}</div>
    <div className="dashboard-grid">
      <Panel title="今日照护" action={<button className="link-btn" onClick={() => go("tasks")}>全部任务 <ChevronRight size={16} /></button>}>
        {tasks.length ? <div className="rows">{tasks.slice(0, 5).map(task => <TaskRow key={task.id} task={task}
          pet={board.stays.find(s => s.id === task.stayId)?.name} />)}</div> : <Empty>确认照护计划后，今天的任务会出现在这里。</Empty>}
      </Panel>
      <Panel title="寄养房态" action={<Badge tone="green">{staying.length} 间在住</Badge>}>
        <div className="rooms">{rooms.map(room => {
          const pet = staying.find(stay => stay.room === room);
          const reserved = board.stays.some(stay => stay.room === room && stay.start > board.day);
          return <div key={room} className={pet ? "occupied" : ""}><span><House size={15} /> {room}</span>
            <strong>{pet?.name ?? (reserved ? "已预订" : "空闲")}</strong></div>;
        })}</div>
      </Panel>
    </div>
  </>;
}

function Stays({ board, choose, run, busy }: { board: Board; choose: (stay: Stay) => void; run: Run; busy: string }) {
  const [edit, setEdit] = useState<Stay | "new" | null>(null);
  const selected = edit === "new" ? null : edit;
  return <div className="stack">
    <Panel title="寄养订单" action={board.role === "manager" && <button className="primary" onClick={() => setEdit("new")}><Plus size={16} /> 新建档案</button>}>
      <div className="stays">{board.stays.map(stay => <article className="stay-card" key={stay.id}>
        <div className="pet-avatar"><Dog size={24} /></div><div className="grow"><h3>{stay.name}</h3><span>{stay.breed} · {stay.room}</span></div>
        <Badge tone="green">{stay.start > board.day ? "已预订" : stay.end < board.day ? "已离店" : "在住"}</Badge>
        <p><CalendarDays size={16} /> {showDate(stay.start)} 至 {showDate(stay.end)}</p>
        <small>{stay.requirements || "照护要求待录入"}</small>
        {board.role === "manager" && <footer>
          <button className="secondary" onClick={() => setEdit(stay)}>编辑档案</button>
          <button className="link-btn" onClick={() => choose(stay)}>照护计划 <ChevronRight size={16} /></button>
        </footer>}
      </article>)}</div>
    </Panel>
    {edit && <Panel title={selected ? "编辑寄养档案" : "新建寄养档案"} action={<button className="icon-btn" aria-label="关闭编辑" onClick={() => setEdit(null)}><X size={19} /></button>}>
      <Forms key={selected?.id ?? "new"} className="form-grid" onSubmit={async data => {
        const saved = await run({ action: "stay", id: selected?.id, name: val(data, "name"), breed: val(data, "breed"),
          room: val(data, "room"), start: val(data, "start"), end: val(data, "end"), requirements: val(data, "requirements") });
        if (saved) setEdit(null);
      }}>
        <label>宠物姓名<input name="name" defaultValue={selected?.name} maxLength={28} required /></label>
        <label>品种<input name="breed" defaultValue={selected?.breed} maxLength={35} required /></label>
        <label>房间<input name="room" defaultValue={selected?.room} placeholder="例如 A02" maxLength={12} required /></label>
        <label>入住日期<input type="date" name="start" defaultValue={selected?.start ?? board.day} required /></label>
        <label>离店日期（含当日照护）<input type="date" name="end" defaultValue={selected?.end ?? dateOffset(board.day, 2)} required /></label>
        <label className="span">照护要求<textarea name="requirements" defaultValue={selected?.requirements} maxLength={1600} /></label>
        <button className="primary" disabled={!!busy}>保存档案</button>
      </Forms>
    </Panel>}
  </div>;
}

function StaySelect({ board, selected, setSelected }: { board: Board; selected: string; setSelected: (id: string) => void }) {
  return <label className="select-label">寄养档案<select value={selected} onChange={e => setSelected(e.target.value)}>
    {board.stays.map(stay => <option key={stay.id} value={stay.id}>{stay.name} · {stay.room}</option>)}
  </select></label>;
}

function PlanPanel({ stay, run, busy, done }: { stay: Stay; run: Run; busy: string; done: () => void }) {
  const [requirements, setRequirements] = useState(stay.requirements);
  const [draft, setDraft] = useState<Plan | undefined>(stay.approved ?? stay.draft);
  const approved = !!stay.approved;
  async function generate() {
    const data = await run({ action: "plan", id: stay.id, requirements });
    if (data) setDraft(data.stays.find(item => item.id === stay.id)?.draft);
  }
  return <div className="stack">
    <Panel title="照护要求" action={!approved && <button className="link-btn" onClick={() => setRequirements(demoRequirements)}>填入可乐示例</button>}>
      <div className="panel-body stack"><label>宠主原话<textarea value={requirements} onChange={e => setRequirements(e.target.value)}
        disabled={approved} maxLength={1600} placeholder="写下喂食、散步、禁忌和其他照护要求…" rows={4} /></label>
        {!approved && <button className="primary fit" disabled={!!busy || !requirements.trim()} onClick={generate}>
          {busy === "plan" ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}{busy === "plan" ? "正在解析照护要求…" : "生成 AI 草稿"}
        </button>}
      </div>
    </Panel>
    {draft && <Panel title={approved ? "已确认计划" : "照护计划草稿"} action={<Badge tone={approved ? "green" : "sand"}>
      {approved ? "已生成分日任务" : "待店长审核"}</Badge>}>
      <div className="panel-body stack">
        <div className="edit-tasks">{draft.items.map((item, index) => <div className="edit-task" key={index}>
          {(["time", "title", "note"] as const).map((field, i) => <label key={field}>{["执行时间", "照护项目", "执行备注"][i]}
            <input type={field === "time" ? "time" : "text"} value={item[field]} disabled={approved}
              maxLength={field === "title" ? 48 : 250} onChange={e => setDraft({ ...draft, items: draft.items.map((old, n) => n === index ? { ...old, [field]: e.target.value } : old) })} />
          </label>)}
          {!approved && <button className="icon-btn" aria-label="删除这项任务" onClick={() => setDraft({ ...draft, items: draft.items.filter((_, i) => i !== index) })}><X size={17} /></button>}
        </div>)}</div>
        {!approved && <button className="secondary fit" disabled={draft.items.length >= 20}
          onClick={() => setDraft({ ...draft, items: [...draft.items, { title: "", time: "09:00", note: "" }] })}><Plus size={15} /> 添加任务</button>}
        <label>照护禁忌<textarea rows={2} value={draft.restrictions.join("\n")} disabled={approved}
          onChange={e => setDraft({ ...draft, restrictions: e.target.value.split("\n") })} /></label>
        {!!draft.questions.length && <div className="callout"><TriangleAlert size={18} /><div><strong>需要人工确认</strong>
          <ul>{draft.questions.map((question, i) => <li key={i}>{question}</li>)}</ul>
          <button className="secondary" onClick={() => setDraft({ ...draft, questions: [] })}>已核对并处理</button>
        </div></div>}
        {approved ? <button className="primary fit" onClick={done}>查看照护任务 <ArrowRight size={16} /></button> :
          <button className="primary fit" disabled={!!busy || !draft.items.length || !!draft.questions.length}
            onClick={() => run({ action: "approve", id: stay.id, plan: { ...draft,
              restrictions: draft.restrictions.map(item => item.trim()).filter(Boolean) } })}>
            <Check size={17} /> 确认并生成任务</button>}
      </div>
    </Panel>}
  </div>;
}

function Tasks({ board, run, busy }: { board: Board; run: Run; busy: string }) {
  const [date, setDate] = useState(board.day);
  const [filter, setFilter] = useState("全部");
  const [active, setActive] = useState("");
  const tasks = board.tasks.filter(t => t.day === date && (filter === "全部" || taskStatus(t, demoDay()) === filter))
    .sort((a, b) => a.time.localeCompare(b.time));
  return <Panel title="照护日程" action={<input type="date" aria-label="任务日期" value={date} onChange={e => setDate(e.target.value)} />}>
    <div className="panel-body">
      <div className="filters">{["全部", "待执行", "逾期", "已完成"].map(value =>
        <button key={value} className={value === filter ? "chosen" : ""} onClick={() => setFilter(value)}>{value}</button>)}</div>
      {tasks.length ? tasks.map(task => <div key={task.id}>
        <TaskRow task={task} pet={board.stays.find(stay => stay.id === task.stayId)?.name}>
          {!task.completion && date <= board.day && <div className="row-actions">
            {board.role === "staff" && <button className="secondary" onClick={() => setActive(active === task.id ? "" : task.id)}>记录执行</button>}
            {!task.simulated && <button className="link-btn danger" disabled={!!busy}
              onClick={() => run({ action: "overdue", id: task.id })}>模拟逾期</button>}
          </div>}
        </TaskRow>
        {task.simulated && !task.completion && <p className="row-note">演示工具 · 已模拟逾期</p>}
        {active === task.id && !task.completion && <Forms className="inline-form" onSubmit={async data => {
          if (await run({ action: "complete", id: task.id, note: val(data, "note") })) setActive("");
        }}>
          <label>执行结果<input name="note" required maxLength={500} placeholder="例如：按计划喂食，食欲正常。" /></label>
          <button className="primary" disabled={!!busy}><Check size={16} /> 确认打卡</button>
        </Forms>}
      </div>) : <Empty>这个日期或状态下暂无任务。</Empty>}
    </div>
  </Panel>;
}

function Handoffs({ board, stay, run, busy }: { board: Board; stay: Stay; run: Run; busy: string }) {
  const [open, setOpen] = useState(false);
  const issues = board.issues.filter(issue => issue.stayId === stay.id);
  const handoffs = board.handoffs.filter(handoff => handoff.stayId === stay.id);
  return <div className="dashboard-grid aligned">
    <Panel title="异常记录" action={<button className="secondary" onClick={() => setOpen(!open)}><Plus size={15} /> 登记异常</button>}>
      {open && <Forms className="panel-body stack" onSubmit={async data => {
        if (await run({ action: "issue", id: stay.id, title: val(data, "title"), detail: val(data, "detail"),
          assignee: val(data, "assignee") })) setOpen(false);
      }}>
        <label>异常标题<input required name="title" maxLength={60} placeholder="例如：晚餐拒食" /></label>
        <label>情况说明<textarea required name="detail" maxLength={500} /></label>
        <label>跟进人<input required name="assignee" defaultValue="晚班照护员" maxLength={30} /></label>
        <button className="primary fit" disabled={!!busy}>保存异常</button>
      </Forms>}
      {issues.length ? <div className="entries">{issues.map(issue => <article className="entry" key={issue.id}>
        <div className="entry-head"><h3><TriangleAlert size={17} /> {issue.title}</h3><Badge tone={issue.resolvedAt ? "green" : "red"}>
          {issue.resolvedAt ? "已处理" : "待跟进"}</Badge></div>
        <p>{issue.detail}</p><small>{showDate(issue.day)} {localTime(issue.createdAt)} · 跟进人 {issue.assignee}</small>
        {issue.resolvedAt ? <small>{issue.resolvedBy}于 {localTime(issue.resolvedAt)} 标记处理完成</small> :
          <button className="secondary fit" disabled={!!busy} onClick={() => run({ action: "resolve", id: issue.id })}>标记已处理</button>}
      </article>)}</div> : !open && <Empty>还没有为这只宠物登记异常。</Empty>}
    </Panel>
    <Panel title="交班记录" action={<button className="primary" disabled={!!busy} onClick={() => run({ action: "handoff", id: stay.id })}>
      {busy === "handoff" ? <LoaderCircle className="spin" size={16} /> : <Sparkles size={16} />} 生成 AI 交班</button>}>
      {handoffs.length ? <div className="entries">{handoffs.map(item => <article className="entry" key={item.id}>
        <div className="entry-head"><small>{showDate(item.day)} {localTime(item.createdAt)} · {item.createdBy}</small>
          <Badge tone={item.acceptedAt ? "green" : "sand"}>{item.acceptedAt ? "已接班" : "待接班"}</Badge></div>
        <p className="multiline">{item.text}</p>
        {item.acceptedAt ? <small>{item.acceptedBy}于 {localTime(item.acceptedAt)} 确认</small> :
          board.role === "staff" && <button className="secondary fit" disabled={!!busy} onClick={() => run({ action: "accept", id: item.id })}>
            <Check size={16} /> 确认接班</button>}
      </article>)}</div> : <Empty>生成摘要后，照护员可确认接班。</Empty>}
    </Panel>
  </div>;
}

function ReportCard({ report, role, busy, run }: { report: Report; role: Role; busy: string; run: Run }) {
  const [draft, setDraft] = useState(report.text);
  return <Panel title={report.name + "的照护日报"} action={<Badge tone={report.publishedAt ? "green" : "sand"}>
    {report.publishedAt ? "已发布" : "待审核"}</Badge>}>
    <div className="panel-body stack">
      <div className="report-date"><CalendarDays size={16} />{showDate(report.day)} · 照护记录</div>
      {role === "manager" && !report.publishedAt ? <label>审核日报正文<textarea rows={5} maxLength={1600}
        value={draft} onChange={e => setDraft(e.target.value)} /></label> : <p className="multiline report-copy">{report.text}</p>}
      <div className="evidence">
        <h3><CheckCircle2 size={18} /> 已完成记录 <Badge tone="green">{report.evidence.length} 项</Badge></h3>
        {report.evidence.map(log => <div key={log.id}>
          <strong>{log.time} · {log.title}</strong><p>{log.note}</p><small>{localTime(log.at)} 打卡</small>
        </div>)}
        {!report.evidence.length && <p>暂无已完成记录。</p>}
      </div>
      {!!report.pending.length && <div className="evidence pending">
        <h3><Clock3 size={18} /> 生成时尚未完成 <Badge>{report.pending.length} 项</Badge></h3>
        {report.pending.map(item => <div key={item.id}><strong>{item.time} · {item.title}</strong><small>{item.status}</small></div>)}
      </div>}
      {role === "manager" && !report.publishedAt && <button className="primary fit" disabled={!!busy || !draft.trim()}
        onClick={() => run({ action: "publish", id: report.id, text: draft })}><Check size={17} /> 审核并发布</button>}
    </div>
  </Panel>;
}

function Reports({ board, stay, run, busy }: { board: Board; stay?: Stay; run: Run; busy: string }) {
  const [day, setDay] = useState(board.day);
  const reports = board.role === "owner" ? board.reports : board.reports.filter(report => report.stayId === stay?.id);
  return <div className="stack">
    {board.role === "manager" && stay && <Panel title="生成照护日报">
      <div className="panel-body inline-form">
        <label>照护日期<input type="date" value={day} max={stay.end < board.day ? stay.end : board.day} min={stay.start}
          onChange={e => setDay(e.target.value)} /></label>
        <button className="primary" disabled={!!busy || day < stay.start || day > stay.end || day > board.day}
          onClick={() => run({ action: "report", id: stay.id, day })}>
          {busy === "report" ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />} 生成 AI 日报</button>
      </div>
    </Panel>}
    {!reports.length ? <Panel title="照护记录"><Empty>{board.role === "owner" ? "店长发布后，您可以在这里查看照护日报。" : "暂无日报草稿。"}</Empty></Panel> :
      reports.map(report => <ReportCard key={report.id} report={report} role={board.role} busy={busy} run={run} />)}
  </div>;
}

const descriptions: Record<Screen, string> = {
  dashboard: "查看门店今日的寄养与照护进度。",
  stays: "管理入住房间、日期和个性化照护要求。",
  plan: "把宠主的照护要求整理成可审核的日程。",
  tasks: "查看每日安排，记录每项照护的执行结果。",
  handoff: "跟进异常事项，确认上一班的照护交接。",
  reports: "根据已保存的执行记录生成、审核和发布日报。",
};

export default function Home() {
  const [board, setBoard] = useState<Board | null>(null);
  const [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [selected, setSelected] = useState("cola");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reset, setReset] = useState(false);

  async function refresh() {
    try {
      const response = await fetch("/api/demo", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw Error(body.error);
      setBoard(body.board);
    } catch (issue) { setError(issue instanceof Error ? issue.message : "暂时无法读取工作台。"); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    function syncScreen() {
      const key = window.location.hash.slice(1);
      setScreen(navigation.find(item => item.key === key)?.key ?? "dashboard");
    }
    syncScreen();
    void refresh();
    window.addEventListener("hashchange", syncScreen);
    return () => window.removeEventListener("hashchange", syncScreen);
  }, []);

  function go(target: Screen) {
    setScreen(target);
    window.history.pushState(null, "", "#" + target);
    setError("");
    setNotice("");
  }

  const run: Run = async action => {
    if (busy) return;
    setBusy(action.action);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/demo", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action) });
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 409) await refresh();
        throw Error(body.error);
      }
      setBoard(body.board);
      if (action.action === "role" || action.action === "login") {
        const staffView = screen === "reports" || screen === "plan" ? "tasks" : screen;
        const start = action.action === "login" ? "dashboard" : screen;
        go(action.role === "owner" ? "reports" : action.role === "staff" ? (action.action === "login" ? "tasks" : staffView) : start);
      }
      if (action.action === "reset" || action.action === "login") {
        setSelected("cola");
        setReset(false);
        if (action.action === "reset") go("dashboard");
      }
      if (action.action === "approve") setNotice("计划已确认，分日任务已生成。");
      if (action.action === "publish") setNotice("日报已发布，可切换到宠主视图查看。");
      return body.board;
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "操作未完成，请稍后重试。");
    } finally { setBusy(""); }
  };

  if (loading) return <div className="loading"><LoaderCircle className="spin" size={25} /> 正在打开工作台…</div>;

  if (!board) return <main className="login">
    <section className="login-picture"><Brand /><h1>让每一次寄养<br />都有迹可循。</h1></section>
    <div className="login-content"><PawPrint className="login-paw" size={29} />
      <h1>选择你的角色</h1><p>进入青禾宠物旅馆，查看对应的照护工作。</p>
      {error && <p role="alert" className="feedback error">{error}</p>}
      <div className="login-roles">
        {([
          { role: "manager", icon: House, description: "登记寄养、审核计划和日报" },
          { role: "staff", icon: ClipboardList, description: "执行照护、跟进异常和交班" },
          { role: "owner", icon: PawPrint, description: "查看已发布的照护日报" },
        ] as const).map(({ role, icon: Icon, description }) =>
          <button className="login-role" key={role} disabled={!!busy} onClick={() => run({ action: "login", role })}>
            <span className="login-role-icon"><Icon size={21} /></span>
            <span className="grow"><strong>{roles[role]}视图</strong><small>{description}</small></span>
            {busy === "login" ? <LoaderCircle className="spin" size={17} /> : <ArrowRight size={17} />}
          </button>
        )}
      </div>
    </div>
  </main>;

  const current = board.role === "owner" ? "reports" : board.role === "staff" && screen === "plan" ? "tasks" : screen;
  const stay = board.stays.find(item => item.id === selected) ?? board.stays[0];
  const items = navigation.filter(item => board.role === "owner" ? item.key === "reports" : board.role === "staff" ?
    !["plan", "reports"].includes(item.key) : true);
  const effectiveScreen = items.some(item => item.key === current) ? current : "dashboard";
  const title = board.role === "owner" ? "宠主照护日报" : navigation.find(item => item.key === effectiveScreen)?.label;
  return <div className="shell">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="主要导航">{items.map(({ key, label, icon: Icon }) =>
        <button key={key} className={effectiveScreen === key ? "active" : ""} onClick={() => go(key)}
          aria-current={effectiveScreen === key ? "page" : undefined}><Icon size={19} /><span>{label}</span></button>)}</nav>
      <div className="sidebar-foot">
        {board.role === "manager" && <button className="sidebar-action" onClick={() => setReset(true)}><RotateCcw size={17} /> 重置演示</button>}
        <button className="sidebar-action" disabled={!!busy} onClick={() => run({ action: "logout" })}><LogOut size={17} /> 退出演示</button>
        <span className="store"><House size={17} /><b>青禾宠物旅馆</b></span>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <span className="breadcrumb">青禾宠物旅馆 <ChevronRight size={14} /> <b>{title}</b></span>
        <div className="top-actions"><span className="current-date"><CalendarDays size={16} />{showDate(board.day)}</span>
          <button className="icon-btn notification" aria-label="查看异常" onClick={() => go(board.role === "owner" ? "reports" : "handoff")}><Bell size={19} /></button>
          <label className="role-picker"><span className="role-avatar">{roles[board.role].slice(0, 1)}</span>
            <select aria-label="演示角色" disabled={!!busy} value={board.role} onChange={e => run({ action: "role", role: e.target.value as Role })}>
              {Object.entries(roles).map(([key, label]) => <option key={key} value={key}>{label}视图</option>)}
            </select><ChevronDown size={14} />
          </label>
        </div>
      </header>
      <main className="content">
        <div className="page-head"><div><h1>{title}</h1><p>{board.role === "owner" ? "查看宠物在寄养期间的已发布照护记录。" : descriptions[effectiveScreen]}</p></div>
          {stay && ["plan", "handoff", "reports"].includes(effectiveScreen) && board.role !== "owner" &&
            <StaySelect board={board} selected={stay.id} setSelected={setSelected} />}
        </div>
        {error && <div className="feedback error" role="alert"><TriangleAlert size={18} />{error}</div>}
        {notice && <div className="feedback success" role="status"><CheckCircle2 size={18} />{notice}</div>}
        {effectiveScreen === "dashboard" && <Dashboard board={board} go={go} />}
        {effectiveScreen === "stays" && <Stays board={board} run={run} busy={busy} choose={item => { setSelected(item.id); go("plan"); }} />}
        {effectiveScreen === "plan" && stay && <PlanPanel key={stay.id} stay={stay} run={run} busy={busy} done={() => go("tasks")} />}
        {effectiveScreen === "tasks" && <Tasks board={board} run={run} busy={busy} />}
        {effectiveScreen === "handoff" && stay && <Handoffs key={stay.id} board={board} stay={stay} run={run} busy={busy} />}
        {effectiveScreen === "reports" && <Reports key={stay?.id ?? "owner"} board={board} stay={stay} run={run} busy={busy} />}
      </main>
    </div>
    {reset && <div className="modal-backdrop"><div role="dialog" aria-modal="true" aria-labelledby="reset-title" className="modal">
      <h2 id="reset-title">重新开始演示？</h2><p>这会清除当前工作台的记录，并恢复可乐的三日寄养档案。</p>
      <div className="row-actions"><button className="secondary" onClick={() => setReset(false)}><ArrowLeft size={16} /> 返回</button>
        <button className="primary" disabled={!!busy} onClick={() => run({ action: "reset" })}>确认重置</button></div>
    </div></div>}
  </div>;
}
