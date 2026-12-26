// @ts-check
import FilterableSelectBase from "./filterable-select-base.js";
import {
  getInitialOptionsAndValues,
  hideElement,
  selectOption,
} from "./option-list.js";

export default class FilterableSelectMultiple extends FilterableSelectBase {
  // #region Private and protected properties
  /** @type {boolean} */
  _multiple = true;
  // #endregion Private and protected properties

  // #region Public getters
  /** @type {string[]} */
  get value() {
    return Array.from(this._value);
  }
  // #endregion Public getters

  // #region Lifecycle methods
  connectedCallback() {
    this._setInitialValue();
    super.connectedCallback();
  }
  // #endregion Lifecycle methods

  // #region Private methods
  _setInitialValue() {
    const { checkedOptions, checkedValues } = getInitialOptionsAndValues(
      this._slottedOptions,
    );
    if (checkedValues.length === 0) return;

    this._value = new Set(checkedValues);
    checkedOptions.forEach((option) => {
      hideElement(option, true);
      selectOption(option, true);
    });
  }
  // #endregion Private methods
}
