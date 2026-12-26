// @ts-check

import { apiOptionFilter } from "./api.js";
import { getShadowRootTemplate } from "./shadow-dom.js";
import {
  addOptionTabIndex,
  disableElement,
  hideElement,
  selectOption,
  filterOptionsList,
} from "./option-list.js";

// #region Types
/** @typedef {any[]} EventHandler */

// #endregion Types

export default class FilterableSelectBase extends HTMLElement {
  // #region Static properties
  static formAssociated = true;

  static get observedAttributes() {
    // Value can can't be set using an attribute on the `<filterable-select>` tag. Set the `checked` attribute of the child `<option>` tags instead.
    // `value` can be programatically read but not set using JS on the tag object.
    // The `name`, `aipurl`, `createurl` and `placeholder` attributes can't be changed via JS, but their values are read from the HTML attributes.
    return ["disabled"];
  }
  // #endregion Static properties

  // #region Private and protected properties
  /** @type {ElementInternals} */
  #internals;

  /** @type {ShadowRoot} */
  #shadowRoot;

  /** @type {Set<string>} */
  _value = new Set();

  /** @type {boolean} */
  #_disabled = false;

  /** @type {boolean} */
  _multiple = false;

  /** @type {boolean} */
  #documentFocusHandlersAttached = false;
  // #endregion Private and protected properties

  // #region Private getters and setters
  /** @type {string} */
  get #name() {
    return this.getAttribute("name") ?? "";
  }

  /** @type {string} */
  get #apiurl() {
    return this.getAttribute("apiurl") ?? "";
  }

  /** @type {string} */
  get #createurl() {
    return this.getAttribute("createurl") ?? "";
  }

  /** @type {boolean} */
  get #usingApi() {
    return this.#apiurl !== "";
  }

  /** @type {string} */
  get #placeholder() {
    return this.getAttribute("placeholder") || "";
  }

  /** @type {HTMLElement[]} */
  get #chosenLabels() {
    const chosenOptions = this._slottedOptions.filter((o) =>
      this._value.has(o.value),
    );

    if (chosenOptions.length === 0)
      return [FilterableSelectBase.#makePlaceholder(this.#placeholder)];

    return chosenOptions.map((o) =>
      FilterableSelectBase.#makeLabel(o, this._multiple),
    );
  }

  /** @type {HTMLElement | null} */
  get #selectedValueWrapper() {
    return this.#shadowRoot.querySelector("#selected-value");
  }

  /** @type {HTMLInputElement | null} */
  get #filter() {
    return this.#shadowRoot.querySelector(`input[type="search"]`);
  }

  /** @type {HTMLElement | null} */
  get #popover() {
    return this.#shadowRoot.querySelector("#options-popover");
  }

  /** @type {HTMLOptionElement[]} */
  get _slottedOptions() {
    const slot = this.#shadowRoot.querySelector("slot");
    if (!slot) return [];

    const slottedElements = slot.assignedNodes({ flatten: true }) ?? [];
    const options = slottedElements.filter(
      (element) => element instanceof HTMLOptionElement,
    );

    return Array.from(options);
  }

  /** @type {EventHandler[]} */
  get #EVENT_HANDLERS() {
    return [
      [this.#filter, "input", this.#filterInputHandlerBound],
      [this.#popover, "beforetoggle", this.#popoverBeforeToggleHandlerBound],
      [this.#popover, "toggle", this.#popoverToggleHandlerBound],
      [this.#popover, "click", this.#popoverClickHandlerBound],
      [this, "click", this.#filterableSelectClickHandlerBound],
      [this, "keydown", this.#filterableSelectKeydownHandlerBound],
    ];
  }

  // #endregion Private getters and setters

  // #region Public getters and setters
  /** @type {boolean} */
  get disabled() {
    return this.#_disabled;
  }

  /** @type {boolean} */
  set disabled(value) {
    this.#_disabled = Boolean(value);
    disableElement(this, this.#_disabled);
  }
  // #endregion Public getters and setters

  // #region Lifecycle methods
  constructor() {
    super();
    if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
    this.#shadowRoot = this.attachShadow({ mode: "open" });
    this.#shadowRoot.innerHTML = getShadowRootTemplate(this.#usingApi);
    this.#internals = this.attachInternals();
  }

  connectedCallback() {
    this.#updateSelectedValueWrapperText();
    this.#updateFormValues();
    addOptionTabIndex(this._slottedOptions);
    this.#EVENT_HANDLERS.forEach(([target, type, handler]) => {
      target?.addEventListener(type, handler);
    });
  }

  disconnectedCallback() {
    this.#EVENT_HANDLERS.forEach(([target, type, handler]) => {
      target?.removeEventListener(type, handler);
    });
  }

  /**
   * Called when an observed attribute has been added, removed, updated, or replaced. Note: only attributes listed in the observedAttributes property will receive this callback.
   * @param {string} name The attribute name
   * @param {string} oldValue The old attribute value
   * @param {string} newValue The new attribute value
   */
  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue) return;

    if (name === "disabled") this.disabled = newValue !== null;
  }
  // #endregion Lifecycle methods

  // #region Event handler methods
  /** @type {EventListener} */
  #filterInputHandler() {
    if (!this.#filter) return;

    const filterValue = this.#filter.value;
    this.#usingApi
      ? this.#apiOptionFilter(filterValue)
      : this.#inlineOptionFilter(filterValue);
  }
  #filterInputHandlerBound = this.#filterInputHandler.bind(this);

  /**
   * @param {string} filterValue
   */
  async #apiOptionFilter(filterValue) {
    if (!filterValue) {
      this.#resetOptionsList();
      return;
    }
    const options = (await apiOptionFilter(this.#apiurl, filterValue)) ?? null;
    if (options !== null) {
      this.replaceChildren(...options);
    }
  }

  /**
   * @param {string} filterValue
   */
  #inlineOptionFilter(filterValue) {
    if (filterValue) {
      filterOptionsList(
        this._slottedOptions,
        filterValue,
        this.#popover,
        this.#createurl,
      );
    } else {
      this.#resetOptionsList();
    }
  }

  /** @type {EventListener} */
  #popoverBeforeToggleHandler(event) {
    if (/** @type {ToggleEvent} */ (event).newState === "closed") return;

    this.#resetOptionsList();
  }
  #popoverBeforeToggleHandlerBound =
    this.#popoverBeforeToggleHandler.bind(this);

  /** @type {EventListener} */
  #popoverToggleHandler(event) {
    const newState = /** @type {ToggleEvent} */ (event).newState;
    if (newState === "closed") {
      document.removeEventListener("click", this.#focusOutsideHandlerBound);
      document.removeEventListener("keydown", this.#focusOutsideHandlerBound);
      this.#documentFocusHandlersAttached = false;
      return;
    }

    if (!this.#documentFocusHandlersAttached) {
      document.addEventListener("click", this.#focusOutsideHandlerBound);
      document.addEventListener("keydown", this.#focusOutsideHandlerBound);
      this.#documentFocusHandlersAttached = true;
    }
    this.#filter?.focus();
  }
  #popoverToggleHandlerBound = this.#popoverToggleHandler.bind(this);

  /** @type {EventListener} */
  #focusOutsideHandler(event) {
    const target = FilterableSelectBase.#eventFiredOnTarget(event, this);
    if (target === null) {
      this.#popover?.hidePopover();
    }
  }
  #focusOutsideHandlerBound = this.#focusOutsideHandler.bind(this);

  /** @type {EventListener} */
  #popoverClickHandler(event) {
    const selectedOption = /** @type {HTMLOptionElement} */ (
      FilterableSelectBase.#eventFiredOnTarget(event, "option")
    );
    if (!selectedOption) return;

    const value = selectedOption.value;
    if (value === undefined) return;

    if (this._multiple) {
      hideElement(selectedOption, true);
    }
    this.#addValue(value);

    this._slottedOptions.forEach((option) => {
      const isSelected = this._value.has(option.value);
      selectOption(option, isSelected);
    });

    this.#updateSelectedValueWrapperText();
    if (this.#filter) {
      this.#filter.value = "";
    }
    event.stopPropagation();
    this.#popover?.hidePopover();
  }
  #popoverClickHandlerBound = this.#popoverClickHandler.bind(this);

  /**
   * @param {Event} event
   */
  #filterableSelectClickHandler = (event) => {
    event.preventDefault();
    const target = FilterableSelectBase.#eventFiredOnTarget(
      event,
      ".remove-button",
    );
    if (!target) {
      this.#popover?.togglePopover();
      return;
    }

    const value = target.dataset.id;
    if (value === undefined) return;

    this.#removeValue(value);
    this.#updateSelectedValueWrapperText();
    const matchingOption = this._slottedOptions.find(
      (option) => option.value === value,
    );
    if (matchingOption) {
      hideElement(matchingOption, false);
      selectOption(matchingOption, false);
    }
  };
  #filterableSelectClickHandlerBound =
    this.#filterableSelectClickHandler.bind(this);

  /** @type {EventListener} */
  #filterableSelectKeydownHandler(event) {
    const key = /** @type {KeyboardEvent} */ (event).key;
    const focussedOption = /** @type {HTMLElement | null} */ (
      this._slottedOptions.find((option) => option.matches(":focus"))
    );
    const popoverOpen = this.#popover?.matches(":popover-open") ?? false;
    switch (key) {
      case "Escape":
        event.preventDefault();
        this.#popover?.hidePopover();
        this.#selectedValueWrapper?.focus();
        break;
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        if (!popoverOpen) {
          this.#popover?.showPopover();
          return;
        }
        this.#handleTabOrder(key, focussedOption);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (!popoverOpen) {
          this.#popover?.showPopover();
        } else {
          focussedOption?.click();
        }
        break;
    }
  }
  #filterableSelectKeydownHandlerBound =
    this.#filterableSelectKeydownHandler.bind(this);
  // #endregion Event handler methods

  // #region Private methods
  /**
   * @param {Event} event
   * @param {HTMLElement|string} target
   * @returns {HTMLElement|null}
   */
  static #eventFiredOnTarget(event, target) {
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
   * @param {"ArrowUp"|"ArrowDown"} key
   * @param {HTMLElement|null} focussedOption
   */
  #handleTabOrder(key, focussedOption) {
    const filterFocussed = this.#filter?.matches(":focus");
    const firstOption = this._slottedOptions.at(0) ?? null;
    const lastOption = this._slottedOptions.at(-1) ?? null;
    if (!firstOption || !lastOption || !this.#filter) return;

    if (key === "ArrowDown") {
      const nextOption = /** @type {HTMLElement | null} */ (
        filterFocussed
          ? firstOption
          : (focussedOption?.nextElementSibling ?? this.#filter)
      );
      nextOption?.focus();
    } else if (key === "ArrowUp") {
      const prevOption = /** @type {HTMLElement | null} */ (
        filterFocussed
          ? lastOption
          : (focussedOption?.previousElementSibling ?? this.#filter)
      );
      prevOption?.focus();
    }
  }

  #updateSelectedValueWrapperText() {
    if (!this.#selectedValueWrapper) return;

    this.#selectedValueWrapper.replaceChildren(...this.#chosenLabels);
  }

  /**
   * @returns {void}
   */
  #resetOptionsList() {
    this._slottedOptions.forEach((option) => {
      const hide = this._multiple ? this._value.has(option.value) : false;
      hideElement(option, hide);
    });
  }

  #updateFormValues() {
    /** @type {FormData} */
    const formValue = new FormData();
    if (this.#name) {
      for (const value of this._value) {
        formValue.append(this.#name, value);
      }
    }
    this.#internals.setFormValue(formValue);
  }

  /**
   * @param {string} value
   */
  #addValue(value) {
    if (this._value.has(value)) return;

    if (!this._multiple) this._value.clear();
    this._value.add(value);
    this.#updateFormValues();
  }

  /**
   * @param {string} value
   */
  #removeValue(value) {
    if (!this._multiple || !this._value.has(value)) return;

    this._value.delete(value);
    this.#updateFormValues();
  }

  /**
   * @param {string} placeholder
   * @returns {HTMLElement}
   */
  static #makePlaceholder(placeholder) {
    const placeholderSpan = document.createElement("span");
    placeholderSpan.innerText = placeholder;
    return placeholderSpan;
  }

  /**
   * @param {HTMLOptionElement} option
   * @param {boolean} multiple
   * @returns {HTMLElement}
   */
  static #makeLabel(option, multiple) {
    const { textContent: label, value, selected } = option;
    const span = document.createElement("span");
    span.innerText = label;
    span.classList.add("chosen-value");
    span.toggleAttribute("data-selected", selected);
    if (multiple) {
      span.insertAdjacentHTML(
        "beforeend",
        `<button type="button" data-id="${value}" class="remove-button">&times;</button>`,
      );
    }
    return span;
  }
  // #endregion Private methods
}
