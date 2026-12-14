// كل دخول جديد للموقع يبدأ بتسجيل جديد: نمسح أي مقررات محفوظة
try {
    sessionStorage.removeItem("registeredSummaryCourses");
    localStorage.removeItem("registeredSummaryCourses");
} catch (e) {}


const steps = document.querySelectorAll(".step");

const goldenDot = document.getElementById("goldenDot");
const progressBar = document.getElementById("progressBar");
const stepCount = document.getElementById("stepCount");
const stepDescription = document.getElementById("stepDescription");

const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");

const descriptions = [
    "اضغط على «ابدأ محاكاة التسجيل» وانتقل مباشرة إلى المحاكي، دون الحاجة إلى تسجيل الدخول.",

    "اختر الفصل الدراسي الذي ترغب بالتدرب على تسجيل مقرراته.",

    "أدخل الأرقام المرجعية CRN للمقررات، ثم أضفها إلى الملخص.",

    "اضغط تنفيذ وتأكد من تسجيل مقرراتك وعدم وجود تعارض."
];

let currentStep = 0;

// Update the selected step
function updateStep() {

    steps.forEach((step, index) => {

        step.classList.toggle(
            "active",
            index === currentStep
        );

        step.setAttribute(
            "aria-pressed",
            index === currentStep
        );
    });

    // Update description
    if (stepDescription) stepDescription.textContent =
        descriptions[currentStep];

    // Update step number
    if (stepCount) stepCount.textContent =
        `0${currentStep + 1} / 04`;

    // Update progress bar
    if (progressBar) progressBar.style.width =
        `${(currentStep + 1) * 25}%`;

    // Move the golden dot
    goldenDot.style.left =
        `${87.5 - currentStep * 25}%`;

    goldenDot.style.bottom =
        `${34 + currentStep * 16}%`;

    // Disable previous button on first step
    if (prevBtn) prevBtn.disabled = currentStep === 0;

    // Update next button text
    if (nextBtn) {
        nextBtn.textContent = currentStep === steps.length - 1
            ? "العودة للبداية ↻"
            : "العتبة التالية ←";
    }
}

// Select a step by clicking on the staircase
steps.forEach((step, index) => {

    step.addEventListener("click", () => {

        currentStep = index;

        updateStep();
    });
});

// Next step
nextBtn?.addEventListener("click", () => {

    currentStep =
        (currentStep + 1) % steps.length;

    updateStep();
});

// Previous step
prevBtn?.addEventListener("click", () => {

    if (currentStep > 0) {

        currentStep--;

        updateStep();
    }
});

// Initialize the page
updateStep();
