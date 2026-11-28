import { List, ListLink, Page } from '../ui/kit'

export function Meer() {
  return (
    <Page title="Meer">
      <List>
        <ListLink icon="disk" label="Backup en herstel" sub="Versleuteld bestand naar je cloud" href="/meer/backup" />
        <ListLink icon="file" label="CSV-export" sub="Voorraad, verkopen, bank, inkomsten" href="/meer/export" />
        <ListLink icon="shield" label="Opslag en privacy" sub="Persistente opslag, demodata, versie" href="/meer/opslag" />
      </List>
      <List>
        <ListLink icon="bank" label="Bank en cash" sub="Rekeningen, saldo, CSV-import" href="/bank" />
        <ListLink icon="cash" label="Inkomsten" sub="Per maand en per bron" href="/inkomsten" />
        <ListLink icon="coin" label="Crypto" sub="Portefeuille, winst, koersen" href="/crypto" />
        <ListLink icon="people" label="Netwerk" sub="Connecties en opvolging" href="/netwerk" />
        <ListLink icon="bulb" label="Kennis" sub="Leveranciers, inkoopplekken, skills, ideeën" href="/kennis" />
      </List>
    </Page>
  )
}
