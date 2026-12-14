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
    // Multiple can't be changed via JS, but its value is read from the HTML attribute
    return ["name", "placeholder", "disabled"];
  }
  // #endregion Static properties

  // #region Private properties
  /** @type {ElementInternals} */
  #internals;

  /** @type {ShadowRoot} */
  #shadowRoot;

  /** @type {MutationObserver|null} */
  #observer = null;

  /** @type {string} */
  #_name = "";

  /** @type {Set<string>} */
  #value = new Set();

  /** @type {HTMLElement[]} */
  get #chosenLabels() {
    const chosenOptions = this.#slottedOptions.filter((o) =>
      this.#value.has(o.value),
    );

    if (chosenOptions.length === 0) return [this.#makePlaceholder()];

    return chosenOptions.map((o) => this.#makeLabel(o));
  }

  /** @type {string} */
  #_placeholder = "";

  /** @type {boolean} */
  #_disabled = false;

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
        target: this,
        type: "click",
        handler: this.#customSelectClickHandlerBound,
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
  get #multiple() {
    return (
      this.hasAttribute("multiple") &&
      (this.getAttribute("multiple") === "true" ||
        this.getAttribute("multiple") === "")
    );
  }
  // #endregion Public properties

  // #region Lifecycle methods
  constructor() {
    super();
    if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
    this.#shadowRoot = this.attachShadow({ mode: "open" });
    this.#shadowRoot.innerHTML = this.#getShadowRootTemplate();
    this.#internals = this.attachInternals();
    this.#observer = new MutationObserver((records) => {
      console.log(records);
    });
  }

  connectedCallback() {
    this.#setInitialValue();
    this.#updateSelectedValueWrapperText();
    this.#updateFormValues();
    this.#observer?.observe(this, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["hidden", "selected"],
    });
    this.#EVENT_HANDLERS.forEach((eventHandler) => {
      eventHandler.target?.addEventListener(
        eventHandler.type,
        eventHandler.handler,
      );
    });
  }

  disconnectedCallback() {
    this.#observer?.disconnect();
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

    if (this.#multiple) {
      this.#slottedOptions
        .find((option) => option.value === value)
        ?.setAttribute("hidden", "");
      li.setAttribute("hidden", "");
    }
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
  #customSelectClickHandler = (event) => {
    event.preventDefault();
    const target = /** @type {HTMLElement} */ (event.composedPath().at(0));
    if (target.matches(".remove-button")) {
      const value = target.dataset.id;
      if (value === undefined) return;

      this.#updateValue(value);
      this.#updateSelectedValueWrapperText();
      this.#slottedOptions
        .find((option) => option.value === value)
        ?.removeAttribute("hidden");
      this.#optionsPopover
        ?.querySelector(`li[data-value="${value}"]`)
        ?.removeAttribute("hidden");
    } else {
      this.#optionsPopover?.togglePopover();
    }
  };
  #customSelectClickHandlerBound = this.#customSelectClickHandler.bind(this);

  /** @type {EventListener} */
  #keydownHandler(event) {
    event.preventDefault();
    const key = /** @type {KeyboardEvent} */ (event).key;
    const focussedOption = /** @type {HTMLElement | null} */ (
      this.#optionsPopover?.querySelector("li:focus")
    );
    const popoverOpen = this.#optionsPopover?.matches(":popover-open") ?? false;
    switch (key) {
      case "Escape":
        this.#optionsPopover?.hidePopover();
        this.#selectedValueWrapper?.focus();
        break;
      case "ArrowDown":
      case "ArrowUp":
        if (!popoverOpen) {
          this.#optionsPopover?.showPopover();
          return;
        }
        this.#handleTabOrder(key, focussedOption);
        break;
      case "Enter":
      case " ":
        if (!popoverOpen) {
          this.#optionsPopover?.showPopover();
        } else {
          focussedOption?.click();
        }
        break;
    }
  }
  #keydownHandlerBound = this.#keydownHandler.bind(this);
  // #endregion Event handler methods

  // #region Private methods
  #setInitialValue() {
    const checkedOptions = this.#slottedOptions.filter(
      (option) => option.selected,
    );
    const checkedValues = checkedOptions.map((option) => option.value);
    if (checkedValues.length === 0) return;

    this.#value = new Set(
      this.#multiple ? checkedValues : [checkedValues.at(0) ?? ""],
    );
    if (this.#multiple) {
      checkedOptions.forEach((option) => option.setAttribute("hidden", ""));
    }
  }

  /**
   * @param {"ArrowUp"|"ArrowDown"} key
   * @param {HTMLElement|null} focussedOption
   */
  #handleTabOrder(key, focussedOption) {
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
      if (this.#multiple) {
        li.toggleAttribute("hidden", option.hasAttribute("hidden"));
      }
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
    /** @type {FormData} */
    const formValue = new FormData();
    if (this.name) {
      for (const value of this.#value) {
        formValue.append(this.name, value);
      }
    }
    this.#internals.setFormValue(formValue);
  }

  /**
   * @param {string} value
   */
  #updateValue(value) {
    if (this.#value.has(value)) return;

    if (!this.#multiple) this.#value.clear();
    this.#value.add(value);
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
    placeholder.innerText = this.placeholder;
    return placeholder;
  }

  /**
   * @param {{label: string, value: string}} option
   * @returns {HTMLElement}
   */
  #makeLabel(option) {
    const label = document.createElement("span");
    label.innerText = option.label;
    label.classList.add("chosen-value");
    if (this.#multiple) {
      label.insertAdjacentHTML(
        "beforeend",
        `<button type="button" data-id="${option.value}" class="remove-button">&times;</button>`,
      );
    }
    return label;
  }

  /** @returns {string} */
  #getShadowRootTemplate() {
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
