<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## House Planner architecture
- Keep the landing page and studio as TanStack file routes, with reusable presentation elements in `src/components/house-planner`; this keeps route modules small and avoids duplicate navigation.
- The root wraps every page in the shared theme and header; theme state is session-local to keep SSR markup deterministic without browser storage.
- Steps 1–2 use a pure TypeScript engine in `src/engine/layout.ts` and one Zustand store in `src/store/planner.ts`; later wizard steps remain static previews until requested.
- Keep layout rules independent of React and Three.js so generation and invariants run under Vitest without a browser.
- Define the architectural palette and typography as semantic tokens in `src/styles.css`; this keeps light and dark modes consistent.
