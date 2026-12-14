import { normalizeArabicSearch } from '../components/SearchableSelect';
import {
  ADMIN_ROLE_CATEGORY_LABELS,
  type FacultyMemberState,
} from '../context/PortalContext';

export type FacultySearchScope =
  | 'all'
  | 'name'
  | 'department'
  | 'specialization'
  | 'adminRole';

export function getFacultySearchTokens(query: string): string[] {
  const normalized = normalizeArabicSearch(query);
  if (!normalized) return [];
  return normalized.split(' ').filter(Boolean);
}

export function matchesFacultySearch(
  member: FacultyMemberState,
  query: string,
  scope: FacultySearchScope = 'all',
): boolean {
  const tokens = getFacultySearchTokens(query);
  if (tokens.length === 0) return true;

  const adminRoleLabel = ADMIN_ROLE_CATEGORY_LABELS[member.adminRoleCategory] || '';

  let fields: string[];
  switch (scope) {
    case 'name':
      fields = [member.name, member.academicId, member.id];
      break;
    case 'department':
      fields = [member.department, member.school];
      break;
    case 'specialization':
      fields = [member.specialization];
      break;
    case 'adminRole':
      fields = [adminRoleLabel, member.adminPositionTitle, member.adminAssignmentDecree, member.adminAssignments];
      break;
    case 'all':
    default:
      fields = [
        member.name,
        member.academicId,
        member.id,
        member.department,
        member.specialization,
        member.school,
        member.rank,
        member.status,
        adminRoleLabel,
        member.adminPositionTitle,
        member.adminAssignments,
      ];
      break;
  }

  const haystack = normalizeArabicSearch(fields.join(' '));
  return tokens.every((token) => haystack.includes(token));
}
