// ---------- DOM elements ----------
const usernameInput = document.getElementById("usernameInput");
const searchBtn = document.getElementById("searchBtn");
const resultDiv = document.getElementById("result");
const themeToggleBtn = document.getElementById("themeToggleBtn");

// ---------- State ----------
let currentRepos = [];       // full repos list (for chart + sorting)
let currentUsername = "";
let languageChartInstance = null; // Chart.js instance track korar jonno

let peopleState = {
  type: null,
  page: 1,
  loading: false,
};

// ==========================================================
// FEATURE 4: DARK / LIGHT THEME TOGGLE
// ==========================================================
function initTheme() {
  const savedTheme = localStorage.getItem("theme") || "dark";
  applyTheme(savedTheme);
}

function applyTheme(theme) {
  if (theme === "light") {
    document.body.classList.add("light");
    themeToggleBtn.textContent = "☀️";
  } else {
    document.body.classList.remove("light");
    themeToggleBtn.textContent = "🌙";
  }
  localStorage.setItem("theme", theme);
}

themeToggleBtn.addEventListener("click", () => {
  const isLight = document.body.classList.contains("light");
  applyTheme(isLight ? "dark" : "light");
});

initTheme();

// ==========================================================
// FEATURE 10: URL ROUTING (Shareable Search)
// ==========================================================

// Search shurute URL e query param check kori.
// Example: index.html?user=shimul1725 -> shimul1725 auto search hobe
function loadUserFromURL() {
  const params = new URLSearchParams(window.location.search);
  const userFromURL = params.get("user");

  if (userFromURL) {
    usernameInput.value = userFromURL;
    fetchGithubUser(userFromURL);
  }
}

// Search successful hole URL update kori (page reload na kore)
function updateURL(username) {
  const newURL = `${window.location.pathname}?user=${encodeURIComponent(username)}`;
  window.history.pushState({ username }, "", newURL);
}

// Browser er Back/Forward button chapleo jeno kaj kore
window.addEventListener("popstate", (event) => {
  const params = new URLSearchParams(window.location.search);
  const userFromURL = params.get("user");
  if (userFromURL) {
    usernameInput.value = userFromURL;
    fetchGithubUser(userFromURL, false); // false = URL abar update korar dorkar nai
  } else {
    resultDiv.innerHTML = "";
    usernameInput.value = "";
  }
});

// Page load hobar somoy URL check kori
loadUserFromURL();

// ==========================================================
// SEARCH TRIGGER
// ==========================================================
searchBtn.addEventListener("click", () => {
  const username = usernameInput.value.trim();

  if (username === "") {
    resultDiv.innerHTML = `<p class="error">Please enter a username!</p>`;
    return;
  }

  fetchGithubUser(username);
});

usernameInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    searchBtn.click();
  }
});

// ==========================================================
// MAIN FETCH FUNCTION
// ==========================================================
// shouldUpdateURL parameter দিয়ে বুঝি এটা normal search naki popstate থেকে call hocche
async function fetchGithubUser(username, shouldUpdateURL = true) {
  resultDiv.innerHTML = `<div class="spinner"></div><p class="loading">Searching for "${username}"...</p>`;

  peopleState = { type: null, page: 1, loading: false };

  try {
    const userRes = await fetch(`https://api.github.com/users/${username}`);
    if (!userRes.ok) throw new Error("User not found");
    const userData = await userRes.json();

    // per_page=100 rakhchi jate language chart e beshi repo cover hoy
    const reposRes = await fetch(
      `https://api.github.com/users/${username}/repos?sort=created&per_page=100`
    );
    const reposData = await reposRes.json();

    currentRepos = reposData;
    currentUsername = username;

    renderUserCard(userData);

    if (shouldUpdateURL) {
      updateURL(username);
    }
  } catch (error) {
    resultDiv.innerHTML = `<p class="error">❌ ${error.message}</p>`;
  }
}

// ==========================================================
// RENDER USER CARD
// ==========================================================
function renderUserCard(user) {
  resultDiv.innerHTML = `
    <div class="card">
      <img src="${user.avatar_url}" alt="${user.login}" />
      <h2>${user.name || user.login}</h2>
      <p>@${user.login}</p>
      <p>${user.bio ? user.bio : "No bio available."}</p>

      <div class="stats">
        <span id="followersStat">👥 Followers: ${user.followers}</span>
        <span id="followingStat">➡️ Following: ${user.following}</span>
        <span>📦 Repos: ${user.public_repos}</span>
      </div>

      <div class="repos-header">
        <h3>Recent Repositories:</h3>
        <select id="sortSelect">
          <option value="recent">Recently Created</option>
          <option value="stars">Most Stars</option>
          <option value="updated">Recently Updated</option>
          <option value="name">Name (A-Z)</option>
        </select>
      </div>
      <div id="reposList"></div>

      <div class="chart-section">
        <h3>Languages Used:</h3>
        <div class="chart-wrapper">
          <canvas id="languageChart"></canvas>
        </div>
      </div>

      <div class="people-list" id="peopleList">
        <h3 id="peopleTitle"></h3>
        <div class="people-grid" id="peopleGrid"></div>
        <button class="load-more-btn" id="loadMoreBtn">Load more</button>
      </div>
    </div>
  `;

  renderRepos(currentRepos);
  renderLanguageChart(currentRepos);

  document.getElementById("sortSelect").addEventListener("change", (e) => {
    const sorted = sortRepos(currentRepos, e.target.value);
    renderRepos(sorted);
  });

  document.getElementById("followersStat").addEventListener("click", () => {
    togglePeopleList("followers");
  });
  document.getElementById("followingStat").addEventListener("click", () => {
    togglePeopleList("following");
  });

  document.getElementById("loadMoreBtn").addEventListener("click", () => {
    loadMorePeople();
  });
}

// ==========================================================
// FEATURE 5: REPO SORT / FILTER
// ==========================================================
function sortRepos(repos, sortType) {
  const copy = repos.slice();

  switch (sortType) {
    case "stars":
      return copy.sort((a, b) => b.stargazers_count - a.stargazers_count);
    case "updated":
      return copy.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    case "name":
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case "recent":
    default:
      return copy.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
}

function renderRepos(repos) {
  const listEl = document.getElementById("reposList");

  if (repos.length === 0) {
    listEl.innerHTML = "<p>No repositories found.</p>";
    return;
  }

  const topFour = repos.slice(0, 4);

  listEl.innerHTML = topFour
    .map(
      (repo) => `
      <div class="repo-item">
        <a href="${repo.html_url}" target="_blank">${repo.name}</a>
        <span>⭐ ${repo.stargazers_count}</span>
      </div>
    `
    )
    .join("");
}

// ==========================================================
// FEATURE 8: REPO LANGUAGE PIE CHART
// ==========================================================
function renderLanguageChart(repos) {
  // Step 1: Kototbar kon language ese ta count kori
  // repo.language null hote pare (jemon: README-only repo), tai filter kore বাদ dei
  const languageCounts = {};

  repos.forEach((repo) => {
    if (repo.language) {
      languageCounts[repo.language] = (languageCounts[repo.language] || 0) + 1;
    }
  });

  const labels = Object.keys(languageCounts);
  const data = Object.values(languageCounts);

  const chartWrapper = document.querySelector(".chart-wrapper");

  // Jodi kono language data e na thake (shob repo e language null)
  if (labels.length === 0) {
    chartWrapper.innerHTML = "<p>No language data available.</p>";
    return;
  }

  const ctx = document.getElementById("languageChart").getContext("2d");

  // Age kono chart draw kora thakle seta destroy kore dei
  // na hole purono chart er upore notun chart overlap hoye jabe
  if (languageChartInstance) {
    languageChartInstance.destroy();
  }

  // Kichu common color palette, language onujayi color assign hobe
  const colors = [
    "#f1e05a", "#3572A5", "#e34c26", "#563d7c", "#00ADD8",
    "#178600", "#b07219", "#89e051", "#f34b7d", "#2b7489",
    "#701516", "#4F5D95", "#DA5B0B", "#00599C",
  ];

  languageChartInstance = new Chart(ctx, {
    type: "pie",
    data: {
      labels: labels,
      datasets: [
        {
          data: data,
          backgroundColor: colors.slice(0, labels.length),
          borderColor: "#ffffff20",
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: getComputedStyle(document.body).getPropertyValue("--text"),
            boxWidth: 12,
            font: { size: 11 },
          },
        },
      },
    },
  });
}

// ==========================================================
// FEATURE 6: FOLLOWERS / FOLLOWING LIST (with pagination)
// ==========================================================
function togglePeopleList(type) {
  const peopleListEl = document.getElementById("peopleList");
  const titleEl = document.getElementById("peopleTitle");

  if (peopleState.type === type && peopleListEl.classList.contains("show")) {
    peopleListEl.classList.remove("show");
    return;
  }

  peopleState = { type, page: 1, loading: false };
  document.getElementById("peopleGrid").innerHTML = "";
  titleEl.textContent = type === "followers" ? "Followers" : "Following";
  peopleListEl.classList.add("show");

  loadMorePeople();
}

async function loadMorePeople() {
  if (peopleState.loading || !peopleState.type) return;

  peopleState.loading = true;
  const loadMoreBtn = document.getElementById("loadMoreBtn");
  loadMoreBtn.textContent = "Loading...";

  try {
    const res = await fetch(
      `https://api.github.com/users/${currentUsername}/${peopleState.type}?page=${peopleState.page}&per_page=12`
    );
    const people = await res.json();

    const grid = document.getElementById("peopleGrid");
    grid.innerHTML += people
      .map(
        (person) => `
        <a class="person-item" href="${person.html_url}" target="_blank">
          <img src="${person.avatar_url}" alt="${person.login}" />
          <div>${person.login}</div>
        </a>
      `
      )
      .join("");

    if (people.length < 12) {
      loadMoreBtn.style.display = "none";
    } else {
      loadMoreBtn.style.display = "block";
      peopleState.page += 1;
    }
  } catch (error) {
    console.error("Failed to load people list:", error);
  } finally {
    peopleState.loading = false;
    loadMoreBtn.textContent = "Load more";
  }
}