import { Empty, Page } from '../ui/kit'

export function NotFound() {
  return (
    <Page title="Niet gevonden" back="/dashboard">
      <Empty icon="info" title="Deze pagina bestaat niet" text="Gebruik de navigatie onderaan." />
    </Page>
  )
}
