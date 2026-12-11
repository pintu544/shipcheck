import { test } from "node:test";
import assert from "node:assert";
import { isPrivateIp, assertPublicUrl, detectLoginWall, toMarkdown } from "../lib/checks.mjs";

test("private IPs blocked", () => {
  for (const ip of ["127.0.0.1","10.0.0.5","172.16.0.1","172.31.255.255","192.168.1.1","169.254.169.254","0.0.0.0","100.64.0.1","::1","fe80::1","fd00::1","::ffff:127.0.0.1"])
    assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ["8.8.8.8","1.1.1.1","172.32.0.1","2606:4700:4700::1111"])
    assert.equal(isPrivateIp(ip), false, ip);
});
test("SSRF guard rejects schemes, credentials, localhost, metadata IP", async () => {
  for (const u of ["file:///etc/passwd","ftp://example.com","https://user:pass@example.com/","http://localhost:3000/","http://169.254.169.254/latest/meta-data/","http://127.0.0.1/admin","not a url"])
    await assert.rejects(() => assertPublicUrl(u), undefined, u);
});
test("login wall detection", () => {
  assert.ok(detectLoginWall("https://x.vercel.app/login?next=/", ""));
  assert.ok(detectLoginWall("https://x.app/", '<input type="password">'));
  assert.equal(detectLoginWall("https://x.app/", "<h1>Hello demo</h1>"), null);
  assert.equal(detectLoginWall("https://x.app/authors", "<h1>Authors</h1>"), null);
});
test("markdown report", () => {
  const md = toMarkdown({ verdict: "NOT READY", checkedAt: "t", checks: [
    { name: "Live", state: "blocker", evidence: "HTTP 404", fix: "fix it" }] },
    { liveUrl: "a", repoUrl: "b", videoUrl: "c" });
  assert.match(md, /NOT READY/); assert.match(md, /Fix: fix it/);
});
