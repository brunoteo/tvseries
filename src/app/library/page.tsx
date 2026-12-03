import { LibraryView } from './library-view'
import { listShows } from '@/lib/library/list-shows'
import { createClient } from '@/lib/supabase/server'

export default async function LibraryPage() {
  const supabase = await createClient()
  const items = await listShows(supabase)

  return (
    <main className="page flex flex-col gap-4">
      <h1 className="font-serif text-4xl">Library</h1>
      <LibraryView items={items} />
    </main>
  )
}
