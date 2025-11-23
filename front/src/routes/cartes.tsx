import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'

type Card = {
  id: string
  title: string
  description: string
}

export const Route = createFileRoute('/cartes')({
  component: CartesPage,
})

function CartesPage() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])

  const initialCards = useMemo<Card[]>(
    () => [
      { id: '1', title: 'Carte 1', description: 'Positionnez-la où vous voulez.' },
      { id: '2', title: 'Carte 2', description: 'Exemple de carte active centrée.' },
      { id: '3', title: 'Carte 3', description: 'Glissez vers la gauche ou la droite.' },
      { id: '4', title: 'Carte 4', description: 'Les cartes sortent de l’écran en scrollant.' },
      { id: '5', title: 'Carte 5', description: 'Plusieurs cartes peuvent être actives.' },
      { id: '6', title: 'Carte 6', description: 'Réglez le nombre visible avec le slider.' },
    ],
    [],
  )

  const [cards, setCards] = useState<Card[]>(initialCards)
  const [visibleCount, setVisibleCount] = useState(3)
  const [currentIndex, setCurrentIndex] = useState(0)

  const cardWidth = useMemo(() => `${(100 / visibleCount).toFixed(3)}%`, [visibleCount])

  const centerCard = (index: number, smooth = true) => {
    const container = containerRef.current
    const card = cardRefs.current[index]
    if (!container || !card) return

    const containerRect = container.getBoundingClientRect()
    const cardRect = card.getBoundingClientRect()
    const offsetLeft = cardRect.left - containerRect.left
    const scrollTarget =
      container.scrollLeft + offsetLeft - (container.clientWidth / 2 - card.clientWidth / 2)

    container.scrollTo({
      left: scrollTarget,
      behavior: smooth ? 'smooth' : 'auto',
    })
  }

  useEffect(() => {
    const clampedIndex = Math.min(Math.max(currentIndex, 0), cards.length - 1)
    setCurrentIndex(clampedIndex)
    centerCard(clampedIndex, false)
  }, [cards.length, currentIndex, visibleCount])

  const scrollByCards = (direction: -1 | 1) => {
    setCurrentIndex((prev) => {
      const next = Math.min(Math.max(prev + direction, 0), cards.length - 1)
      centerCard(next)
      return next
    })
  }

  return (
    <section className="space-y-6 p-4">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-wide text-slate-500">Nouvelle page</p>
        <h1 className="text-3xl font-semibold text-slate-900">Slider horizontal</h1>
        <p className="text-sm text-slate-600">
          Cette page ajoute un header sous le header global, et une zone plein écran où des cartes
          glissent horizontalement. Le nombre de cartes visibles est ajustable.
        </p>
      </header>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <p className="text-sm font-medium text-slate-800">Cartes visibles</p>
          <p className="text-xs text-slate-500">Faites varier la largeur des cartes.</p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
          <input
            type="range"
            min={1}
            max={4}
            value={visibleCount}
            onChange={(event) => setVisibleCount(Number(event.target.value))}
            className="h-2 w-40 cursor-pointer appearance-none rounded-full bg-slate-200 accent-slate-700"
          />
          <span className="inline-flex h-8 min-w-10 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800">
            {visibleCount}
          </span>
        </label>
      </div>

      <div className="relative w-full overflow-hidden rounded-xl bg-transparent text-slate-900">
        <div className="absolute left-0 top-0 h-full w-28 bg-gradient-to-r from-white to-transparent pointer-events-none" />
        <div className="absolute right-0 top-0 h-full w-28 bg-gradient-to-l from-white to-transparent pointer-events-none" />

        <div className="flex items-center justify-between px-6 pt-5">
          <h2 className="text-lg font-semibold text-slate-900">Cartes défilantes</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => scrollByCards(-1)}
              className="rounded-md border border-slate-300 bg-white/80 px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-white active:translate-y-px"
            >
              ◀︎
            </button>
            <button
              type="button"
              onClick={() => scrollByCards(1)}
              className="rounded-md border border-slate-300 bg-white/80 px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-white active:translate-y-px"
            >
              ▶︎
            </button>
          </div>
        </div>

        <div
          ref={containerRef}
          className="mt-4 flex min-h-[440px] snap-x snap-mandatory gap-4 overflow-hidden px-6 pb-10 pt-2"
          style={{ scrollBehavior: 'smooth', scrollPaddingInline: '50%' }}
          onWheel={(event) => event.preventDefault()}
          onTouchMove={(event) => event.preventDefault()}
        >
          {cards.map((card, index) => (
            <div
              key={card.id}
              ref={(el) => {
                cardRefs.current[index] = el
              }}
              className={`snap-center shrink-0 rounded-xl border px-6 py-8 transition-all duration-200 min-h-[320px] ${
                currentIndex === index
                  ? 'border-emerald-400 bg-gradient-to-br from-emerald-100/70 via-white to-white shadow-lg shadow-emerald-300/50'
                  : 'border-slate-200 bg-white/70'
              }`}
              style={{ width: cardWidth }}
              onClick={() => {
                setCurrentIndex(index)
                centerCard(index)
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm uppercase tracking-wide text-slate-500">{card.id}</p>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    currentIndex === index ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {currentIndex === index ? 'Active' : 'Inactive'}
                </span>
              </div>
              <h3 className="mt-3 text-lg font-semibold text-slate-900">{card.title}</h3>
              <p className="mt-2 text-sm text-slate-700">{card.description}</p>
              <div className="mt-4 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentIndex(index)
                    centerCard(index)
                  }}
                  className="text-xs font-semibold text-slate-700 underline-offset-2 hover:underline"
                >
                  Centrer
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
