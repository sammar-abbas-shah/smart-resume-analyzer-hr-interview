"""
Dedicated Analyzer #2: Company Requirement Fulfillment Analyzer.

Unlike Analyzer #1 (cv_analyzer.py, which computes weighted percentage match scores and ML category
similarity), this dedicated compliance engine focuses strictly on one question:
  "Can this applicant fulfill the company's job requirements or not?"

It produces a transparent PASS / FAIL / REVIEW checklist across every mandatory company criterion:
  - Minimum Qualification (Mandatory)
  - Required Subject / Field of Study (Mandatory)
  - Minimum Work Experience (Mandatory)
  - Required Skills Coverage (Mandatory — uses synonym/alias normalization)
  - Required Certifications (Mandatory only if specified by company)
  - Restricted Institution Policy (HR Review Flag — never auto-rejects)
  - Preferred Universities & Gender/Age notes (Advisory only — never auto-rejects)
"""

from difflib import SequenceMatcher
from typing import Any
from app.constants import EXPERIENCE_BOUNDS, QUALIFICATION_RANK

SKILL_ALIASES: dict[str, set[str]] = {
    "react": {"react", "react.js", "reactjs"},
    "javascript": {"javascript", "js", "es6"},
    "typescript": {"typescript", "ts"},
    "python": {"python", "python3", "py"},
    "node.js": {"node", "node.js", "nodejs"},
    "postgresql": {"postgres", "postgresql"},
    "mysql": {"mysql", "sql"},
    "machine learning": {"machine learning", "ml"},
    "artificial intelligence": {"artificial intelligence", "ai"},
    "natural language processing": {"nlp", "natural language processing"},
    "flutter": {"flutter", "dart"},
    "fastapi": {"fastapi", "fast api"},
    "power bi": {"power bi", "powerbi"},
    "git": {"git", "github", "gitlab"},
    "excel": {"excel", "ms excel", "microsoft excel"},
}


def _canonical_skill(skill: str) -> str:
    low = skill.strip().lower()
    for canon, aliases in SKILL_ALIASES.items():
        if low in aliases:
            return canon
    return low


def _fuzzy_match(needle: str, haystack: str) -> bool:
    n = needle.strip().lower()
    h = haystack.strip().lower()
    if not n or not h:
        return False
    if n in h or h in n:
        return True
    return SequenceMatcher(None, n, h).ratio() >= 0.72


def analyze_requirement_fulfillment(
    extracted: dict[str, Any],
    raw_text: str,
    job: dict[str, Any],
    restricted_institutions: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Evaluates whether an applicant fulfills all mandatory company job requirements."""
    restricted_institutions = restricted_institutions or []

    req_qual = (job.get("required_qualification") or "").strip()
    req_subj = (job.get("required_subject") or "").strip()
    req_exp = (job.get("required_experience") or "").strip()
    req_skills = [s.strip() for s in job.get("required_skills", []) if s and s.strip()]
    req_certs = [
        c.strip() for c in job.get("required_certifications", [])
        if c and c.strip() and c.strip().lower() not in {"none", "none required", "n/a"}
    ]
    req_unis = [u.strip() for u in job.get("required_universities", []) if u and u.strip()]
    req_gender = (job.get("required_gender") or "Any").strip()
    req_age = (job.get("required_age") or "Any").strip()

    cand_qual = (extracted.get("qualification") or "").strip()
    cand_subj = (extracted.get("subject") or "").strip()
    cand_uni = (extracted.get("university") or "").strip()
    cand_exp = extracted.get("experience_years")
    cand_skills = [s.strip() for s in extracted.get("skills", []) if s and s.strip()]
    cand_certs = [c.strip() for c in extracted.get("certifications", []) if c and c.strip()]

    passed_checks: list[dict[str, Any]] = []
    failed_checks: list[dict[str, Any]] = []
    review_flags: list[dict[str, Any]] = []

    def record(criterion: str, required: str, actual: str, passed: bool, detail: str, mandatory: bool = True):
        item = {
            "criterion": criterion,
            "required": required,
            "candidate_value": actual or "Not provided",
            "passed": passed,
            "mandatory": mandatory,
            "detail": detail,
        }
        if passed:
            passed_checks.append(item)
        else:
            failed_checks.append(item)

    # 1. Minimum Qualification (Mandatory)
    req_rank = QUALIFICATION_RANK.get(req_qual, 4)
    cand_rank = QUALIFICATION_RANK.get(cand_qual, 0)
    if req_qual:
        qual_ok = cand_rank >= req_rank and cand_rank > 0
        record(
            "Minimum Qualification",
            req_qual,
            cand_qual,
            qual_ok,
            f"Candidate holds {cand_qual} (meets {req_qual})." if qual_ok else f"Requires at least {req_qual}; CV shows {cand_qual or 'none'}.",
            mandatory=True,
        )

    # 2. Required Subject / Degree (Mandatory)
    if req_subj and req_subj.lower() not in {"any", "other"}:
        subj_ok = _fuzzy_match(req_subj, cand_subj) or _fuzzy_match(req_subj, raw_text)
        # Allow closely related CS/SE/IT/AI/DS tech degrees when degree family matches
        if not subj_ok and cand_subj:
            tech_family = {"computer science", "software engineering", "information technology", "artificial intelligence", "data science"}
            r_low, c_low = req_subj.lower(), cand_subj.lower()
            if any(t in r_low for t in tech_family) and any(t in c_low for t in tech_family):
                subj_ok = True
        record(
            "Required Subject / Degree",
            req_subj,
            cand_subj,
            subj_ok,
            f"Degree '{cand_subj}' aligns with '{req_subj}'." if subj_ok else f"Company requires '{req_subj}', but CV lists '{cand_subj or 'unspecified'}'.",
            mandatory=True,
        )

    # 3. Minimum Experience (Mandatory)
    min_exp, _ = EXPERIENCE_BOUNDS.get(req_exp, (0.0, 99.0))
    actual_exp = float(cand_exp) if cand_exp is not None else 0.0
    exp_ok = actual_exp >= min_exp
    record(
        "Minimum Experience",
        req_exp or "Fresher (No Experience)",
        f"{actual_exp:g} years",
        exp_ok,
        f"{actual_exp:g} years meets minimum requirement ({req_exp})." if exp_ok else f"Requires {req_exp} (min {min_exp:g} yrs); CV shows {actual_exp:g} yrs.",
        mandatory=True,
    )

    # 4. Required Skills Coverage (Mandatory)
    if req_skills:
        cand_canon = {_canonical_skill(s) for s in cand_skills}
        low_raw = (raw_text or "").lower()
        matched_sk = []
        missing_sk = []
        for sk in req_skills:
            c_sk = _canonical_skill(sk)
            aliases = SKILL_ALIASES.get(c_sk, {c_sk})
            if c_sk in cand_canon or any(a in low_raw for a in aliases):
                matched_sk.append(sk)
            else:
                missing_sk.append(sk)
        # Company requirement fulfilled when candidate has >= 60% of mandatory skills (or all if <=2)
        threshold = len(req_skills) if len(req_skills) <= 2 else max(1, int(len(req_skills) * 0.6 + 0.99))
        skills_ok = len(matched_sk) >= threshold
        record(
            "Required Skills",
            ", ".join(req_skills),
            ", ".join(matched_sk) if matched_sk else "None matched",
            skills_ok,
            f"Matched {len(matched_sk)}/{len(req_skills)} required skills."
            if skills_ok
            else f"Missing required skills: {', '.join(missing_sk)} ({len(matched_sk)}/{len(req_skills)} matched).",
            mandatory=True,
        )

    # 5. Required Certifications (Mandatory only if company requires them)
    if req_certs:
        low_raw = (raw_text or "").lower()
        matched_certs = [c for c in req_certs if any(_fuzzy_match(c, cc) for cc in cand_certs) or c.lower() in low_raw]
        missing_certs = [c for c in req_certs if c not in matched_certs]
        cert_ok = len(missing_certs) == 0
        record(
            "Required Certifications",
            ", ".join(req_certs),
            ", ".join(matched_certs) if matched_certs else "None",
            cert_ok,
            f"All required certifications verified ({', '.join(matched_certs)})."
            if cert_ok
            else f"Missing required certification(s): {', '.join(missing_certs)}.",
            mandatory=True,
        )

    # 6. Restricted Institution Policy Check (HR Review Flag — NEVER auto-rejects)
    flagged_inst = None
    for inst in restricted_institutions:
        iname = (inst.get("institution_name") or "").strip()
        if iname and (_fuzzy_match(iname, cand_uni) or iname.lower() in (raw_text or "").lower()):
            flagged_inst = inst
            break
    if flagged_inst:
        review_flags.append({
            "criterion": "Restricted Institution Policy",
            "institution": flagged_inst.get("institution_name", ""),
            "reason": flagged_inst.get("reason", "Listed under company policy"),
            "detail": f"Matched '{flagged_inst.get('institution_name')}'. Flagged for manual HR verification (not auto-rejected).",
        })

    # 7. Advisory-only notes (Preferred Universities, Gender/Age)
    if req_unis:
        uni_hit = any(_fuzzy_match(u, cand_uni) for u in req_unis)
        review_flags.append({
            "criterion": "Preferred University (Advisory)",
            "institution": cand_uni or "Unspecified",
            "reason": "Preferred university matched" if uni_hit else f"Preferred list: {', '.join(req_unis[:3])}",
            "detail": "Informational preference only; does not disqualify candidate.",
        })
    if req_gender != "Any" or req_age != "Any":
        review_flags.append({
            "criterion": "Demographic Preference (HR Advisory Only)",
            "institution": "",
            "reason": f"Gender: {req_gender} · Age: {req_age}",
            "detail": "Not used for automated rejection; HR reviews manually under fair-hiring policy.",
        })

    mandatory_passed = sum(1 for c in passed_checks if c["mandatory"])
    mandatory_failed = sum(1 for c in failed_checks if c["mandatory"])
    mandatory_total = mandatory_passed + mandatory_failed

    if mandatory_failed > 0:
        fulfills = False
        verdict = "DOES_NOT_FULFILL"
        failed_names = ", ".join(c["criterion"] for c in failed_checks if c["mandatory"])
        summary = f"Applicant does NOT fulfill company requirements ({mandatory_passed}/{mandatory_total} mandatory criteria met; failed: {failed_names})."
    elif flagged_inst:
        fulfills = False
        verdict = "PENDING_HR_VERIFICATION"
        summary = f"Applicant fulfills all {mandatory_total}/{mandatory_total} job criteria, but requires HR policy verification for {flagged_inst.get('institution_name')}."
    else:
        fulfills = True
        verdict = "FULFILLS_REQUIREMENTS"
        summary = f"Applicant fulfills ALL {mandatory_total}/{mandatory_total} mandatory company requirements for {job.get('title', 'this role')}."

    return {
        "fulfills_requirements": fulfills,
        "fulfillment_verdict": verdict,
        "mandatory_passed": mandatory_passed,
        "mandatory_total": mandatory_total,
        "passed_checks": passed_checks,
        "failed_checks": failed_checks,
        "review_flags": review_flags,
        "summary": summary,
    }
