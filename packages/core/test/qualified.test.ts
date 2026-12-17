import { describe, expect, it } from 'vitest'
import { createGuard } from '../src/guard.js'
import { definePolicy } from '../src/policy.js'
import type { AuditRecord, Candidate, Detector, EntityRule } from '../src/types.js'

type ScanEvent = Extract<AuditRecord, { type: 'scan' }>

const guardWith = (entities: Record<string, EntityRule>, detectors?: Detector[]) => {
  const events: AuditRecord[] = []
  const guard = createGuard({
    policy: definePolicy({ entitySet: '0.1', entities }),
    onAudit: (e) => events.push(e),
    ...(detectors === undefined ? {} : { detectors }),
  })
  const run = (text: string) => {
    const r = guard.processSync(text, { boundary: 'inbound' })
    const scan = events.filter((e): e is ScanEvent => e.type === 'scan').at(-1)
    return { ...r, scan }
  }
  return run
}

describe('a denied or supposed mention, with no rule for it: as before', () => {
  const run = guardWith({ HEALTH: { action: 'redact' } })

  it('is not hidden, and is counted below the threshold', () => {
    const r = run('ผมไม่ได้เป็นเบาหวาน')
    expect(r.text).toBe('ผมไม่ได้เป็นเบาหวาน')
    expect(r.findings).toEqual([])
    expect(r.scan?.belowThreshold).toEqual({ HEALTH: 1 })
  })

  it('an affirmed one beside it is still hidden', () => {
    expect(run('ผมไม่ได้เป็นเบาหวานแต่เป็นความดัน').text).toBe('ผมไม่ได้เป็นเบาหวานแต่เป็น[ข้อมูลสุขภาพ]')
  })
})

describe('negated and hypothetical rules', () => {
  const run = guardWith({
    HEALTH: { action: 'redact', negated: 'flag', hypothetical: 'ignore' },
    RELIGION: { action: 'flag', negated: 'redact' },
  })

  it('flag: the text is left, the finding says negated', () => {
    const r = run('ผมไม่ได้เป็นเบาหวาน')
    expect(r.text).toBe('ผมไม่ได้เป็นเบาหวาน')
    expect(r.findings).toMatchObject([
      { entity: 'HEALTH', action: 'flag', qualifier: 'negated', confidence: 0.6 },
    ])
    expect(r.scan?.findings[0]?.qualifier).toBe('negated')
    expect(r.scan?.belowThreshold).toBeUndefined()
  })

  it('ignore: dropped, and not counted', () => {
    // A question as well ("…ไหม") is weaker than 0.6, and left to the threshold.
    const r = run('ถ้าผมเป็นเบาหวานต้องทำยังไง')
    expect(r.findings).toEqual([])
    expect(r.scan?.belowThreshold).toBeUndefined()
  })

  it('redact: a denial hidden more than the affirmed rule hides it', () => {
    expect(run('ผมไม่ได้นับถือศาสนาอิสลาม').findings).toMatchObject([
      { entity: 'RELIGION', action: 'redact', qualifier: 'negated' },
    ])
  })

  it('an affirmed mention keeps the main action and has no qualifier', () => {
    const r = run('แม่เป็นเบาหวานค่ะ')
    expect(r.text).toBe('แม่เป็น[ข้อมูลสุขภาพ]ค่ะ')
    expect(r.findings[0]?.qualifier).toBeUndefined()
  })
})

describe('only a reading sure of the words', () => {
  // A scripted detector: the same denial at 0.6 and at 0.55.
  const at = (confidence: number): Detector => ({
    id: 'scripted',
    entities: ['HEALTH'],
    detect: (): Candidate[] => [
      {
        entity: 'HEALTH',
        start: 0,
        end: 4,
        confidence,
        detector: 'scripted',
        qualifier: 'negated',
      },
    ],
  })

  it('0.6 is acted on', () => {
    const run = guardWith({ HEALTH: { action: 'redact', negated: 'redact' } }, [at(0.6)])
    expect(run('abcd').text).toBe('[ข้อมูลสุขภาพ]')
  })

  it('under 0.6 is still weak, and goes to the threshold', () => {
    const run = guardWith({ HEALTH: { action: 'redact', negated: 'redact' } }, [at(0.55)])
    const r = run('abcd')
    expect(r.text).toBe('abcd')
    expect(r.scan?.belowThreshold).toEqual({ HEALTH: 1 })
  })

  it('a lowered minConfidence acts on it with the main action, and says why', () => {
    const run = guardWith({ HEALTH: { action: 'redact', minConfidence: 0.5 } }, [at(0.55)])
    expect(run('abcd').findings).toMatchObject([{ action: 'redact', qualifier: 'negated' }])
  })
})

describe('definePolicy', () => {
  const load =
    (rule: unknown, entity = 'HEALTH') =>
    () =>
      definePolicy({ entitySet: '0.1', entities: { [entity]: rule as EntityRule } })

  it('accepts the three actions on every section 26 type', () => {
    for (const entity of ['HEALTH', 'RELIGION', 'ETHNICITY', 'DISABILITY'])
      for (const action of ['redact', 'flag', 'ignore'])
        expect(
          load({ action: 'redact', negated: action, hypothetical: action }, entity),
        ).not.toThrow()
  })

  it('refuses another action', () => {
    expect(load({ action: 'redact', negated: 'tokenise' })).toThrow(/entities\.HEALTH\.negated/)
    expect(load({ action: 'redact', hypothetical: 'block' })).toThrow(/hypothetical/)
  })

  it('refuses them on anything but section 26', () => {
    expect(load({ action: 'redact', negated: 'flag' }, 'PHONE')).toThrow(/entities\.PHONE\.negated/)
  })

  it('puts them in the policy hash', () => {
    const hash = (rule: EntityRule) =>
      definePolicy({ entitySet: '0.1', entities: { HEALTH: rule } }).hash
    expect(hash({ action: 'redact', negated: 'flag' })).not.toBe(hash({ action: 'redact' }))
  })
})
