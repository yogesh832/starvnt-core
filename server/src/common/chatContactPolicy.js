// Compatibility entry point shared by the existing messaging send paths.
// All delivery decisions now come from Gemini; there is no keyword fallback.
export { reviewChatMessage as assertChatContactPolicy } from './chatSafety.service.js';
