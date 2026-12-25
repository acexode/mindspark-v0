"""Checking the IGCSE answer keys by having them solved again by someone who can't see them.
  python scripts/igcse/blind.py ask <topic> <out.json>       the questions of a topic without keys, options mixed
  python scripts/igcse/blind.py compare <topic> <answers.json> [more]   only what disagrees
answers.json: {"<question id>": "<option text number, 1 to 4>" or a value; "<paper id>/<part>": "typed answer"}. A disagreement is read by a person."""
import glob, hashlib, json, math, re, sys
ROOT = "content/subjects/igcse-mathematics/topics"
def load(topic, kind):
    for f in sorted(glob.glob(f"{ROOT}/{topic}/*.{kind}.json")):
        yield from json.load(open(f, encoding="utf-8"))["questions"]
def order(q):
    return sorted(q["options"], key=lambda o: hashlib.md5((q["id"] + o["id"]).encode()).hexdigest())
def ask(topic):
    out = []
    for q in load(topic, "questions"):
        one = {"id": q["id"], "stem": q["stem"]}
        for k in ("media", "table"):
            if q.get(k): one[k] = q[k]
        if q["type"] == "mcq": one["options"] = {str(i + 1): o["text"] for i, o in enumerate(order(q))}
        else: one["type"] = q["type"]; one["unit"] = q.get("unit")
        out.append(one)
    for q in load(topic, "papers"):
        keep = {k: v for k, v in q.items() if k in ("id", "stem", "media", "table", "calculator")}
        keep["parts"] = [{k: v for k, v in p.items() if k in ("id", "label", "stem", "text", "prompt", "marks", "media")} | {"kind": p.get("answer", {}).get("kind"), "accuracy": p.get("answer", {}).get("accuracy")} for p in q["parts"]]
        out.append(keep)
    return out
def number(text):
    """A typed value as a float, or None when it isn't one."""
    t = re.sub(r"[$\\s,°]|cm|km|m/s", "", str(text)).replace("^", "**").replace("√", "sqrt").replace("π", "pi").replace("×", "*").replace("÷", "/").replace("−", "-")
    t = re.sub(r"(?<=[\d)])(?=sqrt|pi|\()", "*", t); t = re.sub(r"sqrt(\d+)", r"sqrt(\1)", t)
    try: return float(eval(t, {"__builtins__": {}}, {"sqrt": math.sqrt, "pi": math.pi, "sin": lambda d: math.sin(math.radians(d)), "cos": lambda d: math.cos(math.radians(d)), "tan": lambda d: math.tan(math.radians(d)), "asin": lambda v: math.degrees(math.asin(v)), "acos": lambda v: math.degrees(math.acos(v)), "atan": lambda v: math.degrees(math.atan(v)), "sqrt": math.sqrt, "cbrt": lambda v: v ** (1 / 3)}))
    except Exception: return None
def same_expression(a, b):
    """Equal for three choices of the letters. "d = 5m/3" is compared by its right-hand side."""
    a, b = (str(t).split("=")[-1] for t in (a, b))
    for turn in (1.7, 2.3, 3.1):
        put = lambda t: re.sub(r"(?<![a-zA-Z])([a-zA-Z])(?![a-zA-Z])", lambda m: f"({turn + (ord(m[1]) % 13) / 7})", re.sub(r"(?<=[\d)a-zA-Z])\s*(?=\()|(?<=\d)(?=[a-zA-Z])|(?<=\))(?=[a-zA-Z])", "*", re.sub(r"(?<![a-z])([a-z])(?=[a-z](?![a-z]))", r"\1*", t.replace("sqrt(", "√("))))
        if not close(put(a), put(b)): return False
    return True
def close(a, b):
    x, y = number(a), number(b)
    return x is not None and y is not None and abs(x - y) <= max(1e-9, abs(y) * 0.002)
def compare(topic, answers):
    bad = missing = 0
    for q in load(topic, "questions"):
        got = answers.get(q["id"])
        if got is None: missing += 1; continue
        if q["type"] == "mcq":
            o = order(q); i = int(got) - 1 if str(got).isdigit() else -1
            right = 0 <= i < 4 and o[i]["id"] == q["correctOptionId"]
            if not right: bad += 1; print("DIFFER", q["id"], "| solver:", o[i]["text"] if 0 <= i < 4 else got, "| key:", next(x["text"] for x in o if x["id"] == q["correctOptionId"]))
        elif not close(got, q["correctValue"]): bad += 1; print("NUMERIC", q["id"], "| solver:", got, "| key:", q.get("correctValue"), q.get("tolerance", ""))
    for q in load(topic, "papers"):
        for p in q["parts"]:
            key = f"{q['id']}/{p.get('id', p.get('label'))}"
            if p["answer"].get("kind") == "written": continue
            if answers.get(key) is None: missing += 1
            elif not ("value" in p["answer"] and (close(answers[key], p["answer"]["value"]) or same_expression(answers[key], p["answer"]["value"]))): print("PART", key, "| solver:", answers.get(key), "| key:", json.dumps({k: v for k, v in p["answer"].items() if k != "kind"}, ensure_ascii=False))
    print(f"{bad} differ, {missing} missing")
if __name__ == "__main__":
    if sys.argv[1] == "ask": json.dump(ask(sys.argv[2]), open(sys.argv[3], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    else: sys.stdout.reconfigure(encoding="utf-8"); compare(sys.argv[2], {k: v for f in sys.argv[3:] for k, v in json.load(open(f, encoding="utf-8")).items()})
