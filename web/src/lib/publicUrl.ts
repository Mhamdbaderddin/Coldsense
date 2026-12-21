/** Public folder asset path that works with Vite base (/, ./, or /Coldsense/). */
export function publicUrl(path: string): string {
  const clean = path.replace(/^\/+/, '')
  const base = import.meta.env.BASE_URL || '/'
  return `${base}${clean}`
}
