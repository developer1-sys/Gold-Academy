import {
  ADMIN_ROLE_CATEGORY_LABELS,
  type FacultyMemberState,
} from '../context/PortalContext';
import { buildSafeCsvContent } from './csv';

export type FacultyClassificationDimension =
  | 'rank'
  | 'department'
  | 'school'
  | 'adminRole';

export interface FacultyClassificationGroup {
  key: string;
  label: string;
  total: number;
  percentage: number;
  permanentCount: number;
  collaboratorCount: number;
  members: FacultyMemberState[];
}

export interface FacultySummaryStats {
  total: number;
  permanentCount: number;
  collaboratorCount: number;
  adminAssignedCount: number;
  byRank: FacultyClassificationGroup[];
  bySchool: FacultyClassificationGroup[];
  byDepartment: FacultyClassificationGroup[];
  byAdminRole: FacultyClassificationGroup[];
}

const RANK_ORDER: Record<string, number> = {
  'أستاذ': 1,
  'أستاذ مشارك': 2,
  'أستاذ مساعد': 3,
};

const ADMIN_ROLE_ORDER: Record<string, number> = {
  [ADMIN_ROLE_CATEGORY_LABELS.vice_dean_academic]: 1,
  [ADMIN_ROLE_CATEGORY_LABELS.dept_head]: 2,
  [ADMIN_ROLE_CATEGORY_LABELS.admin_director]: 3,
  [ADMIN_ROLE_CATEGORY_LABELS.office_director]: 4,
  [ADMIN_ROLE_CATEGORY_LABELS.center_director]: 5,
  [ADMIN_ROLE_CATEGORY_LABELS.none]: 6,
};

export function buildFacultyClassificationGroups(
  members: FacultyMemberState[],
  dimension: FacultyClassificationDimension,
): FacultyClassificationGroup[] {
  const buckets = new Map<string, FacultyMemberState[]>();

  for (const member of members) {
    const rawKey =
      dimension === 'rank'
        ? member.rank
        : dimension === 'department'
          ? member.department
          : dimension === 'adminRole'
            ? ADMIN_ROLE_CATEGORY_LABELS[member.adminRoleCategory || 'none']
            : member.school;
    const key = rawKey?.trim() || 'غير محدد';
    const existing = buckets.get(key);
    if (existing) {
      existing.push(member);
    } else {
      buckets.set(key, [member]);
    }
  }

  const totalMembers = members.length || 1;
  const groups: FacultyClassificationGroup[] = Array.from(buckets.entries()).map(
    ([label, groupMembers]) => {
      const permanentCount = groupMembers.filter((m) => m.typeKey === 'permanent').length;
      const collaboratorCount = groupMembers.filter((m) => m.typeKey === 'collaborator').length;
      return {
        key: label,
        label,
        total: groupMembers.length,
        percentage: Math.round((groupMembers.length / totalMembers) * 100),
        permanentCount,
        collaboratorCount,
        members: groupMembers,
      };
    },
  );

  if (dimension === 'rank') {
    groups.sort((a, b) => (RANK_ORDER[a.label] ?? 99) - (RANK_ORDER[b.label] ?? 99));
  } else if (dimension === 'adminRole') {
    groups.sort(
      (a, b) => (ADMIN_ROLE_ORDER[a.label] ?? 99) - (ADMIN_ROLE_ORDER[b.label] ?? 99),
    );
  } else {
    groups.sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.label.localeCompare(b.label, 'ar');
    });
  }

  return groups;
}

export function buildFacultySummaryStats(members: FacultyMemberState[]): FacultySummaryStats {
  return {
    total: members.length,
    permanentCount: members.filter((m) => m.typeKey === 'permanent').length,
    collaboratorCount: members.filter((m) => m.typeKey === 'collaborator').length,
    adminAssignedCount: members.filter((m) => m.adminRoleCategory !== 'none').length,
    byRank: buildFacultyClassificationGroups(members, 'rank'),
    bySchool: buildFacultyClassificationGroups(members, 'school'),
    byDepartment: buildFacultyClassificationGroups(members, 'department'),
    byAdminRole: buildFacultyClassificationGroups(members, 'adminRole'),
  };
}

/**
 * Neutralizes spreadsheet formula injection triggers (=, +, -, @, tab, CR)
 * even after leading whitespace, then escapes XML characters cleanly.
 */
function sanitizeXmlCellString(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaUnsafe = /^[\s]*[=+\-@\t\r]/;
  const neutralized = formulaUnsafe.test(raw) ? `'${raw}` : raw;
  return neutralized
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlStringCell(
  value: string | number | boolean | null | undefined,
  styleId?: string,
): string {
  const styleAttr = styleId ? ` ss:StyleID="${styleId}"` : '';
  return `<Cell${styleAttr}><Data ss:Type="String">${sanitizeXmlCellString(value)}</Data></Cell>`;
}

function xmlNumberCell(value: number, styleId?: string): string {
  const safeNum = Number.isFinite(value) ? value : 0;
  const styleAttr = styleId ? ` ss:StyleID="${styleId}"` : '';
  return `<Cell${styleAttr}><Data ss:Type="Number">${safeNum}</Data></Cell>`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ROSTER_HEADERS = [
  'الرقم الأكاديمي',
  'الرقم الوظيفي',
  'الاسم الكامل',
  'الدرجة العلمية',
  'الصفة التعاقدية',
  'المدرسة العلمية',
  'القسم العلمي',
  'التخصص الدقيق',
  'التكليف الإداري القيادي',
  'المسمى الإداري / الجهة المكلف بها',
  'قرار التكليف الإداري',
  'تاريخ مباشرة التكليف',
  'المؤهل العلمي',
  'الجامعة المانحة',
  'سنة التخرج',
  'تاريخ التعيين',
  'رقم القرار / العقد',
  'الحالة الوظيفية',
  'النصاب التدريسي',
  'عبء الإشراف',
  'البريد الأكاديمي',
  'رقم الهاتف',
  'التكليفات واللجان',
  'آخر تحديث',
];

function memberToRowValues(m: FacultyMemberState): string[] {
  return [
    m.academicId || '—',
    m.id,
    m.name,
    m.rank,
    m.type,
    m.school,
    m.department,
    m.specialization,
    ADMIN_ROLE_CATEGORY_LABELS[m.adminRoleCategory || 'none'],
    m.adminPositionTitle || '—',
    m.adminAssignmentDecree || '—',
    m.adminAssignmentStartDate || '—',
    m.qualification || '—',
    m.graduatedFrom || '—',
    m.graduationYear || '—',
    m.appointmentDate || '—',
    m.decreeNumber || '—',
    m.status,
    m.teachingLoad,
    m.supervisionLoad,
    m.email || '—',
    m.phone || '—',
    m.adminAssignments,
    m.lastUpdatedAt || '—',
  ];
}

/**
 * Generates an RTL Excel-compatible XML SpreadsheetML (.xls) workbook with two worksheets:
 * 1) Detailed academic & administrative faculty roster (including leadership posts)
 * 2) Classification & statistical summaries by Rank, School, Department, and Administrative Role
 */
export function exportFacultyToExcelXls(
  members: FacultyMemberState[],
  scopeLabel = 'جميع أعضاء هيئة التدريس',
): void {
  const stats = buildFacultySummaryStats(members);
  const todayIso = new Date().toISOString().slice(0, 10);

  const rosterRowsXml = members
    .map(
      (m) =>
        `<Row>${memberToRowValues(m)
          .map((cell) => xmlStringCell(cell, 'DataCell'))
          .join('')}</Row>`,
    )
    .join('\n');

  const buildStatsBlockXml = (
    sectionTitle: string,
    groups: FacultyClassificationGroup[],
  ): string => {
    const titleRow = `<Row><Cell ss:StyleID="SectionTitle"><Data ss:Type="String">${sanitizeXmlCellString(sectionTitle)}</Data></Cell></Row>`;
    const headerRow = `<Row>${['التصنيف', 'إجمالي الأعضاء', 'القارّون', 'المتعاونون', 'النسبة %']
      .map((h) => xmlStringCell(h, 'HeaderCell'))
      .join('')}</Row>`;
    const dataRows = groups
      .map(
        (g) =>
          `<Row>${xmlStringCell(g.label, 'DataCell')}${xmlNumberCell(g.total, 'DataCell')}${xmlNumberCell(g.permanentCount, 'DataCell')}${xmlNumberCell(g.collaboratorCount, 'DataCell')}${xmlNumberCell(g.percentage, 'DataCell')}</Row>`,
      )
      .join('\n');
    return `${titleRow}\n${headerRow}\n${dataRows}\n<Row/>`;
  };

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#221A18"/>
    </Style>
    <Style ss:ID="TitleBanner">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Font ss:FontName="Tahoma" ss:Size="12" ss:Bold="1" ss:Color="#3D0302"/>
    </Style>
    <Style ss:ID="SectionTitle">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Font ss:FontName="Tahoma" ss:Size="11" ss:Bold="1" ss:Color="#3D0302"/>
      <Interior ss:Color="#FBEAE8" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="HeaderCell">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:WrapText="1"/>
      <Font ss:FontName="Tahoma" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#3D0302" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#87726F"/>
      </Borders>
    </Style>
    <Style ss:ID="DataCell">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#DAC1BD"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#DAC1BD"/>
      </Borders>
    </Style>
  </Styles>
  <Worksheet ss:Name="سجل أعضاء هيئة التدريس">
    <Table>
      <Row><Cell ss:StyleID="TitleBanner"><Data ss:Type="String">${sanitizeXmlCellString(`الأكاديمية الليبية للدراسات العليا — تقرير إدارة شؤون أعضاء هيئة التدريس (${scopeLabel}) — تاريخ الإصدار: ${todayIso}`)}</Data></Cell></Row>
      <Row/>
      <Row>${ROSTER_HEADERS.map((h) => xmlStringCell(h, 'HeaderCell')).join('')}</Row>
      ${rosterRowsXml}
    </Table>
    <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
      <DisplayRightToLeft/>
    </WorksheetOptions>
  </Worksheet>
  <Worksheet ss:Name="التصنيف والإحصائيات">
    <Table>
      <Row><Cell ss:StyleID="TitleBanner"><Data ss:Type="String">${sanitizeXmlCellString(`ملخص التصنيف والإحصائيات (${scopeLabel}) — إجمالي: ${stats.total} (قارّ: ${stats.permanentCount} | متعاون: ${stats.collaboratorCount} | مكلفون بمناصب إدارية: ${stats.adminAssignedCount})`)}</Data></Cell></Row>
      <Row/>
      ${buildStatsBlockXml('أولاً: التصنيف حسب الدرجة العلمية', stats.byRank)}
      ${buildStatsBlockXml('ثانياً: التصنيف حسب المدرسة العلمية', stats.bySchool)}
      ${buildStatsBlockXml('ثالثاً: التصنيف حسب القسم العلمي', stats.byDepartment)}
      ${buildStatsBlockXml('رابعاً: التصنيف حسب التكليف الإداري والقيادي', stats.byAdminRole)}
    </Table>
    <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
      <DisplayRightToLeft/>
    </WorksheetOptions>
  </Worksheet>
</Workbook>`;

  const blob = new Blob(['\uFEFF', workbookXml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `faculty_affairs_report_${todayIso}.xls`);
}

export function exportFacultyToCsv(members: FacultyMemberState[]): void {
  const todayIso = new Date().toISOString().slice(0, 10);
  const csv = buildSafeCsvContent(
    ROSTER_HEADERS,
    members.map((m) => memberToRowValues(m)),
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `faculty_affairs_report_${todayIso}.csv`);
}
