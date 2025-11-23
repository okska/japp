import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState, type FormEvent } from 'react'

type CardVariant = 'classic' | 'cartes'

export const Route = createFileRoute('/wordobabot')({
  component: WordobabotRoutePage,
})

function formatTimer(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function WordobabotRoutePage() {
  return <WordobabotPage variant="classic" />
}

export function WordobabotPage({ variant = 'classic' }: { variant?: CardVariant }) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [countdown, setCountdown] = useState(20)
  const [sessionCountdown, setSessionCountdown] = useState(300)
  const [paused, setPaused] = useState(false)
  const [answer, setAnswer] = useState('')
  const [openDates, setOpenDates] = useState<Set<string>>(new Set())
  const [sessionFinished, setSessionFinished] = useState(false)
  const [attempts, setAttempts] = useState<
    {
      wordId: string
      guess: string
      correct: boolean
      timestamp: number
      expected: {
        word: string
        reading: string
        romaji: string
        translation_fr?: string
        translation_en?: string
      }
    }[]
  >([])
  const [sessionWords, setSessionWords] = useState<
    {
      id: string
      word: string
      reading: string
      romaji: string
      translation_fr?: string
      translation_en?: string
    }[]
  >([])
  const [datasetCache, setDatasetCache] = useState<
    Record<
      string,
      | {
          entries: { id: string; word: string; reading: string; romaji: string }[]
        }
      | undefined
    >
  >({})

  const datasetOptions = useMemo(
    () => [
      {
        id: 'jlpt-n5-sample',
        label: 'JLPT N5 (sample)',
        source: '/datasets/jlpt-n5-sample.json',
        level: 'N5',
      },
    ],
    [],
  )

  const initialSessionHistory = useMemo(
    () => [
      {
        date: '2024-12-12',
        sessions: [
          { id: 'W-314', title: 'Prononciation quotidienne', status: 'En cours' },
          { id: 'W-313', title: 'Mots rares', status: 'Complété' },
        ],
      },
      {
        date: '2024-12-11',
        sessions: [
          { id: 'W-309', title: 'Entraînement rapide', status: 'Complété' },
          { id: 'W-307', title: 'Warm-up express', status: 'Archivé' },
        ],
      },
    ],
    [],
  )
  const [sessionHistory, setSessionHistory] = useState(initialSessionHistory)
  const [activeSession, setActiveSession] = useState<{
    id: string
    datasetId: string
    params: {
      wordDuration: number
      maxDuration: number
      wordCount: number
      selectionMode: 'random' | 'ordered'
      cardVisibleCount: number
    }
  } | null>(null)
  const [showNewSession, setShowNewSession] = useState(false)
  const defaultCardVisibleCount = 4
  const [sessionForm, setSessionForm] = useState({
    datasetId: datasetOptions[0]?.id ?? '',
    wordDuration: 20,
    maxDuration: 300,
    wordCount: 10,
    selectionMode: 'random' as 'random' | 'ordered',
    cardVisibleCount: defaultCardVisibleCount,
  })
  const isCartes = variant === 'cartes'
  const cartesVisibleCount = isCartes
    ? activeSession?.params.cardVisibleCount ?? defaultCardVisibleCount
    : defaultCardVisibleCount
  const cardWidthPercent = isCartes ? Number((100 / cartesVisibleCount).toFixed(3)) : 90
  const cardOffsetPercent = isCartes ? (100 - cardWidthPercent) / 2 : 5
  const [showFloatingHistory, setShowFloatingHistory] = useState(true)

  useEffect(() => {
    if (paused || sessionFinished || !activeSession) return

    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          handleAdvance(false, true)
          return activeSession.params.wordDuration
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [paused, sessionFinished, activeSession])

  useEffect(() => {
    if (paused || sessionFinished || !activeSession) return

    const interval = setInterval(() => {
      setSessionCountdown((prev) => {
        if (prev <= 1) {
          setSessionFinished(true)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [paused, sessionFinished, activeSession])

  const togglePause = () => setPaused((prev) => !prev)

  const toggleDate = (date: string) => {
    setOpenDates((prev) => {
      const next = new Set(prev)
      if (next.has(date)) {
        next.delete(date)
      } else {
        next.add(date)
      }
      return next
    })
  }

  const loadDataset = async (datasetId: string) => {
    if (datasetCache[datasetId]) {
      return datasetCache[datasetId]
    }
    const option = datasetOptions.find((d) => d.id === datasetId)
    if (!option) return null
    const res = await fetch(option.source)
    if (!res.ok) return null
    const data = await res.json()
    const entries =
      data?.entries?.map((entry: any) => ({
        id: String(entry.id),
        word: String(entry.word),
        reading: String(entry.reading),
        romaji: String(entry.romaji),
        translation_fr: entry.translation_fr
          ? String(entry.translation_fr)
          : undefined,
        translation_en: entry.translation_en
          ? String(entry.translation_en)
          : undefined,
      })) ?? []
    const payload = { entries }
    setDatasetCache((prev) => ({ ...prev, [datasetId]: payload }))
    return payload
  }

  const selectWords = (
    entries: {
      id: string
      word: string
      reading: string
      romaji: string
      translation_fr?: string
      translation_en?: string
    }[],
    count: number,
    mode: 'random' | 'ordered',
  ) => {
    const capped = Math.min(count, entries.length)
    if (mode === 'ordered') {
      return entries.slice(0, capped)
    }
    const shuffled = [...entries].sort(() => Math.random() - 0.5)
    return shuffled.slice(0, capped)
  }

  const handleCreateSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!sessionForm.datasetId) return

    const dataset = await loadDataset(sessionForm.datasetId)
    if (!dataset || dataset.entries.length === 0) {
      return
    }

    const selectedWords = selectWords(
      dataset.entries,
      Math.min(sessionForm.wordCount, 20),
      sessionForm.selectionMode,
    )

    const newId = `W-${Math.floor(Math.random() * 900 + 100)}`
    const today = new Date().toISOString().slice(0, 10)
    const newSession = {
      id: newId,
      title: `Session ${sessionForm.datasetId}`,
      status: 'En cours',
      datasetId: sessionForm.datasetId,
      params: { ...sessionForm },
      createdAt: today,
    }

    setSessionHistory((prev) => {
      const existingGroup = prev.find((g) => g.date === today)
      if (existingGroup) {
        return prev.map((g) =>
          g.date === today
            ? { ...g, sessions: [newSession, ...g.sessions] }
            : g,
        )
      }
      return [{ date: today, sessions: [newSession] }, ...prev]
    })
    setOpenDates((prev) => new Set(prev).add(today))
    setActiveSession({
      id: newId,
      datasetId: sessionForm.datasetId,
      params: {
        wordDuration: sessionForm.wordDuration,
        maxDuration: sessionForm.maxDuration,
        wordCount: Math.min(sessionForm.wordCount, 20),
        selectionMode: sessionForm.selectionMode,
        cardVisibleCount: sessionForm.cardVisibleCount,
      },
    })
    setSessionWords(selectedWords)
    setCurrentIndex(0)
    setAttempts([])
    setSessionFinished(false)
    setPaused(false)
    setCountdown(sessionForm.wordDuration)
    setSessionCountdown(sessionForm.maxDuration)
    setAnswer('')
    setShowNewSession(false)
  }

  const currentWord = sessionWords[currentIndex]

  const handleAdvance = (
    successful: boolean,
    timedOut = false,
    forcedGuess?: string,
    forceAdvance = false,
  ) => {
    if (!currentWord) return
    const guess =
      forcedGuess ?? (timedOut ? '[timeout]' : answer.trim() || '[vide]')

    setAttempts((prev) => [
      ...prev,
      {
        wordId: currentWord.id,
        guess,
        correct: successful,
        timestamp: Date.now(),
        expected: {
          word: currentWord.word,
          reading: currentWord.reading,
          romaji: currentWord.romaji,
          translation_fr: currentWord.translation_fr,
          translation_en: currentWord.translation_en,
        },
      },
    ])

    if (successful || timedOut || forceAdvance) {
      const nextIndex = currentIndex + 1
      if (nextIndex >= sessionWords.length) {
        setSessionFinished(true)
        return
      }
      setCurrentIndex(nextIndex)
      setCountdown(activeSession?.params.wordDuration ?? 20)
      setAnswer('')
    }
  }

  const getWordStatus = (wordId: string | undefined) => {
    if (!wordId) return 'pending'
    const wordAttempts = attempts.filter((a) => a.wordId === wordId)
    if (wordAttempts.length === 0) return 'pending'
    const last = wordAttempts[wordAttempts.length - 1]
    if (last.correct) return 'success'
    return 'fail'
  }

  const renderWordCard = (
    word: {
      id: string
      word: string
      reading: string
      romaji: string
      translation_fr?: string
      translation_en?: string
    },
    isActive: boolean,
    onActivate: (id: string) => void,
  ) => {
    const wordAttempts = attempts.filter((a) => a.wordId === word.id)
    const status = getWordStatus(word.id)
    const isCartes = variant === 'cartes'
    const wrapperClass = isCartes
      ? `shrink-0 rounded-xl border px-6 py-8 transition-all duration-200 min-h-[340px] ${
          isActive
            ? 'border-emerald-400 bg-gradient-to-br from-emerald-100/70 via-white to-white shadow-lg shadow-emerald-300/50'
            : 'border-slate-200 bg-white/70'
        }`
      : 'min-w-[85%] max-w-[85%] shrink-0 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:p-6'
    const cardStyle = isCartes ? { width: `${cardWidthPercent}%` } : undefined

    return (
      <div className={wrapperClass} style={cardStyle}>
        <div className="rounded-md bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-500">
                Mot à prononcer
              </p>
              <p className="text-center text-xl font-bold text-slate-900">
                {word.word}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  status === 'success'
                    ? 'bg-emerald-100 text-emerald-800'
                    : status === 'fail'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-slate-100 text-slate-700'
                }`}
              >
                {status === 'success'
                  ? 'Réussi'
                  : status === 'fail'
                    ? 'À retravailler'
                    : 'En cours'}
              </span>
              {!isActive && (
                <button
                  type="button"
                  onClick={() => onActivate(word.id)}
                  className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Revoir
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 rounded bg-slate-50 p-3 text-sm text-slate-700">
            <p className="font-semibold text-slate-800">Réponse attendue</p>
            <p className="mt-1">
              {word.word} — {word.reading} / {word.romaji}
            </p>
            <p className="text-xs text-slate-600">
              {word.translation_fr ?? word.translation_en ?? 'Traduction indisponible'}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-md bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">
            Votre prononciation
          </p>
          <textarea
            value={isActive ? answer : wordAttempts[wordAttempts.length - 1]?.guess ?? ''}
            onChange={(event) => isActive && setAnswer(event.target.value)}
            onKeyDown={(event) => {
              if (!isActive || paused || sessionFinished) return
              const trimmed = answer.trim()
              const isSkipToken =
                trimmed === '.' || trimmed.toLowerCase() === 's'
              if (event.key === 'Enter') {
                event.preventDefault()
                if (isSkipToken) {
                  handleAdvance(false, false, '[skip]', true)
                  setAnswer('')
                  return
                }
                const guess = trimmed
                if (!guess) return
                const normalizedGuess = guess.toLowerCase()
                const romaji = word.romaji.toLowerCase()
                const reading = word.reading
                const isCorrect =
                  normalizedGuess === romaji || guess === reading
                handleAdvance(isCorrect, false, guess)
              }
            }}
            className="mt-3 h-48 w-full resize-none rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none ring-0 transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
            placeholder={
              paused
                ? 'Session en pause…'
                : 'Indiquez ici la prononciation notée (phonétique, syllabes, etc.).'
            }
            disabled={paused || sessionFinished || !isActive}
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              title={`"s" ou "." fait la même chose`}
              onClick={() => {
                if (!isActive || paused || sessionFinished) return
                handleAdvance(false, false, '[skip]', true)
                setAnswer('')
              }}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100"
              disabled={paused || sessionFinished}
            >
              Passer
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isActive || paused || sessionFinished) return
                const guess = answer.trim()
                const isSkipToken =
                  guess === '.' || guess.toLowerCase() === 's'
                if (isSkipToken) {
                  handleAdvance(false, false, '[skip]', true)
                  setAnswer('')
                  return
                }
                if (!guess) return
                const normalizedGuess = guess.toLowerCase()
                const romaji = word.romaji.toLowerCase()
                const reading = word.reading
                const isCorrect =
                  normalizedGuess === romaji || guess === reading
                handleAdvance(isCorrect, false, guess)
              }}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={
                paused ||
                sessionFinished ||
                (!isActive && status !== 'pending') ||
                (!answer.trim() && isActive)
              }
            >
              Valider
            </button>
          </div>
          {wordAttempts.length > 0 && (
            <div className="mt-4 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
              <p className="font-semibold text-slate-800">Tentatives</p>
              <ul className="mt-2 space-y-2">
                {wordAttempts.slice(-5).map((attempt, index) => (
                  <li
                    key={`${attempt.wordId}-${attempt.timestamp}-${index}`}
                    className="rounded border border-slate-200 bg-white px-3 py-2"
                  >
                    <div className="flex items-center justify-between">
                      <span>{attempt.guess}</span>
                      <span
                        className={`text-xs font-semibold ${
                          attempt.correct
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {attempt.correct ? 'Réussi' : 'Raté'}
                      </span>
                    </div>
                    <div className="mt-2 text-xs text-slate-600">
                      Attendu: {attempt.expected.word} (
                      {attempt.expected.reading} / {attempt.expected.romaji}) —{' '}
                      {attempt.expected.translation_fr ??
                        attempt.expected.translation_en ??
                        'traduction indisponible'}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <section className="flex min-h-[90vh] flex-col gap-4 bg-white p-6">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2">
            <p className="text-sm uppercase tracking-wide text-slate-500">
              Zone de jeu
            </p>
            <span className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                Timer global : {formatTimer(sessionCountdown)}
              </span>
              <span className="rounded-md bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                Décompte : {formatTimer(countdown)}
              </span>
              {activeSession && (
                <span className="rounded-md bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
                  Dataset: {activeSession.datasetId} · {activeSession.params.wordCount} mots · {activeSession.params.wordDuration}s/mot
                  {isCartes && ` · ${activeSession.params.cardVisibleCount} cartes visibles`}
                </span>
              )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Retour
            </button>
            <button
              type="button"
              onClick={togglePause}
              className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              {paused ? 'Reprendre' : 'Pause'}
            </button>
          </div>
      </div>

      <div className={isCartes ? 'relative w-full' : 'flex w-full max-w-6xl gap-4'}>
        <div className="flex-1">
          {sessionWords.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
              Lancez une session pour commencer.
            </div>
          ) : (
            <div className="relative mt-6 h-[70vh] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex h-full items-stretch gap-4 pr-4">
                <div
                  className="flex h-full items-stretch transition-transform duration-500 ease-in-out"
                  style={{
                    width: `${Math.max(sessionWords.length, 1) * cardWidthPercent}%`,
                    transform: `translateX(calc(-${currentIndex} * ${cardWidthPercent}% + ${cardOffsetPercent}%))`,
                    willChange: 'transform',
                  }}
                >
                  {sessionWords
                    .slice(0, Math.max(currentIndex + 1, 1))
                    .map((word, idx) =>
                      renderWordCard(word, idx === currentIndex, (id) => {
                        const nextIndex = sessionWords.findIndex((w) => w.id === id)
                        if (nextIndex >= 0) {
                          setCurrentIndex(nextIndex)
                        }
                      }),
                    )}
                </div>
              </div>
            </div>
          )}
        </div>

        {!isCartes && (
          <aside className="flex w-64 flex-col rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Historique</p>
              <button
                onClick={() => setShowNewSession(true)}
                className="rounded-md bg-white/10 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Nouvelle session
              </button>
            </div>
            <div className="mt-4 flex-1 space-y-3 overflow-auto">
              {sessionHistory.map((group) => {
                const isOpen = openDates.has(group.date)
                return (
                  <div key={group.date} className="rounded-lg bg-white/10 p-3">
                    <button
                      type="button"
                      onClick={() => toggleDate(group.date)}
                      className="flex w-full items-center justify-between text-left text-xs font-semibold uppercase tracking-wide text-slate-100"
                    >
                      <span>{group.date}</span>
                      <span>{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && (
                      <ul className="mt-3 space-y-2 text-sm text-slate-100">
                        {group.sessions.map((session) => (
                          <li
                            key={session.id}
                            className="flex items-center justify-between rounded-md bg-white/10 px-3 py-2"
                          >
                            <span className="font-medium">{session.title}</span>
                            <span className="text-xs text-slate-200">
                              {session.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}
            </div>
          </aside>
        )}
      </div>

      {isCartes && (
        <div className="fixed right-4 top-24 z-20 flex flex-col items-end gap-3">
          <button
            type="button"
            onClick={() => setShowFloatingHistory((prev) => !prev)}
            className="rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-slate-800"
            aria-expanded={showFloatingHistory}
            aria-controls="floating-history-panel"
          >
            {showFloatingHistory ? 'Fermer historique' : 'Ouvrir historique'}
          </button>
          <aside
            id="floating-history-panel"
            className={`w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white/90 shadow-2xl backdrop-blur transition-all duration-200 ${
              showFloatingHistory ? 'max-h-[70vh] opacity-100 translate-y-0' : 'max-h-0 opacity-0 translate-y-2 pointer-events-none'
            }`}
          >
            <div className="flex items-center justify-between px-4 pt-4">
              <p className="text-sm font-semibold text-slate-900">Historique</p>
              <button
                onClick={() => setShowNewSession(true)}
                className="rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                Nouvelle session
              </button>
            </div>
            <div className="mt-4 max-h-[50vh] space-y-3 overflow-auto px-4 pb-4 text-slate-900">
              {sessionHistory.map((group) => {
                const isOpen = openDates.has(group.date)
                return (
                  <div key={group.date} className="rounded-lg bg-slate-50 p-3">
                    <button
                      type="button"
                      onClick={() => toggleDate(group.date)}
                      className="flex w-full items-center justify-between text-left text-xs font-semibold uppercase tracking-wide text-slate-700"
                    >
                      <span>{group.date}</span>
                      <span>{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && (
                      <ul className="mt-3 space-y-2 text-sm text-slate-800">
                        {group.sessions.map((session) => (
                          <li
                            key={session.id}
                            className="flex items-center justify-between rounded-md bg-white px-3 py-2"
                          >
                            <span className="font-medium">{session.title}</span>
                            <span className="text-xs text-slate-600">
                              {session.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}
            </div>
          </aside>
        </div>
      )}

      {showNewSession && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Nouvelle session
              </h2>
              <button
                onClick={() => setShowNewSession(false)}
                className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                Fermer
              </button>
            </div>
            <form className="mt-4 space-y-4" onSubmit={handleCreateSession}>
              <label className="block space-y-1 text-sm">
                <span className="font-semibold text-slate-700">Dataset</span>
                <select
                  value={sessionForm.datasetId}
                  onChange={(e) =>
                    setSessionForm((prev) => ({
                      ...prev,
                      datasetId: e.target.value,
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                >
                  {datasetOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label} ({option.level})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-3 md:grid-cols-3">
                <label className="block space-y-1 text-sm">
                  <span className="font-semibold text-slate-700">
                    Temps par mot (s)
                  </span>
                  <input
                    type="number"
                    min={5}
                    value={sessionForm.wordDuration}
                    onChange={(e) =>
                      setSessionForm((prev) => ({
                        ...prev,
                        wordDuration: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-semibold text-slate-700">
                    Nb de mots
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={sessionForm.wordCount}
                    onChange={(e) =>
                      setSessionForm((prev) => ({
                        ...prev,
                        wordCount: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-semibold text-slate-700">
                    Durée max (s)
                  </span>
                  <input
                    type="number"
                    min={30}
                    value={sessionForm.maxDuration}
                    onChange={(e) =>
                      setSessionForm((prev) => ({
                        ...prev,
                        maxDuration: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-sm">
                <span className="font-semibold text-slate-700">
                  Mode de sélection
                </span>
                <select
                  value={sessionForm.selectionMode}
                  onChange={(e) =>
                    setSessionForm((prev) => ({
                      ...prev,
                      selectionMode: e.target.value as 'random' | 'ordered',
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                >
                  <option value="random">Aléatoire</option>
                  <option value="ordered">Ordre du dataset</option>
                </select>
                <p className="text-xs text-slate-500">
                  Pour l&apos;instant seul l&apos;ordre aléatoire est utilisé.
                </p>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewSession(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  Créer la session
                </button>
              </div>
            </form>

            <p className="mt-3 text-xs text-slate-500">
              Sessions locales pour l&apos;instant. Ce schéma peut être
              sérialisé vers un backend ensuite.
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
