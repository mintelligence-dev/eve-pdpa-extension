import { describe, expect, it } from 'vitest'
import { bankAccountDetector } from '../src/detectors/bank-account.js'
import { dateOfBirthDetector } from '../src/detectors/date-of-birth.js'
import { licensePlateDetector } from '../src/detectors/license-plate.js'
import { normalise } from '../src/normalise.js'
import type { Candidate, DetectContext, Detector } from '../src/types.js'

// Demo test report, 22 Dec, issue 19: cues as people misspell them.

const CTX: DetectContext = { sessionId: 'test', boundary: 'inbound' }

function hidden(detector: Detector, text: string): string[] {
  const n = normalise(text)
  return (detector.detect(n, CTX) as Candidate[])
    .filter((c) => c.confidence >= 0.95)
    .map((c) => n.text.slice(c.start, c.end))
}

describe('misspelt cues', () => {
  it('บันชี, banchee and bunchee name an account', () => {
    expect(hidden(bankAccountDetector, 'เลขบันชี 123-4-56789-0')).toEqual(['123-4-56789-0'])
    expect(hidden(bankAccountDetector, 'lek banchee 123-4-56789-0')).toEqual(['123-4-56789-0'])
    expect(hidden(bankAccountDetector, 'lek bunchee 1234567890')).toEqual(['1234567890'])
  })

  it('วันเกิก names a birth date', () => {
    expect(hidden(dateOfBirthDetector, 'วันเกิก 12/05/2530')).toEqual(['12/05/2530'])
  })

  it('ทะเบีญ names a plate', () => {
    expect(hidden(licensePlateDetector, 'ทะเบีญ กข 1234')).toEqual(['กข 1234'])
  })
})

describe('round 3: วันเกิก of a shop', () => {
  it('is not a birth date', () => {
    expect(hidden(dateOfBirthDetector, 'วันเกิกร้านปีนี้ 25/12/2568 มีโปรไหมคะ')).toEqual([])
  })
})
