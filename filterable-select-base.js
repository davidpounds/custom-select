// @ts-check

// #region Types
/** @typedef {any[]} EventHandler */
// #endregion Types

export default class FilterableSelectBase extends HTMLElement {
  // #region Static properties
  static formAssociated = true;

  static get observedAttributes() {
    // Value can't be set using attributes on the `<filterable-select>` tag. Set the `checked` attribute of the child `<option>` tags instead
    // The `multiple`, `name` and `placeholder` attributes can't be changed via JS, but their values are read from the HTML attributes
    return ["disabled"];
  }
  // #endregion Static properties

  // #region Private and protected properties
  /** @type {ElementInternals} */
  #internals;

  /** @type {ShadowRoot} */
  _shadowRoot;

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
  get _name() {
    return this.getAttribute("name") ?? "";
  }

  /** @type {string} */
  get _placeholder() {
    return this.getAttribute("placeholder") || "";
  }

  /** @type {HTMLElement[]} */
  get _chosenLabels() {
    const chosenOptions = this._slottedOptions.filter((o) =>
      this._value.has(o.value),
    );

    if (chosenOptions.length === 0) return [this.#makePlaceholder()];

    return chosenOptions.map((o) => this.#makeLabel(o));
  }

  /** @type {HTMLElement | null} */
  get _selectedValueWrapper() {
    return this._shadowRoot.querySelector("#selected-value");
  }

  /** @type {HTMLInputElement | null} */
  get _filter() {
    return this._shadowRoot.querySelector(`input[type="search"]`);
  }

  /** @type {HTMLElement | null} */
  get _optionsPopover() {
    return this._shadowRoot.querySelector("#options-popover");
  }

  /** @type {HTMLOptionElement[]} */
  get _slottedOptions() {
    const slot = this._shadowRoot.querySelector("slot");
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
      [this._filter, "input", this.#filterInputHandlerBound],
      [
        this._optionsPopover,
        "beforetoggle",
        this.#optionsPopoverBeforeToggleHandlerBound,
      ],
      [this._optionsPopover, "toggle", this.#optionsPopoverToggleHandlerBound],
      [this._optionsPopover, "click", this.#optionsPopoverClickHandlerBound],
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
    this._shadowRoot = this.attachShadow({ mode: "open" });
    this._shadowRoot.innerHTML = this._getShadowRootTemplate();
    this.#internals = this.attachInternals();
  }

  connectedCallback() {
    this.#setInitialValue();
    this._updateSelectedValueWrapperText();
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
    if (!this._filter) return;

    const filterValue = this._filter.value;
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
    this._filter?.focus();
  }
  #optionsPopoverToggleHandlerBound =
    this.#optionsPopoverToggleHandler.bind(this);

  /** @type {EventListener} */
  #focusOutsideHandler(event) {
    const target = this.#eventFiredOnTarget(event, this);
    if (target === null) {
      this._optionsPopover?.hidePopover();
    }
  }
  #focusOutsideHandlerBound = this.#focusOutsideHandler.bind(this);

  /** @type {EventListener} */
  #optionsPopoverClickHandler(event) {
    const option = /** @type {HTMLOptionElement} */ (
      this.#eventFiredOnTarget(event, "option")
    );
    if (!option) return;

    const value = option.value;
    if (value === undefined) return;

    if (this._multiple) {
      option.hidden = true;
    }
    this._addValue(value);

    this._updateSelectedValueWrapperText();
    if (this._filter) {
      this._filter.value = "";
    }
    event.stopPropagation();
    this._optionsPopover?.hidePopover();
  }
  #optionsPopoverClickHandlerBound =
    this.#optionsPopoverClickHandler.bind(this);

  /**
   * @param {Event} event
   */
  #filterableSelectClickHandler = (event) => {
    event.preventDefault();
    const target = this.#eventFiredOnTarget(event, ".remove-button");
    if (!target) {
      this._optionsPopover?.togglePopover();
      return;
    }

    const value = target.dataset.id;
    if (value === undefined) return;

    this._removeValue(value);
    this._updateSelectedValueWrapperText();
    const matchingOption = this._slottedOptions.find(
      (option) => option.value === value,
    );
    if (matchingOption) {
      matchingOption.hidden = false;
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
    const popoverOpen = this._optionsPopover?.matches(":popover-open") ?? false;
    switch (key) {
      case "Escape":
        event.preventDefault();
        this._optionsPopover?.hidePopover();
        this._selectedValueWrapper?.focus();
        break;
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        if (!popoverOpen) {
          this._optionsPopover?.showPopover();
          return;
        }
        this.#handleTabOrder(key, focussedOption);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (!popoverOpen) {
          this._optionsPopover?.showPopover();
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

  #addOptionTabIndex() {
    this._slottedOptions.forEach((option) => {
      option.tabIndex = 0;
    });
  }

  /**
   * @param {Event} event
   * @param {HTMLElement|string} target
   * @returns {HTMLElement|null}
   */
  #eventFiredOnTarget(event, target) {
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

  #setInitialValue() {
    const checkedOptions = this._slottedOptions.filter(
      (option) => option.selected,
    );
    const checkedValues = checkedOptions.map((option) => option.value);
    if (checkedValues.length === 0) return;

    this._value = new Set(
      this._multiple ? checkedValues : [checkedValues.at(0) ?? ""],
    );
    if (this._multiple) {
      checkedOptions.forEach((option) =>
        this.#updateOption(option, true, true),
      );
    }
  }

  /**
   * @param {HTMLOptionElement} option
   * @param {boolean} [hidden=false]
   * @param {boolean} [selected=false]
   */
  #updateOption(option, hidden = false, selected = false) {
    if (!option) return;

    option.hidden = hidden;
    option.selected = selected;
  }

  /**
   * @param {"ArrowUp"|"ArrowDown"} key
   * @param {HTMLElement|null} focussedOption
   */
  #handleTabOrder(key, focussedOption) {
    const firstOption = this._slottedOptions.at(0) ?? null;
    const lastOption = this._slottedOptions.at(-1) ?? null;
    if (!firstOption || !lastOption) return;

    if (key === "ArrowDown") {
      const nextOption = /** @type {HTMLElement | null} */ (
        focussedOption?.nextElementSibling ?? firstOption
      );
      nextOption?.focus();
    } else if (key === "ArrowUp") {
      let prevOption = /** @type {HTMLElement | null} */ (
        focussedOption?.previousElementSibling ??
          this._optionsPopover?.querySelector("option:last-of-type")
      );
      if (!prevOption?.matches("option")) {
        prevOption = lastOption;
      }
      prevOption?.focus();
    }
  }

  _updateSelectedValueWrapperText() {
    if (!this._selectedValueWrapper) return;

    this._selectedValueWrapper.replaceChildren(...this._chosenLabels);
  }

  /**
   * @param {string} filterValue
   * @returns {void}
   */
  #filterOptionsList(filterValue) {
    const filterText = this.#removeAccents(filterValue).toLowerCase().trim();
    this._slottedOptions.forEach((option) => {
      const optionText = this.#removeAccents(option.textContent ?? "")
        .toLowerCase()
        .trim();
      option.hidden = !optionText.includes(filterText);
    });
  }

  /**
   * @returns {void}
   */
  #resetOptionsList() {
    this._slottedOptions.forEach((option) => {
      option.hidden = false;
    });
  }

  #updateFormValues() {
    /** @type {FormData} */
    const formValue = new FormData();
    if (this._name) {
      for (const value of this._value) {
        formValue.append(this._name, value);
      }
    }
    this.#internals.setFormValue(formValue);
  }

  /**
   * @param {string} value
   */
  _addValue(value) {
    if (this._value.has(value)) return;

    if (!this._multiple) this._value.clear();
    this._value.add(value);
    this.#updateFormValues();
  }

  /**
   * @param {string} value
   */
  _removeValue(value) {
    if (!this._multiple || !this._value.has(value)) return;

    this._value.delete(value);
    this.#updateFormValues();
  }

  /**
   * @param {string} str
   * @returns {string}
   */
  #removeAccents(str) {
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  /** @returns {HTMLElement} */
  #makePlaceholder() {
    const placeholder = document.createElement("span");
    placeholder.innerText = this._placeholder;
    return placeholder;
  }

  /**
   * @param {HTMLOptionElement} option
   * @returns {HTMLElement}
   */
  #makeLabel(option) {
    const { textContent: label, value, selected } = option;
    const span = document.createElement("span");
    span.innerText = label;
    span.classList.add("chosen-value");
    span.toggleAttribute("data-selected", selected);
    if (this._multiple) {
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
  _getShadowRootTemplate() {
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
          max-block-size: 40dvb;
          overflow-y: auto;
        }

        input[type="search"] {
          position: sticky;
          inset-block-start: 0;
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
