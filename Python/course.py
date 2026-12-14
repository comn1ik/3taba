import json
import time
from pathlib import Path
from urllib.parse import urlencode
import requests

print("START", flush=True)

session = requests.Session()
session.headers.update({
    "User-Agent": "Mozilla/5.0",
    "Accept": "application/json, text/javascript, */*; q=0.01",
    "X-Requested-With": "XMLHttpRequest",
    "Referer": "https://bstureg.imamu.edu.sa/StudentRegistrationSsb/ssb/classSearch/classSearch"
})

base_url = "https://bstureg.imamu.edu.sa/StudentRegistrationSsb/ssb"

# 1. فتح صفحة البحث ثم تثبيت الترم في الجلسة
session.get(f"{base_url}/classSearch/classSearch", timeout=20)
term_resp = session.post(
    f"{base_url}/term/search?mode=search",
    data={
        "term": "144820",
        "studyPath": "",
        "studyPathText": "",
        "startDatepicker": "",
        "endDatepicker": ""
    },
    timeout=20
)
print("حالة تثبيت الترم:", term_resp.status_code, flush=True)

# 2. جلب نتائج الشعب على دفعات
search_url = f"{base_url}/searchResults/searchResults"
params = {
    "txt_subject": "عال",
    "txt_campus": "003",
    "txt_term": "144820",
    "startDatepicker": "",
    "endDatepicker": "",
    "uniqueSessionId": "qiyi81797202106555",
    "pageOffset": 0,
    "pageMaxSize": 50,
    "sortColumn": "subjectDescription",
    "sortDirection": "asc"
}

all_rows = []

while True:
    full_url = f"{search_url}?{urlencode(params)}"
    response = session.get(full_url, timeout=20)
    response.raise_for_status()

    data_json = response.json()
    rows = data_json.get("data") or []

    if not rows:
        print("لم يتم العثور على صفوف. الاستجابة:", data_json, flush=True)
        break

    all_rows.extend(rows)
    total_count = data_json.get("totalCount") or len(all_rows)
    print(f"تم جلب {len(all_rows)} من {total_count}", flush=True)

    params["pageOffset"] += params["pageMaxSize"]
    if params["pageOffset"] >= total_count:
        break

    time.sleep(0.4)

formatted_courses = []
for item in all_rows:
    formatted_courses.append({
        "id": item.get("id"),
        "crn": str(item.get("courseReferenceNumber", "")).strip(),
        "term": item.get("term", ""),
        "termDesc": item.get("termDesc", ""),
        "subject": item.get("subjectDescription") or item.get("subject") or "",
        "courseNumber": item.get("courseNumber", ""),
        "title": item.get("courseTitle") or item.get("courseDescription") or "",
        "credits": item.get("creditHours") if item.get("creditHours") is not None else item.get("creditHourLow", 0),
        "campus": item.get("campusDescription", ""),
        "seatsAvailable": item.get("seatsAvailable", 0),
        "meetings": item.get("meetingsFaculty", [])
    })

output_file = Path(__file__).resolve().parent.parent / "data" / "course.json"
output_file.parent.mkdir(parents=True, exist_ok=True)

with open(output_file, "w", encoding="utf-8") as f:
    json.dump(formatted_courses, f, ensure_ascii=False, indent=2)

print(f"تم حفظ {len(formatted_courses)} شعبة في {output_file}", flush=True)