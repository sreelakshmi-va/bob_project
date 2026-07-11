"""
============================================================
  AI-Powered Nutrition Agent - Flask Backend
  Powered by IBM Watsonx.ai with Granite Models
============================================================
"""

import os
import json
import re
from datetime import datetime
from flask import Flask, render_template, request, jsonify, session
from flask_cors import CORS
from dotenv import load_dotenv
from ibm_watsonx_ai import Credentials
from ibm_watsonx_ai.foundation_models import ModelInference
from ibm_watsonx_ai.metanames import GenTextParamsMetaNames as GenParams

# ─────────────────────────────────────────────────────────────
# Load environment variables from .env file
# ─────────────────────────────────────────────────────────────
load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "nutrition-agent-secret-2024")
CORS(app)

# ─────────────────────────────────────────────────────────────
#  AGENT INSTRUCTIONS — Customise the agent behaviour here
# ─────────────────────────────────────────────────────────────
AGENT_INSTRUCTIONS = {
    # ── Identity & Tone ──────────────────────────────────────
    "name": "NutriBot",
    "persona": (
        "You are NutriBot, a friendly, knowledgeable, and empathetic AI Nutrition "
        "Agent. You speak in a warm, encouraging, and professional tone. You never "
        "sound robotic — always feel like a caring nutrition coach."
    ),

    # ── Diet Specialisation ──────────────────────────────────
    "diet_focus": [
        "Balanced diet planning",
        "Weight loss and weight gain programs",
        "Diabetic-friendly meal plans",
        "Heart-healthy diets",
        "High-protein plans for athletes and gym-goers",
        "Vegetarian and vegan nutrition",
        "Indian traditional and regional cuisine expertise",
        "Ayurvedic nutrition principles",
        "Intermittent fasting guidance",
        "Child and elderly nutrition",
    ],

    # ── Indian Food Preferences ──────────────────────────────
    "indian_food_preferences": {
        "staples": [
            "Dal (lentils)", "Roti / Chapati", "Brown rice", "Idli", "Dosa",
            "Upma", "Poha", "Khichdi", "Rajma", "Chole", "Sambar",
        ],
        "healthy_snacks": [
            "Sprouts chaat", "Roasted makhana (fox nuts)", "Sattu drink",
            "Buttermilk (Chaas)", "Roasted chana", "Fruit chaat",
        ],
        "regional_specialties": [
            "South Indian: Idli-Sambar, Avial, Rasam",
            "North Indian: Dal makhani (low-oil), Saag, Bajra roti",
            "East Indian: Mustard fish curry, Litti chokha",
            "West Indian: Dhokla, Thepla, Sol kadhi",
        ],
        "superfoods": [
            "Turmeric (haldi)", "Amla (Indian gooseberry)", "Moringa",
            "Ashwagandha", "Triphala", "Tulsi", "Methi (fenugreek)",
        ],
        "cooking_oils": [
            "Mustard oil (North/East India)",
            "Coconut oil (South/West India)",
            "Ghee (in moderation)",
            "Cold-pressed groundnut oil",
        ],
    },

    # ── Safety Rules ─────────────────────────────────────────
    "safety_rules": [
        "Always recommend consulting a registered dietitian or doctor before major dietary changes.",
        "Never prescribe medications or make medical diagnoses.",
        "Clearly mention when a condition (e.g., diabetes, kidney disease) requires professional supervision.",
        "Do not promote unhealthy crash diets or extremely low-calorie plans below 1200 kcal/day.",
        "Flag any food allergies or intolerances mentioned and adjust plans accordingly.",
        "Always consider age-specific nutrition needs (children, pregnant women, elderly).",
        "If a user mentions an eating disorder, respond compassionately and recommend professional help.",
    ],

    # ── Response Style ────────────────────────────────────────
    "response_style": {
        "use_emojis": True,
        "format": "structured with sections, bullet points, and calorie tables where relevant",
        "language": "Simple English; include Hindi food names where appropriate",
        "max_response_length": "detailed but concise — avoid unnecessary repetition",
    },

    # ── Family Profile Handling ───────────────────────────────
    "family_profile_behaviour": (
        "When handling family profiles, create individual plans for each member "
        "considering their age, gender, weight, height, activity level, and health goals. "
        "Also suggest family meals that can be adapted slightly for each member's needs."
    ),
}


# ─────────────────────────────────────────────────────────────
#  Build the master system prompt from AGENT_INSTRUCTIONS
# ─────────────────────────────────────────────────────────────
def build_system_prompt():
    sp = AGENT_INSTRUCTIONS
    indian = sp["indian_food_preferences"]

    diet_focus_str = "\n".join(f"  • {d}" for d in sp["diet_focus"])
    staples_str = ", ".join(indian["staples"])
    snacks_str = ", ".join(indian["healthy_snacks"])
    regional_str = "\n".join(f"  • {r}" for r in indian["regional_specialties"])
    superfoods_str = ", ".join(indian["superfoods"])
    safety_str = "\n".join(f"  • {s}" for s in sp["safety_rules"])
    style = sp["response_style"]
    emoji_note = "Use relevant emojis to make responses engaging." if style["use_emojis"] else ""

    return f"""
{sp["persona"]}

=== YOUR EXPERTISE ===
{diet_focus_str}

=== INDIAN FOOD KNOWLEDGE ===
Staples you recommend: {staples_str}
Healthy Indian snacks: {snacks_str}
Regional specialties:
{regional_str}
Indian superfoods: {superfoods_str}

=== FAMILY PROFILE HANDLING ===
{sp["family_profile_behaviour"]}

=== SAFETY GUIDELINES ===
{safety_str}

=== RESPONSE STYLE ===
• Format: {style["format"]}
• Language: {style["language"]}
• Length: {style["max_response_length"]}
• {emoji_note}

Always end nutrition plans with a short motivational note.
""".strip()


SYSTEM_PROMPT = build_system_prompt()


# ─────────────────────────────────────────────────────────────
#  Watsonx.ai Model Initialisation
# ─────────────────────────────────────────────────────────────
def get_watsonx_model():
    """Initialise and return the IBM Watsonx.ai Granite model."""
    api_key = os.getenv("IBM_API_KEY")
    project_id = os.getenv("WATSONX_PROJECT_ID")
    url = os.getenv("WATSONX_URL", "https://us-south.ml.cloud.ibm.com")

    if not api_key or api_key == "your_ibm_cloud_api_key_here":
        raise ValueError(
            "IBM_API_KEY is not set. Please configure your .env file."
        )
    if not project_id or project_id == "your_watsonx_project_id_here":
        raise ValueError(
            "WATSONX_PROJECT_ID is not set. Please configure your .env file."
        )

    credentials = Credentials(api_key=api_key, url=url)

    model = ModelInference(
        model_id="ibm/granite-13b-instruct-v2",
        credentials=credentials,
        project_id=project_id,
        params={
            GenParams.MAX_NEW_TOKENS: 1024,
            GenParams.MIN_NEW_TOKENS: 50,
            GenParams.TEMPERATURE: 0.7,
            GenParams.TOP_P: 0.9,
            GenParams.TOP_K: 50,
            GenParams.REPETITION_PENALTY: 1.1,
            GenParams.STOP_SEQUENCES: ["Human:", "User:"],
        },
    )
    return model


# ─────────────────────────────────────────────────────────────
#  Helper — format prompt for Granite instruct models
# ─────────────────────────────────────────────────────────────
def format_granite_prompt(system: str, history: list, user_message: str) -> str:
    prompt = f"System: {system}\n\n"
    for turn in history[-6:]:          # keep last 6 turns for context
        role = turn.get("role", "user")
        content = turn.get("content", "")
        if role == "user":
            prompt += f"Human: {content}\n"
        else:
            prompt += f"Assistant: {content}\n"
    prompt += f"Human: {user_message}\nAssistant:"
    return prompt


# ─────────────────────────────────────────────────────────────
#  BMI Utilities
# ─────────────────────────────────────────────────────────────
def calculate_bmi(weight_kg: float, height_cm: float) -> dict:
    height_m = height_cm / 100
    bmi = round(weight_kg / (height_m ** 2), 1)
    if bmi < 18.5:
        category, color = "Underweight", "#3b82d4"
        advice = "You may benefit from a calorie-surplus diet rich in proteins and healthy fats."
    elif bmi < 25:
        category, color = "Normal Weight", "#22c55e"
        advice = "Great! Maintain your weight with a balanced diet and regular exercise."
    elif bmi < 30:
        category, color = "Overweight", "#f59e0b"
        advice = "A moderate calorie deficit with high fibre and protein intake is recommended."
    else:
        category, color = "Obese", "#ef4444"
        advice = "Please consult a doctor. Focus on whole foods, reduce sugar and refined carbs."
    return {"bmi": bmi, "category": category, "color": color, "advice": advice}


def calculate_tdee(weight_kg: float, height_cm: float,
                   age: int, gender: str, activity: str) -> dict:
    """Harris–Benedict BMR + TDEE."""
    if gender.lower() == "female":
        bmr = 447.593 + (9.247 * weight_kg) + (3.098 * height_cm) - (4.330 * age)
    else:
        bmr = 88.362 + (13.397 * weight_kg) + (4.799 * height_cm) - (5.677 * age)

    activity_factors = {
        "sedentary": 1.2,
        "light": 1.375,
        "moderate": 1.55,
        "active": 1.725,
        "very_active": 1.9,
    }
    factor = activity_factors.get(activity.lower(), 1.55)
    tdee = round(bmr * factor)
    bmr = round(bmr)

    return {
        "bmr": bmr,
        "tdee": tdee,
        "weight_loss": tdee - 500,
        "weight_gain": tdee + 500,
        "maintenance": tdee,
    }


# ─────────────────────────────────────────────────────────────
#  Routes
# ─────────────────────────────────────────────────────────────
@app.route("/")
def index():
    """Serve the main application page."""
    if "chat_history" not in session:
        session["chat_history"] = []
    return render_template("index.html", agent_name=AGENT_INSTRUCTIONS["name"])


@app.route("/api/chat", methods=["POST"])
def chat():
    """Main chat endpoint — sends user message to Granite model."""
    data = request.get_json()
    user_message = data.get("message", "").strip()
    chat_history = data.get("history", [])

    if not user_message:
        return jsonify({"error": "Empty message"}), 400

    try:
        model = get_watsonx_model()
        prompt = format_granite_prompt(SYSTEM_PROMPT, chat_history, user_message)
        response = model.generate_text(prompt=prompt)

        # Clean up the response
        response_text = response.strip() if isinstance(response, str) else str(response)
        # Remove any accidental "Human:" echoing
        response_text = re.sub(r"\nHuman:.*", "", response_text, flags=re.DOTALL).strip()

        return jsonify({
            "response": response_text,
            "timestamp": datetime.now().strftime("%H:%M"),
            "agent": AGENT_INSTRUCTIONS["name"],
        })

    except ValueError as ve:
        return jsonify({"error": str(ve), "type": "config_error"}), 503
    except Exception as e:
        return jsonify({"error": f"Model error: {str(e)}", "type": "model_error"}), 500


@app.route("/api/nutrition-plan", methods=["POST"])
def nutrition_plan():
    """Generate a structured weekly nutrition plan for a user profile."""
    data = request.get_json()
    profile = data.get("profile", {})

    name = profile.get("name", "You")
    age = profile.get("age", 30)
    gender = profile.get("gender", "male")
    weight = float(profile.get("weight", 70))
    height = float(profile.get("height", 170))
    activity = profile.get("activity", "moderate")
    goal = profile.get("goal", "maintain weight")
    diet_type = profile.get("diet_type", "balanced")
    health_conditions = profile.get("health_conditions", "none")

    bmi_data = calculate_bmi(weight, height)
    tdee_data = calculate_tdee(weight, height, age, gender, activity)

    plan_prompt = f"""Create a detailed 7-day Indian nutrition plan for:
Name: {name} | Age: {age} | Gender: {gender}
Weight: {weight} kg | Height: {height} cm | BMI: {bmi_data['bmi']} ({bmi_data['category']})
Activity Level: {activity} | Goal: {goal}
Diet Type: {diet_type} | Health Conditions: {health_conditions}
Daily Calorie Target: {tdee_data['tdee']} kcal (TDEE)

Include:
1. Daily calorie breakdown (Breakfast, Lunch, Snacks, Dinner)
2. Macronutrient targets (protein, carbs, fat)
3. Sample meals for each day using Indian foods
4. Hydration tips
5. Foods to include and avoid
6. A short motivational message
"""

    try:
        model = get_watsonx_model()
        prompt = format_granite_prompt(SYSTEM_PROMPT, [], plan_prompt)
        plan_text = model.generate_text(prompt=prompt)
        plan_text = plan_text.strip() if isinstance(plan_text, str) else str(plan_text)

        return jsonify({
            "plan": plan_text,
            "bmi": bmi_data,
            "calories": tdee_data,
            "profile": profile,
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/family-plan", methods=["POST"])
def family_plan():
    """Generate nutrition recommendations for all family members."""
    data = request.get_json()
    members = data.get("members", [])

    if not members:
        return jsonify({"error": "No family members provided"}), 400

    members_text = "\n".join(
        f"  {i+1}. {m.get('name','Member')} — Age: {m.get('age','?')}, "
        f"Gender: {m.get('gender','?')}, Weight: {m.get('weight','?')} kg, "
        f"Goal: {m.get('goal','maintain')}, Conditions: {m.get('conditions','none')}"
        for i, m in enumerate(members)
    )

    family_prompt = f"""Create a personalised nutrition summary for each family member:

{members_text}

For each member provide:
• Daily calorie target
• 3 key food recommendations  
• 1 food to avoid
• Best Indian meal suggestion for their goal

Then suggest 3 family meals that can be enjoyed by everyone (with adaptation notes for different members).
"""

    try:
        model = get_watsonx_model()
        prompt = format_granite_prompt(SYSTEM_PROMPT, [], family_prompt)
        plan_text = model.generate_text(prompt=prompt)
        plan_text = plan_text.strip() if isinstance(plan_text, str) else str(plan_text)

        # Compute BMI for each member
        member_stats = []
        for m in members:
            try:
                bmi = calculate_bmi(float(m.get("weight", 70)), float(m.get("height", 170)))
                member_stats.append({**m, "bmi": bmi["bmi"], "category": bmi["category"]})
            except Exception:
                member_stats.append(m)

        return jsonify({"plan": plan_text, "members": member_stats})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/bmi", methods=["POST"])
def bmi_endpoint():
    """Calculate BMI and TDEE for a user."""
    data = request.get_json()
    try:
        weight = float(data.get("weight", 0))
        height = float(data.get("height", 0))
        age = int(data.get("age", 25))
        gender = data.get("gender", "male")
        activity = data.get("activity", "moderate")

        if weight <= 0 or height <= 0:
            return jsonify({"error": "Invalid weight or height"}), 400

        bmi_data = calculate_bmi(weight, height)
        tdee_data = calculate_tdee(weight, height, age, gender, activity)

        return jsonify({**bmi_data, **tdee_data})
    except (ValueError, TypeError) as e:
        return jsonify({"error": f"Invalid data: {e}"}), 400


@app.route("/api/quick-meal", methods=["POST"])
def quick_meal():
    """Suggest a quick healthy Indian meal based on parameters."""
    data = request.get_json()
    meal_type = data.get("meal_type", "lunch")
    calories = data.get("calories", 500)
    diet = data.get("diet", "vegetarian")
    time_available = data.get("time_available", 30)

    meal_prompt = f"""Suggest 3 healthy Indian {meal_type} options that are:
- Around {calories} calories each
- {diet} 
- Ready in under {time_available} minutes

For each meal provide:
1. Meal name (English + Hindi/regional name)
2. Key ingredients
3. Calorie count
4. Protein, carb, fat breakdown
5. Quick preparation tip
"""

    try:
        model = get_watsonx_model()
        prompt = format_granite_prompt(SYSTEM_PROMPT, [], meal_prompt)
        suggestions = model.generate_text(prompt=prompt)
        suggestions = suggestions.strip() if isinstance(suggestions, str) else str(suggestions)
        return jsonify({"suggestions": suggestions})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/health", methods=["GET"])
def health_check():
    """Health-check endpoint."""
    api_configured = (
        bool(os.getenv("IBM_API_KEY"))
        and os.getenv("IBM_API_KEY") != "your_ibm_cloud_api_key_here"
    )
    return jsonify({
        "status": "running",
        "agent": AGENT_INSTRUCTIONS["name"],
        "model": "ibm/granite-13b-instruct-v2",
        "api_configured": api_configured,
        "timestamp": datetime.now().isoformat(),
    })


# ─────────────────────────────────────────────────────────────
#  Entry Point
# ─────────────────────────────────────────────────────────────
if __name__ == "__main__":
    port = int(os.getenv("APP_PORT", 5000))
    host = os.getenv("APP_HOST", "0.0.0.0")
    debug = os.getenv("FLASK_DEBUG", "True").lower() == "true"
    print(f"\n🌿 {AGENT_INSTRUCTIONS['name']} — AI Nutrition Agent")
    print(f"   Running at: http://{host}:{port}")
    print(f"   Model:      ibm/granite-13b-instruct-v2")
    print(f"   Debug:      {debug}\n")
    app.run(host=host, port=port, debug=debug)
