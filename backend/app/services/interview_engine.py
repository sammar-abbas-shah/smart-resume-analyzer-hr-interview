"""
AI Interview Question Generator & Answer Evaluator
- Generates randomized questions tailored specifically to BOTH:
  1. Candidate's Degree / Field of Study (Computer Science, Software Engineering, AI, Data Science,
     Information Technology, BBA/MBA, Economics, Finance, Accounting, etc.)
  2. Selected Job Title, Description, Required Skills, and Candidate CV
- Respects Difficulty (Easy | Medium | Hard), Count (5 | 10 | 15 | 20), and Type (Technical | General | Behavioral | Mixed).
"""

import random
import re
from typing import Any

# Degree / Field-of-Study specific question bank by difficulty
DEGREE_QUESTION_BANK: dict[str, dict[str, list[tuple[str, list[str]]]]] = {
    "computer_science": {
        "Easy": [
            ("From your {subject} degree, explain the difference between a stack and a queue and when to use each in {job_title}.", ["stack", "queue", "lifo", "fifo"]),
            ("What is database normalization in {subject}, and why is it important for {job_title}?", ["normalization", "redundancy", "table", "key"]),
            ("Explain object-oriented programming pillars you studied in {subject} with a quick example.", ["encapsulation", "inheritance", "polymorphism", "class"]),
        ],
        "Medium": [
            ("Applying algorithms from your {subject} background, how would you choose between a hash map and a balanced tree for a {job_title} feature?", ["hash", "complexity", "lookup", "order"]),
            ("How do indexing and query optimization concepts from {subject} improve backend performance in {job_title}?", ["index", "query", "performance", "scan"]),
            ("Explain how RESTful API design and stateless authentication work together in modern {job_title} systems.", ["rest", "stateless", "token", "api"]),
        ],
        "Hard": [
            ("Drawing on distributed systems and OS concepts from {subject}, how would you prevent race conditions and deadlocks in a high-concurrency {job_title} service?", ["lock", "concurrency", "transaction", "deadlock"]),
            ("Design a caching and horizontal scaling strategy for a {job_title} platform handling 10x traffic spikes.", ["cache", "scaling", "load", "consistency"]),
        ],
    },
    "ai_data": {
        "Easy": [
            ("From your {subject} studies, explain the difference between supervised and unsupervised learning in the context of {job_title}.", ["supervised", "labeled", "unsupervised", "clustering"]),
            ("What is overfitting in machine learning, and how do you detect it?", ["overfitting", "validation", "generalize", "train"]),
            ("Why is data cleaning and feature scaling essential before training a model for {job_title}?", ["cleaning", "missing", "scale", "features"]),
        ],
        "Medium": [
            ("Using your {subject} training, when would you prioritize precision over recall (or vice versa) in a {job_title} application?", ["precision", "recall", "false positive", "f1"]),
            ("How would you handle severe class imbalance in a dataset relevant to {job_title}?", ["imbalance", "weights", "smote", "f1"]),
            ("Walk through how TF-IDF or embeddings convert raw text into features for an NLP pipeline.", ["tfidf", "vector", "embedding", "token"]),
        ],
        "Hard": [
            ("Architect an end-to-end ML monitoring and drift-detection pipeline for a production {job_title} model.", ["drift", "monitoring", "retrain", "metrics"]),
            ("Critically compare linear models, gradient boosted trees, and transformer architectures for a latency-constrained {job_title} task.", ["latency", "trade-off", "transformer", "baseline"]),
        ],
    },
    "finance_business": {
        "Easy": [
            ("From your {subject} degree, explain the relationship between the income statement, balance sheet, and cash flow statement.", ["income", "balance", "cash flow", "revenue"]),
            ("What is working capital, and why does it matter in a {job_title} role?", ["working capital", "assets", "liabilities", "liquidity"]),
            ("How do budgeting and variance analysis support day-to-day decisions in {job_title}?", ["budget", "variance", "forecast", "cost"]),
        ],
        "Medium": [
            ("Applying your {subject} background, how would you evaluate the financial viability of a new project for {job_title}?", ["npv", "irr", "roi", "risk"]),
            ("Walk through how you reconcile discrepancies across monthly financial records.", ["reconcile", "audit", "ledger", "discrepancy"]),
        ],
        "Hard": [
            ("Using advanced {subject} principles, how would you model sensitivity and downside risk during high inflation for a {job_title} portfolio?", ["sensitivity", "risk", "inflation", "scenario"]),
            ("Design an internal control framework to prevent reporting errors and compliance gaps in {job_title}.", ["control", "compliance", "audit", "segregation"]),
        ],
    },
}

QUESTION_TEMPLATES = {
    "Technical": {
        "Easy": [
            ("What are the core fundamentals of {skill}, and where have you applied it for {job_title}?", ["{skill}", "basic", "example", "project"]),
            ("Define the role of {skill} in a {job_title} workflow.", ["{skill}", "workflow", "data", "system"]),
            ("How do you verify that your work using {skill} produces the expected output?", ["test", "verify", "output", "{skill}"]),
            ("What common mistakes should be avoided when working with {skill}?", ["error", "validation", "debug", "{skill}"]),
        ],
        "Medium": [
            ("How would you test and validate a production change involving {skill} in a {job_title} role?", ["test", "regression", "edge", "{skill}"]),
            ("Walk through how you would debug a performance bottleneck in a {job_title} project using {skill}.", ["profile", "bottleneck", "optimize", "{skill}"]),
            ("Design a practical approach to integrate {skill} with existing systems for {job_title}.", ["api", "integration", "architecture", "{skill}"]),
            ("Describe a scenario where {skill} failed unexpectedly and how you diagnosed and fixed it.", ["logs", "root cause", "fix", "{skill}"]),
        ],
        "Hard": [
            ("Architect a scalable, fault-tolerant solution for a high-load {job_title} problem using {skill}.", ["scale", "fault", "architecture", "{skill}"]),
            ("Critically evaluate the trade-offs of {skill} versus alternative approaches in enterprise {job_title} systems.", ["trade-off", "scalability", "security", "{skill}"]),
            ("A critical production failure occurs under peak load in a {skill} component. Detail your incident response and redesign.", ["incident", "rollback", "root cause", "{skill}"]),
            ("What security, privacy, and compliance risks arise when deploying {skill} at scale, and how do you mitigate them?", ["security", "compliance", "mitigate", "{skill}"]),
        ],
    },
    "Behavioral": {
        "Easy": [
            ("Tell me about a project you built during your {subject} degree or career, such as {project}, and your contribution.", ["project", "contribution", "result", "team"]),
            ("How do you organize your daily tasks and meet deadlines?", ["prioritize", "deadline", "schedule", "plan"]),
            ("Describe a time you received constructive feedback and how you responded.", ["feedback", "improve", "learn", "action"]),
        ],
        "Medium": [
            ("Using your experience with {project}, describe a disagreement with a teammate and how you resolved it.", ["disagreement", "listen", "compromise", "outcome"]),
            ("Tell me about a time requirements changed mid-project. How did you adapt?", ["adapt", "scope", "communicate", "deliver"]),
            ("Share an example of a mistake you made and the steps you took to prevent it from recurring.", ["mistake", "ownership", "fix", "process"]),
        ],
        "Hard": [
            ("Describe a high-stakes decision you had to make with incomplete data. What was the outcome?", ["decision", "risk", "data", "outcome"]),
            ("Describe a project that missed its goals. What root causes did you identify and how did you lead recovery?", ["root cause", "accountability", "recovery", "lesson"]),
            ("Walk through a conflict between quality standards and urgent business deadlines that you navigated.", ["quality", "business", "negotiate", "outcome"]),
        ],
    },
    "General": {
        "Easy": [
            ("How does your {qualification} in {subject} specifically prepare you for the {job_title} position?", ["{subject}", "foundation", "skills", "apply"]),
            ("What would you focus on learning in your first 30 days as a {job_title}?", ["learn", "team", "goals", "onboarding"]),
            ("How do you stay updated with developments relevant to {job_title}?", ["learning", "practice", "industry", "updates"]),
        ],
        "Medium": [
            ("What would you measure first to judge success in this {job_title} role?", ["measure", "kpi", "quality", "impact"]),
            ("How do you explain a complex {subject} topic to a non-technical stakeholder?", ["clarity", "business", "example", "communicate"]),
            ("How do you document your work so another team member can take over smoothly?", ["documentation", "clarity", "handoff", "standards"]),
        ],
        "Hard": [
            ("What emerging trends in {subject} do you believe will most disrupt {job_title} over the next 3 years?", ["trend", "impact", "adapt", "strategy"]),
            ("How do you make strategic build-vs-buy or tooling decisions with long-term cost in mind?", ["cost", "maintainability", "scale", "strategy"]),
            ("How would you establish quality standards across a growing cross-functional team?", ["standards", "review", "metrics", "culture"]),
        ],
    },
}


def _resolve_degree_domain(subject: str, job_title: str) -> str:
    combined = f"{subject} {job_title}".lower()
    if any(k in combined for k in ["artificial intelligence", "data science", "machine learning", "ai", "ml", "analytics", "data analyst"]):
        return "ai_data"
    if any(k in combined for k in ["finance", "accounting", "economics", "bba", "mba", "business", "commerce", "i.com"]):
        return "finance_business"
    return "computer_science"


def generate_interview_questions(
    job: dict[str, Any],
    extracted_cv: dict[str, Any],
    difficulty: str,
    num_questions: int,
    interview_type: str,
) -> list[dict[str, Any]]:
    skills = list(job.get("required_skills", [])) + list(extracted_cv.get("skills", []))
    skills = [s for s in dict.fromkeys(skills) if s] or ["problem solving", "system design", "data analysis"]
    projects = extracted_cv.get("projects") or ["your recent academic or professional project"]
    job_title = job.get("title", "this role")
    subject = extracted_cv.get("subject") or job.get("required_subject") or "your field"
    qualification = extracted_cv.get("qualification") or job.get("required_qualification") or "degree"

    pool_types = ["Technical", "Behavioral", "General"] if interview_type == "Mixed" else [interview_type]
    candidates = []

    # 1. Include Degree + Job specific questions first so every interview connects degree & job!
    if interview_type in ("Technical", "Mixed", "General"):
        domain = _resolve_degree_domain(subject, job_title)
        deg_templates = list(DEGREE_QUESTION_BANK[domain][difficulty])
        random.shuffle(deg_templates)
        for tmpl, kws in deg_templates[:2]:
            candidates.append({
                "category": "Technical" if interview_type != "General" else "General",
                "difficulty": difficulty,
                "question_text": tmpl.format(subject=subject, job_title=job_title, qualification=qualification),
                "expected_keywords": [k.lower() for k in kws],
            })

    # 2. Add randomized job-skill, behavioral, and general questions
    for cat in pool_types:
        templates = list(QUESTION_TEMPLATES[cat][difficulty])
        random.shuffle(templates)
        for tmpl, kws in templates:
            skill = random.choice(skills)
            project = random.choice(projects)
            q_text = tmpl.format(
                skill=skill,
                job_title=job_title,
                subject=subject,
                qualification=qualification,
                project=project,
            )
            resolved_kws = [k.format(skill=skill, subject=subject).lower() for k in kws]
            candidates.append({
                "category": cat,
                "difficulty": difficulty,
                "question_text": q_text,
                "expected_keywords": resolved_kws,
            })

    random.shuffle(candidates)

    idx = 0
    while len(candidates) < num_questions:
        skill = skills[idx % len(skills)]
        cat = pool_types[idx % len(pool_types)]
        candidates.append({
            "category": cat,
            "difficulty": difficulty,
            "question_text": f"[{difficulty}] Give a concrete example from your {subject} background of applying {skill} in a {job_title} scenario (#{idx + 1}).",
            "expected_keywords": [skill.lower(), subject.lower(), "example", "result"],
        })
        idx += 1

    selected = candidates[:num_questions]
    for i, item in enumerate(selected, start=1):
        item["question_number"] = i
    return selected


def evaluate_interview_answers(
    questions: list[dict[str, Any]],
    answers_map: dict[int, str],
) -> dict[str, Any]:
    per_question = []
    tech_scores, comm_scores, prob_scores, skill_scores = [], [], [], []
    answered_count = 0

    for q in questions:
        qid = q["id"]
        ans = (answers_map.get(qid) or "").strip()
        words = re.findall(r"\b\w+\b", ans.lower())
        word_count = len(words)
        kws = [k.lower() for k in q.get("expected_keywords", [])]

        if word_count == 0:
            per_question.append({"question_id": qid, "answer_text": "", "ai_score": 0.0, "ai_feedback": "No answer submitted for this question."})
            tech_scores.append(0.0)
            comm_scores.append(0.0)
            prob_scores.append(0.0)
            skill_scores.append(0.0)
            continue

        answered_count += 1
        kw_hits = sum(1 for k in kws if k in ans.lower())
        kw_ratio = kw_hits / max(len(kws), 1)
        length_score = min(10.0, 4.0 + (word_count / 12.0))
        relevance_score = min(10.0, 4.5 + kw_ratio * 5.5)
        structure_bonus = 1.0 if any(w in ans.lower() for w in ["because", "first", "then", "result", "tested", "compared", "example", "improved"]) else 0.0
        q_score = round(min(10.0, max(2.0, 0.45 * length_score + 0.45 * relevance_score + structure_bonus)), 1)

        matched_kws = [k for k in kws if k in ans.lower()]
        fb = (
            f"Addresses {', '.join(matched_kws[:3])} with {word_count} words. HR can verify technical depth."
            if matched_kws
            else f"Response provided ({word_count} words) but could include more concrete technical or degree-specific examples."
        )
        per_question.append({"question_id": qid, "answer_text": ans, "ai_score": q_score, "ai_feedback": fb})

        pct = q_score * 10.0
        if q["category"] == "Technical":
            tech_scores.append(pct)
            skill_scores.append(min(100.0, pct + 2.0))
        elif q["category"] == "Behavioral":
            comm_scores.append(pct)
            prob_scores.append(pct)
        else:
            comm_scores.append(pct)
            prob_scores.append(pct)
            skill_scores.append(pct)

    all_q_scores = [p["ai_score"] for p in per_question]
    overall_10 = round(sum(all_q_scores) / max(len(all_q_scores), 1), 1)
    avg_pct = round(overall_10 * 10.0, 1)

    technical_pct = round(sum(tech_scores) / len(tech_scores), 1) if tech_scores else avg_pct
    communication_pct = round(sum(comm_scores) / len(comm_scores), 1) if comm_scores else avg_pct
    problem_solving_pct = round(sum(prob_scores) / len(prob_scores), 1) if prob_scores else avg_pct
    relevant_skills_pct = round(sum(skill_scores) / len(skill_scores), 1) if skill_scores else avg_pct

    if overall_10 >= 8.0:
        strengths = "Clear structured reasoning connecting degree fundamentals with practical job examples."
        areas = "Provide even deeper quantitative impact metrics where applicable."
    elif overall_10 >= 6.0:
        strengths = "Solid foundational understanding and clear communication across most prompts."
        areas = "Expand answers with concrete production or academic project examples."
    else:
        strengths = "Attempted core interview questions with concise responses."
        areas = "Strengthen technical specificity, degree fundamentals, and complete all prompts."

    return {
        "overall_score": overall_10,
        "technical_score": technical_pct,
        "communication_score": communication_pct,
        "problem_solving_score": problem_solving_pct,
        "relevant_skills_score": relevant_skills_pct,
        "answered_count": answered_count,
        "total_questions": len(questions),
        "strengths": strengths,
        "areas_for_improvement": areas,
        "per_question": per_question,
    }
