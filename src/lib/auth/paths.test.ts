import { describe, it, expect } from 'vitest'
import { isPublicPath } from '@/lib/auth/paths'

describe('isPublicPath', () => {
  it('treats the login page as public', () => {
    expect(isPublicPath('/login')).toBe(true)
  })

  it('treats paths nested under a public prefix as public', () => {
    expect(isPublicPath('/login/reset')).toBe(true)
    expect(isPublicPath('/auth/callback')).toBe(true)
  })

  it('treats the app root and library as protected', () => {
    expect(isPublicPath('/')).toBe(false)
    expect(isPublicPath('/library')).toBe(false)
    expect(isPublicPath('/show/1399')).toBe(false)
  })

  it('does not treat a lookalike prefix as public', () => {
    expect(isPublicPath('/loginsomething')).toBe(false)
    expect(isPublicPath('/authorize')).toBe(false)
  })

  it('treats the manifest.webmanifest endpoint as public', () => {
    expect(isPublicPath('/manifest.webmanifest')).toBe(true)
  })

  it('does not treat manifest lookalikes as public', () => {
    expect(isPublicPath('/manifest.webmanifest.evil')).toBe(false)
    expect(isPublicPath('/manifest.webmanifest/extra')).toBe(false)
  })

  it('treats the offline fallback and its service worker as public', () => {
    expect(isPublicPath('/sw.js')).toBe(true)
    expect(isPublicPath('/offline.html')).toBe(true)
    expect(isPublicPath('/sw.js/extra')).toBe(false)
  })
})
