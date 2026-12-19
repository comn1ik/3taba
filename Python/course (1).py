"""
سحب كل الشعب من تصفح الشعب (Banner 9) لجامعة الإمام.

الناتج:
  data/index.json              قائمة المواد والفروع ووقت آخر تحديث
  data/crn-index.json          كل رقم مرجعي -> ملف المادة اللي فيه
  data/subjects/<ملف>.json     شعب كل مادة لحالها (عشان الموقع ما يحمّل كل الجامعة مرة وحدة)

إذا فشلت مادة، يبقى ملفها القديم كما هو ولا تنحذف شعبها.
"""

import json
import os
import random
import string
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE_URL = os.environ.get(
    "BANNER_URL",
    "https://bstureg.imamu.edu.sa/StudentRegistrationSsb/ssb",
).rstrip("/")

# غيّره كل فصل، أو مرّره من GitHub Actions كمتغير TERM
TERM = os.environ.get("TERM_CODE", "144820")

PAGE_SIZE = 200          # صفحات أصغر = ردود أصغر وأقل عرضة للانقطاع
DELAY = float(os.environ.get("DELAY", "0.7"))  # ثواني بين الطلبات، لا تقللها كثير
MAX_FAIL_RATIO = 0.3     # لو فشل أكثر من 30% من المواد، لا نغيّر أي ملف

DATA = Path(__file__).resolve().parent.parent / "data"
SUBJECTS_DIR = DATA / "subjects"

DAYS = ["sunday", "monday", "tuesday", "wednesday",
        "thursday", "friday", "saturday"]


# ---------------------------------------------------------------------------
# الجلسة
# ---------------------------------------------------------------------------

def new_session():
    s = requests.Session()
    s.unique_id = "".join(random.choices(string.ascii_lowercase, k=5)) + \
        str(int(time.time() * 1000))
    retry = Retry(total=3, backoff_factor=3,
                  status_forcelist=[429, 500, 502, 503, 504],
                  allowed_methods=["GET", "POST"])
    s.mount("https://", HTTPAdapter(max_retries=retry))
    s.mount("http://", HTTPAdapter(max_retries=retry))
    s.headers.update({
        "User-Agent": "Mozilla/5.0 (3taba course sync)",
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": f"{BASE_URL}/classSearch/classSearch",
    })
    # هذي الخطوتين لازمة عشان Banner يربط الجلسة بالفصل
    s.get(f"{BASE_URL}/classSearch/classSearch", timeout=30).raise_for_status()
    s.post(f"{BASE_URL}/term/search?mode=search",
           data={"term": TERM, "studyPath": "", "studyPathText": "",
                 "startDatepicker": "", "endDatepicker": "",
                 "uniqueSessionId": s.unique_id},
           timeout=30).raise_for_status()
    return s


def as_json(r, what):
    """يحول الرد لـ JSON، ولو ما كان JSON يطبع أول جزء منه عشان نعرف وش رجع."""
    try:
        return r.json()
    except ValueError:
        snippet = " ".join(r.text[:400].split())
        raise ValueError(
            f"{what}: الرد مو JSON (status {r.status_code}, "
            f"url {r.url}) -> {snippet}")


def get_list(session, endpoint):
    """قوائم Banner الجاهزة (get_subject) مع التصفح بين الصفحات."""
    items, offset, size = [], 1, 100
    while True:
        r = session.get(f"{BASE_URL}/classSearch/{endpoint}",
                        params={"searchTerm": "", "term": TERM,
                                "offset": offset, "max": size,
                                "uniqueSessionId": session.unique_id,
                                "_": int(time.time() * 1000)},
                        timeout=30)
        r.raise_for_status()
        page = as_json(r, endpoint) or []
        items.extend(page)
        if len(page) < size:
            return items
        offset += 1
        time.sleep(DELAY)


# ---------------------------------------------------------------------------
# تنظيف بيانات الشعبة (نحذف الحقول اللي ما نحتاجها عشان الملفات تصغر)
# ---------------------------------------------------------------------------

def slim_meeting(m):
    mt = m.get("meetingTime") or {}
    out = {
        "beginTime": mt.get("beginTime"),
        "endTime": mt.get("endTime"),
        "meetingType": mt.get("meetingType"),
        "meetingTypeDescription": mt.get("meetingTypeDescription"),
        "building": mt.get("building"),
        "buildingDescription": mt.get("buildingDescription"),
        "room": mt.get("room"),
        "startDate": mt.get("startDate"),
        "endDate": mt.get("endDate"),
    }
    for d in DAYS:
        if mt.get(d):
            out[d] = True
    return {"meetingTime": {k: v for k, v in out.items() if v not in (None, "")}}


def slim_section(item):
    faculty = item.get("faculty") or []
    names = list(dict.fromkeys(
        f["displayName"] for f in faculty if f.get("displayName")))
    credits = item.get("creditHours")
    if credits is None:
        credits = item.get("creditHourLow", 0)
    return {
        "crn": str(item["courseReferenceNumber"]),
        "term": item.get("term"),
        "subjectCode": item.get("subject"),
        "subject": item.get("subjectDescription"),
        "courseNumber": item.get("courseNumber"),
        "section": item.get("sequenceNumber"),
        "title": item.get("courseTitle"),
        "credits": credits,
        "scheduleType": item.get("scheduleTypeDescription"),
        "campus": item.get("campusDescription", ""),
        "seatsAvailable": item.get("seatsAvailable"),
        "maxEnrollment": item.get("maximumEnrollment"),
        "enrollment": item.get("enrollment"),
        "waitAvailable": item.get("waitAvailable"),
        "waitCount": item.get("waitCount"),
        "open": item.get("openSection"),
        "instructor": "، ".join(names),
        "meetings": [slim_meeting(m) for m in (item.get("meetingsFaculty") or [])],
    }


# ---------------------------------------------------------------------------
# سحب مادة وحدة كاملة
# ---------------------------------------------------------------------------

def search(session, code=None):
    """بحث في تصفح الشعب. code=None يعني كل شعب الفصل."""
    # لازم نصفّر نموذج البحث قبل كل بحث جديد، وإلا Banner يرجّع نتائج البحث السابق
    session.post(f"{BASE_URL}/classSearch/resetDataForm",
                 data={"uniqueSessionId": session.unique_id}, timeout=30)

    params = {
        "txt_subject": code or "", "txt_term": TERM,
        "startDatepicker": "", "endDatepicker": "",
        "uniqueSessionId": session.unique_id,
        "pageOffset": 0, "pageMaxSize": PAGE_SIZE,
        "sortColumn": "subjectDescription", "sortDirection": "asc",
    }
    sections, total = {}, None

    while True:
        # السيرفر أحياناً يقطع الرد في النص، فنعيد نفس الصفحة كم مرة قبل ما نستسلم
        for attempt in range(1, 5):
            try:
                r = session.get(f"{BASE_URL}/searchResults/searchResults",
                                params=params, timeout=90)
                r.raise_for_status()
                result = as_json(r, "searchResults")
                if not result.get("success"):
                    raise ValueError("Banner رجّع success=false")
                break
            except Exception as e:
                if attempt == 4:
                    raise
                print(f"  صفحة {params['pageOffset']}: محاولة {attempt} فشلت، "
                      f"أعيد... ({str(e)[:120]})", flush=True)
                time.sleep(5 * attempt)

        total = int(result.get("totalCount") or 0)
        rows = result.get("data") or []
        before = len(sections)

        for item in rows:
            if code and item.get("subject") != code:
                raise ValueError(f"رجعت مادة غلط: {item.get('subject')}")
            if item.get("term") != TERM:
                raise ValueError(f"رجع فصل غلط: {item.get('term')}")
            sec = slim_section(item)
            sections[sec["crn"]] = sec

        if code is None:
            print(f"  {len(sections)} / {total}", flush=True)

        if not rows or len(sections) >= total:
            break
        if len(sections) == before:
            raise ValueError("نتائج مكررة، التصفح علق")

        params["pageOffset"] += len(rows)
        time.sleep(DELAY)

    if len(sections) != total:
        raise ValueError(f"ناقص: {len(sections)} من {total}")

    return list(sections.values())


def fetch_subject(session, code):
    return search(session, code)


def fetch_whole_term(session):
    """خطة بديلة: نسحب كل شعب الفصل مرة وحدة ونقسمها حسب المادة."""
    by_subject = {}
    for sec in search(session, None):
        by_subject.setdefault(sec["subjectCode"], []).append(sec)
    subjects = [{"code": c, "description": secs[0].get("subject") or c}
                for c, secs in by_subject.items()]
    return subjects, by_subject


# ---------------------------------------------------------------------------
# الملفات
# ---------------------------------------------------------------------------

def file_id(code):
    # رموز المواد عربية (عال، نال...)، نحولها لاسم ملف إنجليزي ثابت
    return code.encode("utf-8").hex()


def read_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write_json(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")),
                   encoding="utf-8")
    tmp.replace(path)


def term_description(session):
    try:
        r = session.get(f"{BASE_URL}/classSearch/getTerms",
                        params={"searchTerm": "", "offset": 1, "max": 20},
                        timeout=30)
        for t in r.json() or []:
            if t.get("code") == TERM:
                return t.get("description")
    except Exception:
        pass
    return None


def main():
    session = new_session()

    prefetched = {}
    try:
        subjects = get_list(session, "get_subject")
    except Exception as e:
        print(f"تعذر جلب قائمة المواد: {e}", flush=True)
        print("أجرب أسحب كل الفصل مرة وحدة بدلها...", flush=True)
        session = new_session()
        subjects, prefetched = fetch_whole_term(session)

    print(f"عدد المواد في الفصل {TERM}: {len(subjects)}", flush=True)
    if not subjects:
        sys.exit("ما رجعت أي مادة. الملفات ما تغيرت.")

    old_index = read_json(DATA / "index.json", {})
    old_crns = read_json(DATA / "crn-index.json", {})
    old_subjects = {s["code"]: s for s in old_index.get("subjects", [])
                    if old_index.get("term") == TERM}

    results, failed = {}, []

    for i, subj in enumerate(subjects, 1):
        code, name = subj["code"], subj.get("description", subj["code"])
        if code in prefetched:
            results[code] = prefetched[code]
            print(f"[{i}/{len(subjects)}] {name}: {len(results[code])} شعبة",
                  flush=True)
            continue
        for attempt in (1, 2):
            try:
                results[code] = fetch_subject(session, code)
                print(f"[{i}/{len(subjects)}] {name}: {len(results[code])} شعبة",
                      flush=True)
                break
            except Exception as e:
                print(f"[{i}/{len(subjects)}] {name}: خطأ ({e})", flush=True)
                if attempt == 1:
                    time.sleep(10)
                    try:
                        session = new_session()   # الجلسة ممكن انتهت
                    except Exception as e2:
                        print(f"  فشل فتح جلسة جديدة: {e2}", flush=True)
                else:
                    failed.append(code)
        time.sleep(DELAY)

    if len(failed) > len(subjects) * MAX_FAIL_RATIO:
        print(f"فشلت {len(failed)} مادة من {len(subjects)}. ما غيرت أي ملف.")
        sys.exit(1)

    SUBJECTS_DIR.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")

    index_subjects, crn_index, campuses = [], {}, set()
    term_desc = term_description(session)

    for subj in subjects:
        code, name = subj["code"], subj.get("description", subj["code"])
        fid = file_id(code)

        if code in results:
            sections = results[code]
            if not sections:
                continue                     # مادة ما لها شعب هالفصل
            write_json(SUBJECTS_DIR / f"{fid}.json", sections)
            updated = now
            if sections[0].get("subject"):
                name = sections[0]["subject"]
        else:
            # فشلت: نخلي الملف القديم وأرقامه المرجعية
            old = old_subjects.get(code)
            if not old:
                continue
            sections = read_json(SUBJECTS_DIR / f"{fid}.json", [])
            updated = old.get("updatedAt")

        for s in sections:
            crn_index[s["crn"]] = fid
            if s.get("campus"):
                campuses.add(s["campus"])

        index_subjects.append({
            "code": code, "name": name, "file": fid,
            "count": len(sections), "updatedAt": updated,
            "stale": code not in results,
        })

    # نحذف ملفات المواد اللي ما عادت موجودة
    keep = {s["file"] for s in index_subjects}
    for f in SUBJECTS_DIR.glob("*.json"):
        if f.stem not in keep:
            f.unlink()

    index_subjects.sort(key=lambda s: s["name"])

    write_json(DATA / "crn-index.json", crn_index)
    write_json(DATA / "index.json", {
        "term": TERM,
        "termDesc": term_desc,
        "updatedAt": now,
        "sectionCount": len(crn_index),
        "subjects": index_subjects,
        "campuses": sorted(campuses),
        "failed": failed,
    })

    print(f"\nالمواد: {len(index_subjects)}  الشعب: {len(crn_index)}  "
          f"الفاشلة: {len(failed)}")
    print("DONE")


if __name__ == "__main__":
    main()
