import CustomSelect from "./custom-select.js";

customElements.define("custom-select", CustomSelect);

const form = document.querySelector("form");
const output = document.querySelector("output");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(form);
  output.textContent =
    "Form submitted with data: " +
    JSON.stringify(Object.fromEntries(formData.entries()));
});
