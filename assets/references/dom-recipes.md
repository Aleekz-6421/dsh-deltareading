# DOM 与 CUA 配方

以下选择器和步骤适用于灯塔阅读（`www.deltareading.com`）当前页面。页面是 Vue SPA，DOM class 可能随版本变化；先读状态再操作。

## 读页面文字

`getAccessibilityTree` 返回的 `Document` 行包含整页文本；直接取文本时每个单词被单独换行。先用下面的 helper 取出字符串（如果实际 tree 行格式不同，按需微调），再合并空白：

```js
function docValue(tree) {
  const line = tree.split('\n').find(l => l.includes(' Document ') && l.includes(' = "'));
  if (!line) return '';
  const start = line.indexOf(' = "') + 3; // 值的开引号
  let j = start + 1, esc = false;
  for (; j < line.length; j++) {
    const c = line[j];
    if (esc) { esc = false; continue; }
    if (c === '\\') { esc = true; continue; }
    if (c === '"') break;
  }
  try { return JSON.parse(line.slice(start, j + 1)); } catch { return line.slice(start + 1, j); }
}
const flat = docValue(tree).replace(/\n/g, ' ').replace(/\s+/g, ' ');
```

页面里另有导航、推荐、搜索词等噪音；定位正文时可从标题后开始，到 `完成阅读` 之前结束。

## 任务盘点（taskStudent）

- 从顶部 `MenuItem "任务"` 到 `/index/student/taskStudent`；标签 `全部` / `未完成` / `已完成` / `已截止` / `未开始` 都是 `MenuItem`，用 `w.invoke(id)` 切换。**当前 tab 会保留上次点击，不要假定默认 `未完成`**。
- 每张任务卡是一个 `Hyperlink`，整段文字含 `未完成`/`进行中`、标题、`任务量：N 篇 完成率：M %`、`截止日期`；其 `= "https://...taskDetailsStudent?taskId=<taskId>"` 里能取 taskId。
- 详情页若存在 `Button "任务诊断"`，点它 → 等 0.5–1 秒 → 读 `Document` 文本。有剩余：`您有 N 篇文章没有完成` + 每篇名字 + `完成率 0%`。**任务 100% 时这个按钮可能不存在**：此时用顶部 `完成率：100%` + 篇目标 `已完成`/`逾期完成` 判断无剩余，不要卡在找按钮；也可回 `未完成` 列表核对为空。别用完成率百分比反推篇数。
- 空标签（如 `未完成`/`已截止`）显示“暂无新任务，可能 1.您还没有加入老师班级… 2.您的老师还没有布置任务”是平台通用空态模板；不代表账号没有班级，继续看 `全部`/`已完成` 即可。
- **只读盘点允许**：切 `全部`/`未完成`/… 标签、打开任务详情、点 `任务诊断`。**只读盘点禁止**：点开文章页、`完成阅读`、`答题` 或 `提交`。用户明确同意后（或一开始已明确说“把剩余全做”）才进入写流程；过期任务/未知题型单独再确认。

## 读任务页

- URL：`index/student/taskDetailsStudent?taskId=<id>`。
- 文本包含每篇的标题、`已完成` / `逾期完成` / `完成 50%` / `完成 0%`，以及总体 `完成率`。
- 任务列表可能是按行排列，也可能是卡片网格。用 `getScreenshot()` 观察当前布局后，用截图坐标点击目标文章/卡片（点标题或卡片内部）；点前先确认整页滚动位置：`getScreenshot` + `getAccessibilityTree` 的 `bounds` 也能算坐标。
- 点击后读地址栏确认 `articleId` 与标题，不要预设某一篇的 articleId。

## 完成任务后的状态

- 要求“阅读 + 答题”的任务：只完成阅读该篇显示 **`完成 50%`**、总完成率 **+10%**；提交答题后该篇 `已完成`，再 **+10%**（整篇累计 +20%）。
- 只要求“阅读（需点完成阅读）”的任务：完成阅读后该篇直接 `已完成`（过期时 `逾期完成`）、总完成率 **+20%**；不答题。
- 提交后务必要 `Alt+Left` 回任务页 → **`F5`** → 等 1–2 秒再看。`更新完成率` 按钮不一定立即刷新；刷新页面最可靠。

## `完成阅读` 与 `答题`

- `完成阅读`：`Button "完成阅读"`，`w.invoke(id)` 通常可成功点下。
- 成功后：`完成阅读` 消失，出现 `第1题`、`提交`，右侧答题面板显示；页面会回到顶部。
- `答题` tab：`MenuItem "答题" automationId="quizBtn"`，`w.invoke(id)`。
  - 没 `完成阅读` 时点它 → `请先完成阅读`。
  - 已 `完成阅读` 或重开文章（服务端已有 readTime）后点它 → 直接出现 `第1题`。
- 成功/完成判断：页面出现 `第1题` + `提交` + 5 个 `Edit ... "点击答题"`。
- 没有全局的“已阅/已完成”布尔值可读；以页面元素和任务页刷新结果为准。

## 五个匹配空：最稳的填充方式

5 个空是 `input[type=text][readonly][placeholder="点击答题"].el-input__inner`，包在 `.quizInputBoxInner` 里。**它们不接收打字**；点一下会激活底部 5 个关键词选项条（`Group automationId="checkQuizItemBox"`）。

流程：

1. 用 `javascript:` URL 对指定 index 执行（把下面整段接在 `javascript:` 后面；每次只改 `idx`）：

   ```js
   // idx 是 0..4 的数组下标，0 对应第 1 个空；每次只改 idx。
   (() => {
     const idx = 0;
     const el = [...document.querySelectorAll('input[placeholder="点击答题"]')][idx];
     el.click();
     el.focus();
   })()
   ```

   地址栏执行方式：`w.pressKey('l',['ctrl'])` → 等约 0.9 秒 → `w.typeText(js)` → `w.pressKey('Enter')` → 等约 1.1 秒。若 `typeText` 报 `USER_ACTIVE`，地址栏还开着时等 2.5–3 秒后**只重试 `typeText` + Enter**，不要重复 Ctrl+L；也可以改在这一步之前先处理用户操作。
2. 读取 `getAccessibilityTree`，确认焦点落在对应的 `Edit ... "点击答题"` 上，并确认底部选项条出现（文本含 5 个关键词）。
3. 在 tree 里找目标关键词：它所在的 `Group automationId="checkQuizItemBox"` 的 id，然后 `w.invoke(groupId)`。该 group 后面一行是 `Text ... "关键词" ...`。
4. 等 700–800 ms，重新读 tree 的五个 `Edit ... "点击答题" = "..."`；确认刚才的操作落在了**正确的空**。

**关键坑**：选项条会一直在底部。只按 `Tab` 把焦点移到下一个空、不重新 click 的话，选项仍会写入上一个“当前空”。所以：要么用上面的 JS focus 对每个 index 独立激活，要么在当前空可见时用真实坐标 click 后再选；无论哪种，每一步都回读 5 个值。

如果某空选错：重新 JS focus 该空，再选正确关键词即可；提交前可以任意改。

## 读 option 标签的参考代码

```js
function optionGroupId(tree, label) {
  const ls = tree.split('\n');
  for (let i = 0; i < ls.length; i++) {
    if (ls[i].includes('checkQuizItemBox') && i + 1 < ls.length && ls[i + 1].includes('"' + label + '"')) {
      return ls[i].match(/\[([^\]]+)\]/)?.[1] || null;
    }
  }
  return null;
}
```

选项条的关键词顺序由当前文章决定，**按关键词文字找 group，不要依赖下标**。

## 提交与完成检测

1. 逐空确认 5 个 `Edit` 的值与你填的完全一致。
2. `Button "提交"` → `w.invoke(id)` → 等 1.5–2 秒。
3. **成功标志**：`未提交` 消失、`提交` 按钮消失；答案变成蓝色链接；出现 `题目有疑问吗？` 按钮。没有分数展示。
4. 如果仍是 `未提交` 且 5 个空都有值：再等 1 秒重读，然后再 `w.invoke` 一次。不要连点。
5. 没有可见的“提交成功”提示，所以以页面状态变化 + 回任务页刷新为准。

## 离开弹窗

- 文本：`你离开了吗?`；按钮 `返回首页`、`继续学习`。
- `w.invoke` 对 `继续学习` 可能返回 `dispatched:false`；改用截图坐标 click（以当次截图为准，按钮通常在页面中央偏右下区域）。
- 关闭后 `getAccessibilityTree` 中不再有 `你离开了吗`；回阅读页后重新读状态。
- 因“回来”后有效阅读时间可能被扣，若马上点 `完成阅读` 仍报慢，就再等 15–30 秒。

## 清理

如果注入了 `#dshProbe` / 全局调试变量，要把它们删掉；别改 `document.title` 后忘记恢复。不要把整页 DOM 或会话 cookie 打进最终报告。
