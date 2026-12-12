/**
 * Real-world international travel compliance rules & destination checklists.
 * Used by both the destination compliance evaluator and downloadable checklists.
 */

export const COUNTRY_COMPLIANCE_RULES = [
  {
    country: 'United States',
    region: 'North America',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 50000,
    recommendedVaccines: ['Routine MMR & Tdap', 'Hepatitis A'],
    requiredVaccinesFromEndemic: [],
    entryNotes: [
      'Passport must generally be valid for at least 6 months beyond your planned period of stay (unless exempt under country-specific agreements).',
      'Carry printed or offline copy of approved visa (B1/B2, F1, H1B, etc.) or ESTA authorization.',
      'Return/onward ticket and proof of accommodation or invitation letter may be inspected at CBP port of entry.',
    ],
  },
  {
    country: 'United Kingdom',
    region: 'Europe',
    passportMinValidityMonths: 3,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 35000,
    recommendedVaccines: ['Routine MMR & Tdap'],
    requiredVaccinesFromEndemic: [],
    entryNotes: [
      'Passport must be valid for the entire duration of stay in the UK (3+ months recommended).',
      'Valid UK eVisa/vignette or Electronic Travel Authorisation (ETA) required depending on nationality.',
      'Carry proof of funds and accommodation details.',
    ],
  },
  {
    country: 'Schengen Area (France / Germany / Italy / Spain)',
    region: 'Europe',
    passportMinValidityMonths: 3,
    visaRequiredDefault: true,
    schengenMember: true,
    maxStayIn180Days: 90,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 33000,
    recommendedVaccines: ['Routine MMR & Tdap'],
    requiredVaccinesFromEndemic: [],
    entryNotes: [
      'Passport must be valid for at least 3 months AFTER planned departure from the Schengen Area and issued within the last 10 years.',
      'Schengen 90/180-day rule: maximum 90 days within any rolling 180-day period.',
      'Travel medical insurance with minimum EUR 30,000 (~USD 33,000) emergency coverage is mandatory for Schengen visa holders.',
    ],
  },
  {
    country: 'Canada',
    region: 'North America',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 50000,
    recommendedVaccines: ['Routine MMR & Tdap'],
    requiredVaccinesFromEndemic: [],
    entryNotes: [
      'Passport must be valid for the duration of stay (6 months recommended).',
      'Valid Visitor Visa (TRV), Study/Work Permit, or eTA required before boarding.',
      'Proof of sufficient funds and ties to home country recommended.',
    ],
  },
  {
    country: 'Australia',
    region: 'Oceania',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 50000,
    recommendedVaccines: ['Routine MMR & Tdap'],
    requiredVaccinesFromEndemic: ['Yellow Fever'],
    entryNotes: [
      'Passport validity of at least 6 months recommended by airlines and border authorities.',
      'All non-citizens require an approved Australian visa (Subclass 600, ETA, eVisitor, etc.) prior to travel.',
      'Yellow Fever vaccination certificate required if arriving within 6 days from a Yellow Fever declared country.',
    ],
  },
  {
    country: 'Japan',
    region: 'Asia',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 40000,
    recommendedVaccines: ['Routine MMR & Tdap', 'Japanese Encephalitis (rural/long stays)'],
    requiredVaccinesFromEndemic: [],
    entryNotes: [
      'Passport must remain valid throughout the entire stay (6 months recommended for transit airlines).',
      'Complete Visit Japan Web customs & immigration QR declaration before arrival.',
      'Confirmed return flight and hotel itinerary may be verified.',
    ],
  },
  {
    country: 'Singapore',
    region: 'Asia',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 30000,
    recommendedVaccines: ['Hepatitis A', 'Typhoid'],
    requiredVaccinesFromEndemic: ['Yellow Fever'],
    entryNotes: [
      'Strict 6-month minimum passport validity rule enforced at Singapore immigration.',
      'Submit SG Arrival Card electronically within 3 days before arrival.',
      'Yellow Fever International Certificate required if arriving from endemic regions.',
    ],
  },
  {
    country: 'United Arab Emirates',
    region: 'Middle East',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 35000,
    recommendedVaccines: ['Hepatitis A', 'Routine MMR & Tdap'],
    requiredVaccinesFromEndemic: [],
    entryNotes: [
      'Passport must have at least 6 months validity from the date of entry into UAE.',
      'Travel health insurance covering UAE is required for tourist visas.',
      'Strict overstay daily fines apply immediately upon visa expiration.',
    ],
  },
  {
    country: 'Thailand',
    region: 'Asia',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 25000,
    recommendedVaccines: ['Hepatitis A', 'Typhoid', 'Hepatitis B'],
    requiredVaccinesFromEndemic: ['Yellow Fever'],
    entryNotes: [
      'Passport must be valid for at least 6 months beyond entry date.',
      'Proof of onward travel and minimum cash/funds (10,000–20,000 THB equivalent) may be requested.',
      'Yellow Fever vaccination certificate mandatory if arriving from endemic countries.',
    ],
  },
  {
    country: 'Brazil',
    region: 'South America',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 30000,
    recommendedVaccines: ['Yellow Fever', 'Hepatitis A', 'Typhoid'],
    requiredVaccinesFromEndemic: ['Yellow Fever'],
    entryNotes: [
      'Passport must be valid for at least 6 months from entry.',
      'Yellow Fever vaccination is strongly recommended across most regions at least 10 days before travel.',
    ],
  },
  {
    country: 'Kenya',
    region: 'Africa',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 35000,
    recommendedVaccines: ['Yellow Fever', 'Hepatitis A', 'Typhoid', 'Polio'],
    requiredVaccinesFromEndemic: ['Yellow Fever'],
    entryNotes: [
      'Kenya Electronic Travel Authorisation (eTA) required before departure.',
      'Passport must be valid for at least 6 months with at least 2 blank pages.',
      'Yellow Fever International Certificate of Vaccination required from endemic countries and strongly advised for all travelers.',
    ],
  },
  {
    country: 'India',
    region: 'Asia',
    passportMinValidityMonths: 6,
    visaRequiredDefault: true,
    schengenMember: false,
    insuranceRecommended: true,
    insuranceMinCoverageUsd: 30000,
    recommendedVaccines: ['Hepatitis A', 'Typhoid', 'Polio'],
    requiredVaccinesFromEndemic: ['Yellow Fever'],
    entryNotes: [
      'Passport must be valid for at least 6 months from arrival with 2 blank pages.',
      'Valid e-Visa, regular visa, or OCI card required.',
      'Yellow Fever certificate mandatory if arriving from Yellow Fever affected areas.',
    ],
  },
];

export function findCountryRule(countryName) {
  const normalized = String(countryName || '').trim().toLowerCase();
  if (!normalized) return null;

  const direct = COUNTRY_COMPLIANCE_RULES.find(
    (r) => r.country.toLowerCase() === normalized
  );
  if (direct) return direct;

  if (
    ['france', 'germany', 'italy', 'spain', 'netherlands', 'portugal', 'switzerland', 'greece', 'austria', 'belgium', 'schengen'].some(
      (c) => normalized.includes(c)
    )
  ) {
    return COUNTRY_COMPLIANCE_RULES.find((r) => r.schengenMember);
  }

  return (
    COUNTRY_COMPLIANCE_RULES.find((r) =>
      r.country.toLowerCase().includes(normalized)
    ) || {
      country: countryName,
      region: 'International',
      passportMinValidityMonths: 6,
      visaRequiredDefault: true,
      schengenMember: false,
      insuranceRecommended: true,
      insuranceMinCoverageUsd: 30000,
      recommendedVaccines: ['Routine Immunizations (MMR, Tdap)'],
      requiredVaccinesFromEndemic: [],
      entryNotes: [
        'Standard international guidance: maintain at least 6 months passport validity beyond your planned return date.',
        'Verify entry visa or eTA requirement with the destination embassy prior to departure.',
        'Carry comprehensive travel medical insurance covering medical evacuation.',
      ],
    }
  );
}
