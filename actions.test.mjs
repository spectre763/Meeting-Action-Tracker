import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "./lib/actions.mjs";
const extract = (s) => parse(s, "2026-12-19");
test("owner, weekday, and action", () =>
  assert.deepEqual(extract("Alex will send notes by Friday."), [
    {
      title: "Send notes",
      owner: "Alex",
      deadline: "2026-12-25",
      status: "To Do",
    },
  ]));
test("no inferred owner or deadline", () =>
  assert.deepEqual(extract("Book a room"), [
    { title: "Book a room", owner: "", deadline: "", status: "To Do" },
  ]));
test("relative and year rollover dates", () =>
  assert.deepEqual(
    extract("Amy: review tomorrow; Jim to send by Jan 4").map(
      (t) => t.deadline,
    ),
    ["2026-12-20", "2027-01-04"],
  ));
test("ignore ordinary discussion", () =>
  assert.deepEqual(extract("We talked about money."), []));
test("status markers", () =>
  assert.deepEqual(
    extract("Sam completed QA. Ali is working on migration.").map(
      (t) => t.status,
    ),
    ["Completed", "In Progress"],
  ));
test("invalid date stays in title", () =>
  assert.equal(extract("Fix bug by 31/02/2027")[0].deadline, ""));

import { cloudTasks, localTasks, decode } from "./lib/model.mjs";
const fixture = {
  title: "Share report",
  owner: "Asha",
  deadline: "2026-12-21",
  status: "To Do",
};
test("cloud request uses strict schema and sanitizes task fields", async () => {
  const rows = await cloudTasks(
    "mock",
    "notes",
    "2026-12-19",
    async (_, options) => {
      assert.equal(
        JSON.parse(options.body).response_format.json_schema.strict,
        true,
      );
      assert.equal(options.headers.Authorization, "Bearer mock");
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                tasks: [{ ...fixture, id: "forged" }],
              }),
            },
          },
        ],
      });
    },
  );
  assert.deepEqual(rows, [fixture]);
});
test("valid empty model output remains empty", () =>
  assert.deepEqual(decode('{"tasks":[]}'), []));
test("reject invalid calendar dates", () =>
  assert.throws(() =>
    decode(JSON.stringify({ tasks: [{ ...fixture, deadline: "2026-02-30" }] })),
  ));
test("release the local session on invalid output", async () => {
  let released = false;
  const model = {
    create: async () => ({
      prompt: async () => "{",
      destroy: () => {
        released = true;
      },
    }),
  };
  await assert.rejects(localTasks(model, "notes", "2026-12-19"));
  assert.ok(released);
});
test("local model receives notes and constraints", async () => {
  const model = {
    create: async () => ({
      prompt: async (text, opts) => {
        assert.equal(text, "notes");
        assert.ok(opts.responseConstraint);
        return JSON.stringify({ tasks: [fixture] });
      },
      destroy: () => {},
    }),
  };
  assert.deepEqual(await localTasks(model, "notes", "2026-12-19"), [fixture]);
});

const statuses = (text) => extract(text).map((t) => t.status);
const lanes = ["To Do", "In Progress", "Completed"];
test("future, present continuous, and past reports", () => {
  const rows = extract(
    "Priya will book the room. Alex is preparing slides by Friday. Sam has sent the report.",
  );
  assert.deepEqual(
    rows.map((t) => t.status),
    lanes,
  );
  assert.deepEqual(
    rows.map((t) => t.owner),
    ["Priya", "Alex", "Sam"],
  );
  assert.equal(rows[1].deadline, "2026-12-25");
});
test("section headings apply to list items only", () => {
  assert.deepEqual(
    statuses(
      "## To Do\n- Book meeting\n**In Progress:**\n- Mia: Test checkout\n- API integration\nCompleted:\n- Jo: Fix login",
    ),
    [lanes[0], lanes[1], lanes[1], lanes[2]],
  );
});
test("checkboxes and inline labels", () => {
  assert.deepEqual(
    statuses("- [ ] Ping finance\n- [~] Wireframes\n- [x] Deploy release"),
    lanes,
  );
  assert.deepEqual(
    statuses("To Do: invoice\n[In Progress] testing\n✅ report"),
    lanes,
  );
  assert.deepEqual(
    statuses(
      "Priya: Prepare deck - pending\nAlex: Review PR (in progress)\nSam: Fix bug | Status: Completed",
    ),
    lanes,
  );
});
test("future or negative wording is not evidence of completion", () => {
  assert.deepEqual(
    statuses(
      "Mia: not started yet. Jo: not completed. Ana: will be done tomorrow. Send updated proposal.",
    ),
    Array(4).fill("To Do"),
  );
});
test("separate clauses and progress verbs", () => {
  assert.deepEqual(
    statuses(
      "Jo will draft slides, Mia is testing the API and Dev has deployed the update.",
    ),
    lanes,
  );
  assert.deepEqual(
    statuses(
      "Alex has been working on login. Priya has already submitted the report.",
    ),
    lanes.slice(1),
  );
});
test("model default corrected by uniquely matching section labels", async () => {
  const model = {
    create: async () => ({
      prompt: async () => JSON.stringify({ tasks: [fixture] }),
      destroy() {},
    }),
  };
  const [row] = await localTasks(
    model,
    "Completed:\nAsha: Share report",
    "2026-12-19",
  );
  assert.equal(row.status, "Completed");
});
test("Nano retries rejected constraints with a fresh plain session", async () => {
  let sessions = 0;
  const model = {
    create: async () => {
      sessions++;
      return {
        destroy() {},
        prompt: async (text, options) => {
          if (options.responseConstraint)
            throw new DOMException("bad schema", "NotSupportedError");
          assert.ok(text.includes("my notes"));
          return JSON.stringify({ tasks: [fixture] });
        },
      };
    },
  };
  assert.deepEqual(await localTasks(model, "my notes", "2026-12-19"), [
    fixture,
  ]);
  assert.equal(sessions, 2);
});
test("Nano failures report the stage without leaking notes", async () => {
  const model = {
    create: async () => {
      throw new DOMException("private notes", "NotAllowedError");
    },
  };
  await assert.rejects(
    localTasks(model, "private notes", "2026-12-19"),
    /^Error: Gemini Nano failed during session creation \(permission denied\)$/,
  );
});
