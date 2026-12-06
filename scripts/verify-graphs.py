import pathlib
import re
import sys


def main() -> int:
    root = pathlib.Path(__file__).resolve().parent.parent
    bg_path = root / "system-graphs" / "backend-graph.cypher"
    gm_path = root / "system-graphs" / "graph-master.cypher"

    bg = bg_path.read_text(encoding="utf-8")
    gm = gm_path.read_text(encoding="utf-8")

    errors: list[str] = []
    warnings: list[str] = []

    for label, text in [("backend-graph.cypher", bg), ("graph-master.cypher", gm)]:
        stripped = text.strip()
        body = stripped[:-1] if stripped.endswith(";") else stripped
        if ";" in body:
            errors.append(f"[E] Mid-file semicolon detected in {label}")

    funcs: dict[str, dict[str, str]] = {}
    for m in re.finditer(r"MERGE\s+\(\w+:Function\s*\{([^}]+)\}\)", bg):
        body = m.group(1)
        id_m = re.search(r'id:\s*"([^"]+)"', body)
        roles_m = re.search(r'roles:\s*"([^"]*)"', body)
        input_m = re.search(r'input:\s*"([^"]*)"', body)
        if not id_m:
            continue
        fid = id_m.group(1)
        if not roles_m or not roles_m.group(1):
            errors.append(f"[E] Function {fid} missing non-empty roles property")
        funcs[fid] = {
            "roles": roles_m.group(1) if roles_m else "",
            "input": input_m.group(1) if input_m else "",
        }

    steps = set(re.findall(r'MERGE\s+\(\w+:WorkflowStep\s*\{[^}]*id:\s*"([^"]+)"', bg))
    ui_nodes = set(re.findall(r'MERGE\s+\(\w+:UINode\s*\{[^}]*id:\s*"([^"]+)"', gm))

    for m in re.finditer(r"MERGE\s+\(\w+:UINode\s*\{([^}]+)\}\)", gm):
        body = m.group(1)
        if re.search(r'\bname:\s*"', body) or re.search(r'\bgoal:\s*"', body):
            warnings.append("[E] :UINode property drift (used name/goal instead of route/title)")

    referenced: set[str] = set()
    edge_count = 0
    for m in re.finditer(r":(MUTATES_STATE|NAVIGATES_TO)\s*\{([^}]+)\}", gm):
        edge_count += 1
        kind, body = m.group(1), m.group(2)
        act = (re.search(r'action:\s*"([^"]*)"', body) or [None, ""])[1]
        tf = (re.search(r'targetFunction:\s*"([^"]*)"', body) or [None, ""])[1]
        ts = (re.search(r'targetStep:\s*"([^"]*)"', body) or [None, ""])[1]
        rr = (re.search(r'requiredRole:\s*"([^"]*)"', body) or [None, ""])[1]
        sends = (re.search(r'sends:\s*"([^"]*)"', body) or [None, ""])[1]

        if tf:
            referenced.add(tf)
            if tf not in funcs:
                errors.append(f"[A] UI edge {act} references missing function {tf}")
                continue
            be = funcs[tf]
            if rr != be["roles"]:
                if rr == "PUBLIC" and be["roles"] != "PUBLIC":
                    errors.append(f"[B] Role security hole on {act}: UI={rr}, BE={be['roles']}")
                else:
                    warnings.append(f"[B] Role parity note on {act}: UI={rr}, BE={be['roles']}")
            if sends != be["input"]:
                errors.append(f"[C] Input mismatch on {act}: UI='{sends}', BE='{be['input']}'")
        elif ts:
            if ts not in steps:
                errors.append(f"[A] UI edge {act} references missing WorkflowStep {ts}")
        elif kind == "MUTATES_STATE":
            errors.append(f"[A] MUTATES_STATE edge {act} has neither targetFunction nor targetStep")

    orphans = sorted(set(funcs.keys()) - referenced)
    for o in orphans:
        warnings.append(f"[D] Orphan backend function (called internally or via boundary): {o}")

    print(f"UI Nodes: {len(ui_nodes)} | Backend Functions: {len(funcs)} | WorkflowSteps: {len(steps)} | Action Edges: {edge_count}")
    print(f"Errors: {len(errors)} | Warnings: {len(warnings)}")
    for e in errors:
        print("ERROR:", e)
    for w in warnings:
        print("WARN:", w)

    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
