// Spaces: group your agents into spaces and switch between them from a bar under the chat list.
// Everything here is drawn by the plugin and goes through the public SDK: it never reads,
// hides or clicks the app's own markup.
import {
  AgentOrb,
  atom,
  Button,
  Checkbox,
  Codicon,
  coarseElapsed,
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  defaultAgentDisplayName,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  host,
  Input,
  KEYBINDS_AREA,
  Loader,
  PALETTE_AREA,
  queryClient,
  RowButton,
  SessionStatusDot,
  Tip,
  useQuery,
  useValue
} from '@hermes/plugin-sdk';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';

const ID = 'sidebar-spaces';
const PANE = `${ID}:pane`;
// A new name whenever its shape changes: an update in a running app finds the old list in the cache.
const ROSTER = [ID, 'agents-and-groups'];
// Chat lists also refresh on the app's own change events, polling only backs those up.
const POLL_MS = 60_000;
const READ_MS = 4_000;
// shortcut: a space's dot follows each agent's newest chats, raise it if older ones get missed.
const DOT_CHATS = 10;
// shortcut: only the newest 100 chats per agent are listed, page them if someone needs older ones.
const SESSIONS_LIMIT = 100;
// The most the app returns at once.
const SESSIONS_MAX = 500;
const SESSIONS_SHOWN = 3;
const SESSIONS_STEP = 10;
const RESTORE_MS = 250;
// Between two icons in the bar.
const STEP = 34;
// The bar's highlight moves with the page, so .asp-pill has the same timing.
const SLIDE = { duration: 260, easing: 'cubic-bezier(.32, .72, 0, 1)' };
const DRAG = 'application/x-spaces';
// The title the app itself gives an agent's one ongoing chat.
const BOT_CHAT = 'Bot Chat';
const sessionsKey = agentKey => [ID, 'sessions', agentKey];
const newSpace = (id, name, icon) => ({ id, name, icon, agents: [] });

// The redesign's own sidebar tokens, so the column matches All chats in any theme and density.
// The values after the commas are for the classic shell, which has no such tokens.
// The column and the agent cards wear the app's own sidebar markers for their backgrounds: the grain,
// the card texture and Window Glass cannot be reached through tokens. Without them the styles below stand.
const COLUMN = 'portal-sidebar';
const CSS = `
.asp, .asp-bar, .asp-picker {
  --asp-ink: var(--ui-text-primary, var(--dt-foreground));
  --asp-quiet: var(--portal-sidebar-meta, var(--dt-muted-foreground));
  --asp-hover: var(--portal-sidebar-hover, color-mix(in srgb, currentColor 6%, transparent));
  --asp-press: var(--portal-sidebar-press, color-mix(in srgb, currentColor 10%, transparent));
  --asp-gutter: var(--portal-sidebar-gutter, .75rem);
  --asp-bleed: var(--portal-sidebar-bleed, .5rem);
  --asp-pad: var(--portal-sidebar-machine-pad, .3125rem);
  --asp-radius: var(--portal-radius-control, 6px);
  --asp-meta: var(--portal-type-meta-size, .75rem);
  --asp-ease: var(--portal-ease, cubic-bezier(.2, .8, .2, 1));
  --asp-ring: var(--portal-focus-ring-color, var(--dt-ring));
  color: var(--asp-ink); font-size: var(--portal-type-ui-size, .8125rem); line-height: 1.4;
}
.asp { display: flex; flex-direction: column; height: 100%; min-height: 0; }
:is(.asp, .asp-bar) button { cursor: pointer; }
:is(.asp, .asp-bar) :focus-visible { outline: 2px solid var(--asp-ring); outline-offset: -2px; }

.asp-head { display: flex; flex: none; align-items: flex-start; justify-content: space-between; gap: .625rem; padding: var(--portal-sidebar-head-top, 1rem) var(--portal-sidebar-head-end, .75rem) var(--portal-sidebar-head-bottom, .75rem) var(--portal-sidebar-head-start, 1.25rem); }
.asp-head h2 { min-width: 0; margin: 0; overflow: hidden; font-family: var(--portal-font-display, inherit); font-size: var(--portal-sidebar-wordmark-size, 1.25rem); font-weight: var(--portal-weight-display, 600); letter-spacing: var(--portal-sidebar-wordmark-tracking, normal); line-height: var(--portal-sidebar-wordmark-line, 1.5rem); text-overflow: ellipsis; white-space: nowrap; }
.asp-head button { display: grid; flex: none; place-items: center; width: var(--portal-sidebar-search-button, 1.75rem); height: var(--portal-sidebar-search-button, 1.75rem); border-radius: var(--asp-radius); background: var(--portal-sidebar-action, transparent); color: var(--ui-text-secondary, inherit); }
.asp-head button:hover { background: var(--asp-hover); color: var(--asp-ink); }

.asp-new { position: relative; display: flex; flex: none; min-height: var(--portal-row-panel, 2.25rem); margin: 0 var(--asp-gutter) var(--portal-sidebar-actions-gap, .5rem); overflow: hidden; border-radius: var(--asp-radius); background: var(--portal-sidebar-action, var(--asp-hover)); }
.asp-new button { display: flex; align-items: center; gap: .625rem; padding: 0 .75rem; font-weight: var(--portal-sidebar-action-weight, 500); }
.asp-new button:hover { background: var(--asp-hover); }
.asp-new button:is(:active, [data-state='open']) { background: var(--asp-press); }
.asp-new button:first-child { flex: 1; min-width: 0; }
.asp-new button + button { gap: .25rem; padding: 0 .625rem; border-inline-start: 1px solid var(--portal-sidebar-action-rim, var(--dt-border)); color: var(--asp-quiet); }

.asp-pager { display: flex; flex: 1; min-height: 0; overflow: auto hidden; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scrollbar-width: none; animation: asp-in .18s var(--asp-ease); }
.asp-page { display: flex; flex: 0 0 100%; flex-direction: column; min-width: 0; overflow: hidden; scroll-snap-align: start; scroll-snap-stop: always; }
.asp-list { flex: 1; min-height: 0; overflow: hidden auto; padding: 0 var(--asp-gutter) 2rem; scrollbar-width: none; mask-image: linear-gradient(to bottom, #000 calc(100% - 2.5rem), transparent); }
@keyframes asp-in { from { opacity: 0; } }

.asp-caption { display: flex; align-items: center; justify-content: space-between; width: 100%; margin: 0; padding: var(--portal-sidebar-label-top, .5rem) .25rem var(--portal-sidebar-label-bottom, .375rem) var(--asp-bleed); color: var(--portal-sidebar-label, var(--asp-quiet)); font-size: var(--portal-sidebar-label-size, .75rem); font-weight: 400; line-height: 1rem; }
.asp-caption > span:not(.asp-caret) { min-width: 1.4375rem; padding: .1875rem .5rem; border-radius: 10px; background: var(--portal-sidebar-count-fill, var(--asp-hover)); color: var(--portal-text-brand, inherit); font-size: var(--asp-meta); font-weight: 600; line-height: 1.2; text-align: center; }
button.asp-caption { justify-content: flex-start; gap: .125rem; }
.asp-caption > .asp-caret { height: 1rem; }
.asp-groups, .asp-pins { margin-bottom: .4375rem; }
.asp-pins:not(:has(.asp-chat)) { display: none; }
.asp-folder { margin-bottom: .25rem; border-radius: var(--asp-radius); }
.asp-folder > .asp-caption { gap: .5rem; border-radius: inherit; color: var(--asp-ink); font-size: inherit; line-height: 1.25rem; }
.asp-folder > .asp-caption:hover { background: var(--asp-hover); }
.asp-folder > .asp-caption b { flex: 1; min-width: 0; overflow: hidden; font-weight: var(--portal-sidebar-row-weight, 500); text-align: start; text-overflow: ellipsis; white-space: nowrap; }
.asp-folder > .asp-caption > i { position: relative; width: 6px; height: 6px; }
.asp-folder > .asp-caption > i > * { position: absolute; inset: 0; }
.asp-folder p { display: flex; align-items: center; margin: 0; }
.asp-drop { position: absolute; z-index: 1; inset: 0; display: flex; align-items: center; justify-content: center; gap: .625rem; border: 1px dashed var(--asp-ring); border-radius: inherit; background: var(--portal-sidebar-background, var(--dt-background)); animation: asp-in .15s ease; }
.asp-new[data-over] > .asp-drop { border-style: solid; background-image: linear-gradient(var(--asp-press) 0 0); }
.asp .asp-agent[data-over], .asp-folder[data-over] { outline: 2px solid var(--asp-ring); outline-offset: -2px; }
.asp-machine .asp-caption { padding: .375rem .25rem .25rem var(--asp-pad); }

.asp-machine { margin: 0 calc(-1 * var(--asp-pad)) var(--portal-sidebar-section-gap, .5rem); border-radius: var(--portal-sidebar-machine-radius, 10px); background: var(--portal-sidebar-machine-fill, transparent); }
.asp-machine > button { position: sticky; isolation: isolate; z-index: 2; top: 0; display: flex; align-items: center; gap: .5rem; width: 100%; min-height: var(--portal-sidebar-machine-head, 2rem); padding: 0 var(--asp-pad) 0 calc(var(--asp-pad) + var(--asp-bleed)); border-radius: inherit; text-align: start; }
.asp-machine > button > .asp-ground { position: absolute; z-index: -1; inset: 0; border-radius: inherit; background-color: var(--portal-sidebar-background, var(--dt-background)); }
.asp-ground::after { content: ''; position: absolute; inset: 0; background: linear-gradient(var(--asp-head, transparent), var(--asp-head, transparent)), linear-gradient(var(--portal-sidebar-machine-fill, transparent), var(--portal-sidebar-machine-fill, transparent)); }
.asp-machine > button:hover { --asp-head: var(--asp-hover); }
.asp-machine > button b { flex: 1; min-width: 0; overflow: hidden; font-weight: var(--portal-sidebar-row-weight, 500); text-overflow: ellipsis; white-space: nowrap; }
.asp-machine > button small { color: var(--asp-tone); font-size: var(--asp-meta); }
.asp-machine > button i { flex: none; width: var(--portal-device-dot, 6px); height: var(--portal-device-dot, 6px); border-radius: 50%; background: var(--asp-tone); }
.asp-machine { --asp-tone: var(--portal-sidebar-green, var(--ui-success, #22c55e)); }
.asp-machine[data-off] { --asp-tone: var(--asp-quiet); }
.asp-machine[data-off] > button b { color: var(--asp-quiet); }
.asp-machine > button[aria-expanded='true'] { border-end-start-radius: 0; border-end-end-radius: 0; }
.asp-agents { padding: var(--asp-pad) calc(var(--asp-pad) + var(--portal-sidebar-agent-inset, 0px)); }

.asp-caret { display: inline-grid; flex: none; place-items: center; width: 1.5rem; height: 1.5rem; color: var(--asp-quiet); transition: transform .24s var(--asp-ease); }
[aria-expanded='true'] > .asp-caret { transform: scaleY(-1); }
.asp-caption > .asp-caret { transform: rotate(-90deg); }
.asp-caption[aria-expanded='true'] > .asp-caret { transform: none; }
.asp-fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .19s var(--asp-ease); }
.asp-fold[data-open] { grid-template-rows: 1fr; transition-duration: .24s; }
.asp-fold > div { min-height: 0; overflow: hidden; opacity: 0; transition: opacity .15s ease; }
.asp-fold[data-open] > div { opacity: 1; }

.asp .asp-agent { padding-block: 0; padding-inline-start: 0; }
.asp-agent { --asp-card: var(--portal-sidebar-agent-fill, linear-gradient(transparent, transparent)); --asp-rule: var(--portal-sidebar-agent-rule, transparent); position: relative; display: flex; align-items: center; padding-inline-end: calc(var(--portal-sidebar-agent-pad-end, .75rem) - .5rem); border-radius: var(--portal-sidebar-agent-radius, 8px); background: linear-gradient(var(--asp-wash, transparent), var(--asp-wash, transparent)), var(--asp-card), var(--portal-sidebar-background, transparent); box-shadow: var(--portal-sidebar-agent-shadow, none); outline: 1px solid var(--asp-rule); outline-offset: -1px; transition: outline-color .15s ease; }
.asp-agent[data-current] { --asp-card: var(--portal-sidebar-agent-fill-open, linear-gradient(var(--asp-press), var(--asp-press))); --asp-rule: var(--portal-sidebar-agent-rule-open, var(--dt-primary)); }
.asp-agent[data-current='main'] { --asp-card: var(--portal-sidebar-agent-fill-bot, linear-gradient(var(--asp-press), var(--asp-press))); --asp-rule: var(--portal-sidebar-agent-rule-bot, var(--dt-primary)); }
.asp .asp-agent[data-open] { outline-color: color-mix(in srgb, var(--portal-text-brand, var(--dt-primary)) 60%, transparent); }
.asp .asp-agent[data-current='main'] { --portal-agent-card-fill: var(--portal-sidebar-agent-fill-bot); }
.asp-agent:hover { --asp-wash: var(--portal-sidebar-agent-hover, var(--asp-hover)); }
.asp-agent[data-off] { opacity: .55; }
.asp-row { display: flex; flex: 1; min-width: 0; align-items: center; gap: var(--portal-sidebar-agent-gap, .625rem); padding: var(--portal-sidebar-agent-pad-block, .5rem) 0 var(--portal-sidebar-agent-pad-block, .5rem) var(--portal-sidebar-agent-pad-start, .5rem); border-radius: inherit; text-align: start; }
.asp-text { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: .25rem; line-height: 1.2; }
.asp-text > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asp-text b { font-weight: var(--portal-weight-medium, 500); }
.asp-text small { color: var(--portal-sidebar-agent-subtitle, var(--asp-quiet)); font-size: var(--asp-meta); }
.asp-agent[data-current] .asp-text small { color: var(--portal-sidebar-agent-subtitle-open, var(--asp-quiet)); }
.asp-act { display: grid; flex: none; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: var(--asp-radius); color: var(--ui-text-tertiary, var(--asp-quiet)); }
.asp-act:hover, .asp-act:hover > * { color: var(--asp-ink); }
.asp-agent + .asp-fold { margin-bottom: var(--portal-sidebar-chats-pad, .375rem); }
.asp-chats { padding-top: var(--portal-sidebar-chats-pad, .375rem); }

.asp-chat { position: relative; isolation: isolate; display: flex; align-items: center; gap: var(--portal-sidebar-chat-dot-gap, .625rem); width: 100%; min-height: var(--portal-sidebar-chat-row, 2rem); padding-inline: var(--portal-sidebar-chat-start, .75rem) var(--portal-sidebar-chat-end, .625rem); color: var(--portal-sidebar-chat-ink, var(--asp-quiet)); text-align: start; }
.asp-chat::before, .asp-chat::after { content: ''; position: absolute; z-index: -1; inset: 2px 0; border-radius: var(--portal-sidebar-chat-radius, 8px); opacity: 0; transition: opacity .18s ease-in-out; }
.asp-chat::before { background: var(--asp-hover); }
.asp-chat::after { background: var(--portal-sidebar-row-selected, var(--asp-press)); box-shadow: var(--portal-sidebar-row-selected-shadow, none); }
.asp-chat:is(:hover, [aria-current]) { color: var(--portal-sidebar-row-selected-ink, var(--asp-ink)); }
.asp-chat[aria-current]::after { opacity: 1; }
.asp-chat > i { display: grid; flex: none; place-items: center; width: var(--portal-sidebar-dot, .3125rem); }
:is(.asp-chat, .asp-row) > i [aria-hidden='true'], :is(.asp-space, .asp-caption) > i > :not(:has([role='status'])) { opacity: 0; }
.asp [aria-busy='true'] { animation: asp-busy .8s ease-in-out .6s infinite alternate; }
@keyframes asp-busy { to { opacity: .55; } }
.asp-chat b { flex: 1; min-width: 0; overflow: hidden; font-weight: var(--portal-sidebar-row-weight, 400); text-overflow: ellipsis; white-space: nowrap; }
.asp-chat[aria-current] b { font-weight: 600; }
.asp-chat time { flex: none; color: var(--asp-quiet); font-size: var(--asp-meta); font-variant-numeric: tabular-nums; }
.asp-chat[data-draft] { font-style: italic; }
.asp-more { min-height: var(--portal-sidebar-chat-row, 2rem); padding-inline: var(--portal-sidebar-chat-title, 1.75rem) var(--portal-sidebar-chat-end, .625rem); color: var(--asp-quiet); font-size: var(--asp-meta); }
.asp-more:hover { color: var(--asp-ink); }

.asp-group { display: flex; align-items: center; gap: .75rem; width: 100%; padding: .5rem; border-radius: 6px; text-align: start; transition: background-color .12s ease; }
.asp-group[aria-current] { background: var(--ui-row-active-background, var(--asp-press)); }
.asp-group > i { display: grid; flex: none; place-items: center; width: 2rem; height: 2rem; border-radius: 6px; background: var(--asp-hover); color: var(--ui-text-tertiary, var(--asp-quiet)); }
.asp-group .asp-text { gap: 0; line-height: 1.4; }
.asp-group b { font-weight: var(--portal-sidebar-row-weight, 500); }
.asp-group .asp-text > span { display: flex; align-items: center; gap: .375rem; color: var(--asp-quiet); font-size: var(--asp-meta); }
.asp-group .asp-text > span > span { display: flex; }
.asp-group .asp-text > span > span > * + * { margin-inline-start: -.25rem; }
.asp-group time { align-self: flex-start; flex: none; color: var(--asp-quiet); font-size: var(--asp-meta); line-height: 1.35rem; }

.asp-bar { height: 48px; padding: 0 10px; overflow: auto hidden; scrollbar-width: none; }
.asp > .asp-bar { flex: none; border-bottom: 1px solid var(--dt-border); }
.asp-strip { position: relative; display: flex; align-items: center; gap: 2px; width: max-content; height: 100%; margin: 0 auto; }
.asp-pill { position: absolute; top: 8px; left: 0; width: 32px; height: 32px; border-radius: 8px; background: var(--portal-sidebar-row-selected, var(--asp-press)); box-shadow: var(--portal-sidebar-row-selected-shadow, none); transition: transform .26s cubic-bezier(.32, .72, 0, 1); }
.asp-space { position: relative; display: grid; flex: none; place-items: center; width: 32px; height: 32px; border-radius: 8px; font-size: 16px; line-height: 1; transition: scale .15s ease-out; }
.asp-space > :first-child { opacity: .5; transition: opacity .15s ease; }
.asp-space:is([aria-pressed='true'], [data-over]) > :first-child { opacity: 1; }
.asp-space > i:not(:only-child) { display: contents; }
.asp-space > i > * { position: absolute; top: 3px; right: 3px; transition: opacity .15s ease; }
:is(.asp-space, .asp-caption) > i > :has(.bg-ds-warning) { z-index: 1; }
.asp-space:active { scale: .95; }
.asp-space[data-over] { outline: 2px solid var(--asp-ring); outline-offset: -2px; }

@media (hover: hover) {
  .asp-agent:not(:hover, :focus-within) .asp-act[data-quiet] { opacity: 0; }
  .asp-chat:hover::before, .asp-space:hover > :first-child { opacity: 1; }
  .asp-group:not([aria-current]):hover, .asp-more:hover { background: var(--asp-hover); }
}
.asp-center { display: grid; gap: 12px; place-items: center; padding: 48px 12px; text-align: center; }
.asp-fields { display: grid; grid-template-columns: 56px 1fr; gap: 8px; }
.asp-fields input:first-child { text-align: center; }
.asp-picker { max-height: 45vh; overflow: auto; }
.asp-picker label { display: flex; align-items: center; gap: 10px; padding: 5px 8px; border-radius: 7px; cursor: pointer; }
@media (prefers-reduced-motion: reduce) { .asp-caret, .asp-fold, .asp-pill, .asp-space { transition: none; } }
`;

let ctx;
let openGeneration = 0;
let cancelRestore = () => {};
const $state = atom(null);
const $editor = atom(null);
const $opening = atom(null);
const $barDocked = atom(false);
// What is being dragged: { agent }, { chat } or { space }.
const $dragged = atom(null);
// The folder whose name is being typed.
const $renaming = atom(null);

// ── spaces ───────────────────────────────────────────────────────────────────

const firstRun = () => ({
  active: 'home',
  known: [],
  spaces: [newSpace('home', 'Home', '🏠'), newSpace('work', 'Work', '💼')]
});

function update(change) {
  const next = structuredClone($state.get());

  change(next);
  $state.set(next);
  ctx.storage.set('state', next);
}

const activeSpace = state => state.spaces.find(space => space.id === state.active) ?? state.spaces[0];

// An agent seen for the first time joins the open space, so nobody is ever missing.
function adopt(agents) {
  const fresh = agents.map(agent => agent.key).filter(key => !$state.get().known.includes(key));

  if (fresh.length) {
    update(state => {
      state.known.push(...fresh);
      activeSpace(state).agents.push(...fresh);
    });
  }
}

function switchTo(id, swiping) {
  const { active, spaces } = $state.get();
  const target = spaces.find(space => space.id === id);

  if (!target || id === active) {
    return;
  }

  update(state => {
    state.active = id;
  });
  cancelRestore();

  if (!swiping) {
    restoreSoon();
  }
}

// Return to the chat last used in the space. The pause skips spaces that are only passed through.
function restoreSoon() {
  cancelRestore();
  cancelRestore = ctx.setTimeout(() => {
    const space = activeSpace($state.get());
    const agents = queryClient.getQueryData(ROSTER)?.agents ?? [];
    const here = agents.filter(agent => space.agents.includes(agent.key));
    const last = here.find(agent => agent.key === space.last);
    const rows = queryClient.getQueryData(sessionsKey(space.last))?.rows;
    const gone = space.lastChat && rows && !rows.some(row => isChat(row, space.lastChat.id));

    if (last?.online && !gone && !here.some(agent => isCurrent(agent, host.state.focusedSessionOwner.get()))) {
      void openChat(last, space.lastChat);
    }
  }, RESTORE_MS);
}

function remember(agentKey, chatId) {
  const { last, lastChat } = activeSpace($state.get());

  if (last !== agentKey || lastChat?.id !== chatId) {
    update(state => {
      Object.assign(activeSpace(state), { last: agentKey, lastChat: chatId && { id: chatId } });
    });
  }
}

function step(delta) {
  const { active, spaces } = $state.get();
  const next = spaces[spaces.findIndex(space => space.id === active) + delta];

  if (next) {
    switchTo(next.id);
  }
}

function moveAgent(key, toId, copy) {
  update(state => {
    const from = activeSpace(state);
    const to = state.spaces.find(space => space.id === toId);

    if (!to || to.id === from.id) {
      return;
    }

    if (!to.agents.includes(key)) {
      to.agents.push(key);
    }

    if (!copy) {
      from.agents = from.agents.filter(item => item !== key);
    }
  });
}

const toggleAgent = (key, spaceId) =>
  update(state => {
    const space = state.spaces.find(item => item.id === spaceId);

    space.agents = space.agents.includes(key) ? space.agents.filter(item => item !== key) : [...space.agents, key];
  });

const toggleFold = key =>
  update(state => {
    const folded = state.folded ?? [];

    state.folded = folded.includes(key) ? folded.filter(item => item !== key) : [...folded, key];
  });

// The dragged item takes the place of the one it lands on.
function reorder(list, from, to) {
  if (from >= 0 && to >= 0) {
    list.splice(to, 0, ...list.splice(from, 1));
  }
}

const moveSpace = (id, toId) =>
  update(({ spaces }) => {
    reorder(
      spaces,
      spaces.findIndex(space => space.id === id),
      spaces.findIndex(space => space.id === toId)
    );
  });

const placeAgent = (key, toKey) =>
  update(state => {
    const { agents } = activeSpace(state);

    reorder(agents, agents.indexOf(key), agents.indexOf(toKey));
  });

// ── folders ──────────────────────────────────────────────────────────────────

// A folder belongs to a space and holds chats of any of its agents: { agent, id, title }.
const foldersOf = space => space.folders ?? [];

const holds = (folder, agentKey, row) =>
  folder.chats.some(chat => chat.agent === agentKey && isChat(row, chat.id));

const unfile = chat =>
  update(state => {
    for (const folder of state.spaces.flatMap(foldersOf)) {
      folder.chats = folder.chats.filter(item => item.agent !== chat.agent || item.id !== chat.id);
    }
  });

// A chat is in one folder at most. Without a folder it goes back under its agent.
const fileChat = (chat, folderId) =>
  update(state => {
    for (const folder of foldersOf(activeSpace(state))) {
      folder.chats = folder.chats.filter(item => item.agent !== chat.agent || item.id !== chat.id);

      if (folder.id === folderId) {
        folder.chats.push(chat);
      }
    }
  });

function newFolder(chat) {
  const id = `folder-${Date.now().toString(36)}`;

  update(state => {
    const space = activeSpace(state);

    space.folders = [...foldersOf(space), { id, name: 'New folder', chats: [] }];
  });
  fileChat(chat, id);
  $renaming.set(id);
}

// Looks in every space: a swipe away from a folder being named saves the name after the switch.
const renameFolder = (id, name) =>
  update(state => {
    state.spaces.flatMap(foldersOf).find(folder => folder.id === id).name = name;
  });

const deleteFolder = id =>
  update(state => {
    const space = activeSpace(state);

    space.folders = foldersOf(space).filter(folder => folder.id !== id);
  });

function deleteSpace(id) {
  update(state => {
    const gone = state.spaces.find(space => space.id === id);

    state.spaces = state.spaces.filter(space => space.id !== id);

    // Agents that lived only here move to the first space instead of vanishing.
    const placed = new Set(state.spaces.flatMap(space => space.agents));

    state.spaces[0].agents.push(...gone.agents.filter(key => !placed.has(key)));

    if (state.active === id) {
      state.active = state.spaces[0].id;
    }
  });
}

// ── agents ───────────────────────────────────────────────────────────────────

const isCurrent = (agent, owner) =>
  owner?.connectionId === agent.connectionId &&
  (owner.profile === agent.profile || owner.profile === agent.route.targetProfile);

function agentRow(entry, source) {
  const machine = source?.label ?? entry.connectionLabel;
  const targetProfile = entry.targetProfile || entry.profile;

  return {
    key: `${entry.connectionId}::${entry.profile}`,
    connectionId: entry.connectionId,
    profile: entry.profile,
    machine,
    online: Boolean(source?.reachable) && entry.reachable !== false,
    name:
      entry.profileMetadata?.title ||
      entry.profileMetadata?.display_name ||
      defaultAgentDisplayName(entry.profile, machine),
    route: {
      connectionId: entry.connectionId,
      mode: entry.connectionKind === 'local' ? 'local' : 'remote',
      profile: entry.profile,
      targetProfile
    }
  };
}

// A slow or silent machine answers null, so it never holds up the rest.
function read(route, method, params = {}) {
  const timeout = new Promise(resolve => setTimeout(resolve, READ_MS, null));
  const answer = host.requestProfile(route, method, params, READ_MS).catch(() => null);

  return Promise.race([answer, timeout]);
}

// The tab id the app gives a group chat, so its row can light up and bring an open tab forward.
function groupPane(connectionId, profile, roomId) {
  const slug = `canonical-${encodeURIComponent(connectionId)}-${encodeURIComponent(profile)}-${roomId}`
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '-');
  const cut = slug.length > 64 && slug[64] !== '-' ? slug.lastIndexOf('-', 63) : 64;

  return `plugin-workspace:hermes-bots:group:${slug.slice(0, cut)}`;
}

function groupRow(room, door, agents) {
  const own = agents.filter(agent => agent.connectionId === door.connectionId);
  const members = room.members ?? [];

  return {
    connectionId: door.connectionId,
    id: room.room_id,
    machine: door.machine,
    members: members.length,
    name: room.name,
    pane: groupPane(door.connectionId, room.profile || door.route.targetProfile, room.room_id),
    // Members that live on another machine are counted, but only this machine's are matched to agents.
    agents: members
      .filter(member => member.target?.kind !== 'peer')
      .map(member => own.find(agent => agent.route.targetProfile === (member.target?.profile || member.profile)))
      .filter(Boolean),
    updated: room.updated_at
  };
}

async function fetchRoster() {
  const previous = queryClient.getQueryData(ROSTER);
  const { agents: entries, sources } = await host.agents();
  const agents = entries.map(entry =>
    agentRow(entry, sources.find(source => source.connectionId === entry.connectionId))
  );

  // A machine that went offline can stop listing its agents: keep the rows we knew, dimmed.
  for (const source of sources) {
    if (!source.reachable && !agents.some(agent => agent.connectionId === source.connectionId)) {
      const kept = previous?.agents.filter(agent => agent.connectionId === source.connectionId) ?? [];

      agents.push(...kept.map(agent => ({ ...agent, online: false })));
    }
  }

  if (!previous) {
    queryClient.setQueryData(ROSTER, { agents: agents.sort((a, b) => a.name.localeCompare(b.name)), groups: [] });
  }

  // SSH machines connect on demand, so polling must not dial them.
  const reads = await Promise.all(
    sources
      .filter(source => source.reachable && source.kind !== 'ssh')
      .map(async source => {
        const own = agents.filter(agent => agent.connectionId === source.connectionId && agent.online);
        const door = own.find(agent => agent.route.targetProfile === 'default') ?? own[0];

        // shortcut: the newest 100 group chats per machine, page them if someone has more.
        const [listed, rooms] = door
          ? await Promise.all([
              read(door.route, 'profiles.list'),
              read(door.route, 'groups.list_all', { limit: 100, offset: 0, profile: door.route.targetProfile })
            ])
          : [];

        return [source.connectionId, { door, profiles: listed?.profiles, rooms: rooms?.rooms }];
      })
  );
  const machines = new Map(reads);
  const rows = agents.flatMap(agent => {
    const known = previous?.agents.find(item => item.key === agent.key);
    const profile = machines.get(agent.connectionId)?.profiles?.find(item => item.name === agent.route.targetProfile);

    if (!profile) {
      // Not in the last list means hidden, or new and still unknown. SSH machines are never read, so theirs show.
      const ssh = sources.some(source => source.connectionId === agent.connectionId && source.kind === 'ssh');

      return previous && !known && !ssh ? [] : [{ ...agent, chat: known?.chat, name: known?.name ?? agent.name, section: known?.section }];
    }

    const meta = profile.ui_meta?.['hermes-bots'];
    const chat = profile.canonical_session;

    return [
      {
        ...agent,
        // The list is saved on disk, so it keeps the ids and not the chat's text.
        chat: chat && { id: chat.id, resolved_id: chat.resolved_id },
        hidden: Boolean(meta?.hidden),
        name: meta?.title || profile.display_name || agent.name,
        section: (meta?.sectionId && meta.sectionName) || ''
      }
    ];
  });
  const visible = rows.filter(agent => !agent.hidden).sort((a, b) => a.name.localeCompare(b.name));

  adopt(visible);

  // A machine that did not answer keeps the group chats we knew.
  const groups = sources.flatMap(({ connectionId }) => {
    const machine = machines.get(connectionId);

    return machine?.rooms
      ? machine.rooms.map(room => groupRow(room, machine.door, visible))
      : (previous?.groups.filter(group => group.connectionId === connectionId) ?? []);
  });

  const roster = { agents: visible, groups: groups.sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0)) };

  ctx.storage.set('roster', roster);
  watchGroups(roster.groups);

  return roster;
}

// The agent's ordinary chats, read from its machine's own store without waking the agent.
async function fetchSessions(agent) {
  const list = limit => host.listPersistedSessions(agent.route, { limit, profile: agent.route.targetProfile });
  let page = await list(SESSIONS_LIMIT);

  const filed = $state
    .get()
    .spaces.flatMap(foldersOf)
    .flatMap(folder => folder.chats)
    .filter(chat => chat.agent === agent.key);

  // Scheduled runs count towards the limit and could push out every real chat, and a folder may keep an old one.
  if (
    page.total > page.sessions.length &&
    (page.sessions.some(row => row.source === 'cron') ||
      filed.some(chat => !page.sessions.some(row => isChat(row, chat.id))))
  ) {
    page = await list(SESSIONS_MAX);

    // A filed chat missing from the whole list is deleted or archived. Kept, it would load the long list every time.
    if (page.total <= page.sessions.length) {
      filed.filter(chat => !page.sessions.some(row => isChat(row, chat.id))).forEach(unfile);
    }
  }

  return {
    more: page.total > page.sessions.length,
    rows: page.sessions
      .filter(row => row.source !== 'cron' && !row.hidden && !row.is_internal_child)
      .filter(row => row.message_count > 0 || row._voice_chat)
      .sort((a, b) => (b.last_active || b.started_at) - (a.last_active || a.started_at))
  };
}

// The app gives a chat a new id when it compresses it, and the old ones still mean the same chat.
const isChat = (row, id) =>
  Boolean(id) && (row.id === id || row._lineage_root_id === id || Boolean(row._lineage_ids?.includes(id)));

const isBotChat = row => (row.root_title || row.title || '').trim() === BOT_CHAT;

// The agent's one ongoing chat, resolved by title on the agent's own machine: the same lookup
// the app uses, so both open the very same chat.
async function findBotChat(agent) {
  const listed = await host.requestProfile(
    agent.route,
    'session.list',
    { profile: agent.route.targetProfile, title: BOT_CHAT, limit: 200, include_hidden: true },
    undefined,
    { spawnPriority: 'foreground' }
  );
  const rows = listed?.sessions ?? [];
  const chat = rows.find(isBotChat);

  if (!chat && rows.length) {
    throw new Error(`Hermes on ${agent.machine} is too old to find this agent's chat. Update it and try again.`);
  }

  return chat && { id: chat.resolved_id || chat.id, messages: chat.live_message_count ?? chat.message_count };
}

// Open one of the agent's chats: `session` when given, else its ongoing one.
async function openChat(agent, session, intent = 'in-place') {
  const generation = ++openGeneration;
  const current = () => generation === openGeneration;

  cancelRestore();
  $opening.set({ agent: agent.key, chat: session?.id });
  // Opening a chat blocks the page for a moment: let the highlight paint first.
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));

  try {
    await host.prepareUserOpen?.(agent.connectionId);

    const chat = session ?? (await findBotChat(agent));

    if (!current()) {
      return;
    }

    // Never create the ongoing chat here: a second one would split the agent's history.
    if (!chat) {
      await host.newChat(agent.route);
    } else {
      await host.openSession(chat.id, {
        awaitHydration: true,
        expectHistory: chat.messages === undefined || chat.messages > 0,
        forceResume: true,
        hydrationTimeoutMs: 60_000,
        intent,
        keepAllProfilesScope: true,
        profile: agent.profile,
        retryHydrationTimeoutOnce: true,
        route: agent.route,
        ...(session ? {} : { tabTitle: BOT_CHAT }),
        workspaceMode: 'bots',
        workspaceOwnerKey: `bot:${agent.key}`
      });
    }
  } catch (error) {
    if (current() && !/superseded/i.test(error?.message ?? '')) {
      host.notify({ kind: 'error', title: `Could not open ${agent.name}`, message: error?.message || 'Try again.' });
    }
  } finally {
    if (current()) {
      $opening.set(null);
    }
  }
}

// Also drops a chat that is still opening, which would otherwise replace the new one when it arrives.
function newChat(agent) {
  cancelRestore();
  openGeneration += 1;
  $opening.set(null);
  host.setWorkspaceScope('sessions');
  void host.newChat(agent.route);
}

// The app reports tabs left over from the last run as open, so only the group chats that came up in
// this run count.
const opened = new Map();

function watchGroups(groups) {
  for (const { pane } of groups) {
    if (!opened.has(pane)) {
      opened.set(pane, false);
      ctx.onDispose(host.paneVisibility(pane).listen(visible => visible && opened.set(pane, true)));
    }
  }
}

// The SDK can bring an open group chat forward but cannot open a closed one: then the app's own
// list, where it is one click away, takes over.
function openGroup(group) {
  cancelRestore();

  if (opened.get(group.pane)) {
    host.revealPane(group.pane);
  }

  if (!host.paneVisibility(group.pane).get()) {
    const here = host.state.connectionId.get() === group.connectionId;

    host.revealPane('sessions');
    host.notify({
      kind: 'info',
      title: `Open ${group.name} from All chats`,
      message: `${here ? 'It is' : `Open any agent on ${group.machine} first, then it is`} under Group chats. While its tab stays open, Spaces can bring you back to it.`
    });
  }
}

// ── view ─────────────────────────────────────────────────────────────────────

const byMachine = agents => [...Map.groupBy(agents, agent => agent.connectionId).values()];

// Stays mounted while closed, so it can animate both ways and keeps what was expanded inside.
const Fold = ({ children, open }) =>
  jsx('div', {
    className: 'asp-fold',
    'data-open': open ? '' : undefined,
    children: jsx('div', { inert: !open, children })
  });

const Caret = () => jsx('span', { className: 'asp-caret', children: jsx(Codicon, { name: 'chevron-down' }) });

const age = seconds => {
  const { unit, value } = coarseElapsed(Date.now() - seconds * 1000);

  return unit === 'second' ? 'now' : `${value}${unit[0]}`;
};

const opensTab = event => event.metaKey || event.ctrlKey;

const Dot = ({ agent, chat, session }) =>
  jsx(SessionStatusDot, {
    logicalSessionId: chat.id,
    ownerMarker: { connectionId: agent.connectionId, id: chat.id, profile: agent.route.targetProfile },
    session,
    storedSessionId: chat.resolved_id || chat.id
  });

const useSessions = (agent, enabled, refetchInterval) =>
  useQuery({
    enabled: enabled && agent.online,
    queryFn: () => fetchSessions(agent),
    queryKey: sessionsKey(agent.key),
    refetchInterval
  });

const draggable = item => ({
  draggable: true,
  onDragEnd: () => $dragged.set(null),
  onDragStart: event => {
    event.dataTransfer.effectAllowed = 'copyMove';
    event.dataTransfer.setData(DRAG, '');
    // The browser drops a drag whose page changes while it starts.
    setTimeout(() => $dragged.set(item));
  }
});

// Props for a place things can be dropped on: `accepts` looks at what is being dragged.
function useDrop(accepts, drop) {
  const [over, setOver] = useState(false);

  return {
    'data-over': over ? '' : undefined,
    onDragLeave: event => event.currentTarget.contains(event.relatedTarget) || setOver(false),
    onDragOver: event => {
      if ($dragged.get() && accepts($dragged.get())) {
        event.preventDefault();
        event.dataTransfer.dropEffect = event.altKey && $dragged.get().agent ? 'copy' : 'move';
        setOver(true);
      }
    },
    onDrop: event => {
      const item = $dragged.get();

      if (!item || !accepts(item)) {
        return;
      }

      event.preventDefault();
      setOver(false);
      // A row that moves elsewhere never hears that its drag ended.
      $dragged.set(null);
      drop(item, event);
    }
  };
}

// `mixed`: the row stands among chats of other agents, so it shows whose it is.
function ChatRow({ agent, mixed, row, space }) {
  const focused = useValue(host.state.focusedStoredSessionId);
  const opening = useValue($opening);
  // The clicked row lights up at once, not when its chat has loaded.
  const current = isChat(row, opening ? opening.chat : focused);
  const open = intent => void openChat(agent, { id: row.id }, intent);
  const title = row.title?.trim() || row.preview?.trim() || 'Untitled session';
  const chat = { agent: agent.key, id: row._lineage_root_id ?? row.id, title };
  const folders = foldersOf(space);
  const seen = row.last_active || row.started_at;

  return jsxs(ContextMenu, {
    children: [
      jsx(ContextMenuTrigger, {
        asChild: true,
        children: jsxs(RowButton, {
          ...draggable({ chat }),
          'aria-busy': (current && Boolean(opening)) || undefined,
          'aria-current': current ? 'page' : undefined,
          className: 'asp-chat',
          onClick: event => open(opensTab(event) ? 'tab' : 'in-place'),
          children: [
            jsx('i', { children: jsx(Dot, { agent, chat: row, session: row }) }),
            mixed ? jsx(AgentOrb, { connectionId: agent.connectionId, profile: agent.profile, size: 16 }) : null,
            jsx('b', { children: title }),
            seen ? jsx('time', { children: age(seen) }) : null
          ]
        })
      }),
      jsxs(ContextMenuContent, {
        children: [
          jsx(ContextMenuItem, { onSelect: () => open('tab'), children: 'Open in new tab' }),
          jsx(ContextMenuSeparator, {}),
          folders.map(folder => {
            const inside = holds(folder, agent.key, row);

            return jsx(
              ContextMenuCheckboxItem,
              {
                checked: inside,
                onCheckedChange: () => fileChat(chat, inside ? null : folder.id),
                children: `Keep in ${folder.name}`
              },
              folder.id
            );
          }),
          jsx(ContextMenuItem, { onSelect: () => newFolder(chat), children: 'New folder with this chat' })
        ]
      })
    ]
  });
}

function ChatList({ agent, draft, more, rows, space }) {
  const [shown, setShown] = useState(SESSIONS_SHOWN);
  const hidden = rows.length - shown;

  return jsxs('div', {
    className: 'asp-chats',
    children: [
      draft
        ? jsxs('div', {
            'aria-current': 'page',
            className: 'asp-chat',
            'data-draft': '',
            children: [jsx('i', {}), jsx('b', { children: 'Untitled chat' })]
          })
        : null,
      rows.slice(0, shown).map(row => jsx(ChatRow, { agent, row, space }, row.id)),
      hidden > 0
        ? jsx(RowButton, {
            className: 'asp-more',
            onClick: () => setShown(shown + SESSIONS_STEP),
            children: `Show more (${hidden}${more ? '+' : ''})`
          })
        : null,
      shown > SESSIONS_SHOWN
        ? jsx(RowButton, { className: 'asp-more', onClick: () => setShown(SESSIONS_SHOWN), children: 'Show less' })
        : null
    ]
  });
}

function Agent({ agent, folded, live, space, spaces }) {
  const visible = useShown();
  const owner = useValue(host.state.focusedSessionOwner);
  const focused = useValue(host.state.focusedStoredSessionId);
  const opening = useValue($opening);
  const current = opening ? opening.agent === agent.key : isCurrent(agent, owner);
  const { data, error, refetch } = useSessions(agent, visible, live ? POLL_MS : false);
  const rows = data?.rows ?? [];
  const chat = agent.chat;
  const main = current && (opening ? !opening.chat : focused && [chat?.id, chat?.resolved_id].includes(focused));
  const draft = current && !opening && !focused;
  // Pinned chats and those in folders have their own places above.
  const free = rows.filter(row => !row.pinned && !foldersOf(space).some(folder => holds(folder, agent.key, row)));
  const foldable = free.length > 0 || draft;
  const drop = useDrop(
    item => item.chat?.agent === agent.key || (item.agent && item.agent !== agent.key && item.machine === agent.connectionId),
    item => (item.chat ? fileChat(item.chat) : placeAgent(item.agent, agent.key))
  );
  const count = `${rows.length}${data?.more ? '+' : ''} ${rows.length === 1 ? 'chat' : 'chats'}`;

  // A chat that was just started is not in the list yet.
  useEffect(() => {
    if (live && current && !opening && focused && data && !rows.some(row => isChat(row, focused))) {
      void refetch();
    }
  }, [current, focused, opening]);

  // However the chat was opened, coming back to this space returns to it.
  useEffect(() => {
    if (live && current && !opening && (main || rows.some(row => isChat(row, focused)))) {
      remember(agent.key, main ? undefined : focused);
    }
  }, [live, current, focused, opening, data]);

  return jsxs(Fragment, {
    children: [
      jsxs(ContextMenu, {
        children: [
          jsx(ContextMenuTrigger, {
            asChild: true,
            children: jsxs('div', {
              className: 'asp-agent',
              'data-active-agent': current ? '' : undefined,
              'data-current': current ? (main ? 'main' : '') : undefined,
              'data-off': agent.online ? undefined : '',
              'data-open': folded ? undefined : '',
              'data-slot': 'agent-heading',
              ...draggable({ agent: agent.key, machine: agent.connectionId }),
              ...drop,
              children: [
                jsxs(RowButton, {
                  'aria-busy': (main && Boolean(opening)) || undefined,
                  'aria-current': main ? 'page' : undefined,
                  className: 'asp-row',
                  onClick: event => void openChat(agent, undefined, opensTab(event) ? 'tab' : 'in-place'),
                  children: [
                    jsx(AgentOrb, { connectionId: agent.connectionId, profile: agent.profile, size: 32 }),
                    jsxs('span', {
                      className: 'asp-text',
                      children: [
                        jsx('b', { children: agent.name }),
                        jsx('small', {
                          children: rows.length
                            ? count
                            : error
                              ? 'Could not load chats'
                              : !agent.online
                                ? 'Offline'
                                : data
                                  ? 'No chats yet'
                                  : 'Loading…'
                        })
                      ]
                    }),
                    chat ? jsx('i', { children: jsx(Dot, { agent, chat }) }) : null
                  ]
                }),
                jsx(Tip, {
                  label: 'New chat',
                  children: jsx('button', {
                    'aria-label': `New chat: ${agent.name}`,
                    className: 'asp-act',
                    'data-quiet': '',
                    onClick: () => newChat(agent),
                    type: 'button',
                    children: jsx(Codicon, { name: 'add' })
                  })
                }),
                foldable
                  ? jsx('button', {
                      'aria-expanded': !folded,
                      'aria-label': `${agent.name} chats`,
                      className: 'asp-act',
                      onClick: () => toggleFold(agent.key),
                      type: 'button',
                      children: jsx(Caret, {})
                    })
                  : null
              ]
            })
          }),
          jsxs(ContextMenuContent, {
            children: [
              jsx(ContextMenuItem, {
                onSelect: () => void openChat(agent, undefined, 'tab'),
                children: 'Open in new tab'
              }),
              jsx(ContextMenuItem, { onSelect: () => newChat(agent), children: 'New chat' }),
              jsx(ContextMenuSeparator, {}),
              spaces.map(space =>
                jsx(
                  ContextMenuCheckboxItem,
                  {
                    checked: space.agents.includes(agent.key),
                    onCheckedChange: () => toggleAgent(agent.key, space.id),
                    children: `Show in ${space.icon} ${space.name}`
                  },
                  space.id
                )
              )
            ]
          })
        ]
      }),
      jsx(Fold, {
        open: foldable && !folded,
        children: foldable ? jsx(ChatList, { agent, draft, more: data?.more, rows: free, space }) : null
      })
    ]
  });
}

// The chats the user pinned in the app itself.
function Pins({ agent, space }) {
  const { data } = useSessions(agent, useShown(), false);

  return (data?.rows ?? [])
    .filter(row => row.pinned && !foldersOf(space).some(folder => holds(folder, agent.key, row)))
    .map(row => jsx(ChatRow, { agent, mixed: true, row, space }, row.id));
}

// The live row of a filed chat. Not in the whole list: deleted or archived. In a cut one it may just be old, so it stays.
function useFiled(agent, chat) {
  const { data } = useSessions(agent, useShown(), false);
  const row = data?.rows.find(item => isChat(item, chat.id));

  return !row && data && !data.more ? null : (row ?? chat);
}

function FolderChat({ agent, chat, space }) {
  const row = useFiled(agent, chat);

  return row && jsx(ChatRow, { agent, mixed: true, row, space });
}

function FolderDot({ agent, chat }) {
  const row = useFiled(agent, chat);

  return row && jsx(Dot, { agent, chat: row, session: row });
}

function Folder({ agents, folded, folder, space }) {
  const naming = useValue($renaming) === folder.id;
  const key = `folder:${folder.id}`;
  const open = !folded.includes(key);
  const drop = useDrop(
    item => item.chat,
    item => fileChat(item.chat, folder.id)
  );
  const chats = folder.chats
    .map(chat => ({ agent: agents.find(agent => agent.key === chat.agent), chat }))
    .filter(({ agent }) => agent);
  const rename = event => {
    renameFolder(folder.id, event.target.value.trim() || folder.name);
    $renaming.set(null);
  };

  return jsxs('section', {
    ...drop,
    'aria-label': folder.name,
    className: 'asp-folder',
    children: [
      naming
        ? jsx(Input, {
            'aria-label': 'Folder name',
            autoFocus: true,
            defaultValue: folder.name,
            onBlur: rename,
            onFocus: event => event.target.select(),
            onKeyDown: event => {
              if (event.key === 'Escape') {
                event.target.value = folder.name;
              }

              if (['Enter', 'Escape'].includes(event.key) && !event.nativeEvent.isComposing) {
                event.target.blur();
              }
            }
          })
        : jsxs(ContextMenu, {
            children: [
              jsx(ContextMenuTrigger, {
                asChild: true,
                children: jsxs('button', {
                  'aria-expanded': open,
                  className: 'asp-caption',
                  onClick: () => toggleFold(key),
                  type: 'button',
                  children: [
                    jsx(Codicon, { name: open ? 'folder-opened' : 'folder' }),
                    jsx('b', { children: folder.name }),
                    open
                      ? null
                      : jsx('i', { children: chats.map(({ agent, chat }) => jsx(FolderDot, { agent, chat }, chat.id)) }),
                    jsx(Caret, {})
                  ]
                })
              }),
              jsxs(ContextMenuContent, {
                children: [
                  jsx(ContextMenuItem, { onSelect: () => $renaming.set(folder.id), children: 'Rename' }),
                  jsx(ContextMenuItem, {
                    onSelect: () => deleteFolder(folder.id),
                    children: 'Delete folder, keep its chats'
                  })
                ]
              })
            ]
          }),
      jsx(Fold, {
        open,
        children: chats.length
          ? chats.map(({ agent, chat }) => jsx(FolderChat, { agent, chat, space }, `${chat.agent} ${chat.id}`))
          : jsx('p', { className: 'asp-more', children: 'Drag chats here' })
      })
    ]
  });
}

function GroupRow({ group }) {
  const active = useValue(host.paneVisibility(group.pane));

  return jsxs(RowButton, {
    'aria-current': active ? 'page' : undefined,
    className: 'asp-group',
    onClick: () => openGroup(group),
    children: [
      jsx('i', { children: jsx(Codicon, { name: 'organization' }) }),
      jsxs('span', {
        className: 'asp-text',
        children: [
          jsx('b', { children: group.name }),
          jsxs('span', {
            children: [
              jsx('span', {
                children: group.agents
                  .slice(0, 4)
                  .map(agent =>
                    jsx(AgentOrb, { connectionId: agent.connectionId, profile: agent.profile, size: 14 }, agent.key)
                  )
              }),
              `${group.members} agents`
            ]
          })
        ]
      }),
      group.updated ? jsx('time', { children: age(group.updated) }) : null
    ]
  });
}

// The agent's Bots section, when it is filed in one: the same captions All chats shows.
function bySection(agents) {
  const names = [...new Set(agents.map(agent => agent.section ?? ''))].sort((a, b) =>
    a && b ? a.localeCompare(b) : b ? 1 : -1
  );

  return names.map(name => [name, agents.filter(agent => (agent.section ?? '') === name)]);
}

function Machine({ agents, folded, live, space, spaces }) {
  const { connectionId, machine } = agents[0];
  const key = `machine:${connectionId}`;
  const open = !folded.includes(key);
  const online = agents.some(agent => agent.online);
  const sections = bySection(agents);

  return jsxs('section', {
    'aria-label': machine,
    className: 'asp-machine',
    'data-off': online ? undefined : '',
    children: [
      jsxs('button', {
        'aria-expanded': open,
        onClick: () => toggleFold(key),
        type: 'button',
        children: [
          jsx('span', { className: `${COLUMN} asp-ground` }),
          jsx('i', { 'aria-hidden': true }),
          jsx('b', { children: machine }),
          jsx('small', { children: online ? 'Connected' : 'Offline' }),
          jsx(Caret, {})
        ]
      }),
      jsx(Fold, {
        open,
        children: jsx('div', {
          className: 'asp-agents',
          children: sections.map(([name, rows]) =>
            jsxs(
              Fragment,
              {
                children: [
                  sections.length > 1 || name
                    ? jsx('h4', { className: 'asp-caption', children: name || 'Unassigned' })
                    : null,
                  rows.map(agent =>
                    jsx(Agent, { agent, folded: folded.includes(agent.key), live, space, spaces }, agent.key)
                  )
                ]
              },
              name
            )
          )
        })
      })
    ]
  });
}

// Each chat puts its own dot on the same spot and the quiet ones are invisible, so the space shows
// when any of its agents works, waits for an answer or has finished.
function AgentDots({ agent }) {
  const { data } = useSessions(agent, true, POLL_MS);

  return [agent.chat, ...(data?.rows.slice(0, DOT_CHATS) ?? [])]
    .filter(Boolean)
    .map(chat => jsx(Dot, { agent, chat }, chat.id));
}

function SpaceButton({ active, agents, space }) {
  const drop = useDrop(
    item => item.agent || item.space,
    (item, event) => (item.agent ? moveAgent(item.agent, space.id, event.altKey) : moveSpace(item.space, space.id))
  );

  return jsx(Tip, {
    label: space.name,
    children: jsxs('button', {
      'aria-label': space.name,
      'aria-pressed': active,
      className: 'asp-space',
      ...draggable({ space: space.id }),
      ...drop,
      onClick: () => {
        host.revealPane(PANE);
        switchTo(space.id);
      },
      onContextMenu: event => {
        event.preventDefault();
        event.stopPropagation();
        $editor.set({ id: space.id });
      },
      type: 'button',
      children: [
        jsx('span', { children: space.icon }),
        // The open space shows its dots on the rows themselves.
        active ? null : jsx('i', { children: agents.map(agent => jsx(AgentDots, { agent }, agent.key)) })
      ]
    })
  });
}

const firstEmoji = text => [...new Intl.Segmenter().segment(text.trim())][0]?.segment || '✨';

function SpaceEditor({ agents, id, spaces }) {
  const space = spaces.find(item => item.id === id);
  const [name, setName] = useState(space?.name ?? '');
  const [icon, setIcon] = useState(space?.icon ?? '✨');
  const [picked, setPicked] = useState(() => new Set(space?.agents));
  const close = () => $editor.set(null);

  const save = event => {
    event.preventDefault();

    const fields = { agents: [...picked], icon: firstEmoji(icon), name: name.trim() || 'Untitled' };

    if (space) {
      update(state => {
        Object.assign(state.spaces.find(item => item.id === id), fields);
      });
    } else {
      const created = { id: `space-${Date.now().toString(36)}`, ...fields };

      update(state => {
        state.spaces.push(created);
      });
      host.revealPane(PANE);
      switchTo(created.id);
    }

    close();
  };

  return jsx(Dialog, {
    onOpenChange: open => !open && close(),
    open: true,
    children: jsx(DialogContent, {
      children: jsxs('form', {
        onSubmit: save,
        style: { display: 'grid', gap: 14 },
        children: [
          jsxs(DialogHeader, {
            children: [
              jsx(DialogTitle, { children: space ? 'Edit space' : 'New space' }),
              jsx(DialogDescription, { children: 'Pick the agents this space shows. An agent can be in several.' })
            ]
          }),
          jsxs('div', {
            className: 'asp-fields',
            children: [
              jsx(Input, { 'aria-label': 'Emoji', onChange: event => setIcon(event.target.value), value: icon }),
              jsx(Input, {
                'aria-label': 'Name',
                autoFocus: true,
                onChange: event => setName(event.target.value),
                placeholder: 'Space name',
                value: name
              })
            ]
          }),
          jsx('div', {
            className: 'asp-picker',
            children: byMachine(agents).map(group =>
              jsxs(
                Fragment,
                {
                  children: [
                    jsx('h4', { className: 'asp-caption', children: group[0].machine }),
                    group.map(agent =>
                      jsxs(
                        'label',
                        {
                          children: [
                            jsx(Checkbox, {
                              checked: picked.has(agent.key),
                              onCheckedChange: checked => {
                                const next = new Set(picked);

                                checked ? next.add(agent.key) : next.delete(agent.key);
                                setPicked(next);
                              }
                            }),
                            agent.name
                          ]
                        },
                        agent.key
                      )
                    )
                  ]
                },
                group[0].connectionId
              )
            )
          }),
          jsxs(DialogFooter, {
            children: [
              space && spaces.length > 1
                ? jsx(Button, {
                    onClick: () => {
                      deleteSpace(id);
                      close();
                    },
                    style: { marginRight: 'auto' },
                    type: 'button',
                    variant: 'destructive',
                    children: 'Delete'
                  })
                : null,
              jsx(Button, { onClick: close, type: 'button', variant: 'ghost', children: 'Cancel' }),
              jsx(Button, { type: 'submit', children: space ? 'Save' : 'Create' })
            ]
          })
        ]
      })
    })
  });
}

function SpacePage({ data, error, folded, live, retry, space, spaces }) {
  if (!data) {
    return jsx('div', {
      className: 'asp-center',
      children: error
        ? jsxs(Fragment, {
            children: [
              jsx(ErrorState, { title: 'Could not load agents', description: error.message }),
              jsx(Button, { onClick: retry, variant: 'outline', children: 'Try again' })
            ]
          })
        : jsx(Loader, {})
    });
  }

  const here = space.agents.map(key => data.agents.find(agent => agent.key === key)).filter(Boolean);
  // A group chat shows in every space that has one of its agents.
  const groups = data.groups.filter(group => group.agents.some(agent => space.agents.includes(agent.key)));

  if (!here.length) {
    return jsxs('div', {
      className: 'asp-center',
      children: [
        jsx(EmptyState, {
          title: 'No agents here yet',
          description: `Drag an agent onto ${space.icon} from another space, or pick them here.`
        }),
        jsx(Button, { onClick: () => $editor.set({ id: space.id }), variant: 'outline', children: 'Choose agents' })
      ]
    });
  }

  return jsxs(Fragment, {
    children: [
      jsxs('section', {
        'aria-label': 'Pinned',
        className: 'asp-pins',
        children: [
          jsx('h3', { className: 'asp-caption', children: 'Pinned' }),
          here.map(agent => jsx(Pins, { agent, space }, agent.key))
        ]
      }),
      foldersOf(space).map(folder => jsx(Folder, { agents: here, folded, folder, space }, folder.id)),
      groups.length
        ? jsxs('section', {
            'aria-label': 'Group chats',
            className: 'asp-groups',
            children: [
              jsxs('button', {
                'aria-expanded': !folded.includes('groups'),
                className: 'asp-caption',
                onClick: () => toggleFold('groups'),
                type: 'button',
                children: ['Group chats', jsx(Caret, {})]
              }),
              jsx(Fold, {
                open: !folded.includes('groups'),
                children: groups.map(group => jsx(GroupRow, { group }, group.id))
              })
            ]
          })
        : null,
      jsxs('h3', { className: 'asp-caption', children: ['Agents', jsx('span', { children: here.length })] }),
      byMachine(here).map(agents => jsx(Machine, { agents, folded, live, space, spaces }, agents[0].connectionId))
    ]
  });
}

function NewChat({ agents, space }) {
  const owner = useValue(host.state.focusedSessionOwner);
  const dragged = useValue($dragged);
  const drop = useDrop(
    item => item.chat,
    item => newFolder(item.chat)
  );
  const here = agents.filter(agent => agent.online && space.agents.includes(agent.key));
  const target = here.find(agent => isCurrent(agent, owner)) ?? here.find(agent => agent.key === space.last) ?? here[0];

  return jsxs('div', {
    ...drop,
    className: 'asp-new',
    children: [
      // While a chat is dragged, this place makes a folder of it, so nothing in the list has to move.
      dragged?.chat
        ? jsxs('div', { className: 'asp-drop', children: [jsx(Codicon, { name: 'new-folder' }), 'New folder'] })
        : null,
      jsxs('button', {
        disabled: !target,
        onClick: () => newChat(target),
        type: 'button',
        children: [jsx(Codicon, { name: 'comment' }), 'New chat']
      }),
      target
        ? jsxs(DropdownMenu, {
            children: [
              jsx(DropdownMenuTrigger, {
                asChild: true,
                children: jsxs('button', {
                  'aria-label': `New chat with: ${target.name}`,
                  type: 'button',
                  children: [
                    jsx(AgentOrb, { connectionId: target.connectionId, profile: target.profile, size: 20 }),
                    jsx(Codicon, { name: 'chevron-down' })
                  ]
                })
              }),
              jsx(DropdownMenuContent, {
                align: 'end',
                children: here.map(agent =>
                  jsxs(
                    DropdownMenuItem,
                    {
                      onSelect: () => newChat(agent),
                      children: [
                        jsx(AgentOrb, { connectionId: agent.connectionId, profile: agent.profile, size: 20 }),
                        agent.name
                      ]
                    },
                    agent.key
                  )
                )
              })
            ]
          })
        : null
    ]
  });
}

// In a narrow window the pane is a sheet that exists only while it is open, and the docked bar is gone.
function useShown() {
  const visible = useValue(host.paneVisibility(PANE));

  return !useValue($barDocked) || visible;
}

const useRoster = refetchInterval =>
  useQuery({ queryFn: fetchRoster, queryKey: ROSTER, refetchInterval });

// The bar stays under the column in both views, so a space is always one click away.
function SpacesBar() {
  const state = useValue($state);
  const editor = useValue($editor);
  const docked = useValue($barDocked);
  const inSpaces = useShown();
  const { data } = useRoster(POLL_MS);
  const position = inSpaces ? state.spaces.indexOf(activeSpace(state)) + Number(docked) : 0;

  const strip = jsxs('div', {
    className: 'asp-strip',
    dir: 'ltr',
    children: [
      jsx('span', { className: 'asp-pill', style: { transform: `translateX(${position * STEP}px)` } }),
      docked
        ? jsx(Tip, {
            label: 'All chats',
            children: jsx('button', {
              'aria-label': 'All chats',
              'aria-pressed': !inSpaces,
              className: 'asp-space',
              onClick: () => host.revealPane('sessions'),
              type: 'button',
              children: jsx(Codicon, { name: 'comment-discussion' })
            })
          })
        : null,
      state.spaces.map(space =>
        jsx(
          SpaceButton,
          {
            active: inSpaces && space.id === activeSpace(state).id,
            agents: (data?.agents ?? []).filter(agent => space.agents.includes(agent.key)),
            space
          },
          space.id
        )
      ),
      jsx(Tip, {
        label: 'New space',
        children: jsx('button', {
          'aria-label': 'New space',
          className: 'asp-space',
          onClick: () => $editor.set({}),
          type: 'button',
          children: jsx(Codicon, { name: 'add' })
        })
      })
    ]
  });

  return jsxs('div', {
    'aria-label': 'Spaces',
    className: `${COLUMN} asp-bar`,
    role: 'group',
    children: [
      strip,
      editor
        ? jsx(SpaceEditor, { agents: data?.agents ?? [], id: editor.id, spaces: state.spaces }, editor.id ?? 'new')
        : null
    ]
  });
}

function DockedBar() {
  useEffect(() => {
    $barDocked.set(true);

    return () => $barDocked.set(false);
  }, []);

  return jsxs(Fragment, { children: [jsx('style', { children: CSS }), jsx(SpacesBar, {})] });
}

// The spaces lie side by side in one scroll-snapping row: a two-finger swipe follows the fingers
// natively, and a click slides the row over from wherever it is, even in the middle of a slide.
function usePager(spaces, index) {
  const pager = useRef(null);
  const now = useRef(index);
  const swiped = useRef(null);
  const follow = useRef(null);
  const shown = useShown();
  const last = useRef(null);
  const { id } = spaces[index];

  now.current = index;

  // Also runs when the hidden pane comes back, whose scroll position the browser forgets.
  useLayoutEffect(() => {
    const row = pager.current;
    const observer = new ResizeObserver(() => {
      row.scrollLeft = now.current * row.clientWidth;
    });

    observer.observe(row);

    return () => observer.disconnect();
  }, []);

  // While the fingers move the pages, the bar's highlight moves with them.
  const release = () => {
    const pill = follow.current?.effect.target;
    const from = pill && getComputedStyle(pill).transform;

    follow.current?.cancel();
    follow.current = null;
    pill?.getAnimations().forEach(animation => animation.finish());

    return { from, pill };
  };

  useLayoutEffect(() => {
    const row = pager.current;
    const slid = new DOMMatrix(getComputedStyle(row.firstChild).transform).e;
    const from = row.scrollLeft;
    const settle = () => {
      // Leftover momentum may have moved the row meanwhile.
      row.scrollLeft = now.current * row.clientWidth;
      row.style.scrollSnapType = '';
    };

    if (swiped.current !== index) {
      const { from: at, pill } = release();

      // Snapping would pull the moving pages back.
      row.style.scrollSnapType = 'none';
      row.scrollLeft = index * row.clientWidth;

      const travel = row.scrollLeft - from + slid;
      const moves = last.current && last.current !== id;

      // Coming from All chats or reordering the bar, the space is simply there.
      if (moves && travel && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const page of row.children) {
          page.getAnimations().forEach(animation => animation.cancel());
          page.animate([{ transform: `translateX(${travel}px)` }, { transform: 'none' }], SLIDE).onfinish = settle;
        }

        pill?.animate([{ transform: at }, {}], SLIDE);
      } else {
        settle();
      }
    }

    swiped.current = null;
    last.current = shown && id;
  }, [index, id, shown]);

  return {
    ref: pager,
    onScroll: ({ currentTarget: row }) => {
      const x = row.scrollLeft / row.clientWidth;
      const at = Math.round(x);

      if (row.style.scrollSnapType || (!follow.current && Math.abs(x - now.current) < 0.01)) {
        return;
      }

      cancelRestore();

      if (!follow.current) {
        const start = Number($barDocked.get());

        follow.current = document.querySelector('.asp-pill').animate(
          [start, start + spaces.length - 1].map(place => ({ transform: `translateX(${place * STEP}px)` })),
          { fill: 'both', timeline: new ScrollTimeline({ axis: 'x', source: row }) }
        );
      }

      if (at !== now.current && spaces[at]) {
        swiped.current = at;
        switchTo(spaces[at].id, true);
      }
    },
    onScrollEnd: () => {
      if (follow.current) {
        release();
        restoreSoon();
      }
    },
    // Fingers landing on a row that is still sliding take it over.
    onWheel: ({ currentTarget: row, deltaX, deltaY, nativeEvent }) => {
      if (row.style.scrollSnapType && !nativeEvent.momentum && Math.abs(deltaX) > Math.abs(deltaY)) {
        for (const page of row.children) {
          page.getAnimations().forEach(animation => animation.finish());
        }
      }
    }
  };
}

function SpacesPane() {
  const state = useValue($state);
  const barDocked = useValue($barDocked);
  const { data, error, refetch } = useRoster(false);
  const { spaces } = state;
  const space = activeSpace(state);
  const pager = usePager(spaces, spaces.indexOf(space));

  return jsxs('div', {
    className: `${COLUMN} asp`,
    children: [
      jsx('style', { children: CSS }),
      // The status bar covers a sheet's bottom edge, so there the bar goes on top.
      barDocked ? null : jsx(SpacesBar, {}),
      jsx('div', {
        ...pager,
        className: 'asp-pager',
        // Swiping counts pages from the left in every language.
        dir: 'ltr',
        children: spaces.map(item =>
          jsxs(
            'div',
            {
              'aria-label': item.name,
              className: 'asp-page',
              dir: document.dir || undefined,
              inert: item.id !== space.id,
              role: 'region',
              children: [
                jsxs('header', {
                  className: 'asp-head',
                  children: [
                    jsx('h2', { children: item.name }),
                    jsx(Tip, {
                      label: 'Edit space',
                      children: jsx('button', {
                        'aria-label': 'Edit space',
                        onClick: () => $editor.set({ id: item.id }),
                        type: 'button',
                        children: jsx(Codicon, { name: 'edit' })
                      })
                    })
                  ]
                }),
                jsx(NewChat, { agents: data?.agents ?? [], space: item }),
                jsx('div', {
                  className: 'asp-list',
                  children: jsx(SpacePage, {
                    data,
                    error,
                    folded: state.folded ?? [],
                    live: item.id === space.id,
                    retry: () => void refetch(),
                    space: item,
                    spaces
                  })
                })
              ]
            },
            item.id
          )
        )
      })
    ]
  });
}

const PANES = [
  {
    id: 'pane',
    area: 'panes',
    title: 'Spaces',
    data: {
      collapsible: true,
      dock: { enforce: true, pane: 'sessions', pos: 'center' },
      headerVeto: true,
      hideOnly: true,
      minWidth: '240px',
      placement: 'left',
      tabTitleText: () => 'Spaces',
      width: '320px'
    },
    render: () => jsx(SpacesPane, {})
  },
  {
    id: 'bar',
    area: 'panes',
    title: 'Spaces bar',
    data: {
      collapsible: true,
      dock: { enforce: true, pane: 'sessions', pos: 'bottom' },
      height: '48px',
      hideOnly: true,
      maxHeight: '48px',
      minHeight: '48px',
      placement: 'left'
    },
    render: () => jsx(DockedBar, {})
  }
];

const reveal = run => () => {
  host.revealPane(PANE);
  run();
};

const COMMANDS = [
  ...[
    ['previous', 'Previous space', 'ctrl+alt+left', -1],
    ['next', 'Next space', 'ctrl+alt+right', 1]
  ].map(([id, label, combo, delta]) => ({
    id,
    area: KEYBINDS_AREA,
    data: {
      category: 'Spaces',
      defaults: [combo],
      id: `${ID}.${id}`,
      label,
      run: reveal(() => step(delta))
    }
  })),
  ...[
    ['new', 'Spaces: new space', () => $editor.set({})],
    ['edit', 'Spaces: edit current space', () => $editor.set({ id: activeSpace($state.get()).id })]
  ].map(([id, label, run]) => ({
    id: `palette-${id}`,
    area: PALETTE_AREA,
    data: { id: `${ID}.${id}`, keywords: ['spaces', 'agents'], label, run: reveal(run) }
  }))
];

// The app folds its chat list away on full pages (Library, Market…), so these panes and commands leave too.
// shortcut: a chat's address is '/' or an id with a digit in it, switch to an SDK flag if one appears.
function followRoute() {
  let remove = null;

  const sync = () => {
    const path = location.hash.slice(1).split('?')[0];
    const onChat = path.length < 2 || /\d/.test(path);

    if (onChat && !remove) {
      remove = ctx.registerMany([...PANES, ...COMMANDS]);
    } else if (!onChat && remove) {
      remove();
      remove = null;
    }
  };

  sync();
  ctx.addEventListener(navigation, 'currententrychange', sync);
}

export default {
  id: ID,
  name: 'Sidebar Spaces',
  description: 'Group your agents into spaces and switch between them from a bar under the chat list.',
  register(context) {
    ctx = context;

    const saved = ctx.storage.get('state', null);

    $state.set(saved?.spaces?.length ? saved : firstRun());
    opened.clear();

    // Every window saves the whole layout, so it takes over what another one saved.
    ctx.addEventListener(window, 'storage', ({ key, newValue }) => {
      if (key === `hermes.plugin.${ID}.state` && newValue) {
        $state.set({ ...JSON.parse(newValue), active: $state.get().active });
      }
    });

    ctx.onEvent('sessions.changed', ({ payload }) => {
      for (const agent of queryClient.getQueryData(ROSTER)?.agents ?? []) {
        if (payload?.profiles?.includes(agent.route.targetProfile)) {
          void queryClient.invalidateQueries({ queryKey: sessionsKey(agent.key) }, { cancelRefetch: false });
        }
      }
    });

    // The last list shows at once on start and refreshes in place, instead of growing row by row.
    const roster = ctx.storage.get('roster', null);

    if (roster?.groups && !queryClient.getQueryData(ROSTER)) {
      queryClient.setQueryData(ROSTER, roster, { updatedAt: 0 });
    }

    // The app never restores a group chat's tab on start, but still reports it as the visible one.
    if (roster?.groups?.some(group => host.paneVisibility(group.pane).get())) {
      host.revealPane('workspace');
    }

    watchGroups(roster?.groups ?? []);

    followRoute();
  }
};
