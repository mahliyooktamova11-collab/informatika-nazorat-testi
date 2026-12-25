import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://mahliyooktamova11-collab.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const response = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const normalizeOutput = (value: string | null | undefined) =>
  (value ?? "").replace(/\r\n/g, "\n").trim().split(/\s+/).filter(Boolean).join(" ");

type JudgeResult = {
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  memory?: number | null;
  status?: { id: number; description: string };
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function runOnJudge0(source: string, stdin: string, timeLimitMs: number, memoryLimitMb: number) {
  const apiUrl = (Deno.env.get("JUDGE0_API_URL") ?? "https://ce.judge0.com").replace(/\/$/, "");
  const apiToken = Deno.env.get("JUDGE0_AUTH_TOKEN");
  const authHeader = Deno.env.get("JUDGE0_AUTH_HEADER") ?? "X-Auth-Token";
  if (!apiToken) throw new Error("Judge0 server token is not configured.");

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  headers[authHeader] = apiToken;
  const created = await fetch(`${apiUrl}/submissions?base64_encoded=false&wait=false`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      source_code: source,
      language_id: 71,
      stdin,
      cpu_time_limit: Math.max(0.25, Math.min(10, timeLimitMs / 1000)),
      cpu_extra_time: 0.5,
      wall_time_limit: Math.max(1, Math.min(15, timeLimitMs / 1000 + 2)),
      memory_limit: Math.max(16, memoryLimitMb) * 1024,
      enable_network: false,
    }),
  });
  if (!created.ok) {
    if (created.status === 401) throw new Error("Judge0 API kaliti noto‘g‘ri yoki ruxsati yo‘q.");
    if (created.status === 429) throw new Error("Judge0 so‘rovlar limiti vaqtincha to‘ldi. Birozdan keyin qayta urinib ko‘ring.");
    throw new Error(`Judge0 so‘rovi bajarilmadi (HTTP ${created.status}).`);
  }
  const { token } = await created.json();
  if (!token) throw new Error("Judge0 submission token returned empty.");

  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(500);
    const check = await fetch(
      `${apiUrl}/submissions/${encodeURIComponent(token)}?base64_encoded=false&fields=stdout,stderr,compile_output,message,time,memory,status`,
      { headers },
    );
    if (!check.ok) throw new Error(`Judge0 natijasini olishda xato (HTTP ${check.status}).`);
    const result = await check.json() as JudgeResult;
    if (result.status?.id !== 1 && result.status?.id !== 2) return result;
  }
  throw new Error("Kod bajarilishi juda uzoq davom etdi. Qayta urinib ko‘ring.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response(405, { error: "Faqat POST so‘rovi qabul qilinadi." });

  const authorization = req.headers.get("Authorization") ?? "";
  const jwt = authorization.replace(/^Bearer\s+/i, "");
  if (!jwt) return response(401, { error: "Avval hisobingizga kiring." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return response(500, { error: "Platforma serveri sozlanmagan." });
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const { data: authData, error: authError } = await admin.auth.getUser(jwt);
  if (authError || !authData.user) return response(401, { error: "Hisob tasdiqlanmadi." });
  const user = authData.user;
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!profile || !["student", "teacher"].includes(profile.role)) {
    return response(403, { error: "Platformada hisobingiz topilmadi." });
  }

  let input: { action?: string; contest_id?: string; problem_id?: string; source_code?: string; stdin?: string; ai_declaration?: boolean };
  try { input = await req.json(); } catch { return response(400, { error: "So‘rov ma’lumotlari noto‘g‘ri." }); }
  const action = input.action;
  if (action === "create_student_accounts") {
    if (profile.role !== "teacher") return response(403, { error: "Hisoblarni faqat o‘qituvchi tayyorlay oladi." });
    const students = [
      { login: "muborak8", email: "muborak8@students.local", full_name: "Muborak (8-sinf)" },
      { login: "elnazar7", email: "elnazar7@students.local", full_name: "Elnazar (7-sinf)" },
    ];
    const accounts = [];
    for (const student of students) {
      const bytes = crypto.getRandomValues(new Uint8Array(18));
      const password = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      const { data: existing } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const oldUser = existing.users.find((candidate) => candidate.email === student.email);
      const created = oldUser
        ? await admin.auth.admin.updateUserById(oldUser.id, { password })
        : await admin.auth.admin.createUser({ email: student.email, password, email_confirm: true });
      if (created.error || !created.data.user) return response(500, { error: `${student.login} hisobi yaratilmadi.` });
      const { error: profileError } = await admin.from("profiles").upsert({
        id: created.data.user.id, full_name: student.full_name, role: "student",
      }, { onConflict: "id" });
      if (profileError) return response(500, { error: `${student.login} profili saqlanmadi.` });
      accounts.push({ login: student.login, password });
    }
    return response(200, { accounts, note: "Parollar faqat shu javobda ko‘rinadi. Nusxalab, shaxsiy tarzda yuboring." });
  }
  if (action === "join") {
    if (profile.role !== "student" || !input.contest_id) return response(400, { error: "O‘quvchi va musobaqa IDsi kerak." });
    const { data: contest } = await admin.from("contests").select("id,status,starts_at,duration_minutes").eq("id", input.contest_id).maybeSingle();
    if (!contest || contest.status !== "active" || !contest.starts_at) return response(409, { error: "Musobaqa hozir faol emas." });
    if (Date.now() > new Date(contest.starts_at).getTime() + contest.duration_minutes * 60_000) {
      return response(409, { error: "Musobaqa vaqti tugagan." });
    }
    const { error } = await admin.from("contest_participants").upsert({
      contest_id: contest.id, user_id: user.id, ai_declaration: input.ai_declaration === true,
    }, { onConflict: "contest_id,user_id", ignoreDuplicates: true });
    if (error) return response(500, { error: "Musobaqaga qo‘shilish saqlanmadi." });
    return response(200, { joined: true, starts_at: contest.starts_at, duration_minutes: contest.duration_minutes });
  }

  if (action !== "run" && action !== "submit") return response(400, { error: "Noma’lum amal." });
  if (!input.problem_id || typeof input.source_code !== "string") return response(400, { error: "Masala va Python kodi kerak." });
  if (input.source_code.length < 1 || input.source_code.length > 20_000) return response(413, { error: "Kod 1–20 000 belgi oralig‘ida bo‘lishi kerak." });

  const { data: problem } = await admin.from("problems").select("id,contest_id,points,time_limit_ms,memory_limit_mb").eq("id", input.problem_id).maybeSingle();
  if (!problem) return response(404, { error: "Masala topilmadi." });
  if (input.contest_id !== problem.contest_id) return response(400, { error: "Masala noto‘g‘ri musobaqaga tegishli." });
  const { data: contest } = await admin.from("contests").select("id,status,starts_at,duration_minutes").eq("id", problem.contest_id).maybeSingle();
  if (!contest) return response(404, { error: "Musobaqa topilmadi." });

  if (action === "run") {
    if (profile.role !== "student" || contest.status !== "active" || !contest.starts_at) {
      return response(409, { error: "Kod faqat faol olimpiada vaqtida ishga tushiriladi." });
    }
    const contestEnd = new Date(contest.starts_at).getTime() + contest.duration_minutes * 60_000;
    if (Date.now() > contestEnd) return response(409, { error: "Olimpiada vaqti tugagan." });
    const { data: participant } = await admin.from("contest_participants").select("id").eq("contest_id", contest.id).eq("user_id", user.id).maybeSingle();
    if (!participant) return response(403, { error: "Avval olimpiadaga qo‘shiling." });
    if (typeof input.stdin !== "string" || input.stdin.length > 10_000) return response(400, { error: "Kirish ma’lumoti noto‘g‘ri." });
    try {
      const result = await runOnJudge0(input.source_code, input.stdin, problem.time_limit_ms, problem.memory_limit_mb);
      return response(200, {
        status: result.status?.description ?? "Bajarildi",
        stdout: result.stdout ?? "",
        stderr: result.stderr ?? "",
        compile_output: result.compile_output ?? "",
        execution_time_ms: Math.round(Number(result.time ?? 0) * 1000),
        memory_kb: result.memory ?? null,
      });
    } catch (error) { return response(502, { error: error instanceof Error ? error.message : "Kod bajarilmadi." }); }
  }

  if (profile.role !== "student") return response(403, { error: "Topshiriqni faqat o‘quvchi hisobi yubora oladi." });
  if (contest.status !== "active" || !contest.starts_at) return response(409, { error: "Musobaqa faol emas." });
  const contestEnd = new Date(contest.starts_at).getTime() + contest.duration_minutes * 60_000;
  const now = Date.now();
  if (now > contestEnd) return response(409, { error: "Musobaqa vaqti tugagan." });
  const { data: participant } = await admin.from("contest_participants").select("id").eq("contest_id", contest.id).eq("user_id", user.id).maybeSingle();
  if (!participant) return response(403, { error: "Avval musobaqaga qo‘shiling." });

  const { data: cases, error: caseError } = await admin.from("problem_test_cases")
    .select("input_text,expected_output,position").eq("problem_id", problem.id).eq("is_sample", false).order("position");
  if (caseError || !cases?.length) return response(500, { error: "Yashirin tekshiruv testlari topilmadi." });
  try {
    const results = await Promise.all(cases.map((test) =>
      runOnJudge0(input.source_code!, test.input_text, problem.time_limit_ms, problem.memory_limit_mb)
    ));
    const passed = results.filter((result, index) =>
      result.status?.id === 3 && normalizeOutput(result.stdout) === normalizeOutput(cases[index].expected_output)
    ).length;
    const score = Math.floor(problem.points * passed / cases.length);
    const hadExecutionError = results.some((result) => (result.status?.id ?? 0) > 4);
    const status = passed === cases.length ? "accepted" : hadExecutionError && passed === 0 ? "error" : "wrong_answer";
    const executionTime = results.reduce((sum, result) => sum + Math.round(Number(result.time ?? 0) * 1000), 0);
    const solveSeconds = Math.max(0, Math.floor((now - new Date(contest.starts_at).getTime()) / 1000));
    const { error: saveError } = await admin.from("submissions").insert({
      contest_id: contest.id,
      problem_id: problem.id,
      user_id: user.id,
      source_code: input.source_code,
      status,
      tests_passed: passed,
      tests_total: cases.length,
      score,
      execution_time_ms: executionTime,
      solve_time_seconds: solveSeconds,
    });
    if (saveError) return response(500, { error: "Natija bazaga saqlanmadi." });
    return response(200, { status, tests_passed: passed, tests_total: cases.length, score, max_score: problem.points, execution_time_ms: executionTime, solve_time_seconds: solveSeconds });
  } catch (error) { return response(502, { error: error instanceof Error ? error.message : "Judge0 tekshiruvi bajarilmadi." }); }
});
