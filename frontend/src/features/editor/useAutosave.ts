import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, queryKeys } from '../../shared/lib/api'

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict'

interface Changes {
  title?: string
  content?: string
}

const SAVE_DELAY_MS = 800

/**
 * Debounced, merged autosave with optimistic concurrency.
 *
 * - Edits are merged and sent ~0.8 s after typing stops (or at once via `saveNow`).
 * - Each save carries the version it was based on; the server answers 409 if
 *   someone saved in between, and we stop instead of overwriting their work.
 * - Failed saves keep their changes and retry with the next edit.
 * - Pending work is flushed when leaving the page, and closing the tab warns.
 */
export function useAutosave(documentId: number, initialVersion: number | undefined) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<SaveState>('saved')
  const [error, setError] = useState('')
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const version = useRef(0)
  const pending = useRef<Changes>({})
  const timer = useRef<number | undefined>(undefined)
  // The save currently on the wire, so callers can wait for it (e.g. before copying).
  const inFlight = useRef<Promise<void> | null>(null)
  // Always points at the latest saveNow, so timers never call a stale copy.
  const saveRef = useRef<() => Promise<void>>(async () => {})

  useEffect(() => {
    if (initialVersion !== undefined) version.current = initialVersion
  }, [initialVersion])

  const hasPending = () => pending.current.title !== undefined || pending.current.content !== undefined

  const saveNow = useCallback(async (): Promise<void> => {
    window.clearTimeout(timer.current)
    // One save at a time; wait for it, then send whatever was typed meanwhile.
    if (inFlight.current) {
      await inFlight.current
      return saveRef.current()
    }
    if (!hasPending()) return
    const changes = pending.current
    pending.current = {}
    setState('saving')
    const run = (async () => {
      try {
        const saved = await api.updateDocument(documentId, { ...changes, base_version: version.current })
        version.current = saved.version
        setError('')
        setLastSavedAt(new Date())
        setState(hasPending() ? 'unsaved' : 'saved')
        if (hasPending()) timer.current = window.setTimeout(() => void saveRef.current(), SAVE_DELAY_MS)
        // The list shows titles and "last edited", so let it refresh.
        void queryClient.invalidateQueries({ queryKey: queryKeys.documents, exact: true })
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          setState('conflict')
          return
        }
        pending.current = { ...changes, ...pending.current }
        setState('error')
        setError((err as Error).message)
      }
    })()
    inFlight.current = run
    try {
      await run
    } finally {
      inFlight.current = null
    }
  }, [documentId, queryClient])

  useEffect(() => {
    saveRef.current = saveNow
  }, [saveNow])

  const queue = useCallback(
    (changes: Changes) => {
      pending.current = { ...pending.current, ...changes }
      setState((current) => (current === 'conflict' ? current : 'unsaved'))
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void saveRef.current(), SAVE_DELAY_MS)
    },
    [],
  )

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasPending()) event.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      void saveNow()
    }
  }, [saveNow])

  // The server version this editor last saved or loaded, for actions like restore.
  const currentVersion = useCallback(() => version.current, [])

  return { state, error, lastSavedAt, queue, saveNow, currentVersion }
}
