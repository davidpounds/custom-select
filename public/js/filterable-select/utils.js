// @ts-check

/**
 * @param {Event} event
 * @param {HTMLElement|string|null} target
 * @returns {HTMLElement|null}
 */
export function eventFiredOnTarget(event, target) {
  if (!target) return null;

  if (target instanceof HTMLElement) {
    return event.composedPath().includes(target) ? target : null;
  }

  return (
    /** @type HTMLElement */ (
      event
        .composedPath()
        .find(
          (element) =>
            element instanceof HTMLElement && element.matches(target),
        )
    ) ?? null
  );
}

/**
 * @param {string} placeholder
 * @returns {HTMLElement}
 */
export function makePlaceholder(placeholder) {
  const placeholderSpan = document.createElement("span");
  placeholderSpan.innerText = placeholder;
  return placeholderSpan;
}

/**
 * @param {HTMLOptionElement} option
 * @param {boolean} multiple
 * @returns {HTMLElement}
 */
export function makeLabel(option, multiple) {
  const { textContent: label, value, selected } = option;
  const span = document.createElement("span");
  span.innerText = label;
  span.classList.add("chosen-value");
  span.toggleAttribute("data-selected", selected);
  if (multiple) {
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.dataset.id = value;
    removeButton.classList.add("remove-button");
    removeButton.textContent = "×";
    span.insertAdjacentElement("beforeend", removeButton);
  }
  return span;
}
