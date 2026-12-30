// @ts-check

/**
 * @param {boolean} usingApi
 * @returns {string}
 */
export function getShadowRootTemplate(usingApi) {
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

        #options-popover[loading]::before {
          position: absolute;
          inset: 0 0 auto 0;
          block-size: 2px;
          content: "";
          background: linear-gradient(90deg, transparent, #e53935, transparent);
          background-size: 200% 100%;
          animation: loading-indicator 1s linear infinite;
        }

        @keyframes loading-indicator {
          from {
            background-position: 100% 0;
          }
          to {
            background-position: -100% 0;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          #options-popover[loading]::before {
            animation: none;
            background-position: 50% 0;
          }
        }
          
        #options-popover slot {
          display: block;
          min-inline-size: 15rem;
          max-block-size: 40dvb;
          overflow-y: auto;
        }

        .optionlike,
        ::slotted(.optionlike),
        ::slotted(option) {
          display: block;
          padding: 0.5rem;
          border: 1px solid transparent;
        }
        
        ::slotted(.no-records),
        ::slotted(.filter-more) {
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
