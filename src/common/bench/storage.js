// ---- 存储测速（storage.js）----
// 四项：顺序写 / 顺序读 / 随机小 IO / KV 读写（调研文档 4.4）
// 全部 KB 级数据量，Files 分区（永久、不被系统自动清理）
// file API 全异步回调，用 Promise 封装顺序执行

import file from '@system.file'
import storage from '@system.storage'
import { now } from './timer'

const DIR = 'internal://files/bench/'

// 统一 Promise 封装：把异步回调 API 包成 Promise
const wrap = (fn) => new Promise((resolve, reject) => fn({
  success: resolve,
  fail: (data, code) => reject(new Error('code ' + code + ' ' + (data || '')))
}))

// 删除文件（存在才删，忽略不存在错误）
async function removeIfExists(uri) {
  try {
    await wrap(o => file.access({ uri, ...o }))
    await wrap(o => file.delete({ uri, ...o }))
  } catch (e) {
    // 不存在或删除失败，忽略
  }
}

// 开跑前清理上次残留
export async function cleanup() {
  await removeIfExists(DIR + 'w.tmp')
  await removeIfExists(DIR + 'r.tmp')
  for (let i = 0; i < 32; i++) {
    await removeIfExists(DIR + 's' + i + '.tmp')
  }
}

// ① 顺序写：4KB × 32 次 append = 128KB，总耗时 -> KB/s
export async function benchSeqWrite() {
  await removeIfExists(DIR + 'w.tmp')
  const block = new Uint8Array(4096)
  for (let i = 0; i < 4096; i++) block[i] = (i * 7 + 13) & 0xff   // 伪随机固定 pattern
  const t0 = now()
  for (let i = 0; i < 32; i++) {
    await wrap(o => file.writeArrayBuffer({
      uri: DIR + 'w.tmp', buffer: block, append: i > 0, ...o }))
  }
  const ms = now() - t0
  return { kbps: Math.round(128 / (ms / 1000)), ms: Math.round(ms) }
}

// ② 顺序读：先把 w.tmp 复制为读源，再分 4KB×32 块读回 128KB -> KB/s
export async function benchSeqRead() {
  // 准备读源：重新写一份 128KB（w.tmp 在写测试后仍存在，直接读它）
  let total = 0
  const t0 = now()
  for (let i = 0; i < 32; i++) {
    const r = await wrap(o => file.readArrayBuffer({
      uri: DIR + 'w.tmp', position: i * 4096, length: 4096, ...o }))
    total += r.buffer.length
  }
  const ms = now() - t0
  return { kbps: Math.round((total / 1024) / (ms / 1000)), ms: Math.round(ms), bytes: total }
}

// ③ 随机小 IO：写 32 个 1KB 文件 -> 逐个读 -> 逐个删，全程计时 -> ops/s
export async function benchSmallIO() {
  const block = new Uint8Array(1024)
  for (let i = 0; i < 1024; i++) block[i] = (i * 13 + 7) & 0xff
  const t0 = now()
  // 写 32 个
  for (let i = 0; i < 32; i++) {
    await wrap(o => file.writeArrayBuffer({ uri: DIR + 's' + i + '.tmp', buffer: block, ...o }))
  }
  // 逐个读（乱序读，模拟随机）
  const order = [7, 3, 11, 0, 21, 5, 17, 9, 1, 25, 13, 4, 19, 8, 2, 27,
    6, 15, 10, 23, 12, 29, 14, 18, 16, 24, 20, 30, 22, 26, 28, 31]
  for (let i = 0; i < order.length; i++) {
    await wrap(o => file.readArrayBuffer({ uri: DIR + 's' + order[i] + '.tmp', ...o }))
  }
  // 逐个删
  for (let i = 0; i < 32; i++) {
    await wrap(o => file.delete({ uri: DIR + 's' + i + '.tmp', ...o }))
  }
  const ms = now() - t0
  const ops = 96                                                        // 32 写 + 32 读 + 32 删
  return { opsPerSec: Math.round(ops / (ms / 1000)), ms: Math.round(ms) }
}

// ④ KV 测速：storage.set/get 各 20 次键值（2KB 文本），平均单次耗时 -> ms/op
// 注意：计时点放在 try 内（set+get 结束处），delete 清理不计入测速（修复计时 bug）
export async function benchKV() {
  let text = ''
  for (let i = 0; i < 128; i++) text += '0123456789abcdef'              // 2048 字符
  const KEY = 'bench_kv_tmp'
  const t0 = now()
  let ms = 0
  try {
    for (let i = 0; i < 20; i++) {
      await wrap(o => storage.set({ key: KEY + i, value: text, ...o }))
    }
    for (let i = 0; i < 20; i++) {
      await wrap(o => storage.get({ key: KEY + i, default: '', ...o }))
    }
    ms = now() - t0                       // 计时点：只含 set+get
  } finally {
    // 清理 KV（finally 中执行，保证异常也清理；不计入测速）
    for (let i = 0; i < 20; i++) {
      try {
        await wrap(o => storage.delete({ key: KEY + i, ...o }))
      } catch (e) { /* 忽略 */ }
    }
  }
  if (ms <= 0) ms = now() - t0            // 异常路径兜底（正常路径不受影响）
  return { msPerOp: Math.round((ms / 40) * 10) / 10, ms: Math.round(ms) }
}

// 最终清理（结果页可调用，清掉 w.tmp 残留）
export async function finalCleanup() {
  await removeIfExists(DIR + 'w.tmp')
}
