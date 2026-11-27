import { List, ListLink, Page } from '../ui/kit'

export function Meer() {
  return (
    <Page title="Meer">
      <List>
        <ListLink icon="disk" label="Backup en herstel" sub="Versleuteld bestand naar je cloud" href="/meer/backup" />
        <ListLink icon="file" label="CSV-export" sub="Voorraad, verkopen, listings" href="/meer/export" />
        <ListLink icon="shield" label="Opslag en privacy" sub="Persistente opslag, demodata, versie" href="/meer/opslag" />
      </List>
      <List>
        <ListLink icon="bank" label="Bank en cash" sub="Komt in fase c" disabled />
        <ListLink icon="cash" label="Inkomsten" sub="Komt in fase c" disabled />
        <ListLink icon="coin" label="Crypto" sub="Komt in fase d" disabled />
        <ListLink icon="people" label="Netwerk" sub="Komt in fase f" disabled />
        <ListLink icon="bulb" label="Kennis" sub="Komt in fase f" disabled />
      </List>
    </Page>
  )
}
