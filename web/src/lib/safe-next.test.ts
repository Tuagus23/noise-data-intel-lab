import assert from "node:assert/strict";
import test from "node:test";
import { safeNextPath } from "./safe-next.ts";

const origin = "https://app.test";

test("keeps same-origin paths", () => {
  assert.equal(safeNextPath("/#simulasi", origin), "/#simulasi");
  assert.equal(safeNextPath("/kicked?x=1", origin), "/kicked?x=1");
  assert.equal(safeNextPath(null, origin), "/");
});

test("rejects paths that leave the site", () => {
  for (const next of ["//evil.example", "/\\evil.example", "/\t/evil.example", "https://evil.example/", "http://[", "javascript:alert(1)"]) {
    assert.equal(safeNextPath(next, origin), "/", next);
  }
});
