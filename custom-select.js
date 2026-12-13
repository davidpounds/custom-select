// @ts-check

// #region Types
/**
 * @typedef {object} EventHandler
 * @property {EventTarget | null} target
 * @property {string} type
 * @property {EventListener} handler
 */
// #endregion Types

export default class CustomSelect extends HTMLElement {
  // #region Static properties
  static formAssociated = true;

  static get observedAttributes() {
    // Value can't be set using attributes on the `<custom-select>` tag. Set the `checked` attribute of the child `<option>` tags instead
    return ["name", "placeholder", "disabled", "multiple"];
  }
  // #endregion Static properties

  // #region Private properties
  /** @type {ElementInternals} */
  #internals;

  /** @type {ShadowRoot} */
  #shadowRoot;

  /** @type {string} */
  #_name = "";

  /** @type {Set<string>} */
  #value = new Set();

  /** @type {HTMLElement[]} */
  get #chosenLabels() {
    const chosenOptions = this.#slottedOptions.filter((o) =>
      this.#value.has(o.value),
    );

    if (chosenOptions.length === 0) {
      const placeholder = document.createElement("span");
      placeholder.innerText = this.placeholder;
      return [placeholder];
    }

    return chosenOptions.map((o) => {
      const label = document.createElement("span");
      label.innerText = o.label;
      label.classList.add("chosen-value");
      if (this.multiple) {
        label.insertAdjacentHTML(
          "beforeend",
          `<button type="button" data-id="${o.value}" class="remove-button">&times;</button>`,
        );
      }
      return label;
    });
  }

  /** @type {string} */
  #_placeholder = "";

  /** @type {boolean} */
  #_disabled = false;

  /** @type {boolean} */
  #_multiple = false;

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
      {
        target: this.#filter,
        type: "input",
        handler: this.#filterInputHandlerBound,
      },
      {
        target: this.#optionsPopover,
        type: "beforetoggle",
        handler: this.#optionsPopoverBeforeToggleHandlerBound,
      },
      {
        target: this.#optionsPopover,
        type: "toggle",
        handler: this.#optionsPopoverToggleHandlerBound,
      },
      {
        target: this.#optionsPopover,
        type: "click",
        handler: this.#optionsPopoverClickHandlerBound,
      },
      { target: this, type: "keydown", handler: this.#keydownHandlerBound },
      {
        target: this.#selectedValueWrapper,
        type: "click",
        handler: this.#selectedValueWrapperClickHandlerBound,
      },
    ];
  }

  #documentFocusHandlersAttached = false;
  // #endregion Private properties

  // #region Public properties
  /** @type {string} */
  get name() {
    return this.#_name;
  }

  set name(value) {
    this.#_name = String(value);
    this.setAttribute("name", this.#_name);
  }

  /** @type {string} */
  get placeholder() {
    return this.#_placeholder;
  }

  /** @type {string} */
  set placeholder(value) {
    this.#_placeholder = value;
    this.#updateSelectedValueWrapperText();
    this.setAttribute("placeholder", this.#_placeholder);
  }

  /** @type {boolean} */
  get disabled() {
    return this.#_disabled;
  }

  /** @type {boolean} */
  set disabled(value) {
    this.#_disabled = Boolean(value);
    this.toggleAttribute("disabled", this.#_disabled);
  }

  /** @type {boolean} */
  get multiple() {
    return this.#_multiple;
  }

  /** @type {boolean} */
  set multiple(value) {
    this.#_multiple = Boolean(value);
    this.toggleAttribute("multiple", this.#_multiple);
  }
  // #endregion Public properties

  // #region Lifecycle methods
  constructor() {
    super();
    this.#shadowRoot = this.attachShadow({ mode: "open" });
    this.#shadowRoot.innerHTML = this.#getShadowRootTemplate();
    this.#internals = this.attachInternals();
    this.#updateFormValues();
  }

  connectedCallback() {
    this.#updateSelectedValueWrapperText();
    this.#EVENT_HANDLERS.forEach((eventHandler) => {
      eventHandler.target?.addEventListener(
        eventHandler.type,
        eventHandler.handler,
      );
    });
  }

  disconnectedCallback() {
    this.#EVENT_HANDLERS.forEach((eventHandler) => {
      eventHandler.target?.removeEventListener(
        eventHandler.type,
        eventHandler.handler,
      );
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

    if (name === "name") this.name = newValue;
    if (name === "placeholder") this.placeholder = newValue;
    if (name === "disabled") this.disabled = newValue !== null;
    if (name === "multiple") this.multiple = newValue !== null;
  }
  // #endregion Lifecycle methods

  // #region Event handler methods
  /** @type {EventListener} */
  #filterInputHandler() {
    if (!this.#filter) return;
    const filterValue = this.#filter.value;
    if (!filterValue) {
      this.#updateOptionsList(this.#slottedOptions);
      return;
    }

    const filteredOptions = this.#slottedOptions.filter((option) =>
      this.#optionMatchesFilter(option, filterValue),
    );
    this.#updateOptionsList(filteredOptions);
  }
  #filterInputHandlerBound = this.#filterInputHandler.bind(this);

  /** @type {EventListener} */
  #optionsPopoverBeforeToggleHandler(event) {
    if (/** @type {ToggleEvent} */ (event).newState === "closed") return;

    this.#updateOptionsList(this.#slottedOptions);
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
    const target = /** @type {Node} */ (event.target);
    if (target !== this) {
      this.#optionsPopover?.hidePopover();
    }
  }
  #focusOutsideHandlerBound = this.#focusOutsideHandler.bind(this);

  /** @type {EventListener} */
  #optionsPopoverClickHandler(event) {
    const li = /** @type {HTMLLIElement} */ (event.target).closest("li");
    if (!li) return;

    const value = li.dataset.value;
    if (value === undefined) return;

    this.#updateValue(value);

    this.#updateSelectedValueWrapperText();
    if (this.#filter) {
      this.#filter.value = "";
    }
    this.#optionsPopover?.hidePopover();
  }
  #optionsPopoverClickHandlerBound =
    this.#optionsPopoverClickHandler.bind(this);

  /**
   * @param {Event} event
   */
  #selectedValueWrapperClickHandler = (event) => {
    event.preventDefault();
    const target = /** @type {HTMLElement} */ (event.target);
    if (target.matches(".remove-button")) {
      const value = target.dataset.id;
      if (value === undefined) return;

      this.#updateValue(value);
      this.#updateSelectedValueWrapperText();
    } else {
      this.#optionsPopover?.togglePopover();
    }
  };
  #selectedValueWrapperClickHandlerBound =
    this.#selectedValueWrapperClickHandler.bind(this);

  /** @type {EventListener} */
  #keydownHandler(event) {
    const key = /** @type {KeyboardEvent} */ (event).key;
    if (key === "Escape") {
      this.#optionsPopover?.hidePopover();
      this.#selectedValueWrapper?.focus();
    }
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (!this.#optionsPopover?.matches(":popover-open")) {
        this.#optionsPopover?.showPopover();
        return;
      }
      const focussedOption = /** @type {HTMLElement | null} */ (
        this.#optionsPopover?.querySelector("li:focus")
      );
      const firstOption = /** @type {HTMLElement | null} */ (
        this.#optionsPopover?.querySelector("li:first-child")
      );
      const lastOption = /** @type {HTMLElement | null} */ (
        this.#optionsPopover?.querySelector("li:last-child")
      );
      if (key === "ArrowDown") {
        const nextOption = /** @type {HTMLElement | null} */ (
          focussedOption?.nextElementSibling ?? firstOption
        );
        nextOption?.focus();
      } else if (key === "ArrowUp") {
        let prevOption = /** @type {HTMLElement | null} */ (
          focussedOption?.previousElementSibling ??
            this.#optionsPopover?.querySelector("li:last-child")
        );
        if (!prevOption?.matches("li")) {
          prevOption = lastOption;
        }
        prevOption?.focus();
      }
    }
    if (key === "Enter" || key === " ") {
      const focussedOption = /** @type {HTMLElement | null} */ (
        this.#optionsPopover?.querySelector("li:focus")
      );
      focussedOption?.click();
    }
  }
  #keydownHandlerBound = this.#keydownHandler.bind(this);
  // #endregion Event handler methods

  // #region Private methods
  #updateSelectedValueWrapperText() {
    if (!this.#selectedValueWrapper) return;

    this.#selectedValueWrapper.replaceChildren(...this.#chosenLabels);
  }

  /**
   * @param {HTMLOptionElement[]} options
   * @returns {void}
   */
  #updateOptionsList(options) {
    const ul = this.#optionsPopover?.querySelector("ul");
    if (!ul) return;

    const optionElements = options.map((option) => {
      const li = document.createElement("li");
      li.textContent = option.textContent;
      li.dataset.value = option.value;
      li.tabIndex = 0;
      return li;
    });

    ul.replaceChildren(...optionElements);
  }

  /**
   * @param {HTMLOptionElement} option
   * @param {string} filter
   * @returns {boolean}
   */
  #optionMatchesFilter(option, filter) {
    const optionText = this.#removeAccents(option.textContent ?? "")
      .toLowerCase()
      .trim();
    const filterText = this.#removeAccents(filter).toLowerCase().trim();

    return optionText.includes(filterText);
  }

  #updateFormValues() {
    /** @type {string | FormData} */
    let formValue = "";
    if (this.#value.size > 0 && !this.multiple) {
      const setIterator = this.#value.values();
      formValue = setIterator.next().value ?? "";
    }
    if (this.multiple) {
      formValue = new FormData();
      if (this.name) {
        for (const value of this.#value) {
          formValue.append(this.name, value);
        }
      }
    }
    this.#internals.setFormValue(formValue);
  }

  /**
   * @param {string} value
   */
  #updateValue(value) {
    if (this.#value.has(value)) {
      this.#value.delete(value);
    } else {
      if (!this.multiple) this.#value.clear();
      this.#value.add(value);
    }
    this.#updateFormValues();
  }

  /**
   * @param {string} str
   * @returns {string}
   */
  #removeAccents(str) {
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  /** @returns {string} */
  #getShadowRootTemplate() {
    return `
      <style>
        :host {
          display: inline-block;
        }

        .text-ellipsis {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        #selected-value {
          anchor-name: --input-anchor;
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

        ul {
          list-style: none;
          margin: 0;
          padding: 0;
        }

        li {
          padding: 0.5rem;
          cursor: pointer;
          border: 1px solid transparent;

          &:focus,
          &:hover {
            background-color: #eee;
            border-color: #ccc;
          }
        }

        slot {
          display: none;
        }
      </style>
      <div
        tabindex="0"
        class="text-ellipsis"
        aria-haspopup="listbox"
        aria-expanded="false"
        id="selected-value"
      ></div>
      <div popover="manual" id="options-popover" class="text-ellipsis" role="listbox">
        <input type="search" value="" placeholder="Type to filter options..." />
        <ul>
        </ul>
      </div>
      <slot></slot>
    `;
  }
  // #region Private methods
}
