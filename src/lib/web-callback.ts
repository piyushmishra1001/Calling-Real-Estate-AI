/** "Get a call in 60 seconds" on the public website. Calls go out on the platform owner's own phone line and talktime. */
export const WEB_CALL_ORG_ID = process.env.WEB_CALL_ORG_ID || "bdfd879f-cd5f-4915-8da2-1dbf5f232dc4";
export const WEB_CALL_PROJECT_ID = process.env.WEB_CALL_PROJECT_ID || "28299070-84cc-4250-803f-373610e7331f"; // "AI Calling Services": what CallWale does and costs
export const WEB_CALL_MAX_PER_IP_PER_HOUR = 3;
export const WEB_CALL_MAX_PER_PHONE_PER_DAY = 2;
export const WEB_CALL_MAX_PER_DAY = Number(process.env.WEB_CALL_MAX_PER_DAY || 150); // whole-site cap, so a bot cannot run up talktime
export const WEB_CALL_CONSENT = "I agree to one demo call from CallWale AI on this number.";
export const WEB_CALL_AGENTS = [["riya", "Riya"], ["meera", "Meera"], ["arjun", "Arjun"]] as const;
export const WEB_CALL_LANGS = [["hi-IN", "Hindi"], ["en-IN", "English"], ["mr-IN", "Marathi"]] as const;
