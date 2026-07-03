import { SearchForm } from './search-form'

export default function SearchPage() {
  return (
    <main className="flex flex-col gap-4 px-6 pt-4">
      <h1 className="font-serif text-[32px] text-primary">Search</h1>
      <SearchForm />
    </main>
  )
}
