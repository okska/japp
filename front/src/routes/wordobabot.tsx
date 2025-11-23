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
  const [showSummary, setShowSummary] = useState(false)
  const [completionRecorded, setCompletionRecorded] = useState(false)
  const [finalElapsed, setFinalElapsed] = useState<number | null>(null)
  const [attempts, setAttempts] = useState<
    {
      wordId: string
      guess: string
      correct: boolean
      timedOut?: boolean
      countsForStats?: boolean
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
        requiredSuccesses: number
        requiredPercent: number
        successMode: 'count' | 'percentage'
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
    requiredSuccesses: 1,
    requiredPercent: 70,
    successMode: 'count' as 'count' | 'percentage',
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
          setShowSummary(true)
          setCompletionRecorded(false)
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
    console.log('[wordobabot] mots sélectionnés:', selectedWords)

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
        requiredSuccesses: sessionForm.requiredSuccesses,
        requiredPercent: sessionForm.requiredPercent,
        successMode: sessionForm.successMode,
      },
    })
    setSessionWords(selectedWords)
    setCurrentIndex(0)
    setAttempts([])
    setSessionFinished(false)
    setCompletionRecorded(false)
    setFinalElapsed(null)
    setPaused(false)
    setCountdown(sessionForm.wordDuration)
    setSessionCountdown(sessionForm.maxDuration)
    setAnswer('')
    setShowNewSession(false)
  }

  const currentWord = sessionWords[currentIndex]
  const getWordTallies = (wordId: string, attemptsList: typeof attempts) => {
    const wordAttempts = attemptsList.filter(
      (a) => a.wordId === wordId && (a.countsForStats ?? true),
    )
    const successes = wordAttempts.filter((a) => a.correct).length
    const failures = wordAttempts.filter((a) => !a.correct).length
    return { successes, failures }
  }
  const getWordCompletion = (wordId: string, attemptsList: typeof attempts) => {
    const tally = getWordTallies(wordId, attemptsList)
    const { requiredSuccesses, requiredPercent, successMode } = activeSession?.params ?? {
      requiredSuccesses: 1,
      requiredPercent: 70,
      successMode: 'count',
    }
    if (successMode === 'percentage') {
      const wordAttempts = attemptsList.filter(
        (a) => a.wordId === wordId && (a.countsForStats ?? true),
      )
      const lastAttempts = wordAttempts.slice(-3)
      const total = lastAttempts.length
      const successes = lastAttempts.filter((a) => a.correct).length
      const successRate = total === 0 ? 0 : Math.round((successes / total) * 100)
      const completed = total > 0 && successRate >= requiredPercent
      return { tally, completed, successRate, window: total }
    }
    const completed = tally.successes >= requiredSuccesses
    return { tally, completed, successRate: 0, window: 0 }
  }
  useEffect(() => {
    if (!sessionFinished || !activeSession || completionRecorded) return
    setCompletionRecorded(true)
    const maxDuration = activeSession.params.maxDuration
    const timeSpent = finalElapsed ?? Math.min(maxDuration, maxDuration - sessionCountdown)
    setSessionHistory((prev) =>
      prev.map((group) => ({
        ...group,
        sessions: group.sessions.map((session) =>
          session.id === activeSession.id
            ? {
                ...session,
                status: 'Terminé',
                endedAt: new Date().toISOString(),
                timeSpent,
              }
            : session,
        ),
      })),
    )
  }, [sessionFinished, activeSession, completionRecorded, sessionCountdown, finalElapsed])
  const buildSessionSummary = () => {
    const required = activeSession?.params.requiredSuccesses ?? 1
    const requiredPercent = activeSession?.params.requiredPercent ?? 70
    const successMode = activeSession?.params.successMode ?? 'count'
    const maxDuration = activeSession?.params.maxDuration ?? 0
    const elapsedComputed =
      maxDuration && sessionCountdown >= 0
        ? Math.min(maxDuration, maxDuration - sessionCountdown)
        : 0
    const timeSpent = finalElapsed ?? elapsedComputed
    const perWord = sessionWords.map((word) => {
      const completion = getWordCompletion(word.id, attempts)
      const tally = completion.tally
      const total = tally.successes + tally.failures
      const successRate =
        successMode === 'percentage'
          ? completion.successRate
          : total === 0
            ? 0
            : Math.round((tally.successes / total) * 100)
      return {
        word,
        tally,
        successRate,
        completed: completion.completed,
      }
    })
    const attemptsForStats = attempts.filter((a) => a.countsForStats ?? true)
    const totalAttempts = attemptsForStats.length
    const totalSuccesses = attemptsForStats.filter((a) => a.correct).length
    const totalFailures = totalAttempts - totalSuccesses
    const overallRate = totalAttempts === 0 ? 0 : Math.round((totalSuccesses / totalAttempts) * 100)
    return {
      perWord,
      totalAttempts,
      totalSuccesses,
      totalFailures,
      overallRate,
      required,
      requiredPercent,
      successMode,
      timeSpent,
    }
  }

  const handleAdvance = (
    successful: boolean,
    timedOut = false,
    forcedGuess?: string,
    forceAdvance = false,
  ) => {
    if (!currentWord) return
    const guess =
      forcedGuess ?? (timedOut ? '[timeout]' : answer.trim() || '[vide]')
    console.log('[wordobabot] réponse', {
      index: currentIndex,
      wordId: currentWord.id,
      word: currentWord.word,
      guess,
      successful,
      timedOut,
      forceAdvance,
    })

    const countsForStats = successful || timedOut || forceAdvance
    const attemptEntry = {
      wordId: currentWord.id,
      guess,
      correct: successful,
      timedOut,
      countsForStats,
      timestamp: Date.now(),
      expected: {
        word: currentWord.word,
        reading: currentWord.reading,
        romaji: currentWord.romaji,
        translation_fr: currentWord.translation_fr,
        translation_en: currentWord.translation_en,
      },
    }
    const attemptsAfter = [...attempts, attemptEntry]
    setAttempts(attemptsAfter)

    if (successful || timedOut || forceAdvance) {
      const unresolvedIndices = sessionWords
        .map((word, idx) => ({
          idx,
          completion: getWordCompletion(word.id, attemptsAfter),
        }))
        .filter((item) => !item.completion.completed)
        .map((item) => item.idx)

      if (unresolvedIndices.length === 0) {
        const maxDuration = activeSession?.params.maxDuration ?? sessionCountdown
        const elapsed = Math.min(maxDuration, maxDuration - sessionCountdown)
        setFinalElapsed(elapsed)
        setSessionFinished(true)
        setShowSummary(true)
        setCountdown(0)
        setCompletionRecorded(false)
        setAnswer('')
        return
      }

      const nextIndex =
        unresolvedIndices.find((idx) => idx > currentIndex) ??
        unresolvedIndices[0]
      setCurrentIndex(nextIndex)
      setCountdown(activeSession?.params.wordDuration ?? 20)
      setAnswer('')
    }
  }

  const getWordStatus = (wordId: string | undefined) => {
    if (!wordId) return 'pending'
    const wordAttempts = attempts.filter(
      (a) => a.wordId === wordId && (a.countsForStats ?? true),
    )
    if (wordAttempts.length === 0) return 'pending'
    const last = wordAttempts[wordAttempts.length - 1]
    if (last.correct) return 'success'
    if (last.timedOut) return 'expired'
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
    const tally = getWordTallies(word.id, attempts)
    const requiredSuccesses = activeSession?.params.requiredSuccesses ?? 1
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
      <div className={wrapperClass} style={cardStyle} key={word.id}>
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
              <span className="text-xs text-slate-500">
                {activeSession?.params.successMode === 'percentage'
                  ? `Derniers essais: ${getWordCompletion(word.id, attempts).successRate}% (req ${activeSession?.params.requiredPercent ?? 70}%)`
                  : `Succès ${tally.successes}/${requiredSuccesses} · Échecs ${tally.failures}`}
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

        {wordAttempts.length > 0 && (
          <div className="mt-4 rounded-md bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">
              Tentatives récentes
            </p>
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
                      {attempt.correct ? 'Réussi' : attempt.timedOut ? 'Expiré' : 'Raté'}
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
            {sessionFinished && (
              <button
                type="button"
                onClick={() => setShowSummary(true)}
                className="rounded-md bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-200"
              >
                Voir le résumé
              </button>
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

      {sessionWords.length > 0 && currentWord && (
        <div className="fixed bottom-4 left-1/2 z-10 w-[min(1100px,92vw)] -translate-x-1/2 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-2xl backdrop-blur">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-semibold text-slate-700">
              Saisie pour toutes les cartes
            </p>
            <span className="rounded-md bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              Carte active : {currentWord.word}
            </span>
            <span className="text-xs text-slate-500">
              Enter pour valider · "." ou "s" pour passer
            </span>
          </div>
          <textarea
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            onKeyDown={(event) => {
              if (paused || sessionFinished) return
              const trimmed = answer.trim()
              const isSkipToken = trimmed === '.' || trimmed.toLowerCase() === 's'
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
                const romaji = currentWord.romaji.toLowerCase()
                const reading = currentWord.reading
                const isCorrect = normalizedGuess === romaji || guess === reading
                handleAdvance(isCorrect, false, guess, false, currentIndex)
                setAnswer('')
              }
            }}
            className="mt-3 h-28 w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
            placeholder={
              paused
                ? 'Session en pause…'
                : 'Indiquez ici la prononciation notée (phonétique, syllabes, etc.).'
            }
            disabled={paused || sessionFinished}
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              title={`\"s\" ou \".\" fait la même chose`}
              onClick={() => {
                if (paused || sessionFinished) return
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
                if (paused || sessionFinished) return
                const guess = answer.trim()
                const isSkipToken = guess === '.' || guess.toLowerCase() === 's'
                if (isSkipToken) {
                  handleAdvance(false, false, '[skip]', true, currentIndex)
                  setAnswer('')
                  return
                }
                if (!guess) return
                const normalizedGuess = guess.toLowerCase()
                const romaji = currentWord.romaji.toLowerCase()
                const reading = currentWord.reading
                const isCorrect = normalizedGuess === romaji || guess === reading
                handleAdvance(isCorrect, false, guess, false, currentIndex)
                setAnswer('')
              }}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={paused || sessionFinished || !answer.trim()}
            >
              Valider
            </button>
          </div>
        </div>
      )}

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

              <div className="grid gap-3 md:grid-cols-2">
                <fieldset className="space-y-2 rounded-md border border-slate-200 p-3">
                  <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Condition de succès
                  </legend>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="radio"
                      name="success-mode"
                      value="count"
                      checked={sessionForm.successMode === 'count'}
                      onChange={() =>
                        setSessionForm((prev) => ({
                          ...prev,
                          successMode: 'count',
                        }))
                      }
                    />
                    Succès requis par mot
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="radio"
                      name="success-mode"
                      value="percentage"
                      checked={sessionForm.successMode === 'percentage'}
                      onChange={() =>
                        setSessionForm((prev) => ({
                          ...prev,
                          successMode: 'percentage',
                        }))
                      }
                    />
                    Pourcentage requis (3 derniers essais)
                  </label>
                </fieldset>

                {sessionForm.successMode === 'count' ? (
                  <label className="block space-y-1 text-sm">
                    <span className="font-semibold text-slate-700">
                      Succès requis par mot
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={sessionForm.requiredSuccesses}
                      onChange={(e) =>
                        setSessionForm((prev) => ({
                          ...prev,
                          requiredSuccesses: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                    />
                    <p className="text-xs text-slate-500">
                      Chaque mot doit être réussi au moins ce nombre de fois avant la fin de la session.
                    </p>
                  </label>
                ) : (
                  <label className="block space-y-1 text-sm">
                    <span className="font-semibold text-slate-700">
                      Pourcentage requis (3 derniers essais)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={sessionForm.requiredPercent}
                      onChange={(e) =>
                        setSessionForm((prev) => ({
                          ...prev,
                          requiredPercent: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                    />
                    <p className="text-xs text-slate-500">
                      Les 3 derniers essais d&apos;un mot doivent atteindre ce pourcentage de réussite.
                    </p>
                  </label>
                )}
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

      {showSummary && sessionWords.length > 0 && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Résumé de la session
              </h2>
              <button
                type="button"
                onClick={() => setShowSummary(false)}
                className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Fermer
              </button>
            </div>
            {(() => {
              const summary = buildSessionSummary()
              return (
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-800">
                      Vue d&apos;ensemble
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3 text-sm text-slate-700">
                      <span>Succès totaux: {summary.totalSuccesses}</span>
                      <span>Échecs totaux: {summary.totalFailures}</span>
                      <span>
                        Taux global: {summary.overallRate}%
                      </span>
                      {summary.successMode === 'count' ? (
                        <span>
                          Succès requis par mot: {summary.required}
                        </span>
                      ) : (
                        <span>
                          Taux requis (3 derniers): {summary.requiredPercent}%
                        </span>
                      )}
                      <span>Durée de la session: {formatTimer(summary.timeSpent)}</span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Mot</th>
                          <th className="px-3 py-2">Lecture</th>
                          <th className="px-3 py-2">Succès</th>
                          <th className="px-3 py-2">Échecs</th>
                          <th className="px-3 py-2">Taux</th>
                          <th className="px-3 py-2">Statut</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.perWord.map((row) => (
                          <tr key={row.word.id} className="border-t border-slate-200">
                            <td className="px-3 py-2 font-semibold text-slate-900">{row.word.word}</td>
                            <td className="px-3 py-2 text-slate-700">
                              {row.word.reading} / {row.word.romaji}
                            </td>
                            <td className="px-3 py-2 text-emerald-700">{row.tally.successes}</td>
                            <td className="px-3 py-2 text-rose-700">{row.tally.failures}</td>
                            <td className="px-3 py-2 text-slate-800">{row.successRate}%</td>
                            <td className="px-3 py-2">
                              <span
                                className={`rounded-md px-2 py-1 text-xs font-semibold ${
                                  row.completed
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {row.completed ? 'Atteint' : 'À compléter'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                </div>
              )
            })()}
          </div>
        </div>
      )}
    </section>
  )
}
