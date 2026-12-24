<h1 align="center">TabKit for Tabby</h1>

<p align="center">
  <b>Tab management for the <a href="https://tabby.sh">Tabby</a> terminal</b><br>
  Tab groups · session restore · workspaces · auto grouping · smarter SSH toolbar
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/tabby-tabkit"><img src="https://img.shields.io/npm/v/tabby-tabkit?color=0090ff" alt="npm version"></a>
  <a href="https://github.com/Hong-Seungmin/tabby-tabkit/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/tabby-tabkit" alt="license"></a>
  <img src="https://img.shields.io/badge/Tabby-1.0.234%2B-46a758" alt="Tabby 1.0.234+">
  <img src="https://img.shields.io/badge/languages-10-8e4ec6" alt="10 languages">
</p>

<p align="center"><b>English</b> | <a href="https://github.com/Hong-Seungmin/tabby-tabkit/blob/main/README.ko.md">한국어</a></p>

![Tab groups and the SSH toolbar with server info](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-tabbar.png)

If you keep a dozen SSH sessions open, TabKit keeps them organized: group them by colored headers, collapse what you're not using, reopen a whole set in one click, and see at a glance which connections are alive and how the servers are doing.

## Features

| | |
|---|---|
| 🗂️ **Tab groups** | Colored group headers in the tab bar. Click to collapse or expand, drag to move the whole group. Save groups and reopen them with one click or a hotkey (slots 1–9). |
| ♻️ **Session restore** | Reopens tab order, names, colors, split layouts, groups and the active tab exactly as you left them. The last 5 sessions are kept in a history. |
| 💼 **Workspaces** | Save everything that's open under a name ("Daily ops", "Release night") and switch back to it any time. |
| 🧭 **Auto grouping** | Rules by host, user@host, profile name, profile group or tab name (regex) put new tabs into the right group automatically. |
| ⚠️ **Dropped connections** | Group headers show how many connections dropped (⚠2). Reconnect or close them per group. |
| ⏳ **Command status** | A spinning ring on tabs where a command is still running, a yellow `?` when it waits for your answer, a green check when it finishes, the elapsed time as `web-1(3m)`, and optional notifications (system or inside Tabby), switchable per tab. Asks before you close a tab with a running command. Works over SSH without installing anything on the server. |
| 🏷️ **Toolbar names** | Replace `root@10.0.0.1:22` with names you can read, per profile or per pane, and right-click to copy connection info in your format. |
| 📈 **Server info** | Run your own commands on the SSH server (load, memory, disk…) and see the results right in the toolbar, together with how long each terminal has been connected. Nothing is typed into your terminal. |
| 🔐 **Connect on activation** | Tabs that need authentication connect when you first open them, so a group of 10 servers doesn't throw 10 password prompts at you at once. |
| 🌐 **10 languages** | English, 한국어, 日本語, 简体中文, 繁體中文, Deutsch, Français, Español, Русский, Português. Follows Tabby's language setting; other languages fall back to English. |

## Screenshots

**Quick menu**: the TabKit button in the toolbar opens saved groups, workspaces and previous sessions.

![TabKit menu with saved groups, workspaces and previous sessions](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-menu.png)

**Drag a group by its header**: the other groups step aside and the drop position is previewed (Esc cancels).

![Dragging the Tools group in front of Staging](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-group-drag.png)

**Dropped connections**: ⚠ counts on the group headers and "Disconnected · 13s ago" in the toolbar.

![Group headers with dropped connection counts](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-dropped.png)

<table>
  <tr>
    <td width="50%"><b>Settings → TabKit → General</b><br>startup behavior, workspaces, session history</td>
    <td width="50%"><b>Automatic group assignment</b><br>each rule shows how many open tabs it matches</td>
  </tr>
  <tr>
    <td><img src="https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-settings-general.png" alt="General settings"></td>
    <td><img src="https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-auto-group.png" alt="Automatic group assignment rules"></td>
  </tr>
</table>

**Server info settings**: one exec channel per server, shared by every terminal connected to it.

![Server info settings](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-server-info.png)

## Installation

**From Tabby**: Settings → Plugins → search for `tabkit` → Install, then restart Tabby.

<details>
<summary>Manual installation</summary>

1. `npm install --legacy-peer-deps && npm run build`
2. Copy this folder into Tabby's plugin folder as `tabby-tabkit`:
   - Installed Tabby: `%APPDATA%\tabby\plugins\node_modules\tabby-tabkit`
   - Portable Tabby: `<Tabby folder>\data\plugins\node_modules\tabby-tabkit`
   - Only `package.json` and `dist/` are needed.
3. Restart Tabby.

</details>

> Requires Tabby 1.0.234 or later (desktop).
> Up to 0.2.0 this plugin was called **Tab Groups** (`tabby-tab-groups`). TabKit migrates its saved groups, settings, session history and hotkeys automatically; delete the old plugin folder afterwards.

## Quick start

1. Right-click a tab → **TabKit → New group…** and give it a name and color.
2. Add more tabs: right-click → TabKit → **Add to group**, or drag a tab between two tabs of the group.
3. Right-click → TabKit → **Save group state**. Next time, open it from the TabKit button in the toolbar, the command palette, or a hotkey.
4. Optional: in Settings → TabKit, choose what happens **on startup**, add **auto grouping** rules, and turn on **server info** for SSH tabs.

## Usage

| To | Do this |
|---|---|
| Create a group | Right-click a tab → **TabKit → New group…** |
| Add or remove tabs | Right-click → TabKit → Add to group / Remove this tab from the group, or drag a tab into or out of the group |
| Save group state | Right-click → TabKit → Save group state (or let TabKit save on exit) |
| Collapse / expand | **Click the group header**, use the context menu, or a hotkey. Collapsed groups show only the header |
| Move a whole group | **Drag the group header**. Dragging a tab moves only that tab |
| Open a group or session | TabKit button in the toolbar, right-click → TabKit → Open saved group, the command palette, or hotkey slots 1–9. A group that's already open is focused instead of opened twice |
| Workspaces | TabKit button → **Save current state as workspace…**; open them from the same menu, the command palette, or the "Ask" startup option |
| Reconnect dropped tabs | See ⚠N on the header → right-click a tab → TabKit → **Reconnect N dropped connections** (or close them) |
| Copy connection info | Right-click the toolbar name → **Copy: …** |
| Rename a toolbar name | Right-click the toolbar name → **Rename** (Enter applies, Esc cancels, empty resets) |
| Remove a group | Right-click → TabKit → Remove group (keep tabs), or "Close all N tabs in the group…" (asks first) |

<details>
<summary><b>Settings reference</b> (Settings → TabKit)</summary>

**General**
- **On startup**: restore the last session / open selected groups (toggle and drag ⠿ to order) / ask / do nothing.
  - If Tabby's own **Restore terminal tabs on app start** is on, Tabby restores the tabs; TabKit then only reassigns the groups (name, color, collapsed state) and this option is shown disabled.
- **Notifications** tab → **Command status**: show running, waiting and finished commands, elapsed time, and confirm before closing a tab, group or Tabby with a running command. Each can be turned on or off separately.
  - Notifications are off by default. Turn the default on in settings, or right-click a tab → TabKit → **Notifications for this tab**. The choice is saved with the tab's group, session or workspace. Finished commands are reported only above a minimum duration.
  - The elapsed time is hidden when a tab is too narrow to show its name as well.
  - Notifications are either system notifications, whose sound follows your OS settings, or popups inside Tabby with their own sound and volume. Neither takes the keyboard focus.
  - TabKit only reads what the terminal already receives: the prompt signals that bash 5.1+, zsh and fish send, OSC 133/633 and OSC 9;4. For other shells it watches for the prompt to come back after you press Enter.
  - Not shown: commands inside tmux or screen, full-screen programs such as vim, and tabs you have never opened. Only common wordings of questions and password prompts are recognized; others count as running. Very old shells with an unusual prompt show the ring only while output keeps coming.
- **Workspaces**: open, overwrite with the current state, rename, delete. Workspaces stay until you delete them and are stored in `config.yaml` without passwords. Opening adds the tabs after the current tab and skips groups that are already open.
- **Previous session history**: the last 5 states at exit. Exiting again with the same state only updates the time.
- **Import / export**: saved groups as JSON (file or clipboard), or create a group from a profile group.

**Tab groups**
- Save group state on exit, connect on activation, move groups by their header.
- Saved groups: color, name, favorite, duplicate, delete; drag ⠿ to reorder (the order is the hotkey slot). Per tab: name, color, connection mode, order. Name and color changes apply to open groups right away.
- **Automatic group assignment**: each rule matches host, user@host, profile name, profile group or tab name with a case-insensitive regex; the first matching rule wins. If the group isn't open, TabKit opens the saved group of that name or creates a new one. Restored tabs, tabs opened with a group and tabs already in a group are left alone. Invalid patterns are highlighted and ignored.

**Toolbar**
- **Custom toolbar names** (on/off). Default name: Tabby's original / profile name / tab name / profile name (user@host) / tab name - host / custom. Variables: `{name}` `{title}` `{group}` `{user}` `{host}` `{port}`.
- Per-profile names take priority over the default; a name set with right-click → Rename takes priority over both, per pane. It is kept across restarts when the tab state is saved.
- TabKit doesn't change Tabby's layout: it hides the original name and shows its own in place. Hover to see the original.
- **Right-click → Copy** formats: `{host}`, `{user}@{host}`, `{host}:{port}`, `{user}@{host}:{port}`, `ssh {user}@{host} -p {port}`, custom, and per-profile formats.
- **Server info** (off by default):
  - Each item has a label, a command (pipes and quotes as is) and the profiles it applies to. "Insert examples" adds load, memory, disk and uptime commands for Linux.
  - Commands run in a separate exec channel on the existing SSH connection (the same approach as the server-stats plugin), so nothing appears in your terminal or the server's shell history.
  - **Channel pool**: one channel per user@host:port, shared by every terminal on that server. The channel loops on the server ("run commands, sleep for the interval") instead of reconnecting every time. Only visible servers keep a channel; it closes 30 s after you look away.
  - Each command has a timeout (when the server has `timeout`); failures show in red.
  - **Connection uptime** per terminal, and **disconnect detection**: "Disconnected · 5 min ago" when the connection drops, "No response" when it looks alive but the server stops answering. The last values are dimmed.
  - Everything stays on one line. When the toolbar is narrow, the info shrinks first, then the name; buttons keep their size. Hover for full values.
  - Commands run on the server as written, so avoid slow commands or commands that change state.

</details>

<details>
<summary><b>Hotkeys</b></summary>

Search for "TabKit" in Settings → Hotkeys. Nothing is assigned by default.
- Open menu · Save all tabs as a group · Save current group · Collapse/expand current group · Open group 1–9

Hotkey names follow the language Tabby had when it started; restart Tabby after changing the language.
</details>

<details>
<summary><b>Authentication and passwords</b></summary>

- If the credentials are in Tabby (vault / password storage), tabs log in automatically.
- Otherwise Tabby's prompt appears **when the tab is activated**. While it's open, switching tabs is blocked; clicking outside cancels it and it comes back on the same tab.
- TabKit never stores passwords. `password` and `passphrase` fields are removed from saved data and exports.
</details>

<details>
<summary><b>Import format</b></summary>

```json
{
  "groups": [
    {
      "name": "Production",
      "tabs": [
        { "profile": "prod-db-01", "title": "DB", "color": "#e5484d" },
        { "profile": "prod-web-01" }
      ]
    }
  ]
}
```
</details>

## What TabKit doesn't do

- Restore the state of remote shells (running programs, environment variables): closing the app drops the connection.
- Type commands into a terminal after it opens: simulated keystrokes can run before authentication or twice, so TabKit never does it.
- If a split tab has several panes that need authentication, their prompts appear one after another, each showing its `user@host`.

## For plugin developers

Plugins that keep per-tab state outside Tabby's recovery token can implement `TabStateContributor`; TabKit then saves and restores that state along with the tab.

```ts
import { TabStateContributor } from 'tabby-tabkit'

@Injectable()
export class MyContributor extends TabStateContributor {
    id = 'my-plugin'
    async capture (tab) { return { enabled: tab['myState'] } }
    async restore (tab, data) { tab['myState'] = data.enabled }
}
// NgModule providers: { provide: TabStateContributor, useClass: MyContributor, multi: true }
```

## Translations

Strings live in `src/i18n/`. `en.ts` is the base and lists every key; the other files translate them, keeping `{placeholders}` and HTML tags. Plurals use `key|one`, `key|few`, `key|many` (picked with `Intl.PluralRules`), and the plain key is the "other" form. Missing keys show in English, and `npm run check:i18n` checks every catalog. Corrections from native speakers are very welcome.

## Development

```bash
npm install --legacy-peer-deps
npm run check        # typecheck + template check + translation check + build
```

- `tools/check/templates.js` parses component templates ahead of time. Tabby compiles them at runtime, so one template error would stop Tabby from starting.
- `tools/check/i18n.js` checks the translation catalogs.
- `tools/harness/` runs regression scenarios against a test Tabby on a **separate Windows desktop**, driven only through CDP, so your own screen, mouse and keyboard are never touched.
- `tools/ssh-server/` is a local SSH server (127.0.0.1:2222) that logs connection and authentication attempts.

Design notes (Korean): [docs/PLAN.md](https://github.com/Hong-Seungmin/tabby-tabkit/blob/main/docs/PLAN.md) · Changes: [CHANGELOG.md](https://github.com/Hong-Seungmin/tabby-tabkit/blob/main/CHANGELOG.md)

## License

MIT
