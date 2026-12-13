"""
Domain constants matching Parts 3, 8, 10, and the Smart Resume Analyzer UI mockups.
"""

QUALIFICATION_SUBJECT_MAP: dict[str, list[str]] = {
    "Matric": ["Science", "Arts", "Computer Science"],
    "Intermediate": ["ICS", "FSc Pre-Medical", "FSc Pre-Engineering", "I.Com", "FA"],
    "Diploma": ["DAE", "Information Technology", "Computer Diploma", "Other Technical Diploma"],
    "Associate Degree": ["Computer Science", "Information Technology", "Business Administration", "Accounting", "Other"],
    "Bachelor's Degree": [
        "BS Computer Science",
        "BS Information Technology",
        "BS Artificial Intelligence",
        "BS Software Engineering",
        "BS Data Science",
        "BBA",
        "BS Economics",
        "BS Finance",
        "BS Accounting",
        "Other",
    ],
    "Master's Degree": [
        "MS Computer Science",
        "MBA",
        "MS Artificial Intelligence",
        "MS Data Science",
        "Economics",
        "Finance",
        "Accounting",
        "Other",
    ],
    "MS / MPhil": [
        "Computer Science",
        "Artificial Intelligence",
        "Data Science",
        "Business Administration",
        "Economics",
        "Finance",
        "Other",
    ],
    "PhD": [
        "Computer Science",
        "Artificial Intelligence",
        "Business",
        "Economics",
        "Finance",
        "Other",
    ],
    "Other": ["Other"],
}

QUALIFICATION_LEVELS: list[str] = list(QUALIFICATION_SUBJECT_MAP.keys())

QUALIFICATION_RANK: dict[str, int] = {
    "Matric": 1,
    "Intermediate": 2,
    "Diploma": 3,
    "Associate Degree": 4,
    "Bachelor's Degree": 5,
    "Master's Degree": 6,
    "MS / MPhil": 7,
    "PhD": 8,
    "Other": 0,
}

EXPERIENCE_OPTIONS: list[str] = [
    "Fresher (No Experience)",
    "1–2 Years",
    "3–4 Years",
    "5–7 Years",
    "8–10 Years",
    "More than 10 Years",
]

EXPERIENCE_BOUNDS: dict[str, tuple[float, float]] = {
    "Fresher (No Experience)": (0.0, 0.99),
    "1–2 Years": (1.0, 2.5),
    "3–4 Years": (3.0, 4.5),
    "5–7 Years": (5.0, 7.5),
    "8–10 Years": (8.0, 10.5),
    "More than 10 Years": (10.0, 50.0),
}

EMPLOYMENT_TYPES: list[str] = ["Full-time", "Part-time", "Contract", "Internship", "Remote"]

INTERVIEW_DIFFICULTIES: list[str] = ["Easy", "Medium", "Hard"]
INTERVIEW_QUESTION_COUNTS: list[int] = [5, 10, 15, 20]
INTERVIEW_TYPES: list[str] = ["Technical", "General", "Behavioral", "Mixed"]

PAKISTAN_UNIVERSITIES: list[dict[str, str]] = [
    {"name": "NUST", "city": "Islamabad"},
    {"name": "FAST-NUCES", "city": "Islamabad"},
    {"name": "COMSATS University Islamabad", "city": "Islamabad"},
    {"name": "COMSATS Wah", "city": "Wah Cantt"},
    {"name": "LUMS", "city": "Lahore"},
    {"name": "GIKI", "city": "Topi"},
    {"name": "UET Lahore", "city": "Lahore"},
    {"name": "PIEAS", "city": "Islamabad"},
    {"name": "Air University", "city": "Islamabad"},
    {"name": "NUML", "city": "Islamabad"},
    {"name": "PMAS-Arid Agriculture University", "city": "Rawalpindi"},
    {"name": "Aga Khan University (AKU)", "city": "Karachi"},
    {"name": "Quaid-i-Azam University", "city": "Islamabad"},
    {"name": "University of the Punjab", "city": "Lahore"},
    {"name": "IBA Karachi", "city": "Karachi"},
    {"name": "NED University of Engineering & Technology", "city": "Karachi"},
    {"name": "Preston University, Karachi", "city": "Karachi"},
    {"name": "Preston University, Kohat", "city": "Kohat"},
    {"name": "Preston University, Faisalabad campus", "city": "Faisalabad"},
    {"name": "Preston Institute of Management, Science & Technology", "city": "Karachi"},
    {"name": "Cedar Institute of Technology", "city": "Islamabad"},
    {"name": "University A", "city": "Islamabad"},
]

GENDER_OPTIONS: list[str] = ["Any", "Male", "Female", "Other"]
AGE_RANGE_OPTIONS: list[str] = [
    "Any",
    "18–25 Years",
    "21–30 Years",
    "25–35 Years",
    "30–40 Years",
    "40+ Years",
    "Custom",
]


KNOWN_CERTIFICATIONS = [
    "AWS Certified Solutions Architect",
    "AWS Certified Developer",
    "Google Data Analytics",
    "Google IT Support",
    "Meta Front-End",
    "Meta Back-End",
    "Microsoft Certified: Azure Fundamentals",
    "Microsoft Power BI Data Analyst",
    "Cisco CCNA",
    "CompTIA Security+",
    "PMP",
    "SHRM-CP",
    "ACCA",
    "CFA",
    "IELTS",
    "TensorFlow Developer Certificate",
    "Scrum Master",
]


KNOWN_SKILLS = [
    "Python", "Java", "C++", "C#", "JavaScript", "TypeScript", "Dart", "PHP", "Go", "Kotlin", "Swift",
    "React", "Angular", "Vue", "Flutter", "Node.js", "Express", "Django", "Flask", "FastAPI",
    "HTML", "CSS", "Tailwind", "Bootstrap", "Next.js", "REST API", "GraphQL",
    "Machine Learning", "Deep Learning", "NLP", "TensorFlow", "PyTorch", "Scikit-learn",
    "Pandas", "NumPy", "Power BI", "Tableau", "Data Analysis", "SQL", "MySQL", "PostgreSQL", "MongoDB", "Excel",
    "AWS", "Azure", "GCP", "Docker", "Kubernetes", "Git", "GitHub", "CI/CD", "Linux", "Firebase",
    "Accounting", "Financial Modeling", "QuickBooks", "SAP", "Audit", "Taxation",
    "Marketing", "SEO", "Project Management", "Agile", "Scrum",
    "Communication", "Leadership", "Teamwork", "Problem Solving",
]
