// Shared by apps/kiosk and apps/admin vite configs. Kept free of a `vite` import so it type-checks from the repo root.

/** Problem with a Supabase env value, or "" if it is usable. Values end up in HTTP headers, so they must be plain printable ASCII. */
export function envProblem(name: string, value: string | undefined): string {
  if (!value) return "";
  if (!/^[\x21-\x7e]+$/.test(value)) return `${name} contains spaces or non-ASCII characters (is it still the placeholder text?)`;
  if (/[<>]/.test(value)) return `${name} looks like a placeholder; paste the real value`;
  if (name.endsWith("_URL") && !/^https:\/\/\S+$/.test(value)) return `${name} must be an https:// URL`;
  return "";
}

type LoadEnv = (mode: string, envDir: string, prefix: string) => Record<string, string>;

/** Vite plugin: fails a build when a Supabase env value would break every request at runtime. */
export function supabaseEnvCheck(loadEnv: LoadEnv) {
  return {
    name: "supabase-env-check",
    apply: "build" as const,
    configResolved(config: { mode: string; envDir: string | false; root: string }) {
      const env = loadEnv(config.mode, config.envDir || config.root, "VITE_");
      const problems = ["VITE_SUPABASE_URL", "VITE_SUPABASE_ANON_KEY"].map((n) => envProblem(n, env[n])).filter(Boolean);
      if (problems.length) throw new Error(`Bad Supabase env:\n- ${problems.join("\n- ")}`);
    },
  };
}
