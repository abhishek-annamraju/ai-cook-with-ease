import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { isPrivateAddress, safeFetch } from "./fetch-guard";

describe("SSRF guard", () => {
  it.each(["127.0.0.1", "10.1.2.3", "192.168.1.1", "172.16.0.5", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0"])("%s is private", (ip) =>
    expect(isPrivateAddress(ip)).toBe(true),
  );
  it.each(["8.8.8.8", "142.250.1.1", "2606:4700::1111"])("%s is public", (ip) => expect(isPrivateAddress(ip)).toBe(false));
  it("refuses metadata and localhost URLs before fetching", async () => {
    await expect(safeFetch("http://169.254.169.254/latest/meta-data")).rejects.toThrow();
    await expect(safeFetch("http://localhost:3000/admin")).rejects.toThrow();
    await expect(safeFetch("file:///etc/passwd")).rejects.toThrow();
  });
});
