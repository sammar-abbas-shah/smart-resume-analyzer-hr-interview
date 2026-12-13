import io

import json

import os

import re

import shutil

import zipfile

from pathlib import Path

from typing import Any

from xml.etree import ElementTree as ET



from app.constants import KNOWN_CERTIFICATIONS, KNOWN_SKILLS



IMAGE_FILES = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}



SKILL_GROUPS = {

    "Programming": {

        "python", "java", "c++", "c#", "javascript", "typescript", "dart",

        "php", "ruby", "go", "rust", "kotlin", "swift", "r",

    },

    "Web & Mobile": {

        "react", "angular", "vue", "flutter", "node.js", "express", "django",

        "flask", "fastapi", "html", "css", "tailwind", "bootstrap", "next.js",

        "rest api", "graphql",

    },

    "Data & AI": {

        "machine learning", "deep learning", "nlp", "tensorflow", "pytorch",

        "scikit-learn", "pandas", "numpy", "power bi", "tableau",

        "data analysis", "sql", "mysql", "postgresql", "mongodb", "excel",

    },

    "Cloud & DevOps": {

        "aws", "azure", "gcp", "docker", "kubernetes", "git", "github",

        "ci/cd", "linux", "firebase",

    },

    "Business & Finance": {

        "accounting", "financial modeling", "quickbooks", "sap", "audit",

        "taxation", "marketing", "seo", "project management", "agile", "scrum",

        "invoices", "ledger entries", "accuracy", "crm", "lead generation",

        "sales reporting", "client relations",

    },

    "HR & Operations": {

        "hris", "interview scheduling", "confidentiality", "hr records",

        "lesson planning", "student support", "assessment", "safety",

        "measurements", "site supervision", "autocad", "cad",

    },

    "Soft Skills": {

        "communication", "leadership", "teamwork", "problem solving",

        "time management", "critical thinking", "presentation",

    },

}



LANGUAGES_LIST = [

    "English", "Urdu", "Punjabi", "Pashto", "Sindhi", "Arabic",

    "Chinese", "Mandarin", "French", "German", "Spanish", "Turkish", "Persian",

]



DEGREE_LEVELS = [

    (r"\b(ph\.?d|doctorate|doctor of philosophy)\b", "PhD"),

    (r"\b(m\.?phil|ms\s*/\s*mphil)\b", "MS / MPhil"),

    (r"\b(master'?s|m\.?s\.?c?|m\.?b\.?a|mba|ms\s+[a-z]+)\b", "Master's Degree"),

    (r"\b(bachelor'?s|b\.?s\.?c?|bs\s+[a-z]+|bscs|bsse|bsit|bsai|bsds|bba|llb|b\.?e\.?|b\.?tech|b\.?com|ba)\b", "Bachelor's Degree"),

    (r"\b(associate degree|adp|ada|ads|adc)\b", "Associate Degree"),

    (r"\b(dae|diploma|dit|technical diploma)\b", "Diploma"),

    (r"\b(intermediate|fsc|ics|i\.com|fa|a-levels|hssc)\b", "Intermediate"),

    (r"\b(matric|matriculation|ssc|o-levels)\b", "Matric"),

]



DEGREE_SUBJECTS = [

    (r"\b(ics)\b", "ICS"),

    (r"\b(fsc\s+pre-engineering|pre-engineering)\b", "FSc Pre-Engineering"),

    (r"\b(fsc\s+pre-medical|pre-medical)\b", "FSc Pre-Medical"),

    (r"\b(bs\s+computer\s+science|bscs|computer\s+science)\b", "BS Computer Science"),

    (r"\b(ms\s+computer\s+science|mscs)\b", "MS Computer Science"),

    (r"\b(bs\s+software\s+engineering|bsse|software\s+engineering)\b", "BS Software Engineering"),

    (r"\b(bs\s+information\s+technology|bsit|information\s+technology)\b", "BS Information Technology"),

    (r"\b(bs\s+artificial\s+intelligence|bsai|artificial\s+intelligence)\b", "BS Artificial Intelligence"),

    (r"\b(ms\s+artificial\s+intelligence|msai)\b", "MS Artificial Intelligence"),

    (r"\b(bs\s+data\s+science|bsds|data\s+science)\b", "BS Data Science"),

    (r"\b(ms\s+data\s+science|msds)\b", "MS Data Science"),

    (r"\b(bs\s+mechanical\s+engineering|mechanical\s+engineering)\b", "Mechanical Engineering"),

    (r"\b(bs\s+civil\s+engineering|civil\s+engineering)\b", "Civil Engineering"),

    (r"\b(bs\s+electrical\s+engineering|electrical\s+engineering)\b", "Electrical Engineering"),

    (r"\b(mba|master of business administration)\b", "MBA"),

    (r"\b(bba|business administration)\b", "BBA"),

    (r"\b(bs\s+economics|economics)\b", "BS Economics"),

    (r"\b(bs\s+finance|finance)\b", "BS Finance"),

    (r"\b(bs\s+accounting|accounting|acca|ca)\b", "BS Accounting"),

    (r"\b(llb|law)\b", "LLB / Law"),

    (r"\b(i\.com)\b", "I.Com"),

    (r"\b(dae)\b", "DAE"),

]



SECTION_NAMES = {

    "profile": "profile",

    "summary": "profile",

    "professional summary": "profile",

    "objective": "profile",

    "career objective": "profile",

    "about me": "profile",

    "about": "profile",

    "education": "education",

    "academic background": "education",

    "qualifications": "education",

    "academics": "education",

    "experience": "experience",

    "work experience": "experience",

    "employment history": "experience",

    "professional experience": "experience",

    "skills": "skills",

    "technical skills": "skills",

    "core competencies": "skills",

    "key skills": "skills",

    "projects": "projects",

    "key projects": "projects",

    "academic projects": "projects",

    "personal projects": "projects",

    "certifications": "certifications",

    "certificates": "certifications",

    "licenses": "certifications",

    "licenses & certifications": "certifications",

    "languages": "additional",

    "additional": "additional",

    "additional information": "additional",

    "interests": "interests",

    "hobbies": "interests",

    "awards": "awards",

    "achievements": "awards",

    "honors": "awards",

    "honours": "awards",

}





def _find_tesseract():

    # On Windows, Tesseract is often installed outside PATH

    if shutil.which("tesseract"):

        return

    try:

        import pytesseract

        common_paths = [

            r"C:\Program Files\Tesseract-OCR\tesseract.exe",

            r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",

            os.path.expandvars(r"%LOCALAPPDATA%\Programs\Tesseract-OCR\tesseract.exe"),

        ]

        for exe in common_paths:

            if os.path.exists(exe):

                pytesseract.pytesseract.tesseract_cmd = exe

                return

    except Exception:

        pass





def _read_image_with_ocr(image_bytes: bytes) -> str:

    # 1. Try RapidOCR (pure Python pip package, no external .exe needed)

    try:

        from rapidocr_onnxruntime import RapidOCR

        ocr = RapidOCR()

        result, _ = ocr(image_bytes)

        if result:

            text = "\n".join(line[1] for line in result if len(line) >= 2 and line[1])

            cleaned = _clean_cv_text(text)

            if cleaned:

                return cleaned

    except ImportError:

        pass

    except Exception as exc:

        print(f"[OCR] RapidOCR failed: {exc}")



    # 2. Try Pillow + Tesseract OCR

    try:

        from PIL import Image, ImageOps

        import pytesseract



        _find_tesseract()

        img = Image.open(io.BytesIO(image_bytes))

        gray = ImageOps.grayscale(img)



        if gray.width < 1200:

            scale = max(2, int(1400 / max(1, gray.width)))

            gray = gray.resize((gray.width * scale, gray.height * scale))



        raw_text = pytesseract.image_to_string(gray)

        return _clean_cv_text(raw_text)

    except Exception as exc:

        print(f"[OCR] Tesseract failed ({type(exc).__name__}): {exc}")

        return ""





def _clean_cv_text(raw: str) -> str:

    text = raw.replace("\r\n", "\n").replace("\r", "\n")

    text = text.replace("\x7f", "•")  # Fix PDF bullet artifact



    lines = []

    for line in text.splitlines():

        s = line.strip()

        if re.match(r"^SYNTHETIC\s+SAMPLE\s+CV\b", s, re.I):

            continue

        if re.match(r"^Fictional\s+candidate\s+profile$", s, re.I):

            continue

        lines.append(line)

    return "\n".join(lines).strip()





def _strip_rtf(raw: str) -> str:

    text = re.sub(r"\\par[d]?", "\n", raw)

    text = re.sub(r"\\tab", " ", text)

    text = re.sub(r"\\'[0-9a-fA-F]{2}", "", text)

    text = re.sub(r"\\[a-zA-Z]+-?\d* ?", "", text)

    return text.replace("{", "").replace("}", "")





def _strip_html(raw: str) -> str:

    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw, flags=re.I | re.S)

    text = re.sub(r"<br\s*/?>|&lt;/p&gt;|&lt;/div&gt;|&lt;/li&gt;|&lt;/tr&gt;", "\n", text, flags=re.I)

    return re.sub(r"<[^>]+>", " ", text)





def extract_text_from_bytes(filename: str, content: bytes) -> str:

    ext = Path(filename).suffix.lower()



    # 1. Image CVs (PNG, JPG, etc.)

    if ext in IMAGE_FILES:

        return _read_image_with_ocr(content)



    # 2. PDF CVs (with OCR fallback for scanned PDFs)

    if ext == ".pdf":

        try:

            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(content))

            text = _clean_cv_text("\n".join((p.extract_text() or "") for p in reader.pages))

            if len(text) >= 40:

                return text



            import pypdfium2 as pdfium

            pdf_doc = pdfium.PdfDocument(content)

            ocr_pages = []

            for i in range(min(len(pdf_doc), 5)):

                buf = io.BytesIO()

                pdf_doc[i].render(scale=2.0).to_pil().save(buf, format="PNG")

                page_txt = _read_image_with_ocr(buf.getvalue())

                if page_txt:

                    ocr_pages.append(page_txt)

            if ocr_pages:

                return _clean_cv_text("\n".join(ocr_pages))

            return text

        except Exception:

            pass



    # 3. Word (.docx)

    if ext == ".docx":

        try:

            import docx

            doc = docx.Document(io.BytesIO(content))

            parts = [p.text for p in doc.paragraphs if p.text.strip()]

            for table in doc.tables:

                for row in table.rows:

                    row_txt = " | ".join(c.text.strip() for c in row.cells if c.text.strip())

                    if row_txt:

                        parts.append(row_txt)

            return _clean_cv_text("\n".join(parts))

        except Exception:

            pass



    # 4. OpenDocument (.odt)

    if ext == ".odt":

        try:

            with zipfile.ZipFile(io.BytesIO(content)) as zf:

                if "content.xml" in zf.namelist():

                    root = ET.fromstring(zf.read("content.xml"))

                    return _clean_cv_text("\n".join(t.strip() for t in root.itertext() if t and t.strip()))

        except Exception:

            pass



    # 5. JSON / RTF / HTML / TXT / legacy .doc

    if ext == ".json":

        try:

            return _clean_cv_text(json.dumps(json.loads(content.decode("utf-8", errors="ignore")), indent=2))

        except Exception:

            pass



    decoded = content.decode("utf-8", errors="ignore")

    if ext == ".rtf" or decoded.lstrip().startswith("{\\rtf"):

        return _clean_cv_text(_strip_rtf(decoded))

    if ext in {".html", ".htm", ".xml"}:

        return _clean_cv_text(_strip_html(decoded))



    if ext == ".doc" or sum(1 for c in decoded[:500] if ord(c) < 9) > 25:

        latin = content.decode("latin-1", errors="ignore")

        runs = re.findall(r"[A-Za-z0-9@.+:/()_,;\-\n\r\t ]{4,}", latin)

        return _clean_cv_text("\n".join(r.strip() for r in runs if r.strip()))



    return _clean_cv_text(decoded)





def _split_sections(text: str) -> dict[str, list[str]]:

    sections: dict[str, list[str]] = {"header": []}

    current = "header"



    for raw_line in text.splitlines():

        line = raw_line.strip()

        if not line:

            continue



        heading = re.sub(r"[:\-–—|]+$", "", line).strip().lower()

        if heading in SECTION_NAMES:

            current = SECTION_NAMES[heading]

            sections.setdefault(current, [])

            continue



        inline = re.match(r"^([A-Za-z &]+)\s*[:\-]\s*(.+)$", line)

        if inline and current == "header":

            label = inline.group(1).strip().lower()

            if label in SECTION_NAMES:

                sections.setdefault(SECTION_NAMES[label], []).append(inline.group(2).strip())

                continue



        sections.setdefault(current, []).append(line)



    return sections





def _get_skill_group(skill: str) -> str:

    low = skill.lower().strip()

    for group_name, items in SKILL_GROUPS.items():

        if low in items:

            return group_name

    return "General & Domain"





def _find_year_span(text: str) -> tuple[str, float]:

    m = re.search(r"\b(19\d{2}|20\d{2})\s*[–\-—to]+\s*(19\d{2}|20\d{2}|present|current)\b", text, re.I)

    if not m:

        return "", 0.0

    start = int(m.group(1))

    end_str = m.group(2).lower()

    end = 2026 if end_str in {"present", "current"} else int(end_str)

    years = max(0.5, float(end - start))

    return f"{m.group(1)}–{m.group(2)}", years





def _first_match(patterns: list[tuple[str, str]], text: str) -> str:

    for rx, label in patterns:

        if re.search(rx, text, re.I):

            return label

    return ""





def extract_cv_fields(raw_text: str, fallback_name: str = "", fallback_email: str = "") -> dict[str, Any]:

    text = _clean_cv_text(raw_text or "")

    sections = _split_sections(text)

    header = sections.get("header", [])



    # --- 1. Personal Info ---

    email_m = re.search(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}", text)

    email = email_m.group(0) if email_m else fallback_email



    phone_m = re.search(r"\+?\d{1,3}[\-\s]?\d{3}[\-\s]?\d{3}[\-\s]?\d{4}|\+?\d{10,13}", text)

    phone = phone_m.group(0).strip() if phone_m else ""



    linkedin_m = re.search(r"(https?://)?(www\.)?linkedin\.com/in/[A-Za-z0-9_\-/]+", text, re.I)

    github_m = re.search(r"(https?://)?(www\.)?github\.com/[A-Za-z0-9_\-]+", text, re.I)

    portfolio_m = re.search(r"https?://(?!.*(?:linkedin|github))[A-Za-z0-9.\-]+\.[A-Za-z]{2,}(?:/\S*)?", text, re.I)



    loc_m = re.search(

        r"\b(Islamabad|Rawalpindi|Lahore|Karachi|Peshawar|Quetta|Multan|Faisalabad|Sialkot|Gujranwala|Hyderabad|Abbottabad|Bahawalpur|Sargodha|Sukkur|Mardan|Pakistan|Dubai|London|Remote)\b",

        text,

        re.I,

    )

    location = loc_m.group(1) if loc_m else ""



    name = fallback_name

    headline = ""

    name_tag = re.search(r"(?:^|\n)\s*(?:Name|Candidate Name|Full Name)\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{1,50})", text, re.I)

    if name_tag:

        name = name_tag.group(1).strip()

    elif header:

        first_line = header[0].strip("• -")

        if len(first_line.split()) <= 4 and "@" not in first_line and not re.search(r"\d", first_line):

            name = first_line

        if len(header) > 1:

            second_line = header[1].strip("• -")

            if "@" not in second_line and not re.search(r"\+?\d{3}", second_line):

                headline = second_line.replace("•", " · ")



    summary = " ".join(ln.lstrip("•-* ").strip() for ln in sections.get("profile", []))[:450]



    personal_info = {

        "full_name": name,

        "headline": headline,

        "email": email,

        "phone": phone,

        "location": location,

        "linkedin_url": linkedin_m.group(0) if linkedin_m else "",

        "github_url": github_m.group(0) if github_m else "",

        "portfolio_url": portfolio_m.group(0) if portfolio_m else "",

        "summary": summary,

    }



    # --- 2. Education ---

    edu_lines = [ln.lstrip("•-* ").strip() for ln in sections.get("education", [])]

    edu_text = "\n".join(edu_lines) if edu_lines else text



    qual = _first_match(DEGREE_LEVELS, edu_text) or _first_match(DEGREE_LEVELS, text)

    subj = _first_match(DEGREE_SUBJECTS, edu_text) or _first_match(DEGREE_SUBJECTS, text)

    gpa_m = re.search(r"(?:CGPA|GPA)\s*[:\-]?\s*([0-4]\.\d{1,2}(?:\s*/\s*4\.0)?)", edu_text, re.I)

    gpa = gpa_m.group(1).strip() if gpa_m else ""



    uni = ""

    grad_year = ""

    education_list: list[dict[str, str]] = []



    if len(edu_lines) >= 2 and not any("," in x and ("university" in x.lower() or "institute" in x.lower()) for x in edu_lines[:1]):

        deg_line = edu_lines[0]

        subj_line = edu_lines[1]

        for ln in edu_lines[1:]:

            if re.search(r"\b(19\d{2}|20\d{2})\b", ln):

                grad_year = re.findall(r"\b(19\d{2}|20\d{2})\b", ln)[-1]

            elif re.search(r"(university|institute|college|center|centre|school|academy|nust|fast|comsats|lums|uet|giki|iba)", ln, re.I):

                uni = ln

        if not uni and len(edu_lines) >= 3:

            uni = edu_lines[2]

        if not subj and subj_line != uni:

            subj = subj_line

        education_list.append({

            "qualification": qual or deg_line,

            "subject": subj or subj_line or deg_line,

            "institution": uni,

            "graduation_year": grad_year,

            "gpa_grade": gpa,

        })

    else:

        uni_tag = re.search(r"(?:University|Institution|College|Institute)\s*[:\-]\s*([^\n,|;]+)", text, re.I)

        if uni_tag:

            uni = uni_tag.group(1).strip()

        else:

            uni_m = re.search(

                r"\b([A-Z][A-Za-z&.\- ]{2,55}(?:University|Institute of Technology|Institute|College|Center|School|NUST|FAST|COMSATS|LUMS|UET|GIKI|IBA))\b",

                edu_text,

            )

            if uni_m:

                uni = uni_m.group(1).strip()

        years = re.findall(r"\b(20\d{2}|199\d)\b", edu_text)

        grad_year = years[-1] if years else ""

        if qual or subj or uni:

            education_list.append({

                "qualification": qual or "Bachelor's Degree",

                "subject": subj or "General",

                "institution": uni,

                "graduation_year": grad_year,

                "gpa_grade": gpa,

            })



    # --- 3. Work Experience ---

    exp_years = 0.0

    exp_m = re.search(r"(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:experience|exp)?", text, re.I)

    if exp_m:

        try:

            exp_years = float(exp_m.group(1))

        except ValueError:

            exp_years = 0.0



    exp_lines = [ln.lstrip("•-* ").strip() for ln in sections.get("experience", [])]

    experience_list: list[dict[str, Any]] = []



    if exp_lines:

        span_text, span_years = _find_year_span("\n".join(exp_lines))

        if exp_years == 0.0 and span_years > 0:

            exp_years = span_years



        if len(exp_lines) >= 2 and " at " not in exp_lines[0].lower():

            role = exp_lines[0]

            company = ""

            desc_parts = []

            for ln in exp_lines[1:]:

                if re.search(r"\b(19\d{2}|20\d{2})\s*[–\-—]", ln):

                    span_text = span_text or ln

                elif len(ln.split()) <= 5 and not ln.endswith(".") and not company:

                    company = ln

                else:

                    desc_parts.append(ln)

            experience_list.append({

                "job_title": role[:120],

                "company_name": company[:120],

                "duration_text": span_text or (f"{exp_years:g} years" if exp_years else ""),

                "years_count": span_years or exp_years,

                "description": " ".join(desc_parts)[:300] or role,

            })

        else:

            for ln in exp_lines[:6]:

                at_m = re.match(r"^([^|@\-–]+?)\s+(?:at|@|-|–|\|)\s+([^(\n]+?)(?:\(([^)]+)\))?$", ln, re.I)

                yr_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:years?|yrs?)", ln, re.I)

                d_s, s_y = _find_year_span(ln)

                yrs = float(yr_m.group(1)) if yr_m else (s_y or (exp_years if not experience_list else 0.0))

                experience_list.append({

                    "job_title": (at_m.group(1).strip() if at_m else ln)[:120],

                    "company_name": at_m.group(2).strip()[:120] if at_m else "",

                    "duration_text": ((at_m.group(3) if at_m else None) or d_s or (f"{yrs:g} years" if yrs else "")).strip(),

                    "years_count": yrs,

                    "description": ln[:250],

                })

    elif exp_years > 0:

        experience_list.append({

            "job_title": headline or "Professional Experience",

            "company_name": "",

            "duration_text": f"{exp_years:g} years",

            "years_count": exp_years,

            "description": f"{exp_years:g} years of experience.",

        })



    # --- 4. Skills ---

    skills_found: list[str] = []

    seen_skills: set[str] = set()



    def add_skill(item: str):

        clean = item.strip("•-*+¢©®» \t.;:")

        if 1 < len(clean) <= 45 and clean.lower() not in seen_skills and not clean.lower().startswith("skills"):

            seen_skills.add(clean.lower())

            skills_found.append(clean)



    for ln in sections.get("skills", []):

        for part in re.split(r"[,;|/•]", ln):

            add_skill(part)



    low_text = text.lower()

    for sk in KNOWN_SKILLS:

        if re.search(r"(?<![A-Za-z0-9])" + re.escape(sk.lower()) + r"(?![A-Za-z0-9])", low_text):

            add_skill(sk)



    skills_list = [{"skill_name": s, "category": _get_skill_group(s)} for s in skills_found]



    # --- 5. Certifications ---

    certs_found: list[str] = []

    seen_certs: set[str] = set()

    for ln in sections.get("certifications", []):

        for part in re.split(r"[,;|•]", ln):

            clean = part.strip("•-* ")

            if 2 < len(clean) <= 90 and clean.lower() not in seen_certs and clean.lower() not in {"none", "n/a"}:

                seen_certs.add(clean.lower())

                certs_found.append(clean)

    for cert in KNOWN_CERTIFICATIONS:

        if cert.lower() in low_text and cert.lower() not in seen_certs:

            seen_certs.add(cert.lower())

            certs_found.append(cert)

    cert_list = [{"certification_name": c, "issuer": "", "issue_year": ""} for c in certs_found]



    # --- 6. Projects ---

    proj_lines = [ln.lstrip("•-* ").strip() for ln in sections.get("projects", [])]

    project_list: list[dict[str, str]] = []

    projects_found: list[str] = []

    if proj_lines:

        if len(proj_lines) >= 2 and len(proj_lines[0].split()) <= 7 and not proj_lines[0].endswith("."):

            title = proj_lines[0]

            desc = " ".join(proj_lines[1:])[:300]

            projects_found.append(f"{title}: {desc}" if desc else title)

            project_list.append({"project_title": title[:120], "technologies": ", ".join(skills_found[:3]), "description": desc or title})

        else:

            for ln in proj_lines[:6]:

                projects_found.append(ln[:180])

                project_list.append({"project_title": ln.split(":")[0][:120], "technologies": ", ".join(skills_found[:3]), "description": ln[:250]})



    # --- 7. Languages & 8. Interests ---

    lang_parts, interest_parts = [], list(ln.lstrip("•-* ").strip() for ln in sections.get("interests", []))

    mode = "lang"

    for ln in [x.lstrip("•-* ").strip() for x in sections.get("additional", [])]:

        low = ln.lower().rstrip(":")

        if low in {"languages", "language"}:

            mode = "lang"

            continue

        if low in {"interests", "hobbies", "hobbies & interests"}:

            mode = "interest"

            continue

        (interest_parts if mode == "interest" else lang_parts).append(ln)



    language_list: list[dict[str, str]] = []

    seen_langs: set[str] = set()

    for m in re.finditer(r"([A-Za-z]+(?:\s+and\s+[A-Za-z]+)?)\s*\(([^)]+)\)", " ".join(lang_parts)):

        for nm in re.split(r"\s+and\s+", m.group(1), flags=re.I):

            lang_name = nm.strip().title()

            if lang_name and lang_name.lower() not in seen_langs:

                seen_langs.add(lang_name.lower())

                language_list.append({"language_name": lang_name, "proficiency": m.group(2).strip()})

    if not language_list:

        for lang in LANGUAGES_LIST:

            if re.search(rf"\b{re.escape(lang)}\b", text, re.I):

                language_list.append({"language_name": lang, "proficiency": "Professional"})



    interest_list: list[dict[str, str]] = []

    seen_ints: set[str] = set()

    for part in re.split(r"[,;|•]", ", ".join(interest_parts)):

        clean = part.strip("•-* .")

        if 1 < len(clean) <= 60 and clean.lower() not in seen_ints:

            seen_ints.add(clean.lower())

            interest_list.append({"interest_name": clean})



    # --- 9. Awards ---

    award_list = []

    for ln in sections.get("awards", [])[:5]:

        clean = ln.lstrip("•-* ").strip()

        if len(clean) > 3:

            yr = re.search(r"\b(20\d{2}|199\d)\b", clean)

            award_list.append({"award_title": clean[:120], "issuer": "", "award_year": yr.group(1) if yr else "", "details": clean[:250]})



    return {

        "candidate_name": name,

        "headline": headline,

        "email": email,

        "phone": phone,

        "location": location,

        "qualification": qual,

        "subject": subj,

        "university": uni,

        "graduation_year": grad_year,

        "experience_years": exp_years,

        "skills": skills_found,

        "certifications": certs_found,

        "projects": projects_found,

        "languages": [l["language_name"] for l in language_list],

        "interests": [i["interest_name"] for i in interest_list],

        "sections": {

            "personal_info": personal_info,

            "education": education_list,

            "experiences": experience_list,

            "skills": skills_list,

            "certifications": cert_list,

            "projects": project_list,

            "languages": language_list,

            "interests": interest_list,

            "awards": award_list,

        },

    }





# Kept for compatibility with existing routers

extract_cv_entities = extract_cv_fields





def extract_text_from_file(file_path: str | Path, filename: str = "") -> str:

    p = Path(file_path)

    return extract_text_from_bytes(filename or p.name, p.read_bytes())

