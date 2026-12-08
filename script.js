// @ts-check
import CustomSelect from "./custom-select.js";

customElements.define("custom-select", CustomSelect);

const form = document.querySelector("form");
const output = document.querySelector("output");

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(form);
  const formInputNames = Array.from(formData.keys());
  /** @type {Map<string, string[]>} */
  const values = new Map();
  formInputNames.forEach((name) => {
    values.set(
      name,
      formData.getAll(name).map((value) => String(value)),
    );
  });
  if (output) {
    output.textContent =
      "Form submitted with data: " +
      JSON.stringify(Object.fromEntries(values), null, 2);
  }
});
