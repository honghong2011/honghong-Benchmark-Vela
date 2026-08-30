// ---- 评分公式（score.js）----
// 调研文档 6.1 定死公式；所有除数/乘数抽成常量表（一处修改全局生效，便于 6.2 真机定标）

export const K = {
  // CPU（目标占比 ~40%）
  FLOAT_PER_1000: 60,        // 浮点：opsPerSec ÷ 60（真机 ~18000/s → 300 分）
  INT_PER_1000: 300,         // 整数：opsPerSec ÷ 300（真机 ~120000/s → 400 分）
  BIGINT_PER_1: 2,           // 大数：opsPerSec ÷ 2（真机 ~400/s → 200 分）
  PI_K: 200000,              // 圆周率：PI_K ÷ 500位档耗时ms（2000ms → 100 分）
  // 图形（目标占比 ~30%）
  GFX_LIGHT_W: 16,           // 轻载 FPS × 16（18fps → 288 分）
  GFX_HEAVY_W: 90,           // 重载 FPS × 90（5fps → 450 分）
  // 存储（目标占比 ~30%）
  WRITE_W: 0.5,              // 写 KB/s × 0.5（504 → 252 分）
  READ_W: 0.4,               // 读 KB/s × 0.4（571 → 228 分）
  OPS_W: 1.2,                // 随机 IO ops/s × 1.2（125 → 150 分）
  KV_K: 4200                 // KV：KV_K ÷ ms/次（28ms → 150 分）
}

// 圆周率分：单档（500 位）耗时，PI_K / ms；超时被跳过则 0 分
function piScore(piResult) {
  const t = piResult && piResult.tiers && piResult.tiers[0]
  if (t && !t.skipped && t.ms > 0) {
    return Math.round(K.PI_K / t.ms)
  }
  return 0
}

// 取 500 位档展示信息（head / digits / ms）
export function piDisplay(piResult) {
  const t = piResult && piResult.tiers && piResult.tiers[0]
  if (t && !t.skipped && t.ms > 0) {
    return { head: t.head, digits: t.digits, ms: Math.round(t.ms), degraded: false }
  }
  return { head: '--', digits: 0, ms: 0, degraded: true }
}

// 计算全部分数。入参 results = { float, int, bigint, pi, write, read, smallio, kv, gfxLight, gfxHeavy }
// 单项失败（failed: true 或字段缺失）按 0 处理，保证总分不被 NaN 污染
// 返回 { total, cpu, gfx, sto, items: { float, int, bigint, pi, gfxLight, gfxHeavy, write, read, smallio, kv } }
export function computeScores(r) {
  const items = {}

  // 安全取值：失败项或无数据 -> 0
  const val = (o, key) => (o && !o.failed && typeof o[key] === 'number' && isFinite(o[key])) ? o[key] : 0

  // CPU 四项
  items.float = Math.round(val(r.float, 'opsPerSec') / K.FLOAT_PER_1000)
  items.int = Math.round(val(r.int, 'opsPerSec') / K.INT_PER_1000)
  items.bigint = Math.round(val(r.bigint, 'opsPerSec') / K.BIGINT_PER_1)
  items.pi = r.pi && !r.pi.failed ? piScore(r.pi) : 0

  // 图形两项
  items.gfxLight = Math.round(val(r.gfxLight, 'fps') * K.GFX_LIGHT_W)
  items.gfxHeavy = Math.round(val(r.gfxHeavy, 'fps') * K.GFX_HEAVY_W)

  // 存储四项
  items.write = Math.round(val(r.write, 'kbps') * K.WRITE_W)
  items.read = Math.round(val(r.read, 'kbps') * K.READ_W)
  items.smallio = Math.round(val(r.smallio, 'opsPerSec') * K.OPS_W)
  const kvMs = val(r.kv, 'msPerOp')
  items.kv = kvMs > 0 ? Math.round(K.KV_K / kvMs) : 0

  const cpu = items.float + items.int + items.bigint + items.pi
  const gfx = items.gfxLight + items.gfxHeavy
  const sto = items.write + items.read + items.smallio + items.kv

  return { total: cpu + gfx + sto, cpu, gfx, sto, items }
}
