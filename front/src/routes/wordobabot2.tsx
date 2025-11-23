import { createFileRoute } from '@tanstack/react-router'
import { WordobabotPage } from './wordobabot'

function WordobabotDeuxPage() {
  return <WordobabotPage variant="cartes" />
}

export const Route = createFileRoute('/wordobabot2')({
  component: WordobabotDeuxPage,
})
