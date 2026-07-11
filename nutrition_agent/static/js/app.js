/* ============================================================
   NutriBot — Frontend Application Logic
   ============================================================ */

"use strict";

// ─────────────────────────────────────────────────────────────
//  State
// ─────────────────────────────────────────────────────────────
const state = {
    chatHistory: [],
    darkMode: false,
    familyMembers: [],
    memberCounter: 0,
};

// ─────────────────────────────────────────────────────────────
//  Utility helpers
// ─────────────────────────────────────────────────────────────
function showToast(message, type = "info") {
    const container = document.querySelector(".toast-container") || (() => {
        const c = document.createElement("div");
        c.className = "toast-container";
        document.body.appendChild(c);
        return c;
    })();

    const toast = document.createElement("div");
    toast.className = `custom-toast ${type}`;
    const icons = { success: "✅", error: "❌", info: "ℹ️" };
    toast.innerHTML = `<span style="margin-right:8px">${icons[type] || "ℹ️"}</span>${message}`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transition = "opacity 0.3s";
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

function showLoading(message = "Processing…") {
    const overlay = document.getElementById("loadingOverlay");
    if (overlay) {
        overlay.querySelector("p").textContent = message;
        overlay.classList.add("active");
    }
}

function hideLoading() {
    const overlay = document.getElementById("loadingOverlay");
    if (overlay) overlay.classList.remove("active");
}

function setButtonLoading(btn, loading, originalText) {
    if (loading) {
        btn.disabled = true;
        btn.classList.add("btn-loading");
        btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>Generating…`;
    } else {
        btn.disabled = false;
        btn.classList.remove("btn-loading");
        btn.innerHTML = originalText;
    }
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
}

/** Convert lightweight markdown-ish text (bold, bullets) to HTML */
function lightFormat(text) {
    return text
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.*?)\*/g, "<em>$1</em>")
        .replace(/^#+\s+(.*)/gm, (_, t) => `<strong style="font-size:1rem;display:block;margin:8px 0 4px;">${t}</strong>`)
        .replace(/\n/g, "<br>");
}

// ─────────────────────────────────────────────────────────────
//  Navigation
// ─────────────────────────────────────────────────────────────
function showSection(id) {
    document.querySelectorAll(".content-section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));

    const section = document.getElementById(`${id}-section`);
    if (section) section.classList.add("active");

    const link = document.querySelector(`[data-section="${id}"]`);
    if (link) link.classList.add("active");

    // Close mobile navbar
    const navCollapse = document.getElementById("navbarNav");
    if (navCollapse && navCollapse.classList.contains("show")) {
        const bsCollapse = bootstrap.Collapse.getInstance(navCollapse);
        if (bsCollapse) bsCollapse.hide();
    }
}

document.querySelectorAll("[data-section]").forEach(link => {
    link.addEventListener("click", e => {
        e.preventDefault();
        showSection(link.dataset.section);
    });
});

// ─────────────────────────────────────────────────────────────
//  Dark Mode
// ─────────────────────────────────────────────────────────────
const darkToggle = document.getElementById("darkModeToggle");

function applyDarkMode(dark) {
    state.darkMode = dark;
    document.body.classList.toggle("dark-mode", dark);
    darkToggle.innerHTML = dark
        ? '<i class="bi bi-sun"></i>'
        : '<i class="bi bi-moon-stars"></i>';
    localStorage.setItem("nutribot-dark", dark ? "1" : "0");
}

darkToggle.addEventListener("click", () => applyDarkMode(!state.darkMode));

// Restore preference
if (localStorage.getItem("nutribot-dark") === "1") applyDarkMode(true);

// ─────────────────────────────────────────────────────────────
//  Chat
// ─────────────────────────────────────────────────────────────
const chatMessages = document.getElementById("chatMessages");
const chatInput    = document.getElementById("chatInput");
const chatForm     = document.getElementById("chatForm");
const sendBtn      = document.getElementById("sendBtn");

function appendMessage(role, text, time) {
    const isUser = role === "user";
    const wrapper = document.createElement("div");
    wrapper.className = `message ${isUser ? "user" : "bot"}`;

    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";
    avatar.textContent = isUser ? "👤" : "🌿";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";

    const body = document.createElement("div");
    body.className = "msg-body";
    body.innerHTML = isUser ? escapeHtml(text) : lightFormat(text);

    const timeEl = document.createElement("div");
    timeEl.className = "msg-time";
    timeEl.textContent = time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    bubble.appendChild(body);
    bubble.appendChild(timeEl);
    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);

    chatMessages.appendChild(wrapper);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return wrapper;
}

function showTypingIndicator() {
    const wrapper = document.createElement("div");
    wrapper.className = "typing-indicator";
    wrapper.id = "typingIndicator";

    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";
    avatar.textContent = "🌿";

    const dots = document.createElement("div");
    dots.className = "typing-dots";
    dots.innerHTML = "<span></span><span></span><span></span>";

    wrapper.appendChild(avatar);
    wrapper.appendChild(dots);
    chatMessages.appendChild(wrapper);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeTypingIndicator() {
    const indicator = document.getElementById("typingIndicator");
    if (indicator) indicator.remove();
}

async function sendMessage(message) {
    if (!message.trim()) return;

    chatInput.value = "";
    sendBtn.disabled = true;

    // Hide welcome message on first real message
    const welcome = document.querySelector(".welcome-message");
    if (welcome) welcome.remove();

    appendMessage("user", message);
    showTypingIndicator();

    try {
        const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message, history: state.chatHistory }),
        });

        const data = await res.json();
        removeTypingIndicator();

        if (data.error) {
            const errMsg = data.type === "config_error"
                ? "⚠️ API not configured. Please set your IBM_API_KEY in the .env file."
                : `❌ Error: ${data.error}`;
            appendMessage("bot", errMsg);
            showToast(data.error, "error");
        } else {
            appendMessage("bot", data.response, data.timestamp);
            state.chatHistory.push(
                { role: "user",      content: message },
                { role: "assistant", content: data.response }
            );
            // Keep history bounded
            if (state.chatHistory.length > 20) state.chatHistory = state.chatHistory.slice(-20);
        }
    } catch (err) {
        removeTypingIndicator();
        appendMessage("bot", "❌ Connection error. Is the server running?");
        showToast("Connection error", "error");
    } finally {
        sendBtn.disabled = false;
        chatInput.focus();
    }
}

chatForm.addEventListener("submit", e => {
    e.preventDefault();
    sendMessage(chatInput.value.trim());
});

// Quick question buttons
document.querySelectorAll(".quick-btn").forEach(btn => {
    btn.addEventListener("click", () => sendMessage(btn.dataset.msg));
});

// ─────────────────────────────────────────────────────────────
//  BMI Calculator
// ─────────────────────────────────────────────────────────────
document.getElementById("bmiForm").addEventListener("submit", async e => {
    e.preventDefault();

    const weight   = parseFloat(document.getElementById("bmiWeight").value);
    const height   = parseFloat(document.getElementById("bmiHeight").value);
    const age      = parseInt(document.getElementById("bmiAge").value);
    const gender   = document.getElementById("bmiGender").value;
    const activity = document.getElementById("bmiActivity").value;

    if (!weight || !height || weight <= 0 || height <= 0) {
        showToast("Please enter valid weight and height", "error");
        return;
    }

    showLoading("Calculating…");
    try {
        const res = await fetch("/api/bmi", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ weight, height, age, gender, activity }),
        });

        const d = await res.json();
        hideLoading();

        if (d.error) { showToast(d.error, "error"); return; }

        // Update dashboard stats
        document.getElementById("dashBmi").textContent       = d.bmi;
        document.getElementById("dashBmiCategory").textContent = d.category;
        document.getElementById("dashTdee").textContent      = d.tdee.toLocaleString();
        document.getElementById("dashProtein").textContent   = Math.round(weight * 1.6) + "g";

        renderBmiResult(d);
        showToast("BMI calculated! Dashboard updated.", "success");
    } catch {
        hideLoading();
        showToast("Calculation failed", "error");
    }
});

function renderBmiResult(d) {
    const resultEl = document.getElementById("bmiResult");
    const colorMap = {
        "Underweight":  "#3b82d4",
        "Normal Weight": "#22c55e",
        "Overweight":   "#f59e0b",
        "Obese":        "#ef4444",
    };
    const color = colorMap[d.category] || "#6b7280";

    resultEl.innerHTML = `
        <div class="bmi-result-header" style="border-color:${color}20;background:${color}10;">
            <div class="bmi-number" style="color:${color}">${d.bmi}</div>
            <div class="bmi-category" style="color:${color}">${d.category}</div>
        </div>
        <p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:16px;">
            <i class="bi bi-info-circle-fill" style="color:${color}"></i>
            ${d.advice}
        </p>
        <h6 style="font-weight:600;margin-bottom:12px;">📊 Daily Calorie Targets</h6>
        <div class="calorie-grid">
            <div class="calorie-item">
                <div class="calorie-label">BMR</div>
                <div class="calorie-value">${d.bmr.toLocaleString()}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">kcal/day</div>
            </div>
            <div class="calorie-item">
                <div class="calorie-label">TDEE</div>
                <div class="calorie-value">${d.tdee.toLocaleString()}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">kcal/day</div>
            </div>
            <div class="calorie-item">
                <div class="calorie-label">Weight Loss</div>
                <div class="calorie-value" style="color:#f59e0b">${d.weight_loss.toLocaleString()}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">kcal/day</div>
            </div>
            <div class="calorie-item">
                <div class="calorie-label">Maintain</div>
                <div class="calorie-value" style="color:#22c55e">${d.maintenance.toLocaleString()}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">kcal/day</div>
            </div>
            <div class="calorie-item">
                <div class="calorie-label">Weight Gain</div>
                <div class="calorie-value" style="color:#3b82d4">${d.weight_gain.toLocaleString()}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">kcal/day</div>
            </div>
            <div class="calorie-item">
                <div class="calorie-label">Protein</div>
                <div class="calorie-value">${Math.round(parseFloat(document.getElementById("bmiWeight").value) * 1.6)}g</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">grams/day</div>
            </div>
        </div>
        <div style="margin-top:16px;padding:12px 16px;background:var(--primary-light);border-radius:var(--radius-sm);font-size:0.84rem;color:var(--primary);border:1px solid rgba(45,165,114,0.2);">
            <strong>💡 Tip:</strong> Go to the <strong>Meal Plan</strong> tab to generate a custom 7-day diet based on these numbers!
        </div>
    `;
}

// ─────────────────────────────────────────────────────────────
//  Meal Plan Generator
// ─────────────────────────────────────────────────────────────
const generatePlanBtn = document.getElementById("generatePlanBtn");
const PLAN_BTN_ORIG   = '<i class="bi bi-stars"></i> Generate Plan';

document.getElementById("mealPlanForm").addEventListener("submit", async e => {
    e.preventDefault();
    setButtonLoading(generatePlanBtn, true, PLAN_BTN_ORIG);

    const profile = {
        name:             document.getElementById("mpName").value,
        age:              document.getElementById("mpAge").value,
        gender:           document.getElementById("mpGender").value,
        weight:           document.getElementById("mpWeight").value,
        height:           document.getElementById("mpHeight").value,
        activity:         document.getElementById("mpActivity").value,
        goal:             document.getElementById("mpGoal").value,
        diet_type:        document.getElementById("mpDiet").value,
        health_conditions: document.getElementById("mpConditions").value || "none",
    };

    try {
        const res = await fetch("/api/nutrition-plan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ profile }),
        });

        const data = await res.json();
        if (data.error) {
            showToast(data.error, "error");
            renderPlanError(data.error);
        } else {
            renderNutritionPlan(data);
            showToast("7-day plan generated!", "success");
        }
    } catch {
        showToast("Failed to generate plan. Check server connection.", "error");
        renderPlanError("Connection error. Is the server running?");
    } finally {
        setButtonLoading(generatePlanBtn, false, PLAN_BTN_ORIG);
    }
});

function renderNutritionPlan(data) {
    const el = document.getElementById("mealPlanResult");
    const b  = data.bmi;
    const c  = data.calories;

    el.innerHTML = `
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:20px;">
            <div class="calorie-item" style="flex:1;min-width:90px;">
                <div class="calorie-label">BMI</div>
                <div class="calorie-value">${b.bmi}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">${b.category}</div>
            </div>
            <div class="calorie-item" style="flex:1;min-width:90px;">
                <div class="calorie-label">TDEE</div>
                <div class="calorie-value">${c.tdee.toLocaleString()}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">kcal/day</div>
            </div>
            <div class="calorie-item" style="flex:1;min-width:90px;">
                <div class="calorie-label">Target</div>
                <div class="calorie-value" style="color:#f59e0b">${getTargetCalories(data.profile.goal, c)}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">kcal/day</div>
            </div>
        </div>
        <div class="result-content">${lightFormat(data.plan)}</div>
    `;
}

function getTargetCalories(goal, c) {
    const map = {
        "weight loss":  c.weight_loss,
        "weight gain":  c.weight_gain,
        "muscle gain":  c.weight_gain,
        "maintain weight": c.maintenance,
    };
    return (map[goal] || c.tdee).toLocaleString();
}

function renderPlanError(msg) {
    document.getElementById("mealPlanResult").innerHTML = `
        <div class="empty-state">
            <div class="empty-icon">⚠️</div>
            <h5>Generation Failed</h5>
            <p class="text-muted">${escapeHtml(msg)}</p>
        </div>
    `;
}

// ─────────────────────────────────────────────────────────────
//  Family Plan
// ─────────────────────────────────────────────────────────────
function addFamilyMember() {
    state.memberCounter++;
    const id = state.memberCounter;

    const card = document.createElement("div");
    card.className = "family-member-card";
    card.id = `member-${id}`;
    card.innerHTML = `
        <div class="family-member-header">
            <h6>👤 Member ${id}</h6>
            <button class="remove-member-btn" onclick="removeFamilyMember(${id})">
                <i class="bi bi-x-circle"></i>
            </button>
        </div>
        <div class="row g-2">
            <div class="col-6">
                <input type="text" class="form-control form-control-sm" placeholder="Name" data-field="name" data-member="${id}">
            </div>
            <div class="col-3">
                <input type="number" class="form-control form-control-sm" placeholder="Age" data-field="age" data-member="${id}" min="1" max="120">
            </div>
            <div class="col-3">
                <select class="form-select form-select-sm" data-field="gender" data-member="${id}">
                    <option value="male">M</option>
                    <option value="female">F</option>
                </select>
            </div>
            <div class="col-4">
                <input type="number" class="form-control form-control-sm" placeholder="Weight (kg)" data-field="weight" data-member="${id}" step="0.1">
            </div>
            <div class="col-4">
                <input type="number" class="form-control form-control-sm" placeholder="Height (cm)" data-field="height" data-member="${id}">
            </div>
            <div class="col-4">
                <select class="form-select form-select-sm" data-field="goal" data-member="${id}">
                    <option value="maintain">Maintain</option>
                    <option value="weight loss">Lose Weight</option>
                    <option value="weight gain">Gain Weight</option>
                </select>
            </div>
            <div class="col-12">
                <input type="text" class="form-control form-control-sm" placeholder="Conditions (e.g. diabetes)" data-field="conditions" data-member="${id}">
            </div>
        </div>
    `;

    document.getElementById("familyMembersList").appendChild(card);
    state.familyMembers.push({ id });
}

function removeFamilyMember(id) {
    const card = document.getElementById(`member-${id}`);
    if (card) card.remove();
    state.familyMembers = state.familyMembers.filter(m => m.id !== id);
}

function collectFamilyMembers() {
    const members = [];
    document.querySelectorAll(".family-member-card").forEach(card => {
        const id     = card.id.replace("member-", "");
        const fields = {};
        card.querySelectorAll("[data-field]").forEach(el => {
            fields[el.dataset.field] = el.value;
        });
        members.push(fields);
    });
    return members;
}

document.getElementById("addFamilyMemberBtn").addEventListener("click", addFamilyMember);

const familyPlanBtn = document.getElementById("generateFamilyPlanBtn");
const FAMILY_BTN_ORIG = '<i class="bi bi-stars"></i> Generate Family Plan';

familyPlanBtn.addEventListener("click", async () => {
    const members = collectFamilyMembers();

    if (members.length === 0) {
        showToast("Please add at least one family member", "error");
        return;
    }

    // Basic validation
    for (const m of members) {
        if (!m.name || !m.age) {
            showToast("Please fill in name and age for all members", "error");
            return;
        }
    }

    setButtonLoading(familyPlanBtn, true, FAMILY_BTN_ORIG);

    try {
        const res = await fetch("/api/family-plan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ members }),
        });

        const data = await res.json();
        if (data.error) {
            showToast(data.error, "error");
            return;
        }

        renderFamilyPlan(data);
        showToast("Family plan generated!", "success");
    } catch {
        showToast("Failed to generate family plan", "error");
    } finally {
        setButtonLoading(familyPlanBtn, false, FAMILY_BTN_ORIG);
    }
});

function renderFamilyPlan(data) {
    const el = document.getElementById("familyPlanResult");

    const memberSummary = data.members.map(m => `
        <div class="calorie-item" style="flex:1;min-width:130px;">
            <div class="calorie-label">${escapeHtml(m.name || "Member")}</div>
            <div class="calorie-value" style="font-size:1rem;">${m.bmi || "—"}</div>
            <div style="font-size:0.72rem;color:var(--text-muted)">${m.category || "BMI"}</div>
        </div>
    `).join("");

    el.innerHTML = `
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px;">
            ${memberSummary}
        </div>
        <div class="result-content">${lightFormat(data.plan)}</div>
    `;
}

// ─────────────────────────────────────────────────────────────
//  Quick Meal Modal
// ─────────────────────────────────────────────────────────────
document.getElementById("quickMealForm").addEventListener("submit", async e => {
    e.preventDefault();

    const submitBtn = e.target.querySelector("[type=submit]");
    const orig = submitBtn.innerHTML;
    setButtonLoading(submitBtn, true, orig);

    const body = {
        meal_type:      document.getElementById("qmMealType").value,
        calories:       document.getElementById("qmCalories").value,
        diet:           document.getElementById("qmDiet").value,
        time_available: document.getElementById("qmTime").value,
    };

    const resultEl = document.getElementById("quickMealResult");
    resultEl.innerHTML = '<div class="text-center text-muted py-2"><span class="spinner-border spinner-border-sm me-2"></span>Getting suggestions…</div>';

    try {
        const res = await fetch("/api/quick-meal", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });

        const data = await res.json();
        if (data.error) {
            resultEl.innerHTML = `<div class="text-danger small">⚠️ ${escapeHtml(data.error)}</div>`;
        } else {
            resultEl.innerHTML = `<div class="result-content" style="font-size:0.85rem;">${lightFormat(data.suggestions)}</div>`;
        }
    } catch {
        resultEl.innerHTML = `<div class="text-danger small">❌ Connection error</div>`;
    } finally {
        setButtonLoading(submitBtn, false, orig);
    }
});

// ─────────────────────────────────────────────────────────────
//  Initialisation
// ─────────────────────────────────────────────────────────────
(function init() {
    // Default: show chat section
    showSection("chat");

    // Add 2 default family members
    addFamilyMember();
    addFamilyMember();

    // Set some defaults on second member
    const cards = document.querySelectorAll(".family-member-card");
    if (cards[0]) {
        cards[0].querySelector('[data-field="name"]').value   = "Dad";
        cards[0].querySelector('[data-field="age"]').value    = "45";
        cards[0].querySelector('[data-field="weight"]').value = "80";
        cards[0].querySelector('[data-field="height"]').value = "175";
    }
    if (cards[1]) {
        cards[1].querySelector('[data-field="name"]').value   = "Mom";
        cards[1].querySelector('[data-field="age"]').value    = "42";
        cards[1].querySelector('[data-field="gender"]').value = "female";
        cards[1].querySelector('[data-field="weight"]').value = "65";
        cards[1].querySelector('[data-field="height"]').value = "162";
    }

    // Check API health quietly
    fetch("/api/health")
        .then(r => r.json())
        .then(d => {
            if (!d.api_configured) {
                setTimeout(() => {
                    showToast("IBM API key not configured. Add your key to .env", "error");
                }, 1500);
            }
        })
        .catch(() => {});
})();
