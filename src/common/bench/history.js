// ---- 历史成绩持久化（history.js）----
// 跑完用 storage.set 存最近一次成绩（单 key JSON），首页显示「上次成绩」，无则 0（调研文档 6.3）

import storage from '@system.storage'

const KEY = 'lastScore'

export function loadLastScore() {
  return new Promise((resolve) => {
    storage.get({
      key: KEY,
      default: '',
      success: (data) => {
        if (!data) { resolve(null); return }
        try {
          resolve(JSON.parse(data))
        } catch (e) {
          resolve(null)
        }
      },
      fail: () => resolve(null)
    })
  })
}

export function saveLastScore(score) {
  return new Promise((resolve) => {
    storage.set({
      key: KEY,
      value: JSON.stringify(score),
      success: () => resolve(true),
      fail: () => resolve(false)
    })
  })
}
