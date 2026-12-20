// @ts-check

// #region Types
/** @typedef {any[]} EventHandler */
// #endregion Types

export default class FilterableSelectBase extends HTMLElement {
  // #region Static properties
  static formAssociated = true;

  static get observedAttributes() {
    // Value can't be set using attributes on the `<filterable-select>` tag. Set the `checked` attribute of the child `<option>` tags instead
    // The `name`, `url` and `placeholder` attributes can't be changed via JS, but their values are read from the HTML attributes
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
  get #url() {
    return this.getAttribute("url") ?? "";
  }

  /** @type {string} */
  get #placeholder() {
    return this.getAttribute("placeholder") || "";
  }

  /** @type {HTMLElement[]} */
  get #chosenLabels() {
    const chosenOptions = this.#slottedOptions.filter((o) =>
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
  get #optionsPopover() {
    return this.#shadowRoot.querySelector("#options-popover");
  }

  /** @type {HTMLOptionElement[]} */
  get #slottedOptions() {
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
      [
        this.#optionsPopover,
        "beforetoggle",
        this.#optionsPopoverBeforeToggleHandlerBound,
      ],
      [this.#optionsPopover, "toggle", this.#optionsPopoverToggleHandlerBound],
      [this.#optionsPopover, "click", this.#optionsPopoverClickHandlerBound],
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
    this.toggleAttribute("disabled", this.#_disabled);
  }
  // #endregion Public getters and setters

  // #region Lifecycle methods
  constructor() {
    super();
    if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
    this.#shadowRoot = this.attachShadow({ mode: "open" });
    this.#shadowRoot.innerHTML = FilterableSelectBase.#getShadowRootTemplate();
    this.#internals = this.attachInternals();
  }

  connectedCallback() {
    this.#updateSelectedValueWrapperText();
    this.#updateFormValues();
    this.#addOptionTabIndex();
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
    if (!filterValue) {
      this.#resetOptionsList();
      return;
    }

    this.#filterOptionsList(filterValue);
  }
  #filterInputHandlerBound = this.#filterInputHandler.bind(this);

  /** @type {EventListener} */
  #optionsPopoverBeforeToggleHandler(event) {
    if (/** @type {ToggleEvent} */ (event).newState === "closed") return;

    this.#resetOptionsList();
  }
  #optionsPopoverBeforeToggleHandlerBound =
    this.#optionsPopoverBeforeToggleHandler.bind(this);

  /** @type {EventListener} */
  #optionsPopoverToggleHandler(event) {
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
  #optionsPopoverToggleHandlerBound =
    this.#optionsPopoverToggleHandler.bind(this);

  /** @type {EventListener} */
  #focusOutsideHandler(event) {
    const target = FilterableSelectBase.#eventFiredOnTarget(event, this);
    if (target === null) {
      this.#optionsPopover?.hidePopover();
    }
  }
  #focusOutsideHandlerBound = this.#focusOutsideHandler.bind(this);

  /** @type {EventListener} */
  #optionsPopoverClickHandler(event) {
    const selectedOption = /** @type {HTMLOptionElement} */ (
      FilterableSelectBase.#eventFiredOnTarget(event, "option")
    );
    if (!selectedOption) return;

    const value = selectedOption.value;
    if (value === undefined) return;

    if (this._multiple) {
      FilterableSelectBase._hideOption(selectedOption, true);
    }
    this.#addValue(value);

    this.#slottedOptions.forEach((option) => {
      const isSelected = this._value.has(option.value);
      FilterableSelectBase._selectOption(option, isSelected);
    });

    this.#updateSelectedValueWrapperText();
    if (this.#filter) {
      this.#filter.value = "";
    }
    event.stopPropagation();
    this.#optionsPopover?.hidePopover();
  }
  #optionsPopoverClickHandlerBound =
    this.#optionsPopoverClickHandler.bind(this);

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
      this.#optionsPopover?.togglePopover();
      return;
    }

    const value = target.dataset.id;
    if (value === undefined) return;

    this.#removeValue(value);
    this.#updateSelectedValueWrapperText();
    const matchingOption = this.#slottedOptions.find(
      (option) => option.value === value,
    );
    if (matchingOption) {
      FilterableSelectBase._hideOption(matchingOption, false);
      FilterableSelectBase._selectOption(matchingOption, false);
    }
  };
  #filterableSelectClickHandlerBound =
    this.#filterableSelectClickHandler.bind(this);

  /** @type {EventListener} */
  #filterableSelectKeydownHandler(event) {
    const key = /** @type {KeyboardEvent} */ (event).key;
    const focussedOption = /** @type {HTMLElement | null} */ (
      this.#slottedOptions.find((option) => option.matches(":focus"))
    );
    const popoverOpen = this.#optionsPopover?.matches(":popover-open") ?? false;
    switch (key) {
      case "Escape":
        event.preventDefault();
        this.#optionsPopover?.hidePopover();
        this.#selectedValueWrapper?.focus();
        break;
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        if (!popoverOpen) {
          this.#optionsPopover?.showPopover();
          return;
        }
        this.#handleTabOrder(key, focussedOption);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (!popoverOpen) {
          this.#optionsPopover?.showPopover();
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
   * @description Set the `hidden` property and toggles the `hidden` attribute based on the passed value
   * @param {HTMLOptionElement} option
   * @param {boolean} hidden
   * @returns {void}
   */
  static _hideOption(option, hidden) {
    option.hidden = hidden;
    option.toggleAttribute("hidden", hidden);
  }

  /**
   * @description Set the `selected` property and toggles the `selected` attribute based on the passed value
   * @param {HTMLOptionElement} option
   * @param {boolean} selected
   * @returns {void}
   */
  static _selectOption(option, selected) {
    option.selected = selected;
    option.toggleAttribute("selected", selected);
  }

  #addOptionTabIndex() {
    this.#slottedOptions.forEach((option) => {
      option.tabIndex = 0;
    });
  }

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
   * @returns {{checkedOptions: HTMLOptionElement[], checkedValues: string[]}}
   */
  _getInitialOptionsAndValues() {
    const checkedOptions = this.#slottedOptions.filter(
      (option) => option.selected,
    );
    const checkedValues = checkedOptions.map((option) => option.value);
    return { checkedOptions, checkedValues };
  }

  /**
   * @param {"ArrowUp"|"ArrowDown"} key
   * @param {HTMLElement|null} focussedOption
   */
  #handleTabOrder(key, focussedOption) {
    const filterFocussed = this.#filter?.matches(":focus");
    const firstOption = this.#slottedOptions.at(0) ?? null;
    const lastOption = this.#slottedOptions.at(-1) ?? null;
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
   * @param {string} filterValue
   * @returns {void}
   */
  #filterOptionsList(filterValue) {
    const filterText = FilterableSelectBase.#removeAccents(filterValue)
      .toLowerCase()
      .trim();
    this.#slottedOptions.forEach((option) => {
      const optionText = FilterableSelectBase.#removeAccents(
        option.textContent ?? "",
      )
        .toLowerCase()
        .trim();
      FilterableSelectBase._hideOption(
        option,
        !optionText.includes(filterText),
      );
    });
  }

  /**
   * @returns {void}
   */
  #resetOptionsList() {
    this.#slottedOptions.forEach((option) => {
      const hide = this._multiple ? this._value.has(option.value) : false;
      FilterableSelectBase._hideOption(option, hide);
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
   * @param {string} str
   * @returns {string}
   */
  static #removeAccents(str) {
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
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

  // #region Template
  /** @returns {string} */
  static #getShadowRootTemplate() {
    return `
      <style>
        :host {
          display: inline-block;
          border: 1px solid #444;
          padding-block: 0.25rem;
          padding-inline: 0.5rem 1.5rem;
          background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%0A%3Cpath%20d%3D%22M9.5%2010.5L12.1997%2013.1997V13.1997C12.3656%2013.3656%2012.6344%2013.3656%2012.8003%2013.1997V13.1997L15.5%2010.5%22%20stroke%3D%22%23444%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E");
          background-repeat: no-repeat;
          background-size: 1.6rem 1.6rem;
          background-position: right center;
          anchor-name: --input-anchor;
        }

        :host(:focus-visible) {
          outline: 2px solid currentColor;
          outline-offset: 2px;
        }

        .text-ellipsis {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        #selected-value,
        input {
          font: inherit;
          width: 100%;
          box-sizing: border-box;
        }

        input {
          padding: 0.25rem 0.5rem;
          border: 1px solid #444;
        }

        [multiple] .chosen-value {
          border-radius: 50dvi;
          background: #ccc;
          padding: 0.25rem 0.5rem;
        }

        .chosen-value button {
          border: none;
          background: transparent;
        }

        #options-popover {
          position: absolute;
          position-anchor: --input-anchor;
          position-area: block-end span-inline-end;
          position-try-fallbacks: flip-block;
          border: 1px solid #444;
        }

        #options-popover slot {
          display: block;
          max-block-size: 40dvb;
          overflow-y: auto;
        }

        ::slotted(option) {
          display: block;
          padding: 0.5rem;
          cursor: pointer;
          border: 1px solid transparent;
        }

        ::slotted(option:focus),
        ::slotted(option:hover) {
          background-color: #eee;
          border-color: #ccc;
        }

        ::slotted(option[selected]) {
          background-color: #ddd;
          border-color: #bbb;
        }

        ::slotted(option[hidden]) {
          display: none;
        }
      </style>
      <div
        class="text-ellipsis"
        aria-haspopup="listbox"
        aria-expanded="false"
        id="selected-value"
      ></div>
      <div popover="manual" id="options-popover" class="text-ellipsis" role="listbox">
        <input type="search" value="" placeholder="Type to filter options..." />
        <slot></slot>
      </div>
    `;
  }
  // #endregion Template
}
