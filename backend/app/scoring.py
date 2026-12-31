"""Score: 100 - (critical 25, high 15, medium 8, low 3), floor 0."""
WEIGHTS = {"critical": 25, "high": 15, "medium": 8, "low": 3}


def compute_score(findings):
    return max(0, 100 - sum(WEIGHTS.get(f["severity"], 0) for f in findings))


def risk_band(score):
    if score is None:
        return None
    if score >= 90:
        return "low"
    if score >= 70:
        return "medium"
    if score >= 40:
        return "high"
    return "critical"


def severity_counts(findings):
    counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    for f in findings:
        sev = f["severity"] if isinstance(f, dict) else f.severity
        if sev in counts:
            counts[sev] += 1
    return counts
