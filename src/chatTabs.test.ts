// Bot chat tabs: the chooser reads only the open tabs of the bot's Bots home, the explicit CLI builder
// validates both bot and chat, and the panel exposes the chooser only when there is something to choose.
import { assert, test } from 'orca/testing'
import { HOME } from '../demo/demo.mjs'
import { argomentiApriChatBot, argomentiDi } from './fonti'
import { exactTab, focusChatOnMac, soleSideTab } from './chatFocus'
import { componi, normaCli } from './norma'
import { NEUTRE } from './opzioni'

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0)
const CHAT = '49df02fd-0d0b-4c65-8b71-5f0304d6444f'
const SERVER = { name: 'hub', on: 'hub' }

function quadroChat(agenti: any[], chats: any[] = [], altreSchede: any[] = []) {
  const parte = normaCli(
    {
      bots: [{ id: 'bot-atlas', name: 'Atlas', agent: 'claude', server: SERVER }],
      perBot: { 'bot-atlas': { item: { items: [] }, lavori: { workspaces: [] }, chat: { chats } } },
      schede: [
        {
          workspaceKind: 'folder-workspace',
          worktreeId: 'folder:casa',
          repo: 'Bots',
          displayName: 'Atlas',
          path: '/home/demo-server/.orca/bots/atlas',
          bot: 'Atlas',
          botHome: true,
          _server: 'hub',
          agents: agenti
        },
        ...altreSchede
      ],
      automazioni: [],
      posta: []
    },
    HOME
  )
  return componi({ adesso: NOW, cli: { parte, quando: NOW, errore: null }, motore: { parte: null, errore: null }, motoreSpento: true, api: { workspaces: null }, botInArrivo: [], casa: HOME, opzioni: NEUTRE })
}

test('opening a specific bot chat has its own validated builder and is never part of a read command', () => {
  assert.deepEqual(argomentiApriChatBot(CHAT, 'mac-work'), ['bot', 'chats', 'open', `--chat=${CHAT}`, '--bot=mac-work', '--focus', '--json'])
  assert.deepEqual(argomentiApriChatBot(CHAT, 'mac-work', { server: 'hub' }), ['bot', 'chats', 'open', `--chat=${CHAT}`, '--bot=mac-work', '--focus', '--environment', 'hub', '--json'])
  assert.deepEqual(argomentiApriChatBot(CHAT, 'mac-work', { focus: false }), ['bot', 'chats', 'open', `--chat=${CHAT}`, '--bot=mac-work', '--json'])
  assert.deepEqual(argomentiApriChatBot(CHAT, 'mac-work', { riapri: true }), ['bot', 'chats', 'open', `--chat=${CHAT}`, '--bot=mac-work', '--json'])

  for (const x of ['', '-x', 'chat id', 'chat;rm', 'x'.repeat(122)]) assert.throws(() => argomentiApriChatBot(x, 'mac-work'), /invalid bot chat id/)
  for (const x of ['', '   ', '-bot', '\u0001bot', 'x'.repeat(162)]) assert.throws(() => argomentiApriChatBot(CHAT, x), /invalid bot name/)
  for (const x of ['local', ' hub', '--x', 'x\ny']) assert.throws(() => argomentiApriChatBot(CHAT, 'mac-work', { server: x }), /invalid server name/)
  for (const c of ['apriChatBot', 'riapriChatBot'] as const) assert.throws(() => argomentiDi(c), /explicit action builder/)
})

test('open chat tabs come only from listed agents in the bot home, Home first and titled from the chat list', () => {
  const q = quadroChat(
    [
      { orcaSessionId: 'chat-old', address: 'orca_session_id:chat-old', state: 'done', activity: { listed: false, title: 'Old chat' } },
      { orcaSessionId: 'chat-other', address: 'orca_session_id:chat-other', state: 'done', activity: { listed: true, status: 'waiting', title: 'Activity title' } },
      { orcaSessionId: 'chat-child', address: 'orca_session_id:chat-child', state: 'working', displayName: 'Child display title', taskTitle: 'Child task title', activity: { listed: true, childOf: 'parent' } },
      { orcaSessionId: 'chat-folded', address: 'orca_session_id:chat-folded', state: 'working', activity: { listed: true, foldedChild: true } },
      { address: 'orca_session_id:chat-addr', conversationName: 'Conversation title', state: 'done', activity: { listed: true, status: 'done' } },
      { orcaSessionId: 'chat-home', address: 'orca_session_id:chat-home', state: 'done', activity: { listed: true, status: 'working', title: 'Activity Home' } }
    ],
    [
      { id: 'chat-other', title: 'Other title from chats', closed: false, home: false },
      { id: 'chat-home', title: 'Home', closed: false, home: true }
    ],
    [
      {
        workspaceKind: 'worktree',
        worktreeId: 'wt_other',
        repo: 'alpha',
        displayName: 'alpha',
        path: '/home/demo-server/alpha',
        bot: 'Atlas',
        _server: 'hub',
        agents: [{ orcaSessionId: 'chat-row', address: 'orca_session_id:chat-row', state: 'working', activity: { listed: true, title: 'Not a home tab' } }]
      }
    ]
  )
  const bot = q.bot.find((b: any) => b.id === 'bot-atlas')
  assert.ok(bot)
  assert.deepEqual(bot.chatTabs, [
    { id: 'chat-home', titolo: 'Home', home: true, stato: 'al lavoro' },
    { id: 'chat-other', titolo: 'Other title from chats', home: false, stato: 'aspetta te' },
    { id: 'chat-child', titolo: 'Child display title', home: false, stato: 'al lavoro' },
    { id: 'chat-addr', titolo: 'Conversation title', home: false, stato: 'finito' }
  ])
  assert.equal(bot.chatTabs.some((t: any) => t.id === 'chat-old' || t.id === 'chat-folded' || t.id === 'chat-row'), false)

  const senzaTab = quadroChat([{ orcaSessionId: 'chat-old', state: 'done', activity: { listed: false } }])
  const senzaBot = senzaTab.bot.find((b: any) => b.id === 'bot-atlas')
  assert.ok(senzaBot)
  assert.equal('chatTabs' in senzaBot, false)
})

test('paired host structured chat rows without activity.listed select only open sessions', () => {
  const q = quadroChat(
    [
      { orcaSessionId: 'chat-home', address: 'orca_session_id:chat-home', structuredHostOwned: true, state: 'done', conversationName: 'Atlas' },
      { orcaSessionId: 'chat-work', address: 'orca_session_id:chat-work', structuredHostOwned: true, parentPaneKey: 'peer:peerconv_example', state: 'working', taskTitle: 'Task', conversationName: 'Atlas' },
      { orcaSessionId: 'terminal-old', address: 'term_old', state: 'done' }
    ],
    [
      { id: 'chat-work', title: 'Monitoring', closed: false, home: false },
      { id: 'chat-home', title: 'Home', closed: false, home: true },
      { id: 'history-only', title: 'Earlier chat', closed: false, home: false }
    ]
  )
  const bot = q.bot.find((b: any) => b.id === 'bot-atlas')
  assert.ok(bot)
  assert.deepEqual(bot.chatTabs, [
    { id: 'chat-home', titolo: 'Home', home: true, stato: 'finito' },
    { id: 'chat-work', titolo: 'Monitoring', home: false, stato: 'al lavoro' }
  ])
})

test('a homelab-like bot home includes its open side chat and matches the exact side-chat title', async () => {
  const V = await import('../panel/viste.js')
  const HOME_ID = '9515e5f7-d15d-4290-bf18-41aa3eda8632'
  const CHILD_ID = '33b6ea88-766f-46fa-af4a-9c3391c6a0b6'
  const CHILD_TITLE = '部署小竹子权限分离版，实机旧报告只读验收'
  const q = quadroChat(
    [
      {
        orcaSessionId: CHILD_ID,
        address: `orca_session_id:${CHILD_ID}`,
        paneKey: `structured-agent-session-${CHILD_ID}:6923628c-3e94-46ce-a022-0f531e5d91d8`,
        parentPaneKey: `structured-agent-session-${HOME_ID}:58652828-336e-43b9-ad93-709ac78549c4`,
        structuredHostOwned: true,
        state: 'working',
        displayName: CHILD_TITLE,
        taskTitle: CHILD_TITLE,
        conversationName: 'Atlas',
        activity: { listed: true, status: 'working', title: 'Atlas', childOf: `structured-agent-session-${HOME_ID}:58652828-336e-43b9-ad93-709ac78549c4` }
      },
      {
        orcaSessionId: HOME_ID,
        address: `orca_session_id:${HOME_ID}`,
        paneKey: `structured-agent-session-${HOME_ID}:58652828-336e-43b9-ad93-709ac78549c4`,
        parentPaneKey: null,
        structuredHostOwned: true,
        state: 'done',
        conversationName: 'Atlas',
        activity: { listed: true, status: 'done', title: 'Atlas' }
      }
    ],
    [{ id: HOME_ID, title: 'Home', closed: false, home: true }]
  )
  const bot = q.bot.find((b: any) => b.id === 'bot-atlas')
  assert.ok(bot)
  assert.deepEqual(bot.chatTabs, [
    { id: HOME_ID, titolo: 'Home', home: true, stato: 'finito' },
    { id: CHILD_ID, titolo: CHILD_TITLE, home: false, stato: 'al lavoro' }
  ])
  assert.equal(bot.chatTabs.length, 2)
  assert.equal(V.haSceltaChat(bot), true)
  assert.deepEqual(V.bersaglioChat(bot, CHILD_ID), { percorso: null, terminale: null, server: 'hub', bot: 'bot-atlas', chat: CHILD_ID })

  const treeFor = (selected: boolean) => `2 of 471 elements match "sortable"; showing them with their ancestors.\n\t985 sortable 主聊天, 主聊天：bot 的主要对话。它的记忆、自动化以及他人的请求都会汇集到这里\n\t986 sortable ${CHILD_TITLE}${selected ? ' (selected)' : ''}, 支线聊天：与此 bot 讨论另一个话题`
  const tab = bot.chatTabs.find((t: any) => t.id === CHILD_ID)
  assert.ok(tab)
  assert.equal(exactTab(treeFor(false), tab.titolo).tab?.index, 986)
  let selected = false
  const commands: string[][] = []
  const run = async (args: string[]) => {
    commands.push(args)
    if (args[1] === 'list-windows') return { ok: true, result: { windows: [{ id: 17, app: { bundleId: 'com.stablyai.orca' } }] } }
    if (args[1] === 'click') { selected = true; return { ok: true } }
    return { ok: true, result: { snapshot: { treeText: treeFor(selected) } } }
  }
  assert.deepEqual(await focusChatOnMac(run, { title: tab.titolo, home: tab.home, server: 'hub', bot: 'Atlas' }), { focused: true })
  assert.equal(commands.filter((a) => a[1] === 'click').length, 1)
  const click = commands.find((a) => a[1] === 'click')
  assert.equal(click?.[click.indexOf('--element-index') + 1], '986')
})

test('restored remote chat with a real structured pane is a tab without host-owned or listed flags', () => {
  const home = '00000000-0000-4000-8000-000000000001'
  const restored = '00000000-0000-4000-8000-000000000002'
  const pane = `structured-agent-session-${restored}:00000000-0000-4000-8000-000000000003`
  const row = { orcaSessionId: restored, address: `orca_session_id:${restored}`, paneKey: pane, parentPaneKey: null, state: 'done', subagentObservation: 'unverifiable' }
  const q = quadroChat(
    [
      { orcaSessionId: home, address: `orca_session_id:${home}`, structuredHostOwned: true, paneKey: `structured-agent-session-${home}:00000000-0000-4000-8000-000000000004`, state: 'done' },
      row,
      { ...row, orcaSessionId: '00000000-0000-4000-8000-000000000005', address: 'orca_session_id:00000000-0000-4000-8000-000000000005', paneKey: 'term_123' },
      { ...row, orcaSessionId: '00000000-0000-4000-8000-000000000006', address: 'orca_session_id:00000000-0000-4000-8000-000000000006', paneKey: 'structured-agent-session-00000000-0000-4000-8000-000000000006:00000000-0000-4000-8000-000000000003', parentPaneKey: pane },
      { ...row, orcaSessionId: '00000000-0000-4000-8000-000000000007', address: 'orca_session_id:wrong', paneKey: 'structured-agent-session-00000000-0000-4000-8000-000000000007:00000000-0000-4000-8000-000000000003' }
    ],
    [
      { id: restored, title: 'Monitoring', closed: false, home: false },
      { id: home, title: 'Home', closed: false, home: true },
      { id: '00000000-0000-4000-8000-000000000008', title: 'Historical but closed false', closed: false, home: false }
    ]
  )
  assert.deepEqual(q.bot.find((b: any) => b.id === 'bot-atlas')?.chatTabs, [
    { id: home, titolo: 'Home', home: true, stato: 'finito' },
    { id: restored, titolo: 'Monitoring', home: false, stato: 'finito' }
  ])
})

test('the panel offers a chooser only for a bot with more than one open tab and keeps direct targets unchanged', async () => {
  const V = await import('../panel/viste.js')
  const q = quadroChat(
    [
      { orcaSessionId: 'chat-home', state: 'done', activity: { listed: true, title: 'Home' } },
      { orcaSessionId: 'chat-other', state: 'done', activity: { listed: true, title: 'Other title' } }
    ],
    [
      { id: 'chat-home', title: 'Home', home: true },
      { id: 'chat-other', title: 'Other title', home: false }
    ]
  )
  const bot = q.bot.find((b: any) => b.id === 'bot-atlas')
  assert.equal(V.haSceltaChat(bot), true)
  assert.equal(V.haSceltaChat({ ...bot, server: { ...bot.server, vecchio: true } }), false)
  assert.equal(V.azScegliChat(bot), ' data-chat-scelta="bot-atlas" aria-haspopup="menu" aria-expanded="false"')
  assert.deepEqual(V.bersaglioChat(bot, 'chat-other'), { percorso: null, terminale: null, server: 'hub', bot: 'bot-atlas', chat: 'chat-other' })
  assert.deepEqual(V.chatDi(bot), { percorso: '/home/demo-server/.orca/bots/atlas', terminale: null, server: 'hub', bot: 'bot-atlas' })
  const f = V.flusso(q, NOW)
  assert.ok(V.haSceltaChat(f.orchestratore) || f.bot.some((b: any) => V.haSceltaChat(b)))

  const html = V.panoramica(q, NOW, {})
  assert.ok(html.includes('class="collega chat" data-apri="'))
  assert.ok(html.includes('data-chat-scelta="bot-atlas" aria-haspopup="menu" aria-expanded="false"'))
  const bottone = /class="collega chat" data-apri="([^"]*)" data-chat-scelta="bot-atlas"/.exec(html)
  assert.ok(bottone?.[1])
  assert.deepEqual(JSON.parse(bottone[1].replace(/&quot;/g, '"')), { percorso: '/home/demo-server/.orca/bots/atlas', terminale: null, server: 'hub', bot: 'bot-atlas' })

  const uno = quadroChat([{ orcaSessionId: 'chat-home', state: 'done', activity: { listed: true, title: 'Home' } }], [{ id: 'chat-home', title: 'Home', home: true }])
  const botUno = uno.bot.find((b: any) => b.id === 'bot-atlas')
  assert.equal(V.haSceltaChat(botUno), false)
  assert.equal(V.azScegliChat(botUno), ' data-chat-scelta="bot-atlas" aria-haspopup="menu" aria-expanded="false"')
  assert.equal(V.panoramica(uno, NOW, {}).includes('data-chat-scelta="bot-atlas"'), true)
})

test('Mac tab matching uses one exact accessible title and refuses duplicate titles', async () => {
  assert.equal(exactTab('1 sortable 主聊天\n2 sortable Monitoring', 'Home', true).tab?.index, 1)
  assert.equal(exactTab('1 sortable Monitoring\n2 sortable Monitoring', 'Monitoring').tab, undefined)
  const localizedTree = '2 of 471 elements match "sortable"; showing them with their ancestors.\n\t985 sortable 主聊天, 主聊天：bot 的主要对话。它的记忆、自动化以及他人的请求都会汇集到这里\n\t986 sortable Improve monitoring dashboard, 支线聊天：与此 bot 讨论另一个话题'
  const localizedTitle = 'Improve monitoring dashboard'
  assert.equal(exactTab(localizedTree, 'Home', true).tab?.index, 985)
  assert.equal(exactTab(localizedTree, localizedTitle).tab?.index, 986)
  assert.equal(exactTab(localizedTree + '\n\t987 sortable ' + localizedTitle + ', 支线聊天：与此 bot 讨论另一个话题', localizedTitle).tab, undefined)
  let selected = false
  const commands: string[][] = []
  const run = async (args: string[]) => {
    commands.push(args)
    if (args[1] === 'list-windows') return { ok: true, result: { windows: [{ id: 17, app: { bundleId: 'com.stablyai.orca' } }] } }
    if (args[1] === 'click') { selected = true; return { ok: true } }
    return { ok: true, result: { snapshot: { treeText: `0 window Orca\n1 container hub Atlas\n2 sortable 主聊天\n3 sortable Monitoring${selected ? ' (selected)' : ''}` } } }
  }
  assert.deepEqual(await focusChatOnMac(run, { title: 'Monitoring', home: false, server: 'hub', bot: 'Atlas' }), { focused: true })
  assert.equal(commands.filter((a) => a[1] === 'click').length, 1)
  assert.equal(commands.find((a) => a[1] === 'click')?.includes('3'), true)

  let reads = 0
  const realRun = async (args: string[]) => {
    if (args[1] === 'list-windows') return { ok: true, result: { windows: [{ id: 17, app: { bundleId: 'com.stablyai.orca' } }] } }
    if (args[1] === 'click') { assert.equal(args[args.indexOf('--element-index') + 1], '985'); return { ok: true } }
    reads++
    return { ok: true, result: { snapshot: { treeText: reads === 1 ? 'No elements match "sortable".' : localizedTree + '\nThe focused UI element is 985 sortable 主聊天, 主聊天：bot 的主要对话。它的记忆、自动化以及他人的请求都会汇集到这里' } } }
  }
  assert.deepEqual(await focusChatOnMac(realRun, { title: 'Home', home: true, server: 'hub', bot: 'Atlas' }), { focused: false, clicked: true, message: 'Clicked the exact chat tab and Orca focused it; the selected state is not exposed, so verify the visible chat.' })
})

test('restored paired chat with a generic title requires one stable, labelled side and Home', async () => {
  const home = '1 sortable 主聊天, 主聊天：bot'
  const side = '2 sortable Renamed, 支线聊天：bot'
  const tree = [home, side].join('\n')
  assert.equal(soleSideTab(tree)?.index, 2)
  for (const other of [side, home, tree + '\n3 sortable Other, 支线聊天：bot', home + '\n2 sortable Other', home + '\n2 sortable Home, 支线聊天：bot']) {
    assert.equal(soleSideTab(other), undefined)
  }
  for (const variant of ['unique', 'multiple', 'changed', 'specific']) {
    const clicks: string[] = []
    let reads = 0
    const run = async (args: string[]) => {
      if (args[1] === 'list-windows') return { result: { windows: [{ id: 1, app: { bundleId: 'com.stablyai.orca' } }] } }
      if (args[1] === 'click') { clicks.push(args[args.indexOf('--element-index') + 1]); return { ok: true } }
      reads++
      return { result: { snapshot: { treeText: variant === 'changed' && reads >= 3 ? tree.replace('Renamed', 'Different') : tree } } }
    }
    await focusChatOnMac(run, { server: 'hub', bot: 'Atlas', home: false, title: variant === 'specific' ? 'Missing' : 'Atlas', soleSide: variant !== 'multiple' })
    assert.deepEqual(clicks, variant === 'unique' ? ['2'] : [])
  }
})
