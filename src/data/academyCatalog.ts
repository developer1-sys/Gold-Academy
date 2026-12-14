export type AcademyDegreeLevel = 'diploma' | 'msc' | 'phd';

export interface AcademyStudyProgram {
  id: string;
  code: string;
  titleAr: string;
  titleEn: string;
  degrees: AcademyDegreeLevel[];
  credits: number;
  baseCurriculumPct: number;
  baseSyllabusPct: number;
  baseAssessmentPct: number;
}

export interface AcademyDepartment {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  programs: AcademyStudyProgram[];
}

export interface AcademySchoolCatalogEntry {
  id: string;
  code: string;
  nameAr: string;
  shortNameAr: string;
  nameEn: string;
  legacyAliases?: string[];
  baseStudents: { msc: number; phd: number; diploma: number };
  basePassRate: number;
  baseGraduates: number;
  baseTuitionTargetLyd: number;
  baseTuitionCollectedLyd: number;
  avgGpa: number;
  avgResearchProgress: number;
  departments: AcademyDepartment[];
}

export const DEGREE_LEVEL_LABELS_AR: Record<AcademyDegreeLevel, string> = {
  diploma: 'دبلوم الدراسات العليا',
  msc: 'الماجستير (الإجازة العالية)',
  phd: 'الدكتوراه (الإجازة الدقيقة)',
};

export const ACADEMY_SCHOOL_CATALOG: AcademySchoolCatalogEntry[] = [
  {
    id: 'sch-eng',
    code: 'ENG',
    nameAr: 'العلوم التطبيقية والهندسية',
    shortNameAr: 'التطبيقية والهندسية',
    nameEn: 'Applied Sciences & Engineering',
    baseStudents: { msc: 640, phd: 210, diploma: 150 },
    basePassRate: 91.2,
    baseGraduates: 128,
    baseTuitionTargetLyd: 1480000,
    baseTuitionCollectedLyd: 1418000,
    avgGpa: 3.58,
    avgResearchProgress: 74,
    departments: [
      {
        id: 'dept-ee-ce',
        code: 'ECE',
        nameAr: 'قسم الهندسة الكهربائية والحاسوب',
        nameEn: 'Electrical & Computer Engineering',
        programs: [
          {
            id: 'prog-se',
            code: 'SE',
            titleAr: 'هندسة البرمجيات',
            titleEn: 'Software Engineering',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 86,
            baseSyllabusPct: 92,
            baseAssessmentPct: 88,
          },
          {
            id: 'prog-it',
            code: 'ITE',
            titleAr: 'هندسة تقنية المعلومات',
            titleEn: 'Information Technology Engineering',
            degrees: ['diploma', 'msc'],
            credits: 36,
            baseCurriculumPct: 88,
            baseSyllabusPct: 85,
            baseAssessmentPct: 84,
          },
          {
            id: 'prog-ce',
            code: 'CE',
            titleAr: 'هندسة الحاسوب',
            titleEn: 'Computer Engineering',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 85,
            baseSyllabusPct: 87,
            baseAssessmentPct: 89,
          },
          {
            id: 'prog-ctrl',
            code: 'CTL',
            titleAr: 'هندسة التحكم والقياسات',
            titleEn: 'Control & Instrumentation Engineering',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 84,
            baseSyllabusPct: 83,
            baseAssessmentPct: 86,
          },
          {
            id: 'prog-comm',
            code: 'MWC',
            titleAr: 'هندسة الموجات الدقيقة والاتصالات',
            titleEn: 'Microwave & Communications Engineering',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 82,
            baseSyllabusPct: 80,
            baseAssessmentPct: 85,
          },
          {
            id: 'prog-pwr',
            code: 'PWE',
            titleAr: 'هندسة القوى والتوزيع',
            titleEn: 'Power & Distribution Engineering',
            degrees: ['msc'],
            credits: 36,
            baseCurriculumPct: 86,
            baseSyllabusPct: 84,
            baseAssessmentPct: 87,
          },
        ],
      },
      {
        id: 'dept-bme',
        code: 'BME',
        nameAr: 'قسم الهندسة الطبية الحيوية',
        nameEn: 'Biomedical Engineering',
        programs: [
          {
            id: 'prog-bme-dev',
            code: 'BMD',
            titleAr: 'الأجهزة الطبية والتصوير الطبي',
            titleEn: 'Medical Devices & Imaging',
            degrees: ['diploma', 'msc'],
            credits: 36,
            baseCurriculumPct: 83,
            baseSyllabusPct: 82,
            baseAssessmentPct: 84,
          },
          {
            id: 'prog-bme-mech',
            code: 'BMM',
            titleAr: 'الميكانيكا الطبية الحيوية',
            titleEn: 'Biomedical Mechanics',
            degrees: ['msc'],
            credits: 36,
            baseCurriculumPct: 81,
            baseSyllabusPct: 79,
            baseAssessmentPct: 82,
          },
        ],
      },
      {
        id: 'dept-che-pet',
        code: 'CPE',
        nameAr: 'قسم الهندسة الكيميائية والنفط',
        nameEn: 'Chemical & Petroleum Engineering',
        programs: [
          {
            id: 'prog-che',
            code: 'CHE',
            titleAr: 'الهندسة الكيميائية',
            titleEn: 'Chemical Engineering',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 88,
            baseSyllabusPct: 86,
            baseAssessmentPct: 89,
          },
          {
            id: 'prog-pet',
            code: 'PET',
            titleAr: 'هندسة النفط والغاز',
            titleEn: 'Petroleum & Gas Engineering',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 90,
            baseSyllabusPct: 88,
            baseAssessmentPct: 91,
          },
        ],
      },
      {
        id: 'dept-epm',
        code: 'EPM',
        nameAr: 'قسم إدارة المشاريع الهندسية',
        nameEn: 'Engineering Project Management',
        programs: [
          {
            id: 'prog-epm',
            code: 'PM',
            titleAr: 'إدارة المشاريع الهندسية والإنشائية',
            titleEn: 'Engineering & Construction Project Management',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 92,
            baseSyllabusPct: 90,
            baseAssessmentPct: 91,
          },
        ],
      },
      {
        id: 'dept-me',
        code: 'MEE',
        nameAr: 'قسم الهندسة الميكانيكية والطاقات',
        nameEn: 'Mechanical & Energy Engineering',
        programs: [
          {
            id: 'prog-ind',
            code: 'IND',
            titleAr: 'الهندسة الصناعية والإنتاج',
            titleEn: 'Industrial & Production Engineering',
            degrees: ['msc'],
            credits: 36,
            baseCurriculumPct: 84,
            baseSyllabusPct: 83,
            baseAssessmentPct: 85,
          },
          {
            id: 'prog-mat',
            code: 'MAT',
            titleAr: 'هندسة المواد وميكانيكا القوى',
            titleEn: 'Materials & Power Mechanics Engineering',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 85,
            baseSyllabusPct: 81,
            baseAssessmentPct: 86,
          },
          {
            id: 'prog-ren',
            code: 'REN',
            titleAr: 'هندسة الطاقة البديلة والمتجددة',
            titleEn: 'Alternative & Renewable Energy Engineering',
            degrees: ['diploma', 'msc'],
            credits: 36,
            baseCurriculumPct: 87,
            baseSyllabusPct: 86,
            baseAssessmentPct: 88,
          },
        ],
      },
    ],
  },
  {
    id: 'sch-adm',
    code: 'ADM',
    nameAr: 'العلوم الإدارية والمالية',
    shortNameAr: 'الإدارية والمالية',
    nameEn: 'Administrative & Financial Sciences',
    baseStudents: { msc: 520, phd: 195, diploma: 95 },
    basePassRate: 87.4,
    baseGraduates: 94,
    baseTuitionTargetLyd: 1190000,
    baseTuitionCollectedLyd: 1112000,
    avgGpa: 3.44,
    avgResearchProgress: 69,
    departments: [
      {
        id: 'dept-acc',
        code: 'ACC',
        nameAr: 'قسم المحاسبة',
        nameEn: 'Accounting',
        programs: [
          {
            id: 'prog-acc',
            code: 'ACC',
            titleAr: 'المحاسبة والمراجعة',
            titleEn: 'Accounting & Auditing',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 91,
            baseSyllabusPct: 89,
            baseAssessmentPct: 90,
          },
        ],
      },
      {
        id: 'dept-mgt',
        code: 'MGT',
        nameAr: 'قسم الإدارة',
        nameEn: 'Management',
        programs: [
          {
            id: 'prog-mba',
            code: 'MGT',
            titleAr: 'إدارة الأعمال والإدارة العامة',
            titleEn: 'Business & Public Administration',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 92,
            baseSyllabusPct: 88,
            baseAssessmentPct: 89,
          },
        ],
      },
      {
        id: 'dept-fin',
        code: 'FIN',
        nameAr: 'قسم التمويل والمصارف',
        nameEn: 'Finance & Banking',
        programs: [
          {
            id: 'prog-fin-isl',
            code: 'FIN',
            titleAr: 'المالية والمصارف والتمويل الإسلامي',
            titleEn: 'Finance, Banking & Islamic Finance',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 93,
            baseSyllabusPct: 90,
            baseAssessmentPct: 91,
          },
        ],
      },
      {
        id: 'dept-eco',
        code: 'ECO',
        nameAr: 'قسم الاقتصاد',
        nameEn: 'Economics',
        programs: [
          {
            id: 'prog-eco',
            code: 'ECO',
            titleAr: 'الاقتصاد والسياسات النقدية',
            titleEn: 'Economics & Monetary Policy',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 88,
            baseSyllabusPct: 85,
            baseAssessmentPct: 86,
          },
        ],
      },
      {
        id: 'dept-mkt',
        code: 'MKT',
        nameAr: 'قسم التسويق',
        nameEn: 'Marketing',
        programs: [
          {
            id: 'prog-mkt',
            code: 'MKT',
            titleAr: 'التسويق وإدارة العلامات التجارية',
            titleEn: 'Marketing & Brand Management',
            degrees: ['diploma', 'msc'],
            credits: 36,
            baseCurriculumPct: 86,
            baseSyllabusPct: 84,
            baseAssessmentPct: 85,
          },
        ],
      },
    ],
  },
  {
    id: 'sch-hum',
    code: 'HUM',
    nameAr: 'العلوم الإنسانية',
    shortNameAr: 'العلوم الإنسانية',
    nameEn: 'Humanities',
    baseStudents: { msc: 385, phd: 140, diploma: 65 },
    basePassRate: 84.6,
    baseGraduates: 52,
    baseTuitionTargetLyd: 810000,
    baseTuitionCollectedLyd: 745000,
    avgGpa: 3.31,
    avgResearchProgress: 64,
    departments: [
      {
        id: 'dept-psy',
        code: 'PSY',
        nameAr: 'قسم علم النفس',
        nameEn: 'Psychology',
        programs: [
          {
            id: 'prog-psy',
            code: 'PSY',
            titleAr: 'علم النفس ودراسات الطفولة والإرشاد النفسي',
            titleEn: 'Psychology, Childhood Studies & Counseling',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 84,
            baseSyllabusPct: 82,
            baseAssessmentPct: 83,
          },
        ],
      },
      {
        id: 'dept-edu',
        code: 'EDU',
        nameAr: 'قسم علوم التعليم والمناهج التعليمية',
        nameEn: 'Education & Curriculum Studies',
        programs: [
          {
            id: 'prog-edu',
            code: 'EDU',
            titleAr: 'المناهج وطرق التدريس والقياس التربوي',
            titleEn: 'Curriculum, Instruction & Educational Measurement',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 86,
            baseSyllabusPct: 85,
            baseAssessmentPct: 84,
          },
        ],
      },
      {
        id: 'dept-his',
        code: 'HIS',
        nameAr: 'قسم التاريخ',
        nameEn: 'History',
        programs: [
          {
            id: 'prog-his',
            code: 'HIS',
            titleAr: 'التاريخ الحديث والمعاصر والإسلامي',
            titleEn: 'Modern, Contemporary & Islamic History',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 82,
            baseSyllabusPct: 80,
            baseAssessmentPct: 84,
          },
        ],
      },
      {
        id: 'dept-arc',
        code: 'ARC',
        nameAr: 'قسم الآثار',
        nameEn: 'Archaeology',
        programs: [
          {
            id: 'prog-arc',
            code: 'ARC',
            titleAr: 'الآثار والحضارات المقارنة',
            titleEn: 'Archaeology & Comparative Civilizations',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 80,
            baseSyllabusPct: 79,
            baseAssessmentPct: 82,
          },
        ],
      },
      {
        id: 'dept-geo',
        code: 'GEO',
        nameAr: 'قسم الجغرافيا',
        nameEn: 'Geography',
        programs: [
          {
            id: 'prog-geo',
            code: 'GEO',
            titleAr: 'الجغرافيا ونظم المعلومات الجغرافية (GIS)',
            titleEn: 'Geography & GIS',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 83,
            baseSyllabusPct: 82,
            baseAssessmentPct: 84,
          },
        ],
      },
      {
        id: 'dept-phl',
        code: 'PHL',
        nameAr: 'قسم الفلسفة والدراسات الإسلامية',
        nameEn: 'Philosophy & Islamic Studies',
        programs: [
          {
            id: 'prog-phl',
            code: 'PHL',
            titleAr: 'الفلسفة والفكر الإسلامي المعاصر',
            titleEn: 'Philosophy & Contemporary Islamic Thought',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 81,
            baseSyllabusPct: 80,
            baseAssessmentPct: 83,
          },
        ],
      },
      {
        id: 'dept-soc',
        code: 'SOC',
        nameAr: 'قسم علم الاجتماع والخدمة الاجتماعية',
        nameEn: 'Sociology & Social Work',
        programs: [
          {
            id: 'prog-soc',
            code: 'SOC',
            titleAr: 'علم الاجتماع والتنمية والخدمة الاجتماعية',
            titleEn: 'Sociology, Development & Social Work',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 82,
            baseSyllabusPct: 81,
            baseAssessmentPct: 83,
          },
        ],
      },
      {
        id: 'dept-inf',
        code: 'INF',
        nameAr: 'قسم دراسات المعلومات والأرشيف',
        nameEn: 'Information & Archival Studies',
        programs: [
          {
            id: 'prog-inf',
            code: 'INF',
            titleAr: 'المكتبات والمعلومات وإدارة الأرشيف الرقمي',
            titleEn: 'Library, Information & Digital Archives',
            degrees: ['diploma', 'msc'],
            credits: 36,
            baseCurriculumPct: 85,
            baseSyllabusPct: 84,
            baseAssessmentPct: 86,
          },
        ],
      },
    ],
  },
  {
    id: 'sch-law',
    code: 'LAW',
    nameAr: 'العلوم القانونية',
    shortNameAr: 'العلوم القانونية',
    nameEn: 'Legal Sciences',
    legacyAliases: ['القانون', 'مدرسة القانون'],
    baseStudents: { msc: 280, phd: 110, diploma: 50 },
    basePassRate: 89.5,
    baseGraduates: 38,
    baseTuitionTargetLyd: 640000,
    baseTuitionCollectedLyd: 612000,
    avgGpa: 3.51,
    avgResearchProgress: 76,
    departments: [
      {
        id: 'dept-law-pub',
        code: 'LPB',
        nameAr: 'قسم القانون العام',
        nameEn: 'Public Law',
        programs: [
          {
            id: 'prog-law-pub',
            code: 'LAW',
            titleAr: 'القانون العام (الدستوري والإداري والجنائي)',
            titleEn: 'Public Law (Constitutional, Administrative & Criminal)',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 91,
            baseSyllabusPct: 89,
            baseAssessmentPct: 92,
          },
        ],
      },
      {
        id: 'dept-law-prv',
        code: 'LPV',
        nameAr: 'قسم القانون الخاص',
        nameEn: 'Private Law',
        programs: [
          {
            id: 'prog-law-prv',
            code: 'LPV',
            titleAr: 'القانون الخاص (المدني والتجاري والتحكيم)',
            titleEn: 'Private Law (Civil, Commercial & Arbitration)',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 89,
            baseSyllabusPct: 88,
            baseAssessmentPct: 90,
          },
        ],
      },
    ],
  },
  {
    id: 'sch-str',
    code: 'STR',
    nameAr: 'الدراسات الإستراتيجية والدولية',
    shortNameAr: 'الإستراتيجية والدولية',
    nameEn: 'Strategic & International Studies',
    baseStudents: { msc: 245, phd: 92, diploma: 44 },
    basePassRate: 88.8,
    baseGraduates: 41,
    baseTuitionTargetLyd: 585000,
    baseTuitionCollectedLyd: 548000,
    avgGpa: 3.47,
    avgResearchProgress: 72,
    departments: [
      {
        id: 'dept-pol',
        code: 'POL',
        nameAr: 'قسم العلوم السياسية',
        nameEn: 'Political Science',
        programs: [
          {
            id: 'prog-pol',
            code: 'POL',
            titleAr: 'العلوم السياسية والنظم الدولية',
            titleEn: 'Political Science & International Systems',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 88,
            baseSyllabusPct: 86,
            baseAssessmentPct: 87,
          },
        ],
      },
      {
        id: 'dept-ier',
        code: 'IER',
        nameAr: 'قسم العلاقات الاقتصادية الدولية',
        nameEn: 'International Economic Relations',
        programs: [
          {
            id: 'prog-ier',
            code: 'IER',
            titleAr: 'العلاقات الاقتصادية الدولية والتكتلات',
            titleEn: 'International Economic Relations',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 86,
            baseSyllabusPct: 84,
            baseAssessmentPct: 85,
          },
        ],
      },
      {
        id: 'dept-dip',
        code: 'DIP',
        nameAr: 'قسم الدراسات الدبلوماسية',
        nameEn: 'Diplomatic Studies',
        programs: [
          {
            id: 'prog-dip',
            code: 'DIP',
            titleAr: 'الدراسات الدبلوماسية والأمن القومي',
            titleEn: 'Diplomatic Studies & National Security',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 90,
            baseSyllabusPct: 87,
            baseAssessmentPct: 89,
          },
        ],
      },
      {
        id: 'dept-reg',
        code: 'REG',
        nameAr: 'قسم الدراسات الإقليمية والدولية',
        nameEn: 'Regional & International Studies',
        programs: [
          {
            id: 'prog-reg',
            code: 'STR',
            titleAr: 'الدراسات الأفريقية والأورومتوسطية والآسيوية',
            titleEn: 'African, Euro-Mediterranean & Asian Studies',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 84,
            baseSyllabusPct: 82,
            baseAssessmentPct: 85,
          },
        ],
      },
    ],
  },
  {
    id: 'sch-bsc',
    code: 'BSC',
    nameAr: 'العلوم الأساسية',
    shortNameAr: 'العلوم الأساسية',
    nameEn: 'Basic Sciences',
    baseStudents: { msc: 310, phd: 105, diploma: 58 },
    basePassRate: 86.9,
    baseGraduates: 49,
    baseTuitionTargetLyd: 740000,
    baseTuitionCollectedLyd: 692000,
    avgGpa: 3.42,
    avgResearchProgress: 71,
    departments: [
      {
        id: 'dept-cs',
        code: 'CS',
        nameAr: 'قسم علوم الحاسوب',
        nameEn: 'Computer Science',
        programs: [
          {
            id: 'prog-cyb',
            code: 'CYB',
            titleAr: 'الأمن السيبراني والذكاء الاصطناعي',
            titleEn: 'Cybersecurity & Artificial Intelligence',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 86,
            baseSyllabusPct: 88,
            baseAssessmentPct: 87,
          },
          {
            id: 'prog-cs-core',
            code: 'CS',
            titleAr: 'علوم الحاسوب ونظم البيانات',
            titleEn: 'Computer Science & Data Systems',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 88,
            baseSyllabusPct: 86,
            baseAssessmentPct: 88,
          },
        ],
      },
      {
        id: 'dept-mth',
        code: 'MTH',
        nameAr: 'قسم علوم الرياضيات',
        nameEn: 'Mathematics',
        programs: [
          {
            id: 'prog-mth',
            code: 'MTH',
            titleAr: 'الرياضيات التطبيقية والإحصاء',
            titleEn: 'Applied Mathematics & Statistics',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 85,
            baseSyllabusPct: 83,
            baseAssessmentPct: 86,
          },
        ],
      },
      {
        id: 'dept-phy',
        code: 'PHY',
        nameAr: 'قسم علوم الفيزياء',
        nameEn: 'Physics',
        programs: [
          {
            id: 'prog-phy',
            code: 'PHY',
            titleAr: 'الفيزياء النظرية والفيزياء الإشعاعية',
            titleEn: 'Theoretical & Radiation Physics',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 84,
            baseSyllabusPct: 81,
            baseAssessmentPct: 85,
          },
        ],
      },
      {
        id: 'dept-chm',
        code: 'CHM',
        nameAr: 'قسم علوم الكيمياء',
        nameEn: 'Chemistry',
        programs: [
          {
            id: 'prog-chm',
            code: 'CHM',
            titleAr: 'الكيمياء التحليلية والعضوية التطبيقية',
            titleEn: 'Analytical & Applied Organic Chemistry',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 86,
            baseSyllabusPct: 84,
            baseAssessmentPct: 87,
          },
        ],
      },
      {
        id: 'dept-ear',
        code: 'EAR',
        nameAr: 'قسم علوم الأرض',
        nameEn: 'Earth Sciences',
        programs: [
          {
            id: 'prog-ear',
            code: 'EAR',
            titleAr: 'جيولوجيا النفط والمياه الجوفية',
            titleEn: 'Petroleum & Hydrogeology',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 87,
            baseSyllabusPct: 85,
            baseAssessmentPct: 86,
          },
        ],
      },
      {
        id: 'dept-bio',
        code: 'BIO',
        nameAr: 'قسم علوم الحياة',
        nameEn: 'Life Sciences',
        programs: [
          {
            id: 'prog-bio',
            code: 'BIO',
            titleAr: 'التقنية الحيوية والأحياء الدقيقة',
            titleEn: 'Biotechnology & Microbiology',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 85,
            baseSyllabusPct: 83,
            baseAssessmentPct: 84,
          },
        ],
      },
      {
        id: 'dept-env',
        code: 'ENV',
        nameAr: 'قسم العلوم والهندسة البيئية',
        nameEn: 'Environmental Science & Engineering',
        programs: [
          {
            id: 'prog-env',
            code: 'ENV',
            titleAr: 'العلوم البيئية وإدارة الموارد المستدامة',
            titleEn: 'Environmental Science & Sustainable Resources',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 88,
            baseSyllabusPct: 86,
            baseAssessmentPct: 85,
          },
        ],
      },
    ],
  },
  {
    id: 'sch-med',
    code: 'MED',
    nameAr: 'العلوم الطبية',
    shortNameAr: 'العلوم الطبية',
    nameEn: 'Medical Sciences',
    baseStudents: { msc: 220, phd: 74, diploma: 42 },
    basePassRate: 90.4,
    baseGraduates: 36,
    baseTuitionTargetLyd: 620000,
    baseTuitionCollectedLyd: 590000,
    avgGpa: 3.55,
    avgResearchProgress: 73,
    departments: [
      {
        id: 'dept-mls',
        code: 'MLS',
        nameAr: 'قسم العلوم الطبية المساندة',
        nameEn: 'Allied Medical Sciences',
        programs: [
          {
            id: 'prog-mls',
            code: 'MED',
            titleAr: 'علم الأمراض السريري والصحة العامة',
            titleEn: 'Clinical Pathology & Public Health',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 38,
            baseCurriculumPct: 90,
            baseSyllabusPct: 89,
            baseAssessmentPct: 91,
          },
        ],
      },
      {
        id: 'dept-lab',
        code: 'LAB',
        nameAr: 'قسم الطب الحيوي والمختبرات الطبية',
        nameEn: 'Biomedicine & Medical Laboratories',
        programs: [
          {
            id: 'prog-lab',
            code: 'MLS',
            titleAr: 'الكيمياء الحيوية السريرية وعلم الدم والمناعة',
            titleEn: 'Clinical Biochemistry, Hematology & Immunology',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 38,
            baseCurriculumPct: 89,
            baseSyllabusPct: 87,
            baseAssessmentPct: 90,
          },
        ],
      },
    ],
  },
  {
    id: 'sch-lng',
    code: 'LNG',
    nameAr: 'اللغات',
    shortNameAr: 'مدرسة اللغات',
    nameEn: 'Languages',
    baseStudents: { msc: 265, phd: 88, diploma: 55 },
    basePassRate: 87.9,
    baseGraduates: 44,
    baseTuitionTargetLyd: 540000,
    baseTuitionCollectedLyd: 505000,
    avgGpa: 3.41,
    avgResearchProgress: 68,
    departments: [
      {
        id: 'dept-arb',
        code: 'ARB',
        nameAr: 'قسم اللغة العربية',
        nameEn: 'Arabic Language',
        programs: [
          {
            id: 'prog-arb',
            code: 'ARB',
            titleAr: 'اللسانيات العربية والأدب والنقد',
            titleEn: 'Arabic Linguistics, Literature & Criticism',
            degrees: ['msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 88,
            baseSyllabusPct: 87,
            baseAssessmentPct: 88,
          },
        ],
      },
      {
        id: 'dept-eng-lng',
        code: 'ENL',
        nameAr: 'قسم اللغة الإنجليزية',
        nameEn: 'English Language',
        programs: [
          {
            id: 'prog-eng-lng',
            code: 'ENL',
            titleAr: 'اللغويات التطبيقية وتعليم الإنجليزية (TESOL)',
            titleEn: 'Applied Linguistics & TESOL',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 90,
            baseSyllabusPct: 89,
            baseAssessmentPct: 88,
          },
        ],
      },
      {
        id: 'dept-frn',
        code: 'FRN',
        nameAr: 'قسم اللغة الفرنسية',
        nameEn: 'French Language',
        programs: [
          {
            id: 'prog-frn',
            code: 'FRN',
            titleAr: 'الدراسات اللغوية والأدبية الفرنسية',
            titleEn: 'French Linguistic & Literary Studies',
            degrees: ['diploma', 'msc'],
            credits: 36,
            baseCurriculumPct: 82,
            baseSyllabusPct: 80,
            baseAssessmentPct: 83,
          },
        ],
      },
      {
        id: 'dept-itl',
        code: 'ITL',
        nameAr: 'قسم اللغة الإيطالية',
        nameEn: 'Italian Language',
        programs: [
          {
            id: 'prog-itl',
            code: 'ITL',
            titleAr: 'اللغة الإيطالية والدراسات الثقافية',
            titleEn: 'Italian Language & Cultural Studies',
            degrees: ['diploma', 'msc'],
            credits: 36,
            baseCurriculumPct: 81,
            baseSyllabusPct: 79,
            baseAssessmentPct: 82,
          },
        ],
      },
      {
        id: 'dept-trn',
        code: 'TRN',
        nameAr: 'قسم الترجمة',
        nameEn: 'Translation & Interpreting',
        programs: [
          {
            id: 'prog-trn',
            code: 'TRN',
            titleAr: 'الترجمة التحريرية والفورية المتخصصة',
            titleEn: 'Specialized Written & Simultaneous Interpreting',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 89,
            baseSyllabusPct: 87,
            baseAssessmentPct: 88,
          },
        ],
      },
    ],
  },
  {
    id: 'sch-mda',
    code: 'MDA',
    nameAr: 'الإعلام والفنون',
    shortNameAr: 'الإعلام والفنون',
    nameEn: 'Media & Arts',
    baseStudents: { msc: 195, phd: 64, diploma: 38 },
    basePassRate: 86.2,
    baseGraduates: 31,
    baseTuitionTargetLyd: 460000,
    baseTuitionCollectedLyd: 425000,
    avgGpa: 3.36,
    avgResearchProgress: 67,
    departments: [
      {
        id: 'dept-mda',
        code: 'MDA',
        nameAr: 'قسم الإعلام',
        nameEn: 'Media & Journalism',
        programs: [
          {
            id: 'prog-mda',
            code: 'MDA',
            titleAr: 'الصحافة والإعلام الرقمي والإذاعة والتلفزيون',
            titleEn: 'Journalism, Digital Media & Broadcasting',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 85,
            baseSyllabusPct: 83,
            baseAssessmentPct: 86,
          },
        ],
      },
      {
        id: 'dept-av',
        code: 'AVF',
        nameAr: 'قسم الفنون السمعية والبصرية',
        nameEn: 'Audio-Visual Arts',
        programs: [
          {
            id: 'prog-av',
            code: 'AVF',
            titleAr: 'الإخراج السينمائي والإنتاج السمعي البصري',
            titleEn: 'Cinema Directing & Audio-Visual Production',
            degrees: ['diploma', 'msc'],
            credits: 36,
            baseCurriculumPct: 83,
            baseSyllabusPct: 80,
            baseAssessmentPct: 84,
          },
        ],
      },
      {
        id: 'dept-art',
        code: 'ART',
        nameAr: 'قسم الفنون التشكيلية',
        nameEn: 'Fine & Plastic Arts',
        programs: [
          {
            id: 'prog-art',
            code: 'ART',
            titleAr: 'الفنون التشكيلية والتصميم والترميم الفني',
            titleEn: 'Fine Arts, Design & Artistic Restoration',
            degrees: ['diploma', 'msc', 'phd'],
            credits: 36,
            baseCurriculumPct: 82,
            baseSyllabusPct: 81,
            baseAssessmentPct: 83,
          },
        ],
      },
    ],
  },
];

export const ACADEMY_SCHOOL_NAMES = ACADEMY_SCHOOL_CATALOG.map((s) => s.nameAr);

export function normalizeAcademySchoolName(rawSchool: string): string {
  const cleaned = rawSchool.trim().replace(/^مدرسة\s+/, '');
  for (const sch of ACADEMY_SCHOOL_CATALOG) {
    if (sch.nameAr === cleaned) return sch.nameAr;
    if (sch.legacyAliases?.includes(cleaned) || sch.legacyAliases?.includes(rawSchool.trim())) {
      return sch.nameAr;
    }
  }
  return cleaned;
}

export function getSchoolCatalogByName(schoolName: string): AcademySchoolCatalogEntry | undefined {
  const normalized = normalizeAcademySchoolName(schoolName);
  return ACADEMY_SCHOOL_CATALOG.find((s) => s.nameAr === normalized);
}

export function getTotalDepartmentsCount(schoolScope = 'all'): number {
  const list =
    schoolScope === 'all'
      ? ACADEMY_SCHOOL_CATALOG
      : ACADEMY_SCHOOL_CATALOG.filter((s) => s.nameAr === normalizeAcademySchoolName(schoolScope));
  return list.reduce((sum, sch) => sum + sch.departments.length, 0);
}

export function getTotalStudyProgramsCount(schoolScope = 'all'): number {
  const list =
    schoolScope === 'all'
      ? ACADEMY_SCHOOL_CATALOG
      : ACADEMY_SCHOOL_CATALOG.filter((s) => s.nameAr === normalizeAcademySchoolName(schoolScope));
  return list.reduce(
    (sum, sch) => sum + sch.departments.reduce((dSum, dept) => dSum + dept.programs.length, 0),
    0,
  );
}
