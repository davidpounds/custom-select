# Medium severity

API filtering leaves stale or inconsistent option state

- Network errors leave the previous API response displayed.
- There is no explicit error state.

Reconnect can overwrite runtime selection state

- filterable-select-multiple.js and filterable-select.js recalculate initial values on every connectedCallback.
- Removing and reattaching an element can discard selections made at runtime.

# Low severity

Popover accessibility state is incomplete

- The popover lacks an accessible relationship to the selected-value wrapper.
