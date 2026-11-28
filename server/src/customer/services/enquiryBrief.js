/** A vendor enquiry carries only the customer's explicitly saved service requirements. */
export function serviceRequirementSummary(requirement) {
  return [
    requirement?.specialRequirements,
    requirement?.preferences && Object.entries(requirement.preferences).map(([key, value]) => `${key === 'customerBrief' ? 'Customer request' : key.replace(/([a-z])([A-Z])/g, '$1 $2')}: ${Array.isArray(value) ? value.join(', ') : value}`).join(' | '),
  ].filter(Boolean).join(' · ');
}
