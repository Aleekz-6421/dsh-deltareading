/**
 * Profile-installed skill provider for 灯塔阅读 (Delta Reading).
 *
 * The provider contributes one model-invocable skill. Its body and
 * references live under ./assets and are read on demand.
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const SKILL_NAME = 'dsh-deltareading'
const PROVIDER_NAME = 'dsh-deltareading'
const DESCRIPTION = '操作灯塔阅读（deltareading.com）学生端：先扫描待完成任务并汇报还有几个未完成任务、几篇文章，用户同意后一键批量完成剩余；按阅读计时要求停留并处理“你离开了吗”弹窗，点完成阅读，做匹配题并提交，刷新核对完成率（含过期任务补做）。用户提到“灯塔阅读”“deltareading”“还有几个任务/文章”“扫描待完成任务”“一键批量”“做灯塔阅读的任务”“把剩下的都做了”时使用。'

const RESOURCE_BASE = {
  kind: 'directory',
  path: fileURLToPath(new URL('./assets/', import.meta.url)),
}
const BODY_URL = new URL('./assets/SKILL.md', import.meta.url)
const SUMMARY = {
  name: SKILL_NAME,
  description: DESCRIPTION,
  invocation: { modelInvocable: true, userInvocable: true },
  provider: PROVIDER_NAME,
  source: 'plugin',
  resourceBase: RESOURCE_BASE,
}
const CANDIDATE = {
  ...SUMMARY,
  rank: 610,
  locator: BODY_URL,
}

const provider = {
  name: PROVIDER_NAME,
  list: async () => [CANDIDATE],
  get: async () => ({
    ...SUMMARY,
    content: await readFile(BODY_URL, 'utf8'),
  }),
}

export const name = 'dsh-deltareading'
export const inject = ['skills']

export function apply(ctx) {
  ctx.skills.registerProvider(() => provider)
}
