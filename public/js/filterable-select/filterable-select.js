// @ts-check
import FilterableSelectBase from "./filterable-select-base.js";
import { getInitialOptionsAndValues } from "./option-list.js";

export default class FilterableSelect extends FilterableSelectBase {
  // #region Private and protected properties
  /** @type {boolean} */
  _multiple = false;
  // #endregion Private and protected properties

  // #region Public getters
  /** @type {string} */
  get value() {
    if (this._value.size === 0) return "";

    const iterator = this._value.values();
    return iterator.next().value ?? "";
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
    const { checkedValues } = getInitialOptionsAndValues(this._slottedOptions);
    if (checkedValues.length === 0) return;

    this._value = new Set([checkedValues.at(0) ?? ""]);
  }
  // #endregion Private methods
}
