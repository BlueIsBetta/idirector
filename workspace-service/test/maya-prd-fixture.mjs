export function validMayaPrd(overrides = {}) {
  return {
    executiveSummaryAndIcp: 'Tip Calculator helps diners split a restaurant bill. ICP: US adults paying a shared check on a phone.',
    scopeLockTable: {
      P0: ['Enter bill amount', 'Choose tip percent', 'Split by whole people'],
      P1: ['Round up per person'],
      Icebox: ['Save favorite tip presets'],
    },
    userFlowsAndStateMachine: {
      states: ['empty', 'editing', 'calculated', 'split-error'],
      transitions: [
        { from: 'empty', to: 'editing', trigger: 'billAmount input' },
        { from: 'editing', to: 'calculated', trigger: 'calculateTip button' },
        { from: 'editing', to: 'split-error', trigger: 'splitCount is not a whole number >= 1' },
      ],
    },
    functionalRequirements: [
      { id: 'FR-1', requirement: 'Compute tip from billAmount and tipPercent.', acceptance: 'Pass: $100 bill at 18% shows $18.00 tip. Fail: tip is blank or uses string concatenation.' },
      { id: 'FR-2', requirement: 'Reject a non-integer splitCount.', acceptance: 'Given splitCount 2.5 When the diner calculates Then splitHint shows a whole-number error and no per-person total is written.' },
    ],
    dataModelAndPersistence: {
      persistence: 'localStorage key tip-calculator-session',
      entities: [
        {
          name: 'TipSession',
          fields: [
            { name: 'billAmount', type: 'number' },
            { name: 'tipPercent', type: 'number' },
            { name: 'taxPercent', type: 'number' },
            { name: 'splitCount', type: 'integer' },
          ],
        },
      ],
    },
    apiIntegrationAndAuthContracts: {
      authBoundary: 'No remote API and no user accounts. All reads and writes stay in the browser.',
      endpoints: [
        { name: 'localStorage.getItem', request: '{ key: "tip-calculator-session" }', response: '{ billAmount, tipPercent, taxPercent, splitCount } | null' },
      ],
    },
    screenAndControlInventory: [
      { screen: 'Calculator', controls: ['billAmount input', 'tipPercent input', 'taxPercent input', 'splitCount input', 'calculateTip button'] },
    ],
    securityPrivacyPlatformCompliance: 'No PII leaves the device. Number inputs use min=0. Viewport supports 390px and 1024px.',
    qaAndVerificationMatrix: [
      { id: 'QA-1', case: 'Bill 100, tip 18, tax 0, split 2', expected: 'Each person owes $59.00' },
      { id: 'QA-2', case: 'splitCount 0', expected: 'splitHint shows Enter a whole number of people, 1 or more.' },
    ],
    orderedEngineeringTicketsAndDoD: {
      tickets: ['T1 tip math', 'T2 whole-number split guard', 'T3 localStorage restore'],
      definitionOfDone: 'Devon mustWork bill/tip/split pass on 390px and 1024px with no dead controls.',
    },
    ...overrides,
  };
}

export function validMayaSpec(overrides = {}) {
  const { prd, ...rest } = overrides;
  return {
    title: 'Tip Calculator',
    archetype: 'calculator',
    medium: '2d',
    screens: ['Calculator'],
    flows: ['Enter bill, tip, tax and split, then read the per-person total'],
    dataModel: [{ name: 'TipSession', fields: ['billAmount:number', 'tipPercent:number', 'splitCount:integer'] }],
    seedData: ['billAmount 86.40', 'tipPercent 18', 'splitCount 2'],
    mustWork: ['bill', 'tip', 'split'],
    prd: validMayaPrd(prd || {}),
    ...rest,
  };
}
