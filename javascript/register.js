function showNotice(message, type = "info", durationMs = 4500) {

    const area = document.getElementById("pageNoticeArea");

    if (!area) return;

    const notice = document.createElement("div");

    notice.className = `page-notice notice-${type}`;

    const text = document.createElement("div");

    text.className = "page-notice-text";
    text.textContent = message;

    const close = document.createElement("button");

    close.type = "button";
    close.className = "page-notice-close";
    close.textContent = "×";
    close.setAttribute("aria-label", "إغلاق التنبيه");

    close.onclick = () => notice.remove();

    notice.append(text, close);
    area.prepend(notice);

    if (durationMs > 0) {
        setTimeout(() => notice.remove(), durationMs);
    }
}

function askConfirmation(message) {

    return new Promise(resolve => {

        const modal = document.getElementById("confirmModal");

        const text = document.getElementById(
            "confirmModalMessage"
        );

        const yes = document.getElementById("confirmYesBtn");

        const no = document.getElementById("confirmNoBtn");

        if (!modal || !text || !yes || !no) {

            resolve(window.confirm(message));

            return;
        }

        text.textContent = message;

        modal.hidden = false;

        function finish(result) {

            modal.hidden = true;

            yes.onclick = null;
            no.onclick = null;

            resolve(result);
        }

        yes.onclick = () => finish(true);

        no.onclick = () => finish(false);
    });
}

document.addEventListener("DOMContentLoaded", async () => {

    const MAX_CREDITS = 19;
    const MIN_CREDITS = 12;

    const ERROR_STATUS = "أخطاء تحول دون التسجيل";

    const STORAGE_KEY = "registeredSummaryCourses";

    const crnInputs = document.getElementById("crnInputs");

    const addCrnBtn = document.getElementById("addcrn");

    const addSummaryBtn = document.getElementById("addsummary");

    const submitBtn = document.getElementById("submitBtn");

    const summaryBody = document.querySelector(
        "#summaryTable tbody"
    );

    const scheduleBody = document.getElementById("scheduleBody");

    let availableCourses = [];

    // لا نحفظ المقررات بشكل دائم: تبقى فقط أثناء الجلسة الحالية
    // (تُمسح عند فتح الموقع من جديد)، ونحذف أي بيانات قديمة محفوظة سابقًا.
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}

    let summaryCourses = [];

    try {
        summaryCourses = JSON.parse(
            sessionStorage.getItem(STORAGE_KEY) || "[]"
        );
    } catch (e) {
        summaryCourses = [];
    }

    // المقررات المسحوبة في جلسة سابقة تختفي من الملخص عند إعادة فتح الصفحة
    summaryCourses = summaryCourses.filter(c => c.status !== "تم سحبه");

    const savedTerm = JSON.parse(
        localStorage.getItem("selectedTerm") || "null"
    );

    document.getElementById("minH").textContent = MIN_CREDITS;

    document.getElementById("maxH").textContent = MAX_CREDITS;

    // =====================================
    // Selected term
    // =====================================

    if (savedTerm?.label) {

        document.querySelectorAll(".selected-term")
            .forEach(element => {

                element.textContent =
                    `الفصل الدراسي: ${savedTerm.label}`;
            });

        document.getElementById("scheduleTitle").textContent =
            `جدول الشعب لـ ${savedTerm.label}`;
    }

    // =====================================
    // Build weekly schedule
    // =====================================

    if (scheduleBody) {

        scheduleBody.replaceChildren();

        for (let hour = 0; hour < 24; hour++) {

            const tr = document.createElement("tr");

            tr.dataset.hour = hour;

            tr.insertCell().textContent =
                `${hour % 12 || 12}:00 ${hour < 12 ? "ص" : "م"}`;

            for (let day = 0; day < 7; day++) {

                tr.insertCell().dataset.day = day;
            }

            scheduleBody.appendChild(tr);
        }
    }

    // =====================================
    // Load original course data
    // =====================================

    addSummaryBtn.disabled = true;

    submitBtn.disabled = true;

    try {

        await CourseDataStore.loadCourses();

        // نحمّل مواد المقررات اللي في الملخص عشان تتحدث مقاعدها وبياناتها
        await CourseDataStore.ensureCrns(
            summaryCourses.map(course => course.crn)
        );

        availableCourses = CourseDataStore.loadedCourses();

        summaryCourses = summaryCourses.map(course => {

            const updated = availableCourses.find(c =>

                String(c.crn) === String(course.crn)
            );

            return updated

                ? { ...course, ...updated }

                : course;
        });

        addSummaryBtn.disabled = false;

        submitBtn.disabled = false;

    } catch (error) {

        console.error(error);

        showNotice(
            "تعذر تحميل بيانات المقررات. تأكد إن الموقع مفتوح من رابط (مو من ملف على الجهاز).",
            "error",
            0
        );
    }

    // =====================================
    // Helper functions
    // =====================================

    function saveSummary() {

        try {
            sessionStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(summaryCourses)
            );
        } catch (e) {}
    }

    function clearNotices() {

        document.getElementById("pageNoticeArea")
            ?.replaceChildren();
    }

    function isActive(course) {

        return course.status === "مسجل" ||

               course.status === "معلق";
    }

    function findCourse(crn) {

        return availableCourses.find(course =>

            String(course.crn) === String(crn)
        );
    }

    function getCrnInputs() {

        return Array.from(

            crnInputs.querySelectorAll(".crn-input")
        );
    }

    function courseLabel(course) {

        return [

            course.subject,

            course.courseNumber

        ].filter(Boolean).join(" ");
    }

    // Compare course identity, not section number

    function isSameCourse(first, second) {

        const subject1 = String(
            first.subject ?? ""
        ).trim().toUpperCase();

        const subject2 = String(
            second.subject ?? ""
        ).trim().toUpperCase();

        const number1 = String(
            first.courseNumber ?? ""
        ).trim();

        const number2 = String(
            second.courseNumber ?? ""
        ).trim();

        return Boolean(

            subject1 &&

            subject2 &&

            number1 &&

            number2 &&

            subject1 === subject2 &&

            number1 === number2
        );
    }

    // =====================================
    // Add another CRN field
    // =====================================

    function addAnotherCrnField() {

        const index = getCrnInputs().length + 1;

        const field = document.createElement("div");

        field.className = "crn-field";

        const label = document.createElement("label");

        label.htmlFor = `crn${index}`;

        label.textContent = "الرقم المرجعي للمقرر";

        const input = document.createElement("input");

        input.type = "text";

        input.id = `crn${index}`;

        input.className = "crn-input";

        input.inputMode = "numeric";

        input.autocomplete = "off";

        const preview = document.createElement("span");

        preview.className = "crn-preview";

        field.append(label, input, preview);

        crnInputs.appendChild(field);

        input.focus();
    }

    // =====================================
    // CRN validation and preview
    // =====================================

    function previewInput(input, invalid = false) {

        const crn = input.value.trim();

        const found = findCourse(crn);

        let preview = input.parentElement.querySelector(
            ".crn-preview"
        );

        if (!preview) {

            preview = document.createElement("span");

            preview.className = "crn-preview";

            input.parentElement.appendChild(preview);
        }

        input.classList.toggle("invalid-crn", invalid);

        input.setAttribute(
            "aria-invalid",
            String(invalid)
        );

        preview.classList.toggle("crn-error", invalid);

        if (invalid) {

            preview.textContent =
                "الرقم المرجعي للمقرر غير صحيح";

        } else {

            preview.textContent = found?.title || "";
        }
    }

    crnInputs.addEventListener("input", event => {

        if (!event.target.matches(".crn-input")) return;

        const input = event.target;
        const crn = input.value.trim();

        previewInput(input);

        // إذا الرقم مو محمّل، نحمّل مادته ثم نعيد المعاينة
        if (/^\d{4,}$/.test(crn) && !findCourse(crn)) {
            CourseDataStore.ensureCrns([crn]).then(() => {
                availableCourses = CourseDataStore.loadedCourses();
                if (input.value.trim() === crn) previewInput(input);
            }).catch(console.error);
        }
    });

    // قبل الإضافة أو التسجيل: نتأكد إن كل الأرقام المرجعية مادتها محمّلة
    async function preloadEnteredCrns() {
        try {
            await CourseDataStore.ensureCrns([
                ...getCrnInputs().map(input => input.value.trim()),
                ...summaryCourses.map(course => course.crn)
            ]);
            availableCourses = CourseDataStore.loadedCourses();
        } catch (error) {
            console.error(error);
            showNotice("تعذر تحميل بيانات بعض المقررات، حاول مرة ثانية.", "error");
        }
    }

    // =====================================
    // Check exact time conflicts
    // =====================================

    function findTimeConflict(course, acceptedCourses) {

        return acceptedCourses.find(other => {

            if (
                String(other.crn) === String(course.crn)
            ) {

                return false;
            }

            return (course.slots || []).some(a => {

                return (other.slots || []).some(b => {

                    const validTimes =

                        Number.isFinite(a.start) &&

                        Number.isFinite(a.end) &&

                        Number.isFinite(b.start) &&

                        Number.isFinite(b.end) &&

                        a.end > a.start &&

                        b.end > b.start;

                    if (!validTimes) return false;
                    function dateValue(value) {
    if (!value) return null;

    const timestamp = Date.parse(value);

    return Number.isFinite(timestamp)
        ? timestamp
        : null;
}

const aStart = dateValue(a.startDate);
const aEnd = dateValue(a.endDate || a.startDate);

const bStart = dateValue(b.startDate);
const bEnd = dateValue(b.endDate || b.startDate);

if (
    aStart !== null &&
    aEnd !== null &&
    bStart !== null &&
    bEnd !== null
) {
    if (aEnd < bStart || bEnd < aStart) {
        return false;
    }
}

                    return (

                        a.day === b.day &&

                        a.start < b.end &&

                        b.start < a.end
                    );
                });
            });
        });
    }

    // =====================================
    // Registration restrictions
    // =====================================

    function validateCourse(course, acceptedCourses) {

        const errors = [];

        const label = courseLabel(course);

        // 1. Invalid CRN

        if (!findCourse(course.crn)) {

            errors.push(
                `الرقم المرجعي للمقرر ${course.crn} غير صحيح أو غير موجود.`
            );

            return errors;
        }

        // 2. Duplicate CRN

        const duplicateCRN = acceptedCourses.find(c =>

            String(c.crn) === String(course.crn)
        );

        if (duplicateCRN) {

            errors.push(
                `الرقم المرجعي للمقرر ${course.crn} مسجل مسبقاً.`
            );
        }

        // 3. Duplicate course with different CRN

        const duplicateCourse = acceptedCourses.find(c =>

            isSameCourse(c, course) &&

            String(c.crn) !== String(course.crn)
        );

        if (duplicateCourse) {

            errors.push(
                `تكرار المقرر: ${label} CRN ${course.crn}، المقرر مسجل مسبقاً بالرقم المرجعي CRN ${duplicateCourse.crn}`
            );
        }

        // 4. Closed section

        if (

            course.seatsAvailable != null &&

            course.seatsAvailable !== "" &&

            Number(course.seatsAvailable) <= 0

        ) {

            errors.push(
                `الشعبة مغلقة: ${label} CRN ${course.crn}`
            );
        }

        // 5. Time conflict

        const conflict = findTimeConflict(
            course,
            acceptedCourses
        );

        if (conflict) {

            errors.push(
                `${label} الرقم المرجعي للمقرر ${course.crn}: تعارض الوقت مع الرقم المرجعي للمقرر CRN ${conflict.crn}`
            );
        }

        // 6. Maximum credit hours

        const registeredHours = acceptedCourses.reduce(

            (sum, c) => sum + Number(c.credits || 0),

            0
        );

        if (

            registeredHours + Number(course.credits || 0)

            > MAX_CREDITS

        ) {

            errors.push(
                `تجاوز الحد الأقصى للساعات المعتمدة: ${label} CRN ${course.crn}`
            );
        }

        // Additional restrictions can be added here.

        return errors;
    }

    // =====================================
    // Add courses to summary
    // =====================================

    function handleAddToSummary() {

        clearNotices();

        // المقررات المسحوبة تختفي من الملخص عند أي إجراء جديد
        summaryCourses = summaryCourses.filter(c => c.status !== "تم سحبه");

        const inputs = getCrnInputs().filter(input =>

            input.value.trim()
        );

        if (!inputs.length) {

            showNotice(
                "يرجى إدخال الرقم المرجعي للمقرر.",
                "error",
                0
            );

            return;
        }

        for (const input of inputs) {

            const crn = input.value.trim();

            const found = findCourse(crn);

            // Invalid CRN

            if (!found) {

                previewInput(input, true);

                showNotice(
                    `الرقم المرجعي للمقرر ${crn} غير صحيح أو غير موجود.`,
                    "error",
                    0
                );

                continue;
            }

            // Prevent adding the same CRN twice

            const duplicate = summaryCourses.some(c =>

                String(c.crn) === crn &&

                c.status !== "تم سحبه"
            );

            if (duplicate) {

                showNotice(
                    `الرقم المرجعي للمقرر ${crn} مضاف مسبقاً.`,
                    "error",
                    0
                );

                continue;
            }

            // Add pending course

            summaryCourses.push({

                ...found,

                status: "معلق",

                colorIndex: nextColorIndex(),

                errors: []
            });

            input.value = "";

            previewInput(input);
        }

        saveSummary();

        renderAll();
    }

    // =====================================
    // Submit registration
    // =====================================

    function handleSubmitRegistration() {

        clearNotices();

        // المقررات المسحوبة في تنفيذ سابق تختفي من الملخص
        summaryCourses = summaryCourses.filter(c => c.status !== "تم سحبه");

        // الإزالة: تُنفَّذ عند الضغط على تنفيذ (بدون سؤال تأكيد)
        const removeCourses = summaryCourses.filter(c =>
            c.pendingAction === "remove" &&
            c.status !== "مسجل"
        );

        summaryCourses = summaryCourses.filter(c =>
            !removeCourses.includes(c)
        );

        const pendingCourses = summaryCourses.filter(c => c.status === "معلق");

        const dropCourses = summaryCourses.filter(c =>
            c.status === "مسجل" && c.pendingAction === "drop"
        );

        // الانسحاب أولاً (يحرر الساعات والأوقات قبل تسجيل المعلق)
        dropCourses.forEach(c => {
            c.status = "تم سحبه";
            c.pendingAction = null;
        });

        const acceptedCourses = summaryCourses.filter(c => c.status === "مسجل");

        if (!pendingCourses.length && !dropCourses.length && !removeCourses.length) {

            showNotice(
                "لا توجد تغييرات لتنفيذها.",
                "info"
            );

            return;
        }

        let succeeded = 0;

        let failed = 0;

        for (const course of pendingCourses) {

            const errors = validateCourse(
                course,
                acceptedCourses
            );

            course.errors = errors;

            if (errors.length) {

                course.status = ERROR_STATUS;

                failed++;

                errors.forEach(message => {

                    showNotice(
                        message,
                        "error",
                        0
                    );
                });

            } else {

                course.status = "مسجل";

                acceptedCourses.push(course);

                succeeded++;
            }
        }

        if (!pendingCourses.length) {

            showNotice(
                "تم حفظ التغييرات بنجاح في المحاكاة.",
                "success"
            );

        } else if (failed > 0 && succeeded === 0) {

            showNotice(
                "لم نتمكن من القيام بالتغييرات المطلوبة. جدولك لم يتغير.",
                "error",
                0
            );

        } else if (failed > 0) {

            showNotice(
                "تم تنفيذ بعض التغييرات وتعذر تسجيل بعض المقررات.",
                "error",
                0
            );

        } else {

            showNotice(
                "تم حفظ التغييرات بنجاح في المحاكاة.",
                "success"
            );
        }

        saveSummary();

        renderAll();
    }

    // =====================================
    // Render summary table
    // =====================================

    function renderSummaryTable() {

        summaryBody.replaceChildren();

        summaryCourses.forEach(course => {

            const tr = document.createElement("tr");

            const status = course.status;

            const hasError = status === ERROR_STATUS;

            if (hasError) {

                tr.classList.add(
                    "registration-error-row"
                );
            }

            const values = [

                course.title,

                courseLabel(course),

                hasError || status === "تم سحبه"

                    ? 0

                    : course.credits,

                course.crn,

                course.scheduleType || "-"
            ];

            values.forEach(value => {

                const td = tr.insertCell();

                td.textContent = value ?? "-";
            });

            // Status badge

            const statusCell = tr.insertCell();

            const badge = document.createElement("span");

            badge.className = "status-badge";

            badge.textContent = status;

            if (status === "مسجل") {

                badge.classList.add("status-registered");

            } else if (status === "معلق") {

                badge.classList.add("status-pending");

            } else if (hasError) {

                badge.classList.add("status-error");

                badge.title = (course.errors || []).join("\n");

            } else {

                badge.classList.add("status-dropped");
            }

            statusCell.appendChild(badge);

            // Action dropdown

            const actionCell = tr.insertCell();

            const select = document.createElement("select");

            select.className = "action-select";

            if (status === "معلق") {

                select.add(

                    new Option(
                        "**مسجل على الويب**",
                        "none"
                    )
                );

                select.add(

                    new Option("إزالة", "remove")
                );

            } else if (status === "مسجل") {

                select.add(

                    new Option("لا يوجد", "none")
                );

                select.add(

                    new Option("انسحاب المقرر عبر الويب", "drop")
                );

            } else if (hasError) {

                select.add(

                    new Option("اختر إجراء", "none")
                );

                select.add(

                    new Option("إزالة", "remove")
                );

                select.add(

                    new Option("إعادة المحاولة", "retry")
                );

            }

            // بعد الانسحاب لا يوجد أي إجراء متاح للمقرر
            if (status !== "تم سحبه") {

                actionCell.appendChild(select);
            }

            // الاحتفاظ بالإجراء المختار قبل الضغط على تنفيذ
            if (course.pendingAction === "drop" && status === "مسجل") {

                select.value = "drop";
            }

            if (course.pendingAction === "remove" && status !== "مسجل") {

                select.value = "remove";
            }

            // Handle actions

            select.addEventListener("change", async () => {

                const action = select.value;

                if (action === "none") {

                    course.pendingAction = null;

                    saveSummary();

                    return;
                }

                // الانسحاب: يُحفظ كإجراء مختار فقط ويتم عند الضغط على تنفيذ
                // (بدون سؤال تأكيد، كما في النظام الحقيقي)
                if (action === "drop") {

                    course.pendingAction = "drop";

                    saveSummary();

                    return;
                }

                // الإزالة: تُحفظ كإجراء مختار فقط وتتم عند الضغط على تنفيذ
                if (action === "remove") {

                    course.pendingAction = "remove";

                    saveSummary();

                    return;
                }

                if (action === "retry") {

                    course.status = "معلق";

                    course.errors = [];

                    course.pendingAction = null;

                    clearNotices();

                } else {

                    const message = action === "drop"

                        ? `هل أنت متأكد من سحب مقرر "${course.title}"؟`

                        : `هل أنت متأكد من إزالة مقرر "${course.title}" من القائمة؟`;

                    const confirmed = await askConfirmation(
                        message
                    );

                    if (!confirmed) {

                        select.value = "none";

                        return;
                    }

                    clearNotices();

                    if (action === "drop") {

                        course.status = "تم سحبه";

                        showNotice(
                            `تم سحب مقرر "${course.title}".`,
                            "warning"
                        );

                    } else if (action === "remove") {

                        summaryCourses = summaryCourses.filter(c =>

                            c !== course
                        );

                        showNotice(
                            `تم إزالة مقرر "${course.title}" من القائمة.`,
                            "info"
                        );
                    }
                }

                saveSummary();

                renderAll();
            });

            summaryBody.appendChild(tr);
        });
    }

    // =====================================
    // Clear schedule
    // =====================================

    function clearScheduleCells() {

        document.querySelectorAll(
            "#scheduleTable tbody td[data-day]"
        ).forEach(cell => {

            cell.replaceChildren();

            cell.classList.remove("has-course");
        });
    }

    // =====================================
    // Format meeting time
    // =====================================

    function formatTime(minutes) {

        if (!Number.isFinite(minutes)) return "-";

        const hours = Math.floor(minutes / 60);

        const mins = minutes % 60;

        return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
    }

    // =====================================
    // Render weekly schedule
    // =====================================

    // =====================================
    // ألوان المقررات: لكل مقرر لون مختلف في الجدول
    // =====================================

    const COURSE_COLORS = [
        "#3a87ad", "#c2603a", "#7b5fc4", "#3f9a5f",
        "#be4a74", "#a08a22", "#2f6fba", "#8a5a44"
    ];

    function nextColorIndex() {

        const used = new Set(
            summaryCourses
                .filter(isActive)
                .map(c => c.colorIndex)
        );

        for (let i = 0; i < COURSE_COLORS.length; i++) {

            if (!used.has(i)) return i;
        }

        return summaryCourses.filter(isActive).length % COURSE_COLORS.length;
    }

    function ensureColors() {

        const seen = new Set();

        summaryCourses.filter(isActive).forEach(course => {

            if (
                !Number.isInteger(course.colorIndex) ||
                seen.has(course.colorIndex)
            ) {
                course.colorIndex = null;
            }

            if (course.colorIndex === null || course.colorIndex === undefined) {

                course.colorIndex = nextColorIndex();
            }

            seen.add(course.colorIndex);
        });
    }

  
function renderSchedule() {
    clearScheduleCells();
    ensureColors();
    const byDay = Array.from({length: 7}, () => []);
    summaryCourses.filter(isActive).forEach(course => {
        const seen = new Set();
        (course.slots || []).forEach(slot => {
            if (!Number.isInteger(slot.day) || !byDay[slot.day] ||
                !Number.isFinite(slot.start) || !Number.isFinite(slot.end) ||
                slot.start < 0 || slot.end > 1440 || slot.end <= slot.start) return;
            const isFinal = slot.isFinal || slot.meetingType === "EXAM";
            const key = JSON.stringify([slot.day, slot.start, slot.end, isFinal, slot.startDate, slot.endDate]);
            if (seen.has(key)) return;
            seen.add(key);
            byDay[slot.day].push({course, slot, isFinal});
        });
    });
    byDay.forEach(events => {
        events.sort((a,b) => a.slot.start - b.slot.start || b.slot.end - a.slot.end);
        let group = [], end = -1;
        function drawGroup() {
            const lanes = [];
            group.forEach(event => {
                let lane = lanes.findIndex(t => t <= event.slot.start);
                if (lane < 0) lane = lanes.length;
                lanes[lane] = event.slot.end;
                event.lane = lane;
            });
            group.forEach(({course, slot, isFinal, lane}) => {
                const hour = Math.floor(slot.start / 60);
                const cell = scheduleBody.querySelector(`tr[data-hour="${hour}"] td[data-day="${slot.day}"]`);
                if (!cell) return;
                const block = document.createElement("div");
                block.className = `schedule-event ${course.status === "مسجل" ? "is-registered" : "is-pending"} ${isFinal ? "final-exam" : "lecture-event"}`;
                const color = COURSE_COLORS[course.colorIndex % COURSE_COLORS.length];
                block.style.backgroundColor = color;
                block.style.setProperty("--course-color", color);
                if (course.status !== "مسجل") {
                    block.style.backgroundImage = "repeating-linear-gradient(45deg, rgba(255,255,255,0.28) 0 6px, transparent 6px 12px)";
                    block.style.borderStyle = "dashed";
                }
                const title = document.createElement("strong");
                title.textContent = course.title;
                const crn = document.createElement("span");
                crn.textContent = course.crn;
                const time = `${formatTime(slot.start)} – ${formatTime(slot.end)}`;
                block.title = `${course.title} (${course.crn}) — ${time}${isFinal ? " — " + (slot.startDate || "") : ""}`;
                if (isFinal) {
                    const label = document.createElement("span");
                    label.className = "final-exam-label";
                    label.textContent = "اختبار نهائي";
                    const examTime = document.createElement("bdi");
                    examTime.className = "final-exam-time";
                    examTime.dir = "ltr";
                    examTime.textContent = time;
                    const date = document.createElement("span");
                    date.className = "final-exam-date";
                    date.textContent = slot.startDate || "";
                    block.append(label, title, crn, examTime, date);
                } else block.append(title, crn);
                block.style.right = `calc(${lane / lanes.length * 100}% + 2px)`;
                block.style.left = `calc(${(lanes.length - lane - 1) / lanes.length * 100}% + 2px)`;
                block.style.top = `calc(${slot.start % 60 / 60 * 100}% + 1px)`;
                block.style.height = `calc(${(slot.end - slot.start) / 60 * 100}% - 2px)`;
                cell.appendChild(block);
                cell.classList.add("has-course");
            });
        }
        events.forEach(event => {
            if (group.length && event.slot.start >= end) {
                drawGroup(); group = []; end = -1;
            }
            group.push(event);
            end = Math.max(end, event.slot.end);
        });
        if (group.length) drawGroup();
    });
}

    // =====================================
    // Calculate credit hours
    // =====================================

    function updateHoursSummary() {

        const registeredCredits = summaryCourses

            .filter(c => c.status === "مسجل")

            .reduce(

                (sum, c) => sum + Number(c.credits || 0),

                0
            );

        const billingCredits = summaryCourses

            .filter(isActive)

            .reduce(

                (sum, c) => sum + Number(c.credits || 0),

                0
            );

        document.getElementById("totalHours").textContent =
            registeredCredits;

        document.getElementById("billHours").textContent =
            billingCredits;
    }

    // =====================================
    // Main registration tabs
    // =====================================

    document.querySelectorAll(".tab-btn[data-panel]")
        .forEach(button => {

            button.addEventListener("click", () => {

                document.querySelectorAll(".tab-btn")
                    .forEach(b => {

                        b.classList.toggle(
                            "active",
                            b === button
                        );
                    });

                document.getElementById("searchPanel").hidden =
                    button.dataset.panel !== "search";

                document.getElementById("crnPanel").hidden =
                    button.dataset.panel !== "crn";
            });
        });

    // =====================================
    // Schedule tabs
    // =====================================

    document.querySelectorAll(".rg-tab")
        .forEach(button => {

            button.addEventListener("click", () => {

                document.querySelectorAll(".rg-tab")
                    .forEach(b => {

                        b.classList.toggle(
                            "active",
                            b === button
                        );
                    });

                document.getElementById("calPane").hidden =
                    button.dataset.tab !== "cal";

                document.getElementById("detPane").hidden =
                    button.dataset.tab !== "det";

                renderDetails();
            });
        });

    // =====================================
    // Schedule details
    // =====================================

    const days = [

        "الأحد",

        "الاثنين",

        "الثلاثاء",

        "الأربعاء",

        "الخميس",

        "الجمعة",

        "السبت"
    ];

   function renderDetails() {

    const pane = document.getElementById("detPane");

    if (!pane) return;

    pane.replaceChildren();

    function create(tag, className, value) {

        const element = document.createElement(tag);

        if (className) element.className = className;

        if (value != null) element.textContent = value;

        return element;
    }

    const courses = summaryCourses.filter(isActive);

    if (!courses.length) {

        pane.textContent = "لا توجد شعب في الجدول.";

        return;
    }

    courses.forEach(course => {

        const card = create("details", "detail-course");

        card.open = true;

        // Course header

        const header = create("summary", "detail-header");

        const title = create(
            "span",
            "detail-name",
            course.title
        );

        const code = create(
            "span",
            "detail-code",
            `${course.subject} ${course.courseNumber}`
        );

        const status = create(
            "span",
            course.status === "مسجل"
                ? "detail-status registered"
                : "detail-status pending",
            course.status
        );

        header.append(title, code, status);

        card.appendChild(header);

        // Course information

        const info = create(
            "div",
            "detail-info",
            `الساعات: ${course.credits} | ` +
            `الفرع: ${course.campus || "غير متوفر"} | ` +
            `نوع الجدول: ${course.scheduleType || "غير متوفر"}`
        );

        card.appendChild(info);

        // Group meetings with identical times

        const groups = new Map();

        (course.slots || []).forEach(slot => {

const key = `${slot.start}-${slot.end}-${slot.meetingType}-${slot.isFinal ? slot.startDate : ""}`;
            if (!groups.has(key)) {

                groups.set(key, {

                    start: slot.start,

                    end: slot.end,
                    isFinal: slot.isFinal,
                    date: slot.startDate,
                    days: new Set()
                });
            }

            groups.get(key).days.add(slot.day);
        });

        // Meeting information

        groups.forEach(meeting => {

            const row = create("div", "detail-meeting");

            const time = create(
                "span",
                "detail-time",
                `${formatTime(meeting.start)} - ${formatTime(meeting.end)}`
            );

            const week = create("div", "detail-week");

            const dayLabels = [
                "ح", "ن", "ث", "ر", "خ", "ج", "س"
            ];

            dayLabels.forEach((day, index) => {

                const box = create(
                    "span",
                    "detail-day",
                    day
                );

                if (meeting.days.has(index)) {

                    box.classList.add("active");
                }

                box.title = days[index];

                week.appendChild(box);
            });

            const type = create(
                "span",
                "detail-type",
                meeting.isFinal
                    ? `اختبار نهائي | ${meeting.date || "التاريخ غير متوفر"}`
                    : `النوع: ${course.scheduleType || "غير متوفر"}`
            );

            if (meeting.isFinal) row.classList.add("search-final-exam");
            row.append(time, week, type);

            card.appendChild(row);
        });

        if (!groups.size) {

            card.appendChild(
                create(
                    "div",
                    "detail-meeting",
                    "أوقات المحاضرات والاختبارات غير متوفرة"
                )
            );
        }

        // Instructor

        const instructor = create(
            "div",
            "detail-instructor"
        );

        instructor.append(
            create("strong", "", "المحاضر: "),
            create(
                "span",
                "detail-link",
                course.instructor || "غير متوفر"
            )
        );

        card.appendChild(instructor);

        // CRN

        const crn = create(
            "div",
            "detail-crn",
            `الرقم المرجعي للمقرر: ${course.crn}`
        );

        card.appendChild(crn);

        pane.appendChild(card);
    });
}
    // =====================================
    // Search courses
    // =====================================

    const searchInput = document.getElementById("q");

    const subjectFilter = document.getElementById(
        "subjectFilter"
    );

    const campusFilter = document.getElementById(
        "campusFilter"
    );

    const searchBtn = document.getElementById("searchBtn");

    const results = document.getElementById("results");

    // Populate filters from data/index.json (كل مواد الجامعة)

    try {
        const index = await CourseDataStore.loadIndex();

        [...new Set(index.subjects.map(subject => subject.name))]
            .sort((a, b) => a.localeCompare(b, "ar"))
            .forEach(name => subjectFilter?.add(new Option(name, name)));

        (index.campuses || [])
            .forEach(name => campusFilter?.add(new Option(name, name)));

        const updated = new Date(index.updatedAt);
        if (results && !isNaN(updated)) {
            results.dataset.updated =
                `آخر تحديث للبيانات: ${updated.toLocaleString("ar-SA")}`;
        }
    } catch (error) {
        console.error(error);
    }

    // =====================================
    // Display search results
    // =====================================

    searchBtn?.addEventListener("click", async () => {

        results.replaceChildren();

        const query = searchInput.value.trim().toLowerCase();

        if (!subjectFilter.value && !/^\d{4,}$/.test(query)) {
            results.textContent =
                "اختر المادة من القائمة، أو اكتب الرقم المرجعي كامل.";
            return;
        }

        results.textContent = "جاري التحميل...";

        try {
            if (subjectFilter.value) {
                await CourseDataStore.loadSubjectByName(subjectFilter.value);
            } else {
                await CourseDataStore.ensureCrns([query]);
            }
        } catch (error) {
            console.error(error);
            results.textContent = "تعذر تحميل بيانات المادة، حاول مرة ثانية.";
            return;
        }

        availableCourses = CourseDataStore.loadedCourses();

        results.replaceChildren();

        const matches = availableCourses.filter(course => {

            const matchesSubject =

                !subjectFilter.value ||

                course.subject === subjectFilter.value;

            const matchesCampus =

                !campusFilter.value ||

                course.campus === campusFilter.value;

            const matchesQuery = [

                course.title,

                course.crn,

                course.subject,

                course.courseNumber,

                course.instructor

            ].some(value =>

                String(value || "")

                    .toLowerCase()

                    .includes(query)
            );

            return matchesSubject &&

                   matchesCampus &&

                   matchesQuery;
        });

        if (!matches.length) {

            results.textContent = "لا توجد نتائج";

            return;
        }

        const table = document.createElement("table");

        table.className = "course-search-table";
const headers = [
    "اسم المقرر",
    "الرقم المرجعي",
    "الساعات",
    "اسم المحاضر",
    "الفرع",
    "أوقات المحاضرات والاختبارات",
    "الحالة"
];

        const head = table.createTHead().insertRow();

        headers.forEach(header => {

            const th = document.createElement("th");

            th.textContent = header;

            head.appendChild(th);
        });

        const body = table.createTBody();

      matches.forEach(course => {

    const tr = body.insertRow();

    const instructor = String(course.instructor || "").trim();

    const values = [
        course.title,
        course.crn,
        course.credits,
        instructor || "غير متوفر",
        course.campus || "-"
    ];

    values.forEach((value, index) => {

        const cell = tr.insertCell();

        cell.textContent = value ?? "-";

        if (index === 3 && !instructor) {
            cell.classList.add("search-muted");
        }

    });

    // Lecture times

    const meetingCell = tr.insertCell();

    meetingCell.className = "search-meetings";

    const groups = new Map();

    for (const slot of course.slots || []) {

       const key = `${slot.start}-${slot.end}-${slot.meetingType}-${slot.isFinal ? slot.startDate : ""}`;
        if (!groups.has(key)) {

            groups.set(key, {
                start: slot.start,
                end: slot.end,
                isFinal: slot.isFinal, 
                date: slot.startDate,
                days: new Set()
                
            });

        }

        groups.get(key).days.add(slot.day);
    }

    for (const meeting of groups.values()) {

        const row = document.createElement("div");

        row.className = "search-meeting-row";

        const day = document.createElement("span");

        day.className = "search-meeting-day";

        day.textContent = [...meeting.days]
            .sort((a, b) => a - b)
            .map(d => days[d] || "")
            .filter(Boolean)
            .join("، ");

        const time = document.createElement("bdi");

        time.dir = "ltr";

        time.className = "search-meeting-time";

        time.textContent =
            `${formatTime(meeting.start)} – ${formatTime(meeting.end)}`;

        if (meeting.isFinal) {
            row.classList.add("search-final-exam");
            day.textContent = `اختبار نهائي | ${day.textContent} | ${meeting.date || "التاريخ غير متوفر"}`;
        }

        row.append(day, time);

        meetingCell.appendChild(row);
    }

    if (!groups.size) {
        meetingCell.textContent = "غير متوفر";
        meetingCell.classList.add("search-muted");
    }

    // Section status

    const statusCell = tr.insertCell();

    if (
        course.seatsAvailable == null ||
        course.seatsAvailable === ""
    ) {

        statusCell.textContent =
            "بيانات المقاعد غير متوفرة";

        statusCell.className = "search-muted";

    } else if (Number(course.seatsAvailable) <= 0) {

        statusCell.textContent = "الشعبة مغلقة";

        statusCell.className = "search-closed";

    } else {

        statusCell.textContent =
            `${course.seatsAvailable} مقاعد متاحة`;

        statusCell.className = "search-open";
    }

});

        results.appendChild(table);

        if (results.dataset.updated) {
            const note = document.createElement("div");
            note.className = "search-muted";
            note.textContent = results.dataset.updated;
            results.appendChild(note);
        }
    });

    // =====================================
    // Update all sections
    // =====================================

    function renderAll() {

        renderSummaryTable();

        renderSchedule();

        updateHoursSummary();

        renderDetails();
    }

    // =====================================
    // Event listeners
    // =====================================

    addCrnBtn.addEventListener("click", event => {

        event.preventDefault();

        addAnotherCrnField();
    });

    addSummaryBtn.addEventListener("click", async () => {
        await preloadEnteredCrns();
        handleAddToSummary();
    });

    submitBtn.addEventListener("click", async () => {
        await preloadEnteredCrns();
        handleSubmitRegistration();
    });

    // Initialize page

    renderAll();
});
// Schedule and Summary Splitter

document.addEventListener("DOMContentLoaded", () => {

    const split = document.querySelector(".split");

    const expandSummary = document.getElementById(
        "expandSummary"
    );

    const expandSchedule = document.getElementById(
        "expandSchedule"
    );

    const resetSplit = document.getElementById(
        "resetSplit"
    );

    if (!split) return;

    // Expand summary

    expandSummary?.addEventListener("click", () => {

        split.classList.remove("schedule-expanded");

        split.classList.add("summary-expanded");
    });

    // Expand schedule

    expandSchedule?.addEventListener("click", () => {

        split.classList.remove("summary-expanded");

        split.classList.add("schedule-expanded");
    });

    // Restore normal layout

    resetSplit?.addEventListener("click", () => {

        split.classList.remove(
            "summary-expanded",
            "schedule-expanded"
        );
    });

});






