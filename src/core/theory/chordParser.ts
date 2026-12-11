import {
  CHORD_TEMPLATES,
  isValidTension,
  templateByMask,
  tensionTemplate,
  type ChordTemplate,
  type Tension,
} from './chordTemplates'
import { pitchClassOf } from './noteNames'
import type { Key } from './spelling'

/** コード名を読み取った結果 */
export interface ParsedChord {
  readonly root: number
  readonly template: ChordTemplate
  readonly bass: number
  /** 度数（IIm7 など）で入力されたか */
  readonly fromDegree: boolean
}

export type ParseResult = { readonly ok: true; readonly chord: ParsedChord } | { readonly ok: false; readonly error: string }

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const ROMAN_PC: Record<string, number> = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 }

const NOTE_RE = /^([A-G])([#b]*)/
const ROMAN_RE = /^([#b]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(?![a-zIV])/
const ROMAN_RE_LOOSE = /^([#b]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)/

/**
 * コード名（いろいろな記法）を読み取る。
 * 例: "Bbm7" "B♭m7" "CM7" "C△7" "Cmaj7" "Cm7-5" "Cø" "C-7" "G7(b9)" "G7b9" "C/E" "C69"
 * 度数でも書ける: "IIm7" "♭VII" "V7/VII" "ii7"（小文字はマイナー）。度数は key を主音にする。
 */
export function parseChordSymbol(input: string, key: Key): ParseResult {
  // 小文字の音名（bbm7 など）は大文字にする。ただし ♭VII の「b」（bVII / bvii）はそのまま
  const text = normalize(input).replace(/^[a-g](?![ivIV])/, (c) => c.toUpperCase())
  if (text === '') return { ok: false, error: 'コード名を入力してください' }

  const head = readRoot(text)
  if (!head) return { ok: false, error: 'ルート音（C〜B または I〜VII）が読み取れません' }

  let rest = text.slice(head.length)
  let bass: number | null = null
  const slash = rest.match(/\/([A-G][#b]*|[#b]?(?:VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i))$/)
  if (slash) {
    const b = readRoot(slash[1])
    if (b && b.length === slash[1].length) {
      bass = b.degree ? pitchClassOf(key.tonic + b.pc) : b.pc
      rest = rest.slice(0, slash.index)
    }
  }

  let suffix = canonicalSuffix(rest)
  // 小文字の度数（ii7 など）はマイナー
  const lowerMinor = head.degree && head.lowercase && !/^(m|dim|aug)/.test(suffix)
  if (lowerMinor) suffix = 'm' + suffix
  const template = TEMPLATE_BY_CANON.get(suffix) ?? parseWithTensions(lowerMinor ? 'm' + rest : rest)
  if (!template) return { ok: false, error: `「${rest}」というコードの種類が分かりません` }

  const root = head.degree ? pitchClassOf(key.tonic + head.pc) : head.pc
  return { ok: true, chord: { root, template, bass: bass ?? root, fromDegree: head.degree } }
}

interface Root {
  pc: number
  length: number
  degree: boolean
  lowercase: boolean
}

function readRoot(text: string): Root | null {
  const n = text.match(NOTE_RE)
  if (n) {
    let pc = LETTER_PC[n[1]]
    for (const a of n[2]) pc += a === '#' ? 1 : -1
    return { pc: pitchClassOf(pc), length: n[0].length, degree: false, lowercase: false }
  }
  // 度数の直後に英小文字が続くと「dim」「add」と区別しにくいので、まず厳しく、だめなら緩く読む
  const r = text.match(ROMAN_RE) ?? text.match(ROMAN_RE_LOOSE)
  if (r) {
    const acc = r[1] === '#' ? 1 : r[1] === 'b' ? -1 : 0
    return {
      pc: pitchClassOf(ROMAN_PC[r[2].toUpperCase()] + acc),
      length: r[0].length,
      degree: true,
      lowercase: r[2] === r[2].toLowerCase(),
    }
  }
  return null
}

function normalize(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/[Δ∆]/g, '△')
    .replace(/[−–—ー]/g, '-')
    .replace(/[º˚]/g, '°')
    .replace(/Ø/g, 'ø')
}

/**
 * コードの種類の書き方をそろえる。記法の違い（M7 / maj7 / △7、m7-5 / m7(b5) / ø 、7b9 / 7(b9) / 7-9 など）
 * を同じ文字列にする。CHORD_TEMPLATES の各記法の名前にも同じ変換をかけて突き合わせる。
 */
export function canonicalSuffix(raw: string): string {
  let s = normalize(raw)
  // 日本式の「C(9)」「Cm(9)」は add9
  s = s.replace(/^(m?)\((9|11)\)$/, '$1add$2')
  s = s.replace(/[(),/]/g, '')
  // 先頭の記号
  s = s.replace(/^ø7?/, 'm7b5')
  s = s.replace(/^(min|mi|-)/, 'm')
  s = s.replace(/^m(°|o)/, 'dim')
  s = s.replace(/^(\+|aug)/, 'aug')
  s = s.replace(/^(°|o|dim)/, 'dim')
  // メジャーセブンス系
  s = s.replace(/△(?!\d)/g, 'maj7')
  s = s.replace(/(maj|Maj|MAJ|ma|M|△|j)(?=\d)/g, 'maj')
  s = s.replace(/(maj|Maj|MAJ|M)$/, '')
  // 7-9 → 7b9、7+5 → 7#5
  s = s.replace(/(\d)-(\d)/g, '$1b$2').replace(/(\d)\+(\d)/g, '$1#$2')
  s = s.replace(/sus$/, 'sus4')
  return ALIASES[s] ?? s
}

const TENSION_RE = /^([#b+-]?)(5|9|11|13)$/
const TENSION_TAIL_RE = /^(?:[#b+-]?(?:5|9|11|13))+$/

/**
 * 「基本のコード + テンション」の書き方を読み取る。例: "7(9,b13)" "7(b9)(13)" "7b9#11" "maj7(9,#11)" "m7(9,11)"。
 * 表にある種類と同じ音の集まりならその種類を、なければその場で種類を作って返す。
 */
function parseWithTensions(raw: string): ChordTemplate | null {
  const s = normalize(raw)
  for (const { base, tokens } of splitCandidates(s)) {
    const baseTpl = baseTemplate(base)
    if (!baseTpl || tokens.length === 0) continue
    const tensions = readTensions(tokens)
    if (!tensions) continue
    const built = tensionTemplate(baseTpl, tensions)
    return templateByMask(built.mask) ?? built
  }
  return null
}

/**
 * 「基本のコード」と「テンションの並び」の分け方の候補を、基本のコードが短い順に返す。
 * 括弧あり: 7(b9)(13) → 7 + [b9, 13]、m(maj7)(9) → m(maj7) + [9]（m + [maj7, 9] はテンションとして読めないので次の候補）
 * 括弧なし: 7b9#11 → 7 + [b9, #11]
 */
function* splitCandidates(s: string): Generator<{ base: string; tokens: string[] }> {
  const groups = [...s.matchAll(/\(([^()]*)\)/g)]
  if (groups.length > 0) {
    for (let k = 0; k < groups.length; k++) {
      const start = groups[k].index
      // 括弧は最後にまとめて書かれているものだけを認める
      if (s.slice(start).replace(/\([^()]*\)/g, '') !== '') continue
      yield { base: s.slice(0, start), tokens: groups.slice(k).flatMap((g) => g[1].split(',')) }
    }
    return
  }
  for (let i = 1; i < s.length; i++) {
    if (TENSION_TAIL_RE.test(s.slice(i))) {
      yield { base: s.slice(0, i), tokens: s.slice(i).match(/[#b+-]?(?:13|11|9|5)/g) ?? [] }
    }
  }
}

function readTensions(tokens: readonly string[]): Tension[] | null {
  const tensions: Tension[] = []
  for (const token of tokens) {
    const m = token.match(TENSION_RE)
    if (!m) return null
    const acc = m[1] === '#' || m[1] === '+' ? 1 : m[1] === 'b' || m[1] === '-' ? -1 : 0
    const t: Tension = { degree: Number(m[2]) as Tension['degree'], acc }
    if (!isValidTension(t)) return null
    tensions.push(t)
  }
  return tensions
}

/** 基本のコード（テンションを足す前）。自動で作った種類と 7alt は基本にしない */
function baseTemplate(text: string): ChordTemplate | null {
  const t = TEMPLATE_BY_CANON.get(canonicalSuffix(text))
  return t && !t.generated && t.id !== '7alt' ? t : null
}

/** 記法の名前からは作れない別名（canonicalSuffix の結果 → 種類の ID の正規形） */
const ALIASES: Record<string, string> = {
  '79': '9',
  '7913': '13',
  maj79: 'maj9',
  m79: 'm9',
  m7911: 'm11',
  '7#5': 'aug7',
  aug7: 'aug7',
  '#5': 'aug',
  '79#11': '9#11',
  '7b5': '7b5',
  m7b5: 'm7b5',
  mmaj: 'mmaj7',
  dim7b5: 'dim7',
  m7b59: 'm7b59',
  add2: 'add9',
  '2': 'sus2',
  '4': 'sus4',
  alt: '7alt',
}

const TEMPLATE_BY_CANON: ReadonlyMap<string, ChordTemplate> = (() => {
  const map = new Map<string, ChordTemplate>()
  for (const t of CHORD_TEMPLATES) {
    for (const name of Object.values(t.names)) {
      const c = canonicalSuffix(name)
      if (!map.has(c)) map.set(c, t)
    }
  }
  return map
})()
