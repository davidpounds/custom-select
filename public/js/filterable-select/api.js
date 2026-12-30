// @ts-check

/**
 * @typedef {object} PaginatedResult
 * @property {number} first
 * @property {number|null} prev
 * @property {number|null} next
 * @property {number} last
 * @property {number} pages
 * @property {number} items
 * @property {{id: string, name: string}[]} data
 */

/**
 * @param {string} url
 * @param {string} [filter=""]
 * @param {number} [page=0]
 * @param {number} [limit=20]
 * @param {AbortSignal} [signal]
 * @returns {Promise<PaginatedResult | null>}
 */
async function loadFromApi(url, filter = "", page = 0, limit = 20, signal) {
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
    const result = await fetch(apiUrl.href, { signal });
    if (!result.ok || result.status !== 200) {
      throw new Error("Server result was not OK");
    }
    const data = await result.json();
    if (!checkDataShape(data)) {
      throw new Error("Returned data not in expected format");
    }

    return /** @type {PaginatedResult} */ (data);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return null;
    }

    console.error(error);
  }
  return null;
}

/**
 * @description Checks that the passed data (from the API) matches the shape of PaginatedResult
 * @param {any} data
 * @returns {boolean}
 */
function checkDataShape(data) {
  // @property {{id: string, name: string}[]} data
  const expectedNumericProperties = [
    { name: "first", nullable: false },
    { name: "prev", nullable: true },
    { name: "next", nullable: true },
    { name: "last", nullable: false },
    { name: "pages", nullable: false },
    { name: "items", nullable: false },
  ];
  const numericPropertiesMatch = expectedNumericProperties.every(
    ({ name, nullable }) => {
      const hasProperty = data.hasOwnProperty(name);
      const isNumber = typeof data[name] === "number";
      const isValidNull = nullable && data[name] === null;
      return hasProperty && (isNumber || isValidNull);
    },
  );
  if (!numericPropertiesMatch) return false;

  if (!data.hasOwnProperty("data") || !Array.isArray(data.data)) return false;

  return /** @type {any[]} */ (data.data).every((item) => {
    const validId =
      item.hasOwnProperty("id") &&
      ["string", "number"].includes(typeof item.id);
    const validName =
      item.hasOwnProperty("name") && typeof item.id === "string";
    return validId && validName;
  });
}

/**
 * @param {string} apiUrl
 * @param {string} filterValue
 * @param {AbortSignal} signal
 * @returns {Promise<HTMLElement[]|null>}
 */
export async function apiOptionFilter(apiUrl, filterValue, signal) {
  const { data = [], items = 0 } =
    (await loadFromApi(apiUrl, filterValue, 0, 20, signal)) ?? {};

  const options = /** @type {HTMLElement[]} */ (
    data.map(({ id, name }) => {
      const option = document.createElement("option");
      option.value = String(id).replaceAll(/[^A-Z0-9]/gi, "");
      option.textContent = name;
      return option;
    })
  );

  if (data.length < items) {
    const filterMoreDiv = document.createElement("div");
    filterMoreDiv.classList.add("optionlike", "filter-more");
    filterMoreDiv.textContent = `Showing ${data.length} of ${items} options. Filter more to reduce.`;
    options.push(filterMoreDiv);
  }
  return options;
}
