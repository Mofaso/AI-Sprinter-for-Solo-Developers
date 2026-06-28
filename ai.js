/**
 * Gemini AI Integration Module
 */

const API_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/';

/**
 * Validates the API key format implicitly by attempting a request, 
 * but here we just ensure it exists.
 */
function isApiConfigured() {
    return !!window.CONFIG?.GEMINI_API_KEY && window.CONFIG.GEMINI_API_KEY !== 'YOUR_API_KEY_HERE';
}

/**
 * Generates tasks from a user goal using the parsed Gemini API
 * @param {string} goal - User's high level problem/goal
 * @returns {Promise<Array>} - Array of task objects
 */
async function generateSprintTasks(goal) {
    const apiKey = window.CONFIG.GEMINI_API_KEY;
    let model = window.CONFIG.GEMINI_MODEL || 'gemini-2.5-flash';

    // Explicit model override mapping for consistency if standard names change
    if (model === 'gemini-2.5-flash') {
        // This assumes default naming structure for flash.
        model = 'gemini-2.5-flash';
    } else if (model === 'gemini-2.5-pro') {
        model = 'gemini-2.5-pro';
    }

    if (!apiKey) {
        throw new Error('API Key is missing. Please configure it in settings.');
    }

    const systemInstruction = `
You are an expert agile project manager and technical architect. 
A solo developer will give you a high-level project goal.
You need to break it down into a comprehensive, actionable sprint plan consisting of small, manageable tasks.

Respond ONLY with a valid JSON array of objects. Do not include markdown codeblocks (like \`\`\`json) in your response, just the raw JSON structure.

Each object should have:
1. "id": A unique string (e.g., "task-1").
2. "title": A clear, concise title (max 50 chars).
3. "description": A brief description of what needs to be done.
4. "size": Estimated time to complete (e.g., "30m", "2h", "1d").
5. "status": Must be exactly "in-progress".

Make tasks logical and sequential (e.g., set up DB before creating API).
Limit to around 5-10 tasks.
`;

    const prompt = `Goal: ${goal}`;

    const url = `${API_ENDPOINT}${model}:generateContent?key=${apiKey}`;

    const payload = {
        system_instruction: {
            parts: [{ text: systemInstruction }]
        },
        contents: [
            {
                role: "user",
                parts: [{ text: prompt }]
            }
        ],
        generationConfig: {
            temperature: 0.2, // Low temp for more deterministic structured data
            responseMimeType: "application/json" // Force JSON output
        }
    };

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error?.message || 'Failed to communicate with Gemini API');
        }

        const data = await response.json();
        const textResponse = data.candidates[0].content.parts[0].text;

        // Parse the generated JSON
        const tasks = JSON.parse(textResponse);
        return tasks;

    } catch (error) {
        console.error("AI Generation Error:", error);
        throw error;
    }
}

// Export functions to global scope (since we are using vanilla JS without bundler)
window.AI = {
    isConfigured: isApiConfigured,
    generateSprintTasks: generateSprintTasks
};
