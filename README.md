# honghong-Benchmark-Vela

手环版「安兔兔」-- 面向小米手环 10 Pro 及所有运行 Xiaomi Vela / HyperOS 设备的跨平台跑分软件。

一键测试 CPU、图形、存储三大项，给出综合评分与子项明细，历史成绩保存在手环本地。

## 跑分项

- CPU：浮点 / 整数 / BigInt 大数 / 圆周率（Machin 公式 + BigInt 定点）
- 图形：星环粒子动画 FPS（轻载 16 粒子 / 重载 32 粒子，独立 gfx 页）
- 存储：顺序写 / 顺序读 / 随机小 IO / KV 读写（KB 级，Files 分区）

## 页面

| 页面 | 路径 | 说明 |
|------|------|------|
| 首页 | `pages/index` | 应用名 + 上次成绩 + 开始测试 / 设备信息 |
| 测试中 | `pages/run` | CPU + 存储顺序跑分（极简无动画） |
| 图形测试 | `pages/gfx` | 星环粒子 + FPS 统计（独立专用页） |
| 结果 | `pages/result` | 综合分 + 10 子项明细（数字滚动动画） |
| 设备信息 | `pages/device` | 全量设备/系统/屏幕/存储/电池信息 |
| 关于 | `pages/about` | 应用信息 |

## 开发

基于 Vela JS 快应用开发，使用 aiot-toolkit 构建：

```bash
# 安装依赖
npm install

# 运行（热更新）
npm run start

# 构建 RPK
npm run build
```

构建产物 `dist/*.rpk` 通过运动健康 App 的 Debug 菜单或 AIoT-IDE 安装到手环。

## 文档

详细方案见 [`honghongBenchmark-调研文档.md`](honghongBenchmark-调研文档.md)。

## 许可证

本项目采用 [GPL-3.0](LICENSE) 许可证开源。
