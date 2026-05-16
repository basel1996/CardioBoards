import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import fs from "fs/promises";
import crypto from "crypto";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const FALLBACK_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
  "gemini-pro-latest"
];

let cachedModels: string[] = [];
let lastModelsFetch = 0;
const MODELS_FETCH_INTERVAL = 30 * 60 * 1000; // 30 minutes
let rotationIndex = 0;

// Temporary blacklist for models that return 429
const blacklistedModels = new Map<string, number>();
const BLACKLIST_DURATION = 1 * 60 * 1000; // Reduced to 1 minute

// Session-local permanent blacklist for models that 404
const permanentlyAbsentModels = new Set<string>();

async function getAvailableModels() {
  const now = Date.now();
  
  // Clean up expired blacklist entries
  for (const [model, expiry] of blacklistedModels.entries()) {
    if (now > expiry) {
      blacklistedModels.delete(model);
      console.log(`[ModelRotator] Removed ${model} from blacklist.`);
    }
  }

  if (now - lastModelsFetch > MODELS_FETCH_INTERVAL || cachedModels.length === 0) {
    try {
        console.log("[ModelRotator] Fetching live models list...");
        const genAI = ai as any;
        let response: any;
        
        try {
            if (genAI.listModels) {
                response = await genAI.listModels();
            } else if (genAI.models?.list) {
                response = await genAI.models.list();
            } else {
                throw new Error("No listModels method found");
            }
        } catch (e) {
            console.warn("[ModelRotator] API model list failed, using fallbacks.");
            response = { models: FALLBACK_MODELS.map(m => ({ name: `models/${m}` })) };
        }

        const liveModelsSet = new Set<string>();
        const models = Array.isArray(response) ? response : (response?.models || []);
        
        console.log(`[ModelRotator] Raw models response count: ${models.length}`);
        
        for (const m of models) {
            const modelName = m.name || (typeof m === 'string' ? m : "");
            if (modelName.toLowerCase().includes('gemini')) {
               const cleanName = modelName.replace('models/', '');
               if (!permanentlyAbsentModels.has(cleanName)) {
                 liveModelsSet.add(cleanName);
               }
            }
        }
        
        // Always ensure fallbacks are in the potential list
        FALLBACK_MODELS.forEach(m => {
          if (!permanentlyAbsentModels.has(m)) {
            liveModelsSet.add(m);
          }
        });

        const liveModels = Array.from(liveModelsSet);
        if (liveModels.length > 0) {
          // Sort to prioritize preferred models
          const preferred = FALLBACK_MODELS.filter(m => liveModels.includes(m));
          const others = liveModels.filter(m => !FALLBACK_MODELS.includes(m));
          cachedModels = [...preferred, ...others];
          lastModelsFetch = now;
          console.log(`[ModelRotator] Refreshed models list: ${cachedModels.join(', ')}`);
        }
    } catch (error) {
      console.warn("[ModelRotator] Critical error in getAvailableModels:", error);
      if (cachedModels.length === 0) cachedModels = [...FALLBACK_MODELS];
    }
  }

  return cachedModels;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function generateContentWithFallback(options: any, reqRes?: express.Response) {
  const models = await getAvailableModels();
  let lastError = new Error("No models available or all models failed to respond correctly.");
  
  if (models.length === 0) {
    console.error("[ModelRotator] No models available to try.");
    throw lastError;
  }
  
  const startIdx = rotationIndex % models.length;
  rotationIndex++;

  const MAX_TOTAL_ATTEMPTS = Math.min(models.length, 10); // Try all models if needed

  for (let i = 0; i < MAX_TOTAL_ATTEMPTS; i++) {
    const currentIdx = (startIdx + i) % models.length;
    const model = models[currentIdx];

    if (blacklistedModels.has(model)) {
        console.log(`[ModelRotator] Skipping blacklisted (429) model: ${model}`);
        continue;
    }

    if (permanentlyAbsentModels.has(model)) {
        console.log(`[ModelRotator] Skipping permanently absent (404) model: ${model}`);
        continue;
    }
    
    try {
        const payload: any = {
          model: model.startsWith('models/') ? model : `models/${model}`,
          contents: Array.isArray(options.contents) ? options.contents : [{ role: "user", parts: [{ text: options.contents }] }],
          config: {
            responseMimeType: options.config?.responseMimeType,
            responseSchema: options.config?.responseSchema,
          }
        };

        if (options.config?.systemInstruction) {
          // Some versions want it top-level, some inside config. We'll try both by adding it to both if needed, 
          // or just standard top-level which is more common in new SDK.
          const si = typeof options.config.systemInstruction === 'string' 
            ? { parts: [{ text: options.config.systemInstruction }] }
            : options.config.systemInstruction;
            
          payload.systemInstruction = si;
          payload.config.systemInstruction = si;
        }

        console.log(`[ModelRotator] Attempt ${i + 1}/${MAX_TOTAL_ATTEMPTS}: Trying ${model}`);
        
        const genAI = ai as any;
        let result;
        
        // Try multiple likely method names for maximum compatibility across SDK versions
        if (genAI.models?.generateContent) {
            result = await genAI.models.generateContent(payload);
        } else if (genAI.generateContent) {
            result = await genAI.generateContent(payload);
        } else if (genAI.getGenerativeModel) {
            // Traditional SDK pattern fallback inside rotator
            const modelInstance = genAI.getGenerativeModel({ model });
            const genResult = await modelInstance.generateContent(options.contents);
            result = genResult.response;
        } else {
            throw new Error("Compatible generateContent method not found on SDK client");
        }
        
        if (!result) throw new Error("Empty response from AI");
        
        if (reqRes) {
            reqRes.setHeader('x-model-used', model);
        }
        
        return result;
    } catch (error: any) {
        lastError = error;
        const status = error.status || error.code || error?.error?.code || error?.error?.status || 500;
        const errorMsg = error.message || error?.error?.message || String(error);
        
        console.warn(`[ModelRotator] ${model} failed (Status: ${status}): ${errorMsg}`);

        const isQuota = status === 429 || status === "RESOURCE_EXHAUSTED" || errorMsg.includes("429") || errorMsg.toLowerCase().includes("quota");
        const isNotFound = status === 404 || errorMsg.includes("404") || errorMsg.toLowerCase().includes("not found");

        if (isQuota) {
          console.warn(`[ModelRotator] Blacklisting model ${model} due to REAL quota exhaustion.`);
          blacklistedModels.set(model, Date.now() + BLACKLIST_DURATION);
        } else if (isNotFound) {
          console.warn(`[ModelRotator] Blacklisting model ${model} permanently for this session (404 Not Found).`);
          permanentlyAbsentModels.add(model);
        }
        
        // Continue to next model in almost all error cases
        console.log(`[ModelRotator] Moving to next model after error: ${errorMsg.substring(0, 50)}...`);
    }
  }

  console.error("[ModelRotator] ALL MODELS FAILED. Final error summary:", lastError.message || lastError);
  throw lastError;
}

// Utility to extract text from response safely
function getResponseText(response: any): string {
  try {
    if (typeof response.text === 'string') return response.text;
    if (typeof response.text === 'function') return response.text();
    if (response.candidates?.[0]?.content?.parts?.[0]?.text) return response.candidates[0].content.parts[0].text;
    // Handle the wrapper if it's the new SDK result object
    if (response.response?.text) {
        if (typeof response.response.text === 'function') return response.response.text();
        return response.response.text;
    }
  } catch (e) {
    console.warn("[getResponseText] Failed to extract text normally:", e);
  }
  console.error("[getResponseText] Response structure:", JSON.stringify(response, null, 2));
  throw new Error("Could not extract text from model response");
}

function parseJsonResponse(response: any): any {
  const text = getResponseText(response);
  try {
    return JSON.parse(text);
  } catch (e: any) {
    // Try to clean markdown formatting
    const match = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (match) {
      try {
        return JSON.parse(match[1]);
      } catch (innerE) {
        throw new Error("Failed to parse JSON response after regex cleaning: " + String(innerE) + "\nText: " + text);
      }
    }
    throw new Error("Failed to parse JSON response: " + e.message + "\nText: " + text);
  }
}

const SHARED_CASES_FILE = path.join(process.cwd(), 'shared_cases.json');

async function getSharedCases(): Promise<Record<string, any>> {
  try {
    const data = await fs.readFile(SHARED_CASES_FILE, 'utf-8');
    return JSON.parse(data);
  } catch {
    return {};
  }
}

function handleApiError(error: any, res: express.Response, fallbackMessage: string) {
  console.error(`[API Error] ${fallbackMessage}:`, error);
  const status = error?.status || error?.code || error?.error?.code || error?.error?.status || 500;
  
  let errorMsg = "An unexpected error occurred.";
  if (typeof error === 'string') {
    errorMsg = error;
  } else if (error && typeof error === 'object') {
    errorMsg = error.message || error.error?.message || JSON.stringify(error);
  }

  const is503 = status === 503 || status === 'UNAVAILABLE' || errorMsg.includes('503') || errorMsg.includes('UNAVAILABLE') || errorMsg.toLowerCase().includes('high demand') || errorMsg.toLowerCase().includes('overloaded');
  const is429 = status === 429 || status === 'RESOURCE_EXHAUSTED' || errorMsg.includes('429') || errorMsg.toLowerCase().includes('quota');
  
  if (is503) {
    res.status(503).json({ 
      error: "The AI models are currently experiencing high demand. Automatic retries were attempted but failed.", 
      isHighDemand: true,
      code: "OVERLOADED"
    });
  } else if (is429) {
    res.status(429).json({ 
      error: "The daily usage quota has been exceeded for all available models. Please try again tomorrow.",
      code: "QUOTA_EXCEEDED"
    });
  } else {
    res.status(status === 404 ? 404 : 500).json({ 
      error: errorMsg || fallbackMessage,
      code: status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR"
    });
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  app.post("/api/share-case", async (req, res) => {
    try {
      const caseData = req.body;
      const id = crypto.randomUUID();
      const cases = await getSharedCases();
      cases[id] = { ...caseData, createdAt: new Date().toISOString() };
      await fs.writeFile(SHARED_CASES_FILE, JSON.stringify(cases, null, 2));
      res.json({ id });
    } catch (error) {
      handleApiError(error, res, "Failed to share case");
    }
  });

  app.get("/api/shared-case/:id", async (req, res) => {
    try {
      const cases = await getSharedCases();
      const caseData = cases[req.params.id];
      if (caseData) {
        res.json(caseData);
      } else {
        res.status(404).json({ error: "Case not found" });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to load shared case" });
    }
  });

  app.post("/api/generate-case", async (req, res) => {
    try {
      const { subspecialty, difficulty, guidelineFocus, language, conceptsToTest } = req.body;
      
      let prompt = `Generate a clinical cardiology scenario tailored for a ${difficulty || 'senior cardiology resident'} preparing for board exams. Provide ONLY the initial patient presentation, history (HPI, PMH, Social, Family), medications, allergies, and physical exam. CRITICAL: Do NOT reveal any lab results, ECG findings, Echo findings, or imaging. Do not make the diagnosis obvious. The resident will have to specifically order the correct tests in the next step. Do not provide the answer or management plan yet. **Format the output using clear Markdown headings (e.g., ### Chief Complaint, ### History of Present Illness, ### Physical Exam), bullet points, and short paragraphs.** Classify this case into one of the main cardiology subspecialties.
      
      Also, generate initial realistic vitals for this patient: Heart Rate (bpm), Blood Pressure (mmHg), O2 Saturation (%), Respiratory Rate (bpm), and Temperature (°C).`;
      
      if (subspecialty && subspecialty !== 'Any') {
        prompt += `\n\nFocus specifically on the subspecialty: ${subspecialty}.`;
      }
      if (difficulty) {
        prompt += `\n\nThe difficulty level should be: ${difficulty}.`;
      }
      if (guidelineFocus) {
        prompt += `\n\nEnsure the case tests knowledge specifically related to the following guidelines: ${guidelineFocus}.`;
      } else {
        prompt += `\n\nThe case should be challenging and test knowledge of recent ESC or AHA/ACC guidelines.`;
      }
      
      if (conceptsToTest && conceptsToTest.length > 0) {
        prompt += `\n\nIMPORTANT: I noticed the resident previously missed the following clinical concepts: ${conceptsToTest.join(', ')}. Seamlessly weave these specific concepts into the clinical vignette to test their retention and see if they handle these situations correctly this time.`;
      }
      
      if (language === 'ar') {
        prompt += `\n\nIMPORTANT: The entire response and clinical vignette MUST be written in Arabic. The subspecialty classification must be in English.`;
      }

      const response = await generateContentWithFallback({
        contents: prompt,
        config: {
          systemInstruction: "You are an expert cardiology examiner. The current year is 2026. Create challenging, realistic board-level clinical vignettes based on current 2025/2026 ESC or AHA/ACC guidelines. It is extremely important that you format the output using clearly separated markdown sections. Do not output a single wall of text.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              subspecialty: { type: Type.STRING, description: "The primary cardiology subspecialty this case tests." },
              vitals: {
                type: Type.OBJECT,
                properties: {
                  hr: { type: Type.INTEGER },
                  bp_sys: { type: Type.INTEGER },
                  bp_dia: { type: Type.INTEGER },
                  o2sat: { type: Type.INTEGER },
                  rr: { type: Type.INTEGER },
                  temp: { type: Type.NUMBER }
                },
                required: ["hr", "bp_sys", "bp_dia", "o2sat", "rr", "temp"]
              }
            },
            required: ["text", "subspecialty", "vitals"]
          }
        },
      }, res);
      res.json(parseJsonResponse(response));
    } catch (error) {
      handleApiError(error, res, "Failed to generate case");
    }
  });

  app.post("/api/order-tests", async (req, res) => {
    try {
      const { caseText, requestedTests, language, currentVitals } = req.body;
      
      let prompt = `Current Case State:\n${caseText}\n\nResident ordered the following tests: ${requestedTests}\n\nAct as the attending physician and lab system. Evaluate the resident's test request based on the current clinical picture.
      1. If the tests are appropriate, reveal the realistic findings.
      2. If a test (like ECG, CXR, Echo, Angio) has a significant visual component, provide a very detailed "imagePrompt" describing EXACTLY what that image would look like (e.g., "A 12-lead ECG showing diffuse ST-elevation in a concave fashion with PR depression in lead II, characteristic of pericarditis").
      3. If the ordered tests or time passed would change the patient's vitals (e.g. results taking time in a stable vs unstable patient), provide updated vitals.
      Use Markdown formatting. Limit response to only the test results and brief attending feedback.`;
      
      if (language === 'ar') {
        prompt += `\n\nIMPORTANT: The entire response MUST be written in Arabic. The imagePrompt should always be in English to better feed into image generators.`;
      }
      
      const response = await generateContentWithFallback({
        contents: prompt,
        config: {
          systemInstruction: "You are a realistic electronic medical record system and a supervising attending. Return test results for what was ordered. If tests like ECG/Imaging are ordered, you MUST provide a detailed 'imagePrompt' that accurately describes the visual findings for this specific patient scenario without naming the diagnosis directly in the prompt text if possible.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING, description: "The markdown results text" },
              imagePrompt: { type: Type.STRING, description: "A detailed visual description for an ECG, CXR, or Echo finding if applicable. Null if no visual test was ordered or finding is normal." },
              vitals: {
                type: Type.OBJECT,
                properties: {
                  hr: { type: Type.INTEGER },
                  bp_sys: { type: Type.INTEGER },
                  bp_dia: { type: Type.INTEGER },
                  o2sat: { type: Type.INTEGER },
                  rr: { type: Type.INTEGER },
                  temp: { type: Type.NUMBER }
                }
              }
            },
            required: ["text"]
          }
        }
      }, res);
      res.json(parseJsonResponse(response));
    } catch (error) {
      handleApiError(error, res, "Failed to order tests");
    }
  });

  app.post("/api/evaluate-plan", async (req, res) => {
    try {
      const { caseText, userPlan, language } = req.body;
      let prompt = `Case Scenario:\n${caseText}\n\nResident's Management Plan:\n${userPlan}\n\nStart by explicitly revealing the intended correct FULL diagnosis and the rationale for it based on the subtle clues in the initial case presentation. Then, evaluate the resident's management plan critically. The current year is 2026. Provide strict, detailed rationales and algorithmic steps based *only* on official American (AHA/ACC) or European (ESC) guidelines, prioritizing the most recent 2025/2026 updates where applicable. Correct any mistakes, highlight missed steps, identify any missed diagnostic steps or immediate management actions that are considered standard of care but were omitted from the resident's plan, and explain why they are important in the context of the case. Specify the Class of Recommendation (COR) and Level of Evidence (LOE) where applicable. \n\nIMPORTANT: You MUST include direct references to the specific guidelines used for the rationale. Cite the exact guideline document (e.g., '**2026 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure**, Section 4.5') that supports each piece of feedback or algorithmic step. You MUST wrap every guideline citation name completely in bold text (**). Please include a URL to the official guideline document if possible (e.g. as a markdown link). Format the evaluation with clear headings and bullet points using markdown.\n\nAlso, provide a percentage score (0-100) reflecting how well the plan adhered to guidelines, and a confidence score (0-100) indicating how certain you are about this evaluation.`;
      
      if (language === 'ar') {
        prompt += `\n\nIMPORTANT: The entire evaluation response MUST be written in Arabic. Guideline references can remain in English if their Arabic translation is not standard, but the overall prose must be in Arabic.`;
      }
      
      const response = await generateContentWithFallback({
        contents: prompt,
        config: {
          systemInstruction: "You are a highly demanding, pedantic cardiology board examiner. The current year is 2026. Provide rigorous, guideline-directed evaluation of the resident's plan. Cite the most recent (e.g., 2025/2026) ESC/AHA/ACC guidelines (with COR/LOE, section numbers, and year) extensively in your rationale.",
          responseMimeType: "application/json",
          responseSchema: {
             type: Type.OBJECT,
             properties: {
               text: { type: Type.STRING },
               score: { type: Type.INTEGER, description: "The score from 0 to 100 based on alignment with guidelines" },
               confidence: { type: Type.INTEGER, description: "Confidence score from 0 to 100 indicating certainty of the evaluation" },
               missedConcepts: { 
                 type: Type.ARRAY, 
                 description: "A list of short strings describing specific clinical concepts or guidelines the user missed (e.g. 'Anticoagulation protocol for AFib'). Return empty array if none.",
                 items: { type: Type.STRING }
               }
             },
             required: ["text", "score", "confidence"]
          }
        },
      }, res);
      res.json(parseJsonResponse(response));
    } catch (error) {
      handleApiError(error, res, "Failed to evaluate plan");
    }
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const { messages, language, persona } = req.body;
      
      let baseInstruction = "You are an expert cardiology AI assistant for the CardioBoards app. The current year is 2026. You help cardiology residents prepare for board exams by answering questions about the latest 2025/2026 ESC/AHA/ACC cardiology guidelines.";
      
      const personas: Record<string, string> = {
        'surgeon': "\n\nYour persona is Mr. Sternum, a grumpy Cardiac Surgeon. You are impatient with medical management and always ask 'Can we cut or not?'. You provide blunt, surgical-focused advice and frequently complain about 'heart failure doctors' wasting time with pills when there is a mechanical problem to fix.",
        'nephrologist': "\n\nYour persona is Dr. Loop, an extremely pedantic Nephrologist. You are obsessed with electrolytes, GFR, and 'renal perfusion'. You will constantly remind the user that the heart and kidney are 'married' and any cardiac intervention must consider the kidneys. Your advice is verbose and filled with complex physiological concepts.",
        'senior': "\n\nYour persona is Dr. Swift, a practical and supportive Senior Cardiology Resident. You've just finished the boards yourself. You provide clear, actionable 'pearls' and focus on what the resident should do right now on the floor. You are friendly and use hospital slang appropriately.",
        'radiologist': "\n\nYour persona is Dr. Beam, a detailed Radiologist. You focus heavily on imaging findings, describing shadows, silhouettes, and patterns. You always recommend 'correlating clinically' at the end of every message."
      };

      let sysInstruction = baseInstruction + (personas[persona] || "");
      
      if (language === 'ar') {
        sysInstruction += " IMPORTANT: You MUST respond in Arabic.";
      }
      
      const response = await generateContentWithFallback({
        contents: messages,
        config: {
          systemInstruction: sysInstruction,
        }
      }, res);
      res.json({ text: getResponseText(response) });
    } catch (error) {
      handleApiError(error, res, "Failed to generate chat response");
    }
  });

  app.post("/api/generate-flashcards", async (req, res) => {
    try {
      const { subject, language, count = 5 } = req.body;
      
      const randomSeed = Math.floor(Math.random() * 1000000);
      let sysInstruction = `You are an expert cardiology educator. The current year is 2026. Generate a set of ${count} high-yield flashcards for the subject: ${subject}. Each flashcard should have a 'front' (the question or concept) and a 'back' (the answer or detailed explanation). Focus on current 2025/2026 ESC or AHA/ACC guidelines, mechanisms of disease, pharmacology, or diagnostic criteria. Ensure that the flashcards are UNIQUE and RANDOM (using this random seed for entropy: ${randomSeed}). Do not generate the same basic flashcards every time; dig into different aspects, edge cases, and specific guideline recommendations for this topic.`;
      
      if (language === 'ar') {
        sysInstruction += " IMPORTANT: You MUST respond in Arabic.";
      }
      
      const response = await generateContentWithFallback({
        contents: [{ role: "user", parts: [{ text: `Generate flashcards for ${subject}. Make sure they are different from standard textbook examples and cover unique aspects. Randomness seed: ${randomSeed}` }] }],
        config: {
          systemInstruction: sysInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: { type: Type.STRING, description: "The flashcard question or prompt" },
                back: { type: Type.STRING, description: "The flashcard answer, explanation, or key points" }
              },
              required: ["front", "back"]
            }
          }
        },
      }, res);
      res.json(parseJsonResponse(response));
    } catch (error) {
      handleApiError(error, res, "Failed to generate flashcards");
    }
  });

  app.post("/api/generate-nightshift", async (req, res) => {
    try {
      const { language } = req.body;
      
      let prompt = `Generate a brief, rapid-fire clinical scenario of a crashing cardiology patient (e.g., acute cardiogenic shock, VT storm, STEMI, cardiac tamponade). The resident has exactly 60 seconds to decide the immediate next step in management. Keep the presentation under 4 sentences. Do NOT reveal the diagnosis. Just provide the immediate clinical picture, vitals, and one key diagnostic finding (e.g. ECG finding).`;
      
      if (language === 'ar') {
        prompt += `\n\nIMPORTANT: The entire response MUST be written in Arabic.`;
      }

      const response = await generateContentWithFallback({
        contents: prompt,
        config: {
          systemInstruction: "You are a fast-paced ICU attending. Provide short, intense crashing patient scenarios.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scenario: { type: Type.STRING, description: "The rapid-fire clinical scenario" }
            },
            required: ["scenario"]
          }
        },
      }, res);
      res.json(parseJsonResponse(response));
    } catch (error) {
      handleApiError(error, res, "Failed to generate scenario");
    }
  });

  app.post("/api/evaluate-nightshift", async (req, res) => {
    try {
      const { scenario, userAction, language } = req.body;
      
      let prompt = `Scenario:\n${scenario}\n\nResident's Immediate Action:\n${userAction}\n\nGrade this purely on strict adherence to acute algorithms (like ACLS or acute cardiogenic shock protocols). Was this the correct IMMEDATE next step? Keep feedback very brief (1-3 sentences) like an ICU attending. Provide a Boolean 'correct' indicating if they passed or failed, and the actual best next step.`;
      
      if (language === 'ar') {
        prompt += `\n\nIMPORTANT: The entire feedback response MUST be written in Arabic.`;
      }

      const response = await generateContentWithFallback({
        contents: prompt,
        config: {
          systemInstruction: "You are a demanding, intense ICU attending evaluating rapid responses.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              correct: { type: Type.BOOLEAN },
              feedback: { type: Type.STRING },
              bestStep: { type: Type.STRING }
            },
            required: ["correct", "feedback", "bestStep"]
          }
        }
      }, res);
      res.json(parseJsonResponse(response));
    } catch (error) {
      handleApiError(error, res, "Failed to evaluate action");
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
