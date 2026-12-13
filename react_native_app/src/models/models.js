/**
 * Converted from flutter_app/lib/models/models.dart
 * (UserModel, RestrictedInstitution, JobModel)
 */

const list = v => (Array.isArray(v) ? v.map(x => String(x)) : []);
const num = v => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export function userFromJson(j = {}) {
  return {
    id: j.id ?? 0,
    fullName: j.full_name ?? '',
    email: j.email ?? '',
    role: j.role ?? 'jobseeker', // 'hr' | 'jobseeker'
    companyId: j.company_id ?? null,
    companyName: j.company_name ?? '',
    companyLogoUrl: j.company_logo_url ?? '',
    companyBrandColor: j.company_brand_color ?? '#2EB67D',
    phone: j.phone ?? '',
    qualification: j.qualification ?? '',
    subject: j.subject ?? '',
    university: j.university ?? '',
    graduationYear: j.graduation_year ?? '',
    experienceYears: num(j.experience_years),
    workExperience: j.work_experience ?? '',
    skills: list(j.skills),
    certifications: list(j.certifications),
    projects: list(j.projects),
    cvFilename: j.cv_filename ?? '',
  };
}

export function restrictedInstitutionFromJson(j = {}) {
  return {
    institutionName: j.institution_name ?? '',
    location: j.location ?? '',
    reason: j.reason ?? '',
  };
}

export function restrictedInstitutionToJson(r) {
  return {
    institution_name: r.institutionName,
    location: r.location,
    reason: r.reason,
  };
}

export function jobFromJson(j = {}) {
  return {
    id: j.id ?? 0,
    companyId: j.company_id ?? null,
    title: j.title ?? '',
    companyName: j.company_name ?? '',
    companyLogoUrl: j.company_logo_url ?? '',
    companyBrandColor: j.company_brand_color ?? '#2EB67D',
    description: j.description ?? '',
    location: j.location ?? '',
    employmentType: j.employment_type ?? 'Full-time',
    salaryRange: j.salary_range ?? '',
    deadline: j.deadline ?? '',
    requiredSkills: list(j.required_skills),
    requiredCertifications: list(j.required_certifications),
    requiredQualification: j.required_qualification ?? '',
    requiredSubject: j.required_subject ?? '',
    requiredExperience: j.required_experience ?? '',
    requiredGender: j.required_gender ?? 'Any',
    requiredAge: j.required_age ?? 'Any',
    otherRequirements: j.other_requirements ?? '',
    requiredUniversities: list(j.required_universities),
    restrictedInstitutions: (Array.isArray(j.restricted_institutions)
      ? j.restricted_institutions
      : []
    ).map(restrictedInstitutionFromJson),
    status: j.status ?? 'Open',
    createdAt: j.created_at ?? '',
    totalApplicants: j.total_applicants ?? 0,
    eligibleApplicants: j.eligible_applicants ?? 0,
    rejectedApplicants: j.rejected_applicants ?? 0,
    pendingApplicants: j.pending_applicants ?? 0,
  };
}
