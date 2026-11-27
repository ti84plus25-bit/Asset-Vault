import { Empty, Page } from '../ui/kit'

export function Voorraad() {
  return (
    <Page title="Voorraad">
      <Empty icon="box" title="Voorraad komt in fase b" text="Items met foto, aankoopprijs en status, en snel invoeren in minder dan 20 seconden." />
    </Page>
  )
}

export function Verkoop() {
  return (
    <Page title="Verkoop">
      <Empty icon="tag" title="Verkoop komt in fase b" text="Listings per platform, verkoop registreren, netto winst, marge en ROI." />
    </Page>
  )
}

export function NotFound() {
  return (
    <Page title="Niet gevonden" back="/dashboard">
      <Empty icon="info" title="Deze pagina bestaat niet" text="Gebruik de navigatie onderaan." />
    </Page>
  )
}
