// @ts-check

// #region Types
/** @typedef {any[]} EventHandler */

/**
 * @typedef {object} PaginatedResult
 * @property {number} first
 * @property {number|null} prev
 * @property {number|null} next
 * @property {number} last
 * @property {number} pages
 * @property {number} items
 * @property {{id: string, name: string}[]} data
 * @property {number} timestamp
 */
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
  get #popover() {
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
    FilterableSelectBase.#disableElement(this, this.#_disabled);
  }
  // #endregion Public getters and setters

  // #region Lifecycle methods
  constructor() {
    super();
    if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
    this.#shadowRoot = this.attachShadow({ mode: "open" });
    this.#shadowRoot.innerHTML = FilterableSelectBase.#getShadowRootTemplate(
      this.#usingApi,
    );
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
    this.#usingApi
      ? this.#apiOptionFilter(filterValue)
      : this.#inlineOptionFilter(filterValue);
  }
  #filterInputHandlerBound = this.#filterInputHandler.bind(this);

  /**
   * @param {string} filterValue
   */
  async #apiOptionFilter(filterValue) {
    if (filterValue) {
      const {
        data = [],
        items = 0,
        timestamp = 0,
      } = (await FilterableSelectBase.#loadFromApi(
        this.#apiurl,
        filterValue,
      )) ?? {};
      const filterMore = data.length > items;

      this.replaceChildren(
        ...data.map(({ id, name }) => {
          const option = document.createElement("option");
          option.value = id;
          option.textContent = name;
          return option;
        }),
      );
    } else {
      this.#resetOptionsList();
    }
  }

  /**
   * @param {string} filterValue
   */
  #inlineOptionFilter(filterValue) {
    if (filterValue) {
      this.#filterOptionsList(filterValue);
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
      FilterableSelectBase._hideElement(selectedOption, true);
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
    const matchingOption = this.#slottedOptions.find(
      (option) => option.value === value,
    );
    if (matchingOption) {
      FilterableSelectBase._hideElement(matchingOption, false);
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
   * @description Set the `hidden` property and toggles the `hidden` attribute based on the passed value
   * @param {HTMLElement} element
   * @param {boolean} hidden
   * @returns {void}
   */
  static _hideElement(element, hidden) {
    element.hidden = hidden;
    element.toggleAttribute("hidden", hidden);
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

  /**
   * @description Toggles the `disabled` attribute based on the passed value
   * @param {HTMLElement} element
   * @param {boolean} disabled
   * @returns {void}
   */
  static #disableElement(element, disabled) {
    element.toggleAttribute("disabled", disabled);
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
    let visibleElements = 0;
    this.#slottedOptions.forEach((option) => {
      const optionText = FilterableSelectBase.#removeAccents(
        option.textContent ?? "",
      )
        .toLowerCase()
        .trim();
      const show = optionText.includes(filterText);
      FilterableSelectBase._hideElement(option, !show);
      visibleElements += show ? 1 : 0;
    });

    this.#popover?.querySelector(".insert-link")?.remove();
    this.#popover?.querySelector(".no-records")?.remove();

    if (visibleElements === 0) {
      this.#popover?.insertAdjacentHTML(
        "beforeend",
        `<div class="no-records">No records matched &quot;${filterValue.trim()}&quot;</div>`,
      );
    }

    if (visibleElements >= 5 || !this.#createurl) return;

    const createUrl = new URL(this.#createurl, document.location.href);
    createUrl.searchParams.append("name", filterValue.trim());
    this.#popover?.insertAdjacentHTML(
      "beforeend",
      `<a href="${createUrl}" class="insert-link">Create new entry for ${filterValue.trim()}</a>`,
    );
  }

  /**
   * @returns {void}
   */
  #resetOptionsList() {
    this.#slottedOptions.forEach((option) => {
      const hide = this._multiple ? this._value.has(option.value) : false;
      FilterableSelectBase._hideElement(option, hide);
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

  /**
   * @param {string} url
   * @param {string} [filter=""]
   * @param {number} [page=0]
   * @param {number} [limit=20]
   * @returns {Promise<PaginatedResult | null>}
   */
  static async #loadFromApi(url, filter = "", page = 0, limit = 20) {
    if (!url) return null;

    try {
      const apiUrl = new URL(url, document.location.href);
      apiUrl.searchParams.append("_page", page.toFixed(0));
      apiUrl.searchParams.append("_per_page", limit.toFixed(0));
      if (filter) {
        apiUrl.searchParams.append(
          "_where",
          JSON.stringify({
            or: [
              {
                id: {
                  contains: filter,
                },
              },
              {
                name: {
                  contains: filter,
                },
              },
            ],
          }),
        );
      }
      const result = await fetch(apiUrl.href);
      const data = await result.json();
      return /** @type {PaginatedResult} */ ({
        ...data,
        timestamp: new Date().getTime(),
      });
    } catch (error) {
      console.error(error);
    }
    return null;
  }
  // #endregion Private methods

  // #region Template
  /**
   * @param {boolean} usingApi
   * @returns {string}
   */
  static #getShadowRootTemplate(usingApi) {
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
          min-inline-size: 15rem;
          max-block-size: 40dvb;
          overflow-y: auto;
        }

        .insert-link,
        .no-records,
        ::slotted(option) {
          display: block;
          padding: 0.5rem;
          border: 1px solid transparent;
        }
        
        .no-records {
          color: #666;
        }
        
        ::slotted(option) {
          cursor: pointer;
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
        <input type="search" value="" placeholder="${usingApi ? "Start typing to see options..." : "Type to filter options..."}" />
        <slot></slot>
      </div>
    `;
  }
  // #endregion Template
}
