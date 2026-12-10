import { useAuth, useLoad } from "../api/context";
import { Pager, usePaged } from "../components/Pager";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote } from "../components/ui";

const VERB: Record<string, string> = { insert: "Added", update: "Changed", delete: "Removed" };
const WHAT: Record<string, string> = { kiosks: "kiosk", hair_styles: "hairstyle", settings: "setting", admins: "user", ai_reloads: "AI reload", reload_requests: "reload request" };

export function Activity() {
  const { api } = useAuth();
  const log = useLoad(() => api.activity(), [api], 30_000);
  const paged = usePaged(log.data ?? []);
  return (
    <>
      <TopBar title="Activity" subtitle="Who changed what in this dashboard. Newest first." />
      <ErrorNote message={log.error} retry={log.reload} />
      <section className="card">
        {!log.loading && paged.total === 0 ? <Empty>Nothing recorded yet.</Empty> : (
          <div className="tablewrap"><table className="table"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
            <tbody>{paged.rows.map((a) => (
              <tr key={a.id}><td className="muted">{new Date(a.at).toLocaleString()}</td><td><strong>{a.actor}</strong></td><td>{VERB[a.action] ?? a.action} {WHAT[a.target] ?? a.target}</td><td className="muted">{a.label}</td></tr>
            ))}</tbody></table></div>
        )}
        <Pager {...paged} noun="entries" />
      </section>
    </>
  );
}
