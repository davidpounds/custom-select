// @ts-check
/*
API access and result mapping — 
  Move #loadFromApi and the API-specific part of #apiOptionFilter into an API helper or small client. 
  Keep DOM updates in the component; have the helper return typed option data. 
  The pagination metadata currently destructured in the filter handler could be clarified as part of that separation.
*/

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

let latestTimestamp = 0;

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
    const data = await result.json();
    return /** @type {PaginatedResult} */ ({
      ...data,
      timestamp: new Date().getTime(),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return null;
    }

    console.error(error);
  }
  return null;
}

/**
 * @param {string} apiUrl
 * @param {string} filterValue
 * @param {AbortSignal} signal
 * @returns {Promise<HTMLElement[]|null>}
 */
export async function apiOptionFilter(apiUrl, filterValue, signal) {
  const {
    data = [],
    items = 0,
    timestamp = -1,
  } = (await loadFromApi(apiUrl, filterValue, 0, 20, signal)) ?? {};
  if (timestamp <= latestTimestamp) return null; // Prevents out-of-order fetch responses messing up the rendering

  latestTimestamp = timestamp;
  const options = /** @type {HTMLElement[]} */ (
    data.map(({ id, name }) => {
      const option = document.createElement("option");
      option.value = id;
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
