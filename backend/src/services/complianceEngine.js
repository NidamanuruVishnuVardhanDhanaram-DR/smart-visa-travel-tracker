import { findCountryRule } from '../utils/complianceRules.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function toUtcMidnight(dateInput) {
  if (!dateInput) return null;
  if (dateInput instanceof Date) {
    return new Date(Date.UTC(dateInput.getUTCFullYear(), dateInput.getUTCMonth(), dateInput.getUTCDate()));
  }
  const str = String(dateInput).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

export function daysBetween(fromDate, toDate) {
  const a = toUtcMidnight(fromDate);
  const b = toUtcMidnight(toDate);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

export function addMonthsUtc(dateInput, months) {
  const d = toUtcMidnight(dateInput);
  if (!d) return null;
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate()));
  return target;
}

export function formatIsoDate(dateInput) {
  const d = toUtcMidnight(dateInput);
  if (!d) return '';
  return d.toISOString().slice(0, 10);
}

/**
 * Computes real-time validity status for a document relative to `referenceDate`.
 */
export function evaluateDocumentExpiry(doc, referenceDate = new Date()) {
  if (!doc.expiry_date) {
    return {
      daysRemaining: null,
      validityStatus: 'valid',
      urgencyLevel: 'none',
      statusLabel: 'No Expiry Set',
    };
  }

  const daysRemaining = daysBetween(referenceDate, doc.expiry_date);
  if (daysRemaining === null) {
    return {
      daysRemaining: null,
      validityStatus: 'valid',
      urgencyLevel: 'none',
      statusLabel: 'Unknown Date',
    };
  }

  if (daysRemaining < 0) {
    return {
      daysRemaining,
      validityStatus: 'expired',
      urgencyLevel: 'critical',
      statusLabel: `Expired ${Math.abs(daysRemaining)}d ago`,
    };
  }
  if (daysRemaining <= 30) {
    return {
      daysRemaining,
      validityStatus: 'critical',
      urgencyLevel: 'high',
      statusLabel: `Expires in ${daysRemaining}d`,
    };
  }
  if (daysRemaining <= 90) {
    return {
      daysRemaining,
      validityStatus: 'expiring_soon',
      urgencyLevel: 'medium',
      statusLabel: `Expires in ${daysRemaining}d`,
    };
  }
  if (doc.doc_type === 'passport' && daysRemaining <= 183) {
    return {
      daysRemaining,
      validityStatus: 'six_month_warning',
      urgencyLevel: 'medium',
      statusLabel: `${daysRemaining}d left (<6 mo rule)`,
    };
  }

  return {
    daysRemaining,
    validityStatus: 'valid',
    urgencyLevel: 'none',
    statusLabel: `Valid (${daysRemaining}d)`,
  };
}

/**
 * Evaluates active/planned trips against linked visas and max-stay limits to detect overstay risk.
 */
export function evaluateTripOverstay(trip, linkedVisa, referenceDate = new Date()) {
  const today = toUtcMidnight(referenceDate);
  const entry = toUtcMidnight(trip.entry_date);
  if (!entry) return { risk: 'none', reason: '', daysUntilLimit: null };

  const plannedOrCurrentEnd = trip.exit_date ? toUtcMidnight(trip.exit_date) : today;
  const daysInCountry = daysBetween(entry, plannedOrCurrentEnd) + 1;

  const warnings = [];
  let minDaysRemaining = null;

  if (linkedVisa && linkedVisa.expiry_date) {
    const visaDaysLeft = daysBetween(today, linkedVisa.expiry_date);
    if (minDaysRemaining === null || visaDaysLeft < minDaysRemaining) {
      minDaysRemaining = visaDaysLeft;
    }
    if (trip.trip_status === 'active' && visaDaysLeft < 0) {
      warnings.push(`Active stay exceeds visa validity (${linkedVisa.expiry_date}) by ${Math.abs(visaDaysLeft)} day(s).`);
    } else if (trip.exit_date && toUtcMidnight(trip.exit_date) > toUtcMidnight(linkedVisa.expiry_date)) {
      warnings.push(`Planned exit (${trip.exit_date}) is after visa expiration (${linkedVisa.expiry_date}).`);
    } else if (trip.trip_status === 'active' && visaDaysLeft <= 14) {
      warnings.push(`Visa expires in ${visaDaysLeft} day(s) during active stay.`);
    }
  }

  if (linkedVisa && linkedVisa.max_stay_days && Number(linkedVisa.max_stay_days) > 0) {
    const stayLimit = Number(linkedVisa.max_stay_days);
    const remainingAllowed = stayLimit - daysInCountry;
    if (minDaysRemaining === null || remainingAllowed < minDaysRemaining) {
      minDaysRemaining = remainingAllowed;
    }
    if (remainingAllowed < 0) {
      warnings.push(`Stay duration (${daysInCountry}d) exceeds visa max stay limit (${stayLimit}d).`);
    } else if (trip.trip_status === 'active' && remainingAllowed <= 10) {
      warnings.push(`Only ${remainingAllowed} day(s) remaining before ${stayLimit}-day max stay limit.`);
    }
  }

  let risk = 'none';
  if (warnings.length > 0) {
    risk = minDaysRemaining !== null && minDaysRemaining < 0 ? 'overstay_breach' : 'overstay_warning';
  }

  return {
    risk,
    daysInCountry: Math.max(1, daysInCountry),
    daysUntilLimit: minDaysRemaining,
    warnings,
  };
}

/**
 * Evaluates a user's stored documents against a destination country and travel window.
 */
export function evaluateDestinationCompliance({
  destinationCountry,
  entryDate,
  exitDate,
  documents = [],
  trips = [],
  referenceDate = new Date(),
}) {
  const rule = findCountryRule(destinationCountry);
  const effectiveEntry = entryDate || formatIsoDate(referenceDate);
  const effectiveExit = exitDate || effectiveEntry;

  const activeDocs = documents.filter((d) => d.status === 'active');
  const passports = activeDocs.filter((d) => d.doc_type === 'passport');
  const visas = activeDocs.filter((d) => d.doc_type === 'visa');
  const insurances = activeDocs.filter((d) => d.doc_type === 'insurance');
  const vaccinations = activeDocs.filter((d) => d.doc_type === 'vaccination');

  const checklist = [];

  // 1. Passport check (including N-month validity beyond exit date)
  const requiredMinDate = addMonthsUtc(effectiveExit, rule.passportMinValidityMonths);
  const validPassport = passports.find((p) => {
    const exp = toUtcMidnight(p.expiry_date);
    return exp && requiredMinDate && exp >= requiredMinDate;
  });
  const anyUnexpiredPassport = passports.find((p) => {
    const exp = toUtcMidnight(p.expiry_date);
    return exp && exp >= toUtcMidnight(effectiveExit);
  });

  if (validPassport) {
    checklist.push({
      id: 'passport',
      category: 'Passport',
      required: true,
      status: 'met',
      title: `Passport valid ${rule.passportMinValidityMonths}+ months beyond exit`,
      detail: `Matched ${validPassport.title} (${validPassport.country}) expiring ${validPassport.expiry_date}.`,
    });
  } else if (anyUnexpiredPassport) {
    checklist.push({
      id: 'passport',
      category: 'Passport',
      required: true,
      status: 'warning',
      title: `Passport fails ${rule.passportMinValidityMonths}-month validity buffer`,
      detail: `Your passport expires ${anyUnexpiredPassport.expiry_date}, which is under ${rule.passportMinValidityMonths} months from ${effectiveExit}. Renew before travel.`,
    });
  } else {
    checklist.push({
      id: 'passport',
      category: 'Passport',
      required: true,
      status: 'missing',
      title: `Valid Passport (${rule.passportMinValidityMonths}+ months validity)`,
      detail: 'No active passport found covering your travel dates.',
    });
  }

  // 2. Visa check
  const destLower = rule.country.toLowerCase();
  const inputLower = String(destinationCountry || '').toLowerCase();
  const matchingVisas = visas.filter((v) => {
    const vc = String(v.country || '').toLowerCase();
    return (
      vc.includes(inputLower) ||
      inputLower.includes(vc) ||
      (rule.schengenMember && (vc.includes('schengen') || destLower.includes(vc)))
    );
  });
  const coveringVisa = matchingVisas.find((v) => {
    const exp = toUtcMidnight(v.expiry_date);
    const iss = v.issue_date ? toUtcMidnight(v.issue_date) : null;
    const entryObj = toUtcMidnight(effectiveEntry);
    const exitObj = toUtcMidnight(effectiveExit);
    return exp && exitObj && exp >= exitObj && (!iss || !entryObj || iss <= entryObj);
  });

  if (coveringVisa) {
    const stayDays = (daysBetween(effectiveEntry, effectiveExit) || 0) + 1;
    const exceedsMaxStay =
      coveringVisa.max_stay_days && stayDays > Number(coveringVisa.max_stay_days);
    checklist.push({
      id: 'visa',
      category: 'Visa / Entry Permit',
      required: rule.visaRequiredDefault,
      status: exceedsMaxStay ? 'warning' : 'met',
      title: exceedsMaxStay
        ? `Visa duration warning (${stayDays}d exceeds ${coveringVisa.max_stay_days}d limit)`
        : `Valid ${coveringVisa.sub_type || 'Entry'} Visa (${coveringVisa.entry_type || 'single'} entry)`,
      detail: `Covered by ${coveringVisa.title} valid until ${coveringVisa.expiry_date}.`,
    });
  } else {
    checklist.push({
      id: 'visa',
      category: 'Visa / Entry Permit',
      required: rule.visaRequiredDefault,
      status: 'missing',
      title: `Entry Visa / Authorization for ${destinationCountry}`,
      detail: matchingVisas.length
        ? 'You have a visa on file, but its validity dates do not cover this trip window.'
        : 'No matching active visa found in your vault for this destination.',
    });
  }

  // 3. Schengen 90/180 rolling check if applicable
  if (rule.schengenMember) {
    const windowStart = new Date(toUtcMidnight(effectiveExit).getTime() - 179 * MS_PER_DAY);
    let recentSchengenDays = 0;
    for (const t of trips) {
      const tc = String(t.country_visited || '').toLowerCase();
      if (findCountryRule(tc)?.schengenMember) {
        const tStart = toUtcMidnight(t.entry_date);
        const tEnd = toUtcMidnight(t.exit_date || effectiveExit);
        if (tStart && tEnd && tEnd >= windowStart && tStart <= toUtcMidnight(effectiveExit)) {
          const overlapStart = tStart > windowStart ? tStart : windowStart;
          const overlapEnd = tEnd < toUtcMidnight(effectiveExit) ? tEnd : toUtcMidnight(effectiveExit);
          recentSchengenDays += Math.max(0, daysBetween(overlapStart, overlapEnd) + 1);
        }
      }
    }
    const plannedDays = Math.max(1, (daysBetween(effectiveEntry, effectiveExit) || 0) + 1);
    const total180 = recentSchengenDays + plannedDays;
    checklist.push({
      id: 'schengen-90-180',
      category: 'Compliance Rule',
      required: true,
      status: total180 > 90 ? 'warning' : 'met',
      title: 'Schengen 90/180-Day Allowance',
      detail: `${total180} / 90 rolling days projected (including ${plannedDays}d planned trip).`,
    });
  }

  // 4. Travel insurance check
  const coveringInsurance = insurances.find((ins) => {
    const exp = toUtcMidnight(ins.expiry_date);
    return exp && exp >= toUtcMidnight(effectiveExit);
  });
  checklist.push({
    id: 'insurance',
    category: 'Travel Insurance',
    required: rule.schengenMember,
    status: coveringInsurance ? 'met' : 'missing',
    title: `Travel Medical Insurance (Recommended min $${rule.insuranceMinCoverageUsd.toLocaleString()})`,
    detail: coveringInsurance
      ? `Covered by ${coveringInsurance.title} until ${coveringInsurance.expiry_date}.`
      : 'No active travel insurance policy covers your trip dates.',
  });

  // 5. Vaccination check
  const activeVaccinesText = vaccinations.map((v) => `${v.title} ${v.sub_type}`).join(' ').toLowerCase();
  const requiredEndemic = rule.requiredVaccinesFromEndemic || [];
  const hasYellowFever = activeVaccinesText.includes('yellow fever');
  checklist.push({
    id: 'vaccination',
    category: 'Health & Vaccinations',
    required: requiredEndemic.length > 0,
    status:
      requiredEndemic.length > 0
        ? hasYellowFever
          ? 'met'
          : 'warning'
        : vaccinations.length > 0
          ? 'met'
          : 'info',
    title: `Recommended / Required Vaccinations: ${rule.recommendedVaccines.join(', ')}`,
    detail:
      requiredEndemic.length > 0
        ? hasYellowFever
          ? 'Yellow Fever certificate found in your vaccination records.'
          : `Required if arriving from endemic areas: ${requiredEndemic.join(', ')}.`
        : vaccinations.length > 0
          ? `${vaccinations.length} vaccination record(s) stored in vault.`
          : 'Add your vaccination records to track booster and entry requirements.',
  });

  const metCount = checklist.filter((c) => c.status === 'met').length;
  const readinessScore = Math.round((metCount / checklist.length) * 100);

  return {
    destination: destinationCountry,
    matchedRuleCountry: rule.country,
    region: rule.region,
    entryDate: effectiveEntry,
    exitDate: effectiveExit,
    readinessScore,
    checklist,
    entryNotes: rule.entryNotes,
  };
}
