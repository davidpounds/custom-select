// @ts-check

export default class CustomSelect extends HTMLElement {
  static formAssociated = true;

  static get observedAttributes() {
    return ["placeholder", "value"];
  }

  /** @type {ElementInternals} */
  #internals;

  /** @type {ShadowRoot} */
  #shadowRoot;

  /** @type {string} */
  #_value = "";

  /** @type {string} */
  get value() {
    return this.#_value;
  }

  set value(value) {
    this.#_value = String(value);
    this.#internals.setFormValue(this.#_value);
    this.setAttribute("value", this.#_value);
  }

  /** @type {string | null} */
  get #chosenLabel() {
    const option = this.#slottedOptions.find((o) => o.value === this.value);
    return option ? option.label : null;
  }

  /** @type {string} */
  #_placeholder = "";

  /** @type {string} */
  get placeholder() {
    return this.#_placeholder;
  }

  set placeholder(value) {
    this.#_placeholder = value;
    this.#updateSelectedValueButtonText();
    this.setAttribute("placeholder", this.#_placeholder);
  }

  /** @type {HTMLButtonElement | null} */
  get #selectedValueButton() {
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

  constructor() {
    super();
    this.#shadowRoot = this.attachShadow({ mode: "open" });
    this.#shadowRoot.innerHTML = this.#getShadowRootTemplate();
    this.#internals = this.attachInternals();
    this.#internals.setFormValue(this.value);
  }

  connectedCallback() {
    this.#updateSelectedValueButtonText();
    this.#filter?.addEventListener("input", this.#filterInputHandlerBound);
    this.#optionsPopover?.addEventListener(
      "beforetoggle",
      this.#optionsPopoverBeforeToggleHandlerBound,
    );
    this.#optionsPopover?.addEventListener(
      "click",
      this.#optionsPopoverClickHandlerBound,
    );
  }

  disconnectedCallback() {
    this.#filter?.removeEventListener("input", this.#filterInputHandlerBound);
    this.#optionsPopover?.removeEventListener(
      "beforetoggle",
      this.#optionsPopoverBeforeToggleHandlerBound,
    );
    this.#optionsPopover?.removeEventListener(
      "click",
      this.#optionsPopoverClickHandlerBound,
    );
  }

  /**
   * Called when an observed attribute has been added, removed, updated, or replaced. Note: only attributes listed in the observedAttributes property will receive this callback.
   * @param {string} name The attribute name
   * @param {string} oldValue The old attribute value
   * @param {string} newValue The new attribute value
   */
  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue) return;

    if (name === "placeholder") this.placeholder = newValue;
    if (name === "value") this.value = newValue;
  }

  #filterInputHandler() {
    if (!this.#filter) return;

    this.value = this.#filter.value;
  }
  #filterInputHandlerBound = this.#filterInputHandler.bind(this);

  #optionsPopoverBeforeToggleHandler() {
    const ul = this.#optionsPopover?.querySelector("ul");
    if (!ul) return;

    const options = this.#slottedOptions.map((option) => {
      const li = document.createElement("li");
      li.textContent = option.textContent;
      li.dataset.value = option.value;
      return li;
    });

    ul.replaceChildren(...options);
  }
  #optionsPopoverBeforeToggleHandlerBound =
    this.#optionsPopoverBeforeToggleHandler.bind(this);

  /**
   * @param {*} event
   * @returns {void}
   */
  #optionsPopoverClickHandler(event) {
    const li = event.target.closest("li");
    if (!li) return;

    const value = li.dataset.value;
    if (value === undefined) return;

    this.value = value;
    this.#updateSelectedValueButtonText();
    if (this.#filter) {
      this.#filter.value = "";
    }
    this.#optionsPopover?.toggleAttribute("open", false);
  }
  #optionsPopoverClickHandlerBound =
    this.#optionsPopoverClickHandler.bind(this);

  #updateSelectedValueButtonText() {
    if (!this.#selectedValueButton) return;

    this.#selectedValueButton.textContent =
      this.#chosenLabel ?? this.placeholder;
  }

  /** @returns {string} */
  #getShadowRootTemplate() {
    return `
      <style>
        :host {
          display: inline-block;
        }

        #selected-value {
          anchor-name: --input-anchor;
        }
        
        input {
          width: 100%;
          box-sizing: border-box;
        }

        #options-popover {
          position: absolute;
          position-anchor: --input-anchor;
          position-area: block-end span-inline-end;
          position-try-fallbacks: flip-block;
          border: 1px solid #444;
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

          &:hover {
            background-color: #eee;
            border-color: #ccc;
          }
        }

        slot {
          display: none;
        }
      </style>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded="false"
        id="selected-value"
        popovertarget="options-popover"
        popovertargetaction="toggle"
      ></button>
      <div popover="manual" id="options-popover">
        <input type="search" value="" placeholder="Type to filter options..." />
        <ul>
        </ul>
      </div>
      <slot></slot>
    `;
  }
}
