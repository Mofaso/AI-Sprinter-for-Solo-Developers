/**
 * Main Application Logic & State Management
 */

// --- State Management ---
let state = {
    sprints: [],     // Array of { id, title, date, tasks: [] }
    currentSprintId: null,
    theme: 'cyberpunk'
};

const STORAGE_KEY = 'aiSprintPlannerData';

function loadState() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            // Migrate old v1 format (array of tasks) to new format if needed
            if (Array.isArray(parsed)) {
                state.sprints = [{
                    id: 'sprint-' + Date.now(),
                    title: 'Legacy Sprint',
                    date: new Date().toLocaleDateString(),
                    tasks: parsed
                }];
            } else {
                state.sprints = parsed.sprints || [];
                state.theme = parsed.theme || 'cyberpunk';
                state.currentSprintId = parsed.currentSprintId || (state.sprints.length ? state.sprints[0].id : null);
            }
        } catch (e) {
            console.error("Failed to parse saved data", e);
        }
    }

    // Create an initial sprint if completely empty
    if (state.sprints.length === 0) {
        createNewSprint("My First Sprint");
    } else if (!state.currentSprintId) {
        state.currentSprintId = state.sprints[0].id;
    }
}

function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    renderSidebar();
    renderBoard();
}

// --- DOM Elements ---
const DOM = {
    authOverlay: document.getElementById('authOverlay'),
    authTitle: document.getElementById('authTitle'),
    authSubtitle: document.getElementById('authSubtitle'),
    authSubmitBtn: document.getElementById('authSubmitBtn'),
    authToggleText: document.getElementById('authToggleText'),
    authToggleBtn: document.getElementById('authToggleBtn'),
    authUsername: document.getElementById('authUsername'),
    authPassword: document.getElementById('authPassword'),
    signOutBtn: document.getElementById('signOutBtn'),
    authConfirmPasswordGroup: document.getElementById('authConfirmPasswordGroup'),
    authConfirmPassword: document.getElementById('authConfirmPassword'),
    passwordStrengthContainer: document.getElementById('passwordStrengthContainer'),
    strengthMeterFill: document.getElementById('strengthMeterFill'),
    strengthMeterText: document.getElementById('strengthMeterText'),
    appContainer: document.getElementById('app'),

    sidebar: document.getElementById('sidebar'),
    sidebarToggleBtn: document.getElementById('sidebarToggleBtn'),
    goalSection: document.getElementById('goalSection'),
    goalTitle: document.getElementById('goalTitle'),
    goalInput: document.getElementById('goalInput'),
    generateBtn: document.getElementById('generateBtn'),
    loadingIndicator: document.getElementById('loadingIndicator'),

    sidebarList: document.getElementById('sprintHistoryList'),
    newSprintBtn: document.getElementById('newSprintBtn'),

    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeMenu: document.getElementById('themeMenu'),
    themeOptions: document.querySelectorAll('.theme-option'),

    columns: {
        'todo': document.getElementById('list-todo'),
        'in-progress': document.getElementById('list-in-progress'),
        'done': document.getElementById('list-done')
    },
    counts: {
        'todo': document.querySelector('#col-todo .task-count'),
        'in-progress': document.querySelector('#col-in-progress .task-count'),
        'done': document.querySelector('#col-done .task-count')
    }
};

// --- Initialization ---
function init() {
    loadState();
    applyTheme(state.theme);
    renderSidebar();
    renderBoard();
    updateGoalSectionVisibility();
    setupEventListeners();
    setupDragAndDrop();

    // Auth Overlay Logic
    if (sessionStorage.getItem('aiSprintAuth') === 'true') {
        DOM.authOverlay.classList.add('hidden');
        DOM.appContainer.classList.remove('hidden');
    } else {
        DOM.authOverlay.classList.remove('hidden');
        DOM.appContainer.classList.add('hidden');
    }
}

// --- Drag and Drop Logic ---
let draggedTaskId = null;

function setupDragAndDrop() {
    // Setup Drop Zones
    document.querySelectorAll('.column').forEach(column => {
        column.addEventListener('dragover', e => {
            e.preventDefault(); // Must prevent default to allow drop
            column.classList.add('drag-over');
        });

        column.addEventListener('dragleave', e => {
            column.classList.remove('drag-over');
        });

        column.addEventListener('drop', e => {
            e.preventDefault();
            column.classList.remove('drag-over');

            const newStatus = column.dataset.status;
            if (draggedTaskId && newStatus) {
                updateTaskStatus(draggedTaskId, newStatus);
            }
        });
    });
}

// --- Core Actions ---

function getCurrentSprint() {
    return state.sprints.find(s => s.id === state.currentSprintId);
}

function createNewSprint(presetTitle = null) {
    const newSprint = {
        id: 'sprint-' + Date.now(),
        title: presetTitle || 'New Sprint',
        date: new Date().toLocaleDateString(),
        tasks: []
    };
    state.sprints.unshift(newSprint); // Add to top
    state.currentSprintId = newSprint.id;
    saveState();
}

function selectSprint(sprintId) {
    state.currentSprintId = sprintId;
    saveState();
}

function updateGoalSectionVisibility() {
    const currentSprint = getCurrentSprint();
    if (currentSprint && currentSprint.tasks.length > 0) {
        // Hide input area if tasks already exist for this sprint
        DOM.goalInput.parentElement.style.display = 'none';
        DOM.goalTitle.textContent = currentSprint.title;
    } else {
        DOM.goalInput.parentElement.style.display = 'flex';
        DOM.goalTitle.textContent = "What's your sprint goal?";
    }
}

async function handleGenerateSprint() {
    const goal = DOM.goalInput.value.trim();
    if (!goal) return;

    if (!window.AI.isConfigured()) {
        alert("Please configure your Gemini API Key directly inside config.js.");
        return;
    }

    // UI Loading State
    DOM.generateBtn.disabled = true;
    DOM.loadingIndicator.classList.remove('hidden');

    try {
        const generatedTasks = await window.AI.generateSprintTasks(goal);

        // Append new tasks to To Do list (ensuring unique IDs just in case)
        const newTasks = generatedTasks.map(t => ({
            ...t,
            id: t.id + '-' + Date.now(), // Ensure uniqueness
            status: 'todo'
        }));

        const currentSprint = getCurrentSprint();
        if (currentSprint) {
            currentSprint.title = goal; // Update title to reflect the goal
            currentSprint.tasks = [...currentSprint.tasks, ...newTasks];
            saveState();
        }

        DOM.goalInput.value = ''; // clear input
        updateGoalSectionVisibility();

    } catch (error) {
        alert("Error generating tasks: " + error.message);
    } finally {
        // Reset UI
        DOM.generateBtn.disabled = false;
        DOM.loadingIndicator.classList.add('hidden');
    }
}

function updateTaskStatus(taskId, newStatus) {
    const currentSprint = getCurrentSprint();
    if (!currentSprint) return;

    const taskIndex = currentSprint.tasks.findIndex(t => t.id === taskId);
    if (taskIndex > -1) {
        currentSprint.tasks[taskIndex].status = newStatus;
        saveState();
    }
}

function deleteTask(taskId) {
    const currentSprint = getCurrentSprint();
    if (!currentSprint) return;

    if (confirm("Delete this task?")) {
        currentSprint.tasks = currentSprint.tasks.filter(t => t.id !== taskId);
        saveState();
    }
}

function deleteSprint(sprintId) {
    if (confirm("Are you sure you want to completely delete this sprint and all its tasks?")) {
        state.sprints = state.sprints.filter(s => s.id !== sprintId);
        if (state.currentSprintId === sprintId) {
            state.currentSprintId = state.sprints.length > 0 ? state.sprints[0].id : null;
        }
        if (state.sprints.length === 0) {
            createNewSprint("My First Sprint"); // prevent empty state crash
        }
        saveState();
        updateGoalSectionVisibility();
    }
}

// --- Render Logic ---
function renderSidebar() {
    DOM.sidebarList.innerHTML = '';
    state.sprints.forEach(sprint => {
        const div = document.createElement('div');
        div.className = `sprint-item ${sprint.id === state.currentSprintId ? 'active' : ''}`;
        div.innerHTML = `
            <div class="sprint-item-content">
                <div class="sprint-item-title">${escapeHTML(sprint.title)}</div>
                <div class="sprint-item-date">${escapeHTML(sprint.date)}</div>
            </div>
            <div class="sprint-item-actions">
                <button class="delete-sprint-btn" title="Delete Sprint"><i class="ph ph-trash"></i></button>
            </div>
        `;
        div.addEventListener('click', (e) => {
            if (e.target.closest('.delete-sprint-btn')) {
                deleteSprint(sprint.id);
            } else {
                selectSprint(sprint.id);
                renderSidebar();
                renderBoard();
                updateGoalSectionVisibility();
            }
        });
        DOM.sidebarList.appendChild(div);
    });
}

function renderBoard() {
    // Clear lists
    Object.values(DOM.columns).forEach(col => col.innerHTML = '');

    // Reset counts
    const counts = { 'todo': 0, 'in-progress': 0, 'done': 0 };

    const currentSprint = getCurrentSprint();

    if (currentSprint) {
        currentSprint.tasks.forEach(task => {
            if (!DOM.columns[task.status]) return; // Failsafe

            counts[task.status]++;
            const taskEl = createTaskElement(task);
            DOM.columns[task.status].appendChild(taskEl);
        });
    }

    // Update count labels
    Object.keys(counts).forEach(status => {
        DOM.counts[status].textContent = counts[status];
    });
}

function createTaskElement(task) {
    const div = document.createElement('div');
    div.className = 'task-card';
    div.draggable = true;
    div.dataset.id = task.id;

    div.innerHTML = `
        <div class="task-title-row">
            <button class="task-checkbox ${task.status === 'done' ? 'checked' : ''}" title="Toggle Status">
                <i class="ph ${task.status === 'done' ? 'ph-check-circle' : 'ph-circle'}"></i>
            </button>
            <div class="task-title ${task.status === 'done' ? 'completed-text' : ''}">${escapeHTML(task.title)}</div>
        </div>
        <div class="task-desc" title="${escapeHTML(task.description)}">${escapeHTML(task.description)}</div>
        <div class="task-meta">
            <span class="task-size">${escapeHTML(task.size)}</span>
            <div class="task-actions">
                <button class="delete-btn" title="Delete Task"><i class="ph ph-trash"></i></button>
            </div>
        </div>
    `;

    // Drag Events
    div.addEventListener('dragstart', (e) => {
        draggedTaskId = task.id;
        div.classList.add('dragging');
        // e.dataTransfer.setData('text/plain', task.id); // for external browser drop compatibility
    });

    div.addEventListener('dragend', () => {
        div.classList.remove('dragging');
        draggedTaskId = null;
    });

    // Delete Event
    div.querySelector('.delete-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteTask(task.id);
        renderBoard();
        updateGoalSectionVisibility();
    });

    // Checkbox Toggle Event
    div.querySelector('.task-checkbox').addEventListener('click', (e) => {
        e.stopPropagation();
        const newStatus = task.status === 'done' ? 'in-progress' : 'done';
        updateTaskStatus(task.id, newStatus);
    });

    return div;
}

// --- Utilities ---
function escapeHTML(str) {
    const p = document.createElement('p');
    p.appendChild(document.createTextNode(str));
    return p.innerHTML;
}

// --- Theme Logic ---
function applyTheme(themeName) {
    state.theme = themeName;
    document.documentElement.setAttribute('data-theme', themeName);

    // Update active state in menu
    DOM.themeOptions.forEach(opt => {
        opt.classList.toggle('active', opt.dataset.theme === themeName);
    });

    saveState();
}

function setupEventListeners() {
    let isSignup = false;

    // Toggle Auth Mode
    DOM.authToggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        isSignup = !isSignup;

        if (isSignup) {
            DOM.authTitle.textContent = "Create an Account";
            DOM.authSubtitle.textContent = "Join Solo Builders and turbocharge your productivity.";
            DOM.authSubmitBtn.textContent = "Sign Up";
            DOM.authToggleText.textContent = "Already have an account? ";
            DOM.authToggleBtn.textContent = "Sign In instead";

            // Show Sign Up Only Fields
            DOM.authConfirmPasswordGroup.classList.remove('hidden');
            DOM.passwordStrengthContainer.classList.remove('hidden');
        } else {
            DOM.authTitle.textContent = "Welcome to AI Sprint Planner";
            DOM.authSubtitle.textContent = "Sign in to manage your sprints and turbocharge your productivity.";
            DOM.authSubmitBtn.textContent = "Sign In";
            DOM.authToggleText.textContent = "Don't have an account? ";
            DOM.authToggleBtn.textContent = "Sign Up instead";

            // Hide Sign Up Only Fields
            DOM.authConfirmPasswordGroup.classList.add('hidden');
            DOM.passwordStrengthContainer.classList.add('hidden');

            // Clear Sign Up fields
            DOM.authConfirmPassword.value = '';
        }
    });

    // Password Strength Logic
    DOM.authPassword.addEventListener('input', () => {
        if (!isSignup) return;

        const pwd = DOM.authPassword.value;
        let strength = 0;
        let color = 'var(--danger)';
        let text = 'Weak';

        if (pwd.length > 0) {
            if (pwd.length >= 8) strength++;
            if (pwd.match(/[a-z]+/)) strength++;
            if (pwd.match(/[A-Z]+/)) strength++;
            if (pwd.match(/[0-9]+/)) strength++;
            if (pwd.match(/[$@#&!]+/)) strength++;

            if (strength <= 1) {
                color = 'var(--danger)';
                text = 'Weak';
                strength = 25;
            } else if (strength === 2 || strength === 3) {
                color = '#f59e0b'; // warning fallback
                text = 'Fair';
                strength = 50;
            } else if (strength === 4) {
                color = 'var(--primary)';
                text = 'Good';
                strength = 75;
            } else {
                color = '#10b981'; // success fallback
                text = 'Strong';
                strength = 100;
            }
        }

        DOM.strengthMeterFill.style.width = `${strength}%`;
        DOM.strengthMeterFill.style.backgroundColor = color;
        DOM.strengthMeterText.textContent = `Strength: ${text}`;
        DOM.strengthMeterText.style.color = color;
    });

    // Sign Out Logic
    if (DOM.signOutBtn) {
        DOM.signOutBtn.addEventListener('click', () => {
            if (confirm("Are you sure you want to sign out?")) {
                sessionStorage.removeItem('aiSprintAuth');
                sessionStorage.removeItem('aiSprintUser');
                // Clear forms
                DOM.authUsername.value = '';
                DOM.authPassword.value = '';
                DOM.authConfirmPassword.value = '';
                DOM.strengthMeterFill.style.width = '0%';
                DOM.strengthMeterText.textContent = 'Strength: Weak';

                DOM.authOverlay.classList.remove('hidden');
                DOM.appContainer.classList.add('hidden');
            }
        });
    }

    // Auth Form Logic (LocalStorage Database Mock)
    DOM.authSubmitBtn.addEventListener('click', () => {
        const user = DOM.authUsername.value.trim();
        const pass = DOM.authPassword.value;
        const dbKey = 'aiSprintUsersDB';
        let usersDB = JSON.parse(localStorage.getItem(dbKey)) || {};

        if (!user || !pass) {
            alert("Please enter your Username and Password.");
            return;
        }

        if (isSignup) {
            const confirm = DOM.authConfirmPassword.value;

            if (user.length < 3) {
                alert("Please enter a username with at least 3 characters.");
                return;
            }
            if (pass.length < 6) {
                alert("Password must be at least 6 characters.");
                return;
            }
            if (pass !== confirm) {
                alert("Passwords do not match!");
                return;
            }
            if (usersDB[user]) {
                alert("Username is already taken. Please choose another one or Sign In.");
                return;
            }

            // Save new user to "Database"
            usersDB[user] = { password: pass };
            localStorage.setItem(dbKey, JSON.stringify(usersDB));
            alert("Account created successfully! You are now signed in.");

            // Log them in automatically after sign up
            loginUser(user);
        } else {
            // Sign In Logic
            const record = usersDB[user];
            if (!record) {
                alert("Account not found. Please check your username or Sign Up instead.");
                return;
            }
            if (record.password !== pass) {
                alert("Incorrect password. Please try again.");
                return;
            }

            // Successful Login
            loginUser(user);
        }
    });

    function loginUser(username) {
        sessionStorage.setItem('aiSprintAuth', 'true');
        sessionStorage.setItem('aiSprintUser', username);
        DOM.authOverlay.classList.add('hidden');
        DOM.appContainer.classList.remove('hidden');

        // Optional: you could display the username in the topbar here
    }

    // Sprint Generation
    DOM.generateBtn.addEventListener('click', handleGenerateSprint);

    // Allow 'Enter' key config
    DOM.goalInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleGenerateSprint();
    });

    // Sidebar
    DOM.sidebarToggleBtn.addEventListener('click', () => {
        DOM.sidebar.classList.toggle('collapsed');
    });

    DOM.newSprintBtn.addEventListener('click', () => {
        createNewSprint("New Sprint Goal");
        renderSidebar();
        renderBoard();
        updateGoalSectionVisibility();
    });

    // Themes
    DOM.themeToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        DOM.themeMenu.classList.toggle('hidden');
    });

    DOM.themeOptions.forEach(btn => {
        btn.addEventListener('click', (e) => {
            applyTheme(e.target.dataset.theme);
        });
    });

    // Close theme menu when clicking outside
    document.addEventListener('click', (e) => {
        if (!DOM.themeDropdown?.contains(e.target)) {
            DOM.themeMenu.classList.add('hidden');
        }
    });
}

// Ensure dropdown exists for outside click check
DOM.themeDropdown = document.querySelector('.theme-dropdown');

// Boot up
document.addEventListener('DOMContentLoaded', init);
