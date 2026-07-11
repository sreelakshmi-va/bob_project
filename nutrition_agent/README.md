# 🌿 NutriBot — AI-Powered Nutrition Agent

> **Powered by IBM Watsonx.ai Granite Models**  
> A full-stack Flask web application providing personalized nutrition guidance, meal planning, BMI calculation, and family diet recommendations.

---

## 📸 Features

| Feature | Description |
|---|---|
| 💬 **AI Chat** | Conversational nutrition coaching powered by IBM Granite LLM |
| 📊 **Dashboard** | Live BMI, TDEE, protein and hydration stats |
| 📅 **7-Day Meal Plan** | AI-generated Indian nutrition plans based on your profile |
| 🧮 **BMI Calculator** | Full BMI, BMR, TDEE and macro breakdown |
| 👨‍👩‍👧‍👦 **Family Profiles** | Personalized plans for every family member |
| 🌙 **Dark Mode** | Smooth dark/light toggle with preference persistence |
| 📱 **Mobile Responsive** | Fully responsive on all screen sizes |

---

## 🗂 Project Structure

```
nutrition_agent/
├── app.py                    # Flask backend + Watsonx.ai integration
├── requirements.txt          # Python dependencies
├── .env.example              # Environment variable template
├── .env                      # Your actual secrets (DO NOT commit)
├── README.md                 # This file
├── templates/
│   └── index.html            # Main HTML frontend
└── static/
    ├── css/
    │   └── styles.css        # Styles, dark mode, animations
    └── js/
        └── app.js            # Frontend logic
```

---

## 🚀 Quick Start

### Step 1 — Clone / navigate to project folder

```bash
cd nutrition_agent
```

### Step 2 — Create and activate a virtual environment

```bash
# Windows
python -m venv venv
venv\Scripts\activate

# macOS / Linux
python3 -m venv venv
source venv/bin/activate
```

### Step 3 — Install dependencies

```bash
pip install -r requirements.txt
```

### Step 4 — Configure environment variables

Copy the example file and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env`:

```env
IBM_API_KEY=your_actual_ibm_cloud_api_key
WATSONX_PROJECT_ID=your_watsonx_project_id
WATSONX_URL=https://us-south.ml.cloud.ibm.com
FLASK_SECRET_KEY=change_this_to_a_random_string
```

#### 🔑 How to get your credentials

**IBM API Key:**
1. Go to https://cloud.ibm.com/iam/apikeys
2. Click **"Create an IBM Cloud API key"**
3. Give it a name and copy the key

**Watsonx Project ID:**
1. Go to https://dataplatform.cloud.ibm.com
2. Open your Watsonx.ai project (create one if needed)
3. Go to **Manage → General** tab
4. Copy the **Project ID**

### Step 5 — Run the application

```bash
python app.py
```

Open your browser at: **http://localhost:5000**

---

## ⚙️ Customising the Agent — `AGENT_INSTRUCTIONS`

The `AGENT_INSTRUCTIONS` dictionary at the top of [`app.py`](app.py) lets you fully control the agent's behaviour **without touching any other code**.

```python
AGENT_INSTRUCTIONS = {
    # Change the bot's name and personality
    "name": "NutriBot",
    "persona": "You are NutriBot, a friendly nutrition coach...",

    # Add or remove diet specialisations
    "diet_focus": [
        "Balanced diet planning",
        "Diabetic-friendly meal plans",
        # Add your own...
    ],

    # Customise Indian food preferences
    "indian_food_preferences": {
        "staples": ["Dal", "Roti", ...],
        "superfoods": ["Turmeric", "Amla", ...],
    },

    # Safety rules the agent always follows
    "safety_rules": [
        "Always recommend consulting a doctor...",
        # Add your own guardrails...
    ],

    # Response style
    "response_style": {
        "use_emojis": True,
        "language": "Simple English with Hindi food names",
    },
}
```

---

## 🌐 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/` | Main web application |
| `POST` | `/api/chat` | Chat with NutriBot |
| `POST` | `/api/nutrition-plan` | Generate 7-day meal plan |
| `POST` | `/api/family-plan` | Generate family nutrition plan |
| `POST` | `/api/bmi` | Calculate BMI + TDEE |
| `POST` | `/api/quick-meal` | Quick meal suggestions |
| `GET`  | `/api/health` | Health check / status |

### Example — Chat API

```bash
curl -X POST http://localhost:5000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What should I eat for weight loss?", "history": []}'
```

### Example — BMI API

```bash
curl -X POST http://localhost:5000/api/bmi \
  -H "Content-Type: application/json" \
  -d '{"weight": 75, "height": 170, "age": 30, "gender": "male", "activity": "moderate"}'
```

---

## 🐳 Docker Deployment (Optional)

Create a `Dockerfile`:

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 5000
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "app:app"]
```

Build and run:

```bash
docker build -t nutribot .
docker run -p 5000:5000 --env-file .env nutribot
```

---

## ☁️ IBM Code Engine / Cloud Foundry Deployment

```bash
# Install IBM Cloud CLI and login
ibmcloud login

# Push to Cloud Foundry
ibmcloud cf push nutribot -b python_buildpack --no-start
ibmcloud cf set-env nutribot IBM_API_KEY your_key
ibmcloud cf set-env nutribot WATSONX_PROJECT_ID your_id
ibmcloud cf start nutribot
```

---

## 🔒 Security Notes

- **Never commit your `.env` file** — add it to `.gitignore`
- The `.env.example` file (with placeholder values) is safe to commit
- For production, use environment variables directly instead of a `.env` file
- Set a strong `FLASK_SECRET_KEY` in production
- Use HTTPS in production deployments

---

## 🛠 Troubleshooting

| Issue | Fix |
|---|---|
| `IBM_API_KEY not set` | Add your real key to `.env` |
| `WATSONX_PROJECT_ID not set` | Get it from your Watsonx.ai project settings |
| `Model error 403` | Check that your API key has Watsonx.ai access |
| `Model error 404` | Check that `WATSONX_URL` matches your region |
| `Connection refused` | Make sure `python app.py` is running |
| Port 5000 conflict | Set `APP_PORT=5001` in `.env` |

---

## 📦 Dependencies

| Package | Version | Purpose |
|---|---|---|
| `flask` | 3.0.3 | Web framework |
| `flask-cors` | 4.0.1 | CORS headers |
| `python-dotenv` | 1.0.1 | `.env` file loading |
| `ibm-watsonx-ai` | 1.1.2 | IBM Watsonx.ai SDK |
| `requests` | 2.32.3 | HTTP client |
| `gunicorn` | 22.0.0 | Production WSGI server |

---

## 📄 License

MIT License — free to use, modify, and deploy.

---

<div align="center">
  <strong>🌿 NutriBot</strong> — Built with ❤️ using IBM Watsonx.ai Granite Models
</div>
