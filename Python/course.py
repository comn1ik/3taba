
import json
import time
import requests
from pathlib import Path
from collections import Counter
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE_URL = (
    "https://bstureg.imamu.edu.sa/"
    "StudentRegistrationSsb/ssb"
)

TERM = "144820"

subjects = {
    "عال": "علوم الحاسب",
    "نال": "نظم المعلومات",
    "تال": "تقنية المعلومات"
}

campuses = {
    "001": "طلاب",
    "003": "طالبات"
}

all_courses = []
failed_groups = []

for subject, subject_name in subjects.items():
    for campus, campus_name in campuses.items():

        print(f"\nSearching: {subject_name} - {campus_name}")

        try:
            with requests.Session() as session:

                retry = Retry(
                    total=2,
                    connect=2,
                    read=0,
                    backoff_factor=5,
                    allowed_methods=["GET"]
                )

                adapter = HTTPAdapter(max_retries=retry)
                session.mount("https://", adapter)

                session.headers.update({
                    "User-Agent": "Mozilla/5.0",
                    "Accept": "application/json, text/javascript, */*; q=0.01",
                    "X-Requested-With": "XMLHttpRequest",
                    "Referer": f"{BASE_URL}/classSearch/classSearch"
                })

                response = session.get(
                    f"{BASE_URL}/classSearch/classSearch",
                    timeout=30
                )

                response.raise_for_status()

                response = session.post(
                    f"{BASE_URL}/term/search?mode=search",
                    data={
                        "term": TERM,
                        "studyPath": "",
                        "studyPathText": "",
                        "startDatepicker": "",
                        "endDatepicker": ""
                    },
                    timeout=30
                )

                response.raise_for_status()

                params = {
                    "txt_subject": subject,
                    "txt_campus": campus,
                    "txt_term": TERM,
                    "startDatepicker": "",
                    "endDatepicker": "",
                    "pageOffset": 0,
                    "pageMaxSize": 10,
                    "sortColumn": "subjectDescription",
                    "sortDirection": "asc"
                }

                group_courses = {}

                while True:

                    response = session.get(
                        f"{BASE_URL}/searchResults/searchResults",
                        params=params,
                        timeout=30
                    )

                    response.raise_for_status()

                    result = response.json()

                    if not result.get("success"):
                        raise ValueError("Search failed")

                    rows = result.get("data") or []
                    total = int(result["totalCount"])

                    if not rows:
                        break

                    previous_count = len(group_courses)

                    for item in rows:

                        actual_subject = item.get("subject")

                        actual_campus = item.get(
                            "campusDescription", ""
                        )

                        if actual_subject != subject:
                            raise ValueError(
                                "Wrong subject returned"
                            )

                        if campus_name not in actual_campus:
                            raise ValueError(
                                "Wrong campus returned"
                            )

                        if item.get("term") != TERM:
                            raise ValueError(
                                "Wrong term returned"
                            )

                        crn = str(
                            item["courseReferenceNumber"]
                        )

                        group_courses[crn] = {
                            "id": item.get("id"),
                            "crn": crn,
                            "term": item.get("term"),
                            "termDesc": item.get("termDesc"),

                            "subject": item.get(
                                "subjectDescription"
                            ),

                            "courseNumber": item.get(
                                "courseNumber"
                            ),

                            "title": item.get("courseTitle"),

                            "credits": (
                                item["creditHours"]
                                if item.get("creditHours")
                                is not None
                                else item.get("creditHourLow", 0)
                            ),

                            "campus": actual_campus,

                            "seatsAvailable": item.get(
                                "seatsAvailable", 0
                            ),

                            "faculty": item.get("faculty") or [],

                            "instructor": "، ".join(
                                dict.fromkeys(
                                    f["displayName"]
                                    for f in (item.get("faculty") or [])
                                    if f.get("displayName")
                                )
                            ),

                            "meetings": item.get(
                                "meetingsFaculty", []
                            )
                        }

                    print(
                        f"Fetched {len(group_courses)} / {total}",
                        flush=True
                    )

                    if len(group_courses) >= total:
                        break

                    if len(group_courses) == previous_count:
                        raise ValueError("Repeated results")

                    params["pageOffset"] += len(rows)

                    time.sleep(1)

                if len(group_courses) != total:
                    raise ValueError("Incomplete results")

                all_courses.extend(group_courses.values())

                print(
                    f"SUCCESS: {len(group_courses)} sections"
                )

        except Exception as error:

            failed_groups.append(
                f"{subject_name} - {campus_name}"
            )

            print(f"ERROR: {error}")

        time.sleep(2)


if failed_groups:

    print("\nFailed groups:")

    for group in failed_groups:
        print(group)

    print("Old data files were NOT changed.")

    raise SystemExit(1)


unique_courses = {
    (course["term"], course["crn"]): course
    for course in all_courses
}

formatted_courses = list(unique_courses.values())

if not formatted_courses:
    raise SystemExit("No courses found. Files not changed.")


data_folder = (
    Path(__file__).resolve().parent.parent / "data"
)

data_folder.mkdir(parents=True, exist_ok=True)

json_file = data_folder / "course.json"
js_file = data_folder / "course-data.js"


with open(json_file, "w", encoding="utf-8") as f:

    json.dump(
        formatted_courses,
        f,
        ensure_ascii=False,
        indent=2
    )


with open(js_file, "w", encoding="utf-8") as f:

    f.write("window.COURSE_DATA = ")

    json.dump(
        formatted_courses,
        f,
        ensure_ascii=False,
        indent=2
    )

    f.write(";")


print("\n========== RESULTS ==========")

counts = Counter(
    (c["subject"], c["campus"])
    for c in formatted_courses
)

for group, count in counts.items():
    print(group, count)

print(f"\nTotal sections: {len(formatted_courses)}")

print("course.json updated")
print("course-data.js updated")
print("DONE")
