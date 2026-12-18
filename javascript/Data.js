const CourseDataStore = (() => {

    const DAY_NAME_TO_INDEX = {
        "الأحد": 0, "الاحد": 0, "sunday": 0, "sun": 0, "u": 0,
        "الإثنين": 1, "الاثنين": 1, "monday": 1, "mon": 1, "m": 1,
        "الثلاثاء": 2, "tuesday": 2, "tue": 2, "t": 2,
        "الأربعاء": 3, "الاربعاء": 3, "wednesday": 3, "wed": 3, "w": 3,
        "الخميس": 4, "thursday": 4, "thu": 4, "r": 4,
        "الجمعة": 5, "friday": 5, "fri": 5, "f": 5,
        "السبت": 6, "saturday": 6, "sat": 6, "s": 6
    };

    let cachedCourses = null;

    function parseTime(rawTime) {

        if (rawTime == null) return null;

        const str = String(rawTime).trim();

        const compact = str.match(/^(\d{2})(\d{2})$/);

        if (compact) {
            const h = Number(compact[1]);
            const m = Number(compact[2]);

            return h < 24 && m < 60 ? h * 60 + m : null;
        }

        const colon = str.match(
            /^(\d{1,2}):(\d{2})\s*(ص|م|am|pm)?$/i
        );

        if (colon) {

            let hour = Number(colon[1]);
            const minute = Number(colon[2]);
            const period = (colon[3] || "").toLowerCase();

            if ((period === "م" || period === "pm") && hour < 12) {
                hour += 12;
            }

            if ((period === "ص" || period === "am") && hour === 12) {
                hour = 0;
            }

            return hour < 24 && minute < 60
                ? hour * 60 + minute
                : null;
        }

        return null;
    }

    function extractMeetingSlots(rawCourse) {

        const slots = [];

        const rawMeetings = Array.isArray(rawCourse.meetings)
            ? rawCourse.meetings
            : Array.isArray(rawCourse.meetingsFaculty)
                ? rawCourse.meetingsFaculty
                : [];

        function addSlot(day, start, end, mt = {}) {

    if (start === null || end === null || end <= start) {
        return;
    }

    slots.push({
        day: day,
        hour: Math.floor(start / 60),
        start: start,
        end: end,

        meetingType: mt.meetingType || "CLAS",
        isFinal: mt.meetingType === "EXAM",

        startDate: mt.startDate || "",
        endDate: mt.endDate || ""
    });
}

        rawMeetings.forEach(entry => {

            const mt = entry && (entry.meetingTime || entry);

            if (!mt) return;

            const start = parseTime(
                mt.beginTime || mt.startTime || mt.time
            );

            const end = parseTime(mt.endTime);

            const dayFlags = [
                "sunday",
                "monday",
                "tuesday",
                "wednesday",
                "thursday",
                "friday",
                "saturday"
            ];

            let matchedAnyDay = false;

            dayFlags.forEach((key, index) => {

                if (
                    mt[key] === true ||
                    mt[key] === "Y" ||
                    mt[key] === 1
                ) {
                   addSlot(index, start, end, mt);
                    matchedAnyDay = true;
                }
            });

            if (!matchedAnyDay && Array.isArray(mt.days)) {

                mt.days.forEach(d => {

                    const idx =
                        DAY_NAME_TO_INDEX[String(d).trim().toLowerCase()];

                    if (idx !== undefined) {
                      addSlot(idx, start, end, mt);
                    }
                });
            }
        });

        if (
            slots.length === 0 &&
            Array.isArray(rawCourse.days) &&
            rawCourse.time
        ) {

            const times = String(rawCourse.time).split("-");

            const start = parseTime(times[0]);
            const end = parseTime(times[1]);

            rawCourse.days.forEach(d => {

                const idx =
                    DAY_NAME_TO_INDEX[String(d).trim().toLowerCase()];

                if (idx !== undefined) {
                    addSlot(idx, start, end);
                }
            });
        }

        return slots;
    }

    function normalizeCourse(item) {

        const crn = String(
            item.crn || item.courseReferenceNumber || ""
        ).trim();

        const subject = String(
            item.subject || item.subjectDescription || ""
        ).trim();

        const courseNumber = String(
            item.courseNumber || ""
        ).trim();

        const title = String(
            item.title ||
            item.courseTitle ||
            item.courseDescription ||
            "مقرر بدون اسم"
        ).trim();

        const rawCredits = Number(
            item.credits ??
            item.creditHours ??
            item.creditHourLow ??
            0
        );

        const credits =
            Number.isFinite(rawCredits) && rawCredits >= 0
                ? rawCredits
                : 0;

        const scheduleType = String(
            item.scheduleType ||
            item.scheduleTypeDescription ||
            "نظري"
        ).trim();

        const seats = item.seatsAvailable;

        return {

            crn,
            subject,
            courseNumber,
            title,
            credits,
            scheduleType,

            term: String(item.term || ""),

            campus: String(item.campus || ""),

            instructor: String(item.instructor || ""),

            seatsAvailable:
                seats == null || seats === "" ||
                !Number.isFinite(Number(seats))
                    ? null
                    : Number(seats),

            allowedMajors:
                Array.isArray(item.allowedMajors)
                    ? item.allowedMajors
                    : [],

            allowedBatches:
                Array.isArray(item.allowedBatches)
                    ? item.allowedBatches
                    : [],

            slots: extractMeetingSlots(item)
        };
    }

    async function loadCourses() {

        if (cachedCourses) return cachedCourses;

        // البيانات المضمّنة (data/course-data.js) تعمل بفتح الملف مباشرة بدون خادم
        let json = window.COURSE_DATA;
        if (!json) {
            const response = await fetch("data/course.json", { cache: "no-store" });
            if (!response.ok) throw new Error(`تعذر تحميل بيانات المقررات: ${response.status}`);
            json = await response.json();
        }

        const list = Array.isArray(json)
            ? json
            : Array.isArray(json.data)
                ? json.data
                : Array.isArray(json.courses)
                    ? json.courses
                    : [];

        cachedCourses = list
            .map(normalizeCourse)
            .filter(course => course.crn.length > 0);

        return cachedCourses;
    }

    async function findCourseByCrn(crn) {

        const cleanCrn = String(crn || "").trim();

        if (!cleanCrn) return null;

        const courses = await loadCourses();

        return courses.find(c => c.crn === cleanCrn) || null;
    }

    return {
        loadCourses,
        findCourseByCrn
    };

})();