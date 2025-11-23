import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState, type FormEvent } from 'react'

export const Route = createFileRoute('/hyougenbot')({
  component: HyougenbotPage,
})

function HyougenbotPage() {
  const textToTranslate = 'The quick brown fox jumps over the lazy dog.'
  const [paused, setPaused] = useState(false)
  const [answer, setAnswer] = useState('')
  const [openDates, setOpenDates] = useState<Set<string>>(new Set())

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
          { id: 'S-214', title: 'Pitch produit court', status: 'Complété' },
          { id: 'S-215', title: 'Annonce bilingue', status: 'En cours' },
        ],
      },
      {
        date: '2024-12-11',
        sessions: [
          { id: 'S-210', title: 'Email client', status: 'Complété' },
          { id: 'S-208', title: 'Synthèse meeting', status: 'Archivé' },
        ],
      },
    ],
    [],
  )

  const [sessionHistory, setSessionHistory] = useState(initialSessionHistory)
  const [activeSession, setActiveSession] = useState<{
    id: string
    datasetId: string
    params: { wordDuration: number; maxDuration: number; wordCount: number }
  } | null>(null)
  const [showNewSession, setShowNewSession] = useState(false)
  const [sessionForm, setSessionForm] = useState({
    datasetId: datasetOptions[0]?.id ?? '',
    wordDuration: 20,
    maxDuration: 300,
    wordCount: 10,
  })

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

  const handleCreateSession = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!sessionForm.datasetId) return

    const newId = `S-${Math.floor(Math.random() * 900 + 100)}`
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
        wordCount: sessionForm.wordCount,
      },
    })
    setShowNewSession(false)
  }

  const togglePause = () => setPaused((prev) => !prev)

  return (
    <section className="flex min-h-[90vh] items-stretch justify-center bg-white p-6">
      <div className="flex w-full max-w-6xl gap-4">
        <div className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <p className="text-sm uppercase tracking-wide text-slate-500">
                Zone de jeu
              </p>
              <span className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                Timer : 00:00
              </span>
              {activeSession && (
                <span className="rounded-md bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
                  Dataset: {activeSession.datasetId} · {activeSession.params.wordCount} mots · {activeSession.params.wordDuration}s/mot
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

          <div className="mt-6 space-y-4">
            <div className="rounded-md bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-slate-500">
                Texte à traduire
              </p>
              <p className="mt-3 text-xl font-bold text-slate-900">
                {textToTranslate}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-md bg-white p-4 shadow-sm">
              <button
                type="button"
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700"
              >
                Passer (skip)
              </button>
              <button
                type="button"
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
              >
                M&apos;aider
              </button>
              <button
                type="button"
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
              >
                Ajouter à une liste
              </button>
            </div>

            <div className="rounded-md bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-slate-500">
                Votre réponse
              </p>
              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                className="mt-3 h-48 w-full resize-none rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none ring-0 transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                placeholder={
                  paused ? 'Session en pause…' : 'Saisissez ici votre traduction.'
                }
                disabled={paused}
              />
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                  disabled={paused || !answer.trim()}
                >
                  Valider
                </button>
              </div>
            </div>
          </div>
        </div>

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
      </div>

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
            <form
              className="mt-4 space-y-4"
              onSubmit={handleCreateSession}
            >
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
              Sessions locales pour l&apos;instant. Ce schéma est prêt à être
              sérialisé vers un backend plus tard.
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
