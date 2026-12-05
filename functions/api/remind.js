// functions/api/remind.js
// Evaluates due tasks & daily digests and sends HTML email reminders to kabir.rao@gmail.com

import { loadSettings } from "./settings.js";

function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getLocalDateParts(nowMs, timeZone) {
  const tz = timeZone || "Asia/Kolkata";
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const parts = {};
  for (const p of fmt.formatToParts(new Date(nowMs))) {
    parts[p.type] = p.value;
  }
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = parseInt(parts.hour, 10) % 24;
  const minute = parseInt(parts.minute, 10);
  return { dateStr, hour, minute };
}

function formatTaskDue(task) {
  if (!task.dueDate) return "";
  if (task.dueTime) return `${task.dueDate} at ${task.dueTime}`;
  return task.dueDate;
}

function renderTaskRow(t, highlightColor = "#2D5A3D") {
  const priorityColors = {
    high: { bg: "#FDECEA", text: "#C0392B", label: "HIGH" },
    medium: { bg: "#FEF3E2", text: "#D4750A", label: "MED" },
    low: { bg: "#EAF2EC", text: "#2D5A3D", label: "LOW" }
  };
  const p = t.priority ? priorityColors[t.priority] : null;
  const dueStr = formatTaskDue(t);
  const tags = (t.tags || []).map(tag => `#${escHtml(tag)}`).join(" ");

  return `
    <tr>
      <td style="padding: 12px 14px; border-bottom: 1px solid #ECE9E2;">
        <div style="font-size: 15px; font-weight: 500; color: #1A1814; line-height: 1.4;">
          ${t.pinned ? "📌 " : ""}${escHtml(t.text)}
          ${
            p
              ? `<span style="display:inline-block; margin-left:6px; font-size:10px; font-weight:700; padding:2px 7px; border-radius:99px; background:${p.bg}; color:${p.text}; vertical-align:middle;">${p.label}</span>`
              : ""
          }
        </div>
        ${
          dueStr || tags
            ? `<div style="margin-top: 4px; font-size: 12px; color: #7A756B;">
                ${dueStr ? `<span style="color:${highlightColor}; font-weight:600;">⏰ ${escHtml(dueStr)}</span>` : ""}
                ${dueStr && tags ? " &middot; " : ""}
                ${tags ? `<span>${tags}</span>` : ""}
               </div>`
            : ""
        }
        ${
          t.note
            ? `<div style="margin-top: 6px; padding: 8px 10px; background: #FAFAF7; border-left: 3px solid #D5D1C8; font-size: 12.5px; color: #5C5850; white-space: pre-wrap;">${escHtml(t.note)}</div>`
            : ""
        }
      </td>
    </tr>
  `;
}

function buildSection(title, color, items) {
  if (!items.length) return "";
  return `
    <div style="margin-top: 22px;">
      <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: ${color}; margin-bottom: 8px;">
        ${escHtml(title)} (${items.length})
      </div>
      <table width="100%" cellpadding="0" cellspacing="0" style="background: #FFFFFF; border: 1px solid #E6E2D8; border-radius: 10px; border-collapse: separate; overflow: hidden;">
        ${items.map(t => renderTaskRow(t, color)).join("")}
      </table>
    </div>
  `;
}

function buildEmailHtml({ title, subtitle, dueAlertTasks = [], overdueTasks = [], todayTasks = [], pinnedTasks = [], otherActiveCount = 0, appUrl }) {
  return `
  <!DOCTYPE html>
  <html>
  <body style="margin:0; padding:0; background:#F7F5F0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <div style="max-width: 580px; margin: 0 auto; padding: 28px 16px;">
      <div style="background: #FFFFFF; border: 1px solid #E6E2D8; border-radius: 14px; padding: 24px;">
        <div style="border-bottom: 1px solid #ECE9E2; padding-bottom: 16px;">
          <h1 style="margin: 0; font-size: 24px; font-weight: 600; color: #1A1814;">
            My <span style="color: #2D5A3D; font-style: italic;">Tasks</span>
          </h1>
          <p style="margin: 6px 0 0; font-size: 14px; color: #6E6A61;">${escHtml(subtitle)}</p>
        </div>

        <h2 style="margin: 18px 0 4px; font-size: 17px; color: #1A1814;">${escHtml(title)}</h2>

        ${buildSection("Due Right Now", "#C0392B", dueAlertTasks)}
        ${buildSection("Overdue — Needs Attention", "#C0392B", overdueTasks)}
        ${buildSection("Due Today", "#2D5A3D", todayTasks)}
        ${buildSection("Pinned / High Priority", "#D4750A", pinnedTasks)}

        ${
          otherActiveCount > 0
            ? `<p style="margin-top: 18px; font-size: 13px; color: #7A756B;">Plus <strong>${otherActiveCount}</strong> other active task${otherActiveCount === 1 ? "" : "s"} on your list.</p>`
            : ""
        }

        <div style="margin-top: 26px; text-align: center;">
          <a href="${escHtml(appUrl)}" style="display: inline-block; background: #2D5A3D; color: #FFFFFF; text-decoration: none; font-size: 14px; font-weight: 600; padding: 11px 22px; border-radius: 8px;">
            Open My Tasks →
          </a>
        </div>
      </div>
      <div style="text-align: center; margin-top: 14px; font-size: 11.5px; color: #9A958C;">
        Sent from your personal My Tasks list (${escHtml(appUrl)})
      </div>
    </div>
  </body>
  </html>
  `;
}

async function dispatchEmail(settings, { subject, html, text }) {
  const to = settings.email || "kabir.rao@gmail.com";

  if (settings.provider === "apps_script" && settings.webhookUrl) {
    const res = await fetch(settings.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to, subject, html, text })
    });
    const respText = await res.text();
    if (!res.ok) {
      throw new Error(`Webhook error (${res.status}): ${respText.slice(0, 200)}`);
    }
    let parsed = {};
    try { parsed = JSON.parse(respText); } catch {}
    if (parsed && parsed.ok === false) {
      throw new Error(parsed.error || "Apps Script returned error");
    }
    return { provider: "apps_script" };
  }

  if (settings.provider === "resend" && settings.resendApiKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.resendApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: settings.resendFrom || "My Tasks <onboarding@resend.dev>",
        to: [to],
        subject,
        html,
        text
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Resend error (${res.status})`);
    }
    return { provider: "resend", id: data.id };
  }

  // Fallback if one provider wasn't explicitly selected but credentials exist
  if (settings.webhookUrl) {
    return dispatchEmail({ ...settings, provider: "apps_script" }, { subject, html, text });
  }
  if (settings.resendApiKey) {
    return dispatchEmail({ ...settings, provider: "resend" }, { subject, html, text });
  }

  throw new Error(
    "Email delivery is not configured yet. Open Email Reminders settings in the app and paste either your Google Apps Script URL or a Resend API key."
  );
}

export async function handleReminderRun({ request, env, mode = "cron" }) {
  const url = new URL(request.url);
  const appUrl = `${url.protocol}//${url.host}/`;

  // Optional secret guard if CRON_SECRET is set in Cloudflare env
  if (env.CRON_SECRET && mode === "cron") {
    const authHeader = request.headers.get("Authorization") || "";
    const querySecret = url.searchParams.get("secret") || "";
    if (authHeader !== `Bearer ${env.CRON_SECRET}` && querySecret !== env.CRON_SECRET) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const settings = await loadSettings(env);
  const rawTasks = await env.TASKS_KV.get("tasks");
  const tasks = rawTasks ? JSON.parse(rawTasks) : [];
  const nowMs = Date.now();
  const { dateStr: todayStr, hour: localHour } = getLocalDateParts(nowMs, settings.timezone);

  const active = tasks.filter(t => !t.done);
  const overdueTasks = active.filter(t => t.dueDate && t.dueDate < todayStr);
  const todayTasks = active.filter(t => t.dueDate === todayStr);
  const focusExtras = active.filter(
    t => !t.dueDate && (t.pinned || t.priority === "high")
  );
  const shownIds = new Set(
    [...overdueTasks, ...todayTasks, ...focusExtras].map(t => t.id)
  );
  const otherActiveCount = active.filter(t => !shownIds.has(t.id)).length;

  // 1. Immediate Test / Manual Digest Now
  if (mode === "test" || mode === "digest_now") {
    const isTest = mode === "test";
    const subject = isTest
      ? `✅ Test Reminder — My Tasks (${active.length} active)`
      : `📋 Your Task Summary — ${overdueTasks.length ? `${overdueTasks.length} overdue, ` : ""}${todayTasks.length} due today`;

    const html = buildEmailHtml({
      title: isTest
        ? "Your email reminders are connected and working!"
        : "Here is what's on your plate right now",
      subtitle: `Summary for ${settings.email} (${todayStr})`,
      overdueTasks,
      todayTasks,
      pinnedTasks: focusExtras,
      otherActiveCount,
      appUrl
    });

    const text = `My Tasks Reminder (${todayStr})\nOverdue: ${overdueTasks.length}\nDue Today: ${todayTasks.length}\nTotal Active: ${active.length}\nOpen: ${appUrl}`;

    try {
      const result = await dispatchEmail(settings, { subject, html, text });
      settings.lastSentAt = nowMs;
      settings.lastError = null;
      await env.TASKS_KV.put("settings", JSON.stringify(settings));
      return Response.json({ ok: true, sent: true, to: settings.email, result });
    } catch (err) {
      settings.lastError = err.message;
      await env.TASKS_KV.put("settings", JSON.stringify(settings));
      return Response.json({ ok: false, error: err.message }, { status: 400 });
    }
  }

  // 2. Scheduled Cron Check: evaluate specific task reminder times & daily morning digest
  let tasksModified = false;
  const dueAlertTasks = [];

  if (settings.dueAlertsEnabled) {
    for (const t of active) {
      // Check explicit remindAt timestamp (e.g. snoozed or specific date+time)
      if (t.remindAt && nowMs >= t.remindAt && (!t.remindedAt || t.remindedAt < t.remindAt)) {
        dueAlertTasks.push(t);
        t.remindedAt = nowMs;
        tasksModified = true;
      }
    }
  }

  const shouldSendDailyDigest =
    settings.dailyDigestEnabled &&
    settings.lastDigestDate !== todayStr &&
    localHour >= (settings.dailyDigestHour ?? 9) &&
    (overdueTasks.length > 0 || todayTasks.length > 0 || focusExtras.length > 0 || active.length > 0);

  settings.lastCheckAt = nowMs;

  if (!dueAlertTasks.length && !shouldSendDailyDigest) {
    await env.TASKS_KV.put("settings", JSON.stringify(settings));
    return Response.json({
      ok: true,
      sent: false,
      reason: "No due alerts or pending daily digest at this time",
      todayStr,
      localHour
    });
  }

  try {
    let subject = "";
    let title = "";

    if (dueAlertTasks.length && !shouldSendDailyDigest) {
      const first = dueAlertTasks[0].text;
      subject =
        dueAlertTasks.length === 1
          ? `⏰ Reminder: ${first}`
          : `⏰ ${dueAlertTasks.length} Task Reminders: ${first} & more`;
      title = "Task Reminder";
    } else {
      const urgentCount = overdueTasks.length + todayTasks.length;
      subject = urgentCount
        ? `☀️ Morning Brief: ${urgentCount} task${urgentCount === 1 ? "" : "s"} due or overdue today`
        : `☀️ Morning Brief: ${active.length} active task${active.length === 1 ? "" : "s"} on your list`;
      title = "Good morning — here's your focus for today";
    }

    const html = buildEmailHtml({
      title,
      subtitle: `Daily reminder for ${todayStr}`,
      dueAlertTasks,
      overdueTasks: shouldSendDailyDigest || settings.overdueNudgeEnabled ? overdueTasks.filter(t => !dueAlertTasks.some(d => d.id === t.id)) : [],
      todayTasks: shouldSendDailyDigest ? todayTasks.filter(t => !dueAlertTasks.some(d => d.id === t.id)) : [],
      pinnedTasks: shouldSendDailyDigest ? focusExtras : [],
      otherActiveCount: shouldSendDailyDigest ? otherActiveCount : 0,
      appUrl
    });

    const textLines = [
      `${title} (${todayStr})`,
      ...dueAlertTasks.map(t => `⏰ DUE NOW: ${t.text}`),
      ...(shouldSendDailyDigest ? overdueTasks.map(t => `🔴 OVERDUE: ${t.text} (${t.dueDate})`) : []),
      ...(shouldSendDailyDigest ? todayTasks.map(t => `🟢 TODAY: ${t.text}`) : []),
      `\nOpen your tasks: ${appUrl}`
    ];

    const result = await dispatchEmail(settings, {
      subject,
      html,
      text: textLines.join("\n")
    });

    if (shouldSendDailyDigest) {
      settings.lastDigestDate = todayStr;
    }
    settings.lastSentAt = nowMs;
    settings.lastError = null;

    if (tasksModified) {
      await env.TASKS_KV.put("tasks", JSON.stringify(tasks));
    }
    await env.TASKS_KV.put("settings", JSON.stringify(settings));

    return Response.json({
      ok: true,
      sent: true,
      to: settings.email,
      dueAlertsSent: dueAlertTasks.length,
      dailyDigestSent: shouldSendDailyDigest,
      result
    });
  } catch (err) {
    settings.lastError = err.message;
    await env.TASKS_KV.put("settings", JSON.stringify(settings));
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const mode = url.searchParams.get("mode") || "cron";
  return handleReminderRun({ ...context, mode });
}

export async function onRequestPost(context) {
  let mode = "cron";
  try {
    const body = await context.request.clone().json();
    if (body && body.mode) mode = body.mode;
  } catch {}
  return handleReminderRun({ ...context, mode });
}
