import type { ReactNode } from 'react'

export function AuthArt({ children }: { children: ReactNode }) {
  return (
    <div className="auth-wrap">
      <div className="auth-scene" aria-hidden="true">
        <img className="doodle doodle-dairy emoji-pop" src="/emoji/milk.png" alt="" />
        <img className="doodle doodle-chicken emoji-pop" src="/emoji/chicken.png" alt="" />
        <img className="doodle doodle-veg emoji-pop" src="/emoji/vegetables.png" alt="" />
      </div>
      {children}
    </div>
  )
}
