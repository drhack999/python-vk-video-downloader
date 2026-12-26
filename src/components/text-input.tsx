import React, {useRef, useState} from 'react'
import {Text, useInput} from 'ink'
import {readClipboardAsync} from '../lib/clipboard.js'
import {normalizeHotkey} from '../lib/hotkeys.js'
import {stripMouseReports} from '../lib/use-mouse-click.js'
import {useTheme} from '../theme.js'

type Props = {
  value: string
  onChange: (value: string) => void
  onSubmit?: (value: string) => void
  placeholder?: string
  width?: number
  history?: string[]
  submitOnPaste?: (value: string) => boolean
  onTab?: () => void
  isActive?: boolean
}

const wordLeft = (text: string, from: number) => {
  let i = from
  while (i > 0 && !/\w/.test(text[i - 1]!)) i--
  while (i > 0 && /\w/.test(text[i - 1]!)) i--
  return i
}

const wordRight = (text: string, from: number) => {
  let i = from
  while (i < text.length && !/\w/.test(text[i]!)) i++
  while (i < text.length && /\w/.test(text[i]!)) i++
  return i
}

export function TextInput({
  value,
  onChange,
  onSubmit,
  placeholder = '',
  width = 40,
  history = [],
  submitOnPaste,
  onTab,
  isActive = Boolean(process.stdin.isTTY),
}: Props) {
  const theme = useTheme()
  const [cursorState, setCursorState] = useState(value.length)
  const [anchorState, setAnchorState] = useState<number | null>(null)
  const [historyPos, setHistoryPos] = useState<number | null>(null)
  const draftRef = useRef('')
  const offsetRef = useRef(0)

  const cursor = Math.min(cursorState, value.length)
  const anchor = anchorState === null ? null : Math.min(anchorState, value.length)
  const selection: [number, number] | null =
    anchor !== null && anchor !== cursor ? [Math.min(anchor, cursor), Math.max(anchor, cursor)] : null

  // Track latest text/cursor synchronously so rapid batched keystrokes (e.g. held Backspace in conhost) never drop edits
  const valueRef = useRef(value)
  const cursorRef = useRef(cursor)
  const anchorRef = useRef<number | null>(anchor)
  valueRef.current = value
  cursorRef.current = cursor
  anchorRef.current = anchor

  const currentSelection = (): [number, number] | null => {
    const a = anchorRef.current
    const c = cursorRef.current
    return a !== null && a !== c ? [Math.min(a, c), Math.max(a, c)] : null
  }

  const place = (position: number, selecting = false) => {
    const v = valueRef.current
    const nextCursor = Math.max(0, Math.min(v.length, position))
    if (selecting) {
      if (anchorRef.current === null) {
        anchorRef.current = cursorRef.current
        setAnchorState(cursorRef.current)
      }
    } else {
      anchorRef.current = null
      setAnchorState(null)
    }
    cursorRef.current = nextCursor
    setCursorState(nextCursor)
  }

  const edit = (next: string, position: number) => {
    const nextCursor = Math.max(0, Math.min(next.length, position))
    valueRef.current = next
    cursorRef.current = nextCursor
    anchorRef.current = null
    setAnchorState(null)
    setCursorState(nextCursor)
    setHistoryPos(null)
    onChange(next)
  }

  const recall = (text: string) => {
    valueRef.current = text
    cursorRef.current = text.length
    anchorRef.current = null
    setAnchorState(null)
    setCursorState(text.length)
    onChange(text)
  }

  const removeRange = (start: number, end: number) => {
    const v = valueRef.current
    edit(v.slice(0, start) + v.slice(end), start)
  }

  const pasteFromClipboard = () => {
    void readClipboardAsync().then(raw => {
      const clean = raw.replace(/[\r\n]+/g, ' ').replace(/[\x00-\x1f\x7f]/g, '').trim()
      if (!clean) return
      const v = valueRef.current
      const sel = currentSelection()
      const [start, end] = sel ?? [cursorRef.current, cursorRef.current]
      const next = v.slice(0, start) + clean + v.slice(end)
      edit(next, start + clean.length)
      if (v === '' && submitOnPaste?.(next.trim())) onSubmit?.(next)
    })
  }

  useInput(
    (input, key) => {
      const v = valueRef.current
      const cur = cursorRef.current
      const sel = currentSelection()
      if (key.return) {
        onSubmit?.(v)
        return
      }
      if (key.tab) {
        onTab?.()
        return
      }
      // Support Ctrl+V (EN), Ctrl+М (RU), raw SYN (0x16 in conhost), and Shift+Insert
      if (
        (key.ctrl && normalizeHotkey(input) === 'v') ||
        input === '\x16' ||
        input === '\x1b[2;2~' ||
        input === '[2;2~'
      ) {
        pasteFromClipboard()
        return
      }
      if (key.pageUp || key.pageDown) return
      if (key.escape) {
        anchorRef.current = null
        setAnchorState(null)
        return
      }

      if (key.upArrow || key.downArrow) {
        if (history.length === 0) return
        if (key.upArrow) {
          if (historyPos === null) draftRef.current = v
          const next = historyPos === null ? 0 : Math.min(historyPos + 1, history.length - 1)
          if (next === historyPos) return
          setHistoryPos(next)
          recall(history[next]!)
        } else if (historyPos !== null) {
          const next = historyPos - 1
          setHistoryPos(next < 0 ? null : next)
          recall(next < 0 ? draftRef.current : history[next]!)
        }
        return
      }

      if (key.home) return place(0)
      if (key.end) return place(v.length)

      if (key.leftArrow || key.rightArrow) {
        const dir = key.leftArrow ? -1 : 1
        if (sel && !key.shift) return place(dir < 0 ? sel[0] : sel[1])
        const byWord = key.meta || key.ctrl
        const target = byWord ? (dir < 0 ? wordLeft(v, cur) : wordRight(v, cur)) : cur + dir
        return place(target, key.shift)
      }

      if (key.backspace) {
        if (sel) return removeRange(sel[0], sel[1])
        return removeRange(key.meta ? wordLeft(v, cur) : Math.max(0, cur - 1), cur)
      }
      if (key.delete) {
        if (sel) return removeRange(sel[0], sel[1])
        return removeRange(cur, key.meta ? wordRight(v, cur) : Math.min(v.length, cur + 1))
      }

      if (key.ctrl) {
        const k = normalizeHotkey(input)
        if (k === 'a') return place(0)
        if (k === 'e') return place(v.length)
        if (k === 'u') return removeRange(0, sel ? sel[1] : cur)
        if (k === 'k') return removeRange(sel ? sel[0] : cur, v.length)
        if (k === 'w') {
          const end = sel ? sel[1] : cur
          return removeRange(wordLeft(v, sel ? sel[0] : cur), end)
        }
        return
      }
      if (key.meta) {
        if (input === 'b') return place(wordLeft(v, cur))
        if (input === 'f') return place(wordRight(v, cur))
        return
      }

      if (!input) return
      const clean = stripMouseReports(input).replace(/[\r\n]+/g, ' ').replace(/[\x00-\x1f\x7f]/g, '')
      if (!clean) return
      const [start, end] = sel ?? [cur, cur]
      const next = v.slice(0, start) + clean + v.slice(end)
      edit(next, start + clean.length)
      if (clean.length > 1 && v === '' && submitOnPaste?.(next.trim())) onSubmit?.(next)
    },
    {isActive},
  )

  const span = Math.max(8, width)
  let offset = Math.min(offsetRef.current, Math.max(0, value.length + 1 - span))
  if (cursor < offset) offset = cursor
  if (cursor > offset + span - 1) offset = cursor - span + 1
  offsetRef.current = offset

  if (!value) {
    return (
      <Text>
        <Text inverse> </Text>
        <Text color={theme.gray} dimColor={theme.dimSecondary}>{placeholder.slice(0, span - 1)}</Text>
      </Text>
    )
  }

  const cells = Array.from({length: Math.min(span, value.length - offset + 1)}, (_, column) => {
    const index = offset + column
    const selected = selection !== null && index >= selection[0] && index < selection[1]
    const atCursor = selection === null && index === cursor
    return (
      <Text key={index} color={theme.primary} inverse={selected || atCursor}>
        {value[index] ?? ' '}
      </Text>
    )
  })
  return <Text>{cells}</Text>
}
