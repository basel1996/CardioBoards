# Clinical Case Simulator & Evaluator

Welcome to the AI-Powered Clinical Case Simulator & Evaluator! This application is designed to help medical professionals and students practice and refine their clinical reasoning skills using dynamically generated, realistic clinical vignettes.

## 🌟 Core Features

### 🏥 Simulator Mode

- **Dynamic Vignette Generation:** Generates highly detailed clinical cases across various subspecialties and complexities.
- **Vitals Monitor:** Displays real-time looking patient vitals (HR, BP, SpO2, RR) tailored to the generated case.
- **Diagnostic Orders:** Interactively order investigations (labs, imaging) and receive AI-generated mock results and interpretations, including simulated imaging reads.
- **Clinical Management Plan:** Formulate your plan across four critical dimensions:
  1. Differential Diagnosis
  2. Diagnostic Workup
  3. Immediate Management
  4. Disposition
- **AI Evaluation:** Submits your plan for rigorous AI-driven evaluation against current guidelines, giving you an adherence score and detailed rationale.

### 📊 Dashboard & Metrics

- Visualizes your performance over time with interactive charts (using Recharts).
- Tracks total cases generated and evaluated plans.
- Tracks average adherence score.
- **Knowledge Gap Tracking (Error Ledger):** Automatically identifies and tracks recurring gaps in your clinical knowledge based on your evaluation results.

### 🌙 Night Shift Mode

- A high-stakes, time-sensitive simulation mode mimicking a busy night shift.
- Evaluates your ability to triage and manage multiple acute patients simultaneously under pressure.

### ⏱️ Exam Mode

- Simulates board-style testing.
- Tracks time and performance across multiple cases in a continuous session.

### 📚 Study & Prep

- **Spaced Repetition Flashcards:** Automatically generates flashcards based on the knowledge gaps identified in your Error Ledger.
- Interactive study sessions to reinforce weak areas.

### 💬 Clinical AI Assistant

- A persistent, retractable chat interface available throughout the app.
- Ask questions, get hints, or discuss guidelines without interrupting your workflow.
- Supports different personas (e.g., Socratic Mentor, Direct Answer).

### ⚙️ Personalization & Accessibility

- **Theming:** Supports Light, Dark, and High Contrast themes. Custom CSS variables provide a unified, highly polished aesthetic with smooth, staggered animations (using `motion/react`).
- **Internationalization:** Full bilingual support (English & Arabic), including layout direction switching (LTR to RTL) for optimal reading experience.
- **Data Sync:** Choose between local-only storage or cloud synchronization across devices (Firebase Integration).

## 🛠️ Tech Stack & Architecture

- **Frontend:** React, TypeScript, Vite
- **Styling:** Tailwind CSS (Custom utility classes and CSS variables mapped for dynamic theming)
- **Animations:** Motion (Framer Motion API for React)
- **Icons:** Lucide React
- **Markdown:** React Markdown (for rendering AI outputs beautifully)
- **Charts:** Recharts
- **Backend/API:** Node.js, Express (Single server bundled with esbuild for production)
- **AI Integration:** Google GenAI SDK (Gemini API) powering case generation, test results, evaluations, and the chat assistant. Prompt engineering includes sophisticated system structures enforcing realistic clinical logic.
- **Database (Optional):** Firebase Firestore for cloud syncing and user authentication.

## 🎨 Design Philosophy

The application recently underwent a **comprehensive redesign** to establish a distinctive, polished look.

- We abandoned generic default themes in favor of an **intentional, custom-variable-driven** approach.
- **Typography:** Uses serif fonts for primary headings and stats to provide an editorial, authoritative medical feel, while utilizing sans-serif for UI clarity.
- **Animation:** Staggered list animations, smooth hover states, and seamless page transitions utilizing `AnimatePresence`.
- **Accessibility:** Color contrast ratios are respected, and the High Contrast mode ensures maximum visibility when needed.

## 🚀 Getting Started

1. **Environment Setup:** Ensure you have the `GEMINI_API_KEY` defined in your environment (refer to `.env.example`).
2. **Install Dependencies:** `npm install`
3. **Run Dev Server:** `npm run dev`
4. **Build for Production:** `npm run build` followed by `npm start`

Happy simulating!
