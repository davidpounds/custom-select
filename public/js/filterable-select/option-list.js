// @ts-check

/**
 * @param {HTMLOptionElement[]} slottedOptions
 * @returns {{checkedOptions: HTMLOptionElement[], checkedValues: string[]}}
 */
export function getInitialOptionsAndValues(slottedOptions) {
  const checkedOptions = slottedOptions.filter((option) => option.selected);
  const checkedValues = checkedOptions.map((option) => option.value);
  return { checkedOptions, checkedValues };
}

/**
 * @param {string} str
 * @returns {string}
 */
function removeAccents(str) {
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * @param {HTMLOptionElement[]} slottedOptions
 * @param {string} filterValue
 * @param {HTMLElement|null} popover
 * @param {string} createUrl
 * @returns {void}
 */
export function filterOptionsList(
  slottedOptions,
  filterValue,
  popover,
  createUrl,
) {
  const filterText = removeAccents(filterValue).toLowerCase().trim();
  let visibleElements = 0;
  slottedOptions.forEach((option) => {
    const optionText = removeAccents(option.textContent ?? "")
      .toLowerCase()
      .trim();
    const show = optionText.includes(filterText);
    hideElement(option, !show);
    visibleElements += show ? 1 : 0;
  });

  popover?.querySelector(".insert-link")?.remove();
  popover?.querySelector(".no-records")?.remove();

  if (visibleElements === 0) {
    const noRecords = document.createElement("div");
    noRecords.classList.add("optionlike", "no-records");
    noRecords.textContent = `No records matched "${filterValue.trim()}"`;
    popover?.insertAdjacentElement("beforeend", noRecords);
  }

  if (visibleElements >= 5 || !createUrl) return;

  const url = new URL(createUrl, document.location.href);
  url.searchParams.append("name", filterValue.trim());
  const insertLink = document.createElement("a");
  insertLink.href = url.toString();
  insertLink.classList.add("optionlike", "insert-link");
  insertLink.textContent = `Create new entry for ${filterValue.trim()}`;
  popover?.insertAdjacentElement("beforeend", insertLink);
}

/**
 * @description Set the `hidden` property and toggles the `hidden` attribute based on the passed value
 * @param {HTMLElement} element
 * @param {boolean} hidden
 * @returns {void}
 */
export function hideElement(element, hidden) {
  element.hidden = hidden;
  element.toggleAttribute("hidden", hidden);
}

/**
 * @description Set the `selected` property and toggles the `selected` attribute based on the passed value
 * @param {HTMLOptionElement} option
 * @param {boolean} selected
 * @returns {void}
 */
export function selectOption(option, selected) {
  option.selected = selected;
  option.toggleAttribute("selected", selected);
}

/**
 * @description Toggles the `disabled` attribute based on the passed value
 * @param {HTMLElement} element
 * @param {boolean} disabled
 * @returns {void}
 */
export function disableElement(element, disabled) {
  element.toggleAttribute("disabled", disabled);
}

/**
 * @param {HTMLOptionElement[]} slottedOptions
 */
export function addOptionTabIndex(slottedOptions) {
  slottedOptions.forEach((option) => {
    option.tabIndex = 0;
  });
}

/**
 * @param {HTMLOptionElement[]} slottedOptions
 * @param {Set<string>} value
 */
export function addSelected(slottedOptions, value) {
  slottedOptions.forEach((option) => {
    selectOption(option, value.has(option.value));
  });
}
