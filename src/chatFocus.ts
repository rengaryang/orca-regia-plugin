// A local, explicit click on a structured chat tab after the paired workspace has been opened.
// Only public `orca computer` commands are used; no coordinates, messages or remote commands.
type Run = (args: string[]) => Promise<any>
type Tab = { index: number; label: string; selected: boolean }

/** Orca's AX label appends a localized explanation after the visible tab name. */
const tabName = (raw: string): string => {
  const withoutState = raw.replace(/\s*\((?:selected|active)\)\s*/gi, ' ').trim()
  const suffix = /,\s*(?:主聊天|支线聊天)：/.exec(withoutState)
  return (suffix ? withoutState.slice(0, suffix.index) : withoutState).trim()
}

const tabsIn = (tree: string): Tab[] => tree.split('\n').flatMap((line) => {
  const match = /^\s*(\d+)\s+(?:sortable|tab)\s+(.+)$/.exec(line)
  if (!match) return []
  const label = tabName(match[2])
  return [{ index: Number(match[1]), label, selected: /\b(?:selected|active)\b|已选中|已选择/i.test(match[2]) }]
})

/** Refuse ambiguity: a chat title alone cannot identify two identically named tabs. */
export function exactTab(tree: string, title: string, home = false): { tab?: Tab; reason?: string } {
  const labels = home ? ['Home', '主聊天'] : [title]
  const found = tabsIn(tree).filter((t) => labels.includes(t.label))
  if (found.length !== 1) return { reason: found.length ? 'Several tabs share this title; select it in Orca.' : 'The exact chat tab is not visible in Orca.' }
  return { tab: found[0] }
}

export function soleSideTab(tree: string): Tab | undefined {
  const tabs = tabsIn(tree)
  if (tabs.length !== 2 || !exactTab(tree, '', true).tab) return
  const sides = tabs.filter(t => tree.split('\n').some(line =>
    line.trim().startsWith(t.index + ' sortable ') && /,\s*支线聊天：/.test(line)))
  if (sides.length === 1 && !['Home', '主聊天'].includes(sides[0].label)) return sides[0]
}

export async function focusChatOnMac(run: Run, input: { title: string; home: boolean; server: string; bot: string; soleSide?: boolean }): Promise<{ focused: boolean; clicked?: boolean; message?: string }> {
  const listed = await run(['computer', 'list-windows', '--app', 'com.stablyai.orca', '--json'])
  const windows = listed?.result?.windows?.filter((w: any) => w?.app?.bundleId === 'com.stablyai.orca' && !w.isMinimized && Number.isSafeInteger(w.id)) ?? []
  if (windows.length !== 1) return { focused: false, message: 'Cannot identify one Orca window for this chat.' }
  const windowId = String(windows[0].id)
  // Query only the tab strip; do not pull chat transcript text into the plugin worker.
  const args = ['computer', 'get-app-state', '--app', 'com.stablyai.orca', '--window-id', windowId, '--query', 'sortable', '--no-screenshot', '--json']
  let before = await run(args)
  let tree = String(before?.result?.snapshot?.treeText ?? '')
  if (!tree) return { focused: false, message: 'Cannot read the Orca chat tab strip.' }
  let found = exactTab(tree, input.title, input.home)
  // Workspace opening can finish before its tab strip redraws. Query again for fresh indexes.
  if (!found.tab && found.reason === 'The exact chat tab is not visible in Orca.') {
    before = await run(args)
    tree = String(before?.result?.snapshot?.treeText ?? '')
    found = exactTab(tree, input.title, input.home)
  }
  // A restored remote session may carry only the bot name. Require the same
  // unique Home + side pair on two snapshots, with explicit Orca role labels.
  if (!found.tab && input.soleSide && !input.home && input.title === input.bot) {
    const side = soleSideTab(tree)
    if (side) {
      const again = await run(args)
      const fresh = soleSideTab(String(again?.result?.snapshot?.treeText ?? ''))
      if (fresh?.label === side.label) found = { tab: fresh }
    }
  }
  if (!found.tab) return { focused: false, message: found.reason }
  if (found.tab.selected) return { focused: true }
  const clicked = await run(['computer', 'click', '--app', 'com.stablyai.orca', '--window-id', windowId, '--element-index', String(found.tab.index), '--no-screenshot', '--json'])
  if (!clicked?.ok) return { focused: false, message: String(clicked?.error?.message ?? 'Orca could not click the tab.') }
  const after = await run(args)
  const afterTree = String(after?.result?.snapshot?.treeText ?? '')
  const current = exactTab(afterTree, found.tab.label, input.home)
  if (current.tab?.selected) return { focused: true }
  const focusLine = /The focused UI element is\s+\d+\s+(?:sortable|tab)\s+(.+)/i.exec(afterTree)?.[1]
  const focusedLabel = focusLine ? tabName(focusLine) : ''
  if (current.tab && focusedLabel === current.tab.label) return { focused: false, clicked: true, message: 'Clicked the exact chat tab and Orca focused it; the selected state is not exposed, so verify the visible chat.' }
  return { focused: false, clicked: true, message: 'Orca accepted the exact chat tab click, but its selected state could not be confirmed.' }
}
