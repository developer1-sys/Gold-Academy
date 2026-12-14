/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ErrorBoundary } from './components/ErrorBoundary';
import { PortalProvider, usePortal } from './context/PortalContext';
import { AcademicActionsNotifications } from './screens/AcademicActionsNotifications';
import { AcademicCalendarTerms } from './screens/AcademicCalendarTerms';
import { AlumniManagement } from './screens/AlumniManagement';
import { AttendanceTracking } from './screens/AttendanceTracking';
import { CourseDetails } from './screens/CourseDetails';
import { CourseRegistration } from './screens/CourseRegistration';
import { DepartmentCourseEnrollment } from './screens/DepartmentCourseEnrollment';
import { DepartmentSchoolDashboard } from './screens/DepartmentSchoolDashboard';
import { EnrollmentRenewalPayment } from './screens/EnrollmentRenewalPayment';
import { ExamsAndGrades } from './screens/ExamsAndGrades';
import { AcademyFacultyAffairs } from './screens/AcademyFacultyAffairs';
import { FacultyAffairsManagement } from './screens/FacultyAffairsManagement';
import { FacultyAffairsPortal } from './screens/FacultyAffairsPortal';
import { FacultyAssignmentsWorkload } from './screens/FacultyAssignmentsWorkload';
import { FinanceOfficePortal } from './screens/FinanceOfficePortal';
import { FinanceTuitionFees } from './screens/FinanceTuitionFees';
import { PrintingPdfViewer } from './screens/PrintingPdfViewer';
import { ProfessorDashboard } from './screens/ProfessorDashboard';
import { ProgramCoordinatorPortal } from './screens/ProgramCoordinatorPortal';
import { ProgramCurriculumManagement } from './screens/ProgramCurriculumManagement';
import { QualityAssuranceOffice } from './screens/QualityAssuranceOffice';
import { RegistrarAlumniPortal } from './screens/RegistrarAlumniPortal';
import { ReportsAnalyticsBI } from './screens/ReportsAnalyticsBI';
import { SchoolDashboard } from './screens/SchoolDashboard';
import { SmartIdCards } from './screens/SmartIdCards';
import { StudentDashboard } from './screens/StudentDashboard';
import { StudyExamsOffice } from './screens/StudyExamsOffice';
import { SupervisorPortal } from './screens/SupervisorPortal';
import { SystemLifecycleGovernance } from './screens/SystemLifecycleGovernance';
import { TechnicalSupport } from './screens/TechnicalSupport';
import { ThesisAndGraduation } from './screens/ThesisAndGraduation';
import { ThesisSupervisionStages } from './screens/ThesisSupervisionStages';
import { TranscriptProgressAlumni } from './screens/TranscriptProgressAlumni';
import { UnifiedLogin } from './screens/UnifiedLogin';
import { UsersPermissionsAudit } from './screens/UsersPermissionsAudit';
import { VicePresidentAcademic } from './screens/VicePresidentAcademic';
import { VicePresidentResearch } from './screens/VicePresidentResearch';
import { VpAcademicLifecycleReport } from './screens/VpAcademicLifecycleReport';
import { ScreenId } from './types/portal';

function ActiveScreenRouter() {
  const { activeScreen } = usePortal();

  switch (activeScreen) {
    case ScreenId.UnifiedLogin:
      return <UnifiedLogin />;
    case ScreenId.StudentDashboard:
      return <StudentDashboard />;
    case ScreenId.CourseDetails:
      return <CourseDetails />;
    case ScreenId.CourseRegistration:
      return <CourseRegistration />;
    case ScreenId.EnrollmentRenewalPayment:
      return <EnrollmentRenewalPayment />;
    case ScreenId.ExamsAndGrades:
      return <ExamsAndGrades />;
    case ScreenId.AcademicActionsNotifications:
      return <AcademicActionsNotifications />;
    case ScreenId.ThesisAndGraduation:
      return <ThesisAndGraduation />;
    case ScreenId.FinanceTuitionFees:
      return <FinanceTuitionFees />;
    case ScreenId.FinanceOfficePortal:
      return <FinanceOfficePortal />;
    case ScreenId.SmartIdCards:
      return <SmartIdCards />;
    case ScreenId.ProfessorDashboard:
      return <ProfessorDashboard />;
    case ScreenId.AttendanceTracking:
      return <AttendanceTracking />;
    case ScreenId.SupervisorPortal:
      return <SupervisorPortal />;
    case ScreenId.ThesisSupervisionStages:
      return <ThesisSupervisionStages />;
    case ScreenId.FacultyAssignmentsWorkload:
      return <FacultyAssignmentsWorkload />;
    case ScreenId.DepartmentSchoolDashboard:
      return <DepartmentSchoolDashboard />;
    case ScreenId.SchoolDashboard:
      return <SchoolDashboard />;
    case ScreenId.DepartmentCourseEnrollment:
      return <DepartmentCourseEnrollment />;
    case ScreenId.ProgramCoordinatorPortal:
      return <ProgramCoordinatorPortal />;
    case ScreenId.ProgramCurriculumManagement:
      return <ProgramCurriculumManagement />;
    case ScreenId.FacultyAffairsPortal:
      return <FacultyAffairsPortal />;
    case ScreenId.FacultyAffairsManagement:
      return <FacultyAffairsManagement />;
    case ScreenId.AcademyFacultyAffairs:
      return <AcademyFacultyAffairs />;
    case ScreenId.RegistrarAlumniPortal:
      return <RegistrarAlumniPortal />;
    case ScreenId.StudyExamsOffice:
      return <StudyExamsOffice />;
    case ScreenId.AlumniManagement:
      return <AlumniManagement />;
    case ScreenId.TranscriptProgressAlumni:
      return <TranscriptProgressAlumni />;
    case ScreenId.PrintingPdfViewer:
      return <PrintingPdfViewer />;
    case ScreenId.AcademicCalendarTerms:
      return <AcademicCalendarTerms />;
    case ScreenId.VicePresidentAcademic:
      return <VicePresidentAcademic />;
    case ScreenId.VicePresidentResearch:
      return <VicePresidentResearch />;
    case ScreenId.ReportsAnalyticsBI:
      return <ReportsAnalyticsBI />;
    case ScreenId.VpLifecycleAnalytics:
      return <VpAcademicLifecycleReport />;
    case ScreenId.QualityAssuranceOffice:
      return <QualityAssuranceOffice />;
    case ScreenId.SystemLifecycleGovernance:
      return <SystemLifecycleGovernance />;
    case ScreenId.UsersPermissionsAudit:
      return <UsersPermissionsAudit />;
    case ScreenId.TechnicalSupport:
      return <TechnicalSupport />;
    default:
      return <UnifiedLogin />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <PortalProvider>
        <ActiveScreenRouter />
      </PortalProvider>
    </ErrorBoundary>
  );
}
