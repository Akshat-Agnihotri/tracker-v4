import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, signInWithPopup, GoogleAuthProvider, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getDatabase, ref, set, onValue } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyAwrpo_McpHunMm2bcIg4J6nJBnaOY95xE",
    authDomain: "tracker-360r.firebaseapp.com",
    databaseURL: "https://tracker-360r-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "tracker-360r",
    storageBucket: "tracker-360r.firebasestorage.app",
    messagingSenderId: "685195495220",
    appId: "1:685195495220:web:78df407a6fe7915b8b8761",
    measurementId: "G-FPM2D6FNYE"
};

let app, auth, database, googleProvider;
let isCloudActive = false;

try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    database = getDatabase(app);
    googleProvider = new GoogleAuthProvider();
    isCloudActive = true;
} catch (e) {
    console.error("Firebase startup failed:", e);
}

document.addEventListener('DOMContentLoaded', () => {
    let donutChartInstance = null;
    let barChartInstance = null;

    const state = {
        currentDateKey: '',
        selectedCalendarDateKey: '',
        attendanceHistory: {},
        currentMonth: new Date().getMonth(),
        currentYear: new Date().getFullYear(),
        user: null
    };

    const quotes = [
        { text: "Consistency creates IITians. Every single task matters.", author: "Core Engine" },
        { text: "Don't count the days, make the days count.", author: "Active Recall Engine" },
        { text: "Small adjustments today yield massive parameters tomorrow.", author: "Analytics Module" },
        { text: "Your potential is a function of your daily consistency.", author: "Workspace Core" }
    ];

    function init() {
        setupDates();
        loadLocalHistory();
        initializeSliders();
        setupEventListeners();
        renderDashboard();
        setupHeatmapTooltips();

        if (isCloudActive && auth) {
            onAuthStateChanged(auth, (firebaseUser) => {
                if (firebaseUser) {
                    state.user = firebaseUser;
                    handleUserLoggedIn(firebaseUser);
                } else {
                    state.user = null;
                    handleUserLoggedOut();
                }
            });
        }
    }

    function setupDates() {
        const today = new Date();
        const options = { day: '2-digit', month: 'short', year: 'numeric' };
        document.getElementById('current-date-display').innerText = today.toLocaleDateString('en-US', options);

        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        state.currentDateKey = `${yyyy}-${mm}-${dd}`;
        state.selectedCalendarDateKey = state.currentDateKey;
    }

    function loadLocalHistory() {
        const stored = localStorage.getItem('360R_attendanceHistory');
        if (stored) {
            try { state.attendanceHistory = JSON.parse(stored); } catch (e) { state.attendanceHistory = {}; }
        }
    }

    /* FIX: Replaced margin toggling with transform translate transitions for smoother alignment */
    function initializeSliders() {
        const loginRadio = document.getElementById("login-slide");
        const signupRadio = document.getElementById("signup-slide");
        const formInner = document.getElementById("auth-form-inner");

        if (loginRadio && signupRadio && formInner) {
            loginRadio.addEventListener("change", () => {
                if (loginRadio.checked) formInner.style.transform = "translateX(0%)";
            });
            signupRadio.addEventListener("change", () => {
                if (signupRadio.checked) formInner.style.transform = "translateX(-50%)";
            });
        }
    }

    function setupEventListeners() {
        document.querySelectorAll('.task-check-node').forEach(box => {
            box.addEventListener('change', (e) => {
                const taskId = e.target.getAttribute('data-task-id');
                updateTaskState(taskId, e.target.checked);
            });
        });

        const cloudBtn = document.getElementById('cloud-status-btn');
        const authModal = document.getElementById('auth-modal');
        const closeAuth = document.getElementById('close-auth-modal');

        if (cloudBtn) cloudBtn.onclick = () => authModal.style.display = 'flex';
        if (closeAuth) closeAuth.onclick = () => authModal.style.display = 'none';

        const loginForm = document.getElementById('login-form-element');
        if (loginForm) {
            loginForm.onsubmit = async (e) => {
                e.preventDefault();
                const email = document.getElementById('login-email-input').value;
                const pass = document.getElementById('login-password-input').value;
                try {
                    await signInWithEmailAndPassword(auth, email, pass);
                    showToast("Access authenticated successfully!", "success");
                    authModal.style.display = 'none';
                } catch (err) {
                    showToast(err.message, "failure");
                }
            };
        }

        const signupForm = document.getElementById('signup-form-element');
        if (signupForm) {
            signupForm.onsubmit = async (e) => {
                e.preventDefault();
                const email = document.getElementById('signup-email-input').value;
                const pass = document.getElementById('signup-password-input').value;
                try {
                    await createUserWithEmailAndPassword(auth, email, pass);
                    showToast("Cloud account initialized!", "success");
                    authModal.style.display = 'none';
                } catch (err) {
                    showToast(err.message, "failure");
                }
            };
        }

        const gBtn = document.getElementById('google-auth-trigger');
        if (gBtn) {
            gBtn.onclick = async () => {
                try {
                    await signInWithPopup(auth, googleProvider);
                    showToast("Authenticated via Google!", "success");
                    authModal.style.display = 'none';
                } catch (err) {
                    showToast(err.message, "failure");
                }
            };
        }

        const logoutBtn = document.getElementById('auth-logout-trigger');
        if (logoutBtn) {
            logoutBtn.onclick = async () => {
                try {
                    await signOut(auth);
                    showToast("Cloud pipeline disconnected.", "success");
                    authModal.style.display = 'none';
                } catch (err) {
                    showToast(err.message, "failure");
                }
            };
        }

        const statusCard = document.getElementById('status-card');
        if (statusCard) statusCard.onclick = () => openCalendarModal();

        document.getElementById('close-calendar-modal').onclick = () => {
            document.getElementById('calendar-modal').style.display = 'none';
        };

        document.getElementById('prev-month').onclick = () => {
            state.currentMonth--;
            if (state.currentMonth < 0) { state.currentMonth = 11; state.currentYear--; }
            renderCalendarGrid();
        };

        document.getElementById('next-month').onclick = () => {
            state.currentMonth++;
            if (state.currentMonth > 11) { state.currentMonth = 0; state.currentYear++; }
            renderCalendarGrid();
        };
    }

    function handleUserLoggedIn(user) {
        document.getElementById('auth-logged-out-view').classList.add('hidden');
        document.getElementById('auth-logged-in-view').classList.remove('hidden');
        document.getElementById('user-display-email').innerText = user.email;
        
        const indicator = document.getElementById('cloud-status-btn');
        indicator.classList.add('cloud-active');
        document.getElementById('cloud-status-text').innerText = "Cloud Synced";

        const cloudRef = ref(database, 'users/' + user.uid + '/attendanceHistory');
        onValue(cloudRef, (snapshot) => {
            const data = snapshot.val();
            if (data) {
                state.attendanceHistory = data;
                localStorage.setItem('360R_attendanceHistory', JSON.stringify(data));
                renderDashboard();
            }
        });
    }

    function handleUserLoggedOut() {
        document.getElementById('auth-logged-out-view').classList.remove('hidden');
        document.getElementById('auth-logged-in-view').classList.add('hidden');
        
        const indicator = document.getElementById('cloud-status-btn');
        indicator.classList.remove('cloud-active');
        document.getElementById('cloud-status-text').innerText = "Cloud Sync Inactive";
        
        loadLocalHistory();
        renderDashboard();
    }

    function syncDataToCloudEngine() {
        if (state.user && isCloudActive) {
            set(ref(database, 'users/' + state.user.uid + '/attendanceHistory'), state.attendanceHistory)
                .catch(e => console.error("Cloud synchronization mismatch:", e));
        }
    }

    function updateTaskState(taskId, isChecked) {
        const key = state.currentDateKey;
        if (!state.attendanceHistory[key]) {
            state.attendanceHistory[key] = { status: 'ABSENT', tasks: { lectures: false, notes: false, dpp: false, revision: false }, note: '' };
        }
        state.attendanceHistory[key].tasks[taskId] = isChecked;

        const t = state.attendanceHistory[key].tasks;
        const complete = t.lectures && t.notes && t.dpp && t.revision;
        const oldStatus = state.attendanceHistory[key].status;
        state.attendanceHistory[key].status = complete ? 'PRESENT' : 'ABSENT';

        if (complete && oldStatus !== 'PRESENT') {
            triggerConfettiEngine();
            showToast("Maximum alignment achieved! Today marked PRESENT.", "success");
        }

        localStorage.setItem('360R_attendanceHistory', JSON.stringify(state.attendanceHistory));
        syncDataToCloudEngine();
        renderDashboard();
    }

    function renderDashboard() {
        const key = state.currentDateKey;
        const record = state.attendanceHistory[key];
        
        document.querySelectorAll('.task-check-node').forEach(box => {
            const id = box.getAttribute('data-task-id');
            box.checked = record && record.tasks ? !!record.tasks[id] : false;
        });

        const statusCard = document.getElementById('status-card');
        const valEl = document.getElementById('attendance-status-val');
        const descEl = document.getElementById('attendance-desc-text');

        if (record && record.status === 'PRESENT') {
            statusCard.className = "card glass status-present animate-pulse";
            valEl.innerText = "PRESENT";
            descEl.innerText = "Superb! All baseline target metrics satisfied completely. Your cloud data synchronizes logs cleanly. Keep pushing.";
        } else {
            statusCard.className = "card glass status-absent";
            valEl.innerText = "ABSENT";
            descEl.innerText = "You have not committed tracking checklist milestones for today yet. Mark your tasks below to update your status architecture live.";
        }

        calculateStreaksAndMetrics();
        renderHeatmapGrid();
        updateAnalyticsCharts();
        rotateMotivationQuotes();
    }

    /* FIX: Corrected loop checks to ensure empty history sets total counts and day streaks to 0 precisely */
    function calculateStreaksAndMetrics() {
        let presentCount = 0;
        let absentCount = 0;
        
        Object.keys(state.attendanceHistory).forEach(k => {
            if (state.attendanceHistory[k].status === 'PRESENT') presentCount++;
            else absentCount++;
        });

        document.getElementById('stat-total-present').innerText = presentCount;
        document.getElementById('stat-total-absent').innerText = absentCount;

        let currentStreak = 0;
        let longestStreak = 0;
        
        for (let i = 0; i < 365; i++) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            const k = `${yyyy}-${mm}-${dd}`;

            if (state.attendanceHistory[k] && state.attendanceHistory[k].status === 'PRESENT') {
                currentStreak++;
            } else {
                break; 
            }
        }

        let temp = 0;
        let trackingDate = new Date(2026, 0, 1);
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);

        while (trackingDate < tomorrow) {
            const y = trackingDate.getFullYear();
            const m = String(trackingDate.getMonth() + 1).padStart(2, '0');
            const d = String(trackingDate.getDate()).padStart(2, '0');
            const k = `${y}-${m}-${d}`;

            if (state.attendanceHistory[k] && state.attendanceHistory[k].status === 'PRESENT') {
                temp++;
                if (temp > longestStreak) longestStreak = temp;
            } else {
                temp = 0;
            }
            trackingDate.setDate(trackingDate.getDate() + 1);
        }

        document.getElementById('current-streak-num').innerText = `${currentStreak} Days`;
        document.getElementById('longest-streak-num').innerText = `${longestStreak} Days`;
    }

    function renderHeatmapGrid() {
        const grid = document.getElementById('heatmap-grid-dom');
        if (!grid) return;
        grid.innerHTML = '';

        let startDate = new Date(2026, 0, 1);
        const startDayOffset = startDate.getDay();
        
        for (let i = 0; i < startDayOffset; i++) {
            const placeholder = document.createElement('div');
            placeholder.className = "heatmap-day hidden";
            grid.appendChild(placeholder);
        }

        for (let day = 1; day <= 366; day++) {
            const d = new Date(2026, 0, day);
            if (d.getFullYear() > 2026) break;

            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            const key = `${yyyy}-${mm}-${dd}`;

            const block = document.createElement('div');
            block.className = "heatmap-day bg-empty";
            
            const record = state.attendanceHistory[key];
            if (record) {
                block.className = record.status === 'PRESENT' ? "heatmap-day bg-present" : "heatmap-day bg-absent";
            }

            const formattedStr = d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
            const statusLabel = record ? record.status : 'UNMARKED';
            block.setAttribute('title', `${formattedStr} &bull; ${statusLabel}`);
            
            block.onclick = () => {
                state.selectedCalendarDateKey = key;
                state.currentMonth = d.getMonth();
                state.currentYear = d.getFullYear();
                openCalendarModal();
            };

            grid.appendChild(block);
        }
    }

    function updateAnalyticsCharts() {
        let presentCount = 0;
        let absentCount = 0;
        let totalTasksCalculated = 0;
        let tasksCheckedCount = 0;

        Object.keys(state.attendanceHistory).forEach(k => {
            const rec = state.attendanceHistory[k];
            if (rec.status === 'PRESENT') presentCount++; else absentCount++;
            
            if (rec.tasks) {
                Object.keys(rec.tasks).forEach(tKey => {
                    totalTasksCalculated++;
                    if (rec.tasks[tKey]) tasksCheckedCount++;
                });
            }
        });

        const totalActiveLogs = presentCount + absentCount;

        const donutCtx = document.getElementById('donutChartCanvas');
        if (donutCtx) {
            if (donutChartInstance) donutChartInstance.destroy();
            donutChartInstance = new Chart(donutCtx, {
                type: 'doughnut',
                data: {
                    labels: ['Present', 'Absent'],
                    datasets: [{
                        data: totalActiveLogs === 0 ? [0, 0] : [presentCount, absentCount],
                        backgroundColor: ['#22c55e', '#ef4444'],
                        borderWidth: 0
                    }]
                },
                options: {
                    plugins: { legend: { display: false } },
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '75%'
                }
            });
        }

        const barCtx = document.getElementById('barChartCanvas');
        if (barCtx) {
            if (barChartInstance) barChartInstance.destroy();
            const missed = totalTasksCalculated - tasksCheckedCount;
            barChartInstance = new Chart(barCtx, {
                type: 'bar',
                data: {
                    labels: ['Done', 'Missed'],
                    datasets: [{
                        data: [tasksCheckedCount, missed >= 0 ? missed : 0],
                        backgroundColor: ['#3b82f6', 'rgba(255,255,255,0.05)'],
                        borderRadius: 4
                    }]
                },
                options: {
                    plugins: { legend: { display: false } },
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } },
                        y: { display: false }
                    }
                }
            });
        }
    }

    function rotateMotivationQuotes() {
        const index = Math.floor(Math.random() * quotes.length);
        document.getElementById('motivation-quote-text').innerText = `"${quotes[index].text}"`;
        document.getElementById('motivation-author-text').innerText = `— ${quotes[index].author}`;
    }

    function openCalendarModal() {
        document.getElementById('calendar-modal').style.display = 'flex';
        renderCalendarGrid();
    }

    function renderCalendarGrid() {
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        document.getElementById('calendar-month').innerText = `${monthNames[state.currentMonth]} ${state.currentYear}`;

        const grid = document.getElementById('calendar-grid-ui');
        grid.innerHTML = '';

        const firstDay = new Date(state.currentYear, state.currentMonth, 1).getDay();
        const totalDays = new Date(state.currentYear, state.currentMonth + 1, 0).getDate();

        for (let i = 0; i < firstDay; i++) {
            const em = document.createElement('div');
            grid.appendChild(em);
        }

        for (let date = 1; date <= totalDays; date++) {
            const cell = document.createElement('div');
            cell.className = 'cal-day';
            
            const mmStr = String(state.currentMonth + 1).padStart(2, '0');
            const ddStr = String(date).padStart(2, '0');
            const key = `${state.currentYear}-${mmStr}-${ddStr}`;

            cell.innerHTML = `<span>${date}</span>`;
            
            const rec = state.attendanceHistory[key];
            if (rec) {
                const dot = document.createElement('small');
                dot.innerText = rec.status === 'PRESENT' ? '●' : '○';
                dot.style.color = rec.status === 'PRESENT' ? '#22c55e' : '#ef4444';
                cell.appendChild(dot);
            }

            if (key === state.selectedCalendarDateKey) cell.classList.add('cal-selected');

            cell.onclick = () => {
                state.selectedCalendarDateKey = key;
                renderCalendarGrid();
            };

            grid.appendChild(cell);
        }

        renderCalendarDetailsBlock();
    }

    function renderCalendarDetailsBlock() {
        const holder = document.getElementById('calendar-details');
        holder.innerHTML = '';

        const key = state.selectedCalendarDateKey;
        const record = state.attendanceHistory[key];
        
        const dParts = key.split('-');
        const parsedDate = new Date(dParts[0], dParts[1] - 1, dParts[2]);
        const headerStr = parsedDate.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });

        const titleEl = document.createElement('h4');
        titleEl.innerText = headerStr;
        holder.appendChild(titleEl);

        if (!record) {
            holder.innerHTML += `
                <span class="status-chip bad">Unmarked Log</span>
                <p class="card-desc" style="margin-top:0.25rem;">No attendance parameters submitted for this tracking sequence.</p>
            `;
        } else {
            const chipClass = record.status === 'PRESENT' ? 'ok' : 'bad';
            holder.innerHTML += `<span class="status-chip ${chipClass}">${record.status} Matrix</span>`;

            const t = record.tasks || {};
            holder.innerHTML += `
                <div class="task-chip ${t.lectures ? 'task-ok' : 'task-bad'}"><i class="fa-solid fa-circle-check"></i><span>Daily PCM Video Lectures</span></div>
                <div class="task-chip ${t.notes ? 'task-ok' : 'task-bad'}"><i class="fa-solid fa-circle-check"></i><span>Detailed Reference Notes</span></div>
                <div class="task-chip ${t.dpp ? 'task-ok' : 'task-bad'}"><i class="fa-solid fa-circle-check"></i><span>Daily Practice Problems (DPPs)</span></div>
                <div class="task-chip ${t.revision ? 'task-ok' : 'task-bad'}"><i class="fa-solid fa-circle-check"></i><span>Concept Active Recall Revision</span></div>
                <textarea id="modalNoteArea" class="note-box" placeholder="Write workspace analysis logs / formulas / error notes here...">${record.note || ''}</textarea>
            `;
            
            const textareaNode = document.getElementById('modalNoteArea');
            textareaNode.oninput = () => {
                if (state.attendanceHistory[key]) {
                    state.attendanceHistory[key].note = textareaNode.value;
                    localStorage.setItem('360R_attendanceHistory', JSON.stringify(state.attendanceHistory));
                    syncDataToCloudEngine();
                }
            };
        }
    }

    function setupHeatmapTooltips() {
        const tooltipEl = document.createElement('div');
        tooltipEl.className = 'custom-tooltip';
        document.body.appendChild(tooltipEl);
        
        document.addEventListener('mouseover', (e) => {
            const block = e.target.closest('.heatmap-day');
            if (block && block.getAttribute('title')) {
                tooltipEl.innerHTML = block.getAttribute('title');
                tooltipEl.style.display = 'block';
            }
        });
        
        document.addEventListener('mousemove', (e) => {
            tooltipEl.style.left = (e.pageX + 12) + 'px';
            tooltipEl.style.top = (e.pageY + 12) + 'px';
        });
        
        document.addEventListener('mouseout', (e) => {
            if (e.target.closest('.heatmap-day')) tooltipEl.style.display = 'none';
        });
    }

    function showToast(message, type = "success") {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = 'toast';
        if (type === "failure") toast.style.borderLeftColor = "var(--failure)";
        toast.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-circle-check text-success' : 'fa-circle-exclamation text-failure'}"></i><span>${message}</span>`;
        container.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 50);
        setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, 3500);
    }

    function triggerConfettiEngine() {
        try { window.confetti({ particleCount: 80, spread: 60, origin: { y: 0.85 } }); } catch (e) {}
    }

    init();
});
