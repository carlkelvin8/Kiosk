import { envProblem, supabaseEnvCheck } from "../../../vite.env-check";

describe("supabase env check", () => {
  it("accepts real-looking values and empty ones", () => {
    expect(envProblem("VITE_SUPABASE_ANON_KEY", "sb_publishable_abc123-XYZ")).toBe("");
    expect(envProblem("VITE_SUPABASE_URL", "https://abc.supabase.co")).toBe("");
    expect(envProblem("VITE_SUPABASE_ANON_KEY", undefined)).toBe("");
  });

  it("rejects placeholder text that would break fetch headers", () => {
    expect(envProblem("VITE_SUPABASE_ANON_KEY", "<paste key from Settings → API>")).toMatch(/non-ASCII/);
    expect(envProblem("VITE_SUPABASE_ANON_KEY", "<key>")).toMatch(/placeholder/);
    expect(envProblem("VITE_SUPABASE_URL", "abc.supabase.co")).toMatch(/https/);
  });

  it("fails the build on a bad value", () => {
    const plugin = supabaseEnvCheck(() => ({ VITE_SUPABASE_ANON_KEY: "paste → here" }));
    expect(() => plugin.configResolved({ mode: "production", envDir: "/x", root: "/x" })).toThrow(/Bad Supabase env/);
  });
});
