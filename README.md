# Sidebar Spaces for Hermes Desktop

![Two spaces side by side, Home and Work](docs/banner.png)

Sidebar Spaces splits a long list of agents into a few short ones: home, work, a side project. Each space has its own agents, folders and last open chat. You switch between them from a bar under the chat list.

![The Work space in the dark theme](docs/dark.png)

## What you can do

- **Switch spaces** with a click, a two-finger swipe over the list, or `Ctrl+Alt+Left` / `Ctrl+Alt+Right`. The chat you last used in that space opens again.
- **See what needs you.** A dot on a space icon shows that one of its agents is working, has finished or is waiting for your answer.
- **Group chats into folders.** Drag a chat onto **New folder**, which appears in place of **New chat** while you drag. A folder can hold chats of different agents. Drop a chat on its agent to take it out. The right-click menu does the same.
- **Arrange things.** Drag an agent onto another one to reorder them, or onto a space icon to move it there. Hold `Alt` to keep it in both. Space icons can be reordered too.
- **Keep your pins.** Chats you pinned in Hermes show at the top of the spaces their agents are in.
- **Go back to the full list.** The first icon in the bar opens the usual Hermes chat list, unchanged.

![Dragging a chat into a folder](docs/folder.png)

## Install

Needs Hermes Desktop 1.1.1 or newer.

```bash
hermes plugins install mktpavlenko/sidebar-spaces --enable
```

Then open **Hermes Market → Installed** in the app and turn **Sidebar Spaces** on. Desktop plugins stay off until you do that.

On the first start all your agents are in **Home**. Right-click a space icon to rename it, change its emoji or pick its agents. The **+** adds a space.

## What it reads and stores

- It reads the agents, group chats and chat lists (titles, times and the short preview Hermes keeps for each chat) of every machine connected to your Hermes. It does this through the plugin SDK and does not load the messages themselves.
- It stores your layout on this computer, in the app's plugin storage: spaces, folders with the titles of the chats in them, the last chat of each space, and the names of your agents and group chats.
- It refreshes chat lists when Hermes reports a change, and once a minute as a backup.
- It makes no requests to third-party services, collects no telemetry, runs no commands and adds no agent tools.

## Good to know

- Spaces and folders are not synced between computers.
- Taking an agent out of a space also hides its chats from the folders there. They come back with the agent.
- Agents can be reordered within one machine only.
- A plugin cannot open a group chat whose tab is closed. In that case the plugin takes you to the full list, where it is one click away.
- Each agent shows its 100 newest chats, and up to 500 when it has scheduled runs or an older chat in a folder.
- Pinning, renaming and deleting chats stay in the full list.

## License

[MIT](LICENSE)
