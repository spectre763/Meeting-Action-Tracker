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
// Explicit row labels outrank wording, then section defaults.
const label =
  /^(?:to[ -]?do|pending|not started|open|in[ -]?progress|ongoing|under[ -]?way|wip|doing|completed?|done|finished|closed)$/i;
function category(value) {
  if (/^(?:completed?|done|finished|closed|x|✅|✔|✓)$/i.test(value))
    return states[2];
  if (
    /^(?:in[ -]?progress|ongoing|under[ -]?way|wip|doing|🔄|🟡|⏳|🚧|~|-)$/i.test(
      value,
    )
  )
    return states[1];
  return states[0];
}
const past =
  "sent|submitted|delivered|shared|deployed|implemented|fixed|resolved|released|published|shipped|updated|created|designed|prepared|approved|reviewed|tested|finali[sz]ed|uploaded|merged|launched|built|wrote|written|made|closed|booked|scheduled|drafted|despatched|pushed|signed off|wrapped up";
const finished = new RegExp(
  "\\b(?:" + past + "|completed|finished|done)\\b",
  "i",
);
const active =
  /\b(?:in[ -]?progress|ongoing|under[ -]?way|wip|working on|started|began|in development|in review|in testing|partially (?:done|completed)|(?:is|are|am|currently|still|busy|been) (?:currently |still |actively )?[a-z]+ing|\d{1,2}% complete)\b/i;
const future =
  /\b(?:will|should|must|needs? to|going to|not (?:yet )?started|hasn't started|yet to|not begun|not in progress|pending|to be (?:done|completed|finished))\b/i;
function infer(text) {
  if (future.test(text)) return states[0];
  if (active.test(text)) return states[1];
  if (/\b(?:not|never|hasn't|haven't|isn't) (?:yet )?\w+/i.test(text))
    return states[0];
  if (
    /^(?:(?:[^:]+):\s*)?(?:please )?(?:send|share|review|prepare|create|submit|check|deploy|test|update)\b/i.test(
      text,
    )
  )
    return;
  if (
    finished.test(text) ||
    /\b(?:has|have) (?:already |just )?\w+ed\b/i.test(text)
  )
    return states[2];
}
const actor = new RegExp(
  "^([\\p{L}'-]+(?: [\\p{L}'-]+){0,1}?) (?:has |have |had )?(?:already |just |successfully )?(?:(?:is|are|am|has been|been) (?:currently |still |actively )?(?:working on |(?=[a-z]+ing\\b))|(?:started|began|completed|finished) (?:working on )?|(?=(?:" +
    past +
    ")\\b)|(?:is )?currently (?=[a-z]+ing\\b))(.+)$",
  "iu",
);
const marker = /^(?:\[([ xX~-]?)\]|(✅|✔|✓|🔄|🟡|⏳|🚧|⬜|☐))\s*/u;
export function parse(notes, base = day()) {
  const tasks = [];
  let section;
  for (let line of notes.split(
    /\n|;|[.!?]+(?:\s+|$)|(?:,\s*(?:and )?|\s+(?:and|while)\s+)(?=[A-Z][\w'-]+ (?:will|to|should|must|is|has|started|completed|finished|sent|fixed|submitted) )/,
  )) {
    line = line
      .replace(/\*\*/g, "")
      .trim()
      .replace(/^(?:[-*•#]+|\d+[.)])\s*/, "");
    if (!line) continue;
    const mark = line.match(marker);
    let row = mark ? category(mark[1] ?? mark[2]) : undefined;
    if (mark) line = line.slice(mark[0].length).trim();
    const heading = line
      .replace(/:$/, "")
      .trim()
      .replace(/ tasks$/i, "")
      .replace(/^\[(.+)\]$/, "$1");
    if (label.test(heading)) {
      section = category(heading);
      continue;
    }
    if (
      /^(?:meeting notes|action items|agenda|decisions|next steps|updates|blockers|notes|tasks):?$/i.test(
        line,
      )
    ) {
      section = undefined;
      continue;
    }
    const prefix = line.match(
      /^\[([^\]]+)\]\s*|^([^:–—]{2,24}?)(?:\s*[:–—]| - )\s*/,
    );
    if (prefix && label.test((prefix[1] || prefix[2]).trim())) {
      row = category((prefix[1] || prefix[2]).trim());
      line = line.slice(prefix[0].length);
    }
    const date = line.match(datePattern);
    const deadline = date ? resolveDate(date[1], base) : "";
    if (deadline) line = line.replace(date[0], " ").trim();
    line = line.replace(/\s*[-–—|,]?\s*status\s*:\s*/i, " - ");
    const suffix = line.match(
      /(?:\s*[(\[]|\s*[,|–—-]\s*|\s+(?:status\s*:\s*|is |was |has been ))(to[ -]?do|pending|not started|in[ -]?progress|ongoing|underway|wip|completed?|done|finished|closed)[)\]]?$/i,
    );
    if (
      suffix &&
      !/^(?:not started|not completed)$/i.test(line) &&
      !/\b(?:not|never|will be|should be|to be)\b/i.test(line)
    ) {
      row = category(suffix[1]);
      line = line.slice(0, suffix.index).trim();
    }
    const explicit = !!(row || section) || /^(action|todo|task|\[)/i.test(line);
    const status = row ?? section ?? infer(line) ?? states[0];
    line = line.replace(/^(?:action(?: item)?|todo|task)\s*[:–-]\s*/i, "");
    let owner = "";
    const tag = line.match(
      /(?:[Aa]ssigned to|[Oo]wner:?)\s+@?([\p{L}'-]+(?: [A-Z][a-z]+)?)|@([\p{L}.-]+)/u,
    );
    if (tag) {
      owner = tag[1] || tag[2];
      line = line.replace(tag[0], "").trim();
    }
    const who =
      line.match(actor) ||
      line.match(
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
      line = who[2]
        .replace(
          /^(?:has |have )?(?:already )?(?:completed|finished|started|is working on) /i,
          "",
        )
        .replace(/^the /i, "");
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
