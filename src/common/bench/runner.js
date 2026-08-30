// ---- 测试调度（runner.js）----
// 第一段（run 页）：CPU + 存储共 8 项顺序执行（调研文档 4.5）
// 第二段（gfx 页）：图形轻载 -> 重载
// 所有项目严格串行，任何时刻只跑一项
// 跨页传数据：globalThis.benchResults 暂存第一段结果（课表项目验证过的模式）

import * as cpu from './cpu'
import * as storageBench from './storage'
import { sleep } from './timer'

// 第一段测试计划：run 页顺序执行
export const PLAN = [
  { id: 'float',   name: '浮点运算', run: () => cpu.benchFloat(2000) },
  { id: 'int',     name: '整数运算', run: () => cpu.benchInt(2000) },
  { id: 'bigint',  name: '大数运算', run: () => cpu.benchBigint(2000) },
  { id: 'pi',      name: '圆周率',   run: () => cpu.benchPi() },
  { id: 'write',   name: '存储写入', run: () => storageBench.benchSeqWrite() },
  { id: 'read',    name: '存储读取', run: () => storageBench.benchSeqRead() },
  { id: 'smallio', name: '随机读写', run: () => storageBench.benchSmallIO() },
  { id: 'kv',      name: 'KV读写',   run: () => storageBench.benchKV() }
]

// 子项总数（run 页 8 项 + gfx 页 2 项 = 10 项，进度条基数）
export const TOTAL_STEPS = 10

// 实时指标文案生成：把每个测试的中间/最终结果转成一行展示文字
export function liveText(id, result) {
  if (!result || result.failed) return '测试失败'
  switch (id) {
    case 'float':
    case 'int':
      return result.opsPerSec.toLocaleString() + ' 次/秒'
    case 'bigint':
      return result.opsPerSec.toLocaleString() + ' 次/秒'
    case 'pi': {
      // 展示：π 计算位数 + 耗时（清晰展示计算量与时耗）
      const t = result.tiers.filter(x => !x.skipped)
      const last = t[t.length - 1]
      return last ? last.digits + ' 位 / ' + Math.round(last.ms) + 'ms' : '计算失败'
    }
    case 'write':
      return result.kbps + ' KB/s'
    case 'read':
      return result.kbps + ' KB/s'
    case 'smallio':
      return result.opsPerSec + ' ops/s'
    case 'kv':
      return result.msPerOp + ' ms/次'
    default:
      return ''
  }
}

// 跑第一段（run 页）：CPU + 存储 8 项顺序执行
// onProgress(stepIndex, stepName, live) -- stepIndex 为 PLAN 下标（0~7）
// 每项之间间隔 2 秒（用户要求看清每项结果）
export async function runPart1(onProgress) {
  const results = {}
  // 开跑前先清残留（上次异常退出的脏数据），让用户知道在干嘛
  onProgress(0, '清理上次残留…', '')
  await storageBench.cleanup()
  for (let i = 0; i < PLAN.length; i++) {
    onProgress(i, PLAN[i].name, '')
    try {
      results[PLAN[i].id] = await PLAN[i].run()
    } catch (e) {
      // 单项失败不中断整链：记录失败标记，后续计分自动按 0 处理
      results[PLAN[i].id] = { failed: true, error: e.message }
    }
    onProgress(i, PLAN[i].name, liveText(PLAN[i].id, results[PLAN[i].id]))
    // 每项之间间隔 2 秒，让用户看清每项结果
    if (i < PLAN.length - 1) {
      await sleep(2000)
    }
  }
  return results
}

// 存入 globalThis 供 gfx 页合并（跳转前调用）
export function stashResults(results) {
  globalThis.benchResults = results
}

// gfx 页取出第一段结果（读完即清理由 result 页负责）
export function takeResults() {
  return globalThis.benchResults || null
}

export function clearResults() {
  delete globalThis.benchResults
}
