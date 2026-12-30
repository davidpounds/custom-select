# Medium severity

Dynamic light-DOM option changes are not observed

- \_slottedOptions reads options dynamically, but the component has no slotchange listener.
- Newly added options do not receive keyboard tabindex.
- Dynamically added/removed options do not update form state or selected labels.

API filtering leaves stale or inconsistent option state

- Clearing the filter calls resetOptionsList, but a completed API response may replace options afterward.
- Network errors leave the previous API response displayed.
- There is no explicit loading or error state.

Reconnect can overwrite runtime selection state

- filterable-select-multiple.js and filterable-select.js recalculate initial values on every connectedCallback.
- Removing and reattaching an element can discard selections made at runtime.

# Low severity

Popover accessibility state is incomplete

- The popover lacks an accessible relationship to the selected-value wrapper.
