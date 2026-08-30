// ---- 计时器（timer.js）----
// 运行时自动探测高精度计时：优先 performance.now()，无则回退 Date.now()
// 两条路都内置，探测一次缓存结果（调研文档 4.1）

const hiRes = (typeof performance !== 'undefined' && typeof performance.now === 'function')

export const now = hiRes ? () => performance.now() : () => Date.now()

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
