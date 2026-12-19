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
