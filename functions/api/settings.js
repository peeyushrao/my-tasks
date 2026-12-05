// functions/api/settings.js
// Stores and retrieves reminder settings in Cloudflare KV (TASKS_KV)

export const DEFAULT_SETTINGS = {
  email: "kabir.rao@gmail.com",
  provider: "apps_script", // "apps_script" | "resend"
  webhookUrl: "",
  resendApiKey: "",
  resendFrom: "My Tasks <onboarding@resend.dev>",
  timezone: "Asia/Kolkata",
  dailyDigestEnabled: true,
  dailyDigestHour: 9, // 9:00 AM local time
  dueAlertsEnabled: true,
  overdueNudgeEnabled: true,
  lastDigestDate: null,
  lastCheckAt: null,
  lastSentAt: null,
  lastError: null
};

export async function loadSettings(env) {
  const raw = await env.TASKS_KV.get("settings");
  const saved = raw ? JSON.parse(raw) : {};
  const merged = { ...DEFAULT_SETTINGS, ...saved };
  // Allow Cloudflare Pages environment variable fallbacks if configured
  if (!merged.resendApiKey && env.RESEND_API_KEY) {
    merged.resendApiKey = env.RESEND_API_KEY;
    if (!saved.provider) merged.provider = "resend";
  }
  if (!merged.webhookUrl && env.EMAIL_WEBHOOK_URL) {
    merged.webhookUrl = env.EMAIL_WEBHOOK_URL;
  }
  if (env.REMINDER_EMAIL && !saved.email) {
    merged.email = env.REMINDER_EMAIL;
  }
  return merged;
}

function maskSecret(val) {
  if (!val) return "";
  if (val.length <= 8) return "••••••••";
  return val.slice(0, 4) + "••••••••" + val.slice(-4);
}

export async function onRequestGet({ env }) {
  try {
    const s = await loadSettings(env);
    return Response.json({
      settings: {
        email: s.email,
        provider: s.provider,
        hasWebhookUrl: !!s.webhookUrl,
        webhookUrlMasked: maskSecret(s.webhookUrl),
        hasResendApiKey: !!s.resendApiKey,
        resendApiKeyMasked: maskSecret(s.resendApiKey),
        resendFrom: s.resendFrom,
        timezone: s.timezone,
        dailyDigestEnabled: s.dailyDigestEnabled,
        dailyDigestHour: s.dailyDigestHour,
        dueAlertsEnabled: s.dueAlertsEnabled,
        overdueNudgeEnabled: s.overdueNudgeEnabled,
        lastDigestDate: s.lastDigestDate,
        lastCheckAt: s.lastCheckAt,
        lastSentAt: s.lastSentAt,
        lastError: s.lastError
      }
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const current = await loadSettings(env);

    const updated = {
      ...current,
      email: (body.email ?? current.email).trim() || "kabir.rao@gmail.com",
      provider: body.provider ?? current.provider,
      timezone: body.timezone ?? current.timezone,
      dailyDigestEnabled: body.dailyDigestEnabled ?? current.dailyDigestEnabled,
      dailyDigestHour:
        typeof body.dailyDigestHour === "number"
          ? body.dailyDigestHour
          : current.dailyDigestHour,
      dueAlertsEnabled: body.dueAlertsEnabled ?? current.dueAlertsEnabled,
      overdueNudgeEnabled: body.overdueNudgeEnabled ?? current.overdueNudgeEnabled,
      resendFrom: (body.resendFrom ?? current.resendFrom).trim() || DEFAULT_SETTINGS.resendFrom
    };

    // Only overwrite secrets if the client explicitly provides a new non-masked value
    if (typeof body.webhookUrl === "string" && !body.webhookUrl.includes("••••")) {
      updated.webhookUrl = body.webhookUrl.trim();
    }
    if (typeof body.resendApiKey === "string" && !body.resendApiKey.includes("••••")) {
      updated.resendApiKey = body.resendApiKey.trim();
    }

    await env.TASKS_KV.put("settings", JSON.stringify(updated));
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
