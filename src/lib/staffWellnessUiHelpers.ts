/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export {
  OCCUPATIONAL_ASSESSMENT_TYPES,
  OCCUPATIONAL_FITNESS_STATUSES,
  OCCUPATIONAL_RESTRICTION_TYPES,
  SAFETY_INSPECTION_AREA_TYPES,
  STAFF_WELLNESS_DISCLOSURES,
  WELLNESS_PROGRAM_CATEGORIES,
  WELLNESS_SUPPORT_CATEGORIES,
  WORKPLACE_EXPOSURE_CATEGORIES,
  isOccupationalHealthProfessional,
  isSafetyOfficer,
} from './staffWellness';
import { addDaysToIsoDate } from './staffScheduling';

export function addDaysToIsoDateForUi(dateIso: string, deltaDays: number): string {
  return addDaysToIsoDate(dateIso, deltaDays);
}
