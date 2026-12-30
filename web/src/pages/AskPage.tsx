import { useEffect, useRef, useState, type FormEvent } from 'react'
import { askAi, type ChatTurn } from '../ai/assistant'
import { Page } from '../ui/Page'
import { ErrorMessage, Loading } from '../ui/Status'

const STARTERS = [
  'Which place needs attention first?',
  'Was anything too warm in the last 24 hours?',
  'What should I check when a cold room warms up?',
]

export function AskPage() {
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (turns.length > 0) {
      end.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [turns, working])

  async function send(text: string) {
    const content = text.trim()
    if (!content || working) {
      return
    }
    const next: ChatTurn[] = [...turns, { role: 'user', content }]
    setTurns(next)
    setQuestion('')
    setError('')
    setWorking(true)
    const result = await askAi({ mode: 'ask', messages: next.slice(-8) })
    setWorking(false)
    if (!result.ok) {
      setTurns(turns)
      setQuestion(content)
      setError(result.error)
      return
    }
    setTurns([...next, { role: 'assistant', content: result.text }])
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void send(question)
  }

  return (
    <Page
      title="Ask ColdSense"
      intro="Ask about your places in your own words. Answers come from your readings, ranges and alerts."
    >
      <section className="surface chat">
        {turns.length === 0 && !working ? (
          <div className="segments">
            {STARTERS.map((starter) => (
              <button key={starter} type="button" onClick={() => void send(starter)}>
                {starter}
              </button>
            ))}
          </div>
        ) : null}
        <ul className="chat" aria-live="polite">
          {turns.map((turn, index) => (
            <li key={index} className={turn.role === 'user' ? 'mine' : 'ai-note'}>
              {turn.content}
            </li>
          ))}
        </ul>
        {working ? <Loading text="Reading your data" /> : null}
        <ErrorMessage text={error} />
        <form className="ask-form" onSubmit={handleSubmit}>
          <label>
            Your question
            <textarea
              rows={2}
              maxLength={500}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void send(question)
                }
              }}
            />
          </label>
          <button type="submit" className="button" disabled={working || !question.trim()}>
            Ask
          </button>
        </form>
        <div ref={end} />
      </section>
      <p className="quiet">
        Your question, place names, food and readings go to the AI service. Staff names and emails are not included. AI
        can be wrong: it never sets an alert level, and it cannot tell you food is safe to eat.
      </p>
    </Page>
  )
}
