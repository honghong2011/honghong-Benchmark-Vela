# honghongBenchmark 调研文档

> 手环版「安兔兔」-- 面向小米手环 10 Pro 及所有运行 Xiaomi Vela / HyperOS 设备的跨平台跑分软件
>
> 阶段：调研定稿（第 4 版）｜ 日期：2026-08-16 ｜ 状态：方案已定死，可直接开工

---

## 目录

1. [项目定位](#1-项目定位)
2. [技术栈（已确认）](#2-技术栈已确认)
3. [官方 API 清单与 manifest 定案](#3-官方-api-清单与-manifest-定案)
4. [跑分引擎设计（全部可执行）](#4-跑分引擎设计全部可执行)
5. [UI 设计（四页流程）](#5-ui-设计四页流程)
6. [评分公式（定死）](#6-评分公式定死)
7. [实施计划](#7-实施计划)
8. [参考资料](#8-参考资料)

---

## 1. 项目定位

| 维度 | 说明 |
|------|------|
| 目标设备 | 小米手环 10 Pro（336×480 矩形屏，DP 宽度 168） |
| 跨平台范围 | 所有运行 Xiaomi Vela / HyperOS 的可穿戴设备 |
| 开发方式 | Vela JS 快应用（`.ux` 三段式） |
| 跑分项 | CPU 算力（浮点 / 整数 / 大数 / 圆周率）、图形渲染（粒子动画帧率）、存储读写 |
| 评分 | 安兔兔式大整数（千分制），不用 0~100 |
| 3D / WebGL | 不做（BES 芯片 GPU 为 2.5D 矢量加速，无 3D 光栅化；快应用无 canvas/WebGL） |

---

## 2. 技术栈（已确认）

| 项目 | 值 |
|------|------|
| OS | NuttX 12.3.0（Xiaomi Vela） |
| JS 引擎 | **QuickJS**（openvela 官方 FAQ 确认，非 V8/Node） |
| 应用框架 | HapJS（类 Vue 2 MVVM，`.ux` = template + style + script） |
| 构建工具 | aiot-toolkit CLI（`aiot build` / `aiot start --watch`），与课表项目一致 |
| QuickJS 能力 | ES2020 ✅ / BigInt ✅ / TypedArray ✅ / async-await ✅ / Math 库 ✅ |
| 计时 | 运行时自动探测 `performance.now()`，无则回退 `Date.now()`（代码写死，两条路都内置） |

---

## 3. 官方 API 清单与 manifest 定案

### 3.1 用到的全部官方 API（接口非常详细，全部来自 iot.mi.com/vela 官方文档）

**`@system.device`（设备信息）**

| API | 返回 | 用途 |
|-----|------|------|
| `device.getInfo()` | brand / manufacturer / model / **product（设备代号）** / osType / osVersionName / osVersionCode / platformVersionName / platformVersionCode / APILevel / **screenWidth / screenHeight / screenDensity / screenShape** / deviceType | 设备信息页 + 图形测试自适应屏幕 |
| `device.getDeviceId()` | deviceId（需权限） | 设备唯一标识展示 |
| `device.getSerial()` | serial（需权限） | 序列号展示 |
| `device.getTotalStorage()` | totalStorage (Byte) | 容量展示 |
| `device.getAvailableStorage()` | availableStorage (Byte) | 容量展示 |

**`@system.file`（存储测速）**

| API | 关键参数 | 用途 |
|-----|----------|------|
| `file.writeArrayBuffer()` | uri / buffer (Uint8Array) / append / position | 顺序写测速 |
| `file.readArrayBuffer()` | uri / position / length | 顺序读测速 |
| `file.delete()` | uri | 测速文件清理 |
| `file.access()` | uri | 测前检查残留 |

> 错误码：202 参数错误 / 300 I/O 错误 / 301 文件不存在。测速统一在 **Files 分区**（`internal://files/bench/`）进行——永久分区、不被系统自动清理、结果稳定。Cache 分区可能被系统删除，不用。

**`@system.storage`（KV 测速 + 历史成绩）**：`storage.set / get / delete`。

**UI 组件（官方组件文档）**

| 组件 | 用途 |
|------|------|
| `<progress type="arc">` | 测试中环形进度（支持 start-angle / total-angle / radius / center-x/y） |
| `<progress type="horizontal">` | 子项分数条、总进度条（color / layer-color / stroke-width） |
| `<chart type="bar">` | 结果页子项分数对比柱状图（strokeColor / fillColor / axisTick） |
| `<text>` / `<div>` | 布局与数字展示 |

**动画能力（官方动画样式文档确认）**

| 能力 | 支持 | 用途 |
|------|------|------|
| `transform: translate/rotate/scale` | ✅ | 粒子动画定位 |
| `@keyframes` + `animation-name/duration/iteration-count` | ✅ | 可动画属性：background-color / opacity / width / height / transform | 引擎驱动的过渡装饰 |
| `transition` | ✅（width/height/opacity/border-width/background-color） | 按钮状态过渡 |
| 动态 style 绑定 | ✅（课表项目已验证 `style="left:{{x}}dp"`） | JS 驱动粒子坐标 |

### 3.2 manifest.json 定案

```json
{
  "package": "com.honghong.benchmark",
  "name": "honghongBenchmark",
  "versionName": "1.0.0",
  "versionCode": 1,
  "minPlatformVersion": 1100,
  "icon": "/common/logo.png",
  "simulationVersion": "default",
  "deviceTypeList": ["watch"],
  "features": [
    { "name": "system.router" },
    { "name": "system.device" },
    { "name": "system.file" },
    { "name": "system.storage" },
    { "name": "system.prompt" },
    { "name": "system.vibrator" }
    { "name": "system.battery" }
  ],
  "permissions": [
    { "name": "hapjs.permission.DEVICE_INFO" }
  ],
  "config": { "logLevel": "log", "designWidth": 168 },
  "router": {
    "entry": "pages/index",
    "pages": {
      "pages/index":  { "component": "index" },
      "pages/run":    { "component": "run" },
      "pages/result": { "component": "result" },
      "pages/device": { "component": "device" },
      "pages/gfx":   { "component": "gfx" }
    }
  }
}
```

### 3.3 存储分区与容量（官方 + 社区实测）

- 分区（官方「项目结构」文档）：**Cache**（缓存，系统可清理）/ **Files**（永久，应用管理）/ Mass（大文件，不保证可用）/ Temp（只读临时）。测速用 Files。
- 容量：总空间几百 MB 级（非 GB），测速数据量全部控制在 **KB 级**。
- 系统预留（社区第三方跑分/文件类应用实测数据，本地 Vela 技能库收录）：手环 10 系列预留 90MB、手环 9 系列 64MB、手环 8 Pro 84MB、Redmi Watch 5/6 120MB。实际可用 = 总空间 − 预留 − 已用。设备信息页按此换算展示。
- 读写速度参考量级（同来源实测）：**写 ~128 KB/s，读 ~263 KB/s**。

---

## 4. 跑分引擎设计（全部可执行）

> 目录 `src/common/bench/`，六个模块，全部标准 ES2020，无原生依赖。

### 4.1 `timer.js` -- 计时器（运行时自动探测，两条路都内置）

```js
// 探测一次，缓存结果：优先 performance.now()（高精度），无则 Date.now()
const hiRes = (typeof performance !== 'undefined' && typeof performance.now === 'function')
export const now = hiRes ? () => performance.now() : () => Date.now()
export const sleep = (ms) => new Promise(r => setTimeout(r, ms))
```

### 4.2 `cpu.js` -- CPU 算力（4 项）

**设计原则：固定时长（而非固定迭代数）** -- 慢设备自动少跑、快设备自动多跑，跑满即停，跨设备公平。

```js
// ① 浮点运算：三角函数 + 开方混合，跑满 2000ms，记录总迭代数
async function benchFloat(durationMs) {
  const t0 = now(); let x = 0.123456789, n = 0
  while (now() - t0 < durationMs) {
    for (let i = 0; i < 1000; i++) {        // 内层 1000 次一批，减少 now() 调用开销
      x = Math.sin(x) + Math.cos(x) * Math.sqrt((i % 997) + 1)
    }
    n += 1000
  }
  return { iterations: n, opsPerSec: Math.round(n / ((now() - t0) / 1000)), checksum: x }
}
// ② 整数运算：LCG 乘加 + 位运算，跑满 2000ms，同上结构
//    s = (s * 1103515245 + 12345) & 0x7fffffff
// ③ BigInt 大数运算：乘/模混合，跑满 2000ms
//    a = (a * 1000003n) % 1000000007n
```

**④ 圆周率（特色项）：Machin 公式 + BigInt 定点运算**

```js
// π = 4 * (4*arctan(1/5) - arctan(1/239))，arctan 泰勒展开用 BigInt 缩放 n 位
function arctanInv(x, digits) {
  const scale = 10n ** BigInt(digits)
  let term = scale / BigInt(x), sum = term
  const x2 = BigInt(x * x)
  for (let i = 1; term !== 0n; i++) {
    term = term / x2
    sum += (i % 2 === 1 ? -1n : 1n) * term / BigInt(2 * i + 1)
  }
  return sum
}
export function computePi(digits) {
  const t0 = now()
  const pi = 4n * (4n * arctanInv(5, digits) - arctanInv(239, digits))
  return { digits, ms: now() - t0, head: pi.toString().slice(0, 15) }
}
// 跑三档：1000 位 / 2500 位 / 5000 位，各计时。
// 防超时：单档超 30s 自动跳过下一档（低性能设备保护），已完成的档正常计分。
// 展示：跑完显示 "π = 3.14159265358979..." 前 15 位 + 位数 + 耗时。
```

> 防卡死关键：CPU 测试用 `while + await sleep(0)` 的方式每批让出事件循环？不需要 -- 单项最长 2 秒的同步循环不会触发看门狗；π 的 5000 位档如超时上限则中断（用循环内检查 now() 实现，非无限等待）。

### 4.3 `gfx.js` -- 图形渲染（独立页面，星环粒子 + FPS 统计）

> **独立测试页**：图形测试单独用一个专用页面（`pages/gfx`）承载。它与 CPU / 存储测试**不同时进行**，而是整个流程分两段：run 页先跑完 CPU + 存储 -> 跳转 gfx 页跑图形 -> 跳转 result 页。这样 gfx 页面除了粒子本身外没有任何其他 UI 开销，测得的 FPS 最纯净。

**测试场景：「星环粒子」** -- N 个小圆点绕中心公转（半径、相位、速度各不相同），视觉上是一个旋转的电子云/星环。每帧算 N 次三角函数，同时压合成渲染与 CPU 数学。

**两个档位（轻载 / 重载）：**

| 档位 | 粒子数 | 时长 | 记录 |
|------|--------|------|------|
| 轻载 | 16 | 5s | 平均 FPS（去掉第 1 秒预热） |
| 重载 | 32 | 5s | 平均 FPS（去掉第 1 秒预热） |

- 两档**顺序执行**（先轻后重，中间停 1 秒清屏），不并发。
- 取每档后 4 秒帧数均值 = 该档 FPS。
- gfx 页面 UI 极简：粒子星环 + 顶部当前档位文字 + FPS 实时数字（低频更新，每 500ms 刷一次，不参与帧循环）。

```js
// 生成 N 个粒子（半径 r、角速度 w、初相位 φ、大小 s、颜色 c 各不相同）
function makeOrbs(n) {
  const orbs = []
  for (let i = 0; i < n; i++) {
    orbs.push({
      r: 20 + (i * 50 / n),
      w: 0.5 + (i % 5) * 0.25,
      p: (i * 2 * Math.PI) / n,
      s: 2 + (i % 3),
      c: i % 2 ? '#33B4FF' : '#5AC8FA'
    })
  }
  return orbs
}
```

**模板（`.ux`，两种定位方式，优先 A，回退 B）：**

```html
<!-- 方式 A：transform 绑定（首选，只触发合成不触发布局） -->
<div class="orb" for="{{orbs}}"
     style="width:{{item.s}}dp;height:{{item.s}}dp;background-color:{{item.c}};
            transform:translateX({{item.x}}dp) translateY({{item.y}}dp)"></div>

<!-- 方式 B：left/top 绑定（课表项目已验证可行的写法，若 A 的字符串拼接绑定不被支持则用 B） -->
```

**FPS 统计（帧计数法，核心）：**

```js
// JS 驱动：每帧更新全部粒子坐标 -> 数据绑定 -> 框架 diff -> 重渲染
startFrameLoop() {
  this.frames = 0
  this.timer = setInterval(() => {
    this.t += 0.016
    this.orbs.forEach(o => {
      const a = o.p + o.w * this.t
      o.x = Math.cos(a) * o.r
      o.y = Math.sin(a) * o.r
    })
    this.frames++
  }, 16)                                        // 目标 60fps
  this.fpsTimer = setInterval(() => {           // 每 1000ms 结算一次
    this.fpsSamples.push(this.frames)
    this.frames = 0
  }, 1000)
}
```

- 计时器清理：`onHide` / `onDestroy` 必须 `clearInterval`（课表项目模式）。
- 注意：粒子坐标数据直接改在数组对象上，通过框架数据绑定刷新，**帧循环里不做任何多余的事**（不 console.log、不字符串拼接、不访问 DOM）。

### 4.4 `storage.js` -- 存储测速（KB 级，全异步 Promise 封装）

```js
import file from '@system.file'

const DIR = 'internal://files/bench/'
const wrap = (fn) => new Promise((res, rej) => fn({
  success: res, fail: (d, c) => rej(new Error('code ' + c))
}))

// ① 顺序写：4KB × 32 次 append = 128KB，总耗时 -> KB/s
async function benchSeqWrite() {
  const block = new Uint8Array(4096)          // 伪随机填充固定 pattern
  for (let i = 0; i < 4096; i++) block[i] = (i * 7 + 13) & 0xff
  const t0 = now()
  for (let i = 0; i < 32; i++) {
    await wrap(o => file.writeArrayBuffer({
      uri: DIR + 'w.tmp', buffer: block, append: i > 0, ...o }))
  }
  const ms = now() - t0
  return { kbps: Math.round(128 / (ms / 1000)), ms }
}
// ② 顺序读：readArrayBuffer 分 4KB×32 块读回 128KB -> KB/s
// ③ 随机小 IO：写 32 个 1KB 文件 -> 逐个读 -> 逐个删，全程计时 -> ops/s
// ④ KV 测速：storage.set/get 各 20 次键值（4KB 文本），平均单次耗时 -> ms/op
// ⑤ 清理：全部 file.delete + storage.delete（finally 中执行，保证异常也清理）
```

- 数据总量 ≈ 128KB 写 + 128KB 读 + 32KB 小文件 + 80KB KV ≈ **400KB 以内**，对手环几百 MB 空间零压力。
- 开跑前先 `file.access` 检查残留，有则先删（上次异常退出的脏数据）。

### 4.5 `runner.js` -- 测试调度（分两段，图形测试独立成页）

> **流程分两段**：run 页顺序跑完 CPU + 存储 -> `router.push` 到 gfx 页跑图形（轻载→重载）-> gfx 页跑完自动 `router.replace` 到 result 页。**所有项目严格串行，任何时刻只跑一项。**

```js
// 第一段（run 页）：CPU + 存储，顺序执行，每项通过 onProgress 回调驱动 UI
const PLAN = [
  { id: 'float',  name: '浮点运算',  run: () => cpu.benchFloat(2000) },
  { id: 'int',    name: '整数运算',  run: () => cpu.benchInt(2000) },
  { id: 'bigint', name: '大数运算',  run: () => cpu.benchBigint(2000) },
  { id: 'pi',     name: '圆周率',    run: () => cpu.benchPi() },
  { id: 'write',  name: '存储写入',  run: () => storage.benchSeqWrite() },
  { id: 'read',   name: '存储读取',  run: () => storage.benchSeqRead() },
  { id: 'smallio',name: '随机读写',  run: () => storage.benchSmallIO() },
  { id: 'kv',     name: 'KV读写',    run: () => storage.benchKV() }
]
async function runPart1(onProgress) {           // onProgress(stepIndex, stepName, liveText)
  const results = {}
  for (let i = 0; i < PLAN.length; i++) {
    onProgress(i, PLAN[i].name, '')
    results[PLAN[i].id] = await PLAN[i].run((live) => onProgress(i, PLAN[i].name, live))
  }
  return results                                // 存入 globalThis，跳转 gfx 页
}

// 第二段（gfx 页）：轻载 -> 停 1s -> 重载 -> 计算总分 -> router.replace 到 result
// 总进度 = (已完成子项数 + 当前子项进度×权重) / 总子项数 10 项
```

- 总子项 **10 项**：浮点 / 整数 / 大数 / 圆周率 / 存储写 / 存储读 / 随机 IO / KV / 图形轻载 / 图形重载。
- 跨页传数据：`globalThis.benchResults` 暂存第一段结果（课表项目验证过的模式），gfx 页跑完合并、计分、跳 result 页后清理。
- 总时长预估：CPU 6s + π 10~30s + 存储 10~30s + 图形 11s ≈ **40s~1.2 分钟**。

---

## 5. UI 设计（四页流程）

### 5.1 页面流与状态机

```
┌────────┐ 点击开始 ┌────────┐ 第一段完成 ┌────────┐ 两档跑完 ┌────────┐
│ index  │ ───────> │  run   │ ─────────> │  gfx   │ ───────> │ result │
│ (首页) │          │CPU+存储│ router.push│(图形专用)│router.replace│(结果)│
└────────┘          └────────┘            └────────┘           └────────┘
     │                     │ 取消->回首页
     │      [设备信息] ←────┴── result 页也可进入
     ↓
  device (设备信息页，随时可进)
```

- **严格串行**：任何时刻只跑一个测试项。run 页（CPU+存储）跑完才跳 gfx 页（图形），gfx 跑完才出分。
- **首页初始状态：所有分数为 0 / 显示「未测试」**。分数只在 result 页测试结束后出现。
- 历史成绩：跑完用 `storage.set` 存最近一次（JSON），首页显示「上次成绩」，无则显示 0。

### 5.2 首页（index，未测试状态全 0）

```
┌─────────────────────┐
│  honghong           │  ← 应用名（主题色）
│  Benchmark          │
│  Xiaomi Smart Band… │  ← 设备代号 product（灰小字）
│                     │
│  ┌───────────────┐  │
│  │      0        │  │  ← 上次综合分（无记录=0）
│  │   上次成绩     │  │
│  └───────────────┘  │
│   CPU 0  图形 0     │  ← 三子项占位（灰）
│   存储 0            │
│                     │
│  ┌───────────────┐  │
│  │   开始测试     │  │  ← 主按钮（#33B4FF 实底圆角）
│  └───────────────┘  │
│   设备信息          │  ← 副按钮（#2C2C2E）
└─────────────────────┘
```

### 5.3 测试中（run，极简无动画）

```
┌─────────────────────┐
│  整数运算            │  ← 当前测试项名（纯文字）
│  ████████░░░░ 56%   │  ← 总进度条（唯一的动态元素）
│                     │
│   23,417 次/秒      │  ← 实时指标（大字，白）
│                     │
│  ✓ 浮点运算         │  ← 已完成项列表（绿✓，灰字）
│  ✓ 大数运算         │
│  · 整数运算 (进行中) │
│    圆周率            │
│    ...               │
└─────────────────────┘
```

- **测试期间界面零动画**：不用 arc 环形动画、不用装饰动画，页面只有总进度条 + 文字。测试本身是重计算，UI 动画会抢渲染性能、拖慢测试甚至卡死，因此测试页保持静态。
- 总进度条计算：共 10 个子项（浮点/整数/大数/圆周率/存储写/存储读/随机IO/KV/图形轻载/图形重载），`总进度 = (已完成子项数 / 10) * 100`，每完成一项推进一档（整数跳变，不刷中间态）。
- 实时指标低频更新：测试回调每 500ms 上刷一次文字即可（比每帧刷更省）。
- 已完成项打 ✓，未开始的灰字排后面，给用户「进度感」。
- 振动反馈：每完成一个大项 `vibrator.vibrate({ mode: 'short' })`（try-catch 包裹，模拟器静默忽略 -- 课表项目同款处理）。
- 第一段（CPU+存储 8 项）跑完 -> `router.push` 到 gfx 页。

### 5.3b 图形测试页（gfx，独立专用页）

```
┌─────────────────────┐
│  图形测试 · 轻载      │  ← 当前档位（纯文字）
│                     │
│      ·   ·  ·       │
│    ·   ●    ·       │  ← 星环粒子动画（测试本体，
│      ·   ·          │    本页唯一动效，全屏居中）
│    ·       ·        │
│                     │
│   57 fps            │  ← 实时 FPS（500ms 刷一次）
└─────────────────────┘
```

- 本页**只有粒子动画 + 两行文字**（档位名 / FPS），没有进度条、没有其他装饰，把渲染开销全部留给测试本体。
- 流程：进入页面 -> 轻载 16 粒子 5s -> 停 1s -> 重载 32 粒子 5s -> 合并两段结果计分 -> `router.replace` 到 result 页。
- `onHide` / `onDestroy` 清全部定时器。


### 5.4 结果页（result，子项得分全列出）

```
┌─────────────────────┐
│    测试完成          │
│                     │
│     2,847           │  ← 综合分（28dp 大字，数字从 0 滚动递增动画）
│     综合跑分         │
│                     │
│ ── CPU 1,317 ──     │  ← 大项标题 + 大项得分（主题色）
│  浮点运算    412     │  ← 每个子项一行：名称 + 子项分
│  整数运算    358     │
│  大数运算    187     │
│  圆周率      360     │
│ ── 图形 940 ──      │
│  轻载FPS 57  → 342  │  ← 子项：原始指标 + 换算分
│  重载FPS 39  → 598  │
│ ── 存储 590 ──      │
│  顺序写 126KB/s→101 │
│  顺序读 271KB/s→136 │
│  随机IO 180op/s→180 │
│  KV 1.8ms/次  → 28  │
│                     │
│ [再测一次]  [设备信息]│
└─────────────────────┘
```

- **明细展开到全部 10 个子项**：每个大项（CPU/图形/存储）下面把所有子项的「原始指标 + 得分」逐行列出，详细、可查证。
- 页面用 `<scroll>`（若超屏）纵向滚动，或紧凑排版（名称 11dp + 分数右对齐 11dp）。
- 数字滚动动画：`setInterval(30ms)` 从 0 递增到总分（缓动减速），1.2s 完成，只在结果页有动画（测试已结束，不抢性能）。
- 「再测一次」-> router.replace 回 run 页重跑。

### 5.5 设备信息页（device，全量 API 信息）

> 把 API 里**所有能拿到的信息**全部列出，卡片分组展示（课表 about 页风格）：

| 分组 | 字段 | 来源 API |
|------|------|----------|
| **设备** | 品牌 brand / 生产商 manufacturer / 型号 model / 设备代号 product | `device.getInfo()` |
| | 设备唯一标识 deviceId / 序列号 serial | `device.getDeviceId()` / `getSerial()` |
| | 设备类型 deviceType（watch/band） | `device.getInfo()` |
| **系统** | 操作系统 osType / 系统版本名 osVersionName / 版本号 osVersionCode | `device.getInfo()` |
| | 平台版本 platformVersionName / platformVersionCode / 框架 APILevel | `device.getInfo()` |
| | 系统语言 language / 地区 region | `device.getInfo()` |
| **屏幕** | 分辨率 screenWidth × screenHeight（dp）/ 像素密度 screenDensity（DPR）/ 屏幕形状 screenShape | `device.getInfo()` |
| **存储** | 总容量 totalStorage / 可用容量 availableStorage（换算 MB）/ 系统预留（product 查预留表）/ 实际可用 | `device.getTotalStorage()` / `getAvailableStorage()` |
| **电池** | 当前电量 level（0~1，显示为 %）/ 是否充电 charging | `battery.getStatus()`（手环 10 支持，不支持则该组隐藏） |

实现要点：

- manifest 需追加 features：`{ "name": "system.battery" }`（3.2 节 manifest 已含）。
- 异步回调嵌套较深（getInfo -> getTotalStorage -> getAvailableStorage -> getStatus 四层），用 Promise 封装后 `Promise` 链或计数器方式合并，全部返回后再一次性刷新页面。
- 不支持的字段（如部分设备 battery 不支持、APILevel<3 无 screenDensity）：fail 回调里置「--」，页面照样显示字段名。
- 存储换算：Byte -> MB 保留 1 位小数；实际可用 = 总容量 − 预留（查 4.5 节预留表）− 已用。

### 5.6 视觉规范（沿用课表已验证风格）

| 项 | 值 |
|----|------|
| 背景 | 页面 `#000000`，卡片 `#1C1C1E`，次级按钮 `#2C2C2E` |
| 主题色 | `#33B4FF`（进度、按钮、强调数字），辅 `#5AC8FA` |
| 状态色 | 成功 `#30D158`（✓、完成），警示 `#FF9F0A`，次要文字 `#888888` |
| 字号（168dp 屏） | 综合分 28dp / 标题 16dp / 正文 12~13dp / 辅助 9~10dp |
| 圆角 | 卡片 13dp、按钮 17dp（课表同款） |
| 图标 | **纯 CSS 图形**（圆点、✓ 用 text 字符「✓」，播放三角用 border 原理绘制），不用 emoji、不用 SVG image |
| 单位 | 全部 dp，禁 px |

---

## 6. 评分公式（定死）

### 6.1 结构（不再有 0~100，全部原始指标直接换算）

```
总分 = CPU 分 + 图形分 + 存储分        （三部分相加，千分制量级）

CPU 分  = 浮点分 + 整数分 + 大数分 + 圆周率分
浮点分  = round(浮点速率 / 1000)        // 每 1000 次/秒 = 1 分
整数分  = round(整数速率 / 1000)
大数分  = round(BigInt速率 / 100)       // "一秒算多少次"，速率量化

// 圆周率：锁定固定计算量，按耗时换算 -- 算得越快分越高
// 计算量固定为 2500 位（跑量固定），耗时越短分越高：
圆周率分 = round(PI_K / piMs)           // PI_K = 300000（常量）
          // 例：2500 位耗时 800ms -> 375 分；1200ms -> 250 分
          // 直觉：每毫秒吞吐 0.4 分，快慢线性拉开差距
          // 若 2500 位档超时被跳过，降级用 1000 位档耗时 × 2.5 折算补算

图形分  = round(轻载FPS × 3 + 重载FPS × 8)
          // 假设 57/39 -> 171+312 = 483 分；重载权重高，拉开设备差距

存储分  = round(写KB/s × 0.8 + 读KB/s × 0.5 + 随机IO每秒次数 × 1 + KV分)
KV分    = round(50 / 平均单次ms)        // 1ms/次 = 50 分
          // 假设 126/271/180ops/1.8ms -> 101+136+180+28 = 445 分
```

> 圆周率公式设计说明：**分数 = 系数 ÷ 耗时**（等价于「计算量 × 系数 ÷ 时间」）。计算量锁定 2500 位不变，所以得分完全由耗时决定，耗时减半分数翻倍，跨设备可比性强；PI_K 常量只调一次（6.2 标定）。

### 6.2 标定流程（唯一的真机依赖，流程已定死）

1. 系数按上述结构内置进 `score.js`，所有除数/乘数抽成常量表（一处修改全局生效）。
2. 手环 10 Pro 首次真机跑分后，检查总分是否落在 **1000~5000** 区间；若偏离，等比调整常量表（如整体乘 2 或除 2），使基准设备总分 ≈ 2500~3000。
3. 定标后常量固化进代码，后续所有设备用同一套常量，保证跨设备可比。
4. 稳定性验收：同一设备连跑 3 次，总分波动 ≤ ±5%（波动主要来自 π 与存储，取多档平均已尽量平滑）。

### 6.3 结果持久化

```js
// 跑完存最近一次成绩（storage，单 key JSON）
storage.set({ key: 'lastScore', value: JSON.stringify({
  total, cpu, gfx, sto, ts: Date.now(),
  detail: { floatOps, intOps, bigOps, piMs, fps: [a,b,c], wKbps, rKbps, kvMs }
})})
```

---

## 7. 实施计划

| 步骤 | 内容 | 产出 |
|------|------|------|
| 1 | 建项目骨架：manifest（3.2 定案，含 gfx 页）+ 5 页面空壳（index/run/gfx/result/device）+ 课表同款暗色样式 | 可编译 RPK |
| 2 | `timer.js` + `cpu.js` 四项测试（浮点/整数/大数/圆周率）+ run 页极简进度 UI（无动画） | CPU 测试全通 |
| 3 | `storage.js` 四项测速 + 清理逻辑（接在 run 页 CPU 之后顺序跑） | 存储测试全通 |
| 4 | `gfx.js` 星环粒子（轻载/重载两档）+ FPS 统计 + **独立 gfx 页**（router.push 进入） | 图形测试全通 |
| 5 | `score.js` 评分（6.1 公式）+ result 页数字滚动 + 子项明细 + 首页上次成绩 | 完整闭环 |
| 6 | device 设备信息页（5.5 全量字段，含 battery） | 完整应用 |
| 7 | **可执行性自检**（见 7.1 清单）+ 模拟器全流程回归 | 代码无错 |
| 8 | **真机标定**（6.2 流程） | v1.0 发布 |

真机阶段只需做两件事（其余全部在代码里内置了兜底）：
- 打印 `device.getInfo()` / `getTotalStorage()` / `battery.getStatus()` 实际返回值（设备信息页本身就是探测工具）；
- 按 6.2 标定评分常量。

### 7.1 可执行性自检清单（开发完成时逐条核对）

> 每条都已对照 Vela 官方文档与课表项目验证，开发时按此核对即可保证代码可跑。

| # | 检查项 | 核对依据 |
|---|--------|----------|
| 1 | manifest `deviceTypeList` 用 `["watch"]`（非 band）、`designWidth: 168`、`simulationVersion: "default"` | 课表项目已验证 |
| 2 | manifest `features` 含 router/device/file/storage/prompt/vibrator/battery 七项；`permissions` 含 `hapjs.permission.DEVICE_INFO` | device getDeviceId/getSerial 需此权限 |
| 3 | 页面目录为 `pages/xxx/xxx.ux` 子目录结构（非直接放 pages/ 下） | 官方要求 |
| 4 | 全部样式用 `dp` 单位，禁用 `px` | 课表项目规范 |
| 5 | 数据声明用 `private:`（课表项目验证过的写法） | 课表 index.ux |
| 6 | 所有 `@system.xxx` 模块在用到的页面 `import` 声明 | 官方要求 |
| 7 | file API 全部异步回调，测速用 Promise 封装顺序执行（不依赖同步返回） | data_file.md |
| 8 | 测速文件用完在 `finally` 里 `file.delete` 清理，避免占满存储 | 官方提醒「IoT 内存小及时清理」 |
| 9 | 所有 `setInterval` 在 `onHide` / `onDestroy` 里 `clearInterval`（run 页、gfx 页） | 课表 index.ux 模式 |
| 10 | gfx 页帧循环里只做坐标计算 + 数据绑定，不 console.log / 不字符串拼接 / 不访问 DOM | 性能要求 |
| 11 | `timer.js` 运行时探测 `performance.now()`，无则回退 `Date.now()`（两条路都内置） | QuickJS 不保证有 performance |
| 12 | 圆周率 2500 位档内置 30s 超时保护，超时降级用 1000 位档折算 | 低性能设备防卡死 |
| 13 | 粒子定位优先 `transform` 绑定，真机若不渲染则回退 `left/top` 绑定 | 动画样式文档 + 课表验证 |
| 14 | vibrator 调用包 try-catch（模拟器不支持时静默忽略） | 课表 index.ux buzz() |
| 15 | 跨页传数据用 `globalThis.benchResults`，result 页读完即清理 | 课表 globalThis.cachedSchedule 模式 |
| 16 | 评分常量集中在 `score.js` 一处，便于 6.2 真机定标 | 可维护性 |
| 17 | battery 不支持的设备（fail 回调）该组字段显示「--」，不报错 | system_battery 支持明细表 |
| 18 | result 页数字滚动动画只在测试结束后跑，测试进行中页面零动画 | 避免抢性能 |

---

## 8. 参考资料

**Vela 官方文档（本方案全部 API 依据）**

- 设备信息 device：iot.mi.com/vela/quickapp/zh/features/basic/device.html
- 文件存储 file：iot.mi.com/vela/quickapp/zh/features/data/file.html
- 数据存储 storage：iot.mi.com/vela/quickapp/zh/features/data/storage.html
- 项目结构（分区/URI）：iot.mi.com/vela/quickapp/zh/guide/framework/project-structure.html
- 动画样式（transform/@keyframes/transition）：iot.mi.com/vela/quickapp/zh/components/general/animation-style.html
- progress 组件：iot.mi.com/vela/quickapp/zh/components/basic/progress.html
- chart 组件：iot.mi.com/vela/quickapp/zh/components/basic/chart.html
- 电量信息 battery（设备信息页用）：iot.mi.com/vela/quickapp/zh/features/system/battery.html
- openvela FAQ（QuickJS 确认）：doc.openvela.com/document?id=861

**社区实测数据（本地 Vela 技能库收录）**

- 各设备系统存储预留表 / 读写速度参考值（写 ~128 KB/s、读 ~263 KB/s）：来源为米坛社区第三方跑分 / 文件类快应用的真机实测数据
- 分块文件读写、Promise 封装模式

**本地参考项目**

- 课表项目（UI 风格 / manifest / 定时器管理 / storage 封装范本）：`F:\xiaomivelademo\new1\课表\`
- Vela 快应用开发技能：`C:\Users\Administrator\.workbuddy\skills\vela-quickapp-dev`
