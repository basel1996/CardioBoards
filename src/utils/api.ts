import { toast } from 'sonner';
import { logger } from './logger';

let lastModelUsed = '';

export function getLastModelUsed() {
  return lastModelUsed;
}

export async function fetchWithRetry(url: string, options: RequestInit, maxRetries = 3): Promise<Response> {
    for (let i = 0; i < maxRetries; i++) {
        logger.info(`Fetching ${url} (Attempt ${i + 1}/${maxRetries})`);
        
        // If a request takes more than 4 seconds, we assume it's rotating models on the server
        let rotatingToastId: string | number | undefined;
        const rotationTimer = setTimeout(() => {
            rotatingToastId = toast.loading("Finding an available AI model...", { id: `rotating-${url}` });
        }, 4000);

        try {
            const res = await fetch(url, options);
            
            clearTimeout(rotationTimer);
            if (rotatingToastId) toast.dismiss(rotatingToastId);

            if (!res.ok) {
                let data;
                let errMsg = `Fetch ${url} failed with status ${res.status}`;
                try {
                    data = await res.clone().json();
                    if (data?.error) {
                        errMsg = data.error;
                    }
                } catch (e) {
                    // Ignore parse error
                }
                
                logger.warn(`Fetch ${url} failed with status ${res.status}`, data);
                
                if (res.status === 503 && data?.isHighDemand) {
                    if (i < maxRetries - 1) {
                        toast.info("AI model is currently busy. Retrying...", { id: "retry-toast", duration: 4000 });
                        await new Promise(resolve => setTimeout(resolve, 2000 * Math.pow(2, i)));
                        continue;
                    }
                }
                
                // If it's the last retry or not a retriable error, throw an Error so callers can catch it.
                if (i === maxRetries - 1 || !(res.status === 503 && data?.isHighDemand)) {
                    toast.dismiss("retry-toast");
                    toast.error(res.status === 429 ? errMsg : "Failed to connect to an available AI model. Exceeded retries or encountered a fatal error.");
                    const err = new Error(errMsg);
                    (err as any).status = res.status;
                    throw err;
                }
            } else {
                logger.info(`Fetch ${url} succeeded with status ${res.status}`);
                const modelUsed = res.headers.get('x-model-used');
                if (modelUsed && modelUsed !== lastModelUsed) {
                    const cleanName = modelUsed.replace('models/', '');
                    if (lastModelUsed !== '') {
                        toast.success(`Successfully rotated to AI model: ${cleanName}`, { id: 'model-rotated', duration: 4000 });
                    }
                    lastModelUsed = cleanName;
                    window.dispatchEvent(new CustomEvent('model-changed', { detail: cleanName }));
                }
            }
            
            toast.dismiss("retry-toast");
            return res; // Return the standard response object for downstream to handle
        } catch (error) {
            clearTimeout(rotationTimer);
            if (rotatingToastId) toast.dismiss(rotatingToastId);
            
            logger.error(`Fetch ${url} encountered an exception`, error);
            if (i < maxRetries - 1) {
                await new Promise(resolve => setTimeout(resolve, 2000));
                continue;
            }
            toast.error("Failed to connect to the AI service.");
            throw error;
        }
    }
    logger.error(`Fetch ${url} max retries reached`);
    throw new Error("Max retries reached");
}
