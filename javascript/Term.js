document.addEventListener("DOMContentLoaded", () => {
    const termSelect = document.getElementById("termselect");
    const contBtn = document.getElementById("contbtn");
    if (!termSelect || !contBtn) return;

    // دائماً نبدأ بدون اختيار (حتى لو رجع الطالب بزر الرجوع أو حفظ المتصفح الاختيار السابق)
    function clearChoice() {
        localStorage.removeItem("selectedTerm");
        termSelect.selectedIndex = 0;
        if (window.jQuery) window.jQuery(termSelect).val(null).trigger("change");
    }
    clearChoice();
    window.addEventListener("pageshow", clearChoice);

    contBtn.addEventListener("click", (e) => {
        e.preventDefault();

        const selectedOption = termSelect.options[termSelect.selectedIndex];
        if (!termSelect.value || !selectedOption) {
            alert("يرجى اختيار فصل دراسي أولاً.");
            termSelect.focus();
            return;
        }

        const termData = {
            value: termSelect.value,
            label: selectedOption.textContent.trim()
        };

        localStorage.setItem("selectedTerm", JSON.stringify(termData));
        window.location.href = "registeration.html";
    });
});