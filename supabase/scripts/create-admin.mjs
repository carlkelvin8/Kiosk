// Creates (or promotes) the first dashboard admin. Run once after the migration:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... ADMIN_EMAIL=... ADMIN_PASSWORD=... node supabase/scripts/create-admin.mjs
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL and ADMIN_PASSWORD.");
  process.exit(1);
}
if (ADMIN_PASSWORD.length < 12) { console.error("ADMIN_PASSWORD must be at least 12 characters."); process.exit(1); }

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let id;
const created = await db.auth.admin.createUser({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, email_confirm: true });
if (created.error) {
  const list = await db.auth.admin.listUsers({ perPage: 1000 });
  id = list.data?.users.find((u) => u.email === ADMIN_EMAIL)?.id;
  if (!id) { console.error("Could not create or find user:", created.error.message); process.exit(1); }
  console.log("User already exists; promoting to admin.");
} else id = created.data.user.id;

const { error } = await db.from("admins").upsert({ id, email: ADMIN_EMAIL, role: "admin" });
if (error) { console.error(error.message); process.exit(1); }
console.log(`Admin ready: ${ADMIN_EMAIL}`);
