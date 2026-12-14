document.addEventListener("DOMContentLoaded", () => {
    const termSelect = document.getElementById("termselect");
    const contBtn = document.getElementById("contbtn");
    if (!termSelect || !contBtn) return;

    const savedTerm = JSON.parse(localStorage.getItem("selectedTerm") || "null");
    if (savedTerm && savedTerm.value) {
        const optionExists = Array.from(termSelect.options).some(opt => opt.value === savedTerm.value);
        if (optionExists) {
            termSelect.value = savedTerm.value;
        }
    }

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