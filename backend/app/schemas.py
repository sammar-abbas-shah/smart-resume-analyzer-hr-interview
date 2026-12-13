from typing import Any, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2)
    email: str = Field(..., min_length=5)
    password: str = Field(..., min_length=6)
    role: str = Field(..., pattern="^(hr|jobseeker)$")
    company_name: Optional[str] = None
    company_industry: Optional[str] = "Technology"
    company_location: Optional[str] = ""
    company_logo_url: Optional[str] = ""
    company_brand_color: Optional[str] = "#2EB67D"


class LoginRequest(BaseModel):
    email: str
    password: str


class DemoLoginRequest(BaseModel):
    role: str = Field(..., pattern="^(hr|jobseeker)$")
    company_name: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: str
    recovery_code: str
    new_password: str = Field(..., min_length=8)


class CompanyUpdateRequest(BaseModel):
    name: Optional[str] = None
    industry: Optional[str] = None
    location: Optional[str] = None
    website: Optional[str] = None
    brand_color: Optional[str] = None


class RestrictedInstitutionIn(BaseModel):
    institution_name: str
    location: str = ""
    reason: str = ""


class JobCreateRequest(BaseModel):
    title: str
    company_name: str = ""
    description: str
    location: str
    employment_type: str = "Full-time"
    salary_range: str = ""
    deadline: str = ""
    required_skills: list[str] = Field(default_factory=list)
    required_certifications: list[str] = Field(default_factory=list)
    required_qualification: str
    required_subject: str
    required_experience: str
    required_gender: str = "Any"
    required_age: str = "Any"
    other_requirements: str = ""
    required_universities: list[str] = Field(default_factory=list)
    restricted_institutions: list[RestrictedInstitutionIn] = Field(default_factory=list)
    status: str = Field(default="Open", pattern="^(Open|Draft|Closed)$")


class JobUpdateRequest(BaseModel):
    title: Optional[str] = None
    company_name: Optional[str] = None
    description: Optional[str] = None
    location: Optional[str] = None
    employment_type: Optional[str] = None
    salary_range: Optional[str] = None
    deadline: Optional[str] = None
    required_skills: Optional[list[str]] = None
    required_certifications: Optional[list[str]] = None
    required_qualification: Optional[str] = None
    required_subject: Optional[str] = None
    required_experience: Optional[str] = None
    required_gender: Optional[str] = None
    required_age: Optional[str] = None
    other_requirements: Optional[str] = None
    required_universities: Optional[list[str]] = None
    restricted_institutions: Optional[list[RestrictedInstitutionIn]] = None
    status: Optional[str] = None


class CorrectExtractionRequest(BaseModel):
    candidate_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    qualification: Optional[str] = None
    subject: Optional[str] = None
    university: Optional[str] = None
    graduation_year: Optional[str] = None
    experience_years: Optional[float] = None
    skills: Optional[list[str]] = None
    certifications: Optional[list[str]] = None
    projects: Optional[list[str]] = None
    review_note: str = "HR verified and updated extracted CV fields."


class HRDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(Eligible|Rejected|Pending HR Review|Shortlisted|Request Updated CV)$")
    reason: str = Field(..., min_length=3)
    category: str = ""


class CorrectionRequestIn(BaseModel):
    message: str = Field(..., min_length=5)


class FulfillmentCheckRequest(BaseModel):
    job_id: int
    application_id: Optional[int] = None
    cv_id: Optional[int] = None
    raw_cv_text: Optional[str] = None


class InterviewConfigureRequest(BaseModel):
    application_id: int
    difficulty: str = Field(default="Medium", pattern="^(Easy|Medium|Hard)$")
    num_questions: int = Field(default=5, ge=5, le=20)
    duration_minutes: int = Field(default=25, ge=5, le=120)
    interview_type: str = Field(default="Mixed", pattern="^(Technical|General|Behavioral|Mixed)$")


class InterviewScheduleRequest(BaseModel):
    scheduled_date: str
    scheduled_time: str
    send_invitation: bool = True


class InterviewAnswerIn(BaseModel):
    question_id: int
    answer_text: str = ""


class InterviewSubmitRequest(BaseModel):
    answers: list[InterviewAnswerIn]


class InterviewHRDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(Approved|Shortlisted|Rejected|Hold)$")
    note: str = ""


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    qualification: Optional[str] = None
    subject: Optional[str] = None
    university: Optional[str] = None
    graduation_year: Optional[str] = None
    experience_years: Optional[float] = None
    work_experience: Optional[str] = None
    skills: Optional[list[str]] = None
    certifications: Optional[list[str]] = None
    projects: Optional[list[str]] = None
