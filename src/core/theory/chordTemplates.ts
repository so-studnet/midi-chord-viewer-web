/** 表示する記法 */
export type NotationStyle = 'standard' | 'japanese' | 'jazz'

export const NOTATION_STYLES: readonly { id: NotationStyle; label: string; example: string }[] = [
  { id: 'standard', label: '標準', example: 'Cmaj7 / Cm7-5' },
  { id: 'japanese', label: '日本式', example: 'CM7 / Cm7(♭5)' },
  { id: 'jazz', label: 'ジャズ記号', example: 'C△7 / Cø7' },
]

export interface ChordTemplate {
  /** 種類の ID（標準記法の表記と同じ） */
  readonly id: string
  /** ルート音名のあとに付ける表記。臨時記号は ASCII（# b）で持ち、表示のときに ♯♭ に変える */
  readonly names: Readonly<Record<NotationStyle, string>>
  /** ルートからの音程を 12bit のビット集合で表したもの */
  readonly mask: number
  readonly noteCount: number
  /** Web 版で追加した種類（Java 版にはない） */
  readonly addedInWeb: boolean
  /** 近似候補の探索に使うか（2 音だけの種類・7alt は使わない） */
  readonly approximate: boolean
  /** テンションの組み合わせから自動で作った種類（検索画面の一覧には出さない） */
  readonly generated: boolean
  /** 5 度を省いた形（判定専用。コード名の入力からは選ばない） */
  readonly omitsFifth: boolean
}

export function bitCount(n: number): number {
  let c = 0
  for (let v = n; v !== 0; v &= v - 1) c++
  return c
}

type Row = [standard: string, japanese: string, jazz: string, intervals: number[]]

function build(rows: Row[], addedInWeb: boolean): ChordTemplate[] {
  return rows.map(([standard, japanese, jazz, intervals]) => {
    let mask = 0
    for (const i of intervals) mask |= 1 << (i % 12)
    const noteCount = bitCount(mask)
    return {
      id: standard,
      names: { standard, japanese, jazz },
      mask,
      noteCount,
      addedInWeb,
      approximate: noteCount >= 3 && standard !== '7alt',
      generated: false,
      omitsFifth: false,
    }
  })
}

/** Java 版と同じ 30 種類。並び順は判定の優先順位に影響する（同点なら先にあるものが勝つ） */
const JAVA_TEMPLATES = build(
  [
    ['', '', '', [0, 4, 7]],
    ['m', 'm', '-', [0, 3, 7]],
    ['dim', 'dim', '°', [0, 3, 6]],
    ['aug', 'aug', '+', [0, 4, 8]],
    ['sus2', 'sus2', 'sus2', [0, 2, 7]],
    ['sus4', 'sus4', 'sus4', [0, 5, 7]],
    ['6', '6', '6', [0, 4, 7, 9]],
    ['m6', 'm6', '-6', [0, 3, 7, 9]],
    ['7', '7', '7', [0, 4, 7, 10]],
    ['7sus4', '7sus4', '7sus4', [0, 5, 7, 10]],
    ['maj7', 'M7', '△7', [0, 4, 7, 11]],
    ['m7', 'm7', '-7', [0, 3, 7, 10]],
    ['m7-5', 'm7(b5)', 'ø7', [0, 3, 6, 10]],
    ['dim7', 'dim7', '°7', [0, 3, 6, 9]],
    ['m(maj7)', 'mM7', '-△7', [0, 3, 7, 11]],
    ['aug7', 'aug7', '+7', [0, 4, 8, 10]],
    ['add9', 'add9', 'add9', [0, 2, 4, 7]],
    ['madd9', 'm(add9)', '-(add9)', [0, 2, 3, 7]],
    ['9', '9', '9', [0, 2, 4, 7, 10]],
    ['maj9', 'M9', '△9', [0, 2, 4, 7, 11]],
    ['m9', 'm9', '-9', [0, 2, 3, 7, 10]],
    ['7(b9)', '7(b9)', '7(b9)', [0, 1, 4, 7, 10]],
    ['7(#9)', '7(#9)', '7(#9)', [0, 3, 4, 7, 10]],
    ['7(b5)', '7(b5)', '7(b5)', [0, 4, 6, 10]],
    ['7(#11)', '7(#11)', '7(#11)', [0, 4, 6, 7, 10]],
    ['11', '11', '11', [0, 2, 5, 7, 10]],
    ['m11', 'm11', '-11', [0, 2, 3, 5, 7, 10]],
    ['13', '13', '13', [0, 2, 4, 7, 9, 10]],
    ['m13', 'm13', '-13', [0, 2, 3, 7, 9, 10]],
    ['maj13', 'M13', '△13', [0, 2, 4, 7, 9, 11]],
  ],
  false,
)

/** Web 版で追加した種類。後ろに置くので、同点のときは Java 版の種類が優先される */
const WEB_TEMPLATES = build(
  [
    ['5', '5', '5', [0, 7]],
    ['6/9', '69', '6/9', [0, 2, 4, 7, 9]],
    ['m6/9', 'm69', '-6/9', [0, 2, 3, 7, 9]],
    ['7sus2', '7sus2', '7sus2', [0, 2, 7, 10]],
    ['7(b13)', '7(b13)', '7(b13)', [0, 4, 7, 8, 10]],
    ['9(#11)', '9(#11)', '9(#11)', [0, 2, 4, 6, 7, 10]],
    ['7(b9,13)', '7(b9,13)', '7(b9,13)', [0, 1, 4, 7, 9, 10]],
    ['7(#9,b13)', '7(#9,b13)', '7(#9,b13)', [0, 3, 4, 7, 8, 10]],
    ['maj7(#5)', 'M7(#5)', '△7(#5)', [0, 4, 8, 11]],
    ['maj7(#11)', 'M7(#11)', '△7(#11)', [0, 4, 6, 7, 11]],
    ['m7(11)', 'm7(11)', '-7(11)', [0, 3, 5, 7, 10]],
    ['m7-5(9)', 'm7(b5,9)', 'ø9', [0, 2, 3, 6, 10]],
    // オルタード・ドミナント：1, 3, ♭7 + ♭9, ♯9, ♭5(♯11), ♯5(♭13)
    ['7alt', '7alt', '7alt', [0, 1, 3, 4, 6, 8, 10]],
  ],
  true,
)

/** テンション（♭9、♯11、♭13、♭5 など） */
export interface Tension {
  readonly degree: 5 | 9 | 11 | 13
  readonly acc: -1 | 0 | 1
}

const TENSION_BASE: Record<Tension['degree'], number> = { 5: 7, 9: 2, 11: 5, 13: 9 }
/** ありえるテンション（♭11 と ♯13 は使わない） */
const VALID_TENSIONS = new Set(['b5', '#5', 'b9', '9', '#9', '11', '#11', 'b13', '13'])

export function tensionName(t: Tension): string {
  return (t.acc === -1 ? 'b' : t.acc === 1 ? '#' : '') + t.degree
}

export function isValidTension(t: Tension): boolean {
  return VALID_TENSIONS.has(tensionName(t))
}

/** 基本のコードにテンションを足した音の集まり。♭5/♯5 は完全 5 度を置き換える */
export function applyTensions(baseMask: number, tensions: readonly Tension[]): number {
  let mask = baseMask
  for (const t of tensions) {
    const interval = (TENSION_BASE[t.degree] + t.acc + 12) % 12
    if (t.degree === 5) mask &= ~(1 << 7)
    mask |= 1 << interval
  }
  return mask
}

/** 基本のコードの記法 + "(テンション,…)"。テンションは 5 → 9 → 11 → 13、同じ度数なら ♭ → ♮ → ♯ の順 */
export function tensionTemplate(base: ChordTemplate, tensions: readonly Tension[], addedInWeb = true): ChordTemplate {
  const sorted = [...tensions].sort((a, b) => a.degree - b.degree || a.acc - b.acc)
  const list = '(' + sorted.map(tensionName).join(',') + ')'
  const names = {
    standard: base.names.standard + list,
    japanese: base.names.japanese + list,
    jazz: base.names.jazz + list,
  }
  const mask = applyTensions(base.mask, sorted)
  return { id: names.standard, names, mask, noteCount: bitCount(mask), addedInWeb, approximate: true, generated: true, omitsFifth: false }
}

/**
 * ドミナント 7th のテンションの組み合わせ（2 つ以上）を自動で作る。例: 7(9,b13)、7(b9,#11)、7(#9,#11,13)。
 * すでにある種類と同じ音の集まり（13 = 7(9,13) など）は作らない。
 */
function dominantTensionTemplates(existing: readonly ChordTemplate[]): ChordTemplate[] {
  const seventh = existing.find((t) => t.id === '7')!
  const t = (degree: Tension['degree'], acc: Tension['acc'] = 0): Tension => ({ degree, acc })
  const ninths: Tension[][] = [[], [t(9, -1)], [t(9)], [t(9, 1)], [t(9, -1), t(9, 1)]]
  const elevenths: Tension[][] = [[], [t(11, 1)]]
  const thirteenths: Tension[][] = [[], [t(13, -1)], [t(13)]]
  const masks = new Set(existing.map((x) => x.mask))
  const result: ChordTemplate[] = []
  for (const n of ninths)
    for (const e of elevenths)
      for (const h of thirteenths) {
        const tensions = [...n, ...e, ...h]
        if (tensions.length < 2) continue
        const tpl = tensionTemplate(seventh, tensions)
        if (masks.has(tpl.mask)) continue
        masks.add(tpl.mask)
        result.push(tpl)
      }
  return result
}

/**
 * ドミナント系（長 3 度・完全 5 度・短 7 度を含む）の「5 度を省いた形」。ジャズのボイシングでは 5 度をよく省くため。
 * 名前は 5 度ありと同じ（B7(9,♭13) は 5 度がなくても B7(9,♭13)）。すでにある種類と同じ音の集まりは作らない。
 */
function omittedFifthTemplates(existing: readonly ChordTemplate[]): ChordTemplate[] {
  const has = (mask: number, i: number) => (mask & (1 << i)) !== 0
  const masks = new Set(existing.map((x) => x.mask))
  const result: ChordTemplate[] = []
  for (const t of existing) {
    if (!(has(t.mask, 4) && has(t.mask, 7) && has(t.mask, 10))) continue
    const mask = t.mask & ~(1 << 7)
    if (masks.has(mask)) continue
    masks.add(mask)
    result.push({ ...t, id: `${t.id}:no5`, mask, noteCount: bitCount(mask), addedInWeb: true, approximate: false, generated: true, omitsFifth: true })
  }
  return result
}

const FIXED_TEMPLATES = [...JAVA_TEMPLATES, ...WEB_TEMPLATES]
const WITH_TENSIONS = [...FIXED_TEMPLATES, ...dominantTensionTemplates(FIXED_TEMPLATES)]

export const CHORD_TEMPLATES: readonly ChordTemplate[] = [...WITH_TENSIONS, ...omittedFifthTemplates(WITH_TENSIONS)]

/** 音の集まりが同じ種類（5 度を省いた形は除く） */
export function templateByMask(mask: number): ChordTemplate | undefined {
  return CHORD_TEMPLATES.find((t) => t.mask === mask && !t.omitsFifth)
}

export function templateById(id: string): ChordTemplate | undefined {
  return CHORD_TEMPLATES.find((t) => t.id === id)
}
