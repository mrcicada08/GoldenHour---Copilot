import type { RequiredCapabilities, StabilizationStep, TriageInputs, TriageLevel, TriageResult } from '../types';

export interface BinaryCheckQuestion {
  key: keyof TriageInputs;
  stepNumber: number;
  question: string;
  prompt: string;
  yesLabel: string;
  noLabel: string;
  /** Which answer indicates danger so button styling emphasizes clinical urgency without tricking the user */
  dangerAnswer: boolean;
}

export const TRIAGE_QUESTIONS: BinaryCheckQuestion[] = [
  {
    key: 'conscious',
    stepNumber: 1,
    question: 'Is the victim conscious?',
    prompt: 'Tap shoulders firmly and shout. Do they open eyes or speak clearly?',
    yesLabel: 'YES — Awake',
    noLabel: 'NO — Unresponsive',
    dangerAnswer: false,
  },
  {
    key: 'breathing',
    stepNumber: 2,
    question: 'Breathing normally?',
    prompt: 'Watch chest for 5 seconds. Steady breathing without gasping or gurgling?',
    yesLabel: 'YES — Normal',
    noLabel: 'NO — Gasping / None',
    dangerAnswer: false,
  },
  {
    key: 'severeBleeding',
    stepNumber: 3,
    question: 'Severe bleeding?',
    prompt: 'Spurting blood, expanding pool on road, or soaking rapidly through clothing?',
    yesLabel: 'YES — Heavy Bleed',
    noLabel: 'NO — Minor / None',
    dangerAnswer: true,
  },
  {
    key: 'headNeckInjury',
    stepNumber: 4,
    question: 'Suspected head or neck injury?',
    prompt: 'Cracked helmet, scalp wound, neck pain, vomiting, confusion, or high-speed ejection?',
    yesLabel: 'YES — Head / Neck',
    noLabel: 'NO — None Seen',
    dangerAnswer: true,
  },
  {
    key: 'trapped',
    stepNumber: 5,
    question: 'Trapped or pinned?',
    prompt: 'Pinned under a vehicle, crushed inside cabin, or unable to be freed safely?',
    yesLabel: 'YES — Trapped',
    noLabel: 'NO — Free / Clear',
    dangerAnswer: true,
  },
];

export function evaluateStartTriage(inputs: TriageInputs): TriageResult {
  const values = Object.values(inputs);
  const answeredCount = values.filter((v) => v !== null).length;
  const isComplete = answeredCount === 5;

  const unconscious = inputs.conscious === false;
  const abnormalBreathing = inputs.breathing === false;
  const bleeding = inputs.severeBleeding === true;
  const headNeck = inputs.headNeckInjury === true;
  const trapped = inputs.trapped === true;

  // Deterministic START Triage Level assignment
  let level: TriageLevel = 'GREEN';
  let title = 'GREEN · Minor Trauma';
  let subtitle = 'Walking wounded / stable vitals — rapid evaluation at nearest 24x7 facility.';
  let rationale = 'Victim is alert, breathing normally, without severe hemorrhage, head/neck compromise, or entrapment.';

  if (abnormalBreathing || unconscious || bleeding || (headNeck && trapped)) {
    level = 'RED';
    title = 'RED · Immediate Life-Threat';
    subtitle = 'Critical Golden Hour priority — bypass basic clinics; route directly to trauma-capable hospital.';
    const triggers: string[] = [];
    if (abnormalBreathing) triggers.push('airway/breathing compromise');
    if (unconscious) triggers.push('unresponsive mental status');
    if (bleeding) triggers.push('severe hemorrhage');
    if (headNeck && trapped) triggers.push('head/neck polytrauma with entrapment');
    rationale = `Immediate START Red escalation triggered by ${triggers.join(', ')}.`;
  } else if (headNeck || trapped) {
    level = 'YELLOW';
    title = 'YELLOW · Urgent Trauma';
    subtitle = 'Stable airway now, but high risk of deterioration — requires CT / surgical trauma readiness.';
    const triggers: string[] = [];
    if (headNeck) triggers.push('suspected head/cervical spine injury');
    if (trapped) triggers.push('crush/entrapment injury');
    rationale = `Urgent START Yellow assigned due to ${triggers.join(' and ')}; basic roadside clinics lack required imaging/surgical cover.`;
  }

  // Deterministic hospital capability profile mapping
  const required: RequiredCapabilities = {
    ct: headNeck || unconscious,
    bloodBank: bleeding || trapped || (unconscious && abnormalBreathing),
    icu: level === 'RED' || headNeck || trapped,
    orthoNeuro: headNeck || trapped || unconscious,
    open24x7: true,
    minTraumaLevel: level === 'RED' ? 1 : level === 'YELLOW' ? 2 : 3,
  };

  // Concise, clinically grounded immediate bystander instructions (2-4 priority actions)
  const instructions: StabilizationStep[] = [];

  if (abnormalBreathing) {
    instructions.push({
      id: 'inst-airway',
      priority: 'CRITICAL',
      title: 'Open Airway & Start Hands-Only CPR',
      action: headNeck
        ? 'Keep neck straight; gently lift jaw forward (jaw-thrust) without tilting head back. Clear visible mouth obstruction. If still not breathing, push hard & fast center of chest (100–120/min).'
        : 'Tilt head slightly back, lift chin, and check mouth for visible blockage. If not breathing normally, start hard, fast chest compressions at center of chest (100–120/min).',
      caution: headNeck ? 'Remove helmet ONLY if visor/strap blocks airway access and another person holds neck still.' : undefined,
    });
  }

  if (bleeding) {
    instructions.push({
      id: 'inst-bleed',
      priority: 'CRITICAL',
      title: 'Apply Firm Direct Pressure',
      action: 'Press a clean cloth, dupatta, or sterile gauze directly onto the bleeding wound with strong, steady two-hand pressure until paramedics arrive.',
      caution: 'Do not lift or remove blood-soaked cloth — stack fresh cloth firmly on top.',
    });
  }

  if (headNeck) {
    instructions.push({
      id: 'inst-cspine',
      priority: level === 'RED' ? 'CRITICAL' : 'URGENT',
      title: 'Immobilize Head & Keep Helmet On',
      action: 'Hold the head gently in line with the spine using both hands or rolled jackets on either side. Ask the victim not to nod or turn.',
      caution: 'Do NOT remove a motorcycle helmet unless the victim is not breathing and the helmet blocks the airway.',
    });
  }

  if (unconscious && !abnormalBreathing) {
    instructions.push({
      id: 'inst-unconscious',
      priority: 'CRITICAL',
      title: 'Protect Airway & Monitor Every 30 Seconds',
      action: headNeck
        ? 'Keep victim flat with head/neck held neutral; turn head only as a single log-roll with 2 helpers if vomiting occurs.'
        : 'Gently roll victim onto their side (recovery position) with chin tilted slightly up so tongue or vomit cannot block breathing.',
      caution: 'Re-check chest rise continuously; if breathing stops, begin chest compressions immediately.',
    });
  }

  if (trapped) {
    instructions.push({
      id: 'inst-trapped',
      priority: 'URGENT',
      title: 'Secure Scene & Request 108/Fire Extrication',
      action: 'Turn off vehicle ignition, engage hazard lights, and place warning triangles or helpers with phone torches 50m upstream of highway traffic.',
      caution: 'Do NOT forcefully yank a pinned limb or torso — sudden release can trigger severe internal bleeding or spinal tear.',
    });
  }

  if (instructions.length === 0) {
    instructions.push(
      {
        id: 'inst-scene',
        priority: 'STANDARD',
        title: 'Move to Safe Roadside Shoulder',
        action: 'Guide the victim clear of active highway lanes behind the crash barrier and keep them seated calmly.',
      },
      {
        id: 'inst-monitor',
        priority: 'STANDARD',
        title: 'Clean Minor Wounds & Watch for Delayed Shock',
        action: 'Cover scrapes with clean dry cloth. Watch for delayed dizziness, vomiting, pale skin, or worsening drowsiness over the next 20 minutes.',
      }
    );
  } else if (instructions.length < 3 && !trapped) {
    instructions.push({
      id: 'inst-traffic',
      priority: 'STANDARD',
      title: 'Shield Crash Zone from Highway Traffic',
      action: 'Switch on vehicle hazard lights and station a bystander 50m back waving a phone flashlight so oncoming trucks slow down.',
    });
  }

  const doNotList: string[] = [
    'Do NOT give water, juice, or food (causes choking/aspiration and delays emergency surgery).',
    headNeck || unconscious
      ? 'Do NOT remove the helmet or lift the victim by arms/legs into an auto-rickshaw without spinal support.'
      : 'Do NOT leave the victim unattended even if they say they feel fine — internal shock can appear suddenly.',
  ];
  if (bleeding) {
    doNotList.push('Do NOT tie thin wire/rope tourniquets or apply mud/turmeric/powder onto open wounds.');
  }

  const erPrepFlags: string[] = [];
  if (required.bloodBank) erPrepFlags.push('Blood Bank / O-Neg Standby');
  if (required.ct) erPrepFlags.push('Stat CT Head & C-Spine');
  if (required.icu) erPrepFlags.push('Trauma Bay / ICU Bed');
  if (required.orthoNeuro) erPrepFlags.push('Neuro / Ortho Surgical Call');
  if (trapped) erPrepFlags.push('Fire Extrication / Crush Protocol');
  if (erPrepFlags.length === 0) erPrepFlags.push('Standard Minor Casualty Intake');

  const injuryCodes: string[] = [];
  if (unconscious) injuryCodes.push('UNCONSCIOUS');
  if (abnormalBreathing) injuryCodes.push('AIRWAY_BREATH_FAIL');
  if (bleeding) injuryCodes.push('SEVERE_BLEED');
  if (headNeck) injuryCodes.push('HEAD_NECK_SPINE');
  if (trapped) injuryCodes.push('TRAPPED_EXTRICATION');
  if (injuryCodes.length === 0) injuryCodes.push('MINOR_STABLE');

  return {
    isComplete,
    answeredCount,
    level,
    title,
    subtitle,
    rationale,
    required,
    instructions: instructions.slice(0, 4),
    doNotList,
    erPrepFlags,
    injuryCodes,
  };
}
