# 阅读计时与离开弹窗

用于说明为什么不能一到文章就点“完成阅读/答题”，以及怎么处理“你离开了吗?”。

## 1. 最短阅读时间：60 秒的有效停留

### 页面逻辑

阅读页的前端 `completeRead` 中有：

```js
completeRead: function (t) {
  this.startQuizTime = new Date;
  var e = ((this.readEndTime = new Date).valueOf() - this.enterPageStartTime.valueOf()) / 1e3,
      a = this.getDiffTime();
  a > 0 && (e -= a);
  this.articleDetails.readTime ? this.scrollToTopAndQuiz() : 1 === t ? ... : this.isEnoughTime(e)
}
isEnoughTime: function (t) {
  t < 60
    ? (this.isCompleteRead = !1,
       this.$message({ type: "error", message: this.$t("message.readSlowText"), offset: 100 }))
    : (this.scrollToTopAndQuiz(), this.axiosSubmitReadTime(t))
}
```

- `readSlowText` = `Please slow down！ You are reading too fast！`。
- 阅读有效时间 = 进入阅读页到现在的秒数 − `getDiffTime()`（离开确认弹窗等“鼠标停止”时间段）。
- 所以：**有效停留 < 60 秒时点 `完成阅读`，会得到 `Please slow down！ You are reading too fast！`，不进入答题。**
- 60 秒是前端规则；平台改版后以提示为准。

### 等待策略

- **稳妥策略：从文章内容加载后等 ≥75–80 秒再点 `完成阅读`。** 如果想更稳，等到 2–3 分钟；不要在 60 秒前反复点。
- 点 `答题` 太早的提示是 `请先完成阅读`（来自 `completeRead(1)` 分支），不是英文 `Please slow down`。
- 即使只是先点过 `答题`，只要不刷新页面，阅读计时仍会继续；回到阅读停留到阈值再点 `完成阅读` 即可。
- 如果文章服务端 `readTime` 已为真（比如重新进入或浏览器重启后），再点 `答题` 或 `完成阅读` 会直接进题，不用再等 60 秒。
- `完成阅读` 成功后前端会回去提交阅读记录；只通过界面完成，不要直接调用接口改数据。

## 2. 你离开了吗? —— 约 300 秒无鼠标活动

### 页面逻辑

页面定时检查鼠标活跃状态：

```js
c = setInterval(function () {
  t.mouseActive && (t.stopSecond = 0);
  t.mouseActive || t.showLeaveConfirm || (
    t.stopSecond++,
    t.stopSecond >= 300 && (t.stopSecond = 300, t.setMouseStopTime(), t.confirmLeave())
  );
  t.mouseActive = !1
}, 1e3)
```

弹窗：`你离开了吗?`，确认按钮 `继续学习`，取消按钮 `返回首页`。

`mouseActive` 由鼠标事件设为 true（body.onmouseup、document.onmousemove / onmousewheel 等）。**键盘输入不一定重置它**；页面 JS focus 也不一定算。

- 约 **300 秒连续没有鼠标活动** → 弹窗出现。
- 弹窗文本位于无障碍树末尾：`你离开了吗?`，后面按钮 `返回首页`、`继续学习`。
- 选中 `继续学习` 后：`setMouseStopTime()` 会结束这段“离开”区间，`getDiffTime()` 会把**从弹窗到点继续学习**的时间从阅读有效时间里扣除。所以关闭弹窗后如果不足 60 秒有效时间，还要再等一会儿。
- **`w.invoke` 对“继续学习”可能返回 `dispatched:false`**，请用截图坐标点击（以当次截图为准，按钮通常在页面中央偏右下）。

### 处理建议

- 正常读文章时（进入页面后的 60 秒门槛期间）不会弹；若你只是在等 `完成阅读` 的阈值，这是安全的。
- **不要为了绕过弹窗而自动制造鼠标活动（例如脚本定时 mouseMove/scroll）**。这是平台的离开检测，不是要绕过的障碍。
- 若你本人正在场、确实在阅读，正常滚动或移动鼠标即可；若弹窗出现 → 点 **继续学习** → 视情况补足有效时间 → 点 `完成阅读`。
- 需要中途离开：回来看到弹窗 → 点 **继续学习** → 再视情况补几秒钟 → 点 `完成阅读`。
- 不要通过刷新来绕过弹窗：会回到未提交状态；重新加载文章后阅读时间状态可能改变。
- **千万不要点“返回首页”**：会离开当前任务；也不要关闭标签。

## 3. 与其它状态的交互

- 要求“阅读 + 答题”的任务：**仅完成阅读、未答题** → 该篇 `完成 50%`，不属于 `已完成`；答题提交成功后 → 该篇 `已完成`，总完成率再 +10%，整篇累计 +20%。
- 只要求“阅读”的任务：点过 `完成阅读` 即计满该篇（总 +20%）；过期时显示 `逾期完成`；不需要提交答题。
- 浏览器重启：已完成阅读的标记仍保留（任务页可能显示 `完成 50%`）；重新打开文章后点 `答题` 可直接进入题目。**未提交的答题选择会丢失，需要重填。**
- `更新完成率` 按钮点击后可能不会立刻反映新值；**`F5` 刷新后显示才可靠**。任务页没变化时不要立即认定提交失败。
