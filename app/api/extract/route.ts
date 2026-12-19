import { cloudTasks } from "../../../lib/model.mjs";
import { parse, day } from "../../../lib/actions.mjs";
import { env } from "cloudflare:workers";
export async function POST(req: Request) {
  const input = (await req.json().catch(() => null)) as {
    notes?: string;
    today?: string;
  } | null;
  if (
    typeof input?.notes !== "string" ||
    !input.notes.trim() ||
    input.notes.length > 12000
  )
    return Response.json({ error: "Invalid notes" }, { status: 400 });
  const { notes } = input;
  const today = /^\d{4}-\d\d-\d\d$/.test(input.today || "")
    ? input.today!
    : day();
  const key = (env as { OPENAI_API_KEY?: string }).OPENAI_API_KEY;
  if (key)
    try {
      return Response.json({
        tasks: await cloudTasks(key, notes, today),
        mode: "OpenAI · GPT-4o mini",
      });
    } catch {
      /* Keep the rule fallback available on provider errors. */
    }
  return Response.json({ tasks: parse(notes, today), mode: "Rules" });
}
