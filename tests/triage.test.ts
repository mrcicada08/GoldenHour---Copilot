import { describe, expect, it } from 'vitest';
import { evaluateStartTriage } from '../src/engine/triageEngine';
import type { TriageInputs } from '../src/types';

const calm: TriageInputs = {
  conscious: true,
  breathing: true,
  severeBleeding: false,
  headNeckInjury: false,
  trapped: false,
};
const t = (over: Partial<TriageInputs>) => evaluateStartTriage({ ...calm, ...over });

describe('triage tiers', () => {
  it('alert, breathing, no red flags -> GREEN', () => {
    expect(t({}).level).toBe('GREEN');
  });

  it.each([
    ['unresponsive', { conscious: false }],
    ['abnormal breathing', { breathing: false }],
    ['severe bleeding', { severeBleeding: true }],
    ['head/neck + trapped', { headNeckInjury: true, trapped: true }],
  ] as const)('%s -> RED', (_label, over) => {
    expect(t(over).level).toBe('RED');
  });

  it.each([
    ['head/neck only', { headNeckInjury: true }],
    ['trapped only', { trapped: true }],
  ] as const)('%s -> YELLOW', (_label, over) => {
    expect(t(over).level).toBe('YELLOW');
  });

  it('is not complete until all 5 checks are answered', () => {
    const partial = evaluateStartTriage({ ...calm, trapped: null });
    expect(partial.isComplete).toBe(false);
    expect(partial.answeredCount).toBe(4);
  });
});

describe('required hospital capabilities', () => {
  it('head/neck injury needs CT and neuro/ortho', () => {
    const r = t({ headNeckInjury: true }).required;
    expect(r.ct).toBe(true);
    expect(r.orthoNeuro).toBe(true);
  });

  it('severe bleeding needs a blood bank and ICU', () => {
    const r = t({ severeBleeding: true }).required;
    expect(r.bloodBank).toBe(true);
    expect(r.icu).toBe(true);
  });

  it('entrapment asks for a blood bank even without visible bleeding (crush risk)', () => {
    expect(t({ trapped: true }).required.bloodBank).toBe(true);
  });

  it('GREEN cases need none of CT / blood bank / ICU', () => {
    const r = t({}).required;
    expect([r.ct, r.bloodBank, r.icu, r.orthoNeuro]).toEqual([false, false, false, false]);
  });
});

describe('bystander instructions', () => {
  it('never more than 4 instructions on screen', () => {
    const all = evaluateStartTriage({
      conscious: false,
      breathing: false,
      severeBleeding: true,
      headNeckInjury: true,
      trapped: true,
    });
    expect(all.instructions.length).toBeLessThanOrEqual(4);
  });

  it('head/neck injury always warns against helmet removal', () => {
    const text = JSON.stringify(t({ headNeckInjury: true }));
    expect(text).toMatch(/helmet/i);
  });

  it('breathing failure with neck injury uses jaw-thrust, not head tilt', () => {
    const airway = t({ breathing: false, headNeckInjury: true }).instructions.find((i) => i.id === 'inst-airway');
    expect(airway?.action).toMatch(/jaw-thrust/i);
  });

  it('always tells bystanders not to give food or water', () => {
    expect(t({}).doNotList.join(' ')).toMatch(/water/i);
  });
});
