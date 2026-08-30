// ---- CPU 算力测试（cpu.js）----
// 四项：浮点 / 整数 / BigInt 大数 / 圆周率（调研文档 4.2）
// 设计原则：固定时长而非固定迭代数 -- 慢设备自动少跑、快设备自动多跑，跑满即停

import { now } from './timer'

// 内层每批 1000 次，减少 now() 调用开销
const BATCH = 1000

// ① 浮点运算：三角函数 + 开方混合，跑满 durationMs，记录总迭代数
export async function benchFloat(durationMs) {
  const t0 = now()
  let x = 0.123456789
  let n = 0
  while (now() - t0 < durationMs) {
    for (let i = 0; i < BATCH; i++) {
      x = Math.sin(x) + Math.cos(x) * Math.sqrt((i % 997) + 1)
    }
    n += BATCH
  }
  const ms = now() - t0
  return {
    iterations: n,
    opsPerSec: Math.round(n / (ms / 1000)),
    checksum: x,
    ms: Math.round(ms)
  }
}

// ② 整数运算：LCG 乘加 + 位运算，跑满 durationMs
export async function benchInt(durationMs) {
  const t0 = now()
  let s = 123456789
  let n = 0
  while (now() - t0 < durationMs) {
    for (let i = 0; i < BATCH; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff
      s ^= s >>> 13
    }
    n += BATCH
  }
  const ms = now() - t0
  return {
    iterations: n,
    opsPerSec: Math.round(n / (ms / 1000)),
    checksum: s,
    ms: Math.round(ms)
  }
}

// ③ 大数运算：纯 Number 十进制大数乘法/加法（不依赖 BigInt，手环 QuickJS 兼容）
// 用 1 万进制大数（每元素存 0~9999），做乘/加/取模混合运算，跑满 durationMs
// 实测依据：手环 QuickJS 对 BigInt 支持不全，改用 Number 数组实现十进制大数

// 1 万进制大数乘法：result = a * k（a 为低位在前的大数数组，k 为 0~10000 的小整数）
function bigMulSmallB(a, k) {
  const res = new Array(a.length + 2).fill(0)
  let carry = 0
  for (let i = 0; i < a.length; i++) {
    const t = a[i] * k + carry
    res[i] = t % 10000
    carry = Math.floor(t / 10000)
  }
  let i = a.length
  while (carry > 0) {
    res[i] = carry % 10000
    carry = Math.floor(carry / 10000)
    i++
  }
  // 去掉前导 0
  let len = res.length
  while (len > 1 && res[len - 1] === 0) len--
  return res.slice(0, len)
}

// 1 万进制大数加法：result = a + k（k 为小整数）
function bigAddSmall(a, k) {
  const res = a.slice()
  let carry = k
  let i = 0
  while (carry > 0) {
    if (i >= res.length) res.push(0)
    const t = res[i] + carry
    res[i] = t % 10000
    carry = Math.floor(t / 10000)
    i++
  }
  return res
}

// 大数对 k 取模（返回小整数余数）
function bigModSmall(a, k) {
  let rem = 0
  for (let i = a.length - 1; i >= 0; i--) {
    rem = (rem * 10000 + a[i]) % k
  }
  return rem
}

// 大数 × 大数：低位在前数组相乘（O(n²) 学校算法）
// 每元素 ≤9999，乘积项 a[i]*b[j] ≤ ~1e8，累加 carry 后仍在 Number 安全范围
function bigMulBig(a, b) {
  const res = new Array(a.length + b.length).fill(0)
  for (let i = 0; i < a.length; i++) {
    let carry = 0
    for (let j = 0; j < b.length; j++) {
      const t = res[i + j] + a[i] * b[j] + carry
      res[i + j] = t % 10000
      carry = Math.floor(t / 10000)
    }
    let k = i + b.length
    while (carry > 0) {
      res[k] = (res[k] || 0) + carry % 10000
      carry = Math.floor(carry / 10000)
      k++
    }
  }
  let len = res.length
  while (len > 1 && res[len - 1] === 0) len--
  return res.slice(0, len)
}

export async function benchBigint(durationMs) {
  const t0 = now()
  // 初始大数：1 万进制数组低位在前，实际值 = 561234789034560678
  // （原注释 123456789012345678 与数组不符，已修正）
  let a = [678, 3456, 7890, 1234, 56]
  let b = [1, 2345, 6789, 1234, 56]     // 第二个大数（~56 兆），用于大数×大数
  let n = 0
  const M = 1000003   // 乘数
  const K = 1000007   // 模数
  while (now() - t0 < durationMs) {
    for (let i = 0; i < 50; i++) {
      a = bigMulSmallB(a, M)          // a = a * 1000003（O(n) 小乘）
      const rem = bigModSmall(a, K)
      a = bigAddSmall(a, rem)        // a = a + (a % 1000007)
      // 每 10 次做一次大数×大数（O(n²)），加大数运算的真正负载特征
      if (i % 10 === 0) {
        a = bigMulBig(a, b)
        if (a.length > 50) a = a.slice(0, 50)   // 防止无限膨胀
      }
      if (a.length > 50) a = a.slice(0, 50)   // 防止无限膨胀
    }
    n += 50
  }
  const ms = now() - t0
  return {
    iterations: n,
    opsPerSec: Math.round(n / (ms / 1000)),
    checksum: bigModSmall(a, 65536),
    ms: Math.round(ms)
  }
}

// ④ 圆周率：Machin 公式 + 十进制大数定点运算（纯 Number 实现，不依赖 BigInt）
// π = 4 * (4*arctan(1/5) - arctan(1/239))，arctan 泰勒展开用 1 万进制大数缩放 digits 位
// 1 万进制：每元素存 4 位十进制，scale = 10^digits
// 符号处理：用「符号位 + 绝对值数组」表示大数，加减法比较绝对值决定符号

// 大数绝对值比较：a > b 返回 1，a < b 返回 -1，相等 0
function bigAbsCmp(a, b) {
  if (a.length !== b.length) return a.length > b.length ? 1 : -1
  for (let i = a.length - 1; i >= 0; i--) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1
  }
  return 0
}

// 十进制大数加法（绝对值相加，a/b 均非负）
function bigAddAbs(a, b) {
  const len = Math.max(a.length, b.length)
  const res = new Array(len).fill(0)
  let carry = 0
  for (let i = 0; i < len; i++) {
    const av = i < a.length ? a[i] : 0
    const bv = i < b.length ? b[i] : 0
    const t = av + bv + carry
    res[i] = t % 10000
    carry = Math.floor(t / 10000)
  }
  while (carry > 0) {
    res.push(carry % 10000)
    carry = Math.floor(carry / 10000)
  }
  return res
}

// 十进制大数减法（绝对值相减，a >= b）
function bigSubAbs(a, b) {
  const res = new Array(a.length).fill(0)
  let borrow = 0
  for (let i = 0; i < a.length; i++) {
    const av = a[i]
    const bv = i < b.length ? b[i] : 0
    let t = av - bv - borrow
    if (t < 0) {
      t += 10000
      borrow = 1
    } else {
      borrow = 0
    }
    res[i] = t
  }
  let len = res.length
  while (len > 1 && res[len - 1] === 0) len--
  return res.slice(0, len)
}

// 十进制大数除小整数（返回商数组）
function bigDivSmall(a, k) {
  const res = new Array(a.length).fill(0)
  let rem = 0
  for (let i = a.length - 1; i >= 0; i--) {
    const cur = rem * 10000 + a[i]
    res[i] = Math.floor(cur / k)
    rem = cur % k
  }
  let len = res.length
  while (len > 1 && res[len - 1] === 0) len--
  return res.slice(0, len)
}

// 十进制大数乘小整数（返回新数组）
function bigMulSmall(a, k) {
  const res = new Array(a.length + 1).fill(0)
  let carry = 0
  for (let i = 0; i < a.length; i++) {
    const t = a[i] * k + carry
    res[i] = t % 10000
    carry = Math.floor(t / 10000)
  }
  let i = a.length
  while (carry > 0) {
    res[i] = carry % 10000
    carry = Math.floor(carry / 10000)
    i++
  }
  let len = res.length
  while (len > 1 && res[len - 1] === 0) len--
  return res.slice(0, len)
}

// 构造 10^digits 的 1 万进制数组
function makeScale(digits) {
  const totalCells = Math.ceil(digits / 4)
  const scale = new Array(totalCells).fill(0)
  const top = digits % 4 || 4
  scale[totalCells - 1] = Math.pow(10, top)
  return scale
}

// arctan(1/x) 定点展开（纯 Number 大数，符号分离），带超时保护
// 返回 { sign: 1|-1, val: 绝对值数组 } 表示带符号大数
function arctanInv(x, digits, deadlineMs) {
  const scale = makeScale(digits)
  let term = bigDivSmall(scale, x)
  let sum = { sign: 1, val: term.slice() }
  const x2 = x * x
  const t0 = now()
  for (let i = 1; term.length > 1 || term[0] !== 0; i++) {
    term = bigDivSmall(term, x2)
    const divisor = 2 * i + 1
    const q = bigDivSmall(term, divisor)
    // 交替加减：第 i 项符号 = (-1)^i，1 为减，2 为加...
    const isSub = (i % 2 === 1)   // i=1 减，i=2 加，i=3 减...
    if (isSub) {
      sum = bigSubSigned(sum, { sign: 1, val: q })
    } else {
      sum = bigAddSigned(sum, { sign: 1, val: q })
    }
    // 超时保护：每 256 次迭代检查时间
    if ((i & 255) === 0 && now() - t0 > deadlineMs) {
      return null
    }
  }
  return sum
}

// 带符号大数加法：a + b（a/b 都是 {sign, val}）
function bigAddSigned(a, b) {
  if (a.sign === b.sign) {
    return { sign: a.sign, val: bigAddAbs(a.val, b.val) }
  }
  const cmp = bigAbsCmp(a.val, b.val)
  if (cmp === 0) return { sign: 1, val: [0] }
  if (cmp > 0) {
    return { sign: a.sign, val: bigSubAbs(a.val, b.val) }
  }
  return { sign: b.sign, val: bigSubAbs(b.val, a.val) }
}

// 带符号大数减法：a - b
function bigSubSigned(a, b) {
  return bigAddSigned(a, { sign: -b.sign, val: b.val })
}

// 大数转十进制字符串
function bigToStr(num) {
  let str = ''
  const v = num.val
  for (let i = v.length - 1; i >= 0; i--) {
    if (i === v.length - 1) {
      str += v[i]
    } else {
      str += ('000' + v[i]).slice(-4)
    }
  }
  return (num.sign < 0 ? '-' : '') + str
}

// 单次计算 π 前 digits 位，返回 { digits, ms, head, skipped }
// 单档超时 deadlineMs 毫秒则标记 skipped
export function computePi(digits, deadlineMs) {
  const t0 = now()
  const a1 = arctanInv(5, digits, deadlineMs)
  if (a1 === null) return { digits, ms: -1, head: '', skipped: true }
  const a2 = arctanInv(239, digits, deadlineMs)
  if (a2 === null) return { digits, ms: -1, head: '', skipped: true }
  // π = 4 * (4*a1 - a2)
  const a1x4 = bigMulSmall(a1.val, 4)
  const diff = bigSubSigned({ sign: a1.sign, val: a1x4 }, a2)
  const pi = bigMulSmall(diff.val, 4)
  const str = bigToStr({ sign: diff.sign, val: pi })
  return {
    digits,
    ms: now() - t0,
    head: str.slice(0, 15),
    skipped: false
  }
}

// 圆周率整项测试：单档 500 位，跑一次（用户要求，只取一次最快档）
// 超时保护：单档超 30s 则标记 skipped（低性能设备保护），计分为 0
const PI_TIMEOUT = 30000
const PI_DIGITS = 500

export async function benchPi() {
  const tiers = []
  const r = computePi(PI_DIGITS, PI_TIMEOUT)
  tiers.push(r)
  return { tiers }
}
