'use client'

import { useEffect, useRef } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import { Compartment, EditorState } from '@codemirror/state'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { useAppearance } from '@/components/layout/useAppearance'
import { javascript } from '@codemirror/lang-javascript'
import { cn } from '@/lib/utils'

// 與 basicSetup 共用同一份編輯狀態，切換明暗時保留游標和復原紀錄。
const appearance = new Compartment()
const darkStyle = [
  EditorView.darkTheme.of(true),
  syntaxHighlighting(HighlightStyle.define([
    { tag: tags.comment, color: '#a1a1aa' },
    { tag: tags.keyword, color: '#c4b5fd' },
    { tag: [tags.name, tags.propertyName], color: '#93c5fd' },
    { tag: tags.string, color: '#fdba90' },
    { tag: [tags.number, tags.bool, tags.null], color: '#6ee7b7' },
  ])),
]

interface Props {
  value: string
  onChange: (value: string) => void
  className?: string
}

/** CodeMirror 6 的薄層 React wrapper（受控於外部 value，內部編輯回呼 onChange） */
export function CodeMirrorEditor({ value, onChange, className }: Props) {
  const { mode } = useAppearance()
  const hostRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  useEffect(() => { onChangeRef.current = onChange }, [onChange])

  useEffect(() => {
    if (!hostRef.current) return
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          appearance.of(mode === 'dark' ? darkStyle : []),
          javascript(),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) onChangeRef.current(update.state.doc.toString())
          }),
          EditorView.theme({
            '&': { fontSize: '12px', height: '100%' },
            '.cm-scroller': { fontFamily: 'var(--font-mono)', overflow: 'auto' },
          }),
        ],
      }),
    })
    viewRef.current = view
    return () => {
      view.destroy()
      viewRef.current = null
    }
    // value 僅作為初始 doc；後續外部變更由下一個 effect 同步
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const view = viewRef.current
    const dark = mode === 'dark'
    if (view && view.state.facet(EditorView.darkTheme) !== dark) {
      view.dispatch({ effects: appearance.reconfigure(dark ? darkStyle : []) })
    }
  }, [mode])

  // 外部 value 變更（還原範例 / 表格編輯重新產生程式碼）時同步進編輯器
  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const current = view.state.doc.toString()
    if (current !== value) {
      // 只替換有變動的區段，追加模式設定時不移動前方的游標。
      let from = 0
      while (from < current.length && current[from] === value[from]) from++
      view.dispatch({ changes: { from, to: current.length, insert: value.slice(from) } })
    }
  }, [value])

  return <div ref={hostRef} className={cn('h-full min-h-0 overflow-hidden text-sm', className)} />
}
