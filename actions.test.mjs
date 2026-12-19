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
