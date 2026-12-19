export const states = ["To Do", "In Progress", "Completed"];
export function day(delta = 0, start = new Date()) {
  const d = new Date(start);
  d.setDate(d.getDate() + delta);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
const weekdays = "sun mon tue wed thu fri sat".split(" ");
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const month = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*";
const datePattern = new RegExp(
  String.raw`(?:^|\s|,)(?:(?:due(?: on)?|by|before|on|deadline)[: ]+)?(?:EOD )?(today|tomorrow|tonight|EOD|(?:next |this )?(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)|\d{4}-\d\d-\d\d|\d{1,2}/\d{1,2}(?:/\d{4})?|${month} \d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?|\d{1,2}(?:st|nd|rd|th)? ${month}(?:,? \d{4})?)\b`,
  "i",
);
function resolveDate(value, base) {
  const d = new Date(base + "T12:00:00"),
    s = value.toLowerCase();
  if (["today", "tomorrow", "tonight", "eod"].includes(s))
    return day(+(s === "tomorrow"), d);
  const w = weekdays.indexOf(s.split(" ").pop().slice(0, 3));
  if (w >= 0)
    return day((w - d.getDay() + 7) % 7 || (s.startsWith("next") ? 7 : 0), d);
  if (s.includes("-")) return day(0, new Date(s + "T12:00:00")) === s ? s : "";
  let [n, m, y] = s.match(/\d+/g).map(Number);
  if (!s.includes("/")) {
    y = m;
    m = months.indexOf(s.match(/[a-z]{3}/)[0]) + 1;
  }
  const date = new Date(y || d.getFullYear(), m - 1, n, 12);
  if (!y && date < d) date.setFullYear(date.getFullYear() + 1);
  return date.getDate() === n && date.getMonth() === m - 1 ? day(0, date) : "";
}
export function parse(notes, base = day()) {
  const tasks = [];
  for (let line of notes.split(
    /\n|;|[.!?]+(?:\s+|$)|\s+and\s+(?=[A-Z]\w+ (?:will|to|should|must) )/,
  )) {
    line = line.trim().replace(/^(?:[-*•]+|\d+[.)])\s*/, "");
    const explicit = /^(action|todo|task|\[)/i.test(line);
    const status = /\[x\]|\b(completed|done|finished)\b/i.test(line)
      ? states[2]
      : /in progress|working on|started/i.test(line)
        ? states[1]
        : states[0];
    line = line
      .replace(
        /^(?:(?:action(?: item)?|todo|task|done|completed|in progress)\s*[:–-]|\[[ x]?\])\s*/i,
        "",
      )
      .replace(/\s*[(\[]?(?:completed|done|in progress)[)\]]?$/i, "");
    const date = line.match(datePattern);
    const deadline = date ? resolveDate(date[1], base) : "";
    if (deadline) line = line.replace(date[0], " ").trim();
    let owner = "";
    const tag = line.match(
      /(?:assigned to|owner:?)\s+@?([\p{L}'-]+(?: [A-Z][a-z]+)?)|@([\p{L}.-]+)/u,
    );
    if (tag) {
      owner = tag[1] || tag[2];
      line = line.replace(tag[0], "").trim();
    }
    const who = line.match(
      /^([\p{L}'-]+(?:\s+[\p{L}'-]+){0,2}?)\s*(?::|[–—]| - |\s+(?:will|should|must|needs? to|has to|to|is going to|is working on|started|completed|finished|agreed to)\s+)\s*(.+)$/iu,
    );
    const verb =
      /^(?:please |we need to |remember to |need to )?(send|build|book|prepare|review|write|update|create|finalize|finalise|schedule|deploy|test|fix|follow|share|finish|submit|call|design|email|draft|check|plan|confirm|organize|complete|discuss|research|publish|launch|set|contact|deliver|collect|add|make|run|prepare|arrange|investigate|implement|upload|coordinate|revise|clean|merge|order|resolve|report|track|present|approve|reach|get|notify|provide|work|assign|release)\b/i;
    if (who && !verb.test(who[1]) && !owner) {
      owner =
        /^(we|i|team|someone|need|please|he|she|they|notes|meeting|decision)$/i.test(
          who[1],
        )
          ? ""
          : who[1];
      line = who[2].replace(/^the /i, "");
    } else if (
      !explicit &&
      !owner &&
      !verb.test(line) &&
      !deadline &&
      status === states[0]
    )
      continue;
    line = line
      .replace(/^(?:will |to |please |we need to |remember to |need to )/i, "")
      .replace(/^[\s,|:–-]+|[\s,|:–-]+$/g, "")
      .replace(/ +/g, " ");
    if (
      line &&
      !/^(?:meeting notes|action items|agenda|decisions|next steps)$/i.test(
        line,
      )
    )
      tasks.push({
        title: line[0].toUpperCase() + line.slice(1),
        owner,
        deadline,
        status,
      });
  }
  return tasks;
}
