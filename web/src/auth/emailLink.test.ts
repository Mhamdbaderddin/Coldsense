import { describe, expect, it } from 'vitest'
import { readEmailLink } from './emailLink'

describe('readEmailLink', () => {
  it('ignores a normal visit', () => {
    expect(readEmailLink('', '')).toBeNull()
    expect(readEmailLink('', '#/login')).toBeNull()
    expect(readEmailLink('?v=3', '#/place/1?hours=24')).toBeNull()
  })

  it('knows a reset link, even without ?reset=1', () => {
    const hash = '#access_token=a&refresh_token=b&type=recovery'
    expect(readEmailLink('?reset=1', hash)).toEqual({ kind: 'reset', failed: false })
    expect(readEmailLink('', hash)).toEqual({ kind: 'reset', failed: false })
  })

  it('knows a confirmed account', () => {
    expect(readEmailLink('', '#access_token=a&refresh_token=b&type=signup')).toEqual({
      kind: 'confirm',
      failed: false,
    })
  })

  it('knows a link that is old or already used', () => {
    const hash = '#error=access_denied&error_code=otp_expired&sb='
    expect(readEmailLink('?reset=1', hash)).toEqual({ kind: 'reset', failed: true })
    expect(readEmailLink('', hash)).toEqual({ kind: 'confirm', failed: true })
  })
})
