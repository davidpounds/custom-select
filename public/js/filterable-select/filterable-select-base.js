// @ts-check

import { apiOptionFilter } from "./api.js";
import { getShadowRootTemplate } from "./shadow-dom.js";
import {
  addOptionTabIndex,
  disableElement,
  hideElement,
  selectOption,
  filterOptionsList,
  addSelected,
} from "./option-list.js";
import { eventFiredOnTarget, makeLabel, makePlaceholder } from "./utils.js";

export const FILTER_TYPE = Object.freeze({
  INLINE: "inline",
  API: "api",
});

// #region Types
/** @typedef {any[]} EventHandler */
/** @typedef {typeof FILTER_TYPE[keyof FILTER_TYPE]} FilterType */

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

  /** @type {Set<string>|null} */
  #initialValue = null;

  /** @type {Set<string>} */
  _value = new Set();

  /** @type {boolean} */
  #_disabled = false;

  /** @type {boolean} */
  _multiple = false;

  /** @type {AbortController | null} */
  #apiOptionFilterController = null;

  /** @type {number | null} */
  #filterInputTimeout = null;

  /** @type {number} */
  #filterInputDebounceMs = 200;

  /** @type {FilterType} */
  #filterType = this.#usingApi ? FILTER_TYPE.API : FILTER_TYPE.INLINE;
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

    if (chosenOptions.length === 0) return [makePlaceholder(this.#placeholder)];

    return chosenOptions.map((o) => makeLabel(o, this._multiple));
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

  /** @type {HTMLSlotElement | null} */
  get #slot() {
    return this.#shadowRoot.querySelector("slot");
  }

  /** @type {HTMLOptionElement[]} */
  get _slottedOptions() {
    if (!this.#slot) return [];

    const slottedElements = this.#slot.assignedNodes({ flatten: true }) ?? [];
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
      [this, "blur", this.#filterableSelectBlurHandlerBound],
      [this, "click", this.#filterableSelectClickHandlerBound],
      [this, "keydown", this.#filterableSelectKeydownHandlerBound],
      [this.#slot, "slotchange", this.#slotChangedHandlerBound],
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
    this.inert = this.#_disabled;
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
    if (this.#initialValue === null) {
      this.#initialValue = new Set(this._value);
    }
    this.#updateSelectedValueWrapperText();
    this.#updateFormValues();
    addOptionTabIndex(this._slottedOptions);
    this.#EVENT_HANDLERS.forEach(([target, type, handler]) => {
      target?.addEventListener(type, handler);
    });
    if (this.#usingApi) {
    }
  }

  disconnectedCallback() {
    if (this.#filterInputTimeout !== null) {
      window.clearTimeout(this.#filterInputTimeout);
      this.#filterInputTimeout = null;
    }
    this.#apiOptionFilterController?.abort();
    this.#apiOptionFilterController = null;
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

  formResetCallback() {
    this._value = new Set(this.#initialValue ?? []);

    for (const option of this._slottedOptions) {
      const selected = this._value.has(option.value);
      selectOption(option, selected);
      hideElement(option, this._multiple && selected);
    }

    this.#updateSelectedValueWrapperText();
    this.#updateFormValues();

    if (this.#filter) this.#filter.value = "";
    this.#popover?.hidePopover();
  }
  // #endregion Lifecycle methods

  // #region Event handler methods
  /** @type {EventListener} */
  #filterInputHandler() {
    if (this.#filterInputTimeout !== null) {
      window.clearTimeout(this.#filterInputTimeout);
    }

    this.#filterInputTimeout = window.setTimeout(() => {
      this.#filterInputTimeout = null;
      if (!this.#filter) return;

      const filterValue = this.#filter.value;
      this.#usingApi
        ? this.#apiOptionFilter(filterValue)
        : this.#inlineOptionFilter(filterValue);
    }, this.#filterInputDebounceMs);
  }
  #filterInputHandlerBound = this.#filterInputHandler.bind(this);

  /**
   * @param {Event} event
   * @returns {Promise<void>}
   */
  async #popoverBeforeToggleHandler(event) {
    if (/** @type {ToggleEvent} */ (event).newState === "closed") return;

    await this.#resetOptionsList();
  }
  #popoverBeforeToggleHandlerBound =
    this.#popoverBeforeToggleHandler.bind(this);

  /** @type {EventListener} */
  #popoverToggleHandler(event) {
    const newState = /** @type {ToggleEvent} */ (event).newState;
    if (this.#selectedValueWrapper) {
      this.#selectedValueWrapper.setAttribute(
        "aria-expanded",
        (newState === "open").toString(),
      );
    }
    if (newState === "closed") return;

    this.#filter?.focus();
  }
  #popoverToggleHandlerBound = this.#popoverToggleHandler.bind(this);

  /** @type {EventListener} */
  #filterableSelectBlurHandler() {
    window.requestAnimationFrame(() => {
      if (!this.contains(document.activeElement)) {
        this.#popover?.hidePopover();
      }
    });
  }
  #filterableSelectBlurHandlerBound =
    this.#filterableSelectBlurHandler.bind(this);

  /**
   * @param {Event} event
   */
  #filterableSelectClickHandler = (event) => {
    const filterInput = /** @type {HTMLInputElement|null} */ (
      eventFiredOnTarget(event, this.#filter)
    );
    if (filterInput) return;

    const selectedOption = /** @type {HTMLOptionElement|null} */ (
      eventFiredOnTarget(event, "option")
    );
    if (selectedOption) {
      this.#chooseOption(selectedOption);
      return;
    }

    const removeButton = eventFiredOnTarget(event, ".remove-button");
    if (removeButton) {
      this.#removeValueFromMultiple(removeButton);
      return;
    }
    this.#popover?.togglePopover();
  };
  #filterableSelectClickHandlerBound =
    this.#filterableSelectClickHandler.bind(this);

  /** @type {EventListener} */
  #filterableSelectKeydownHandler(event) {
    /** @typedef {typeof ALLOWED_KEYS[keyof ALLOWED_KEYS]} AllowedKeys */
    const ALLOWED_KEYS = Object.freeze({
      ESCAPE: "Escape",
      ARROW_DOWN: "ArrowDown",
      ARROW_UP: "ArrowUp",
      ENTER: "Enter",
      SPACE: " ",
    });
    const key = /** @type {KeyboardEvent} */ (event).key;
    const focussedOption = /** @type {HTMLElement | null} */ (
      this._slottedOptions.find((option) => option.matches(":focus"))
    );
    const popoverOpen = this.#popover?.matches(":popover-open") ?? false;
    if (
      !Object.values(ALLOWED_KEYS).includes(/** @type {AllowedKeys} */ (key))
    ) {
      return;
    }
    event.preventDefault();
    switch (key) {
      case "Escape":
        this.#popover?.hidePopover();
        this.#selectedValueWrapper?.focus();
        break;
      case "ArrowDown":
      case "ArrowUp":
        if (!popoverOpen) {
          this.#popover?.showPopover();
          return;
        }
        this.#handleTabOrder(key, focussedOption);
        break;
      case "Enter":
      case " ":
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

  /** @type {EventListener} */
  #slotChangedHandler(event) {
    addOptionTabIndex(this._slottedOptions);
    addSelected(this._slottedOptions, this._value);
  }
  #slotChangedHandlerBound = this.#slotChangedHandler.bind(this);
  // #endregion Event handler methods

  // #region Private methods

  /**
   * @param {string} filterValue
   */
  async #apiOptionFilter(filterValue) {
    this.#apiOptionFilterController?.abort();
    this.#apiOptionFilterController = null;
    if (!filterValue) {
      await this.#resetOptionsList();
      return;
    }
    await this.#loadOptionsFromApi(filterValue);
  }

  /**
   * @param {string|null} [filterValue=null]
   * @returns {Promise<void>}
   */
  async #loadOptionsFromApi(filterValue = null) {
    this.#popover?.toggleAttribute("loading", true);
    const controller = new AbortController();
    this.#apiOptionFilterController = controller;
    try {
      const options = await apiOptionFilter(
        this.#apiurl,
        filterValue,
        controller.signal,
        this._value,
      );
      if (
        controller.signal.aborted ||
        this.#apiOptionFilterController !== controller
      ) {
        return;
      }
      if (options !== null) {
        this.replaceChildren(...options);
      }
    } finally {
      if (this.#apiOptionFilterController === controller) {
        this.#apiOptionFilterController = null;
        this.#popover?.toggleAttribute("loading", false);
      }
    }
  }

  /**
   * @param {string} filterValue
   */
  async #inlineOptionFilter(filterValue) {
    if (filterValue) {
      filterOptionsList(
        this._slottedOptions,
        filterValue,
        this.#popover,
        this.#createurl,
      );
    } else {
      await this.#resetOptionsList();
    }
  }

  /**
   * @param {HTMLOptionElement} selectedOption
   * @returns {void}
   */
  #chooseOption(selectedOption) {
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
    this.#popover?.hidePopover();
  }

  /**
   * @param {HTMLElement} removeButton
   * @returns {void}
   */
  #removeValueFromMultiple(removeButton) {
    const value = removeButton.dataset.id;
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
   * @returns {Promise<void>}
   */
  async #resetOptionsList() {
    if (this.#usingApi) {
      if (this.#apiOptionFilterController !== null) {
        this.#apiOptionFilterController.abort();
        this.#apiOptionFilterController = null;
      }
      await this.#loadOptionsFromApi();
    }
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
  // #endregion Private methods
}
