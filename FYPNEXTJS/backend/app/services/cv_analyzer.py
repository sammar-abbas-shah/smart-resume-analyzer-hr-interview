"""
AI CV Analyzer Service
- Automatically analyzes uploaded CVs against the selected Job's HR requirements.
- Produces clear, itemized rejection reasons whenever a CV is rejected/ineligible.
- Flags Restricted Institutions for HR review (never auto-rejects on institution alone).
"""

from difflib import SequenceMatcher
from typing import Any
from app.constants import EXPERIENCE_BOUNDS, QUALIFICATION_RANK
from app.services.ml_inference import ml_model


def _fuzzy_contains(needle: str, haystack: str) -> float:
    n = needle.strip().lower()
    h = haystack.strip().lower()
    if not n or not h:
        return 0.0
    if n in h or h in n:
        return 1.0
    return SequenceMatcher(None, n, h).ratio()


def analyze_cv_against_job(
    extracted: dict[str, Any],
    raw_text: str,
    job: dict[str, Any],
    restricted_institutions: list[dict[str, Any]],
) -> dict[str, Any]:
    req_qual = (job.get("required_qualification") or "").strip()
    req_subj = (job.get("required_subject") or "").strip()
    req_exp = (job.get("required_experience") or "").strip()
    req_skills = [s.strip() for s in job.get("required_skills", []) if s.strip()]
    req_certs = [c.strip() for c in job.get("required_certifications", []) if c.strip() and c.lower() != "none required"]

    cand_qual = (extracted.get("qualification") or "").strip()
    cand_subj = (extracted.get("subject") or "").strip()
    cand_uni = (extracted.get("university") or "").strip()
    cand_exp = extracted.get("experience_years")
    cand_skills = [s.strip() for s in extracted.get("skills", []) if s.strip()]
    cand_certs = [c.strip() for c in extracted.get("certifications", []) if c.strip()]

    matched: list[str] = []
    missing: list[str] = []
    pending_reasons: list[str] = []
    rejection_reasons: list[str] = []

    # 1. Education / Qualification Match
    if not cand_qual:
        education_match = 0.0
        pending_reasons.append("Qualification could not be identified automatically from the uploaded CV.")
        missing.append(f"Qualification: Required {req_qual} (not detected in CV)")
    else:
        req_rank = QUALIFICATION_RANK.get(req_qual, 0)
        cand_rank = QUALIFICATION_RANK.get(cand_qual, 0)
        if cand_qual.lower() == req_qual.lower() or (req_rank > 0 and cand_rank >= req_rank):
            education_match = 100.0
            matched.append(f"Qualification: {cand_qual} satisfies {req_qual}")
        else:
            education_match = round((cand_rank / max(req_rank, 1)) * 60.0, 1) if req_rank > 0 else 0.0
            msg = f"Qualification mismatch — Job requires {req_qual}, but CV lists {cand_qual}."
            missing.append(msg)
            rejection_reasons.append(msg)

    # 2. Subject / Degree Match
    if not cand_subj:
        subject_match = 0.0
        pending_reasons.append("Subject / Field of study is unclear or missing in the uploaded CV.")
        missing.append(f"Subject: Required {req_subj} (not detected in CV)")
    else:
        sim = _fuzzy_contains(req_subj, cand_subj)
        req_words = set(req_subj.lower().replace("bs ", "").replace("ms ", "").split())
        cand_words = set(cand_subj.lower().replace("bs ", "").replace("ms ", "").split())
        overlap = len(req_words & cand_words) / max(len(req_words), 1)
        if sim >= 0.72 or overlap >= 0.6:
            subject_match = 100.0
            matched.append(f"Subject: {cand_subj} matches {req_subj}")
        else:
            subject_match = round(max(sim, overlap) * 50.0, 1)
            msg = f"Subject / Degree mismatch — Job requires {req_subj}, but CV lists {cand_subj}."
            missing.append(msg)
            rejection_reasons.append(msg)

    # 3. Experience Match
    if cand_exp is None:
        experience_match = 0.0
        pending_reasons.append("Work experience duration could not be identified from the uploaded CV.")
        missing.append(f"Experience: Required {req_exp} (not detected in CV)")
    else:
        min_exp, _ = EXPERIENCE_BOUNDS.get(req_exp, (0.0, 50.0))
        if float(cand_exp) >= min_exp:
            experience_match = 100.0
            matched.append(f"Experience: {cand_exp:g} years meets {req_exp}")
        else:
            experience_match = round(min(100.0, (float(cand_exp) / max(min_exp, 1.0)) * 80.0), 1)
            msg = f"Experience below requirement — Job requires {req_exp}, but CV shows {cand_exp:g} years."
            missing.append(msg)
            rejection_reasons.append(msg)

    # 4. Skills Match
    if not req_skills:
        skills_match = 100.0
        matched.append("Skills: No mandatory skills specified")
    else:
        cand_skills_lower = {s.lower() for s in cand_skills}
        raw_lower = (raw_text or "").lower()
        found_req = []
        missing_req = []
        for rs in req_skills:
            if rs.lower() in cand_skills_lower or rs.lower() in raw_lower:
                found_req.append(rs)
            else:
                missing_req.append(rs)
        skills_match = round((len(found_req) / len(req_skills)) * 100.0, 1)
        if found_req:
            matched.append(f"Matched skills ({len(found_req)}/{len(req_skills)}): {', '.join(found_req)}")
        if missing_req:
            msg = f"Missing required skills ({len(missing_req)}/{len(req_skills)}): {', '.join(missing_req)}."
            missing.append(msg)
            if skills_match < 50.0:
                rejection_reasons.append(msg)

    # 5. Certifications Match
    if not req_certs:
        certification_match = 100.0
    else:
        cand_certs_lower = " ".join(cand_certs).lower() + " " + (raw_text or "").lower()
        found_c = [c for c in req_certs if c.lower() in cand_certs_lower]
        missing_c = [c for c in req_certs if c.lower() not in cand_certs_lower]
        certification_match = round((len(found_c) / len(req_certs)) * 100.0, 1)
        if found_c:
            matched.append(f"Certifications matched: {', '.join(found_c)}")
        if missing_c:
            msg = f"Missing required certifications: {', '.join(missing_c)}."
            missing.append(msg)
            if certification_match < 50.0:
                rejection_reasons.append(msg)

    # 6. Restricted Institution Policy Check (FLAG FOR HR REVIEW — NEVER AUTO-REJECT ON INSTITUTION ALONE)
    inst_status = "Clear"
    inst_note = "No restricted institution policy conflict detected."
    for r_inst in restricted_institutions:
        r_name = r_inst.get("institution_name", "").strip()
        r_loc = r_inst.get("location", "").strip()
        r_reason = r_inst.get("reason", "").strip() or "Company recruitment policy verification required."
        if not r_name:
            continue
        sim_uni = _fuzzy_contains(r_name, cand_uni)
        in_raw = r_name.lower() in (raw_text or "").lower()
        if sim_uni >= 0.72 or in_raw:
            inst_status = "Flagged for HR Review"
            loc_str = f", {r_loc}" if r_loc else ""
            inst_note = (
                f"CV match: {r_name}{loc_str}. Policy note: {r_reason} "
                f"(Flagged for HR manual verification; not automatically rejected.)"
            )
            pending_reasons.append(inst_note)
            break

    # 7. ML Model Inference (Trained on Resume.csv)
    job_text = f"{job.get('title', '')} {job.get('description', '')} {req_subj} {' '.join(req_skills)}"
    ml_pred = ml_model.predict_category(raw_text or " ".join(cand_skills + [cand_subj]))
    semantic_ml_score = ml_model.semantic_job_similarity(
        raw_text or f"{cand_qual} {cand_subj} {' '.join(cand_skills)}",
        job_text,
    )

    overall_match = round(
        0.25 * education_match
        + 0.25 * subject_match
        + 0.20 * experience_match
        + 0.25 * skills_match
        + 0.05 * certification_match,
        1,
    )

    # Determine Advisory Status & Detailed Explanation
    if inst_status == "Flagged for HR Review":
        status = "Pending HR Review"
        explanation = inst_note
        recommendation = "Manual HR verification required for restricted institution policy before final decision."
    elif pending_reasons and not rejection_reasons:
        status = "Pending HR Review"
        explanation = "Pending HR Review because: " + " ".join(f"({i+1}) {r}" for i, r in enumerate(pending_reasons))
        recommendation = "CV extraction is incomplete. HR should review the original CV and verify missing fields."
    elif rejection_reasons or overall_match < 65.0:
        status = "Ineligible"
        reasons_list = list(rejection_reasons)
        if not reasons_list:
            reasons_list.append(f"Overall requirement match ({overall_match}%) is below the 65% eligibility threshold.")
        explanation = "Rejected / Ineligible due to: " + " ".join(f"({i+1}) {r}" for i, r in enumerate(reasons_list))
        recommendation = "Advisory: Candidate does not satisfy all posted requirements. Retained in HR Manual Audit queue for verification or override."
    else:
        status = "Eligible"
        explanation = (
            f"Eligible: Candidate satisfies qualification ({cand_qual}), degree/subject ({cand_subj}), "
            f"experience, and skills requirements ({overall_match}% overall match)."
        )
        recommendation = "Advisory: Eligible for HR approval and AI Interview invitation."

    return {
        "overall_match": overall_match,
        "education_match": education_match,
        "subject_match": subject_match,
        "experience_match": experience_match,
        "skills_match": skills_match,
        "certification_match": certification_match,
        "semantic_ml_score": semantic_ml_score,
        "predicted_category": ml_pred["predicted_category"],
        "ml_top_categories": ml_pred["top_categories"],
        "institution_policy_status": inst_status,
        "institution_policy_note": inst_note,
        "extracted": extracted,
        "matched_requirements": matched,
        "missing_requirements": missing,
        "eligibility_explanation": explanation,
        "ai_recommendation": recommendation,
        "status": status,
    }
