// @ts-check
import FilterableSelect from "./filterable-select/filterable-select.js";
import FilterableSelectMultiple from "./filterable-select/filterable-select-multiple.js";

customElements.define("filterable-select", FilterableSelect);
customElements.define("filterable-select-multiple", FilterableSelectMultiple);

const form = document.querySelector("form");
const output = document.querySelector("output");

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(form);
  const formInputNames = Array.from(formData.keys());
  /** @type {Map<string, string|string[]>} */
  const values = new Map();
  formInputNames.forEach((name) => {
    const isMultiple = name.includes("multiple");
    values.set(
      name,
      isMultiple
        ? formData.getAll(name).map((value) => String(value))
        : (formData.get(name)?.toString() ?? ""),
    );
  });
  if (output) {
    output.textContent =
      "Form submitted with data: " +
      JSON.stringify(Object.fromEntries(values), null, 2);
  }
});
