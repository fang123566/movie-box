/*
 * 国家/地区的静态地理元数据：经纬度只用于把真实统计数据放到地球上的正确位置，
 * 影片数、评分、票数、共现关系全部来自 /insights/globe 现算结果，不在这里编造。
 * en 字段对应 world-atlas/countries-110m.json 的 properties.name（无对应者留空，
 * 例如中国香港在 Natural Earth 里并入 China，只用光点标出）。
 */
export const COUNTRY_GEO = {
  美国: { en: 'United States of America', lat: 39, lon: -98, flag: '🇺🇸' },
  英国: { en: 'United Kingdom', lat: 54, lon: -2, flag: '🇬🇧' },
  中国: { en: 'China', lat: 35, lon: 104, flag: '🇨🇳' },
  法国: { en: 'France', lat: 46, lon: 2, flag: '🇫🇷' },
  墨西哥: { en: 'Mexico', lat: 23, lon: -102, flag: '🇲🇽' },
  加拿大: { en: 'Canada', lat: 56, lon: -106, flag: '🇨🇦' },
  日本: { en: 'Japan', lat: 36, lon: 138, flag: '🇯🇵' },
  德国: { en: 'Germany', lat: 51, lon: 10, flag: '🇩🇪' },
  澳大利亚: { en: 'Australia', lat: -25, lon: 134, flag: '🇦🇺' },
  西班牙: { en: 'Spain', lat: 40, lon: -4, flag: '🇪🇸' },
  韩国: { en: 'South Korea', lat: 36, lon: 128, flag: '🇰🇷' },
  中国香港: { en: null, lat: 22.3, lon: 114.2, flag: '🇭🇰' },
  巴西: { en: 'Brazil', lat: -10, lon: -52, flag: '🇧🇷' },
  意大利: { en: 'Italy', lat: 42, lon: 12, flag: '🇮🇹' },
  比利时: { en: 'Belgium', lat: 51, lon: 4, flag: '🇧🇪' },
  爱尔兰: { en: 'Ireland', lat: 53, lon: -8, flag: '🇮🇪' },
  阿根廷: { en: 'Argentina', lat: -38, lon: -64, flag: '🇦🇷' },
  丹麦: { en: 'Denmark', lat: 56, lon: 10, flag: '🇩🇰' },
  新西兰: { en: 'New Zealand', lat: -41, lon: 174, flag: '🇳🇿' },
  匈牙利: { en: 'Hungary', lat: 47, lon: 19, flag: '🇭🇺' },
  瑞典: { en: 'Sweden', lat: 62, lon: 15, flag: '🇸🇪' },
  哥伦比亚: { en: 'Colombia', lat: 4, lon: -74, flag: '🇨🇴' },
  印度: { en: 'India', lat: 22, lon: 79, flag: '🇮🇳' },
  挪威: { en: 'Norway', lat: 62, lon: 9, flag: '🇳🇴' },
  智利: { en: 'Chile', lat: -35, lon: -71, flag: '🇨🇱' },
  波兰: { en: 'Poland', lat: 52, lon: 19, flag: '🇵🇱' },
  泰国: { en: 'Thailand', lat: 15, lon: 101, flag: '🇹🇭' },
  约旦: { en: 'Jordan', lat: 31, lon: 36, flag: '🇯🇴' },
  芬兰: { en: 'Finland', lat: 64, lon: 26, flag: '🇫🇮' },
  阿拉伯联合酋长国: { en: 'United Arab Emirates', lat: 24, lon: 54, flag: '🇦🇪' },
  Croatia: { en: 'Croatia', lat: 45, lon: 16, flag: '🇭🇷' },
  Lithuania: { en: 'Lithuania', lat: 55, lon: 24, flag: '🇱🇹' },
  以色列: { en: 'Israel', lat: 31, lon: 35, flag: '🇮🇱' },
  俄罗斯: { en: 'Russia', lat: 61, lon: 105, flag: '🇷🇺' },
  冈比亚: { en: 'Gambia', lat: 13, lon: -16, flag: '🇬🇲' },
  南非: { en: 'South Africa', lat: -29, lon: 24, flag: '🇿🇦' },
  土耳其: { en: 'Turkey', lat: 39, lon: 35, flag: '🇹🇷' },
  巴哈马: { en: 'Bahamas', lat: 25, lon: -77, flag: '🇧🇸' },
  希腊: { en: 'Greece', lat: 39, lon: 22, flag: '🇬🇷' },
  捷克: { en: 'Czechia', lat: 50, lon: 15, flag: '🇨🇿' },
  摩洛哥: { en: 'Morocco', lat: 32, lon: -6, flag: '🇲🇦' },
  瑞士: { en: 'Switzerland', lat: 47, lon: 8, flag: '🇨🇭' },
  罗马尼亚: { en: 'Romania', lat: 46, lon: 25, flag: '🇷🇴' },
  荷兰: { en: 'Netherlands', lat: 52, lon: 5, flag: '🇳🇱' },
  菲律宾: { en: 'Philippines', lat: 13, lon: 122, flag: '🇵🇭' },
}

const BY_EN = new Map(Object.entries(COUNTRY_GEO).filter(([, v]) => v.en).map(([k, v]) => [v.en, k]))

/** world-atlas 英文名 → 我们库里的中文国名（找不到返回空） */
export const countryByEn = (en) => BY_EN.get(en) || null

/** 中文国名 → 地理元数据 */
export const geoOf = (name) => COUNTRY_GEO[name] || null

/** 影片数分档配色：三档沿用展厅暖白纸上的金 / 青 / 蓝 */
export function tierColor(n) {
  if (n >= 50) return '#F9C97B'
  if (n >= 10) return '#94E2D5'
  return '#89DCEB'
}

export function fmtVotes(n) {
  const v = Number(n) || 0
  return v >= 10000 ? `${(v / 10000).toFixed(1)} 万` : v.toLocaleString('zh-CN')
}
